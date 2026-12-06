package cli

import (
	"context"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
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
	return server, &logs, result.Key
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

func TestValidateServedKeyPrefix(t *testing.T) {
	for _, test := range []struct {
		backend airplan.Backend
		prefix  string
		wantErr string
	}{
		{backend: airplan.BackendLocal, prefix: "", wantErr: ""},
		{backend: airplan.BackendLocal, prefix: "team", wantErr: ""},
		{backend: airplan.BackendLocal, prefix: "/team/plans/", wantErr: ""},
		{backend: airplan.BackendLocal, prefix: "apix", wantErr: ""},
		{backend: airplan.BackendLocal, prefix: "api/uploads", wantErr: `reserved route segment "api"`},
		{backend: airplan.BackendLocal, prefix: "/mcp", wantErr: `reserved route segment "mcp"`},
		{backend: airplan.BackendLocal, prefix: "healthz", wantErr: `reserved route segment "healthz"`},
		{backend: airplan.BackendLocal, prefix: "openapi.yaml", wantErr: `reserved route segment "openapi.yaml"`},
		{backend: airplan.BackendS3, prefix: "api", wantErr: ""},
	} {
		err := validateServedKeyPrefix(&airplan.Config{
			Backend: test.backend, KeyPrefix: test.prefix,
		})
		switch {
		case test.wantErr == "" && err != nil:
			t.Errorf("prefix %q with %s = %v, want no error", test.prefix, test.backend, err)
		case test.wantErr != "" && (err == nil || !strings.Contains(err.Error(), test.wantErr)):
			t.Errorf("prefix %q with %s = %v, want it to contain %q",
				test.prefix, test.backend, err, test.wantErr)
		}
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
