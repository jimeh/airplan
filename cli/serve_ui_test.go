package cli

import (
	"bytes"
	"context"
	"io"
	"log/slog"
	"mime"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"net/textproto"
	"path/filepath"
	"strings"
	"testing"

	"github.com/jimeh/airplan/airplan"
	"github.com/jimeh/airplan/internal/httpapi"
	"github.com/jimeh/airplan/internal/serverlog"
)

const serveUIToken = "01234567890123456789012345678901"

const wantUICSP = "default-src 'none'; " +
	"script-src 'self'; " +
	"style-src 'self'; " +
	"img-src 'self'; " +
	"font-src 'self'; " +
	"connect-src 'self'; " +
	"form-action 'none'; " +
	"frame-ancestors 'none'; " +
	"base-uri 'none'"

func assertUISecurityHeaders(t *testing.T, response *http.Response) {
	t.Helper()

	want := map[string]string{
		"X-Content-Type-Options":       "nosniff",
		"Referrer-Policy":              "no-referrer",
		"X-Frame-Options":              "DENY",
		"Cache-Control":                "no-store",
		"Cross-Origin-Opener-Policy":   "same-origin",
		"Cross-Origin-Resource-Policy": "same-origin",
		"Content-Security-Policy":      wantUICSP,
	}
	for header, expected := range want {
		if got := response.Header.Get(header); got != expected {
			t.Errorf("%s = %q, want %q", header, got, expected)
		}
	}
}

func newTestUIServeServer(
	t *testing.T,
	localBackend bool,
	uiEnabled bool,
) (*httptest.Server, *serveLogBuffer, string) {
	t.Helper()

	cfg := &airplan.Config{
		Backend:      airplan.BackendS3,
		ManifestPath: filepath.Join(t.TempDir(), "manifest.jsonl"),
		Repository:   "none",
	}
	if localBackend {
		cfg = &airplan.Config{
			Backend:       airplan.BackendLocal,
			StorageDir:    filepath.Join(t.TempDir(), "storage"),
			PublicBaseURL: "https://plans.example.com",
			Repository:    "none",
			ManifestPath:  filepath.Join(t.TempDir(), "manifest.jsonl"),
		}
	}
	client, err := airplan.New(context.Background(), cfg)
	if err != nil {
		t.Fatal(err)
	}

	var objectKey string
	var objects http.Handler
	if localBackend {
		uploaded, uploadErr := client.Upload(context.Background(), airplan.Input{
			Reader: strings.NewReader("# Plan\n\nBody.\n"),
			Name:   "plan.md",
		})
		if uploadErr != nil {
			t.Fatal(uploadErr)
		}
		objectKey = uploaded.Key
		objectHandler, handlerErr := airplan.NewStoredObjectHandler(client)
		if handlerErr != nil {
			t.Fatal(handlerErr)
		}
		objects = objectHandler
	}

	operations := &airplan.HTTPOperations{
		Client: client, ServerVersion: "test",
	}
	rest, err := httpapi.NewHandler(operations, httpapi.Options{
		Token: serveUIToken,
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
	auth, err := httpapi.NewBearerAuth(serveUIToken)
	if err != nil {
		t.Fatal(err)
	}
	var uiHandler http.Handler
	if uiEnabled {
		uiHandler = airplan.NewUIHandler()
	}
	var logs serveLogBuffer
	logger := serverlog.New(&logs, slog.LevelDebug)
	server := httptest.NewServer(newServeHandler(
		rest, mcpHandler, auth, logger, objects, uiHandler,
	))
	t.Cleanup(server.Close)
	return server, &logs, objectKey
}

func doUIRequest(
	t *testing.T,
	server *httptest.Server,
	method string,
	target string,
) (*http.Response, string) {
	t.Helper()

	client := &http.Client{
		Transport: server.Client().Transport,
		CheckRedirect: func(*http.Request, []*http.Request) error {
			return http.ErrUseLastResponse
		},
	}
	request, err := http.NewRequest(method, server.URL+target, nil)
	if err != nil {
		t.Fatalf("%s %q: %v", method, target, err)
	}
	response, err := client.Do(request)
	if err != nil {
		t.Fatalf("%s %q: %v", method, target, err)
	}
	defer func() { _ = response.Body.Close() }()
	body, err := io.ReadAll(response.Body)
	if err != nil {
		t.Fatalf("read %s %q body: %v", method, target, err)
	}
	return response, string(body)
}

func TestResolveServeUIOptions(t *testing.T) {
	isolateEnv(t)
	unsetServerEnvironment(t)

	opts := &serveOptions{}
	cmd := newServeCmdWithOptions(opts)
	if err := resolveServeOptions(cmd, opts); err != nil {
		t.Fatal(err)
	}
	if opts.ui {
		t.Fatal("ui enabled by default, want false")
	}

	t.Run("env true enables ui", func(t *testing.T) {
		isolateEnv(t)
		unsetServerEnvironment(t)
		t.Setenv("AIRPLAN_SERVER_UI", "true")
		opts := &serveOptions{}
		cmd := newServeCmdWithOptions(opts)
		if err := resolveServeOptions(cmd, opts); err != nil {
			t.Fatal(err)
		}
		if !opts.ui {
			t.Fatal("ui = false, want true")
		}
	})

	t.Run("env false disables ui", func(t *testing.T) {
		isolateEnv(t)
		unsetServerEnvironment(t)
		t.Setenv("AIRPLAN_SERVER_UI", "false")
		opts := &serveOptions{}
		cmd := newServeCmdWithOptions(opts)
		if err := resolveServeOptions(cmd, opts); err != nil {
			t.Fatal(err)
		}
		if opts.ui {
			t.Fatal("ui = true, want false")
		}
	})

	t.Run("flag overrides env", func(t *testing.T) {
		isolateEnv(t)
		unsetServerEnvironment(t)
		t.Setenv("AIRPLAN_SERVER_UI", "true")
		opts := &serveOptions{}
		cmd := newServeCmdWithOptions(opts)
		if err := cmd.Flags().Set("ui", "false"); err != nil {
			t.Fatal(err)
		}
		if err := resolveServeOptions(cmd, opts); err != nil {
			t.Fatal(err)
		}
		if opts.ui {
			t.Fatal("flag --ui=false did not override AIRPLAN_SERVER_UI=true")
		}

		t.Setenv("AIRPLAN_SERVER_UI", "false")
		opts2 := &serveOptions{}
		cmd2 := newServeCmdWithOptions(opts2)
		if err := cmd2.Flags().Set("ui", "true"); err != nil {
			t.Fatal(err)
		}
		if err := resolveServeOptions(cmd2, opts2); err != nil {
			t.Fatal(err)
		}
		if !opts2.ui {
			t.Fatal("flag --ui=true did not override AIRPLAN_SERVER_UI=false")
		}
	})

	t.Run("invalid env rejected", func(t *testing.T) {
		isolateEnv(t)
		unsetServerEnvironment(t)
		t.Setenv("AIRPLAN_SERVER_UI", "1")
		opts := &serveOptions{}
		cmd := newServeCmdWithOptions(opts)
		if err := resolveServeOptions(cmd, opts); err == nil {
			t.Fatal("invalid AIRPLAN_SERVER_UI was accepted")
		}
	})
}

func TestServeUIDisabledByDefault(t *testing.T) {
	isolateEnv(t)

	for _, test := range []struct {
		name         string
		localBackend bool
	}{
		{name: "s3", localBackend: false},
		{name: "local", localBackend: true},
	} {
		t.Run(test.name, func(t *testing.T) {
			isolateEnv(t)
			server, _, objectKey := newTestUIServeServer(t, test.localBackend, false)

			for _, path := range []string{"/ui", "/ui/", "/ui/ui.js", "/ui/ui.css"} {
				response, _ := doUIRequest(t, server, http.MethodGet, path)
				if response.StatusCode != http.StatusNotFound {
					t.Errorf("GET %q = %d, want 404 when --ui is disabled",
						path, response.StatusCode)
				}
			}
			if test.localBackend {
				response, body := doUIRequest(t, server, http.MethodGet, "/"+objectKey)
				if response.StatusCode != http.StatusOK || !strings.Contains(body, "<!doctype html>") {
					t.Errorf("GET object = %d, want 200", response.StatusCode)
				}
				diverted, _ := doUIRequest(t, server, http.MethodGet, "/ui/../"+objectKey)
				if diverted.StatusCode != http.StatusNotFound {
					t.Errorf("GET /ui/../object with --ui=false = %d, want 404",
						diverted.StatusCode)
				}
				if csp := diverted.Header.Get("Content-Security-Policy"); csp != "" {
					t.Errorf("GET /ui/../object with --ui=false unexpectedly returned UI CSP %q",
						csp)
				}
			}
		})
	}
}

func TestServeUIEnabledRoutesHeadersAndMethods(t *testing.T) {
	isolateEnv(t)

	server, logs, _ := newTestUIServeServer(t, false, true)

	t.Run("GET and HEAD /ui redirect cleanly with security headers", func(t *testing.T) {
		getResp, _ := doUIRequest(t, server, http.MethodGet, "/ui")
		if getResp.StatusCode != http.StatusPermanentRedirect {
			t.Fatalf("GET /ui = %d, want 308", getResp.StatusCode)
		}
		if loc := getResp.Header.Get("Location"); loc != "/ui/" {
			t.Fatalf("Location = %q, want /ui/", loc)
		}
		assertUISecurityHeaders(t, getResp)

		headResp, headBody := doUIRequest(t, server, http.MethodHead, "/ui")
		if headResp.StatusCode != http.StatusPermanentRedirect {
			t.Fatalf("HEAD /ui = %d, want 308", headResp.StatusCode)
		}
		if loc := headResp.Header.Get("Location"); loc != "/ui/" {
			t.Fatalf("HEAD Location = %q, want /ui/", loc)
		}
		if headBody != "" {
			t.Fatalf("HEAD /ui body = %q, want empty", headBody)
		}
		assertUISecurityHeaders(t, headResp)
	})

	t.Run("GET and HEAD /ui/ serve shell without inline scripts, styles, or SVGs", func(t *testing.T) {
		resp, body := doUIRequest(t, server, http.MethodGet, "/ui/")
		if resp.StatusCode != http.StatusOK {
			t.Fatalf("GET /ui/ = %d, want 200", resp.StatusCode)
		}
		if ct := resp.Header.Get("Content-Type"); ct != "text/html; charset=utf-8" {
			t.Fatalf("Content-Type = %q, want text/html; charset=utf-8", ct)
		}
		assertUISecurityHeaders(t, resp)

		if !strings.Contains(body, `<link rel="stylesheet" href="./ui.css">`) {
			t.Errorf("HTML missing ./ui.css link")
		}
		if !strings.Contains(body, `<script src="./ui.js" defer></script>`) {
			t.Errorf("HTML missing ./ui.js script")
		}
		if strings.Contains(body, "<style") || strings.Contains(body, "<svg") {
			t.Errorf("HTML contains inline style or svg")
		}
		if strings.Count(body, "<script") != 1 {
			t.Errorf("HTML has %d script tags, want exactly 1 external script tag",
				strings.Count(body, "<script"))
		}

		headResp, headBody := doUIRequest(t, server, http.MethodHead, "/ui/")
		if headResp.StatusCode != http.StatusOK || headBody != "" {
			t.Fatalf("HEAD /ui/ = %d body=%q", headResp.StatusCode, headBody)
		}
		assertUISecurityHeaders(t, headResp)
	})

	t.Run("GET /ui/ui.css and /ui/ui.js", func(t *testing.T) {
		cssResp, cssBody := doUIRequest(t, server, http.MethodGet, "/ui/ui.css")
		if cssResp.StatusCode != http.StatusOK || cssBody == "" {
			t.Fatalf("GET /ui/ui.css = %d len=%d", cssResp.StatusCode, len(cssBody))
		}
		if ct := cssResp.Header.Get("Content-Type"); ct != "text/css; charset=utf-8" {
			t.Fatalf("css Content-Type = %q", ct)
		}
		assertUISecurityHeaders(t, cssResp)

		jsResp, jsBody := doUIRequest(t, server, http.MethodGet, "/ui/ui.js")
		if jsResp.StatusCode != http.StatusOK || jsBody == "" {
			t.Fatalf("GET /ui/ui.js = %d len=%d", jsResp.StatusCode, len(jsBody))
		}
		if ct := jsResp.Header.Get("Content-Type"); ct != "text/javascript; charset=utf-8" {
			t.Fatalf("js Content-Type = %q", ct)
		}
		assertUISecurityHeaders(t, jsResp)
	})

	t.Run("GET /ui/nonexistent returns 404 with security headers", func(t *testing.T) {
		resp, body := doUIRequest(t, server, http.MethodGet, "/ui/nonexistent")
		if resp.StatusCode != http.StatusNotFound || body != "not found\n" {
			t.Fatalf("GET /ui/nonexistent = %d %q", resp.StatusCode, body)
		}
		assertUISecurityHeaders(t, resp)
	})

	t.Run("non-GET/HEAD methods return 405 with Allow and security headers", func(t *testing.T) {
		for _, test := range []struct {
			method string
			path   string
		}{
			{http.MethodPost, "/ui"},
			{http.MethodPost, "/ui/"},
			{http.MethodDelete, "/ui/ui.js"},
			{http.MethodOptions, "/ui/"},
			{http.MethodPost, "/ui//ui.js"},
			{http.MethodPost, "/ui/./ui.js"},
		} {
			resp, _ := doUIRequest(t, server, test.method, test.path)
			if resp.StatusCode != http.StatusMethodNotAllowed {
				t.Errorf("%s %q = %d, want 405", test.method, test.path, resp.StatusCode)
			}
			if allow := resp.Header.Get("Allow"); allow != "GET, HEAD" {
				t.Errorf("%s %q Allow = %q, want GET, HEAD", test.method, test.path, allow)
			}
			if loc := resp.Header.Get("Location"); loc != "" {
				t.Errorf("%s %q redirected to %q", test.method, test.path, loc)
			}
			assertUISecurityHeaders(t, resp)
		}
	})

	t.Run("non-canonical /ui/* paths stay on UI handler without ServeMux redirect", func(t *testing.T) {
		for _, path := range []string{
			"/ui//missing",
			"/ui//ui.js",
			"/ui/./ui.js",
			"/ui/../secret",
		} {
			getResp, getBody := doUIRequest(t, server, http.MethodGet, path)
			if getResp.StatusCode != http.StatusNotFound || getBody != "not found\n" {
				t.Errorf("GET %q = %d %q, want 404 not found", path, getResp.StatusCode, getBody)
			}
			if loc := getResp.Header.Get("Location"); loc != "" {
				t.Errorf("GET %q redirected to %q", path, loc)
			}
			assertUISecurityHeaders(t, getResp)

			headResp, headBody := doUIRequest(t, server, http.MethodHead, path)
			if headResp.StatusCode != http.StatusNotFound || headBody != "" {
				t.Errorf("HEAD %q = %d %q, want 404 empty body", path, headResp.StatusCode, headBody)
			}
			if loc := headResp.Header.Get("Location"); loc != "" {
				t.Errorf("HEAD %q redirected to %q", path, loc)
			}
			assertUISecurityHeaders(t, headResp)
		}

		siblingResp, _ := doUIRequest(t, server, http.MethodGet, "/uix/foo")
		if siblingResp.StatusCode != http.StatusNotFound {
			t.Fatalf("GET /uix/foo = %d, want 404", siblingResp.StatusCode)
		}
		if csp := siblingResp.Header.Get("Content-Security-Policy"); csp != "" {
			t.Errorf("GET /uix/foo unexpectedly received UI CSP %q", csp)
		}
	})

	completed := serveCompletedRequests(logs)
	if !strings.Contains(completed, `transport=ui`) ||
		!strings.Contains(completed, `path=unmatched`) {
		t.Errorf("expected sanitized ui logs, got:\n%s", completed)
	}
	if strings.Contains(completed, "nonexistent") {
		t.Errorf("unmatched UI path leaked into logs:\n%s", completed)
	}
}

func TestSafeUILogPath(t *testing.T) {
	isolateEnv(t)

	for _, path := range []string{"/ui", "/ui/", "/ui/ui.css", "/ui/ui.js"} {
		req := httptest.NewRequest(http.MethodGet, path, nil)
		if got := safeUILogPath(req); got != path {
			t.Errorf("safeUILogPath(%q) = %q, want %q", path, got, path)
		}
	}
	req := httptest.NewRequest(http.MethodGet, "/ui/secret-probe", nil)
	if got := safeUILogPath(req); got != "unmatched" {
		t.Errorf("safeUILogPath(unmatched) = %q, want unmatched", got)
	}
}

func TestServeUILocalBackendIsolationAndRejectsReservedPrefix(t *testing.T) {
	isolateEnv(t)

	server, logs, objectKey := newTestUIServeServer(t, true, true)

	uiResp, uiBody := doUIRequest(t, server, http.MethodGet, "/ui/")
	if uiResp.StatusCode != http.StatusOK || !strings.Contains(uiBody, "./ui.js") {
		t.Fatalf("GET /ui/ on local backend = %d", uiResp.StatusCode)
	}
	assertUISecurityHeaders(t, uiResp)

	objResp, objBody := doUIRequest(t, server, http.MethodGet, "/"+objectKey)
	if objResp.StatusCode != http.StatusOK || !strings.Contains(objBody, "<!doctype html>") {
		t.Fatalf("GET stored object = %d", objResp.StatusCode)
	}

	for _, traversal := range []string{
		"/ui/../" + objectKey,
		"/ui//" + objectKey,
		"/ui/./" + objectKey,
		"/ui//missing",
		"/ui//ui.js",
		"/ui/./ui.js",
	} {
		resp, body := doUIRequest(t, server, http.MethodGet, traversal)
		if resp.StatusCode != http.StatusNotFound || body != "not found\n" {
			t.Errorf("GET %q = %d %q, want 404 not found", traversal, resp.StatusCode, body)
		}
		if loc := resp.Header.Get("Location"); loc != "" {
			t.Errorf("GET %q redirected to %q", traversal, loc)
		}
		assertUISecurityHeaders(t, resp)

		postResp, _ := doUIRequest(t, server, http.MethodPost, traversal)
		if postResp.StatusCode != http.StatusMethodNotAllowed {
			t.Errorf("POST %q = %d, want 405", traversal, postResp.StatusCode)
		}
		if allow := postResp.Header.Get("Allow"); allow != "GET, HEAD" {
			t.Errorf("POST %q Allow = %q, want GET, HEAD", traversal, allow)
		}
		assertUISecurityHeaders(t, postResp)
	}

	siblingResp, _ := doUIRequest(t, server, http.MethodGet, "/uix/missing")
	if siblingResp.StatusCode != http.StatusNotFound {
		t.Fatalf("GET /uix/missing = %d, want 404", siblingResp.StatusCode)
	}
	if csp := siblingResp.Header.Get("Content-Security-Policy"); csp != "" {
		t.Errorf("GET /uix/missing unexpectedly received UI CSP %q", csp)
	}

	completed := serveCompletedRequests(logs)
	if strings.Contains(completed, objectKey) {
		t.Errorf("object key leaked into UI/object logs:\n%s", completed)
	}
	if !strings.Contains(completed, "transport=ui") || !strings.Contains(completed, "path=unmatched") {
		t.Errorf("expected UI unmatched logs, got:\n%s", completed)
	}

	t.Run("rejects key_prefix ui", func(t *testing.T) {
		isolateEnv(t)
		t.Setenv("AIRPLAN_SERVER_TOKEN", serveUIToken)
		t.Setenv("AIRPLAN_BACKEND", "local")
		t.Setenv("AIRPLAN_STORAGE_DIR", filepath.Join(t.TempDir(), "storage"))
		t.Setenv("AIRPLAN_PUBLIC_BASE_URL", "https://plans.example.com")
		t.Setenv("AIRPLAN_KEY_PREFIX", "ui")

		_, _, err := executeCommand(t, "", "", "serve", "--listen", "127.0.0.1:0")
		if err == nil || !strings.Contains(err.Error(), `reserved route segment "ui"`) {
			t.Fatalf("serve with key_prefix ui = %v, want reserved-route error", err)
		}
	})

	t.Run("rejects public_base_url /ui", func(t *testing.T) {
		isolateEnv(t)
		t.Setenv("AIRPLAN_SERVER_TOKEN", serveUIToken)
		t.Setenv("AIRPLAN_BACKEND", "local")
		t.Setenv("AIRPLAN_STORAGE_DIR", filepath.Join(t.TempDir(), "storage"))
		t.Setenv("AIRPLAN_PUBLIC_BASE_URL", "https://plans.example.com/ui")

		_, _, err := executeCommand(t, "", "", "serve", "--listen", "127.0.0.1:0")
		if err == nil || !strings.Contains(err.Error(), `reserved route segment "ui"`) {
			t.Fatalf("serve with public_base_url /ui = %v, want reserved-route error", err)
		}
	})
}

func TestServeUIBrowserFormDataUploadCompatibility(t *testing.T) {
	isolateEnv(t)

	server, _, _ := newTestUIServeServer(t, true, true)
	client := server.Client()

	writeJSONMetadataPart := func(t *testing.T, writer *multipart.Writer, jsonPayload string) {
		t.Helper()
		hdr := make(textproto.MIMEHeader)
		hdr.Set("Content-Disposition", `form-data; name="metadata"`)
		hdr.Set("Content-Type", "application/json")
		part, err := writer.CreatePart(hdr)
		if err != nil {
			t.Fatal(err)
		}
		if _, err := io.WriteString(part, jsonPayload); err != nil {
			t.Fatal(err)
		}
	}

	assertFirstPartJSONMetadata := func(t *testing.T, raw []byte, contentType string) {
		t.Helper()
		_, params, err := mime.ParseMediaType(contentType)
		if err != nil {
			t.Fatalf("ParseMediaType(%q): %v", contentType, err)
		}
		reader := multipart.NewReader(bytes.NewReader(raw), params["boundary"])
		part, err := reader.NextPart()
		if err != nil {
			t.Fatalf("NextPart: %v", err)
		}
		if part.FormName() != "metadata" {
			t.Fatalf("first part FormName = %q, want metadata", part.FormName())
		}
		if part.FileName() != "" {
			t.Fatalf("metadata part FileName = %q, want empty", part.FileName())
		}
		if ct := part.Header.Get("Content-Type"); ct != "application/json" {
			t.Fatalf("metadata Content-Type = %q, want application/json", ct)
		}
	}

	t.Run("document upload with application/json metadata part and no filename", func(t *testing.T) {
		var buf bytes.Buffer
		writer := multipart.NewWriter(&buf)
		writeJSONMetadataPart(t, writer, `{"name":"plan.md","format":"md","title":"UI Plan"}`)
		part, err := writer.CreateFormFile("document", "plan.md")
		if err != nil {
			t.Fatal(err)
		}
		if _, err := io.WriteString(part, "# UI Plan\n\nBody.\n"); err != nil {
			t.Fatal(err)
		}
		if err := writer.Close(); err != nil {
			t.Fatal(err)
		}

		contentType := writer.FormDataContentType()
		assertFirstPartJSONMetadata(t, buf.Bytes(), contentType)

		req, err := http.NewRequest(http.MethodPost, server.URL+"/api/v1/uploads/documents", &buf)
		if err != nil {
			t.Fatal(err)
		}
		req.Header.Set("Authorization", "Bearer "+serveUIToken)
		req.Header.Set("Content-Type", contentType)
		resp, err := client.Do(req)
		if err != nil {
			t.Fatal(err)
		}
		defer func() { _ = resp.Body.Close() }()
		if resp.StatusCode != http.StatusCreated {
			body, _ := io.ReadAll(resp.Body)
			t.Fatalf("POST document = %d: %s", resp.StatusCode, body)
		}
	})

	t.Run("collection upload with application/json metadata part and no filename", func(t *testing.T) {
		var buf bytes.Buffer
		writer := multipart.NewWriter(&buf)
		writeJSONMetadataPart(t, writer, `{"title":"UI Collection"}`)
		part, err := writer.CreateFormFile("files", "notes.txt")
		if err != nil {
			t.Fatal(err)
		}
		if _, err := io.WriteString(part, "collection notes\n"); err != nil {
			t.Fatal(err)
		}
		if err := writer.Close(); err != nil {
			t.Fatal(err)
		}

		contentType := writer.FormDataContentType()
		assertFirstPartJSONMetadata(t, buf.Bytes(), contentType)

		req, err := http.NewRequest(http.MethodPost, server.URL+"/api/v1/uploads/collections", &buf)
		if err != nil {
			t.Fatal(err)
		}
		req.Header.Set("Authorization", "Bearer "+serveUIToken)
		req.Header.Set("Content-Type", contentType)
		resp, err := client.Do(req)
		if err != nil {
			t.Fatal(err)
		}
		defer func() { _ = resp.Body.Close() }()
		if resp.StatusCode != http.StatusCreated {
			body, _ := io.ReadAll(resp.Body)
			t.Fatalf("POST collection = %d: %s", resp.StatusCode, body)
		}
	})
}
