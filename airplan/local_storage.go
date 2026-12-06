package airplan

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/binary"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"unicode/utf8"
)

// localStorage keeps an objectStore in one directory:
//
//	<dir>/objects/<h[0:2]>/<h>   one file per object
//	<dir>/tmp/                   staged files awaiting their rename
//	<dir>/storage.lock           the cross-process mutation lock
//
// h is the lowercase hexadecimal SHA-256 of the exact bytes of the object's
// key. A key never becomes a filesystem path. That is what lets the store
// hold any key S3 can hold: one that differs from another only in case or in
// Unicode normalisation, one that contains "." or ".." or a repeated slash,
// one with characters a filesystem refuses, or two keys such as "a/b" and
// "a/b/c" that would have to be a file and a directory at once.
//
// An object file is the raw object bytes followed by a trailer. The trailer is
// one JSON object (the key, ETag, content type, metadata, and the length of
// the object bytes) followed by an eight-byte big-endian length of that JSON.
// The trailer comes last because the ETag is the hash of the bytes, which is
// only known once they have been written; a write therefore reads its source
// exactly once, streaming it into the staging file while hashing it.
type localStorage struct {
	dir string

	// afterDelete, when set, runs after each key a batch deletion removes.
	// It is a test hook that lets a test act at that exact boundary.
	afterDelete func(key string)
}

var _ objectStore = (*localStorage)(nil)

const (
	localObjectsDir = "objects"
	localTempDir    = "tmp"
	localLockName   = "storage.lock"

	// localTrailerLengthBytes is the size of the fixed-size suffix that holds
	// the length of the trailer's JSON.
	localTrailerLengthBytes = 8

	// localTrailerLimit bounds the trailer's JSON on both write and read. A
	// trailer holds a key, a content type, a hash and a small string map, so
	// a longer one was not written by this store.
	localTrailerLimit = 64 << 10
)

// objectTrailer is the JSON object stored after an object's bytes.
type objectTrailer struct {
	Key         string            `json:"key"`
	ContentType string            `json:"content_type"`
	ETag        string            `json:"etag"`
	Metadata    map[string]string `json:"metadata,omitempty"`
	// Size is the length of the object bytes that precede the trailer.
	Size int64 `json:"size"`
}

// newLocalStorage returns a store rooted at dir. Nothing is created here: the
// directory comes into existence on the first readiness check or write, so
// read-only work against a never-written store leaves no trace.
func newLocalStorage(dir string) (*localStorage, error) {
	if dir == "" {
		return nil, errors.New("airplan: storage_dir is empty")
	}
	absolute, err := filepath.Abs(dir)
	if err != nil {
		return nil, fmt.Errorf("airplan: storage_dir %q: %w", dir, err)
	}
	return &localStorage{dir: absolute}, nil
}

// localObjectPath maps a key to its file. Two leading hexadecimal characters
// form a directory so that one directory does not hold every object.
func localObjectPath(key string) string {
	sum := sha256.Sum256([]byte(key))
	digest := hex.EncodeToString(sum[:])
	return localObjectsDir + "/" + digest[:2] + "/" + digest
}

// validateLocalKey rejects the two keys this store cannot round-trip: an
// empty key, and one that is not valid UTF-8. The key is stored inside the
// file's trailer as JSON, which cannot reproduce invalid UTF-8, and an object
// whose trailer names another key reads as corrupt (see checkStoredKey), so
// such a key is refused when it is written rather than stored and never read
// back. Every other key is stored exactly as given, because it is never used
// as a path.
func validateLocalKey(key string) error {
	if key == "" || !utf8.ValidString(key) {
		return fmt.Errorf("airplan: invalid object key %q", key)
	}
	return nil
}

// root opens the storage directory as an os.Root. Every file name is resolved
// inside that root, and none is derived from user input: object files are
// named by hash and the staging files by random names. The root is still
// used so that a bug in the store cannot reach outside the storage directory.
// It is opened per call, so a storage directory removed underneath a running
// process surfaces as an error instead of silently targeting the deleted
// directory. A missing directory surfaces with fs.ErrNotExist and is never
// created by a caller of this function.
func (s *localStorage) root() (*os.Root, error) {
	root, err := os.OpenRoot(s.dir)
	if err != nil {
		return nil, fmt.Errorf(
			"airplan: open storage directory %q: %w", s.dir, err,
		)
	}
	return root, nil
}

// withLock runs a mutation while holding the storage directory's exclusive
// cross-process lock. Every write and delete takes it, not only the
// conditional ones: a precondition is only sound if "read the current ETag"
// and "replace the object" happen as one step. Taking the lock creates the
// storage directory through its lock file, which is why no read takes it.
func (s *localStorage) withLock(
	ctx context.Context, fn func(root *os.Root) error,
) error {
	lockPath := filepath.Join(s.dir, localLockName)
	return withFileLock(ctx, lockPath, "storage", func() error {
		root, err := s.root()
		if err != nil {
			return err
		}
		defer func() { _ = root.Close() }()
		return fn(root)
	})
}

// checkReady prepares the store for writes: it creates the directories, and
// under the same lock and in the same directory a real write uses, it creates
// and removes a file. A directory that exists but is read-only fails here,
// before the operation renders or stores anything. StorageReady and every
// operation that stores input call it (see Client.ensureWritableStorage); the
// lazy initialization that also runs before read-only operations does not,
// which is what keeps a read from creating the directory.
func (s *localStorage) checkReady(ctx context.Context) error {
	return s.withLock(ctx, func(root *os.Root) error {
		for _, dir := range []string{localObjectsDir, localTempDir} {
			if err := root.MkdirAll(dir, 0o700); err != nil {
				return fmt.Errorf(
					"airplan: prepare storage directory %q: %w", s.dir, err,
				)
			}
		}
		probe, err := stageLocalProbe(root)
		if err != nil {
			return fmt.Errorf(
				"airplan: prepare storage directory %q: %w", s.dir, err,
			)
		}
		if err := root.Remove(probe); err != nil {
			return fmt.Errorf(
				"airplan: prepare storage directory %q: %w", s.dir, err,
			)
		}
		return nil
	})
}

// parentDir returns everything before the last slash of a root-relative path.
func parentDir(path string) string {
	return path[:strings.LastIndexByte(path, '/')]
}

// stageLocalProbe proves the store can publish an object the way a real write
// does: it stages a file in the staging directory and renames it into the
// objects directory. The probe's name lies outside the shape object files
// have, so a listing ignores it if a crash leaves it behind. It returns the
// probe's root-relative name.
func stageLocalProbe(root *os.Root) (string, error) {
	name, err := RandomDirName()
	if err != nil {
		return "", err
	}
	staged := localTempDir + "/" + name
	file, err := root.OpenFile(
		staged, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0o600,
	)
	if err != nil {
		return "", err
	}
	if err := file.Close(); err != nil {
		return "", err
	}
	probe := localObjectsDir + "/.probe-" + name
	if err := root.Rename(staged, probe); err != nil {
		_ = root.Remove(staged)
		return "", err
	}
	return probe, nil
}

// localReadError gives an absent object the same shape the S3 backend reports,
// so callers see one not-found form across backends. Absence covers a missing
// storage directory and a missing file. The operation name is kept in the
// message, as the S3 backend does.
func localReadError(operation, key string, err error) error {
	if errors.Is(err, errObjectNotFound) || errors.Is(err, fs.ErrNotExist) {
		return fmt.Errorf(
			"airplan: %s object %q: %w", operation, key, errObjectNotFound,
		)
	}
	return fmt.Errorf("airplan: %s object %q: %w", operation, key, err)
}

// errObjectCorrupt reports an object file that does not hold the layout this
// store writes. It is a storage failure and never a not-found: a file is
// present and cannot be read as an object.
var errObjectCorrupt = errors.New("object file is not a complete object")

// objectFileError names the object file a trailer or corruption error came
// from, so an operator can find it. path is the file's absolute path. Hosted
// responses never carry this text (SPEC.md §11).
func objectFileError(path string, err error) error {
	return fmt.Errorf("object file %q: %w", path, err)
}

// objectFilePath returns the absolute path of the file root-relative name
// names, for error messages.
func (s *localStorage) objectFilePath(name string) string {
	return filepath.Join(s.dir, filepath.FromSlash(name))
}

// readObjectTrailer reads the trailer of an opened object file. The file
// offset is left at zero, so the object bytes can be read from the start.
func readObjectTrailer(file *os.File) (objectTrailer, error) {
	info, err := file.Stat()
	if err != nil {
		return objectTrailer{}, err
	}
	size := info.Size()
	if size < localTrailerLengthBytes {
		return objectTrailer{}, errObjectCorrupt
	}
	var lengthBytes [localTrailerLengthBytes]byte
	if _, err := file.ReadAt(
		lengthBytes[:], size-localTrailerLengthBytes,
	); err != nil {
		return objectTrailer{}, err
	}
	//
	// The length is compared as the unsigned value it was read as. Converting
	// it first would turn a length with its high bit set into a negative
	// number that passes every bound and then fails a slice allocation.
	length := binary.BigEndian.Uint64(lengthBytes[:])
	if length > uint64(localTrailerLimit) ||
		length > uint64(size)-localTrailerLengthBytes {
		return objectTrailer{}, errObjectCorrupt
	}
	encoded := make([]byte, length)
	if _, err := file.ReadAt(
		encoded, size-localTrailerLengthBytes-int64(length),
	); err != nil {
		return objectTrailer{}, err
	}
	var trailer objectTrailer
	if err := json.Unmarshal(encoded, &trailer); err != nil {
		return objectTrailer{}, fmt.Errorf("%w: %v", errObjectCorrupt, err)
	}
	if trailer.Size != size-localTrailerLengthBytes-int64(length) {
		return objectTrailer{}, errObjectCorrupt
	}
	// The ETag is handed back to writers as an if-match value, so a trailer
	// without one in the exact form this store writes cannot be trusted.
	if !isLowerHex(trailer.ETag, sha256.Size*2) {
		return objectTrailer{}, errObjectCorrupt
	}
	return trailer, nil
}

// isLowerHex reports whether text is exactly length lowercase hexadecimal
// digits.
func isLowerHex(text string, length int) bool {
	if len(text) != length {
		return false
	}
	for i := 0; i < len(text); i++ {
		digit := text[i]
		if (digit < '0' || digit > '9') && (digit < 'a' || digit > 'f') {
			return false
		}
	}
	return true
}

// objectBody is the object bytes of an opened object file. Closing it closes
// the file.
type objectBody struct {
	reader io.Reader
	file   *os.File
}

func (b *objectBody) Read(p []byte) (int, error) { return b.reader.Read(p) }
func (b *objectBody) Close() error               { return b.file.Close() }

// openLocalObjectFile opens the root-relative name for reading and confirms
// that it is a regular file. Every read of an object file goes through it:
// targeted reads, metadata reads, the write precondition, and listings. The
// open never waits on an entry that is not a regular file, such as a FIFO,
// and such an entry is errObjectCorrupt. A link inside the storage directory
// is resolved as os.Root resolves it.
func openLocalObjectFile(root *os.Root, name string) (*os.File, error) {
	file, err := root.OpenFile(name, os.O_RDONLY|localOpenNonblock, 0)
	if err != nil {
		return nil, err
	}
	info, err := file.Stat()
	if err == nil && !info.Mode().IsRegular() {
		err = fmt.Errorf("%w: not a regular file", errObjectCorrupt)
	}
	if err != nil {
		_ = file.Close()
		return nil, err
	}
	return file, nil
}

// openObject opens key's file and reads its trailer. An absent file is
// errObjectNotFound. A present file that is not a regular file, whose trailer
// cannot be read, or whose trailer names another key is an error that names
// the file. The file offset is left at zero.
func (s *localStorage) openObject(
	root *os.Root, key string,
) (*os.File, objectTrailer, error) {
	name := localObjectPath(key)
	file, err := openLocalObjectFile(root, name)
	if errors.Is(err, fs.ErrNotExist) {
		return nil, objectTrailer{}, errObjectNotFound
	}
	if err != nil {
		return nil, objectTrailer{}, objectFileError(s.objectFilePath(name), err)
	}
	trailer, err := readObjectTrailer(file)
	if err == nil {
		err = checkStoredKey(trailer, key)
	}
	if err != nil {
		_ = file.Close()
		return nil, objectTrailer{}, objectFileError(s.objectFilePath(name), err)
	}
	return file, trailer, nil
}

// openObjectFile returns key's trailer and a reader over the object bytes.
// The size in the trailer is that of the bytes in this very file, so it can
// never describe another generation of the object.
func (s *localStorage) openObjectFile(
	root *os.Root, key string,
) (objectTrailer, *objectBody, error) {
	file, trailer, err := s.openObject(root, key)
	if err != nil {
		return objectTrailer{}, nil, err
	}
	return trailer, &objectBody{
		reader: io.LimitReader(file, trailer.Size), file: file,
	}, nil
}

// checkLocalWritePrecondition applies an if-match-ETag or if-absent condition
// against the trailer that is current under the lock. A write with neither
// condition is unconditional, as it is on S3: it replaces whatever file is at
// the object's path, a corrupt one included, without reading it.
func (s *localStorage) checkLocalWritePrecondition(
	root *os.Root, key, ifMatch string, ifNoneMatch bool,
) error {
	if ifMatch == "" && !ifNoneMatch {
		return nil
	}
	current, err := s.readCurrentTrailer(root, key)
	switch {
	case errors.Is(err, errObjectNotFound):
		// Nothing can match an ETag for an object that does not exist.
		if ifMatch != "" {
			return fmt.Errorf("%w: %q", ErrConflict, key)
		}
	case err != nil:
		return err
	case ifNoneMatch:
		return fmt.Errorf("%w: %q", ErrConflict, key)
	case ifMatch != current.ETag:
		return fmt.Errorf("%w: %q", ErrConflict, key)
	}
	return nil
}

// readCurrentTrailer returns the trailer of key's file, or errObjectNotFound
// when key has no object.
func (s *localStorage) readCurrentTrailer(
	root *os.Root, key string,
) (objectTrailer, error) {
	file, trailer, err := s.openObject(root, key)
	if err != nil {
		return objectTrailer{}, err
	}
	_ = file.Close()
	return trailer, nil
}

// checkStoredKey reports an object file as corrupt when its trailer names a
// key other than the one requested. The path is derived from the requested
// key, so an honest store reaches this only through a hash collision, which is
// not a practical concern; a file copied or renamed to another object's path
// reaches it too. Either way the file is not the requested object, and a
// listing refuses the same file, so a targeted read fails closed instead of
// reporting the object absent.
func checkStoredKey(trailer objectTrailer, key string) error {
	if trailer.Key != key {
		return errObjectCorrupt
	}
	return nil
}

func (s *localStorage) putConditionalHeaders(
	ctx context.Context, obj object, ifMatch string, ifNoneMatch bool,
) error {
	if err := validateLocalKey(obj.Key); err != nil {
		return err
	}
	return s.withLock(ctx, func(root *os.Root) error {
		if err := s.checkLocalWritePrecondition(
			root, obj.Key, ifMatch, ifNoneMatch,
		); err != nil {
			return err
		}
		return s.commitLocalObject(
			ctx, root, obj.Key, obj.ContentType, obj.Metadata,
			newBytesReader(obj.Body), int64(len(obj.Body)),
		)
	})
}

func (s *localStorage) putStreamConditionalHeaders(
	ctx context.Context, obj streamObject, ifMatch string, ifNoneMatch bool,
) error {
	if obj.Body == nil {
		return fmt.Errorf("airplan: put object %q: nil reader", obj.Key)
	}
	if err := validateLocalKey(obj.Key); err != nil {
		return err
	}
	return s.withLock(ctx, func(root *os.Root) error {
		if err := s.checkLocalWritePrecondition(
			root, obj.Key, ifMatch, ifNoneMatch,
		); err != nil {
			return err
		}
		return s.commitLocalObject(
			ctx, root, obj.Key, obj.ContentType, obj.Metadata,
			obj.Body, obj.Size,
		)
	})
}

// commitLocalObject publishes size bytes of source under key.
//
// The source is streamed exactly once, into a staging file, while its hash is
// computed. The ETag written into the trailer is therefore the hash of the
// bytes that were published, and a source that cannot be rewound can still be
// stored. The staged file is flushed to stable storage and then renamed over
// the target, which is the only step that makes the new object visible, so a
// reader sees either the previous object or the new one. The caller holds the
// lock.
//
// Every failure before the rename, including a context cancelled during the
// copy or observed just before the rename, removes the staged file and
// publishes nothing. The rename is the publication point: once it succeeds
// the write has succeeded, even if the context is cancelled in the moment
// between the final check and the rename. The directory syncs that follow
// make the new entries durable where the platform and filesystem support
// it; they are best effort and never fail a published write.
func (s *localStorage) commitLocalObject(
	ctx context.Context, root *os.Root, key, contentType string,
	metadata map[string]string, source io.Reader, size int64,
) error {
	target := localObjectPath(key)
	err := root.MkdirAll(parentDir(target), 0o700)
	if err == nil {
		err = root.MkdirAll(localTempDir, 0o700)
	}
	if err != nil {
		return fmt.Errorf("airplan: put object %q: %w", key, err)
	}

	name, err := RandomDirName()
	if err != nil {
		return fmt.Errorf("airplan: put object %q: %w", key, err)
	}
	staged := localTempDir + "/" + name
	// Staging inside the storage directory guarantees the final rename never
	// crosses a filesystem, which is the only way a rename can publish a
	// complete object in one step.
	file, err := root.OpenFile(staged, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0o600)
	if err != nil {
		return fmt.Errorf("airplan: put object %q: %w", key, err)
	}
	_, err = writeObjectFile(
		file, key, contentType, metadata, contextReader{ctx, source}, size,
	)
	if err == nil {
		err = file.Sync()
	}
	if err == nil {
		err = file.Close()
	} else {
		_ = file.Close()
	}
	if err == nil {
		err = ctx.Err()
	}
	if err == nil {
		err = root.Rename(staged, target)
	}
	if err != nil {
		_ = root.Remove(staged)
		return fmt.Errorf("airplan: put object %q: %w", key, err)
	}

	s.syncPublishedDirs(root, parentDir(target))
	return nil
}

// syncPublishedDirs flushes, after a rename, every directory whose entries a
// write to a fresh store may have created: the shard directory, the objects
// directory, the storage directory, and the storage directory's parent. The
// storage directory itself can be created by the lock file, and the objects
// directory by the readiness check, so the syncs do not depend on which step
// created what. They are best effort: some platforms, Windows among them,
// and some filesystems cannot sync a directory, and the object is already
// published, so every error is ignored.
func (s *localStorage) syncPublishedDirs(root *os.Root, shard string) {
	for _, dir := range []string{shard, localObjectsDir, "."} {
		file, err := root.Open(dir)
		if err != nil {
			continue
		}
		_ = file.Sync()
		_ = file.Close()
	}
	file, err := os.Open(filepath.Dir(s.dir))
	if err != nil {
		return
	}
	_ = file.Sync()
	_ = file.Close()
}

// contextReader fails a read once its context is done, so a copy from a
// source that keeps producing bytes stops at the next read after a
// cancellation.
type contextReader struct {
	ctx    context.Context
	source io.Reader
}

func (r contextReader) Read(p []byte) (int, error) {
	if err := r.ctx.Err(); err != nil {
		return 0, err
	}
	return r.source.Read(p)
}

// writeObjectFile writes size bytes of source and then the trailer to the
// staged file.
func writeObjectFile(
	file *os.File, key, contentType string, metadata map[string]string,
	source io.Reader, size int64,
) (objectTrailer, error) {
	// The copy is bounded to the declared size, so a growing source cannot
	// append bytes that were not declared, and a source that holds fewer
	// bytes than it declared is reported as truncated.
	hasher := sha256.New()
	written, err := io.Copy(
		io.MultiWriter(file, hasher), io.LimitReader(source, size),
	)
	if err != nil {
		return objectTrailer{}, err
	}
	if written != size {
		return objectTrailer{}, fmt.Errorf(
			"input was truncated (%d of %d bytes)", written, size,
		)
	}
	trailer := objectTrailer{
		Key: key, ContentType: contentType, Metadata: metadata,
		ETag: hex.EncodeToString(hasher.Sum(nil)), Size: size,
	}
	encoded, err := json.Marshal(trailer)
	if err != nil {
		return objectTrailer{}, fmt.Errorf(
			"airplan: encode trailer of %q: %w", key, err,
		)
	}
	if len(encoded) > localTrailerLimit {
		return objectTrailer{}, fmt.Errorf(
			"airplan: metadata of %q exceeds %d bytes", key, localTrailerLimit,
		)
	}
	var lengthBytes [localTrailerLengthBytes]byte
	binary.BigEndian.PutUint64(lengthBytes[:], uint64(len(encoded)))
	for _, part := range [][]byte{encoded, lengthBytes[:]} {
		if _, err := file.Write(part); err != nil {
			return objectTrailer{}, err
		}
	}
	return trailer, nil
}

// newBytesReader returns a reader over body. It exists so the byte-slice and
// stream variants of a write share one code path.
func newBytesReader(body []byte) io.Reader {
	return bytes.NewReader(body)
}

func (s *localStorage) openWithETag(
	ctx context.Context, key string,
) (io.ReadCloser, string, string, int64, error) {
	if err := validateLocalKey(key); err != nil {
		return nil, "", "", 0, err
	}
	root, err := s.root()
	if err != nil {
		return nil, "", "", 0, localReadError("get", key, err)
	}
	defer func() { _ = root.Close() }()

	trailer, body, err := s.openObjectFile(root, key)
	if err != nil {
		return nil, "", "", 0, localReadError("get", key, err)
	}
	return body, trailer.ETag, trailer.ContentType, trailer.Size, nil
}

func (s *localStorage) objectMetadata(
	ctx context.Context, key string,
) (string, int64, error) {
	if err := validateLocalKey(key); err != nil {
		return "", 0, err
	}
	root, err := s.root()
	if err != nil {
		return "", 0, localReadError("inspect", key, err)
	}
	defer func() { _ = root.Close() }()

	trailer, err := s.readCurrentTrailer(root, key)
	if err != nil {
		return "", 0, localReadError("inspect", key, err)
	}
	return trailer.ETag, trailer.Size, nil
}

// removeLocalObject deletes key's file. Deleting an absent key is not an
// error, as it is not on S3.
func removeLocalObject(root *os.Root, key string) error {
	if err := root.Remove(localObjectPath(key)); err != nil && !errors.Is(err, fs.ErrNotExist) {
		return err
	}
	return nil
}

func (s *localStorage) deleteObject(ctx context.Context, key string) error {
	if err := validateLocalKey(key); err != nil {
		return err
	}
	return s.withLock(ctx, func(root *os.Root) error {
		return removeLocalObject(root, key)
	})
}

func (s *localStorage) deleteKeys(ctx context.Context, keys []string) error {
	for _, key := range keys {
		if err := validateLocalKey(key); err != nil {
			return err
		}
	}
	return s.withLock(ctx, func(root *os.Root) error {
		for _, key := range keys {
			// A cancelled batch stops between keys: every key before this
			// one is deleted and none after it is touched.
			if err := ctx.Err(); err != nil {
				return fmt.Errorf("airplan: delete %q: %w", key, err)
			}
			if err := removeLocalObject(root, key); err != nil {
				return fmt.Errorf("airplan: delete %q: %w", key, err)
			}
			if s.afterDelete != nil {
				s.afterDelete(key)
			}
		}
		return nil
	})
}

// listKeys returns the objects whose key starts with prefix, in
// lexicographic byte order of the whole key, which is the order
// ListObjectsV2 returns.
//
// Object files are named by hash, so a key cannot be read from a path and a
// prefix cannot narrow the walk. Every object file is therefore opened and
// its trailer read on every listing, whatever the prefix: one listing costs
// one read per stored object. That is acceptable for a single-user store and
// is the price of storing any key S3 can hold.
//
// A store that has never been written lists as empty. A file that disappears
// while the walk is in progress is skipped: it has been deleted, and its
// removal is not a failure of the listing. A file that is present but cannot
// be read as an object fails the listing, because skipping it would hand back
// a listing that silently lacks an entry.
//
// For the same reason the walk follows no symbolic link. A targeted read
// resolves a link to reach an object, so a listing that skipped one could
// miss an object that reads succeed on. An objects directory that is itself
// a symbolic link or not a directory, and a symbolic link or any other entry
// that is neither a regular file nor a directory beneath it, fail the listing
// and name the offending path. A symbolic link at or above the storage
// directory is not inspected and keeps working. A shard directory or object
// file whose name matches the layout except for the case of its letters fails
// the listing too, because a case-insensitive filesystem lets a targeted read
// reach it.
//
// The walk and every open go through one os.Root, so a storage_dir symbolic
// link that is repointed during a listing cannot make the walk enumerate one
// directory while the opens read another.
func (s *localStorage) listKeys(
	ctx context.Context, prefix string,
) ([]objectInfo, error) {
	root, err := s.root()
	if err != nil {
		if errors.Is(err, fs.ErrNotExist) {
			return nil, nil
		}
		return nil, fmt.Errorf("airplan: list objects %q: %w", prefix, err)
	}
	defer func() { _ = root.Close() }()

	objectsInfo, err := root.Lstat(localObjectsDir)
	if err != nil {
		if errors.Is(err, fs.ErrNotExist) {
			return nil, nil
		}
		return nil, fmt.Errorf("airplan: list objects %q: %w", prefix, err)
	}
	if !objectsInfo.IsDir() {
		return nil, fmt.Errorf(
			"airplan: list objects %q: %q is not a directory",
			prefix, s.objectFilePath(localObjectsDir),
		)
	}

	var out []objectInfo
	walkErr := fs.WalkDir(root.FS(), localObjectsDir, func(
		name string, entry fs.DirEntry, err error,
	) error {
		// name is slash-separated and relative to the storage directory;
		// path is the absolute form that error messages name.
		path := s.objectFilePath(name)
		if err != nil {
			if errors.Is(err, fs.ErrNotExist) && name != localObjectsDir {
				return nil
			}
			return err
		}
		if err := ctx.Err(); err != nil {
			return err
		}
		if !entry.IsDir() && !entry.Type().IsRegular() {
			return fmt.Errorf(
				"%q is not a regular file or directory", path,
			)
		}
		relative := strings.TrimPrefix(
			strings.TrimPrefix(name, localObjectsDir), "/",
		)
		if isObjectLayoutCaseVariant(relative, entry.IsDir()) {
			return fmt.Errorf(
				"%q differs only in case from the object layout, which "+
					"uses lowercase hexadecimal names", path,
			)
		}
		if entry.IsDir() {
			// A targeted read of an object whose path holds a directory
			// reports it as corrupt, so a listing must not walk past it.
			if _, atObject := objectFileDigest(strings.ToLower(relative)); atObject {
				return fmt.Errorf(
					"%q is a directory where an object file belongs", path,
				)
			}
			return nil
		}
		// Only a file at the path an object's key hashes to can be an
		// object. Anything else in the tree, such as a probe file or a
		// file left by an older layout, is not listed and is not an error.
		digest, isObject := objectFileDigest(relative)
		if !isObject {
			return nil
		}
		info, err := listObjectInfo(root, digest)
		if err != nil {
			// The file was deleted between the walk and the open.
			if errors.Is(err, fs.ErrNotExist) {
				return nil
			}
			return objectFileError(path, err)
		}
		if strings.HasPrefix(info.Key, prefix) {
			out = append(out, info)
		}
		return nil
	})
	if walkErr != nil {
		if errors.Is(walkErr, fs.ErrNotExist) {
			return nil, fmt.Errorf(
				"airplan: list objects %q: storage directory disappeared: %w",
				prefix, walkErr,
			)
		}
		return nil, fmt.Errorf(
			"airplan: list objects %q: %w", prefix, walkErr,
		)
	}
	sort.Slice(out, func(i, j int) bool { return out[i].Key < out[j].Key })
	return out, nil
}

// objectFileDigest reports whether a file is where an object's key hash puts
// it. relative is the file's slash-separated path below the objects
// directory, and must be exactly a directory of two hexadecimal characters
// and a file named with the full 64-character digest, which begins with
// those two. It returns the digest the file name encodes.
func objectFileDigest(relative string) (string, bool) {
	directory, name, found := strings.Cut(relative, "/")
	if !found || !isLowerHex(directory, 2) ||
		!isLowerHex(name, sha256.Size*2) ||
		!strings.HasPrefix(name, directory) {
		return "", false
	}
	return name, true
}

// isObjectLayoutCaseVariant reports whether relative, a slash-separated path
// below the objects directory, would be a shard directory (when dir is true)
// or an object file but for the case of its letters. A case-insensitive
// filesystem, the default on Windows and macOS, resolves an object's
// lowercase path to such an entry, so targeted reads and the write
// precondition would reach an object that a listing, which matches names
// exactly, would silently omit.
func isObjectLayoutCaseVariant(relative string, dir bool) bool {
	lower := strings.ToLower(relative)
	if lower == relative {
		return false
	}
	if dir {
		return isLowerHex(lower, 2)
	}
	_, isObject := objectFileDigest(lower)
	return isObject
}

// listObjectInfo reads one object file's key and size from its trailer and
// its modification time from the same open file. digest is the hexadecimal
// hash the file's name encodes.
func listObjectInfo(root *os.Root, digest string) (objectInfo, error) {
	file, err := openLocalObjectFile(
		root, localObjectsDir+"/"+digest[:2]+"/"+digest,
	)
	if err != nil {
		return objectInfo{}, err
	}
	defer func() { _ = file.Close() }()
	// A file's key is not known until its trailer is read, which is why the
	// key of a listed object is the one its trailer names. That key must
	// hash to the file's own name; otherwise the file is not the object it
	// claims to be.
	trailer, err := readObjectTrailer(file)
	if err != nil {
		return objectInfo{}, err
	}
	stored := sha256.Sum256([]byte(trailer.Key))
	if hex.EncodeToString(stored[:]) != digest {
		return objectInfo{}, errObjectCorrupt
	}
	info, err := file.Stat()
	if err != nil {
		return objectInfo{}, err
	}
	return objectInfo{
		Key: trailer.Key, Size: trailer.Size, LastModified: info.ModTime(),
	}, nil
}
