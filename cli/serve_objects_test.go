package cli

import (
	"context"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"net/url"
	"path/filepath"
	"strings"
	"testing"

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
	isolateEnv(t)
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
	isolateEnv(t)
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
	isolateEnv(t)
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
	isolateEnv(t)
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
	isolateEnv(t)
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
	for _, route := range []string{
		"/healthz", "/openapi.yaml", "/mcp",
		"/.well-known/oauth-protected-resource",
		"/.well-known/oauth-protected-resource/mcp",
	} {
		if !reservedServeRoute(route) {
			t.Errorf("server route %q is not a reserved serve route", route)
		}
	}
	for _, route := range []string{"/apix", "/health", "/mcpx", "/well-known", "/.well-knownx"} {
		if reservedServeRoute(route) {
			t.Errorf("%q is treated as a reserved route", route)
		}
	}
}

func TestServeLocalProfileServesWellKnownWithoutObjectFallback(t *testing.T) {
	isolateEnv(t)
	client, err := airplan.New(context.Background(), &airplan.Config{
		Backend:       airplan.BackendLocal,
		StorageDir:    filepath.Join(t.TempDir(), "storage"),
		PublicBaseURL: "https://plans.example.com",
		Repository:    "none",
		ManifestPath:  filepath.Join(t.TempDir(), "manifest.jsonl"),
	})
	if err != nil {
		t.Fatal(err)
	}
	uploaded, err := client.Upload(context.Background(), airplan.Input{
		Reader: strings.NewReader("# Plan\n"), Name: "plan.md",
	})
	if err != nil {
		t.Fatal(err)
	}
	objectHandler, err := airplan.NewStoredObjectHandler(client)
	if err != nil {
		t.Fatal(err)
	}
	auth, err := httpapi.NewHeaderAuth("Remote-User")
	if err != nil {
		t.Fatal(err)
	}
	rest, err := httpapi.NewHandler(&airplan.HTTPOperations{
		Client: client, ServerVersion: "test",
	}, httpapi.Options{Auth: auth})
	if err != nil {
		t.Fatal(err)
	}
	mcpHandler, err := airplan.NewMCPHTTPHandlerWithOptions(
		client, "test", airplan.MCPHTTPOptions{},
	)
	if err != nil {
		t.Fatal(err)
	}
	handler, err := newServeHandlerWithOptions(
		rest, mcpHandler, auth, nil, objectHandler, serveHandlerOptions{
			mcpResourceURL:    "https://plans.example.com/mcp",
			mcpAuthServerURLs: []string{"https://auth.example.com"},
		},
	)
	if err != nil {
		t.Fatal(err)
	}
	server := httptest.NewServer(handler)
	t.Cleanup(server.Close)

	for _, target := range []string{
		"/.well-known/oauth-protected-resource",
		"/.well-known/oauth-protected-resource/mcp",
	} {
		resp := serveRequest(t, server, target)
		if resp.StatusCode != http.StatusOK {
			t.Errorf("GET %q = %d, want 200", target, resp.StatusCode)
		}
	}
	// Other .well-known paths stay reserved (never served from objects) and
	// traversal beneath .well-known does not redirect.
	if resp := serveRequest(t, server, "/.well-known/other"); resp.StatusCode != http.StatusNotFound {
		t.Errorf("GET /.well-known/other = %d, want 404", resp.StatusCode)
	}
	resp := serveRequest(t, server, "/.well-known/../"+uploaded.Key)
	if resp.StatusCode != http.StatusNotFound || resp.Header.Get("Location") != "" {
		t.Errorf("traversal status=%d location=%q", resp.StatusCode, resp.Header.Get("Location"))
	}
}
