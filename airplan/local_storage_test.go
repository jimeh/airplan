package airplan

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/binary"
	"encoding/hex"
	"encoding/json"
	"errors"
	"io"
	"os"
	"path/filepath"
	"runtime"
	"slices"
	"strconv"
	"strings"
	"sync"
	"testing"
)

// newTestLocalStorage returns a filesystem store in a fresh temporary
// directory that has passed its readiness check.
func newTestLocalStorage(t *testing.T) *localStorage {
	t.Helper()

	return newTestLocalStorageIn(t, filepath.Join(t.TempDir(), "storage"))
}

// newTestLocalStorageIn returns a store rooted at dir without touching the
// filesystem, so a test can start from a store that does not exist yet.
func newTestLocalStorageIn(t *testing.T, dir string) *localStorage {
	t.Helper()

	store, err := newLocalStorage(dir)
	if err != nil {
		t.Fatalf("newLocalStorage returned error: %v", err)
	}
	if err := store.checkReady(context.Background()); err != nil {
		t.Fatalf("checkReady returned error: %v", err)
	}
	return store
}

// newUnwrittenLocalStorage returns a store whose directory does not exist.
func newUnwrittenLocalStorage(t *testing.T) *localStorage {
	t.Helper()

	store, err := newLocalStorage(filepath.Join(t.TempDir(), "storage"))
	if err != nil {
		t.Fatalf("newLocalStorage returned error: %v", err)
	}
	return store
}

// readStoredTrailer decodes the trailer of key's object file directly from disk,
// independently of the store's own reader.
func readStoredTrailer(t *testing.T, store *localStorage, key string) objectTrailer {
	t.Helper()

	file, err := os.Open(filepath.Join(
		store.dir, filepath.FromSlash(localObjectPath(key)),
	))
	if err != nil {
		t.Fatalf("open object file: %v", err)
	}
	defer func() { _ = file.Close() }()
	trailer, err := readObjectTrailer(file)
	if err != nil {
		t.Fatalf("read trailer: %v", err)
	}
	return trailer
}

func TestLocalStorageContract(t *testing.T) {
	store := newTestLocalStorage(t)
	runStorageContract(t, context.Background(), &storage{store: store}, storageContractBackend{
		name: "filesystem",
		metadata: func(t *testing.T, key string) (string, map[string]string) {
			t.Helper()

			trailer := readStoredTrailer(t, store, key)
			return trailer.ContentType, trailer.Metadata
		},
	})
}

// A key is stored as data, never used as a path, so every key S3 can hold can
// be stored: ones a filesystem would fold together, ones that would be a file
// and a directory at once, and ones made only of path syntax.
func TestLocalStorageKeysAreNotPaths(t *testing.T) {
	store := newTestLocalStorage(t)
	st := &storage{store: store}
	ctx := context.Background()

	keys := []string{
		"a/Report.txt", "a/report.txt", "a/b", "a/b/c", "a//b", ".", "..",
		"../escape", "trailing/", " question?", `back\slash`, "café",
	}
	for _, key := range keys {
		if err := store.putConditionalHeaders(
			ctx, object{Key: key, Body: []byte("body of " + key)}, "", false,
		); err != nil {
			t.Fatalf("put %q: %v", key, err)
		}
	}
	for _, key := range keys {
		body, err := st.getBytes(ctx, key, 0)
		if err != nil || string(body) != "body of "+key {
			t.Errorf("get %q = %q, %v; want its own body", key, body, err)
		}
	}
	listed, err := store.listKeys(ctx, "")
	if err != nil {
		t.Fatal(err)
	}
	var got []string
	for _, object := range listed {
		got = append(got, object.Key)
	}
	slices.Sort(keys)
	if !slices.Equal(got, keys) {
		t.Fatalf("listed keys = %q, want %q", got, keys)
	}
	// Each prefix sees exactly the keys that start with it.
	if listed, err = store.listKeys(ctx, "a/b"); err != nil || len(listed) != 2 {
		t.Errorf("listKeys \"a/b\" = %+v, %v; want a/b and a/b/c", listed, err)
	}

	// Deleting one of two near-identical keys leaves the other untouched.
	if err := store.deleteObject(ctx, "a/report.txt"); err != nil {
		t.Fatal(err)
	}
	if _, err := st.getBytes(ctx, "a/report.txt", 0); !errors.Is(err, errObjectNotFound) {
		t.Errorf("get after delete = %v, want errObjectNotFound", err)
	}
	if body, err := st.getBytes(ctx, "a/Report.txt", 0); err != nil || len(body) == 0 {
		t.Errorf("the other case-variant was lost: %q, %v", body, err)
	}
}

// The S3 backend does not classify an if-match write against an absent key
// as a conflict, so this case is checked for the filesystem store alone.
func TestLocalStorageIfMatchOnAbsentKeyIsConflict(t *testing.T) {
	store := newTestLocalStorage(t)
	ctx := context.Background()

	err := store.putConditionalHeaders(
		ctx, object{Key: "absent.html", Body: []byte("x")}, "any-etag", false,
	)
	if !errors.Is(err, ErrConflict) {
		t.Fatalf("if-match write on an absent key = %v, want ErrConflict", err)
	}
	if _, _, err := store.objectMetadata(ctx, "absent.html"); !errors.Is(err, errObjectNotFound) {
		t.Fatalf("objectMetadata after a refused write = %v, want errObjectNotFound", err)
	}
}

// The if-absent claim is what makes an upload the only writer of its key, and
// the lock is what makes the claim hold under contention.
func TestLocalStorageIfAbsentWritesAreExclusive(t *testing.T) {
	store := newTestLocalStorage(t)
	ctx := context.Background()

	const writers = 32
	results := make(chan error, writers)
	var started sync.WaitGroup
	started.Add(writers)
	release := make(chan struct{})
	for range writers {
		go func() {
			started.Done()
			<-release
			results <- store.putConditionalHeaders(
				ctx, object{Key: "claim.html", Body: []byte("mine")}, "", true,
			)
		}()
	}
	started.Wait()
	close(release)

	var succeeded, refused int
	for range writers {
		switch err := <-results; {
		case err == nil:
			succeeded++
		case errors.Is(err, ErrConflict):
			refused++
		default:
			t.Fatalf("putIfAbsent = %v, want success or ErrConflict", err)
		}
	}
	if succeeded != 1 || refused != writers-1 {
		t.Fatalf("%d writers succeeded and %d were refused, want 1 and %d",
			succeeded, refused, writers-1)
	}
}

func TestLocalStorageRejectsTruncatedStream(t *testing.T) {
	store := newTestLocalStorage(t)
	ctx := context.Background()

	err := store.putStreamConditionalHeaders(ctx, streamObject{
		Key: "truncated.html", Body: bytes.NewReader([]byte("abc")),
		Size: 10, ContentType: "text/plain",
	}, "", false)
	if err == nil || !strings.Contains(err.Error(), "input was truncated") {
		t.Fatalf("put of a short stream = %v, want a truncation error", err)
	}
	if _, _, err := store.objectMetadata(ctx, "truncated.html"); !errors.Is(err, errObjectNotFound) {
		t.Fatalf("objectMetadata after a failed write = %v, want errObjectNotFound", err)
	}
	// A failed first attempt must leave the key writable afterwards.
	if err := store.putConditionalHeaders(
		ctx, object{Key: "truncated.html", Body: []byte("complete")}, "", true,
	); err != nil {
		t.Fatalf("if-absent write after a failed write: %v", err)
	}
}

// A stream starts at its reader's current position and is read exactly once,
// so a source that cannot be rewound is still stored correctly.
func TestLocalStorageStreamStartsAtCurrentPosition(t *testing.T) {
	store := newTestLocalStorage(t)
	ctx := context.Background()

	source := bytes.NewReader([]byte("SKIP-MEpayload"))
	if _, err := source.Seek(int64(len("SKIP-ME")), io.SeekStart); err != nil {
		t.Fatal(err)
	}
	if err := store.putStreamConditionalHeaders(ctx, streamObject{
		Key: "streamed.html", Body: source, Size: 7, ContentType: "text/plain",
	}, "", false); err != nil {
		t.Fatalf("putStream: %v", err)
	}
	body, _, _, size, err := store.openWithETag(ctx, "streamed.html")
	if err != nil {
		t.Fatalf("openWithETag: %v", err)
	}
	defer func() { _ = body.Close() }()
	stored, err := io.ReadAll(body)
	if err != nil || string(stored) != "payload" || size != 7 {
		t.Fatalf("streamed object = %q with size %d, %v; want \"payload\" with size 7",
			stored, size, err)
	}
}

// The stored ETag must be the hash of the bytes that were published. The
// test takes the hash the store computed independently of the store's reader.
func TestLocalStorageETagMatchesPublishedBytes(t *testing.T) {
	store := newTestLocalStorage(t)
	ctx := context.Background()

	if err := store.putStreamConditionalHeaders(ctx, streamObject{
		Key: "hashed.html", Body: bytes.NewReader([]byte("published bytes")),
		Size: int64(len("published bytes")), ContentType: "text/plain",
	}, "", false); err != nil {
		t.Fatal(err)
	}
	// Computed independently of the store's own hashing.
	digest := sha256.Sum256([]byte("published bytes"))
	sum := hex.EncodeToString(digest[:])
	if trailer := readStoredTrailer(t, store, "hashed.html"); trailer.ETag != sum {
		t.Fatalf("stored ETag = %q, want %q", trailer.ETag, sum)
	}
	if etag, _, err := store.objectMetadata(ctx, "hashed.html"); err != nil || etag != sum {
		t.Fatalf("objectMetadata ETag = %q, %v; want %q", etag, err, sum)
	}
}

// Deleting a key that was never stored is not an error, as it is not on S3.
func TestLocalStorageDeleteOfAbsentKeyIsNotAnError(t *testing.T) {
	store := newTestLocalStorage(t)
	ctx := context.Background()

	if err := store.deleteObject(ctx, "never-stored.html"); err != nil {
		t.Fatalf("deleteObject of an absent key = %v, want nil", err)
	}
	if err := store.deleteKeys(ctx, []string{"absent", "also-absent"}); err != nil {
		t.Fatalf("deleteKeys of absent keys = %v, want nil", err)
	}
}

// A store that has never been written must stay absent: read-only work
// neither needs nor creates the storage directory.
func TestLocalStorageReadsNeverCreateTheStorageDirectory(t *testing.T) {
	store := newUnwrittenLocalStorage(t)
	st := &storage{store: store}
	ctx := context.Background()

	if _, err := st.getBytes(ctx, "plan.html", 0); !errors.Is(err, errObjectNotFound) {
		t.Errorf("getBytes on a missing store = %v, want errObjectNotFound", err)
	}
	if _, _, err := store.objectMetadata(ctx, "plan.html"); !errors.Is(err, errObjectNotFound) {
		t.Errorf("objectMetadata on a missing store = %v, want errObjectNotFound", err)
	}
	listed, err := store.listKeys(ctx, "")
	if err != nil || len(listed) != 0 {
		t.Errorf("listKeys on a missing store = %+v, %v, want empty and no error", listed, err)
	}
	if _, err := os.Stat(store.dir); !errors.Is(err, os.ErrNotExist) {
		t.Fatalf("a read created the storage directory: %v", err)
	}

	// The first write and the explicit readiness check each create it.
	if err := store.putConditionalHeaders(
		ctx, object{Key: "plan.html", Body: []byte("plan")}, "", false,
	); err != nil {
		t.Fatal(err)
	}
	if _, err := os.Stat(store.dir); err != nil {
		t.Fatalf("a write did not create the storage directory: %v", err)
	}
	fresh := newUnwrittenLocalStorage(t)
	if err := fresh.checkReady(ctx); err != nil {
		t.Fatalf("checkReady on a missing store: %v", err)
	}
	if _, err := os.Stat(fresh.dir); err != nil {
		t.Fatalf("checkReady did not create the storage directory: %v", err)
	}
}

// checkReady is the server's guarantee that uploads will be able to write. A
// directory that exists but cannot be written must fail it. Windows grants
// directory-write access through an ACL rather than the mode bits this test
// changes, so the check is made on Unix only.
func TestLocalStorageCheckReadyRejectsUnwritableDirectory(t *testing.T) {
	if runtime.GOOS == "windows" {
		t.Skip("directory mode bits do not revoke write access on Windows")
	}
	if os.Geteuid() == 0 {
		t.Skip("the superuser can write to a read-only directory")
	}
	store := newUnwrittenLocalStorage(t)
	if err := os.MkdirAll(store.dir, 0o700); err != nil {
		t.Fatal(err)
	}
	if err := os.Chmod(store.dir, 0o500); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = os.Chmod(store.dir, 0o700) })

	if err := store.checkReady(context.Background()); err == nil {
		t.Fatal("checkReady passed on a read-only storage directory")
	}
}

// touchRecorder is an input that records whether anything read or rewound
// it.
type touchRecorder struct {
	reader  *strings.Reader
	touched bool
}

func (r *touchRecorder) Read(p []byte) (int, error) {
	r.touched = true
	return r.reader.Read(p)
}

func (r *touchRecorder) Seek(offset int64, whence int) (int64, error) {
	r.touched = true
	return r.reader.Seek(offset, whence)
}

// Every local operation that reads input and then writes confirms the store
// is writable first (SPEC.md §7), so a storage_dir that cannot hold a store
// fails without consuming the input.
func TestLocalUploadsCheckStorageBeforeReadingInput(t *testing.T) {
	ctx := context.Background()
	for _, test := range []struct {
		name   string
		upload func(client *Client, input *touchRecorder) error
	}{
		{"document", func(client *Client, input *touchRecorder) error {
			_, err := client.Upload(ctx, Input{Reader: input, Name: "plan.md"})
			return err
		}},
		{"document bundle", func(client *Client, input *touchRecorder) error {
			_, err := client.UploadDocument(ctx, DocumentInput{
				Entry: PageInput{Reader: input, Path: "plan.md"},
			})
			return err
		}},
		{"collection", func(client *Client, input *touchRecorder) error {
			_, err := client.UploadFiles(ctx, FilesInput{Files: []FileInput{{
				Name: "notes.txt", Reader: input, Size: 6,
			}}})
			return err
		}},
		{"revision", func(client *Client, input *touchRecorder) error {
			_, err := client.CreateDocumentRevision(ctx, CreateDocumentRevisionInput{
				Target:   "abcdefghijklmnopqrstuvwxyz/plan.html",
				Document: DocumentInput{Entry: PageInput{Reader: input, Path: "plan.md"}},
			})
			return err
		}},
		{"update", func(client *Client, input *touchRecorder) error {
			_, err := client.UpdateDocument(ctx, UpdateDocumentInput{
				Target: "abcdefghijklmnopqrstuvwxyz/plan.html",
				Input:  Input{Reader: input, Name: "plan.md"},
			})
			return err
		}},
	} {
		t.Run(test.name, func(t *testing.T) {
			storage := filepath.Join(t.TempDir(), "storage")
			if err := os.WriteFile(storage, []byte("not a directory"), 0o600); err != nil {
				t.Fatal(err)
			}
			client, err := New(ctx, &Config{
				Backend: BackendLocal, StorageDir: storage,
				PublicBaseURL: "https://plans.example.com", Repository: "none",
				ManifestPath: filepath.Join(t.TempDir(), "manifest.jsonl"),
			})
			if err != nil {
				t.Fatal(err)
			}
			input := &touchRecorder{reader: strings.NewReader("notes\n")}
			err = test.upload(client, input)
			if err == nil || !strings.Contains(err.Error(), "create storage directory") {
				t.Fatalf("upload into a file = %v, want a storage directory error", err)
			}
			if input.touched {
				t.Fatal("the upload read its input before checking the storage directory")
			}
		})
	}
}

// writeRawObjectFile writes an object file by hand: its body, the bytes of
// its trailer's JSON, and the footer length given. It lets a test produce
// files the store itself would never write.
func writeRawObjectFile(t *testing.T, body, trailer []byte, footer uint64) *os.File {
	t.Helper()

	file, err := os.CreateTemp(t.TempDir(), "object")
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = file.Close() })
	var footerBytes [8]byte
	binary.BigEndian.PutUint64(footerBytes[:], footer)
	if _, err := file.Write(bytes.Join([][]byte{body, trailer, footerBytes[:]}, nil)); err != nil {
		t.Fatal(err)
	}
	if _, err := file.Seek(0, io.SeekStart); err != nil {
		t.Fatal(err)
	}
	return file
}

func TestLocalStorageRejectsMalformedTrailer(t *testing.T) {
	valid := func(overrides ...string) []byte {
		t.Helper()

		trailer := objectTrailer{
			Key: "plan.html", ContentType: "text/plain", Size: 1,
			ETag: hex.EncodeToString(bytes.Repeat([]byte{7}, sha256.Size)),
		}
		encoded, err := json.Marshal(trailer)
		if err != nil {
			t.Fatal(err)
		}
		for _, override := range overrides {
			encoded = bytes.Replace(encoded, []byte(`"size":1`), []byte(override), 1)
		}
		return encoded
	}
	trailer := valid()

	for _, test := range []struct {
		name   string
		file   func(t *testing.T) *os.File
		reason string
	}{
		{
			name: "footer length with its high bit set",
			file: func(t *testing.T) *os.File {
				return writeRawObjectFile(t, []byte("x"), trailer, 1<<63)
			},
			reason: "a negative length would pass every bound after conversion",
		},
		{
			name: "footer length beyond the trailer limit",
			file: func(t *testing.T) *os.File {
				return writeRawObjectFile(t, []byte("x"), trailer, uint64(localTrailerLimit)+1)
			},
		},
		{
			name: "trailer length larger than the file",
			file: func(t *testing.T) *os.File {
				return writeRawObjectFile(t, []byte("x"), trailer, uint64(len(trailer))+100)
			},
		},
		{
			name: "file shorter than the footer",
			file: func(t *testing.T) *os.File {
				// Written directly: writeRawObjectFile always appends a
				// full footer, which would pass the short-file guard.
				file, err := os.CreateTemp(t.TempDir(), "object")
				if err != nil {
					t.Fatal(err)
				}
				t.Cleanup(func() { _ = file.Close() })
				if _, err := file.WriteString("abcd"); err != nil {
					t.Fatal(err)
				}
				if _, err := file.Seek(0, io.SeekStart); err != nil {
					t.Fatal(err)
				}
				return file
			},
			reason: "four bytes cannot hold the eight-byte footer",
		},
		{
			name: "trailer body length does not match the file",
			file: func(t *testing.T) *os.File {
				return writeRawObjectFile(t, []byte("x"), valid(`"size":5`), uint64(len(trailer)))
			},
		},
		{
			name: "ETag not in the stored hex form",
			file: func(t *testing.T) *os.File {
				malformed := bytes.Replace(valid(),
					[]byte(hex.EncodeToString(bytes.Repeat([]byte{7}, sha256.Size))),
					[]byte("not-a-digest"), 1)
				return writeRawObjectFile(t, []byte("x"), malformed, uint64(len(malformed)))
			},
			reason: "an ETag is handed to writers as an if-match value",
		},
		{
			name: "trailer that is not JSON",
			file: func(t *testing.T) *os.File {
				return writeRawObjectFile(t, []byte("x"), []byte("{not json"), 9)
			},
		},
	} {
		t.Run(test.name, func(t *testing.T) {
			file := test.file(t)
			_, err := readObjectTrailer(file)
			if !errors.Is(err, errObjectCorrupt) {
				t.Fatalf("readObjectTrailer = %v, want errObjectCorrupt", err)
			}
		})
	}

	// The same file written correctly is accepted.
	file := writeRawObjectFile(t, []byte("x"), trailer, uint64(len(trailer)))
	if _, err := readObjectTrailer(file); err != nil {
		t.Fatalf("readObjectTrailer of a well-formed file = %v", err)
	}
}

// A listing considers only files at the path an object's key hashes to.
// Anything else in the objects tree, such as a readiness probe left behind by
// a crash, is neither listed nor an error. A file at a valid object path that
// cannot be read as an object fails the listing loudly instead: skipping it
// would hand back a listing that silently lacks an entry.
func TestLocalStorageListingIgnoresFilesThatAreNotObjects(t *testing.T) {
	store := newTestLocalStorage(t)
	ctx := context.Background()
	if err := store.putConditionalHeaders(
		ctx, object{Key: "plan.html", Body: []byte("plan")}, "", false,
	); err != nil {
		t.Fatal(err)
	}

	objects := filepath.Join(store.dir, localObjectsDir)
	for _, name := range []string{
		filepath.Join(objects, ".probe-left-behind"),
		filepath.Join(objects, "zz", "0123"),
		filepath.Join(objects, "not-hex", strings.Repeat("a", 64)),
		filepath.Join(objects, "ab", strings.Repeat("c", 64)),
		// Only the exact two-level layout holds objects. A file whose own
		// directory looks like a shard but sits one level deeper is not one.
		filepath.Join(objects, "nested", "ab", "ab"+strings.Repeat("c", 62)),
	} {
		if err := os.MkdirAll(filepath.Dir(name), 0o700); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(name, []byte("not an object file"), 0o600); err != nil {
			t.Fatal(err)
		}
	}
	listed, err := store.listKeys(ctx, "")
	if err != nil || len(listed) != 1 || listed[0].Key != "plan.html" {
		t.Fatalf("listKeys = %+v, %v; want only plan.html", listed, err)
	}

	// A file at a genuine object path must be a readable object.
	broken := filepath.Join(store.dir, filepath.FromSlash(localObjectPath("broken.html")))
	if err := os.MkdirAll(filepath.Dir(broken), 0o700); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(broken, []byte("not an object file"), 0o600); err != nil {
		t.Fatal(err)
	}
	_, err = store.listKeys(ctx, "")
	if !errors.Is(err, errObjectCorrupt) {
		t.Fatalf("listKeys with an unreadable object file = %v, want errObjectCorrupt", err)
	}
	// The error names the file, so an operator can find it.
	if !strings.Contains(err.Error(), strconv.Quote(broken)) {
		t.Fatalf("listKeys error %q does not name %q", err, broken)
	}
}

// A case-insensitive filesystem resolves an object's lowercase path to an
// entry whose name differs only in case, so targeted reads reach it. A
// listing matches names exactly, so it refuses such an entry rather than
// omit an object that reads and writes can see. Each case is built directly,
// which needs no case-insensitive filesystem.
func TestLocalStorageListingRefusesCaseVariantsOfTheLayout(t *testing.T) {
	ctx := context.Background()
	// A key whose shard directory name has a letter, so it has an uppercase
	// spelling.
	var key, shard, digest string
	for index := 0; shard == strings.ToUpper(shard); index++ {
		key = "case-" + strconv.Itoa(index) + ".html"
		shard, digest, _ = strings.Cut(
			strings.TrimPrefix(localObjectPath(key), localObjectsDir+"/"), "/",
		)
	}

	for _, test := range []struct {
		name string
		// relative is the variant's slash-separated path below objects/, and
		// failing is the path the listing must name.
		relative, failing string
	}{
		{
			name:     "object file",
			relative: shard + "/" + strings.ToUpper(digest),
			failing:  shard + "/" + strings.ToUpper(digest),
		},
		{
			name:     "shard directory",
			relative: strings.ToUpper(shard) + "/" + digest,
			failing:  strings.ToUpper(shard),
		},
	} {
		t.Run(test.name, func(t *testing.T) {
			store := newTestLocalStorage(t)
			if err := store.putConditionalHeaders(
				ctx, object{Key: key, Body: []byte("plan")}, "", false,
			); err != nil {
				t.Fatal(err)
			}
			data, err := os.ReadFile(store.objectFilePath(localObjectPath(key)))
			if err != nil {
				t.Fatal(err)
			}
			if err := os.RemoveAll(filepath.Join(store.dir, localObjectsDir, shard)); err != nil {
				t.Fatal(err)
			}
			variant := filepath.Join(store.dir, localObjectsDir, filepath.FromSlash(test.relative))
			if err := os.MkdirAll(filepath.Dir(variant), 0o700); err != nil {
				t.Fatal(err)
			}
			if err := os.WriteFile(variant, data, 0o600); err != nil {
				t.Fatal(err)
			}

			failing := filepath.Join(store.dir, localObjectsDir, filepath.FromSlash(test.failing))
			_, err = store.listKeys(ctx, "")
			if err == nil || !strings.Contains(err.Error(), strconv.Quote(failing)) {
				t.Fatalf("listKeys with a case variant = %v, want an error naming %q", err, failing)
			}
		})
	}
}

// A directory where an object file belongs is reported as corrupt by a
// targeted read, so a listing refuses it too, naming it, rather than walking
// into it and omitting the object. Delete decides purge protection from the
// listing, so an omission there would skip the protection check.
func TestLocalStorageListingRefusesDirectoryAtObjectPath(t *testing.T) {
	ctx := context.Background()
	shard, digest, _ := strings.Cut(
		strings.TrimPrefix(localObjectPath("a/protected"), localObjectsDir+"/"), "/",
	)
	for _, test := range []struct{ name, digest string }{
		{"exact", digest},
		{"case variant", strings.ToUpper(digest)},
	} {
		t.Run(test.name, func(t *testing.T) {
			store := newTestLocalStorage(t)
			if err := store.putConditionalHeaders(
				ctx, object{Key: "a/x.html", Body: []byte("plan")}, "", false,
			); err != nil {
				t.Fatal(err)
			}
			directory := filepath.Join(store.dir, localObjectsDir, shard, test.digest)
			if err := os.MkdirAll(directory, 0o700); err != nil {
				t.Fatal(err)
			}
			_, err := store.listKeys(ctx, "a/")
			if err == nil || !strings.Contains(err.Error(), strconv.Quote(directory)) {
				t.Fatalf("listKeys with a directory at an object path = %v, want an error naming %q", err, directory)
			}
			if test.digest == digest {
				if _, _, err := store.objectMetadata(ctx, "a/protected"); !errors.Is(err, errObjectCorrupt) {
					t.Fatalf("objectMetadata of a directory = %v, want errObjectCorrupt", err)
				}
			}
		})
	}
}

// An unconditional write replaces whatever file is at the object's path
// without reading it, as an S3 PUT replaces any object: a corrupt file and a
// file holding another key's trailer are both overwritten. A conditional
// write still has to read the current file and fails closed on it.
func TestLocalStorageUnconditionalWriteReplacesUnreadableFile(t *testing.T) {
	ctx := context.Background()
	store := newTestLocalStorage(t)
	if err := store.putConditionalHeaders(
		ctx, object{Key: "other.html", Body: []byte("other")}, "", false,
	); err != nil {
		t.Fatal(err)
	}
	copied, err := os.ReadFile(store.objectFilePath(localObjectPath("other.html")))
	if err != nil {
		t.Fatal(err)
	}

	for _, test := range []struct {
		name     string
		contents []byte
		put      func(key string, body []byte) error
	}{
		{"corrupt file", []byte("not an object file"), func(key string, body []byte) error {
			return store.putConditionalHeaders(ctx, object{Key: key, Body: body}, "", false)
		}},
		{"another key's file", copied, func(key string, body []byte) error {
			return store.putStreamConditionalHeaders(ctx, streamObject{
				Key: key, Body: bytes.NewReader(body), Size: int64(len(body)),
			}, "", false)
		}},
	} {
		t.Run(test.name, func(t *testing.T) {
			key := strings.ReplaceAll(test.name, " ", "-") + ".html"
			file := store.objectFilePath(localObjectPath(key))
			if err := os.MkdirAll(filepath.Dir(file), 0o700); err != nil {
				t.Fatal(err)
			}
			if err := os.WriteFile(file, test.contents, 0o600); err != nil {
				t.Fatal(err)
			}
			err := store.putConditionalHeaders(ctx, object{
				Key: key, Body: []byte("conditional"),
			}, strings.Repeat("0", 64), false)
			if !errors.Is(err, errObjectCorrupt) {
				t.Fatalf("conditional write over %s = %v, want errObjectCorrupt", test.name, err)
			}

			if err := test.put(key, []byte("replacement")); err != nil {
				t.Fatalf("unconditional write over %s: %v", test.name, err)
			}
			got, err := st(store).getBytes(ctx, key, 0)
			if err != nil || string(got) != "replacement" {
				t.Fatalf("read after the write = %q, %v; want the replacement", got, err)
			}
		})
	}
}

// A trailer is only trusted together with the file name it is stored under.
// An object file copied to another key's path must not make that key appear.
func TestLocalStorageListingRejectsTrailerAtAnotherKeysPath(t *testing.T) {
	store := newTestLocalStorage(t)
	ctx := context.Background()
	if err := store.putConditionalHeaders(
		ctx, object{Key: "original.html", Body: []byte("original")}, "", false,
	); err != nil {
		t.Fatal(err)
	}
	data, err := os.ReadFile(filepath.Join(
		store.dir, filepath.FromSlash(localObjectPath("original.html")),
	))
	if err != nil {
		t.Fatal(err)
	}
	copied := filepath.Join(store.dir, filepath.FromSlash(localObjectPath("copied.html")))
	if err := os.MkdirAll(filepath.Dir(copied), 0o700); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(copied, data, 0o600); err != nil {
		t.Fatal(err)
	}

	// Every read through the copied name fails closed, as a listing does: the
	// stored key does not match the name, so the file is not that object,
	// and reporting the key absent would hide the damage. Each error names
	// the file.
	assertCorrupt := func(operation string, err error) {
		t.Helper()

		if !errors.Is(err, errObjectCorrupt) || errors.Is(err, errObjectNotFound) {
			t.Errorf("%s of a copied object = %v, want errObjectCorrupt", operation, err)
			return
		}
		if !strings.Contains(err.Error(), strconv.Quote(copied)) {
			t.Errorf("%s error %q does not name %q", operation, err, copied)
		}
	}
	_, err = st(store).getBytes(ctx, "copied.html", 0)
	assertCorrupt("getBytes", err)
	_, _, err = store.objectMetadata(ctx, "copied.html")
	assertCorrupt("objectMetadata", err)
	// A conditional write reads the current trailer under the lock first.
	assertCorrupt("conditional put", store.putConditionalHeaders(ctx, object{
		Key: "copied.html", Body: []byte("replacement"),
	}, strings.Repeat("0", 64), false))
	_, err = store.listKeys(ctx, "")
	assertCorrupt("listKeys", err)
}

// A listing must reach every object a targeted read can reach. Reads resolve
// symbolic links, so the walk refuses one rather than skip it, and names the
// path. A symbolic link to the storage directory itself keeps working.
func TestLocalStorageListingRefusesSymbolicLinks(t *testing.T) {
	ctx := context.Background()
	symlink := func(t *testing.T, target, link string) {
		t.Helper()

		if err := os.Symlink(target, link); err != nil {
			t.Skipf("symbolic links are unavailable: %v", err)
		}
	}
	put := func(t *testing.T, store *localStorage, key string) {
		t.Helper()

		if err := store.putConditionalHeaders(
			ctx, object{Key: key, Body: []byte(key)}, "", false,
		); err != nil {
			t.Fatal(err)
		}
	}

	t.Run("storage directory", func(t *testing.T) {
		store := newTestLocalStorage(t)
		put(t, store, "plan.html")
		link := filepath.Join(t.TempDir(), "linked-storage")
		symlink(t, store.dir, link)
		linked, err := newLocalStorage(link)
		if err != nil {
			t.Fatal(err)
		}
		listed, err := linked.listKeys(ctx, "")
		if err != nil || len(listed) != 1 || listed[0].Key != "plan.html" {
			t.Fatalf("listKeys through a linked storage directory = %+v, %v", listed, err)
		}
	})

	for _, test := range []struct {
		name string
		// link replaces part of a store holding plan.html with a symbolic
		// link and returns the link's path.
		link func(t *testing.T, store *localStorage) string
	}{
		{
			name: "objects directory",
			link: func(t *testing.T, store *localStorage) string {
				objects := filepath.Join(store.dir, localObjectsDir)
				moved := filepath.Join(t.TempDir(), "objects")
				if err := os.Rename(objects, moved); err != nil {
					t.Fatal(err)
				}
				symlink(t, moved, objects)
				return objects
			},
		},
		{
			name: "shard directory",
			link: func(t *testing.T, store *localStorage) string {
				shard := filepath.Join(store.dir, filepath.FromSlash(
					parentDir(localObjectPath("plan.html")),
				))
				moved := filepath.Join(t.TempDir(), "shard")
				if err := os.Rename(shard, moved); err != nil {
					t.Fatal(err)
				}
				symlink(t, moved, shard)
				return shard
			},
		},
		{
			name: "object file",
			link: func(t *testing.T, store *localStorage) string {
				file := filepath.Join(store.dir, filepath.FromSlash(
					localObjectPath("plan.html"),
				))
				moved := filepath.Join(t.TempDir(), "object")
				if err := os.Rename(file, moved); err != nil {
					t.Fatal(err)
				}
				symlink(t, moved, file)
				return file
			},
		},
	} {
		t.Run(test.name, func(t *testing.T) {
			store := newTestLocalStorage(t)
			put(t, store, "plan.html")
			link := test.link(t, store)
			_, err := store.listKeys(ctx, "")
			if err == nil || !strings.Contains(err.Error(), strconv.Quote(link)) {
				t.Fatalf("listKeys with %s linked = %v, want an error naming %q",
					test.name, err, link)
			}
		})
	}
}

// blockingSource yields its first chunk, then blocks until its context is
// cancelled, then keeps yielding bytes, as a slow network body would.
type blockingSource struct {
	ctx     context.Context
	first   []byte
	blocked chan struct{}
	reads   int
}

func (s *blockingSource) Read(p []byte) (int, error) {
	s.reads++
	if s.reads == 1 {
		return copy(p, s.first), nil
	}
	if s.reads == 2 {
		close(s.blocked)
		<-s.ctx.Done()
	}
	return copy(p, "more"), nil
}

// Seek satisfies streamObject's body type. The store reads a stream once from
// its current position and never seeks it.
func (s *blockingSource) Seek(int64, int) (int64, error) {
	return 0, errors.New("blockingSource does not seek")
}

// A write cancelled while its copy is blocked publishes nothing: the previous
// object stays readable and the staged file is removed.
func TestLocalStorageCancelledWriteNeverPublishes(t *testing.T) {
	store := newTestLocalStorage(t)
	const key = "plan.html"
	if err := store.putConditionalHeaders(context.Background(), object{
		Key: key, Body: []byte("previous"),
	}, "", false); err != nil {
		t.Fatal(err)
	}

	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	source := &blockingSource{
		ctx: ctx, first: []byte("partial"), blocked: make(chan struct{}),
	}
	go func() {
		<-source.blocked
		cancel()
	}()
	err := store.putStreamConditionalHeaders(ctx, streamObject{
		Key: key, Body: source, Size: 1 << 20,
	}, "", false)
	if !errors.Is(err, context.Canceled) {
		t.Fatalf("cancelled write = %v, want context.Canceled", err)
	}

	got, err := st(store).getBytes(context.Background(), key, 0)
	if err != nil || string(got) != "previous" {
		t.Fatalf("object after a cancelled write = %q, %v; want the previous body", got, err)
	}
	staged, err := os.ReadDir(filepath.Join(store.dir, localTempDir))
	if err != nil || len(staged) != 0 {
		t.Fatalf("staging directory after a cancelled write = %v, %v; want it empty", staged, err)
	}
}

func TestLocalStorageListingHonoursCancellation(t *testing.T) {
	store := newTestLocalStorage(t)
	if err := store.putConditionalHeaders(context.Background(), object{
		Key: "plan.html", Body: []byte("plan"),
	}, "", false); err != nil {
		t.Fatal(err)
	}
	ctx, cancel := context.WithCancel(context.Background())
	cancel()
	if _, err := store.listKeys(ctx, ""); !errors.Is(err, context.Canceled) {
		t.Fatalf("listKeys with a cancelled context = %v, want context.Canceled", err)
	}
}

// cancelWhenContext cancels itself once cancelled returns true, checked
// whenever Err or Done is called. It lets a test cancel at an observable
// point inside an operation, such as after its first deletion, without
// timing, and Err and Done always agree because both read the same
// cancellable context.
type cancelWhenContext struct {
	context.Context
	cancel    context.CancelFunc
	cancelled func() bool
}

func newCancelWhenContext(t *testing.T, cancelled func() bool) cancelWhenContext {
	t.Helper()

	ctx, cancel := context.WithCancel(context.Background())
	t.Cleanup(cancel)
	return cancelWhenContext{Context: ctx, cancel: cancel, cancelled: cancelled}
}

func (c cancelWhenContext) check() {
	if c.cancelled() {
		c.cancel()
	}
}

func (c cancelWhenContext) Err() error {
	c.check()
	return c.Context.Err()
}

func (c cancelWhenContext) Done() <-chan struct{} {
	c.check()
	return c.Context.Done()
}

// A batch deletion cancelled after its first key stops there: the first
// object is gone and every later one is untouched.
func TestLocalStorageCancelledBatchDeleteStopsBetweenKeys(t *testing.T) {
	store := newTestLocalStorage(t)
	keys := []string{"first.html", "second.html", "third.html"}
	for _, key := range keys {
		if err := store.putConditionalHeaders(context.Background(), object{
			Key: key, Body: []byte(key),
		}, "", false); err != nil {
			t.Fatal(err)
		}
	}
	firstPath := filepath.Join(store.dir, filepath.FromSlash(localObjectPath(keys[0])))
	ctx := newCancelWhenContext(t, func() bool {
		_, err := os.Stat(firstPath)
		return errors.Is(err, os.ErrNotExist)
	})
	if err := store.deleteKeys(ctx, keys); !errors.Is(err, context.Canceled) {
		t.Fatalf("interrupted deleteKeys = %v, want context.Canceled", err)
	}
	listed, err := store.listKeys(context.Background(), "")
	if err != nil {
		t.Fatal(err)
	}
	var remaining []string
	for _, info := range listed {
		remaining = append(remaining, info.Key)
	}
	if !slices.Equal(remaining, keys[1:]) {
		t.Fatalf("objects after an interrupted batch = %v, want %v", remaining, keys[1:])
	}
}

// st wraps a store in the storage operations the rest of the package uses.
func st(store *localStorage) *storage {
	return &storage{store: store}
}

// The readiness probe is renamed into the objects directory the way a real
// write is, and must leave nothing behind there.
func TestLocalStorageCheckReadyLeavesNoProbeBehind(t *testing.T) {
	store := newUnwrittenLocalStorage(t)
	if err := store.checkReady(context.Background()); err != nil {
		t.Fatal(err)
	}
	entries, err := os.ReadDir(filepath.Join(store.dir, localObjectsDir))
	if err != nil {
		t.Fatal(err)
	}
	if len(entries) != 0 {
		t.Fatalf("objects directory holds %d entries after the readiness check", len(entries))
	}
}

// A reader that already has an object open keeps reading the object it
// opened after the object is replaced. This is what lets the store publish a
// new generation with one rename while readers never lock. It relies on the
// operating system allowing a file to be renamed over one that is open.
func TestLocalStorageOpenReaderSurvivesReplacement(t *testing.T) {
	store := newTestLocalStorage(t)
	ctx := context.Background()
	const key = "replaced/page.html"
	put := func(body string) {
		t.Helper()

		if err := store.putConditionalHeaders(
			ctx, object{Key: key, Body: []byte(body), ContentType: "text/html"},
			"", false,
		); err != nil {
			t.Fatal(err)
		}
	}
	put("the old body, which is long enough to tell apart from the new one")

	oldBody, _, _, oldSize, err := store.openWithETag(ctx, key)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = oldBody.Close() }()

	put("the new body")

	// The old reader has not read anything yet, so everything it returns
	// must come from the generation it opened.
	remaining, err := io.ReadAll(oldBody)
	if err != nil || string(remaining) != "the old body, which is long enough to tell apart from the new one" {
		t.Fatalf("the open reader returned %q, %v; want the complete old body", remaining, err)
	}
	if oldSize != int64(len("the old body, which is long enough to tell apart from the new one")) {
		t.Errorf("size reported to the open reader = %d", oldSize)
	}

	newBody, _, _, newSize, err := store.openWithETag(ctx, key)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = newBody.Close() }()
	current, err := io.ReadAll(newBody)
	if err != nil || string(current) != "the new body" || newSize != int64(len("the new body")) {
		t.Fatalf("a new open returned %q with size %d, %v; want the complete new body",
			current, newSize, err)
	}
}
