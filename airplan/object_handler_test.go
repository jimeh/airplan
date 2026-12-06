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
