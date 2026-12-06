package airplan

import (
	"bytes"
	"context"
	"io"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"sync"
	"testing"
)

// newObjectServer starts a real HTTP server over a local storage directory
// holding one page and one marker. A real server matters here: the path
// decoding under test is done by net/http before the handler runs.
func newObjectServer(t *testing.T) (*httptest.Server, string) {
	t.Helper()

	dir := t.TempDir()
	client, err := New(context.Background(), &Config{
		Backend: BackendLocal, StorageDir: dir,
		PublicBaseURL: "https://plans.example.com", Repository: "none",
		ManifestPath: filepath.Join(t.TempDir(), "manifest.jsonl"),
	})
	if err != nil {
		t.Fatal(err)
	}
	if err := client.StorageReady(context.Background()); err != nil {
		t.Fatal(err)
	}
	const page = "abcdefghij0123456789/page.html"
	for key, body := range map[string]string{
		page:                                 "<!doctype html><title>Plan</title>",
		"abcdefghij0123456789/.airplan.json": `{"schema":"airplan-marker"}`,
		"abcdefghij0123456789/notes.txt":     "plain notes",
	} {
		if err := client.st.put(context.Background(), object{
			Key: key, Body: []byte(body),
			ContentType: map[string]string{
				page: "text/html; charset=utf-8",
			}[key],
		}); err != nil {
			t.Fatal(err)
		}
	}
	// The local store can hold keys whose spelling is not a plain path. They
	// are stored here so the handler tests can prove such a key is never
	// served, even though it exists.
	for _, key := range []string{
		"abcdefghij0123456789//double.html",
		"abcdefghij0123456789/./dot.html",
		"../outside.html",
	} {
		if err := client.st.put(context.Background(), object{
			Key: key, Body: []byte("stored under an unservable key"),
		}); err != nil {
			t.Fatal(err)
		}
	}
	// The handler reads through the same lazy storage the client just
	// initialized.
	handler, err := NewStoredObjectHandler(client)
	if err != nil {
		t.Fatal(err)
	}
	server := httptest.NewServer(handler)
	t.Cleanup(server.Close)
	return server, page
}

func get(t *testing.T, server *httptest.Server, method, target string) *http.Response {
	t.Helper()

	request, err := http.NewRequest(method, server.URL+target, nil)
	if err != nil {
		t.Fatal(err)
	}
	response, err := server.Client().Do(request)
	if err != nil {
		t.Fatalf("%s %s: %v", method, target, err)
	}
	t.Cleanup(func() { _ = response.Body.Close() })
	return response
}

func TestStoredObjectHandlerServesObjectsLikeAPublicBucket(t *testing.T) {
	server, page := newObjectServer(t)

	response := get(t, server, http.MethodGet, "/"+page)
	body, _ := io.ReadAll(response.Body)
	if response.StatusCode != http.StatusOK || string(body) != "<!doctype html><title>Plan</title>" {
		t.Fatalf("GET page = %d %q", response.StatusCode, body)
	}
	if got := response.Header.Get("Content-Type"); got != "text/html; charset=utf-8" {
		t.Errorf("Content-Type = %q", got)
	}
	if got := response.Header.Get("Cache-Control"); got != "no-store" {
		t.Errorf("Cache-Control = %q, want no-store", got)
	}
	for _, absent := range []string{"ETag", "Last-Modified", "X-Content-Type-Options", "Accept-Ranges"} {
		if got := response.Header.Get(absent); got != "" {
			t.Errorf("%s = %q, want it absent", absent, got)
		}
	}

	// A stored object without a content type gets S3's default rather than
	// letting the server sniff the bytes.
	response = get(t, server, http.MethodGet, "/abcdefghij0123456789/notes.txt")
	if got := response.Header.Get("Content-Type"); got != "binary/octet-stream" {
		t.Errorf("Content-Type without a stored type = %q", got)
	}

	// Ownership markers are readable, as they are in a public bucket.
	response = get(t, server, http.MethodGet, "/abcdefghij0123456789/.airplan.json")
	if response.StatusCode != http.StatusOK {
		t.Errorf("GET marker = %d, want 200", response.StatusCode)
	}
}

// The length is stated by the handler, not inferred by the server after the
// body fits its write buffer, so a body well past that buffer still carries
// the exact length and no chunked encoding.
func TestStoredObjectHandlerStatesLengthOfLargeBody(t *testing.T) {
	directory := t.TempDir()
	client, err := New(context.Background(), &Config{
		Backend: BackendLocal, StorageDir: directory,
		PublicBaseURL: "https://plans.example.com", Repository: "none",
		ManifestPath: filepath.Join(t.TempDir(), "manifest.jsonl"),
	})
	if err != nil {
		t.Fatal(err)
	}
	if err := client.StorageReady(context.Background()); err != nil {
		t.Fatal(err)
	}
	// Larger than net/http's 4 KiB body buffer by a wide margin.
	page := bytes.Repeat([]byte("<html>body</html>"), 1<<16)
	if err := client.st.put(context.Background(), object{
		Key: "large/page.html", Body: page, ContentType: "text/html",
	}); err != nil {
		t.Fatal(err)
	}
	handler, err := NewStoredObjectHandler(client)
	if err != nil {
		t.Fatal(err)
	}
	server := httptest.NewServer(handler)
	t.Cleanup(server.Close)

	for _, method := range []string{http.MethodGet, http.MethodHead} {
		response := get(t, server, method, "/large/page.html")
		if got := response.Header.Get("Content-Length"); got != strconv.Itoa(len(page)) {
			t.Errorf("%s Content-Length = %q, want %d", method, got, len(page))
		}
		if response.ContentLength != int64(len(page)) {
			t.Errorf("%s response length = %d, want %d (chunked encoding has -1)",
				method, response.ContentLength, len(page))
		}
		body, _ := io.ReadAll(response.Body)
		if method == http.MethodGet && !bytes.Equal(body, page) {
			t.Errorf("GET body has %d bytes equal to the stored page", len(body))
		}
	}
}

// A key whose path has an empty, "." or ".." segment is refused before any
// lookup, even when an object is stored under exactly that key.
func TestStoredObjectHandlerRefusesUnservedPathShapes(t *testing.T) {
	server, page := newObjectServer(t)

	for _, target := range []string{
		"/",
		"/abcdefghij0123456789//double.html",
		"/abcdefghij0123456789/./dot.html",
		"/../outside.html",
		"/%2e%2e/outside.html",
		"/x/../" + page,
		"/" + page + "/",
		"//" + page,
	} {
		response := get(t, server, http.MethodGet, target)
		body, _ := io.ReadAll(response.Body)
		if response.StatusCode != http.StatusNotFound {
			t.Errorf("GET %q = %d %q, want 404", target, response.StatusCode, body)
		}
		if location := response.Header.Get("Location"); location != "" {
			t.Errorf("GET %q redirected to %q", target, location)
		}
	}
	// The page itself, whose path has plain segments, is still served.
	if response := get(t, server, http.MethodGet, "/"+page); response.StatusCode != http.StatusOK {
		t.Errorf("GET the stored page = %d, want 200", response.StatusCode)
	}
}

func TestStoredObjectHandlerHeadMatchesGet(t *testing.T) {
	server, page := newObjectServer(t)

	response := get(t, server, http.MethodHead, "/"+page)
	body, _ := io.ReadAll(response.Body)
	if response.StatusCode != http.StatusOK || len(body) != 0 {
		t.Fatalf("HEAD page = %d with %d body bytes", response.StatusCode, len(body))
	}
	// Only HEAD states the length: a GET stream sets none itself.
	if got := response.Header.Get("Content-Length"); got != "34" {
		t.Errorf("HEAD Content-Length = %q, want 34", got)
	}
	if got := response.Header.Get("Content-Type"); got != "text/html; charset=utf-8" {
		t.Errorf("HEAD Content-Type = %q", got)
	}

	response = get(t, server, http.MethodHead, "/missing/page.html")
	if response.StatusCode != http.StatusNotFound {
		t.Errorf("HEAD missing = %d, want 404", response.StatusCode)
	}
}

func TestStoredObjectHandlerRejectsOtherMethods(t *testing.T) {
	server, page := newObjectServer(t)

	for _, method := range []string{
		http.MethodPost, http.MethodPut, http.MethodDelete, http.MethodOptions,
	} {
		response := get(t, server, method, "/"+page)
		if response.StatusCode != http.StatusMethodNotAllowed {
			t.Errorf("%s = %d, want 405", method, response.StatusCode)
		}
		if got := response.Header.Get("Allow"); got != "GET, HEAD" {
			t.Errorf("%s Allow = %q", method, got)
		}
	}
	// No rejected method may have changed the object.
	if response := get(t, server, http.MethodGet, "/"+page); response.StatusCode != http.StatusOK {
		t.Errorf("GET after rejected methods = %d, want 200", response.StatusCode)
	}
}

// The path is judged before the method (SPEC.md §11): a path that cannot name
// an object is a 404 for every method, and only an object path answers
// another method with 405, whether or not an object is stored there.
func TestStoredObjectHandlerJudgesThePathBeforeTheMethod(t *testing.T) {
	client, err := New(context.Background(), &Config{
		Backend: BackendLocal, StorageDir: t.TempDir(),
		PublicBaseURL: "https://plans.example.com/plans", Repository: "none",
		ManifestPath: filepath.Join(t.TempDir(), "manifest.jsonl"),
	})
	if err != nil {
		t.Fatal(err)
	}
	handler, err := NewStoredObjectHandler(client)
	if err != nil {
		t.Fatal(err)
	}
	server := httptest.NewServer(handler)
	t.Cleanup(server.Close)

	for _, method := range []string{http.MethodPost, http.MethodPut, http.MethodDelete} {
		for _, target := range []string{
			"/abcdefghij0123456789/page.html",
			"/plansx/abcdefghij0123456789/page.html",
			"/plans",
			"/plans/",
			"/plans//page.html",
			"/plans/./page.html",
			"/plans/../plans/page.html",
			"/plans/%ff",
		} {
			response := get(t, server, method, target)
			if response.StatusCode != http.StatusNotFound {
				t.Errorf("%s %q = %d, want 404", method, target, response.StatusCode)
			}
			if got := response.Header.Get("Allow"); got != "" {
				t.Errorf("%s %q Allow = %q, want none", method, target, got)
			}
		}
		response := get(t, server, method, "/plans/abcdefghij0123456789/page.html")
		if response.StatusCode != http.StatusMethodNotAllowed {
			t.Errorf("%s of an object path = %d, want 405", method, response.StatusCode)
		}
		if got := response.Header.Get("Allow"); got != "GET, HEAD" {
			t.Errorf("%s of an object path Allow = %q", method, got)
		}
	}
}

func TestStoredObjectHandlerReturnsNotFoundWithoutLeakingWhy(t *testing.T) {
	server, _ := newObjectServer(t)

	for _, target := range []string{
		"/",
		"/missing/page.html",
		"/abcdefghij0123456789",  // a key that is a directory
		"/abcdefghij0123456789/", // trailing slash
		"/abcdefghij0123456789//page.html",
		"/../etc/passwd",
		"/a/../../etc/passwd",
		"/%2e%2e/etc/passwd",
		"/x%2F..%2F..%2Fetc%2Fpasswd",
		"/..%2Fetc%2Fpasswd",
		"/%00",
	} {
		response := get(t, server, http.MethodGet, target)
		body, _ := io.ReadAll(response.Body)
		if response.StatusCode != http.StatusNotFound {
			t.Errorf("GET %q = %d, want 404", target, response.StatusCode)
		}
		if response.Header.Get("Location") != "" {
			t.Errorf("GET %q redirected to %q", target, response.Header.Get("Location"))
		}
		// Every not-found is worded alike, so the response cannot tell an
		// invalid key from an absent one.
		if string(body) != "404 page not found\n" {
			t.Errorf("GET %q body = %q", target, body)
		}
		if got := response.Header.Get("X-Content-Type-Options"); got != "" {
			t.Errorf("GET %q sent X-Content-Type-Options", target)
		}
	}
}

func TestStoredObjectHandlerRejectsRemoteClients(t *testing.T) {
	if _, err := NewStoredObjectHandler(nil); err == nil {
		t.Fatal("nil client was accepted")
	}
	transport, err := newHTTPTransport(&Config{
		Backend: BackendAirplan, APIURL: "https://airplan.example.com",
		APIToken: "01234567890123456789012345678901",
	})
	if err != nil {
		t.Fatal(err)
	}
	if _, err := NewStoredObjectHandler(&Client{remote: transport}); err == nil {
		t.Fatal("an airplan-backend client was accepted")
	}
	// An S3 bucket is served by its storage provider, not by this server.
	if _, err := NewStoredObjectHandler(&Client{cfg: &Config{Backend: BackendS3}}); err == nil {
		t.Fatal("an s3-backend client was accepted")
	}
	if _, err := NewStoredObjectHandler(&Client{cfg: &Config{}}); err == nil {
		t.Fatal("a client without a backend was accepted")
	}
}

// An object is served at exactly the path its printed URL names, so a
// public_base_url path is part of every object path. The base is matched
// decoded and only at a segment boundary; a path outside it names nothing.
func TestStoredObjectHandlerServesBeneathTheBasePath(t *testing.T) {
	client, err := New(context.Background(), &Config{
		Backend: BackendLocal, StorageDir: t.TempDir(),
		// An encoded segment and a trailing slash, as an operator may write
		// them. A key_prefix that would collide without a base path is free
		// beneath one.
		PublicBaseURL: "https://plans.example.com/team%20plans/",
		KeyPrefix:     "api", Repository: "none",
		ManifestPath: filepath.Join(t.TempDir(), "manifest.jsonl"),
	})
	if err != nil {
		t.Fatal(err)
	}
	uploaded, err := client.Upload(context.Background(), Input{
		Reader: strings.NewReader("# Plan\n"), Name: "plan.md",
	})
	if err != nil {
		t.Fatal(err)
	}
	// Stripping the base without a segment boundary would read the lookalike
	// path "/team plansx/<key>" as this key, so it must exist to prove the
	// lookalike is refused rather than merely missing.
	if err := client.st.put(context.Background(), object{
		Key: "x/" + uploaded.Key, Body: []byte("lookalike"),
	}); err != nil {
		t.Fatal(err)
	}
	handler, err := NewStoredObjectHandler(client)
	if err != nil {
		t.Fatal(err)
	}
	server := httptest.NewServer(handler)
	t.Cleanup(server.Close)

	printed, err := url.Parse(uploaded.URL)
	if err != nil {
		t.Fatal(err)
	}
	if !strings.HasPrefix(printed.EscapedPath(), "/team%20plans/api/") {
		t.Fatalf("printed URL %q is not beneath the base path", uploaded.URL)
	}
	response := get(t, server, http.MethodGet, printed.EscapedPath())
	body, _ := io.ReadAll(response.Body)
	if response.StatusCode != http.StatusOK ||
		!strings.Contains(string(body), "<!doctype html>") {
		t.Fatalf("GET the printed URL = %d %q, want the page", response.StatusCode, body)
	}

	for _, target := range []string{
		"/" + uploaded.Key,
		"/team%20plansx/" + uploaded.Key,
		"/team%20plans",
		"/team%20plans/",
		"/team%20plans/../team%20plans/" + uploaded.Key,
		"/x/../team%20plans/" + uploaded.Key,
		"/team%20plans//" + uploaded.Key,
		"/team%20plans/./" + uploaded.Key,
	} {
		response := get(t, server, http.MethodGet, target)
		if response.StatusCode != http.StatusNotFound {
			t.Errorf("GET %q = %d, want 404", target, response.StatusCode)
		}
		if location := response.Header.Get("Location"); location != "" {
			t.Errorf("GET %q redirected to %q", target, location)
		}
	}
}

// A file that is present but cannot be read as the requested object is a
// storage failure, not an absent object: a corrupt file and a file holding
// another key's trailer are both answered 500, and neither response names
// the file.
func TestStoredObjectHandlerFailsClosedOnUnreadableObjects(t *testing.T) {
	dir := t.TempDir()
	client, err := New(context.Background(), &Config{
		Backend: BackendLocal, StorageDir: dir,
		PublicBaseURL: "https://plans.example.com", Repository: "none",
		ManifestPath: filepath.Join(t.TempDir(), "manifest.jsonl"),
	})
	if err != nil {
		t.Fatal(err)
	}
	if err := client.StorageReady(context.Background()); err != nil {
		t.Fatal(err)
	}
	const original = "abcdefghij0123456789/page.html"
	if err := client.st.put(context.Background(), object{
		Key: original, Body: []byte("<!doctype html>"),
	}); err != nil {
		t.Fatal(err)
	}
	objectFile := func(key string) string {
		return filepath.Join(dir, filepath.FromSlash(localObjectPath(key)))
	}
	data, err := os.ReadFile(objectFile(original))
	if err != nil {
		t.Fatal(err)
	}
	for key, body := range map[string][]byte{
		"abcdefghij0123456789/corrupt.html": []byte("not an object file"),
		"abcdefghij0123456789/copied.html":  data,
	} {
		if err := os.MkdirAll(filepath.Dir(objectFile(key)), 0o700); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(objectFile(key), body, 0o600); err != nil {
			t.Fatal(err)
		}
	}
	handler, err := NewStoredObjectHandler(client)
	if err != nil {
		t.Fatal(err)
	}
	server := httptest.NewServer(handler)
	t.Cleanup(server.Close)

	for _, target := range []string{
		"/abcdefghij0123456789/corrupt.html",
		"/abcdefghij0123456789/copied.html",
	} {
		response := get(t, server, http.MethodGet, target)
		body, _ := io.ReadAll(response.Body)
		if response.StatusCode != http.StatusInternalServerError {
			t.Errorf("GET %q = %d, want 500", target, response.StatusCode)
		}
		if strings.Contains(string(body), dir) ||
			strings.Contains(string(body), strings.Trim(strconv.Quote(dir), `"`)) {
			t.Errorf("GET %q named the storage directory: %q", target, body)
		}
	}
}

type fakeObjectS3 struct {
	server   *httptest.Server
	mu       sync.Mutex
	requests []string
	objects  map[string]fakeS3Object
	failKeys map[string]fakeS3Failure
}

type fakeS3Object struct {
	body        []byte
	contentType string
	chunked     bool
}

type fakeS3Failure struct {
	status int
	code   string
	msg    string
}

func newFakeObjectS3(
	t *testing.T,
	objects map[string]fakeS3Object,
	failKeys map[string]fakeS3Failure,
) *fakeObjectS3 {
	t.Helper()
	fake := &fakeObjectS3{
		objects:  objects,
		failKeys: failKeys,
	}
	fake.server = httptest.NewServer(http.HandlerFunc(
		func(w http.ResponseWriter, r *http.Request) {
			key, ok := strings.CutPrefix(r.URL.Path, "/plans/")
			if !ok {
				w.Header().Set("Content-Type", "application/xml")
				w.WriteHeader(http.StatusNotFound)
				_, _ = io.WriteString(w,
					`<Error><Code>NoSuchBucket</Code><Message>bucket missing</Message></Error>`)
				return
			}
			fake.mu.Lock()
			fake.requests = append(fake.requests, key)
			fake.mu.Unlock()

			if fail, failed := fake.failKeys[key]; failed {
				if fail.code != "" {
					w.Header().Set("Content-Type", "application/xml")
				}
				w.WriteHeader(fail.status)
				if fail.code != "" {
					_, _ = io.WriteString(w,
						`<Error><Code>`+fail.code+`</Code><Message>`+fail.msg+`</Message></Error>`)
				}
				return
			}
			obj, exists := fake.objects[key]
			if !exists {
				w.Header().Set("Content-Type", "application/xml")
				w.WriteHeader(http.StatusNotFound)
				_, _ = io.WriteString(w,
					`<Error><Code>NoSuchKey</Code><Message>missing</Message></Error>`)
				return
			}
			if obj.contentType != "" {
				w.Header().Set("Content-Type", obj.contentType)
			} else {
				w.Header()["Content-Type"] = nil
			}
			if obj.chunked {
				w.WriteHeader(http.StatusOK)
				if r.Method != http.MethodHead {
					_, _ = w.Write(obj.body)
					if f, ok := w.(http.Flusher); ok {
						f.Flush()
					}
				}
				return
			}
			w.Header().Set("Content-Length", strconv.Itoa(len(obj.body)))
			w.WriteHeader(http.StatusOK)
			_, _ = w.Write(obj.body)
		},
	))
	t.Cleanup(fake.server.Close)
	return fake
}

func (f *fakeObjectS3) requestedKeys() []string {
	f.mu.Lock()
	defer f.mu.Unlock()
	out := make([]string, len(f.requests))
	copy(out, f.requests)
	return out
}

func TestStoredObjectHandlerWithOptionsRejectsRemoteAndAcceptsS3AndLocal(t *testing.T) {
	if _, err := NewStoredObjectHandlerWithOptions(nil, StoredObjectOptions{}); err == nil {
		t.Fatal("nil client was accepted")
	}
	if _, err := NewStoredObjectHandlerWithOptions(&Client{}, StoredObjectOptions{}); err == nil {
		t.Fatal("client with nil config was accepted")
	}
	transport, err := newHTTPTransport(&Config{
		Backend: BackendAirplan, APIURL: "https://airplan.example.com",
		APIToken: "01234567890123456789012345678901",
	})
	if err != nil {
		t.Fatal(err)
	}
	if _, err := NewStoredObjectHandlerWithOptions(
		&Client{cfg: &Config{Backend: BackendAirplan}, remote: transport},
		StoredObjectOptions{},
	); err == nil {
		t.Fatal("airplan-backend client was accepted")
	}
	if _, err := NewStoredObjectHandlerWithOptions(
		&Client{cfg: &Config{Backend: BackendS3}, remote: transport},
		StoredObjectOptions{},
	); err == nil {
		t.Fatal("client with remote transport was accepted")
	}

	s3Client, err := New(context.Background(), &Config{
		Backend:         BackendS3,
		Endpoint:        "https://s3.example.com",
		Bucket:          "plans",
		AccessKeyID:     "test-id",
		SecretAccessKey: "test-secret",
		Repository:      "none",
		ManifestPath:    filepath.Join(t.TempDir(), "manifest.jsonl"),
	})
	if err != nil {
		t.Fatal(err)
	}
	if _, err := NewStoredObjectHandlerWithOptions(s3Client, StoredObjectOptions{}); err != nil {
		t.Fatalf("S3 client rejected: %v", err)
	}
	if _, err := NewStoredObjectHandler(s3Client); err == nil {
		t.Fatal("NewStoredObjectHandler accepted S3 client")
	}

	localClient, err := New(context.Background(), &Config{
		Backend:       BackendLocal,
		StorageDir:    t.TempDir(),
		PublicBaseURL: "https://plans.example.com",
		Repository:    "none",
		ManifestPath:  filepath.Join(t.TempDir(), "manifest.jsonl"),
	})
	if err != nil {
		t.Fatal(err)
	}
	if _, err := NewStoredObjectHandlerWithOptions(localClient, StoredObjectOptions{}); err != nil {
		t.Fatalf("local client rejected: %v", err)
	}
}

func TestStoredObjectHandlerS3ProxyAndErrorMapping(t *testing.T) {
	t.Setenv("AWS_MAX_ATTEMPTS", "1")
	const (
		accessID     = "AKIA_SECRET_KEY_ID_SENTINEL"
		secretAccess = "SECRET_ACCESS_KEY_SENTINEL"
	)
	fake := newFakeObjectS3(t, map[string]fakeS3Object{
		"team/plans/dir1/page.html": {
			body:        []byte("<!doctype html><p>Hello</p>"),
			contentType: "text/html; charset=utf-8",
		},
		"team/plans/dir1/empty.bin": {
			body: []byte{},
		},
		"team/plans/dir1/raw.txt": {
			body: []byte("plain"),
		},
		"outside/dir1/secret.html": {
			body: []byte("should never be fetched"),
		},
		"team/plansx/dir1/lookalike.html": {
			body: []byte("should never be fetched"),
		},
	}, map[string]fakeS3Failure{
		"team/plans/dir1/notfound.html": {
			status: http.StatusNotFound, code: "NotFound", msg: "not found",
		},
		"team/plans/dir1/nobucket.html": {
			status: http.StatusNotFound, code: "NoSuchBucket", msg: "no bucket",
		},
		"team/plans/dir1/bare404.html": {
			status: http.StatusNotFound,
		},
		"team/plans/dir1/denied.html": {
			status: http.StatusForbidden,
			code:   "AccessDenied",
			msg:    accessID + " " + secretAccess + " https://secret.endpoint.invalid",
		},
		"team/plans/dir1/boom.html": {
			status: http.StatusInternalServerError,
			code:   "InternalError",
			msg:    "internal S3 failure at " + accessID,
		},
	})

	for _, tc := range []struct {
		name          string
		publicBaseURL string
		prefix        string
		requestPrefix string
	}{
		{
			name:          "empty public_base_url",
			publicBaseURL: "",
			prefix:        "/team/plans/",
			requestPrefix: "/team/plans",
		},
		{
			name:          "root public_base_url",
			publicBaseURL: "https://plans.example.com",
			prefix:        "team/plans",
			requestPrefix: "/team/plans",
		},
		{
			name:          "path prefixed public_base_url",
			publicBaseURL: "https://plans.example.com/shared/docs/",
			prefix:        "team/plans",
			requestPrefix: "/shared/docs/team/plans",
		},
	} {
		t.Run(tc.name, func(t *testing.T) {
			client, err := New(context.Background(), &Config{
				Backend:         BackendS3,
				Endpoint:        fake.server.URL,
				Bucket:          "plans",
				AccessKeyID:     accessID,
				SecretAccessKey: secretAccess,
				PublicBaseURL:   tc.publicBaseURL,
				KeyPrefix:       tc.prefix,
				Repository:      "none",
				ManifestPath:    filepath.Join(t.TempDir(), "manifest.jsonl"),
			})
			if err != nil {
				t.Fatal(err)
			}
			handler, err := NewStoredObjectHandlerWithOptions(client, StoredObjectOptions{})
			if err != nil {
				t.Fatal(err)
			}
			server := httptest.NewServer(handler)
			t.Cleanup(server.Close)

			// Successful GET and HEAD.
			resp := get(t, server, http.MethodGet, tc.requestPrefix+"/dir1/page.html")
			body, _ := io.ReadAll(resp.Body)
			if resp.StatusCode != http.StatusOK || string(body) != "<!doctype html><p>Hello</p>" {
				t.Fatalf("GET page = %d %q", resp.StatusCode, body)
			}
			if got := resp.Header.Get("Content-Type"); got != "text/html; charset=utf-8" {
				t.Errorf("Content-Type = %q", got)
			}
			if got := resp.Header.Get("Cache-Control"); got != "no-store" {
				t.Errorf("Cache-Control = %q", got)
			}
			if got := resp.Header.Get("Content-Length"); got != "27" {
				t.Errorf("Content-Length = %q", got)
			}

			headResp := get(t, server, http.MethodHead, tc.requestPrefix+"/dir1/page.html")
			headBody, _ := io.ReadAll(headResp.Body)
			if headResp.StatusCode != http.StatusOK || len(headBody) != 0 {
				t.Fatalf("HEAD page = %d len=%d", headResp.StatusCode, len(headBody))
			}
			if got := headResp.Header.Get("Content-Length"); got != "27" {
				t.Errorf("HEAD Content-Length = %q", got)
			}

			// Zero-byte object.
			emptyResp := get(t, server, http.MethodGet, tc.requestPrefix+"/dir1/empty.bin")
			emptyBody, _ := io.ReadAll(emptyResp.Body)
			if emptyResp.StatusCode != http.StatusOK || len(emptyBody) != 0 {
				t.Fatalf("GET empty = %d %q", emptyResp.StatusCode, emptyBody)
			}
			if got := emptyResp.Header.Get("Content-Length"); got != "0" {
				t.Errorf("empty Content-Length = %q, want 0", got)
			}

			// Default content type when S3 omits one.
			rawResp := get(t, server, http.MethodGet, tc.requestPrefix+"/dir1/raw.txt")
			if got := rawResp.Header.Get("Content-Type"); got != "binary/octet-stream" {
				t.Errorf("raw Content-Type = %q, want binary/octet-stream", got)
			}

			// S3 404 variants map cleanly to 404.
			for _, missing := range []string{
				"/dir1/missing.html",
				"/dir1/notfound.html",
				"/dir1/nobucket.html",
				"/dir1/bare404.html",
			} {
				r := get(t, server, http.MethodGet, tc.requestPrefix+missing)
				b, _ := io.ReadAll(r.Body)
				if r.StatusCode != http.StatusNotFound || string(b) != "404 page not found\n" {
					t.Errorf("GET %s = %d %q, want 404", missing, r.StatusCode, b)
				}
			}

			// Genuine S3 failures map to 500 without leaking credentials or endpoints.
			for _, failing := range []string{"/dir1/denied.html", "/dir1/boom.html"} {
				r := get(t, server, http.MethodGet, tc.requestPrefix+failing)
				b, _ := io.ReadAll(r.Body)
				if r.StatusCode != http.StatusInternalServerError ||
					string(b) != "500 internal server error\n" {
					t.Errorf("GET %s = %d %q, want generic 500", failing, r.StatusCode, b)
				}
				for _, secret := range []string{accessID, secretAccess, fake.server.URL, "plans"} {
					if strings.Contains(string(b), secret) {
						t.Errorf("500 response leaked %q: %q", secret, b)
					}
				}
			}

			// KeyPrefix confinement blocks keys outside KeyPrefix before touching S3.
			before := len(fake.requestedKeys())
			baseOnly := strings.TrimSuffix(tc.requestPrefix, "/team/plans")
			for _, method := range []string{http.MethodGet, http.MethodPost} {
				for _, outside := range []string{
					baseOnly + "/outside/dir1/secret.html",
					baseOnly + "/team/plansx/dir1/lookalike.html",
					baseOnly + "/team/plans",
					baseOnly + "/team/plans/",
				} {
					r := get(t, server, method, outside)
					if r.StatusCode != http.StatusNotFound {
						t.Errorf("%s %s = %d, want 404", method, outside, r.StatusCode)
					}
				}
			}
			if after := len(fake.requestedKeys()); after != before {
				t.Errorf("outside-prefix requests hit S3 storage (%d -> %d): %v",
					before, after, fake.requestedKeys()[before:])
			}
		})
	}
}

func TestStoredObjectHandlerHideMarkersAndDiffs(t *testing.T) {
	fake := newFakeObjectS3(t, map[string]fakeS3Object{
		"dir1/page.html": {
			body: []byte("<!doctype html>"), contentType: "text/html; charset=utf-8",
		},
		"dir1/" + MarkerFilename: {
			body: []byte(`{"schema":"airplan-upload"}`), contentType: "application/json",
		},
		"dir1/" + CollectionMarkerFilename: {
			body: []byte(`{"schema":"airplan-upload","kind":"collection"}`), contentType: "application/json",
		},
		"dir1/" + ProtectedFilename: {
			body: []byte(`{"schema":"airplan-protection"}`), contentType: "application/json",
		},
		"dir1/" + VersionsFilename: {
			body: []byte(`{"schema":"airplan-versions"}`), contentType: "application/json",
		},
		"dir1/" + DiffFilename: {
			body: []byte("--- a/plan.md\n+++ b/plan.md\n"), contentType: "text/plain; charset=utf-8",
		},
	}, nil)

	client, err := New(context.Background(), &Config{
		Backend:         BackendS3,
		Endpoint:        fake.server.URL,
		Bucket:          "plans",
		AccessKeyID:     "test-id",
		SecretAccessKey: "test-secret",
		PublicBaseURL:   "https://plans.example.com",
		Repository:      "none",
		ManifestPath:    filepath.Join(t.TempDir(), "manifest.jsonl"),
	})
	if err != nil {
		t.Fatal(err)
	}
	handler, err := NewStoredObjectHandlerWithOptions(client, StoredObjectOptions{
		HideMarkers: true,
	})
	if err != nil {
		t.Fatal(err)
	}
	server := httptest.NewServer(handler)
	t.Cleanup(server.Close)

	hiddenNames := []string{
		MarkerFilename,
		CollectionMarkerFilename,
		ProtectedFilename,
		VersionsFilename,
	}
	for _, name := range hiddenNames {
		for _, method := range []string{http.MethodGet, http.MethodHead, http.MethodPost} {
			resp := get(t, server, method, "/dir1/"+name)
			if resp.StatusCode != http.StatusNotFound {
				t.Errorf("%s /dir1/%s = %d, want 404", method, name, resp.StatusCode)
			}
			if got := resp.Header.Get("Allow"); got != "" {
				t.Errorf("%s /dir1/%s set Allow=%q on 404", method, name, got)
			}
		}
	}
	if got := fake.requestedKeys(); len(got) != 0 {
		t.Fatalf("hidden control files touched S3 storage: %v", got)
	}

	// .airplan-changes.diff must remain publicly served.
	diffResp := get(t, server, http.MethodGet, "/dir1/"+DiffFilename)
	diffBody, _ := io.ReadAll(diffResp.Body)
	if diffResp.StatusCode != http.StatusOK ||
		string(diffBody) != "--- a/plan.md\n+++ b/plan.md\n" {
		t.Fatalf("GET diff = %d %q", diffResp.StatusCode, diffBody)
	}
	if postDiff := get(t, server, http.MethodPost, "/dir1/"+DiffFilename); postDiff.StatusCode != http.StatusMethodNotAllowed {
		t.Errorf("POST diff = %d, want 405", postDiff.StatusCode)
	}

	// Normal page remains served.
	if pageResp := get(t, server, http.MethodGet, "/dir1/page.html"); pageResp.StatusCode != http.StatusOK {
		t.Errorf("GET page = %d, want 200", pageResp.StatusCode)
	}
}

func TestStoredObjectHandlerSecurityAndSandboxHeaders(t *testing.T) {
	t.Setenv("AWS_MAX_ATTEMPTS", "1")
	fake := newFakeObjectS3(t, map[string]fakeS3Object{
		"dir1/page.html": {
			body: []byte("<!doctype html>"), contentType: "text/html; charset=utf-8",
		},
		"dir1/" + MarkerFilename: {
			body: []byte(`{"schema":"airplan-upload"}`), contentType: "application/json",
		},
	}, map[string]fakeS3Failure{
		"dir1/boom.html": {status: http.StatusInternalServerError},
	})

	newServer := func(indexable bool, opts StoredObjectOptions) *httptest.Server {
		client, err := New(context.Background(), &Config{
			Backend:         BackendS3,
			Endpoint:        fake.server.URL,
			Bucket:          "plans",
			AccessKeyID:     "test-id",
			SecretAccessKey: "test-secret",
			PublicBaseURL:   "https://plans.example.com",
			Indexable:       indexable,
			Repository:      "none",
			ManifestPath:    filepath.Join(t.TempDir(), "manifest.jsonl"),
		})
		if err != nil {
			t.Fatal(err)
		}
		h, err := NewStoredObjectHandlerWithOptions(client, opts)
		if err != nil {
			t.Fatal(err)
		}
		srv := httptest.NewServer(h)
		t.Cleanup(srv.Close)
		return srv
	}

	const wantCSP = "sandbox allow-scripts allow-popups allow-downloads"

	t.Run("security headers and sandbox CSP on every response when non-indexable", func(t *testing.T) {
		srv := newServer(false, StoredObjectOptions{
			HideMarkers:     true,
			SecurityHeaders: true,
			SandboxCSP:      true,
		})
		for _, req := range []struct {
			method, target string
			wantStatus     int
		}{
			{http.MethodGet, "/dir1/page.html", http.StatusOK},
			{http.MethodHead, "/dir1/page.html", http.StatusOK},
			{http.MethodGet, "/dir1/" + MarkerFilename, http.StatusNotFound},
			{http.MethodGet, "/dir1/missing.html", http.StatusNotFound},
			{http.MethodGet, "/", http.StatusNotFound},
			{http.MethodPost, "/dir1/page.html", http.StatusMethodNotAllowed},
			{http.MethodGet, "/dir1/boom.html", http.StatusInternalServerError},
		} {
			resp := get(t, srv, req.method, req.target)
			if resp.StatusCode != req.wantStatus {
				t.Errorf("%s %s = %d, want %d", req.method, req.target, resp.StatusCode, req.wantStatus)
			}
			if got := resp.Header.Get("X-Content-Type-Options"); got != "nosniff" {
				t.Errorf("%s %s X-Content-Type-Options = %q", req.method, req.target, got)
			}
			if got := resp.Header.Get("Referrer-Policy"); got != "no-referrer" {
				t.Errorf("%s %s Referrer-Policy = %q", req.method, req.target, got)
			}
			if got := resp.Header.Get("X-Robots-Tag"); got != "noindex, nofollow" {
				t.Errorf("%s %s X-Robots-Tag = %q", req.method, req.target, got)
			}
			if got := resp.Header.Get("Content-Security-Policy"); got != wantCSP {
				t.Errorf("%s %s Content-Security-Policy = %q", req.method, req.target, got)
			}
		}
	})

	t.Run("security headers omit X-Robots-Tag when indexable", func(t *testing.T) {
		srv := newServer(true, StoredObjectOptions{
			SecurityHeaders: true,
		})
		for _, req := range []struct {
			method, target string
			wantStatus     int
		}{
			{http.MethodGet, "/dir1/page.html", http.StatusOK},
			{http.MethodGet, "/missing/page.html", http.StatusNotFound},
			{http.MethodPost, "/dir1/page.html", http.StatusMethodNotAllowed},
		} {
			resp := get(t, srv, req.method, req.target)
			if resp.StatusCode != req.wantStatus {
				t.Errorf("%s %s = %d, want %d", req.method, req.target, resp.StatusCode, req.wantStatus)
			}
			if got := resp.Header.Get("X-Content-Type-Options"); got != "nosniff" {
				t.Errorf("%s %s X-Content-Type-Options = %q", req.method, req.target, got)
			}
			if got := resp.Header.Get("Referrer-Policy"); got != "no-referrer" {
				t.Errorf("%s %s Referrer-Policy = %q", req.method, req.target, got)
			}
			if got := resp.Header.Get("X-Robots-Tag"); got != "" {
				t.Errorf("%s %s X-Robots-Tag = %q, want absent", req.method, req.target, got)
			}
			if got := resp.Header.Get("Content-Security-Policy"); got != "" {
				t.Errorf("%s %s CSP = %q, want absent", req.method, req.target, got)
			}
		}
	})

	t.Run("zero options omit security and CSP headers", func(t *testing.T) {
		srv := newServer(false, StoredObjectOptions{})
		for _, req := range []struct {
			method, target string
			wantStatus     int
		}{
			{http.MethodGet, "/dir1/page.html", http.StatusOK},
			{http.MethodGet, "/missing/page.html", http.StatusNotFound},
			{http.MethodPost, "/dir1/page.html", http.StatusMethodNotAllowed},
		} {
			resp := get(t, srv, req.method, req.target)
			if resp.StatusCode != req.wantStatus {
				t.Errorf("%s %s = %d, want %d", req.method, req.target, resp.StatusCode, req.wantStatus)
			}
			for _, header := range []string{
				"X-Content-Type-Options",
				"Referrer-Policy",
				"X-Robots-Tag",
				"Content-Security-Policy",
			} {
				if got := resp.Header.Get(header); got != "" {
					t.Errorf("%s %s %s = %q, want absent", req.method, req.target, header, got)
				}
			}
		}
	})
}

func TestStoredObjectHandlerLocalKeyPrefixConfinementAndHideMarkers(t *testing.T) {
	dir := t.TempDir()
	client, err := New(context.Background(), &Config{
		Backend:       BackendLocal,
		StorageDir:    dir,
		PublicBaseURL: "https://plans.example.com",
		KeyPrefix:     "team",
		Repository:    "none",
		ManifestPath:  filepath.Join(t.TempDir(), "manifest.jsonl"),
	})
	if err != nil {
		t.Fatal(err)
	}
	if err := client.StorageReady(context.Background()); err != nil {
		t.Fatal(err)
	}
	for key, body := range map[string]string{
		"team/dir1/page.html":                   "<!doctype html><p>Local</p>",
		"team/dir1/" + MarkerFilename:           `{"schema":"airplan-upload"}`,
		"team/dir1/" + CollectionMarkerFilename: `{"schema":"airplan-upload"}`,
		"team/dir1/" + ProtectedFilename:        `{"schema":"airplan-protection"}`,
		"team/dir1/" + VersionsFilename:         `{"schema":"airplan-versions"}`,
		"team/dir1/" + DiffFilename:             "diff body",
		"outside/dir1/page.html":                "outside",
		"teamx/dir1/lookalike.html":             "lookalike",
	} {
		if err := client.st.put(context.Background(), object{
			Key: key, Body: []byte(body), ContentType: "text/plain; charset=utf-8",
		}); err != nil {
			t.Fatal(err)
		}
	}

	handler, err := NewStoredObjectHandlerWithOptions(client, StoredObjectOptions{
		HideMarkers:     true,
		SecurityHeaders: true,
		SandboxCSP:      true,
	})
	if err != nil {
		t.Fatal(err)
	}
	server := httptest.NewServer(handler)
	t.Cleanup(server.Close)

	if resp := get(t, server, http.MethodGet, "/team/dir1/page.html"); resp.StatusCode != http.StatusOK {
		t.Fatalf("GET /team/dir1/page.html = %d, want 200", resp.StatusCode)
	}
	if resp := get(t, server, http.MethodGet, "/team/dir1/"+DiffFilename); resp.StatusCode != http.StatusOK {
		t.Fatalf("GET diff = %d, want 200", resp.StatusCode)
	}
	for _, withheld := range []string{
		"/outside/dir1/page.html",
		"/teamx/dir1/lookalike.html",
		"/team/dir1/" + MarkerFilename,
		"/team/dir1/" + CollectionMarkerFilename,
		"/team/dir1/" + ProtectedFilename,
		"/team/dir1/" + VersionsFilename,
	} {
		resp := get(t, server, http.MethodGet, withheld)
		if resp.StatusCode != http.StatusNotFound {
			t.Errorf("GET %s = %d, want 404", withheld, resp.StatusCode)
		}
		if got := resp.Header.Get("X-Robots-Tag"); got != "noindex, nofollow" {
			t.Errorf("GET %s X-Robots-Tag = %q", withheld, got)
		}
		if got := resp.Header.Get("Content-Security-Policy"); got != "sandbox allow-scripts allow-popups allow-downloads" {
			t.Errorf("GET %s CSP = %q", withheld, got)
		}
	}
}

func TestStoredObjectHandlerS3ChunkedEmptyAndKeyLengthLimit(t *testing.T) {
	key1024 := "dir/" + strings.Repeat("a", s3MaxObjectKeyBytes-len("dir/")-len(".txt")) + ".txt"
	key1025 := "dir/" + strings.Repeat("a", s3MaxObjectKeyBytes+1-len("dir/")-len(".txt")) + ".txt"
	fake := newFakeObjectS3(t, map[string]fakeS3Object{
		"dir/chunked.txt": {body: []byte("hello"), contentType: "text/plain", chunked: true},
		"dir/empty.txt":   {body: []byte{}, contentType: "text/plain"},
		key1024:           {body: []byte("max-ok"), contentType: "text/plain"},
		key1025:           {body: []byte("too-long"), contentType: "text/plain"},
	}, nil)
	client, err := New(context.Background(), &Config{
		Backend: BackendS3, Endpoint: fake.server.URL, Bucket: "plans",
		AccessKeyID: "id", SecretAccessKey: "secret", PublicBaseURL: "https://plans.example.com",
	})
	if err != nil {
		t.Fatal(err)
	}
	handler, err := NewStoredObjectHandlerWithOptions(client, StoredObjectOptions{})
	if err != nil {
		t.Fatal(err)
	}
	server := httptest.NewServer(handler)
	t.Cleanup(server.Close)

	chunkedResp := get(t, server, http.MethodGet, "/dir/chunked.txt")
	chunkedBody, _ := io.ReadAll(chunkedResp.Body)
	if chunkedResp.StatusCode != http.StatusOK || string(chunkedBody) != "hello" {
		t.Fatalf("GET chunked.txt = %d %q, want 200 %q", chunkedResp.StatusCode, chunkedBody, "hello")
	}

	emptyResp := get(t, server, http.MethodGet, "/dir/empty.txt")
	emptyBody, _ := io.ReadAll(emptyResp.Body)
	if emptyResp.StatusCode != http.StatusOK || emptyResp.ContentLength != 0 || len(emptyBody) != 0 {
		t.Fatalf("GET empty.txt = %d len=%d body=%q, want 200 len=0 empty", emptyResp.StatusCode, emptyResp.ContentLength, emptyBody)
	}

	okMax := get(t, server, http.MethodGet, "/"+key1024)
	okMaxBody, _ := io.ReadAll(okMax.Body)
	if okMax.StatusCode != http.StatusOK || string(okMaxBody) != "max-ok" {
		t.Fatalf("GET 1024-byte key = %d %q, want 200 %q", okMax.StatusCode, okMaxBody, "max-ok")
	}

	for _, method := range []string{http.MethodGet, http.MethodPost} {
		resp := get(t, server, method, "/"+key1025)
		if resp.StatusCode != http.StatusNotFound {
			t.Errorf("%s 1025-byte S3 key = %d, want 404", method, resp.StatusCode)
		}
	}
	for _, k := range fake.requestedKeys() {
		if k == key1025 {
			t.Fatalf("overlong key %q reached S3 storage", key1025)
		}
	}

	// Local backend keeps accepting keys over 1,024 bytes when valid locally.
	localClient, err := New(context.Background(), &Config{
		Backend: BackendLocal, StorageDir: t.TempDir(),
		PublicBaseURL: "https://plans.example.com", Repository: "none",
		ManifestPath: filepath.Join(t.TempDir(), "manifest.jsonl"),
	})
	if err != nil {
		t.Fatal(err)
	}
	if err := localClient.StorageReady(context.Background()); err != nil {
		t.Fatal(err)
	}
	if err := localClient.st.put(context.Background(), object{
		Key: key1025, Body: []byte("local-long"), ContentType: "text/plain",
	}); err != nil {
		t.Fatal(err)
	}
	localHandler, err := NewStoredObjectHandlerWithOptions(localClient, StoredObjectOptions{})
	if err != nil {
		t.Fatal(err)
	}
	localServer := httptest.NewServer(localHandler)
	t.Cleanup(localServer.Close)
	localResp := get(t, localServer, http.MethodGet, "/"+key1025)
	localBody, _ := io.ReadAll(localResp.Body)
	if localResp.StatusCode != http.StatusOK || string(localBody) != "local-long" {
		t.Fatalf("local GET 1025-byte key = %d %q, want 200 local-long", localResp.StatusCode, localBody)
	}
}

func TestStoredObjectHandlerAbortsOnInterruptedS3Stream(t *testing.T) {
	truncatedS3 := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/plans/dir/truncated.txt" {
			w.WriteHeader(http.StatusNotFound)
			return
		}
		hj, ok := w.(http.Hijacker)
		if !ok {
			t.Fatal("ResponseWriter does not support Hijacker")
		}
		conn, rw, err := hj.Hijack()
		if err != nil {
			t.Fatalf("Hijack: %v", err)
		}
		defer func() { _ = conn.Close() }()
		_, _ = rw.WriteString("HTTP/1.1 200 OK\r\nContent-Type: text/plain\r\nTransfer-Encoding: chunked\r\n\r\n5\r\nhello\r\n")
		_ = rw.Flush()
	}))
	t.Cleanup(truncatedS3.Close)

	client, err := New(context.Background(), &Config{
		Backend: BackendS3, Endpoint: truncatedS3.URL, Bucket: "plans",
		AccessKeyID: "id", SecretAccessKey: "secret", PublicBaseURL: "https://plans.example.com",
	})
	if err != nil {
		t.Fatal(err)
	}
	handler, err := NewStoredObjectHandlerWithOptions(client, StoredObjectOptions{})
	if err != nil {
		t.Fatal(err)
	}
	server := httptest.NewServer(handler)
	t.Cleanup(server.Close)

	resp, err := server.Client().Get(server.URL + "/dir/truncated.txt")
	if err != nil {
		// Depending on flush timing, aborting mid-response before headers flush
		// can fail Get itself with EOF, which also proves the transfer aborted.
		return
	}
	defer func() { _ = resp.Body.Close() }()
	_, readErr := io.ReadAll(resp.Body)
	if readErr == nil {
		t.Fatal("client read completed without error after interrupted upstream S3 stream")
	}
}
