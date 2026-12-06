package airplan

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"io"
	neturl "net/url"
	"strings"
	"time"

	"github.com/aws/aws-sdk-go-v2/aws"
	awsconfig "github.com/aws/aws-sdk-go-v2/config"
	"github.com/aws/aws-sdk-go-v2/credentials"
	"github.com/aws/aws-sdk-go-v2/service/s3"
	"github.com/aws/aws-sdk-go-v2/service/s3/types"
	"github.com/aws/smithy-go"
	smithyhttp "github.com/aws/smithy-go/transport/http"
)

// objectStore is the primitives a storage backend supplies. It stays
// unexported: operations use the storage type below, which derives every
// other operation from these.
//
// Only two outcomes need a backend-neutral form, and an implementation must
// report them by wrapping the package sentinels: an absent key that is read
// wraps errObjectNotFound, and a failed write precondition wraps
// ErrConflict. Callers classify those two with errors.Is and never inspect
// backend-specific error types. Every other error is an ordinary failure and
// may carry a backend-specific cause.
type objectStore interface {
	// putConditionalHeaders writes obj, with its content type and string
	// map of metadata, unconditionally when ifMatch is empty and ifNoneMatch
	// is false. Otherwise it writes only while the current object's ETag
	// equals ifMatch (if-match-ETag), or only while the key does not exist
	// (if-absent).
	putConditionalHeaders(
		ctx context.Context, obj object, ifMatch string, ifNoneMatch bool,
	) error

	// putStreamConditionalHeaders shares those preconditions and writes
	// exactly obj.Size bytes from the reader's current position, so a growing
	// file cannot append bytes that were not declared during preflight.
	putStreamConditionalHeaders(
		ctx context.Context, obj streamObject, ifMatch string, ifNoneMatch bool,
	) error

	// openWithETag returns the body, its ETag, its content type, and the
	// size of the body in bytes. All four describe one read of the object, so
	// a size reported here always belongs to the body returned with it. The
	// caller must close the body.
	openWithETag(
		ctx context.Context, key string,
	) (io.ReadCloser, string, string, int64, error)

	// objectMetadata reads only the immutable identity and declared size
	// needed to validate a payload, without transferring its body.
	objectMetadata(ctx context.Context, key string) (string, int64, error)

	// deleteObject removes one key in a dedicated request and returns the
	// backend error unwrapped: the storage type adds the operation-specific
	// wording. Removing an absent key is not an error.
	deleteObject(ctx context.Context, key string) error

	// listKeys returns every object under prefix.
	listKeys(ctx context.Context, prefix string) ([]objectInfo, error)

	// deleteKeys removes all keys and reports the first per-object failure,
	// so a caller can leave the upload un-tombstoned and retry (SPEC.md §9).
	deleteKeys(ctx context.Context, keys []string) error

	// checkReady confirms the backend is usable before an operation renders
	// or stores input, so a backend that cannot be used fails as a startup
	// error.
	checkReady(ctx context.Context) error
}

// Every read of an absent key returns an error wrapping errObjectNotFound.
var errObjectNotFound = errors.New("object not found")

// ErrConflict reports that remote state changed after a mutation plan was
// created. Callers must plan again rather than overwriting the newer state.
var ErrConflict = errors.New("airplan: remote object changed; plan again")

// object is a single object to upload.
type object struct {
	Key         string
	Body        []byte
	ContentType string
	// Metadata is optional per-object properties that the backend stores
	// alongside the content type.
	Metadata map[string]string
}

// streamObject is a known-length, rewindable object. The reader is consumed
// from its current position and bounded to Size so a growing file cannot
// append bytes that were not declared during collection preflight.
type streamObject struct {
	Key         string
	Body        io.ReadSeeker
	Size        int64
	ContentType string
	Metadata    map[string]string
}

// objectInfo describes one listed object (SPEC.md §9).
type objectInfo struct {
	Key          string
	Size         int64
	LastModified time.Time
}

// storage is the object-store behaviour every operation is written against.
// It holds one objectStore and defines each derived operation once, so a
// second backend never reimplements the bounded reads or precondition
// variants. It stays unexported: consumers upload through Client.
type storage struct {
	store objectStore
}

// put uploads one object unconditionally (SPEC.md §5). How the bytes and
// their metadata reach readers is the backend's concern.
func (s *storage) put(ctx context.Context, obj object) error {
	return s.store.putConditionalHeaders(ctx, obj, "", false)
}

func (s *storage) putConditional(
	ctx context.Context, obj object, ifMatch string,
) error {
	return s.store.putConditionalHeaders(ctx, obj, ifMatch, false)
}

func (s *storage) putIfAbsent(ctx context.Context, obj object) error {
	return s.store.putConditionalHeaders(ctx, obj, "", true)
}

func (s *storage) putStream(ctx context.Context, obj streamObject) error {
	return s.store.putStreamConditionalHeaders(ctx, obj, "", false)
}

func (s *storage) putStreamConditional(
	ctx context.Context, obj streamObject, ifMatch string,
) error {
	return s.store.putStreamConditionalHeaders(ctx, obj, ifMatch, false)
}

func (s *storage) putStreamIfAbsent(
	ctx context.Context, obj streamObject,
) error {
	return s.store.putStreamConditionalHeaders(ctx, obj, "", true)
}

// getBytes retains at most limit+1 bytes when limit is positive. The extra
// byte lets strict callers identify oversized bodies.
func (s *storage) getBytes(
	ctx context.Context, key string, limit int64,
) ([]byte, error) {
	body, _, _, err := s.getBytesWithETag(ctx, key, limit)
	return body, err
}

// getBytesWithETag also returns the ETag and content type the body was read
// with, so a caller can make its next write conditional on what it saw.
func (s *storage) getBytesWithETag(
	ctx context.Context, key string, limit int64,
) ([]byte, string, string, error) {
	body, etag, contentType, _, err := s.store.openWithETag(ctx, key)
	if err != nil {
		return nil, "", "", err
	}
	defer func() { _ = body.Close() }()

	var reader io.Reader = body
	if limit > 0 {
		reader = io.LimitReader(reader, limit+1)
	}
	data, err := io.ReadAll(reader)
	if err != nil {
		return nil, "", "", fmt.Errorf("airplan: read object %q: %w", key, err)
	}
	return data, etag, contentType, nil
}

// objectMetadata reads only the immutable identity and declared size needed
// to validate a payload without transferring its body.
func (s *storage) objectMetadata(
	ctx context.Context, key string,
) (string, int64, error) {
	return s.store.objectMetadata(ctx, key)
}

func (s *storage) getTo(ctx context.Context, key string, dst io.Writer) error {
	body, _, err := s.open(ctx, key)
	if err != nil {
		return err
	}
	defer func() { _ = body.Close() }()
	if _, err := io.Copy(dst, body); err != nil {
		return fmt.Errorf("airplan: read object %q: %w", key, err)
	}
	return nil
}

// open returns the body and its content type. The caller must close the body.
func (s *storage) open(
	ctx context.Context, key string,
) (io.ReadCloser, string, error) {
	body, _, contentType, _, err := s.store.openWithETag(ctx, key)
	return body, contentType, err
}

func (s *storage) openWithETag(
	ctx context.Context, key string,
) (io.ReadCloser, string, string, error) {
	body, etag, contentType, _, err := s.store.openWithETag(ctx, key)
	return body, etag, contentType, err
}

// openObject opens an object for serving. It returns everything a response
// needs from the one read: the body, its content type, its ETag, and its size.
// A size taken from a separate call could describe an object that a
// concurrent write has since replaced.
func (s *storage) openObject(
	ctx context.Context, key string,
) (io.ReadCloser, string, string, int64, error) {
	return s.store.openWithETag(ctx, key)
}

// deleteMarker removes the ownership marker in a dedicated final request,
// separately from the payload objects deleted before it.
func (s *storage) deleteMarker(ctx context.Context, key string) error {
	if err := s.store.deleteObject(ctx, key); err != nil {
		return fmt.Errorf("airplan: delete marker %q: %w", key, err)
	}
	return nil
}

func (s *storage) deleteObject(ctx context.Context, key string) error {
	if err := s.store.deleteObject(ctx, key); err != nil {
		return fmt.Errorf("airplan: delete object %q: %w", key, err)
	}
	return nil
}

// listKeys returns every object under prefix.
func (s *storage) listKeys(
	ctx context.Context, prefix string,
) ([]objectInfo, error) {
	return s.store.listKeys(ctx, prefix)
}

// deleteKeys removes all keys and reports the first per-object failure, so a
// caller can leave the upload un-tombstoned and retry (SPEC.md §9).
func (s *storage) deleteKeys(ctx context.Context, keys []string) error {
	return s.store.deleteKeys(ctx, keys)
}

// s3Storage is the objectStore implementation for S3-compatible endpoints.
type s3Storage struct {
	bucket string
	client *s3.Client
	creds  aws.CredentialsProvider
}

var _ objectStore = (*s3Storage)(nil)

// newS3Storage builds the S3 client from cfg: custom endpoint support,
// path-style addressing when a custom endpoint is set (R2, MinIO),
// region defaulting to "auto", and request checksum calculation set to
// when-required for R2 compatibility. Credentials fall back per
// SPEC.md §7: explicit config values, else the standard AWS chain.
func newS3Storage(ctx context.Context, cfg *Config) (*s3Storage, error) {
	region := cfg.Region
	if region == "" {
		region = "auto"
	}

	opts := []func(*awsconfig.LoadOptions) error{
		awsconfig.WithRegion(region),
		awsconfig.WithRequestChecksumCalculation(
			aws.RequestChecksumCalculationWhenRequired,
		),
		awsconfig.WithResponseChecksumValidation(
			aws.ResponseChecksumValidationWhenRequired,
		),
	}
	if cfg.AccessKeyID != "" && cfg.SecretAccessKey != "" {
		provider := credentials.NewStaticCredentialsProvider(
			cfg.AccessKeyID,
			cfg.SecretAccessKey,
			"",
		)
		opts = append(opts, awsconfig.WithCredentialsProvider(provider))
	}

	awsCfg, err := awsconfig.LoadDefaultConfig(ctx, opts...)
	if err != nil {
		return nil, fmt.Errorf("airplan: load storage config: %w", err)
	}

	client := s3.NewFromConfig(awsCfg, func(o *s3.Options) {
		if cfg.Endpoint != "" {
			o.BaseEndpoint = aws.String(cfg.Endpoint)
			o.UsePathStyle = true
		}
	})

	return &s3Storage{
		bucket: cfg.Bucket,
		client: client,
		creds:  awsCfg.Credentials,
	}, nil
}

// checkReady resolves the credential chain once, up front, so a
// missing-credentials failure is a clear startup error instead of a
// PutObject failure after input has already been consumed (SPEC.md §7
// startup validation).
func (s *s3Storage) checkReady(ctx context.Context) error {
	if s.creds == nil {
		return errors.New("airplan: no credential provider configured")
	}
	if _, err := s.creds.Retrieve(ctx); err != nil {
		return fmt.Errorf(
			"airplan: no usable credentials: %w; set access_key_id / "+
				"secret_access_key in the config file, "+
				"AIRPLAN_ACCESS_KEY_ID / AIRPLAN_SECRET_ACCESS_KEY env "+
				"vars, or configure the standard AWS credential chain",
			err,
		)
	}
	return nil
}

func (s *s3Storage) putConditionalHeaders(
	ctx context.Context, obj object, ifMatch string, ifNoneMatch bool,
) error {
	input := &s3.PutObjectInput{
		Bucket:       aws.String(s.bucket),
		Key:          aws.String(obj.Key),
		Body:         bytes.NewReader(obj.Body),
		ContentType:  aws.String(obj.ContentType),
		CacheControl: aws.String("no-store"),
		Metadata:     obj.Metadata,
	}
	if ifMatch != "" {
		input.IfMatch = aws.String(ifMatch)
	}
	if ifNoneMatch {
		input.IfNoneMatch = aws.String("*")
	}
	_, err := s.client.PutObject(ctx, input)
	if err != nil {
		var responseErr *smithyhttp.ResponseError
		if errors.As(err, &responseErr) &&
			(responseErr.HTTPStatusCode() == 409 ||
				responseErr.HTTPStatusCode() == 412) {
			return fmt.Errorf("%w: %q", ErrConflict, obj.Key)
		}
		return fmt.Errorf("airplan: put object %q: %w", obj.Key, err)
	}
	return nil
}

func (s *s3Storage) putStreamConditionalHeaders(
	ctx context.Context, obj streamObject, ifMatch string, ifNoneMatch bool,
) error {
	if obj.Body == nil {
		return fmt.Errorf("airplan: put object %q: nil reader", obj.Key)
	}
	start, err := obj.Body.Seek(0, io.SeekCurrent)
	if err != nil {
		return fmt.Errorf("airplan: seek object %q: %w", obj.Key, err)
	}
	reader := &exactSizeReadSeeker{reader: obj.Body, start: start, size: obj.Size}
	input := &s3.PutObjectInput{
		Bucket:        aws.String(s.bucket),
		Key:           aws.String(obj.Key),
		Body:          reader,
		ContentLength: aws.Int64(obj.Size),
		ContentType:   aws.String(obj.ContentType),
		CacheControl:  aws.String("no-store"),
		Metadata:      obj.Metadata,
	}
	if ifMatch != "" {
		input.IfMatch = aws.String(ifMatch)
	}
	if ifNoneMatch {
		input.IfNoneMatch = aws.String("*")
	}
	_, err = s.client.PutObject(ctx, input)
	if err != nil {
		var responseErr *smithyhttp.ResponseError
		if errors.As(err, &responseErr) &&
			(responseErr.HTTPStatusCode() == 409 ||
				responseErr.HTTPStatusCode() == 412) {
			return fmt.Errorf("%w: %q", ErrConflict, obj.Key)
		}
		return fmt.Errorf("airplan: put object %q: %w", obj.Key, err)
	}
	if reader.remaining != 0 {
		return fmt.Errorf("airplan: put object %q: input was truncated", obj.Key)
	}
	return nil
}

type exactSizeReadSeeker struct {
	reader      io.ReadSeeker
	start       int64
	size        int64
	remaining   int64
	initialized bool
}

func (r *exactSizeReadSeeker) Read(p []byte) (int, error) {
	if r.initialized && r.remaining == 0 {
		return 0, io.EOF
	}
	if !r.initialized {
		r.remaining = r.size
		r.initialized = true
	}
	if int64(len(p)) > r.remaining {
		p = p[:r.remaining]
	}
	n, err := r.reader.Read(p)
	r.remaining -= int64(n)
	if err == io.EOF && r.remaining > 0 {
		return n, io.ErrUnexpectedEOF
	}
	return n, err
}

func (r *exactSizeReadSeeker) Seek(offset int64, whence int) (int64, error) {
	var absolute int64
	switch whence {
	case io.SeekStart:
		absolute = offset
	case io.SeekCurrent:
		current := int64(0)
		if r.initialized {
			current = r.size - r.remaining
		}
		absolute = current + offset
	case io.SeekEnd:
		absolute = r.size + offset
	default:
		return 0, errors.New("airplan: invalid seek whence")
	}
	if absolute < 0 || absolute > r.size {
		return 0, errors.New("airplan: seek outside declared object")
	}
	pos, err := r.reader.Seek(r.start+absolute, io.SeekStart)
	if err != nil {
		return 0, err
	}
	r.remaining = r.size - absolute
	r.initialized = true
	return pos - r.start, nil
}

func (s *s3Storage) objectMetadata(
	ctx context.Context, key string,
) (string, int64, error) {
	out, err := s.client.HeadObject(ctx, &s3.HeadObjectInput{
		Bucket: aws.String(s.bucket), Key: aws.String(key),
	})
	if err != nil {
		if s3NotFound(err) {
			return "", 0, fmt.Errorf(
				"airplan: inspect object %q: %w", key, errObjectNotFound,
			)
		}
		return "", 0, fmt.Errorf("airplan: inspect object %q: %w", key, err)
	}
	return aws.ToString(out.ETag), aws.ToInt64(out.ContentLength), nil
}

func (s *s3Storage) openWithETag(
	ctx context.Context, key string,
) (io.ReadCloser, string, string, int64, error) {
	out, err := s.client.GetObject(ctx, &s3.GetObjectInput{
		Bucket: aws.String(s.bucket), Key: aws.String(key),
	})
	if err != nil {
		if s3NotFound(err) {
			return nil, "", "", 0, fmt.Errorf(
				"airplan: get object %q: %w", key, errObjectNotFound,
			)
		}
		return nil, "", "", 0, fmt.Errorf(
			"airplan: get object %q: %w", key, err,
		)
	}
	contentLength := int64(-1)
	if out.ContentLength != nil && *out.ContentLength >= 0 {
		contentLength = *out.ContentLength
	}
	return out.Body, aws.ToString(out.ETag), aws.ToString(out.ContentType),
		contentLength, nil
}

func s3NotFound(err error) bool {
	var noSuchKey *types.NoSuchKey
	if errors.As(err, &noSuchKey) {
		return true
	}
	var notFound *types.NotFound
	if errors.As(err, &notFound) {
		return true
	}
	var noSuchBucket *types.NoSuchBucket
	if errors.As(err, &noSuchBucket) {
		return true
	}
	var apiErr smithy.APIError
	if errors.As(err, &apiErr) {
		switch apiErr.ErrorCode() {
		case "NoSuchKey", "NotFound", "NoSuchBucket":
			return true
		}
	}
	var responseErr *smithyhttp.ResponseError
	return errors.As(err, &responseErr) && responseErr.HTTPStatusCode() == 404
}

// S3 deletion is idempotent, so removing an absent key succeeds.
func (s *s3Storage) deleteObject(ctx context.Context, key string) error {
	_, err := s.client.DeleteObject(ctx, &s3.DeleteObjectInput{
		Bucket: aws.String(s.bucket),
		Key:    aws.String(key),
	})
	return err
}

// PublicURL assembles the public URL for an object key:
// <public_base_url>/<key> when public_base_url is set, else path-style
// <endpoint>/<bucket>/<key> with fallback=true so the caller can warn
// that the URL may not be publicly reachable (SPEC.md §7, §8). A nil
// configuration returns an error.
func PublicURL(
	cfg *Config, key string,
) (url string, fallback bool, err error) {
	if cfg == nil {
		return "", false, errors.New("airplan: public URL: nil config")
	}
	if cfg.PublicBaseURL != "" {
		return appendURLPath(cfg.PublicBaseURL, key), false, nil
	}

	return appendURLPath(cfg.Endpoint, cfg.Bucket+"/"+key), true, nil
}

// PublicURLFallbackWarning explains why a URL assembled without
// public_base_url may not be reachable by readers.
const PublicURLFallbackWarning = "public_base_url is not set; " +
	"assembled the URL from the endpoint and bucket — it may not be " +
	"publicly reachable"

func appendURLPath(base, path string) string {
	u, err := neturl.Parse(base)
	if err != nil {
		return strings.TrimRight(base, "/") + "/" + escapeObjectKey(path)
	}
	basePath := strings.TrimRight(u.Path, "/")
	baseRawPath := strings.TrimRight(u.EscapedPath(), "/")
	u.Path = basePath + "/" + path
	u.RawPath = baseRawPath + "/" +
		escapeObjectKey(path)
	return u.String()
}

func escapeObjectKey(key string) string {
	segments := strings.Split(key, "/")
	for i, segment := range segments {
		segments[i] = neturl.PathEscape(segment)
	}
	return strings.Join(segments, "/")
}

func (s *s3Storage) listKeys(
	ctx context.Context, prefix string,
) ([]objectInfo, error) {
	var out []objectInfo
	p := s3.NewListObjectsV2Paginator(s.client, &s3.ListObjectsV2Input{
		Bucket: aws.String(s.bucket),
		Prefix: aws.String(prefix),
	})
	for p.HasMorePages() {
		page, err := p.NextPage(ctx)
		if err != nil {
			return nil, fmt.Errorf(
				"airplan: list objects %q: %w", prefix, err)
		}
		for _, o := range page.Contents {
			out = append(out, objectInfo{
				Key:          aws.ToString(o.Key),
				Size:         aws.ToInt64(o.Size),
				LastModified: aws.ToTime(o.LastModified),
			})
		}
	}
	return out, nil
}

// deleteKeys sends at most 1000 keys per DeleteObjects request.
func (s *s3Storage) deleteKeys(ctx context.Context, keys []string) error {
	const batchSize = 1000
	for start := 0; start < len(keys); start += batchSize {
		end := min(start+batchSize, len(keys))
		ids := make([]types.ObjectIdentifier, 0, end-start)
		for _, k := range keys[start:end] {
			ids = append(ids, types.ObjectIdentifier{Key: aws.String(k)})
		}

		out, err := s.client.DeleteObjects(ctx, &s3.DeleteObjectsInput{
			Bucket: aws.String(s.bucket),
			Delete: &types.Delete{Objects: ids, Quiet: aws.Bool(true)},
		})
		if err != nil {
			return fmt.Errorf("airplan: delete objects: %w", err)
		}
		if len(out.Errors) > 0 {
			e := out.Errors[0]
			return fmt.Errorf("airplan: delete %q: %s",
				aws.ToString(e.Key), aws.ToString(e.Message))
		}
	}
	return nil
}
