package airplan

import (
	"context"
	"errors"
	"io"
	"net/http"
	"path"
	"strconv"
	"strings"
)

// StoredObjectOptions configures optional filtering and response-header
// policies for StoredObjectHandler (SPEC.md §10, §11).
type StoredObjectOptions struct {
	// HideMarkers withholds Airplan ownership markers (.airplan.json,
	// .airplan-collection.json), purge-protection sentinels
	// (.airplan-protected.json), and revision-index metadata
	// (.airplan-versions.json) from anonymous reads, returning 404 before
	// touching storage. Immutable revision diff objects
	// (.airplan-changes.diff) remain served because published revision pages
	// link to DiffURL.
	HideMarkers bool

	// SecurityHeaders sets X-Content-Type-Options: nosniff,
	// Referrer-Policy: no-referrer, and (when !client.cfg.Indexable)
	// X-Robots-Tag: noindex, nofollow on every response, including 404 and 405.
	SecurityHeaders bool

	// SandboxCSP sets Content-Security-Policy: sandbox allow-scripts
	// allow-popups allow-downloads on every response, including 404 and 405.
	SandboxCSP bool
}

// s3MaxObjectKeyBytes matches S3's 1,024-byte UTF-8 key ceiling so
// overlong S3 paths return 404 before method dispatch or storage lookup.
const s3MaxObjectKeyBytes = 1024

// StoredObjectHandler answers anonymous GET and HEAD requests for single
// stored objects, addressed by object key in the request path. It serves local
// storage directories and, when enabled, proxies S3-compatible buckets under
// the same path-to-key contract.
type StoredObjectHandler struct {
	client *Client
	// basePath is the decoded path of public_base_url without trailing
	// slashes. Every printed URL names its key beneath it.
	basePath string
	// keyPrefix is the normalized key_prefix without leading or trailing
	// slashes, or "". When non-empty, only keys strictly beneath
	// keyPrefix + "/" are served.
	keyPrefix string
	// maxKeyBytes bounds decoded key byte length when non-zero (1024 for S3).
	maxKeyBytes int
	opts        StoredObjectOptions
}

// NewStoredObjectHandler returns a handler with zero options that reads objects
// through a local backend client's storage. S3 and airplan backends are
// rejected; callers that want object serving for an S3 backend or custom
// options use NewStoredObjectHandlerWithOptions.
func NewStoredObjectHandler(client *Client) (*StoredObjectHandler, error) {
	if client == nil || client.cfg == nil ||
		client.cfg.EffectiveBackend() != BackendLocal {
		return nil, errors.New(
			"airplan: stored objects can only be served from a local backend",
		)
	}
	return NewStoredObjectHandlerWithOptions(client, StoredObjectOptions{})
}

// NewStoredObjectHandlerWithOptions returns a handler that reads objects through
// client's storage for either the local or S3 backend. Clients using the
// remote airplan transport are rejected because they own no storage of their
// own.
func NewStoredObjectHandlerWithOptions(
	client *Client, opts StoredObjectOptions,
) (*StoredObjectHandler, error) {
	if client == nil || client.cfg == nil || client.remote != nil {
		return nil, errors.New(
			"airplan: stored objects can only be served from an s3 or local backend",
		)
	}
	maxKeyBytes := 0
	switch client.cfg.EffectiveBackend() {
	case BackendLocal:
	case BackendS3:
		maxKeyBytes = s3MaxObjectKeyBytes
	default:
		return nil, errors.New(
			"airplan: stored objects can only be served from an s3 or local backend",
		)
	}
	return &StoredObjectHandler{
		client:      client,
		basePath:    localServedBasePath(client.cfg.PublicBaseURL),
		keyPrefix:   strings.Trim(client.cfg.KeyPrefix, "/"),
		maxKeyBytes: maxKeyBytes,
		opts:        opts,
	}, nil
}

// ServeHTTP serves the object named by the request path. The object lives at
// exactly the path its printed URL names, so the public_base_url path is part
// of the request path, and a reverse proxy must forward the path unchanged.
//
// Every path that names no object is the same 404. An empty key, a missing
// key, a path outside the base path or configured key_prefix, a withheld
// control object when HideMarkers is set, and a path that merely looks like a
// directory are indistinguishable to the client on purpose: the difference
// would tell a probing client how the storage is laid out without helping a
// legitimate reader, who always arrives with a key Airplan itself generated.
// The path is judged before the method, so a path that cannot name an object
// is a 404 whatever the method; only an object path answers another method
// with 405, and without looking the object up. An object that is present
// but unreadable is a 500 (see respondError).
func (h *StoredObjectHandler) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	h.setPolicyHeaders(w)
	key, served := servedObjectKey(r.URL.Path, h.basePath, h.keyPrefix, h.maxKeyBytes)
	if !served || (h.opts.HideMarkers && isHiddenControlObject(key)) {
		h.respondError(w, errObjectNotFound)
		return
	}
	if r.Method != http.MethodGet && r.Method != http.MethodHead {
		w.Header().Set("Allow", "GET, HEAD")
		respondObjectStatus(
			w, http.StatusMethodNotAllowed, "405 method not allowed",
		)
		return
	}
	body, size, contentType, err := h.client.openStoredObject(r.Context(), key)
	if err != nil {
		h.respondError(w, err)
		return
	}
	defer func() { _ = body.Close() }()

	h.setObjectHeaders(w, contentType)
	// The length, the type, and the body all come from the one open, so they
	// describe the same stored object even if it is replaced while it is being
	// sent. When upstream omits Content-Length (size < 0), leave it unset so
	// net/http streams the body instead of truncating to zero.
	if size >= 0 {
		w.Header().Set("Content-Length", strconv.FormatInt(size, 10))
	}
	w.WriteHeader(http.StatusOK)
	if r.Method == http.MethodHead {
		return
	}
	// The status is already sent, so abort the response on a failed upstream
	// read rather than letting net/http finish a truncated body cleanly.
	if _, err := io.Copy(w, body); err != nil {
		panic(http.ErrAbortHandler)
	}
}

// servedObjectKey derives the object key from a decoded request path, and
// reports whether the path can name a served object at all. basePath is the
// decoded public_base_url path without trailing slashes, or "".
//
// net/http percent-decodes the path into URL.Path exactly once, so "%2F" and
// "%2E" have already become "/" and "." by the time it reaches this function.
// The decoded form is the only one examined. After the leading slash is
// removed, a path with an empty, "." or ".." segment is refused. The local
// store can hold a key such as "a//b" or "../x", because a key is never a
// path there, but such a key is never served: every link Airplan prints has
// plain segments, and refusing the others keeps one request path from naming
// a key in more than one spelling.
//
// The whole path is checked before basePath is removed, and basePath is only
// removed at a segment boundary: with a base of "/plans", "/plans/x" names
// the key "x" and "/plansx/y" names nothing. When keyPrefix is non-empty, the
// resolved key must also begin with keyPrefix + "/" at a segment boundary. A
// path outside basePath or keyPrefix names no object, and neither does a key
// the store cannot hold.
func servedObjectKey(requestPath, basePath, keyPrefix string, maxKeyBytes int) (string, bool) {
	for _, segment := range strings.Split(strings.TrimPrefix(requestPath, "/"), "/") {
		if segment == "" || segment == "." || segment == ".." {
			return "", false
		}
	}
	key, inside := strings.CutPrefix(requestPath, basePath+"/")
	if !inside || validateLocalKey(key) != nil {
		return "", false
	}
	if maxKeyBytes > 0 && len(key) > maxKeyBytes {
		return "", false
	}
	if keyPrefix != "" && !strings.HasPrefix(key, keyPrefix+"/") {
		return "", false
	}
	return key, true
}

func isHiddenControlObject(key string) bool {
	switch path.Base(key) {
	case MarkerFilename,
		CollectionMarkerFilename,
		ProtectedFilename,
		VersionsFilename:
		return true
	default:
		return false
	}
}

func (h *StoredObjectHandler) setPolicyHeaders(w http.ResponseWriter) {
	if h.opts.SecurityHeaders {
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("Referrer-Policy", "no-referrer")
		if !h.client.cfg.Indexable {
			w.Header().Set("X-Robots-Tag", "noindex, nofollow")
		}
	}
	if h.opts.SandboxCSP {
		w.Header().Set(
			"Content-Security-Policy",
			"sandbox allow-scripts allow-popups allow-downloads",
		)
	}
}

// respondError maps a failed read to its response. Only an absent object is
// a 404. Every other failure, including an object file that is corrupt or
// whose trailer names another key, is a storage failure and a 500.
func (h *StoredObjectHandler) respondError(w http.ResponseWriter, err error) {
	if errors.Is(err, errObjectNotFound) {
		respondObjectStatus(w, http.StatusNotFound, "404 page not found")
		return
	}
	respondObjectStatus(
		w, http.StatusInternalServerError, "500 internal server error",
	)
}

// setObjectHeaders sends the headers every object response shares.
func (h *StoredObjectHandler) setObjectHeaders(
	w http.ResponseWriter, contentType string,
) {
	// net/http sniffs the body when no content type is set, which could
	// reclassify an object's bytes. The stored type is authoritative, and
	// an object stored without one gets S3's default rather than a guess.
	if contentType == "" {
		contentType = "binary/octet-stream"
	}
	w.Header().Set("Content-Type", contentType)
	// Uploaded objects are always fetched fresh (SPEC.md §5). The S3 backend
	// relies on storage returning the stored header; the local backend stores
	// no such header, so the server states it for every object itself.
	w.Header().Set("Cache-Control", "no-store")
}

// openStoredObject opens one stored object for serving and returns its body,
// size, and content type from a single read.
func (c *Client) openStoredObject(
	ctx context.Context, key string,
) (io.ReadCloser, int64, string, error) {
	if err := c.validate(ctx); err != nil {
		return nil, 0, "", err
	}
	if err := c.ensureStorage(ctx); err != nil {
		return nil, 0, "", err
	}
	body, _, contentType, size, err := c.st.openObject(ctx, key)
	if err != nil {
		return nil, 0, "", err
	}
	return body, size, contentType, nil
}

// respondObjectStatus sends a short status response. It deliberately avoids
// http.Error, which adds headers the storage providers do not send.
func respondObjectStatus(w http.ResponseWriter, status int, body string) {
	w.Header().Set("Content-Type", "text/plain; charset=utf-8")
	w.Header().Set("Content-Length", strconv.Itoa(len(body)+1))
	w.WriteHeader(status)
	if body != "" {
		_, _ = io.WriteString(w, body+"\n")
	}
}
