package airplan

import (
	"bytes"
	"context"
	"errors"
	"io"
	"slices"
	"testing"
	"time"
)

// storageContractBackend names one objectStore for the shared contract
// suite. Metadata is not part of the storage interface, so a backend that
// wants its storage of metadata checked supplies a reader for it; nil skips
// that assertion.
type storageContractBackend struct {
	name     string
	metadata func(t *testing.T, key string) (string, map[string]string)
}

// runStorageContract checks, through the operations callers use, that a
// storage behaves the way the rest of the package relies on. It runs against
// the filesystem store in plain unit tests and against MinIO in the
// integration test, so a difference between the two shows up as a failure
// here rather than in an upload. Every key it writes lives under one prefix,
// which it removes when it finishes. Every storage call uses ctx, so a caller's
// deadline bounds the suite; cleanup gets its own short deadline, because it
// must still run when ctx has expired.
func runStorageContract(
	t *testing.T, ctx context.Context, st *storage, backend storageContractBackend,
) {
	t.Helper()

	const prefix = "contract/"
	t.Cleanup(func() {
		cleanupCtx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
		defer cancel()
		objects, err := st.listKeys(cleanupCtx, prefix)
		if err != nil {
			t.Errorf("%s: list for cleanup: %v", backend.name, err)
			return
		}
		keys := make([]string, 0, len(objects))
		for _, object := range objects {
			keys = append(keys, object.Key)
		}
		if err := st.deleteKeys(cleanupCtx, keys); err != nil {
			t.Errorf("%s: cleanup: %v", backend.name, err)
		}
	})

	probe := func(key string) object {
		return object{
			Key:         prefix + key,
			Body:        []byte("<!doctype html><title>" + key + "</title>"),
			ContentType: "text/html; charset=utf-8",
			Metadata:    map[string]string{"title": key},
		}
	}

	t.Run("write then read", func(t *testing.T) {
		obj := probe("round-trip/page.html")
		if err := st.put(ctx, obj); err != nil {
			t.Fatalf("put: %v", err)
		}

		body, etag, contentType, err := st.getBytesWithETag(ctx, obj.Key, 0)
		if err != nil {
			t.Fatalf("getBytesWithETag: %v", err)
		}
		if !bytes.Equal(body, obj.Body) {
			t.Fatalf("body = %q, want the written bytes", body)
		}
		if etag == "" {
			t.Fatal("etag is empty; conditional writes need one")
		}
		if contentType != obj.ContentType {
			t.Fatalf("content type = %q, want %q", contentType, obj.ContentType)
		}

		gotETag, size, err := st.objectMetadata(ctx, obj.Key)
		if err != nil {
			t.Fatalf("objectMetadata: %v", err)
		}
		if gotETag != etag {
			t.Fatalf("metadata etag = %q, want %q", gotETag, etag)
		}
		if size != int64(len(obj.Body)) {
			t.Fatalf("size = %d, want %d", size, len(obj.Body))
		}

		// One open yields the body and everything a response states about it,
		// so a size can never belong to another object than the body it is
		// sent with.
		served, servedETag, servedType, servedSize, err := st.openObject(ctx, obj.Key)
		if err != nil {
			t.Fatalf("openObject: %v", err)
		}
		if servedETag != etag || servedType != obj.ContentType ||
			servedSize != int64(len(obj.Body)) {
			_ = served.Close()
			t.Fatalf("openObject = etag %q, type %q, size %d; want %q, %q, %d",
				servedETag, servedType, servedSize, etag, obj.ContentType, len(obj.Body))
		}
		servedBody, err := io.ReadAll(served)
		if err != nil {
			_ = served.Close()
			t.Fatalf("read opened object: %v", err)
		}
		if !bytes.Equal(servedBody, obj.Body) {
			_ = served.Close()
			t.Fatalf("openObject body = %q, want %q", servedBody, obj.Body)
		}
		if err := served.Close(); err != nil {
			t.Fatalf("close opened object: %v", err)
		}

		stream, _, err := st.open(ctx, obj.Key)
		if err != nil {
			t.Fatalf("open: %v", err)
		}
		defer func() { _ = stream.Close() }()
		opened, err := io.ReadAll(stream)
		if err != nil {
			t.Fatalf("read open body: %v", err)
		}
		if !bytes.Equal(opened, obj.Body) {
			t.Fatalf("open body = %q, want the written bytes", opened)
		}

		if backend.metadata == nil {
			return
		}
		storedType, stored := backend.metadata(t, obj.Key)
		if storedType != obj.ContentType || stored["title"] != "round-trip/page.html" {
			t.Fatalf(
				"stored metadata = %q %v, want %q and title round-trip/page.html",
				storedType, stored, obj.ContentType,
			)
		}
	})

	t.Run("etag follows content", func(t *testing.T) {
		obj := probe("etag/page.html")
		if err := st.put(ctx, obj); err != nil {
			t.Fatalf("put: %v", err)
		}
		_, first, _, err := st.getBytesWithETag(ctx, obj.Key, 0)
		if err != nil {
			t.Fatal(err)
		}

		replaced := obj
		replaced.Body = append(slices.Clone(obj.Body), []byte(" changed")...)
		if err := st.putConditional(ctx, replaced, first); err != nil {
			t.Fatalf("putConditional with current etag: %v", err)
		}
		_, second, _, err := st.getBytesWithETag(ctx, obj.Key, 0)
		if err != nil {
			t.Fatal(err)
		}
		if second == first {
			t.Fatal("etag did not change after the bytes changed")
		}

		// The ETag is derived from the bytes, so the same bytes rewritten
		// keep it. Callers that need a new ETag write different bytes.
		if err := st.put(ctx, replaced); err != nil {
			t.Fatalf("rewrite: %v", err)
		}
		_, third, _, err := st.getBytesWithETag(ctx, obj.Key, 0)
		if err != nil {
			t.Fatal(err)
		}
		if third != second {
			t.Fatalf("etag = %q after rewriting identical bytes, want %q", third, second)
		}
	})

	t.Run("conditional writes", func(t *testing.T) {
		obj := probe("conditional/page.html")
		if err := st.putIfAbsent(ctx, obj); err != nil {
			t.Fatalf("putIfAbsent on a new key: %v", err)
		}
		_, etag, _, err := st.getBytesWithETag(ctx, obj.Key, 0)
		if err != nil {
			t.Fatal(err)
		}

		if err := st.putIfAbsent(ctx, obj); !errors.Is(err, ErrConflict) {
			t.Fatalf("putIfAbsent on an existing key = %v, want ErrConflict", err)
		}
		if err := st.putConditional(ctx, obj, "not-the-current-etag"); !errors.Is(err, ErrConflict) {
			t.Fatalf("putConditional with a stale etag = %v, want ErrConflict", err)
		}

		changed := obj
		changed.Body = []byte("<!doctype html><title>replaced</title>")
		if err := st.putConditional(ctx, changed, etag); err != nil {
			t.Fatalf("putConditional with the current etag: %v", err)
		}
		body, etag, _, err := st.getBytesWithETag(ctx, changed.Key, 0)
		if err != nil || !bytes.Equal(body, changed.Body) {
			t.Fatalf("body after conditional write = %q, %v", body, err)
		}

		streamed := streamObject{
			Key: changed.Key, Body: bytes.NewReader(obj.Body),
			Size: int64(len(obj.Body)), ContentType: obj.ContentType,
		}
		if err := st.putStreamIfAbsent(ctx, streamed); !errors.Is(err, ErrConflict) {
			t.Fatalf("putStreamIfAbsent on an existing key = %v, want ErrConflict", err)
		}
		// A refused write publishes nothing.
		body, refusedETag, _, err := st.getBytesWithETag(ctx, changed.Key, 0)
		if err != nil || !bytes.Equal(body, changed.Body) || refusedETag != etag {
			t.Fatalf("after a refused streamed write = %q, etag %q, %v; want %q, etag %q",
				body, refusedETag, err, changed.Body, etag)
		}
		// A refused write may still have consumed the stream: S3 sends the
		// body before it evaluates the precondition. Each attempt starts
		// from the beginning, as a real caller's retry would.
		if _, err := streamed.Body.Seek(0, io.SeekStart); err != nil {
			t.Fatal(err)
		}
		if err := st.putStreamConditional(ctx, streamed, "not-the-current-etag"); !errors.Is(err, ErrConflict) {
			t.Fatalf("putStreamConditional with a stale etag = %v, want ErrConflict", err)
		}
		if _, err := streamed.Body.Seek(0, io.SeekStart); err != nil {
			t.Fatal(err)
		}
		if err := st.putStreamConditional(ctx, streamed, etag); err != nil {
			t.Fatalf("putStreamConditional with the current etag: %v", err)
		}
		body, err = st.getBytes(ctx, changed.Key, 0)
		if err != nil || !bytes.Equal(body, obj.Body) {
			t.Fatalf("body after streamed write = %q, %v", body, err)
		}
	})

	t.Run("absent key", func(t *testing.T) {
		const key = prefix + "absent/page.html"
		if _, err := st.getBytes(ctx, key, 0); !errors.Is(err, errObjectNotFound) {
			t.Fatalf("getBytes = %v, want errObjectNotFound", err)
		}
		if _, _, _, err := st.getBytesWithETag(ctx, key, 0); !errors.Is(err, errObjectNotFound) {
			t.Fatalf("getBytesWithETag = %v, want errObjectNotFound", err)
		}
		var dst bytes.Buffer
		if err := st.getTo(ctx, key, &dst); !errors.Is(err, errObjectNotFound) {
			t.Fatalf("getTo = %v, want errObjectNotFound", err)
		}
		if _, _, err := st.open(ctx, key); !errors.Is(err, errObjectNotFound) {
			t.Fatalf("open = %v, want errObjectNotFound", err)
		}
		if _, _, _, err := st.openWithETag(ctx, key); !errors.Is(err, errObjectNotFound) {
			t.Fatalf("openWithETag = %v, want errObjectNotFound", err)
		}
		if _, _, err := st.objectMetadata(ctx, key); !errors.Is(err, errObjectNotFound) {
			t.Fatalf("objectMetadata = %v, want errObjectNotFound", err)
		}
		if err := st.deleteObject(ctx, key); err != nil {
			t.Fatalf("deleteObject on an absent key = %v, want nil", err)
		}
		if err := st.deleteMarker(ctx, key); err != nil {
			t.Fatalf("deleteMarker on an absent key = %v, want nil", err)
		}
	})

	t.Run("bounded read", func(t *testing.T) {
		obj := probe("bounded/page.html")
		if err := st.put(ctx, obj); err != nil {
			t.Fatalf("put: %v", err)
		}
		body, err := st.getBytes(ctx, obj.Key, 4)
		if err != nil {
			t.Fatal(err)
		}
		if want := obj.Body[:5]; !bytes.Equal(body, want) {
			t.Fatalf("bounded body = %q, want the first five bytes %q", body, want)
		}
	})

	t.Run("listing", func(t *testing.T) {
		// "a.txt" sorts after the directory "a" in a directory walk but before
		// "a/b" as a whole key. A key nested under another key is left out:
		// the filesystem store cannot hold both a file and a directory of
		// the same name.
		want := []string{
			prefix + "list/a.txt",
			prefix + "list/a/b",
			prefix + "list/ab",
			prefix + "list/b/c/d",
		}
		for _, key := range want {
			if err := st.put(ctx, object{Key: key, Body: []byte(key), ContentType: "text/plain"}); err != nil {
				t.Fatalf("put %s: %v", key, err)
			}
		}
		// "listx" shares the characters of the prefix without being under
		// it, and must stay out of the result.
		if err := st.put(ctx, object{Key: prefix + "listx", Body: []byte("x")}); err != nil {
			t.Fatalf("put outside the prefix: %v", err)
		}

		objects, err := st.listKeys(ctx, prefix+"list/")
		if err != nil {
			t.Fatalf("listKeys: %v", err)
		}
		got := make([]string, 0, len(objects))
		for _, object := range objects {
			got = append(got, object.Key)
		}
		if !slices.Equal(got, want) {
			t.Fatalf("listed keys = %v, want %v", got, want)
		}
		for _, object := range objects {
			if object.Size != int64(len(object.Key)) {
				t.Errorf("%s: size = %d, want %d", object.Key, object.Size, len(object.Key))
			}
			if object.LastModified.IsZero() {
				t.Errorf("%s: LastModified is zero", object.Key)
			}
			if object.LastModified.After(time.Now().Add(time.Minute)) {
				t.Errorf("%s: LastModified = %s, which is in the future", object.Key, object.LastModified)
			}
		}
	})

	t.Run("deletes", func(t *testing.T) {
		keys := []string{
			prefix + "delete/a.html",
			prefix + "delete/deep/b.html",
			prefix + "delete/deep/c.html",
		}
		for _, key := range keys {
			if err := st.put(ctx, object{Key: key, Body: []byte(key)}); err != nil {
				t.Fatalf("put %s: %v", key, err)
			}
		}

		if err := st.deleteKeys(ctx, keys[1:]); err != nil {
			t.Fatalf("deleteKeys: %v", err)
		}
		if err := st.deleteMarker(ctx, keys[0]); err != nil {
			t.Fatalf("deleteMarker: %v", err)
		}

		objects, err := st.listKeys(ctx, prefix+"delete/")
		if err != nil {
			t.Fatalf("listKeys: %v", err)
		}
		if len(objects) != 0 {
			t.Fatalf("objects left under the prefix: %+v", objects)
		}
		for _, key := range keys {
			if _, err := st.getBytes(ctx, key, 0); !errors.Is(err, errObjectNotFound) {
				t.Errorf("getBytes %s after delete = %v, want errObjectNotFound", key, err)
			}
		}
		if err := st.deleteKeys(ctx, nil); err != nil {
			t.Errorf("deleteKeys with no keys = %v, want nil", err)
		}
	})
}
