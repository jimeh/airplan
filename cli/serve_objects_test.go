package cli

import (
	"context"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"net/url"
	"path/filepath"
	"strconv"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/jimeh/airplan/airplan"
	"github.com/jimeh/airplan/api"
	"github.com/jimeh/airplan/internal/httpapi"
	"github.com/jimeh/airplan/internal/serverlog"
	"gopkg.in/yaml.v3"
)

const serveObjectsToken = "01234567890123456789012345678901"

// newLocalServeServer starts the real serve handler over a local profile
// holding one uploaded page. It returns the server, the buffer receiving its
// logs, and the key of the uploaded page.
func newLocalServeServer(t *testing.T) (*httptest.Server, *serveLogBuffer, string) {
	t.Helper()

	server, logs, result := newLocalServeServerWith(
		t, "https://plans.example.com", "",
	)
	return server, logs, result.Key
}

// newLocalServeServerWith is newLocalServeServer for a chosen public_base_url
// and key_prefix. It returns the upload result, whose URL is the printed one.
func newLocalServeServerWith(
	t *testing.T, publicBaseURL, keyPrefix string,
) (*httptest.Server, *serveLogBuffer, *airplan.Result) {
	t.Helper()

	client, err := airplan.New(context.Background(), &airplan.Config{
		Backend:       airplan.BackendLocal,
		StorageDir:    filepath.Join(t.TempDir(), "storage"),
		PublicBaseURL: publicBaseURL,
		KeyPrefix:     keyPrefix,
		Repository:    "none",
		ManifestPath:  filepath.Join(t.TempDir(), "manifest.jsonl"),
	})
	if err != nil {
		t.Fatal(err)
	}
	result, err := client.Upload(context.Background(), airplan.Input{
		Reader: strings.NewReader("# Plan\n\nBody.\n"), Name: "plan.md",
	})
	if err != nil {
		t.Fatal(err)
	}
	objectHandler, err := airplan.NewStoredObjectHandler(client)
	if err != nil {
		t.Fatal(err)
	}

	operations := &airplan.HTTPOperations{
		Client: client, ServerVersion: "test",
	}
	rest, err := httpapi.NewHandler(operations, httpapi.Options{
		Token: serveObjectsToken,
	})
	if err != nil {
		t.Fatal(err)
	}
	mcpHandler, err := airplan.NewMCPHTTPHandlerWithOptions(
		client, "test", airplan.MCPHTTPOptions{},
	)
	if err != nil {
		t.Fatal(err)
	}
	auth, err := httpapi.NewBearerAuth(serveObjectsToken)
	if err != nil {
		t.Fatal(err)
	}
	var logs serveLogBuffer
	logger := serverlog.New(&logs, slog.LevelDebug)
	server := httptest.NewServer(newServeHandler(
		rest, mcpHandler, auth, logger, objectHandler,
	))
	t.Cleanup(server.Close)
	return server, &logs, result
}

// serveRequest sends one GET and returns the response without following
// redirects, so that a redirect is something the test can observe.
func serveRequest(t *testing.T, server *httptest.Server, target string) *http.Response {
	t.Helper()

	client := &http.Client{
		Transport: server.Client().Transport,
		CheckRedirect: func(*http.Request, []*http.Request) error {
			return http.ErrUseLastResponse
		},
	}
	response, err := client.Get(server.URL + target)
	if err != nil {
		t.Fatalf("GET %q: %v", target, err)
	}
	t.Cleanup(func() { _ = response.Body.Close() })
	return response
}

func TestServeLocalProfileServesObjectsAndKeepsRoutes(t *testing.T) {
	server, logs, page := newLocalServeServer(t)

	response := serveRequest(t, server, "/"+page)
	body, _ := io.ReadAll(response.Body)
	if response.StatusCode != http.StatusOK || !strings.Contains(string(body), "<!doctype html>") {
		t.Fatalf("GET object = %d %q", response.StatusCode, body)
	}
	if got := response.Header.Get("Cache-Control"); got != "no-store" {
		t.Errorf("Cache-Control = %q, want no-store", got)
	}

	// Reserved first segments still reach the REST handler and hosted MCP
	// with their own authentication, with or without a token.
	for target, want := range map[string]int{
		"/healthz":             http.StatusOK,
		"/openapi.yaml":        http.StatusOK,
		"/api/v1/capabilities": http.StatusUnauthorized,
		"/mcp":                 http.StatusUnauthorized,
		// The mux registers hosted MCP with a trailing slash too, so that
		// form must still reach it rather than be treated as an object.
		"/mcp/": http.StatusUnauthorized,
	} {
		if got := serveRequest(t, server, target).StatusCode; got != want {
			t.Errorf("GET %q = %d, want %d", target, got, want)
		}
	}

	// The object log line names the route class and never the key.
	completed := serveCompletedRequests(logs)
	if !strings.Contains(completed, `transport=object`) ||
		!strings.Contains(completed, `path=object`) {
		t.Errorf("object request was not logged by route class:\n%s", completed)
	}
	if strings.Contains(completed, page) || strings.Contains(completed, "storage") {
		t.Errorf("object request logged the key or a path:\n%s", completed)
	}
}

// serveCompletedRequests returns the "request completed" lines written so far.
func serveCompletedRequests(logs *serveLogBuffer) string {
	logs.mu.Lock()
	defer logs.mu.Unlock()
	var lines []string
	for _, line := range strings.Split(logs.buffer.String(), "\n") {
		if strings.Contains(line, "request completed") {
			lines = append(lines, line)
		}
	}
	return strings.Join(lines, "\n")
}

func TestServeLocalProfileDoesNotRedirectObjectPaths(t *testing.T) {
	server, _, page := newLocalServeServer(t)

	// A non-canonical object path must not become a redirect to a different
	// key. It reaches the object handler as written, is not a valid key, and
	// is answered with a plain 404.
	for _, target := range []string{
		"/x/../" + page,
		"/" + page + "/..",
		"//" + page,
	} {
		response := serveRequest(t, server, target)
		if response.StatusCode != http.StatusNotFound {
			t.Errorf("GET %q = %d, want 404", target, response.StatusCode)
		}
		if location := response.Header.Get("Location"); location != "" {
			t.Errorf("GET %q redirected to %q", target, location)
		}
	}
}

// A dot or dot-dot segment under a reserved first segment would be cleaned
// by the serve mux into a redirect to another path. The request is answered
// as the key it spells instead: a 404, with no redirect to follow.
func TestServeLocalProfileDoesNotRedirectReservedRouteTraversal(
	t *testing.T,
) {
	server, _, page := newLocalServeServer(t)

	for _, target := range []string{
		"/mcp/../" + page,
		"/mcp/../../etc/passwd",
		"/api/./" + page,
		"/healthz/../" + page,
		"/" + page + "/..",
		"//" + page,
	} {
		response := serveRequest(t, server, target)
		if response.StatusCode != http.StatusNotFound {
			t.Errorf("GET %q = %d, want 404", target, response.StatusCode)
		}
		if location := response.Header.Get("Location"); location != "" {
			t.Errorf("GET %q redirected to %q", target, location)
		}
	}
}

// A printed URL beneath a public_base_url path resolves through serve exactly
// as printed. The base path's first segment decides the route, so a
// key_prefix that is a reserved name is served beneath it, while reserved
// routes at the root keep working.
func TestServeLocalProfileServesPrintedURLsBeneathABasePath(t *testing.T) {
	server, _, uploaded := newLocalServeServerWith(
		t, "https://plans.example.com/team%20plans/", "api",
	)
	printed, err := url.Parse(uploaded.URL)
	if err != nil {
		t.Fatal(err)
	}
	response := serveRequest(t, server, printed.EscapedPath())
	body, _ := io.ReadAll(response.Body)
	if response.StatusCode != http.StatusOK || !strings.Contains(string(body), "<!doctype html>") {
		t.Fatalf("GET printed URL %q = %d %q", uploaded.URL, response.StatusCode, body)
	}
	if got := serveRequest(t, server, "/healthz").StatusCode; got != http.StatusOK {
		t.Errorf("GET /healthz = %d, want 200", got)
	}

	withoutPrefix := strings.TrimPrefix(uploaded.Key, "api/")
	for _, target := range []string{
		"/" + withoutPrefix,
		"/team%20plansx/" + uploaded.Key,
		"/team%20plans/../team%20plans/" + uploaded.Key,
		"/team%20plans//" + uploaded.Key,
		"/team%20plans/./" + uploaded.Key,
	} {
		response := serveRequest(t, server, target)
		if response.StatusCode != http.StatusNotFound {
			t.Errorf("GET %q = %d, want 404", target, response.StatusCode)
		}
		if location := response.Header.Get("Location"); location != "" {
			t.Errorf("GET %q redirected to %q", target, location)
		}
	}
	// The key alone, outside the base path, names a fixed route here and is
	// never the object.
	if response := serveRequest(t, server, "/"+uploaded.Key); response.StatusCode == http.StatusOK {
		t.Errorf("GET the key outside the base path = 200, want no object")
	}
}

// serve refuses a local profile whose uploads it could not serve before it
// listens, through the same validation every local operation uses.
func TestServeRefusesReservedLocalPrefix(t *testing.T) {
	isolateEnv(t)
	t.Setenv("AIRPLAN_SERVER_TOKEN", serveObjectsToken)
	t.Setenv("AIRPLAN_BACKEND", "local")
	t.Setenv("AIRPLAN_STORAGE_DIR", filepath.Join(t.TempDir(), "storage"))
	t.Setenv("AIRPLAN_PUBLIC_BASE_URL", "https://plans.example.com")
	t.Setenv("AIRPLAN_KEY_PREFIX", "mcp/plans")

	_, _, err := executeCommand(t, "", "", "serve", "--listen", "127.0.0.1:0")
	if err == nil || !strings.Contains(err.Error(), `reserved route segment "mcp"`) {
		t.Fatalf("serve with a reserved key_prefix = %v, want a reserved-route error", err)
	}
}

// The reserved list must follow the routes that exist. A route added to the
// OpenAPI document without a reserved entry would let a key_prefix place
// uploads where the server answers a fixed route instead of an object.
func TestServeReservedRoutesMatchRegisteredRoutes(t *testing.T) {
	var document struct {
		Paths map[string]map[string]any `yaml:"paths"`
	}
	if err := yaml.Unmarshal(api.OpenAPI(), &document); err != nil {
		t.Fatal(err)
	}
	for route := range document.Paths {
		if !reservedServeRoute(route) {
			t.Errorf("OpenAPI route %q is not a reserved serve route", route)
		}
	}
	for _, route := range []string{"/healthz", "/openapi.yaml", "/mcp"} {
		if !reservedServeRoute(route) {
			t.Errorf("server route %q is not a reserved serve route", route)
		}
	}
	for _, route := range []string{"/apix", "/health", "/mcpx"} {
		if reservedServeRoute(route) {
			t.Errorf("%q is treated as a reserved route", route)
		}
	}
}

type fakeServeS3Object struct {
	body        []byte
	contentType string
	chunked     bool
}

type fakeServeS3 struct {
	server  *httptest.Server
	mu      sync.Mutex
	gets    []string
	objects map[string]fakeServeS3Object
}

func newFakeServeS3(t *testing.T, objects map[string]fakeServeS3Object) *fakeServeS3 {
	t.Helper()
	fake := &fakeServeS3{objects: objects}
	fake.server = httptest.NewServer(http.HandlerFunc(
		func(w http.ResponseWriter, r *http.Request) {
			key, ok := strings.CutPrefix(r.URL.Path, "/plans/")
			if !ok {
				w.WriteHeader(http.StatusNotFound)
				return
			}
			fake.mu.Lock()
			fake.gets = append(fake.gets, key)
			fake.mu.Unlock()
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

func (f *fakeServeS3) getKeys() []string {
	f.mu.Lock()
	defer f.mu.Unlock()
	out := make([]string, len(f.gets))
	copy(out, f.gets)
	return out
}

func startLiveServe(t *testing.T, args ...string) string {
	t.Helper()

	ctx, cancel := context.WithCancel(context.Background())
	var stderr serveLogBuffer
	cmd := newRootCmd()
	cmd.SetOut(io.Discard)
	cmd.SetErr(&stderr)
	fullArgs := append([]string{"serve", "--listen", "127.0.0.1:0"}, args...)
	cmd.SetArgs(fullArgs)

	var serveErr error
	done := make(chan struct{})
	go func() {
		defer close(done)
		serveErr = cmd.ExecuteContext(ctx)
	}()
	t.Cleanup(func() {
		cancel()
		<-done
		if serveErr != nil {
			t.Errorf("serve exited with error: %v\nstderr:\n%s", serveErr, stderr.String())
		}
	})

	deadline := time.Now().Add(5 * time.Second)
	for time.Now().Before(deadline) {
		select {
		case <-done:
			t.Fatalf("serve exited early: %v\nstderr:\n%s", serveErr, stderr.String())
		default:
		}
		for _, line := range strings.Split(stderr.String(), "\n") {
			if addr, ok := strings.CutPrefix(line, "airplan: serving on "); ok {
				return strings.TrimSpace(addr)
			}
		}
		time.Sleep(10 * time.Millisecond)
	}
	t.Fatalf("timed out waiting for serve listen line; stderr:\n%s", stderr.String())
	return ""
}

func liveRequest(t *testing.T, method, target string) *http.Response {
	t.Helper()
	client := &http.Client{
		CheckRedirect: func(*http.Request, []*http.Request) error {
			return http.ErrUseLastResponse
		},
	}
	req, err := http.NewRequest(method, target, nil)
	if err != nil {
		t.Fatal(err)
	}
	resp, err := client.Do(req)
	if err != nil {
		t.Fatalf("%s %s: %v", method, target, err)
	}
	t.Cleanup(func() { _ = resp.Body.Close() })
	return resp
}

func TestServeS3DefaultDoesNotServeObjects(t *testing.T) {
	isolateEnv(t)
	fake := newFakeServeS3(t, map[string]fakeServeS3Object{
		"dir1/page.html": {body: []byte("<html>hi</html>"), contentType: "text/html"},
	})
	t.Setenv("AIRPLAN_SERVER_TOKEN", serveObjectsToken)
	t.Setenv("AIRPLAN_ENDPOINT", fake.server.URL)
	t.Setenv("AIRPLAN_BUCKET", "plans")

	baseURL := startLiveServe(t)
	resp := liveRequest(t, http.MethodGet, baseURL+"/dir1/page.html")
	if resp.StatusCode != http.StatusNotFound {
		t.Fatalf("GET /dir1/page.html without --serve-objects = %d, want 404", resp.StatusCode)
	}
	if got := fake.getKeys(); len(got) != 0 {
		t.Fatalf("S3 storage was consulted without --serve-objects: %v", got)
	}
	if got := liveRequest(t, http.MethodGet, baseURL+"/healthz").StatusCode; got != http.StatusOK {
		t.Errorf("GET /healthz = %d, want 200", got)
	}
}

func TestServeS3ServeObjectsWithAndWithoutBasePath(t *testing.T) {
	for _, tc := range []struct {
		name          string
		publicBaseURL string
		keyPrefix     string
		objectPath    string
		outsidePath   string
		useEnv        bool
	}{
		{
			name:          "empty public_base_url via flag",
			publicBaseURL: "",
			keyPrefix:     "team/plans",
			objectPath:    "/team/plans/dir1/page.html",
			outsidePath:   "/other/dir1/page.html",
		},
		{
			name:          "prefixed public_base_url via env",
			publicBaseURL: "https://plans.example.com/team%20plans",
			keyPrefix:     "api",
			objectPath:    "/team%20plans/api/dir1/page.html",
			outsidePath:   "/team%20plans/other/dir1/page.html",
			useEnv:        true,
		},
	} {
		t.Run(tc.name, func(t *testing.T) {
			isolateEnv(t)
			fake := newFakeServeS3(t, map[string]fakeServeS3Object{
				tc.keyPrefix + "/dir1/page.html": {
					body:        []byte("<!doctype html><p>S3</p>"),
					contentType: "text/html; charset=utf-8",
				},
				tc.keyPrefix + "/dir1/" + airplan.MarkerFilename: {
					body:        []byte(`{"schema":"airplan-upload"}`),
					contentType: "application/json",
				},
				tc.keyPrefix + "/dir1/" + airplan.CollectionMarkerFilename: {
					body:        []byte(`{"schema":"airplan-upload"}`),
					contentType: "application/json",
				},
				tc.keyPrefix + "/dir1/" + airplan.ProtectedFilename: {
					body:        []byte(`{"schema":"airplan-protection"}`),
					contentType: "application/json",
				},
				tc.keyPrefix + "/dir1/" + airplan.VersionsFilename: {
					body:        []byte(`{"schema":"airplan-versions"}`),
					contentType: "application/json",
				},
				tc.keyPrefix + "/dir1/" + airplan.DiffFilename: {
					body:        []byte("--- a\n+++ b\n"),
					contentType: "text/plain; charset=utf-8",
				},
				"other/dir1/page.html": {
					body: []byte("outside prefix"),
				},
			})
			t.Setenv("AIRPLAN_SERVER_TOKEN", serveObjectsToken)
			t.Setenv("AIRPLAN_ENDPOINT", fake.server.URL)
			t.Setenv("AIRPLAN_BUCKET", "plans")
			t.Setenv("AIRPLAN_PUBLIC_BASE_URL", tc.publicBaseURL)
			t.Setenv("AIRPLAN_KEY_PREFIX", tc.keyPrefix)

			var serveArgs []string
			if tc.useEnv {
				t.Setenv("AIRPLAN_SERVER_SERVE_OBJECTS", "true")
				t.Setenv("AIRPLAN_SERVER_HIDE_MARKERS", "true")
				t.Setenv("AIRPLAN_SERVER_OBJECT_SECURITY_HEADERS", "true")
				t.Setenv("AIRPLAN_SERVER_OBJECT_SANDBOX_CSP", "true")
			} else {
				serveArgs = []string{
					"--serve-objects",
					"--hide-markers",
					"--object-security-headers",
					"--object-sandbox-csp",
				}
			}

			baseURL := startLiveServe(t, serveArgs...)

			// Served page has hardening headers.
			resp := liveRequest(t, http.MethodGet, baseURL+tc.objectPath)
			body, _ := io.ReadAll(resp.Body)
			if resp.StatusCode != http.StatusOK || string(body) != "<!doctype html><p>S3</p>" {
				t.Fatalf("GET object = %d %q", resp.StatusCode, body)
			}
			for header, want := range map[string]string{
				"Cache-Control":           "no-store",
				"X-Content-Type-Options":  "nosniff",
				"Referrer-Policy":         "no-referrer",
				"X-Robots-Tag":            "noindex, nofollow",
				"Content-Security-Policy": "sandbox allow-scripts allow-popups allow-downloads",
			} {
				if got := resp.Header.Get(header); got != want {
					t.Errorf("%s = %q, want %q", header, got, want)
				}
			}

			// Diff file stays served.
			diffURL := strings.TrimSuffix(tc.objectPath, "page.html") + airplan.DiffFilename
			if got := liveRequest(t, http.MethodGet, baseURL+diffURL).StatusCode; got != http.StatusOK {
				t.Errorf("GET diff = %d, want 200", got)
			}

			// Hidden markers and outside-prefix keys return 404 with hardening headers and 0 extra S3 hits.
			before := len(fake.getKeys())
			dirURL := strings.TrimSuffix(tc.objectPath, "page.html")
			for _, hidden := range []string{
				dirURL + airplan.MarkerFilename,
				dirURL + airplan.CollectionMarkerFilename,
				dirURL + airplan.ProtectedFilename,
				dirURL + airplan.VersionsFilename,
				tc.outsidePath,
			} {
				r := liveRequest(t, http.MethodGet, baseURL+hidden)
				if r.StatusCode != http.StatusNotFound {
					t.Errorf("GET %s = %d, want 404", hidden, r.StatusCode)
				}
				if got := r.Header.Get("X-Content-Type-Options"); got != "nosniff" {
					t.Errorf("404 %s missing X-Content-Type-Options", hidden)
				}
				if got := r.Header.Get("Content-Security-Policy"); got == "" {
					t.Errorf("404 %s missing CSP", hidden)
				}
			}
			if after := len(fake.getKeys()); after != before {
				t.Errorf("hidden/outside requests touched S3 (%d -> %d): %v",
					before, after, fake.getKeys()[before:])
			}

			// 405 carries Allow and hardening headers.
			postResp := liveRequest(t, http.MethodPost, baseURL+tc.objectPath)
			if postResp.StatusCode != http.StatusMethodNotAllowed {
				t.Errorf("POST object = %d, want 405", postResp.StatusCode)
			}
			if got := postResp.Header.Get("Allow"); got != "GET, HEAD" {
				t.Errorf("POST Allow = %q", got)
			}
			if got := postResp.Header.Get("X-Robots-Tag"); got != "noindex, nofollow" {
				t.Errorf("405 X-Robots-Tag = %q", got)
			}

			// Fixed routes keep working.
			for target, want := range map[string]int{
				"/healthz":             http.StatusOK,
				"/openapi.yaml":        http.StatusOK,
				"/api/v1/capabilities": http.StatusUnauthorized,
				"/mcp":                 http.StatusUnauthorized,
			} {
				if got := liveRequest(t, http.MethodGet, baseURL+target).StatusCode; got != want {
					t.Errorf("GET %s = %d, want %d", target, got, want)
				}
			}
		})
	}
}

func TestServeS3FlagOverridesEnvForHardeningOptions(t *testing.T) {
	isolateEnv(t)
	fake := newFakeServeS3(t, map[string]fakeServeS3Object{
		"dir1/page.html": {
			body: []byte("<html>ok</html>"), contentType: "text/html",
		},
		"dir1/" + airplan.MarkerFilename: {
			body: []byte(`{"schema":"airplan-upload"}`), contentType: "application/json",
		},
	})
	t.Setenv("AIRPLAN_SERVER_TOKEN", serveObjectsToken)
	t.Setenv("AIRPLAN_ENDPOINT", fake.server.URL)
	t.Setenv("AIRPLAN_BUCKET", "plans")
	t.Setenv("AIRPLAN_SERVER_SERVE_OBJECTS", "false")
	t.Setenv("AIRPLAN_SERVER_HIDE_MARKERS", "true")
	t.Setenv("AIRPLAN_SERVER_OBJECT_SECURITY_HEADERS", "true")
	t.Setenv("AIRPLAN_SERVER_OBJECT_SANDBOX_CSP", "true")

	baseURL := startLiveServe(
		t,
		"--serve-objects=true",
		"--hide-markers=false",
		"--object-security-headers=false",
		"--object-sandbox-csp=false",
	)
	markerResp := liveRequest(t, http.MethodGet, baseURL+"/dir1/"+airplan.MarkerFilename)
	if markerResp.StatusCode != http.StatusOK {
		t.Fatalf("GET marker with --hide-markers=false = %d, want 200", markerResp.StatusCode)
	}
	for _, absent := range []string{
		"X-Content-Type-Options",
		"Referrer-Policy",
		"X-Robots-Tag",
		"Content-Security-Policy",
	} {
		if got := markerResp.Header.Get(absent); got != "" {
			t.Errorf("%s = %q, want absent when overridden to false", absent, got)
		}
	}
}

func TestServeRefusesReservedS3PrefixWhenServingObjects(t *testing.T) {
	for _, tc := range []struct {
		name          string
		publicBaseURL string
		keyPrefix     string
		wantErr       string
	}{
		{
			name:      "reserved key_prefix without base path",
			keyPrefix: "api/plans",
			wantErr:   `reserved route segment "api"`,
		},
		{
			name:          "reserved public_base_url path",
			publicBaseURL: "https://plans.example.com/mcp/plans",
			keyPrefix:     "team",
			wantErr:       `reserved route segment "mcp"`,
		},
		{
			name:          "empty segment in public_base_url",
			publicBaseURL: "https://plans.example.com/a//b",
			wantErr:       "empty, dot, or dot-dot segments",
		},
	} {
		t.Run(tc.name, func(t *testing.T) {
			isolateEnv(t)
			t.Setenv("AIRPLAN_SERVER_TOKEN", serveObjectsToken)
			t.Setenv("AIRPLAN_ENDPOINT", "https://s3.example.com")
			t.Setenv("AIRPLAN_BUCKET", "plans")
			t.Setenv("AIRPLAN_PUBLIC_BASE_URL", tc.publicBaseURL)
			t.Setenv("AIRPLAN_KEY_PREFIX", tc.keyPrefix)

			_, _, err := executeCommand(
				t, "", "", "serve", "--listen", "127.0.0.1:0", "--serve-objects",
			)
			if err == nil || !strings.Contains(err.Error(), tc.wantErr) {
				t.Fatalf("serve error = %v, want substring %q", err, tc.wantErr)
			}
		})
	}
}

func TestServeLocalRejectsDisablingServeObjects(t *testing.T) {
	setupLocalEnv := func(t *testing.T) {
		t.Helper()
		isolateEnv(t)
		t.Setenv("AIRPLAN_SERVER_TOKEN", serveObjectsToken)
		t.Setenv("AIRPLAN_BACKEND", "local")
		t.Setenv("AIRPLAN_STORAGE_DIR", filepath.Join(t.TempDir(), "storage"))
		t.Setenv("AIRPLAN_PUBLIC_BASE_URL", "https://plans.example.com")
	}

	t.Run("flag false", func(t *testing.T) {
		setupLocalEnv(t)
		_, _, err := executeCommand(
			t, "", "", "serve", "--listen", "127.0.0.1:0", "--serve-objects=false",
		)
		if err == nil || !strings.Contains(err.Error(), "--serve-objects cannot be disabled") {
			t.Fatalf("serve error = %v, want local --serve-objects rejection", err)
		}
	})

	t.Run("env false", func(t *testing.T) {
		setupLocalEnv(t)
		t.Setenv("AIRPLAN_SERVER_SERVE_OBJECTS", "false")
		_, _, err := executeCommand(t, "", "", "serve", "--listen", "127.0.0.1:0")
		if err == nil || !strings.Contains(err.Error(), "--serve-objects cannot be disabled") {
			t.Fatalf("serve error = %v, want local AIRPLAN_SERVER_SERVE_OBJECTS rejection", err)
		}
	})

	t.Run("flag true overrides env false", func(t *testing.T) {
		setupLocalEnv(t)
		t.Setenv("AIRPLAN_SERVER_SERVE_OBJECTS", "false")
		baseURL := startLiveServe(t, "--serve-objects=true")
		if got := liveRequest(t, http.MethodGet, baseURL+"/healthz").StatusCode; got != http.StatusOK {
			t.Fatalf("GET /healthz = %d, want 200", got)
		}
	})
}

func TestServeS3StreamsChunkedAndZeroByteObjects(t *testing.T) {
	isolateEnv(t)
	fake := newFakeServeS3(t, map[string]fakeServeS3Object{
		"dir1/chunked.txt": {body: []byte("hello"), contentType: "text/plain", chunked: true},
		"dir1/empty.txt":   {body: []byte{}, contentType: "text/plain"},
	})
	t.Setenv("AIRPLAN_SERVER_TOKEN", serveObjectsToken)
	t.Setenv("AIRPLAN_ENDPOINT", fake.server.URL)
	t.Setenv("AIRPLAN_BUCKET", "plans")

	baseURL := startLiveServe(t, "--serve-objects")

	chunkedResp := liveRequest(t, http.MethodGet, baseURL+"/dir1/chunked.txt")
	chunkedBody, _ := io.ReadAll(chunkedResp.Body)
	if chunkedResp.StatusCode != http.StatusOK || string(chunkedBody) != "hello" {
		t.Fatalf("GET /dir1/chunked.txt = %d %q, want 200 %q", chunkedResp.StatusCode, chunkedBody, "hello")
	}

	emptyResp := liveRequest(t, http.MethodGet, baseURL+"/dir1/empty.txt")
	emptyBody, _ := io.ReadAll(emptyResp.Body)
	if emptyResp.StatusCode != http.StatusOK || emptyResp.ContentLength != 0 || len(emptyBody) != 0 {
		t.Fatalf("GET /dir1/empty.txt = %d len=%d body=%q, want 200 len=0 empty", emptyResp.StatusCode, emptyResp.ContentLength, emptyBody)
	}
}
