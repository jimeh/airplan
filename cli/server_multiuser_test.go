package cli

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"os"
	"path"
	"path/filepath"
	"reflect"
	"runtime"
	"slices"
	"strings"
	"sync"
	"sync/atomic"
	"testing"

	"github.com/jimeh/airplan/airplan"
	"github.com/jimeh/airplan/internal/httpapi"
	"github.com/modelcontextprotocol/go-sdk/mcp"
)

type multiUserHeaderRoundTripper struct {
	userValues []string
	omitHeader bool
	origin     string
	base       http.RoundTripper
}

func (rt *multiUserHeaderRoundTripper) RoundTrip(
	req *http.Request,
) (*http.Response, error) {
	clone := req.Clone(req.Context())
	clone.Header.Del("Authorization")
	clone.Header.Del("Remote-User")
	if !rt.omitHeader {
		for _, value := range rt.userValues {
			clone.Header.Add("Remote-User", value)
		}
	}
	if rt.origin != "" {
		clone.Header.Set("Origin", rt.origin)
	}
	base := rt.base
	if base == nil {
		base = http.DefaultTransport
	}
	return base.RoundTrip(clone)
}

type multiUserServeHarness struct {
	server  *httptest.Server
	cfg     *airplan.Config
	opts    *serveOptions
	manager *serveUserManager
	logs    *serveLogBuffer
}

func newMultiUserServeHarness(
	t *testing.T,
	cfgModifier func(cfg *airplan.Config),
	optsModifier func(opts *serveOptions),
	userCacheCapacity int,
) *multiUserServeHarness {
	t.Helper()
	isolateEnv(t)

	storageDir := filepath.Join(t.TempDir(), "storage")
	manifestPath := filepath.Join(t.TempDir(), "manifest.jsonl")
	cfg := &airplan.Config{
		Backend:      airplan.BackendLocal,
		StorageDir:   storageDir,
		ManifestPath: manifestPath,
	}
	if cfgModifier != nil {
		cfgModifier(cfg)
	}

	opts := &serveOptions{
		listen:          "127.0.0.1:8080",
		authMode:        "header",
		trustProxyAuth:  true,
		multiUserPrefix: true,
		authUserHeader:  "Remote-User",
		maxFiles:        airplan.DefaultMaxFiles,
	}
	if optsModifier != nil {
		optsModifier(opts)
	}

	var logBuf serveLogBuffer
	logger := slog.New(slog.NewJSONHandler(&logBuf, &slog.HandlerOptions{
		Level: slog.LevelDebug,
	}))

	ts := httptest.NewUnstartedServer(nil)
	if cfg.EffectiveBackend() == airplan.BackendLocal {
		baseURLPath := ""
		if cfg.PublicBaseURL != "" {
			baseURLPath = strings.TrimRight(cfg.PublicBaseURL, "/")
			if !strings.HasPrefix(baseURLPath, "http://") &&
				!strings.HasPrefix(baseURLPath, "https://") {
				if !strings.HasPrefix(baseURLPath, "/") {
					baseURLPath = "/" + baseURLPath
				}
			} else {
				baseURLPath = ""
			}
		}
		if baseURLPath != "" || cfg.PublicBaseURL == "" {
			cfg.PublicBaseURL = "http://" + ts.Listener.Addr().String() + baseURLPath
		}
	}

	baseClient, err := airplan.New(context.Background(), cfg)
	if err != nil {
		ts.Close()
		t.Fatalf("airplan.New(base) = %v", err)
	}
	auth, err := buildServeAuthenticator(opts)
	if err != nil {
		ts.Close()
		t.Fatalf("buildServeAuthenticator() = %v", err)
	}
	handler, manager, err := buildServeHTTPHandlerWithManager(
		cfg, baseClient, auth, logger, opts, userCacheCapacity,
	)
	if err != nil {
		ts.Close()
		t.Fatalf("buildServeHTTPHandlerWithManager() = %v", err)
	}
	ts.Config.Handler = handler
	ts.Start()
	t.Cleanup(ts.Close)

	return &multiUserServeHarness{
		server:  ts,
		cfg:     cfg,
		opts:    opts,
		manager: manager,
		logs:    &logBuf,
	}
}

func (h *multiUserServeHarness) restClient(
	t *testing.T, user string,
) *httpapi.Client {
	t.Helper()
	hc := &http.Client{
		Transport: &multiUserHeaderRoundTripper{
			userValues: []string{user},
			base:       h.server.Client().Transport,
		},
	}
	client, err := httpapi.NewClient(h.server.URL, "header-auth-unused", hc)
	if err != nil {
		t.Fatalf("httpapi.NewClient(%q) = %v", user, err)
	}
	return client
}

func (h *multiUserServeHarness) mcpSession(
	t *testing.T, user string, origin string,
) *mcp.ClientSession {
	t.Helper()
	hc := &http.Client{
		Transport: &multiUserHeaderRoundTripper{
			userValues: []string{user},
			origin:     origin,
			base:       h.server.Client().Transport,
		},
	}
	client := mcp.NewClient(&mcp.Implementation{
		Name:    "test-" + user,
		Version: "1.0.0",
	}, nil)
	transport := &mcp.StreamableClientTransport{
		Endpoint:             h.server.URL + "/mcp",
		HTTPClient:           hc,
		MaxRetries:           -1,
		DisableStandaloneSSE: true,
	}
	session, err := client.Connect(context.Background(), transport, nil)
	if err != nil {
		t.Fatalf("mcp.Connect(%q) = %v", user, err)
	}
	t.Cleanup(func() { _ = session.Close() })
	return session
}

func callMCPJSONTool(
	t *testing.T,
	session *mcp.ClientSession,
	name string,
	args any,
	out any,
) (*mcp.CallToolResult, error) {
	t.Helper()
	res, err := session.CallTool(context.Background(), &mcp.CallToolParams{
		Name:      name,
		Arguments: args,
	})
	if err != nil {
		return nil, err
	}
	if res.IsError {
		var msgs []string
		for _, content := range res.Content {
			if tc, ok := content.(*mcp.TextContent); ok {
				msgs = append(msgs, tc.Text)
			}
		}
		return res, fmt.Errorf("mcp tool %s error: %s", name, strings.Join(msgs, "; "))
	}
	if out != nil {
		var payload []byte
		if res.StructuredContent != nil {
			raw, marshalErr := json.Marshal(res.StructuredContent)
			if marshalErr != nil {
				return res, marshalErr
			}
			payload = raw
		} else {
			for _, content := range res.Content {
				if tc, ok := content.(*mcp.TextContent); ok {
					payload = []byte(tc.Text)
					break
				}
			}
		}
		if err := json.Unmarshal(payload, out); err != nil {
			t.Fatalf("unmarshal mcp tool %s output %q: %v", name, string(payload), err)
		}
	}
	return res, nil
}

func httpGetAnonymous(t *testing.T, rawURL string) (int, string) {
	t.Helper()
	resp, err := http.Get(rawURL) //nolint:gosec,noctx // local httptest URL
	if err != nil {
		t.Fatalf("GET %s = %v", rawURL, err)
	}
	defer func() { _ = resp.Body.Close() }()
	body, err := io.ReadAll(resp.Body)
	if err != nil {
		t.Fatalf("read body %s = %v", rawURL, err)
	}
	return resp.StatusCode, string(body)
}

func TestServeMultiUserUsernameValidation(t *testing.T) {
	t.Run("local_empty_prefix_grammar_and_reserved", func(t *testing.T) {
		h := newMultiUserServeHarness(t, nil, nil, 0)

		maxLen64 := "a" + strings.Repeat("b0._-", 12) + "xyz"
		if len(maxLen64) != 64 {
			t.Fatalf("len(maxLen64) = %d, want 64", len(maxLen64))
		}
		for _, validUser := range []string{
			"a",
			"alice",
			"Alice_1.dev-ops",
			"0ops-team.v2",
			maxLen64,
		} {
			caps, err := h.restClient(t, validUser).Capabilities(context.Background())
			if err != nil {
				t.Fatalf("Capabilities(%q) = %v, want success", validUser, err)
			}
			if caps.APIVersion == "" {
				t.Fatalf("Capabilities(%q) empty api_version", validUser)
			}
		}

		for _, missing := range []struct {
			name   string
			values []string
			omit   bool
		}{
			{name: "missing", omit: true},
			{name: "empty", values: []string{""}},
			{name: "whitespace_value", values: []string{"   \t  "}},
			{name: "space_inside", values: []string{"alice bob"}},
			{name: "duplicate", values: []string{"alice", "bob"}},
		} {
			t.Run("401_"+missing.name, func(t *testing.T) {
				req, err := http.NewRequestWithContext(
					context.Background(),
					http.MethodGet,
					h.server.URL+"/api/v1/capabilities",
					nil,
				)
				if err != nil {
					t.Fatal(err)
				}
				if !missing.omit {
					for _, v := range missing.values {
						req.Header.Add("Remote-User", v)
					}
				}
				resp, err := h.server.Client().Do(req)
				if err != nil {
					t.Fatalf("request failed: %v", err)
				}
				defer func() { _ = resp.Body.Close() }()
				if resp.StatusCode != http.StatusUnauthorized {
					t.Fatalf("status = %d, want 401", resp.StatusCode)
				}
				if got := resp.Header.Get("Cache-Control"); got != "no-store" {
					t.Fatalf("Cache-Control = %q, want no-store", got)
				}
			})
		}

		for _, invalidUser := range []string{
			".",
			"..",
			".alice",
			".well-known",
			"_alice",
			"-alice",
			"alice/bob",
			`alice\bob`,
			"../alice",
			"alice/../bob",
			"alice@example.com",
			"alice+bob",
			"alice$bob",
			"alicé",
			strings.Repeat("a", 65),
			"api",
			"mcp",
			"healthz",
			"openapi.yaml",
		} {
			_, err := h.restClient(t, invalidUser).Capabilities(context.Background())
			var problem *httpapi.ProblemError
			if !errors.As(err, &problem) {
				t.Fatalf("Capabilities(%q) err = %T (%v), want *httpapi.ProblemError",
					invalidUser, err, err)
			}
			if problem.Problem.Status != http.StatusForbidden {
				t.Fatalf("Capabilities(%q) status = %d, want 403", invalidUser, problem.Problem.Status)
			}
			if problem.Problem.Code != "forbidden" {
				t.Fatalf("Capabilities(%q) code = %q, want forbidden", invalidUser, problem.Problem.Code)
			}
			if problem.Problem.Detail != "The authenticated user is not permitted." {
				t.Fatalf("Capabilities(%q) detail = %q, want static sanitized message",
					invalidUser, problem.Problem.Detail)
			}
		}
	})

	for _, tc := range []struct {
		name        string
		keyPrefix   string
		baseURLPath string
		wantPrefix  string
	}{
		{
			name:       "local_nonempty_key_prefix_allows_reserved",
			keyPrefix:  "team",
			wantPrefix: "team/",
		},
		{
			name:        "local_nonempty_public_base_url_path_allows_reserved",
			baseURLPath: "/plans",
			wantPrefix:  "",
		},
	} {
		t.Run(tc.name, func(t *testing.T) {
			h := newMultiUserServeHarness(t, func(cfg *airplan.Config) {
				cfg.KeyPrefix = tc.keyPrefix
				cfg.PublicBaseURL = tc.baseURLPath
			}, nil, 0)

			for _, reserved := range []string{"api", "mcp", "healthz", "openapi.yaml"} {
				client := h.restClient(t, reserved)
				res, err := client.UploadDocument(
					context.Background(),
					httpapi.DocumentMetadata{Name: reserved + ".md"},
					strings.NewReader("# Reserved\n\nContent for "+reserved+"\n"),
				)
				if err != nil {
					t.Fatalf("UploadDocument(%q) = %v", reserved, err)
				}
				wantKeyPrefix := tc.wantPrefix + reserved + "/"
				if !strings.HasPrefix(res.Key, wantKeyPrefix) {
					t.Fatalf("res.Key = %q, want prefix %q", res.Key, wantKeyPrefix)
				}
				status, body := httpGetAnonymous(t, res.URL)
				if status != http.StatusOK || !strings.Contains(body, "Content for "+reserved) {
					t.Fatalf("GET %s = %d, body=%q", res.URL, status, body)
				}
			}

			// Verify fixed API and MCP routes are still intact.
			status, body := httpGetAnonymous(t, h.server.URL+"/healthz")
			if status != http.StatusOK || !strings.Contains(body, `"ok"`) {
				t.Fatalf("GET /healthz = %d %q", status, body)
			}
			if _, err := h.restClient(t, "api").Capabilities(context.Background()); err != nil {
				t.Fatalf("/api/v1/capabilities failed: %v", err)
			}
			session := h.mcpSession(t, "mcp", "")
			var listed struct {
				Manifest struct {
					Records []json.RawMessage `json:"records"`
				} `json:"manifest"`
			}
			if _, err := callMCPJSONTool(
				t, session, "list_uploads", map[string]any{"source": "manifest"}, &listed,
			); err != nil {
				t.Fatalf("MCP list_uploads for user mcp = %v", err)
			}
			if len(listed.Manifest.Records) != 1 {
				t.Fatalf("len(listed.Manifest.Records) = %d, want 1",
					len(listed.Manifest.Records))
			}
		})
	}

	t.Run("s3_empty_prefix_allows_reserved_segments", func(t *testing.T) {
		isolateEnv(t)
		fake := newFakeS3(t)
		cfg := &airplan.Config{
			Backend:         airplan.BackendS3,
			Endpoint:        fake.server.URL,
			Bucket:          "plans",
			Region:          "us-east-1",
			AccessKeyID:     "test-access",
			SecretAccessKey: "test-secret",
			PublicBaseURL:   "https://plans.example.com",
			ManifestPath:    filepath.Join(t.TempDir(), "manifest.jsonl"),
			Repository:      "none",
		}
		opts := &serveOptions{
			listen:          "127.0.0.1:8080",
			authMode:        "header",
			trustProxyAuth:  true,
			multiUserPrefix: true,
			authUserHeader:  "Remote-User",
			maxFiles:        airplan.DefaultMaxFiles,
		}
		baseClient, err := airplan.New(context.Background(), cfg)
		if err != nil {
			t.Fatalf("airplan.New(s3) = %v", err)
		}
		auth, err := buildServeAuthenticator(opts)
		if err != nil {
			t.Fatalf("buildServeAuthenticator() = %v", err)
		}
		handler, _, err := buildServeHTTPHandlerWithManager(
			cfg, baseClient, auth, nil, opts, 0,
		)
		if err != nil {
			t.Fatalf("buildServeHTTPHandlerWithManager() = %v", err)
		}
		ts := httptest.NewServer(handler)
		t.Cleanup(ts.Close)

		for _, reserved := range []string{"api", "mcp", "healthz", "openapi.yaml"} {
			hc := &http.Client{
				Transport: &multiUserHeaderRoundTripper{
					userValues: []string{reserved},
					base:       ts.Client().Transport,
				},
			}
			client, err := httpapi.NewClient(ts.URL, "header-auth-unused", hc)
			if err != nil {
				t.Fatal(err)
			}
			res, err := client.UploadDocument(
				context.Background(),
				httpapi.DocumentMetadata{Name: reserved + ".md"},
				strings.NewReader("# S3\n\nS3 body for "+reserved+"\n"),
			)
			if err != nil {
				t.Fatalf("S3 UploadDocument(%q) = %v", reserved, err)
			}
			if !strings.HasPrefix(res.Key, reserved+"/") {
				t.Fatalf("S3 res.Key = %q, want prefix %q", res.Key, reserved+"/")
			}
		}
	})
}

func TestServeMultiUserPreBodyRejectionAndNoReflection(t *testing.T) {
	h := newMultiUserServeHarness(t, nil, func(opts *serveOptions) {
		opts.allowedOrigins = []string{"https://app.example.com"}
	}, 0)

	makeMultipartBody := func(t *testing.T) (*serveRecordingBody, string) {
		t.Helper()
		var buf bytes.Buffer
		mw := multipart.NewWriter(&buf)
		if err := mw.WriteField("metadata", `{"name":"secret.md"}`); err != nil {
			t.Fatal(err)
		}
		fw, err := mw.CreateFormFile("file", "secret.md")
		if err != nil {
			t.Fatal(err)
		}
		if _, err := fw.Write([]byte("# Secret\n")); err != nil {
			t.Fatal(err)
		}
		if err := mw.Close(); err != nil {
			t.Fatal(err)
		}
		return &serveRecordingBody{Reader: bytes.NewReader(buf.Bytes())}, mw.FormDataContentType()
	}

	assertRejectedBeforeBody := func(
		t *testing.T,
		method string,
		endpoint string,
		user string,
		contentType string,
		origin string,
		newBody func() []byte,
		wantHeader string,
		wantVarySingleOrigin bool,
	) {
		t.Helper()
		rawPayload := newBody()

		// 1. Direct handler invocation proves the server never calls r.Body.Read.
		recBody := &serveRecordingBody{Reader: bytes.NewReader(rawPayload)}
		directReq := httptest.NewRequest(method, h.server.URL+endpoint, recBody)
		directReq.Header.Set("Remote-User", user)
		if contentType != "" {
			directReq.Header.Set("Content-Type", contentType)
		}
		if origin != "" {
			directReq.Header.Set("Origin", origin)
		}
		rec := httptest.NewRecorder()
		h.server.Config.Handler.ServeHTTP(rec, directReq)
		if rec.Code != http.StatusForbidden {
			t.Fatalf("direct %s %s (%q) status = %d body=%s, want 403",
				method, endpoint, user, rec.Code, rec.Body.String())
		}
		if recBody.reads != 0 {
			t.Fatalf("%s %s (%q) read request body %d times, want 0",
				method, endpoint, user, recBody.reads)
		}

		// 2. Wire HTTP request verifies end-to-end transport status, headers & body.
		req, err := http.NewRequestWithContext(
			context.Background(), method, h.server.URL+endpoint, bytes.NewReader(rawPayload),
		)
		if err != nil {
			t.Fatal(err)
		}
		req.Header.Set("Remote-User", user)
		if contentType != "" {
			req.Header.Set("Content-Type", contentType)
		}
		if origin != "" {
			req.Header.Set("Origin", origin)
		}
		resp, err := h.server.Client().Do(req)
		if err != nil {
			t.Fatalf("%s %s (%q) failed: %v", method, endpoint, user, err)
		}
		defer func() { _ = resp.Body.Close() }()
		rawBody, err := io.ReadAll(resp.Body)
		if err != nil {
			t.Fatal(err)
		}
		if resp.StatusCode != http.StatusForbidden {
			t.Fatalf("%s %s (%q) status = %d body=%s, want 403",
				method, endpoint, user, resp.StatusCode, rawBody)
		}
		if got := resp.Header.Get("Cache-Control"); got != "no-store" {
			t.Fatalf("Cache-Control = %q, want no-store", got)
		}
		if wantHeader != "" && resp.Header.Get("Access-Control-Allow-Origin") != wantHeader {
			t.Fatalf("Access-Control-Allow-Origin = %q, want %q",
				resp.Header.Get("Access-Control-Allow-Origin"), wantHeader)
		}
		if wantVarySingleOrigin {
			originCount := 0
			for _, hdr := range resp.Header.Values("Vary") {
				for _, part := range strings.Split(hdr, ",") {
					if strings.EqualFold(strings.TrimSpace(part), "Origin") {
						originCount++
					}
				}
			}
			if originCount != 1 {
				t.Fatalf("Vary Origin count = %d (%v), want 1",
					originCount, resp.Header.Values("Vary"))
			}
		}
		var problem struct {
			Code   string `json:"code"`
			Detail string `json:"detail"`
		}
		if err := json.Unmarshal(rawBody, &problem); err != nil {
			t.Fatalf("unmarshal problem %q: %v", rawBody, err)
		}
		if problem.Code != "forbidden" {
			t.Fatalf("problem.Code = %q, want forbidden", problem.Code)
		}
		if strings.Contains(string(rawBody), user) {
			t.Fatalf("response reflected untrusted username %q in %s", user, rawBody)
		}
		usersRoot := filepath.Join(filepath.Dir(h.cfg.ManifestPath), "users")
		if _, statErr := os.Stat(usersRoot); !errors.Is(statErr, os.ErrNotExist) {
			t.Fatalf("users dir %q exists unexpectedly (%v)", usersRoot, statErr)
		}
	}

	makeMultipartRaw := func(t *testing.T) ([]byte, string) {
		recBody, ct := makeMultipartBody(t)
		raw, err := io.ReadAll(recBody)
		if err != nil {
			t.Fatal(err)
		}
		return raw, ct
	}
	mpRaw1, mpCT1 := makeMultipartRaw(t)
	assertRejectedBeforeBody(
		t, http.MethodPost, "/api/v1/uploads/documents", "evil$user",
		mpCT1, "", func() []byte { return mpRaw1 }, "", false,
	)
	mpRaw2, mpCT2 := makeMultipartRaw(t)
	assertRejectedBeforeBody(
		t, http.MethodPost, "/api/v1/uploads/documents", "api",
		mpCT2, "", func() []byte { return mpRaw2 }, "", false,
	)

	assertRejectedBeforeBody(
		t, http.MethodPost, "/api/v1/sync", "bad@user",
		"application/json", "", func() []byte { return []byte(`{"dry_run":true}`) }, "", false,
	)

	assertRejectedBeforeBody(
		t, http.MethodPost, "/mcp", "evil/../user",
		"application/json", "https://app.example.com",
		func() []byte { return []byte(`{"jsonrpc":"2.0","id":1,"method":"initialize"}`) },
		"https://app.example.com", true,
	)

	logs := h.logs.String()
	for _, secretUser := range []string{"evil$user", "bad@user", "evil/../user"} {
		if strings.Contains(logs, secretUser) {
			t.Fatalf("logs leaked untrusted username %q:\n%s", secretUser, logs)
		}
	}
	if !strings.Contains(logs, `"invalid_user"`) {
		t.Fatalf("expected invalid_user reason in debug logs:\n%s", logs)
	}
}

func TestServeMultiUserEndToEndRESTIsolation(t *testing.T) {
	for _, tc := range []struct {
		name       string
		keyPrefix  string
		wantPrefix string
	}{
		{name: "empty_base_prefix", keyPrefix: "", wantPrefix: ""},
		{name: "team_base_prefix", keyPrefix: "team", wantPrefix: "team/"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			h := newMultiUserServeHarness(t, func(cfg *airplan.Config) {
				cfg.KeyPrefix = tc.keyPrefix
			}, nil, 0)

			ctx := context.Background()
			alice := h.restClient(t, "alice")
			bob := h.restClient(t, "bob")

			aliceDoc, err := alice.UploadDocument(
				ctx,
				httpapi.DocumentMetadata{Name: "alice.md", Slug: "alice-plan"},
				strings.NewReader("# Alice Plan\n\nSecret Alice payload\n"),
			)
			if err != nil {
				t.Fatalf("alice.UploadDocument() = %v", err)
			}
			aliceCol, err := alice.UploadCollection(
				ctx,
				httpapi.CollectionMetadata{Title: "Alice Collection"},
				[]httpapi.CollectionFile{{
					Name:        "notes.txt",
					ContentType: "text/plain",
					Size:        int64(len("alice collection secret")),
					Reader:      strings.NewReader("alice collection secret"),
				}},
			)
			if err != nil {
				t.Fatalf("alice.UploadCollection() = %v", err)
			}

			bobDoc, err := bob.UploadDocument(
				ctx,
				httpapi.DocumentMetadata{Name: "bob.md", Slug: "bob-plan"},
				strings.NewReader("# Bob Plan\n\nSecret Bob payload\n"),
			)
			if err != nil {
				t.Fatalf("bob.UploadDocument() = %v", err)
			}
			bobRev, err := bob.CreateDocumentRevision(ctx, httpapi.CreateDocumentRevisionUpload{
				Metadata: httpapi.CreateDocumentRevisionMetadata{
					Target: bobDoc.URL,
					Name:   "bob-plan.md",
				},
				Document: strings.NewReader("# Bob Plan v2\n\nSecret Bob rev2\n"),
			})
			if err != nil {
				t.Fatalf("bob.CreateDocumentRevision() = %v\nlogs:\n%s",
					err, h.logs.String())
			}
			bobUpdDoc, err := bob.UploadDocument(
				ctx,
				httpapi.DocumentMetadata{Name: "bob-upd.md"},
				strings.NewReader("# Bob Upd\n\nOriginal upd\n"),
			)
			if err != nil {
				t.Fatalf("bob.UploadDocument(upd) = %v", err)
			}
			bobUpdRes, err := bob.UpdateDocument(
				ctx,
				httpapi.UpdateDocumentMetadata{Target: bobUpdDoc.URL, Name: "bob-upd.md"},
				strings.NewReader("# Bob Upd v2\n\nUpdated upd\n"),
			)
			if err != nil {
				t.Fatalf("bob.UpdateDocument() = %v", err)
			}
			bobCol, err := bob.UploadCollection(
				ctx,
				httpapi.CollectionMetadata{Title: "Bob Collection"},
				[]httpapi.CollectionFile{{
					Name:        "bob.txt",
					ContentType: "text/plain",
					Size:        int64(len("bob collection secret")),
					Reader:      strings.NewReader("bob collection secret"),
				}},
			)
			if err != nil {
				t.Fatalf("bob.UploadCollection() = %v", err)
			}

			// Verify prefix isolation & separate per-user manifest files.
			if !strings.HasPrefix(aliceDoc.Key, tc.wantPrefix+"alice/") {
				t.Fatalf("aliceDoc.Key = %q, want prefix %q",
					aliceDoc.Key, tc.wantPrefix+"alice/")
			}
			if !strings.HasPrefix(bobDoc.Key, tc.wantPrefix+"bob/") {
				t.Fatalf("bobDoc.Key = %q, want prefix %q",
					bobDoc.Key, tc.wantPrefix+"bob/")
			}
			if _, err := os.Stat(h.cfg.ManifestPath); !errors.Is(err, os.ErrNotExist) {
				t.Fatalf("base manifest %q should stay unused, stat=%v",
					h.cfg.ManifestPath, err)
			}
			aliceManifest := userManifestPath(h.cfg.ManifestPath, "alice")
			bobManifest := userManifestPath(h.cfg.ManifestPath, "bob")
			if !strings.Contains(aliceManifest, filepath.Join("users", "616c696365")) ||
				!strings.Contains(bobManifest, filepath.Join("users", "626f62")) {
				t.Fatalf("unexpected encoded manifest paths: alice=%q bob=%q",
					aliceManifest, bobManifest)
			}
			for _, mp := range []string{aliceManifest, bobManifest} {
				info, statErr := os.Stat(mp)
				if statErr != nil {
					t.Fatalf("manifest %q missing: %v", mp, statErr)
				}
				dirInfo, dirErr := os.Stat(filepath.Dir(mp))
				if dirErr != nil {
					t.Fatalf("manifest dir %q missing: %v", filepath.Dir(mp), dirErr)
				}
				if runtime.GOOS != "windows" {
					if dirInfo.Mode().Perm() != 0o700 {
						t.Fatalf("dir %q mode = %o, want 0700",
							filepath.Dir(mp), dirInfo.Mode().Perm())
					}
					if info.Mode().Perm() != 0o600 {
						t.Fatalf("file %q mode = %o, want 0600", mp, info.Mode().Perm())
					}
				}
			}

			// Anonymous local object handler serves both users' capability URLs.
			for _, checkURL := range []struct {
				url  string
				want string
			}{
				{aliceDoc.URL, "Secret Alice payload"},
				{bobDoc.URL, "Secret Bob payload"},
				{bobRev.URL, "Secret Bob rev2"},
				{bobUpdRes.URL, "Updated upd"},
			} {
				status, body := httpGetAnonymous(t, checkURL.url)
				if status != http.StatusOK || !strings.Contains(body, checkURL.want) {
					t.Fatalf("GET %s = %d, want substring %q", checkURL.url, status, checkURL.want)
				}
				headResp, err := http.Head(checkURL.url) //nolint:gosec,noctx // local test URL
				if err != nil {
					t.Fatalf("HEAD %s = %v", checkURL.url, err)
				}
				_ = headResp.Body.Close()
				if headResp.StatusCode != http.StatusOK {
					t.Fatalf("HEAD %s = %d, want 200", checkURL.url, headResp.StatusCode)
				}
			}

			// List manifest & storage return only the caller's own uploads.
			aliceManifestList, err := alice.ListManifestUploads(ctx)
			if err != nil {
				t.Fatalf("alice.ListManifestUploads() = %v", err)
			}
			if len(aliceManifestList.Records) != 2 {
				t.Fatalf("alice manifest records = %d, want 2", len(aliceManifestList.Records))
			}
			for _, rec := range aliceManifestList.Records {
				if !strings.HasPrefix(rec.Key, tc.wantPrefix+"alice/") ||
					rec.MarkerKey == bobDoc.MarkerKey || rec.MarkerKey == bobCol.MarkerKey {
					t.Fatalf("alice manifest leaked non-alice record %+v", rec)
				}
			}
			aliceStorageList, err := alice.ListStorageUploads(ctx)
			if err != nil {
				t.Fatalf("alice.ListStorageUploads() = %v", err)
			}
			if len(aliceStorageList.Uploads) != 2 {
				t.Fatalf("alice storage uploads = %d, want 2", len(aliceStorageList.Uploads))
			}
			for _, item := range aliceStorageList.Uploads {
				if item.ID == bobDoc.ID || item.ID == bobCol.ID ||
					!strings.HasPrefix(item.MarkerKey, tc.wantPrefix+"alice/") {
					t.Fatalf("alice storage item %+v outside alice prefix", item)
				}
			}

			// Every target shape for Bob's document must be rejected for Alice.
			bobTargets := []string{
				bobDoc.URL,
				bobDoc.Key,
				bobDoc.MarkerKey,
				path.Dir(bobDoc.Key),
				bobDoc.ID,
			}
			for _, target := range bobTargets {
				if _, err := alice.InspectUpload(ctx, httpapi.TargetRequest{URLOrKey: target}); err == nil {
					t.Fatalf("alice.InspectUpload(%q) succeeded unexpectedly", target)
				}
				if _, err := alice.GetUpload(ctx, httpapi.GetUploadRequest{URLOrKey: target}); err == nil {
					t.Fatalf("alice.GetUpload(%q) succeeded unexpectedly", target)
				}
				if _, err := alice.GetUpload(ctx, httpapi.GetUploadRequest{URLOrKey: target, Source: true}); err == nil {
					t.Fatalf("alice.GetUpload(source, %q) succeeded unexpectedly", target)
				}
				if _, err := alice.DeleteUpload(ctx, httpapi.DeleteRequest{URLOrKey: target, Force: true}); err == nil {
					t.Fatalf("alice.DeleteUpload(force, %q) succeeded unexpectedly", target)
				}
				if _, err := alice.ProtectUpload(ctx, httpapi.ProtectRequest{URLOrKey: target, Reason: "pwn"}); err == nil {
					t.Fatalf("alice.ProtectUpload(%q) succeeded unexpectedly", target)
				}
				if _, err := alice.CreateDocumentRevision(ctx, httpapi.CreateDocumentRevisionUpload{
					Metadata: httpapi.CreateDocumentRevisionMetadata{Target: target, Name: "hijack.md"},
					Document: strings.NewReader("# Hijack\n"),
				}); err == nil {
					t.Fatalf("alice.CreateDocumentRevision(%q) succeeded unexpectedly", target)
				}
				if _, err := alice.UpdateDocument(
					ctx,
					httpapi.UpdateDocumentMetadata{Target: target, Name: "hijack.md"},
					strings.NewReader("# Hijack\n"),
				); err == nil {
					t.Fatalf("alice.UpdateDocument(%q) succeeded unexpectedly", target)
				}
				if _, err := alice.PlanDocumentUpgrade(ctx, httpapi.UpgradePlanRequest{
					Target: target,
					Force:  true,
				}); err == nil {
					t.Fatalf("alice.PlanDocumentUpgrade(%q) succeeded unexpectedly", target)
				}
			}

			// Bob protects bobDoc; Alice cannot unprotect it.
			prot, err := bob.ProtectUpload(ctx, httpapi.ProtectRequest{
				URLOrKey: bobDoc.URL,
				Reason:   "keep bob plan",
			})
			if err != nil || !prot.Protected {
				t.Fatalf("bob.ProtectUpload() = %+v, err=%v", prot, err)
			}
			for _, target := range bobTargets {
				if _, err := alice.UnprotectUpload(ctx, httpapi.TargetRequest{URLOrKey: target}); err == nil {
					t.Fatalf("alice.UnprotectUpload(%q) succeeded unexpectedly", target)
				}
			}
			bobInsp, err := bob.InspectUpload(ctx, httpapi.TargetRequest{URLOrKey: bobDoc.URL})
			if err != nil || !bobInsp.Protected {
				t.Fatalf("bob doc should still exist and stay protected: insp=%+v, err=%v", bobInsp, err)
			}

			// Upgrade isolation: exact bob plan AND poisoned marker key both fail for Alice.
			bobPlan, err := bob.PlanDocumentUpgrade(ctx, httpapi.UpgradePlanRequest{
				Target: bobDoc.URL,
				Force:  true,
			})
			if err != nil {
				t.Fatalf("bob.PlanDocumentUpgrade() = %v", err)
			}
			if _, err := alice.ExecuteDocumentUpgrade(ctx, bobPlan); err == nil {
				t.Fatalf("alice.ExecuteDocumentUpgrade(bobPlan) succeeded unexpectedly")
			}
			alicePlan, err := alice.PlanDocumentUpgrade(ctx, httpapi.UpgradePlanRequest{
				Target: aliceDoc.URL,
				Force:  true,
			})
			if err != nil {
				t.Fatalf("alice.PlanDocumentUpgrade() = %v", err)
			}
			poisonPlan := alicePlan
			poisonPlan.MarkerKey = bobDoc.MarkerKey
			if _, err := alice.ExecuteDocumentUpgrade(ctx, poisonPlan); err == nil {
				t.Fatalf("alice.ExecuteDocumentUpgrade(poisoned MarkerKey) succeeded unexpectedly")
			}

			aliceBulkPlan, err := alice.PlanBulkUpgrade(ctx, httpapi.BulkUpgradeOptions{})
			if err != nil {
				t.Fatalf("alice.PlanBulkUpgrade() = %v", err)
			}
			for _, item := range aliceBulkPlan.Items {
				if strings.Contains(item.MarkerKey, "/bob/") || strings.HasPrefix(item.MarkerKey, "bob/") {
					t.Fatalf("alice.PlanBulkUpgrade leaked bob marker %q", item.MarkerKey)
				}
			}
			bulkExec, err := alice.ExecuteBulkUpgrade(ctx, httpapi.BulkUpgradeRequest{
				Items: []httpapi.UpgradeDocumentPlan{bobPlan},
			})
			if err == nil && (bulkExec.Upgraded != 0 || bulkExec.Failed == 0) {
				t.Fatalf("alice.ExecuteBulkUpgrade(bobPlan) unexpected result: %+v", bulkExec)
			}

			// Sync isolation: wiping alice's manifest and syncing recovers only alice's uploads.
			if err := os.Remove(aliceManifest); err != nil {
				t.Fatalf("remove alice manifest: %v", err)
			}
			syncRes, err := alice.SyncManifest(ctx, httpapi.SyncRequest{DryRun: false, Prune: true})
			if err != nil {
				t.Fatalf("alice.SyncManifest() = %v", err)
			}
			if len(syncRes.AddedRecords) != 2 {
				t.Fatalf("alice SyncManifest added %d records, want 2", len(syncRes.AddedRecords))
			}
			for _, rec := range syncRes.AddedRecords {
				if !strings.HasPrefix(rec.Key, tc.wantPrefix+"alice/") ||
					rec.MarkerKey == bobDoc.MarkerKey || rec.MarkerKey == bobCol.MarkerKey {
					t.Fatalf("alice SyncManifest imported non-alice upload %+v", rec)
				}
			}

			// Purge preview & execution isolation.
			for _, src := range []httpapi.PurgePreviewRequestSource{"manifest", "storage"} {
				preview, err := alice.PreviewPurge(ctx, httpapi.PurgePreviewRequest{
					Source: src,
					All:    true,
				})
				if err != nil {
					t.Fatalf("alice.PreviewPurge(%s) = %v", src, err)
				}
				for _, cand := range preview.Candidates {
					if cand.UploadID == bobDoc.ID || cand.UploadID == bobCol.ID {
						t.Fatalf("alice.PreviewPurge(%s) leaked bob upload %q", src, cand.UploadID)
					}
				}
			}
			purgeRes, err := alice.ExecutePurge(ctx, httpapi.PurgeRequest{
				UploadIds:        []string{bobDoc.ID, bobCol.ID},
				IncludeVersioned: true,
			})
			if err == nil {
				for _, item := range purgeRes.Items {
					if item.Deleted != nil {
						t.Fatalf("alice.ExecutePurge deleted bob upload %+v", item)
					}
				}
			}
			if _, err := alice.DeleteUpload(ctx, httpapi.DeleteRequest{
				URLOrKey: bobCol.ID, Force: true,
			}); err == nil {
				t.Fatalf("alice.DeleteUpload(bobCol) succeeded unexpectedly")
			}

			// Alice can still purge her own upload cleanly while Bob remains intact.
			ownPurge, err := alice.ExecutePurge(ctx, httpapi.PurgeRequest{
				UploadIds: []string{aliceCol.ID},
			})
			if err != nil || len(ownPurge.Items) != 1 || ownPurge.Items[0].Deleted == nil {
				t.Fatalf("alice.ExecutePurge(own) = %+v, err=%v", ownPurge, err)
			}
			if _, err := bob.InspectUpload(ctx, httpapi.TargetRequest{
				URLOrKey: bobDoc.URL,
			}); err != nil {
				t.Fatalf("bob.InspectUpload(bobDoc, after alice) = %v", err)
			}
			bobPageDL, err := bob.GetUpload(ctx, httpapi.GetUploadRequest{
				URLOrKey: bobDoc.URL,
			})
			if err != nil {
				t.Fatalf("bob.GetUpload(page) failed after alice cross-user attempts: %v", err)
			}
			bobPageBytes, err := io.ReadAll(bobPageDL.Body)
			_ = bobPageDL.Body.Close()
			if err != nil || !strings.Contains(string(bobPageBytes), "Secret Bob payload") {
				t.Fatalf("bob page download err=%v", err)
			}
			bobSrcDL, err := bob.GetUpload(ctx, httpapi.GetUploadRequest{
				URLOrKey: path.Dir(bobDoc.Key),
				Source:   true,
			})
			if err != nil {
				t.Fatalf("bob.GetUpload(source) failed after alice cross-user attempts: %v", err)
			}
			bobSrcBytes, err := io.ReadAll(bobSrcDL.Body)
			_ = bobSrcDL.Body.Close()
			if err != nil || !strings.Contains(string(bobSrcBytes), "Secret Bob payload") {
				t.Fatalf("bob source download err=%v body=%q", err, bobSrcBytes)
			}
			if _, err := bob.InspectUpload(ctx, httpapi.TargetRequest{URLOrKey: bobCol.URL}); err != nil {
				t.Fatalf("bob.InspectUpload(bobCol) failed: %v", err)
			}
		})
	}

	t.Run("disable_manifest_isolates_storage_without_creating_manifest_files", func(t *testing.T) {
		h := newMultiUserServeHarness(t, func(cfg *airplan.Config) {
			cfg.DisableManifest = true
			cfg.ManifestPath = filepath.Join(t.TempDir(), "never-created.jsonl")
		}, nil, 0)
		alice := h.restClient(t, "alice")
		bob := h.restClient(t, "bob")

		aliceDoc, err := alice.UploadDocument(
			context.Background(),
			httpapi.DocumentMetadata{Name: "a.md"},
			strings.NewReader("# A\n"),
		)
		if err != nil {
			t.Fatalf("alice.UploadDocument() = %v", err)
		}
		if _, err := bob.UploadDocument(
			context.Background(),
			httpapi.DocumentMetadata{Name: "b.md"},
			strings.NewReader("# B\n"),
		); err != nil {
			t.Fatalf("bob.UploadDocument() = %v", err)
		}
		usersDir := filepath.Join(filepath.Dir(h.cfg.ManifestPath), "users")
		if _, statErr := os.Stat(usersDir); !errors.Is(statErr, os.ErrNotExist) {
			t.Fatalf("users manifest dir %q created despite DisableManifest (%v)",
				usersDir, statErr)
		}
		bobList, err := bob.ListStorageUploads(context.Background())
		if err != nil {
			t.Fatalf("bob.ListStorageUploads() = %v", err)
		}
		if len(bobList.Uploads) != 1 || strings.HasPrefix(bobList.Uploads[0].MarkerKey, "alice/") {
			t.Fatalf("bob storage uploads = %+v, want only bob's upload", bobList.Uploads)
		}
		if _, err := bob.InspectUpload(context.Background(), httpapi.TargetRequest{
			URLOrKey: aliceDoc.URL,
		}); err == nil {
			t.Fatalf("bob.InspectUpload(aliceDoc) succeeded unexpectedly")
		}
	})
}

func TestServeMultiUserHostedMCPIsolation(t *testing.T) {
	const allowedOrigin = "https://app.example.com"
	h := newMultiUserServeHarness(t, nil, func(opts *serveOptions) {
		opts.allowedOrigins = []string{allowedOrigin}
	}, 0)

	// Verify initialize HTTP headers on /mcp (single Vary: Origin + Cache-Control: no-store).
	initReq, err := http.NewRequestWithContext(
		context.Background(),
		http.MethodPost,
		h.server.URL+"/mcp/",
		strings.NewReader(`{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-03-26","capabilities":{},"clientInfo":{"name":"probe","version":"1.0"}}}`),
	)
	if err != nil {
		t.Fatal(err)
	}
	initReq.Header.Set("Remote-User", "alice")
	initReq.Header.Set("Origin", allowedOrigin)
	initReq.Header.Set("Content-Type", "application/json")
	initReq.Header.Set("Accept", "application/json, text/event-stream")
	initResp, err := h.server.Client().Do(initReq)
	if err != nil {
		t.Fatalf("POST /mcp/ initialize failed: %v", err)
	}
	_ = initResp.Body.Close()
	if initResp.StatusCode != http.StatusOK {
		t.Fatalf("POST /mcp/ initialize status = %d, want 200", initResp.StatusCode)
	}
	if got := initResp.Header.Get("Cache-Control"); !strings.Contains(got, "no-store") {
		t.Fatalf("MCP Cache-Control = %q, want no-store", got)
	}
	varyOrigins := 0
	for _, hdr := range initResp.Header.Values("Vary") {
		for _, token := range strings.Split(hdr, ",") {
			if strings.EqualFold(strings.TrimSpace(token), "Origin") {
				varyOrigins++
			}
		}
	}
	if varyOrigins != 1 {
		t.Fatalf("MCP Vary Origin count = %d (%v), want 1",
			varyOrigins, initResp.Header.Values("Vary"))
	}

	aliceMCP := h.mcpSession(t, "alice", allowedOrigin)
	bobMCP := h.mcpSession(t, "bob", allowedOrigin)

	var aliceRes, bobRes httpapi.UploadResult
	if _, err := callMCPJSONTool(t, aliceMCP, "upload_document", map[string]any{
		"name":    "alice-mcp.md",
		"content": "# Alice MCP\n\nAlice MCP secret\n",
	}, &aliceRes); err != nil {
		t.Fatalf("alice upload_document = %v", err)
	}
	if _, err := callMCPJSONTool(t, bobMCP, "upload_document", map[string]any{
		"name":    "bob-mcp.md",
		"content": "# Bob MCP\n\nBob MCP secret\n",
	}, &bobRes); err != nil {
		t.Fatalf("bob upload_document = %v", err)
	}

	// List isolation for both manifest and storage.
	var manifestListed struct {
		Manifest struct {
			Records []struct {
				Key       string `json:"key"`
				MarkerKey string `json:"marker_key"`
			} `json:"records"`
		} `json:"manifest"`
	}
	if _, err := callMCPJSONTool(t, aliceMCP, "list_uploads", map[string]any{
		"source": "manifest",
	}, &manifestListed); err != nil {
		t.Fatalf("alice list_uploads(manifest) = %v", err)
	}
	if len(manifestListed.Manifest.Records) != 1 ||
		manifestListed.Manifest.Records[0].Key != aliceRes.Key {
		t.Fatalf("alice list_uploads(manifest) = %+v, want only %q",
			manifestListed.Manifest.Records, aliceRes.Key)
	}

	var storageListed struct {
		Storage []struct {
			Dir       string `json:"dir"`
			MarkerKey string `json:"marker_key"`
		} `json:"storage"`
	}
	if _, err := callMCPJSONTool(t, aliceMCP, "list_uploads", map[string]any{
		"source": "storage",
	}, &storageListed); err != nil {
		t.Fatalf("alice list_uploads(storage) = %v", err)
	}
	if len(storageListed.Storage) != 1 || storageListed.Storage[0].Dir != aliceRes.ID {
		t.Fatalf("alice list_uploads(storage) = %+v, want only %q",
			storageListed.Storage, aliceRes.ID)
	}

	// Bob protects his document; Alice tries every MCP mutation/read tool against Bob.
	if _, err := callMCPJSONTool(t, bobMCP, "protect_upload", map[string]any{
		"url_or_key": bobRes.URL,
		"reason":     "mcp protected",
	}, nil); err != nil {
		t.Fatalf("bob protect_upload = %v", err)
	}

	bobTargets := []string{bobRes.URL, bobRes.MarkerKey, bobRes.ID}
	for _, target := range bobTargets {
		if _, err := callMCPJSONTool(t, aliceMCP, "inspect_upload", map[string]any{
			"url_or_key": target,
		}, nil); err == nil {
			t.Fatalf("alice inspect_upload(%q) succeeded unexpectedly", target)
		}
		if _, err := callMCPJSONTool(t, aliceMCP, "protect_upload", map[string]any{
			"url_or_key": target,
		}, nil); err == nil {
			t.Fatalf("alice protect_upload(%q) succeeded unexpectedly", target)
		}
		if _, err := callMCPJSONTool(t, aliceMCP, "unprotect_upload", map[string]any{
			"url_or_key": target,
		}, nil); err == nil {
			t.Fatalf("alice unprotect_upload(%q) succeeded unexpectedly", target)
		}
		if _, err := callMCPJSONTool(t, aliceMCP, "delete_upload", map[string]any{
			"url_or_key": target,
			"force":      true,
		}, nil); err == nil {
			t.Fatalf("alice delete_upload(%q) succeeded unexpectedly", target)
		}
		if _, err := callMCPJSONTool(t, aliceMCP, "new_document_revision", map[string]any{
			"url_or_key": target,
			"name":       "hijack.md",
			"content":    "# Hijack\n",
		}, nil); err == nil {
			t.Fatalf("alice new_document_revision(%q) succeeded unexpectedly", target)
		}
		if _, err := callMCPJSONTool(t, aliceMCP, "update_document", map[string]any{
			"url_or_key": target,
			"name":       "hijack.md",
			"content":    "# Hijack\n",
		}, nil); err == nil {
			t.Fatalf("alice update_document(%q) succeeded unexpectedly", target)
		}
		if _, err := callMCPJSONTool(t, aliceMCP, "upgrade_document", map[string]any{
			"url_or_key": target,
			"apply":      true,
			"force":      true,
		}, nil); err == nil {
			t.Fatalf("alice upgrade_document(%q) succeeded unexpectedly", target)
		}
	}

	var bobUpgradePreview httpapi.UpgradeDocumentPlan
	if _, err := callMCPJSONTool(t, bobMCP, "upgrade_document", map[string]any{
		"url_or_key": bobRes.URL,
		"apply":      false,
		"force":      true,
	}, &bobUpgradePreview); err != nil {
		t.Fatalf("bob upgrade_document preview = %v", err)
	}
	var aliceBulkPreview httpapi.BulkUpgradePlan
	if _, err := callMCPJSONTool(t, aliceMCP, "upgrade_documents", map[string]any{
		"apply": false,
	}, &aliceBulkPreview); err != nil {
		t.Fatalf("alice upgrade_documents preview = %v", err)
	}
	for _, item := range aliceBulkPreview.Items {
		if strings.Contains(item.MarkerKey, "bob/") {
			t.Fatalf("alice upgrade_documents preview leaked bob item %+v", item)
		}
	}
	var aliceBulkExec httpapi.BulkUpgradeResult
	_, execErr := callMCPJSONTool(t, aliceMCP, "upgrade_documents", map[string]any{
		"apply": true,
		"items": []httpapi.UpgradeDocumentPlan{bobUpgradePreview},
	}, &aliceBulkExec)
	if execErr == nil && (aliceBulkExec.Upgraded != 0 || aliceBulkExec.Failed == 0) {
		t.Fatalf("alice upgrade_documents(apply bob plan) = %+v", aliceBulkExec)
	}

	var aliceSync httpapi.SyncResult
	if _, err := callMCPJSONTool(t, aliceMCP, "sync_manifest", map[string]any{
		"apply": true,
		"prune": true,
	}, &aliceSync); err != nil {
		t.Fatalf("alice sync_manifest = %v", err)
	}
	var purgePreview httpapi.PurgePreview
	if _, err := callMCPJSONTool(t, aliceMCP, "preview_purge", map[string]any{
		"source": "storage",
		"all":    true,
	}, &purgePreview); err != nil {
		t.Fatalf("alice preview_purge = %v", err)
	}
	for _, cand := range purgePreview.Candidates {
		if cand.UploadID == bobRes.ID {
			t.Fatalf("alice preview_purge leaked bob upload %q", bobRes.ID)
		}
	}
	var purgeExec httpapi.PurgeResult
	purgeErrRes, purgeErr := callMCPJSONTool(t, aliceMCP, "execute_purge", map[string]any{
		"upload_ids":        []string{bobRes.ID},
		"include_versioned": true,
	}, &purgeExec)
	if purgeErr == nil && len(purgeExec.Items) > 0 && purgeExec.Items[0].Deleted != nil {
		t.Fatalf("alice execute_purge deleted bob upload: %+v (%v)", purgeExec, purgeErrRes)
	}

	// Verify Bob's upload still exists, stays protected, and resolves anonymously.
	var bobInsp httpapi.UploadInspection
	for _, bobTarget := range []string{bobRes.URL, bobRes.MarkerKey, path.Dir(bobRes.Key)} {
		if _, err := callMCPJSONTool(t, bobMCP, "inspect_upload", map[string]any{
			"url_or_key": bobTarget,
		}, &bobInsp); err != nil {
			t.Fatalf("bob inspect_upload(%q) = %v\nlogs:\n%s", bobTarget, err, h.logs.String())
		}
		if !bobInsp.Protected {
			t.Fatalf("bob upload (%q) lost protection: %+v", bobTarget, bobInsp)
		}
	}
	status, body := httpGetAnonymous(t, bobRes.URL)
	if status != http.StatusOK || !strings.Contains(body, "Bob MCP secret") {
		t.Fatalf("GET %s = %d, body=%q", bobRes.URL, status, body)
	}
}

func TestServeMultiUserCacheBoundednessAndConcurrency(t *testing.T) {
	t.Run("lru_eviction_and_rebuild", func(t *testing.T) {
		h := newMultiUserServeHarness(t, nil, nil, 3)
		ctx := context.Background()

		u2Doc, err := h.restClient(t, "u2").UploadDocument(
			ctx,
			httpapi.DocumentMetadata{Name: "u2.md"},
			strings.NewReader("# U2\n\nPersisted across eviction\n"),
		)
		if err != nil {
			t.Fatalf("u2 upload = %v", err)
		}
		if _, err := h.restClient(t, "u1").Capabilities(ctx); err != nil {
			t.Fatal(err)
		}
		if _, err := h.restClient(t, "u3").Capabilities(ctx); err != nil {
			t.Fatal(err)
		}
		if got := h.manager.cachedLen(); got != 3 {
			t.Fatalf("cachedLen = %d, want 3", got)
		}

		// Touch u1 so LRU order (MRU -> LRU) becomes u1, u3, u2.
		if _, err := h.restClient(t, "u1").Capabilities(ctx); err != nil {
			t.Fatal(err)
		}
		// Adding u4 must keep capacity at 3 and evict u2 specifically.
		if _, err := h.restClient(t, "u4").Capabilities(ctx); err != nil {
			t.Fatal(err)
		}
		if got := h.manager.cachedLen(); got != 3 {
			t.Fatalf("cachedLen after u4 = %d, want 3", got)
		}
		h.manager.mu.Lock()
		_, hasU1 := h.manager.entries["u1"]
		_, hasU2 := h.manager.entries["u2"]
		_, hasU3 := h.manager.entries["u3"]
		_, hasU4 := h.manager.entries["u4"]
		h.manager.mu.Unlock()
		if !hasU1 || hasU2 || !hasU3 || !hasU4 {
			t.Fatalf("unexpected cache keys: u1=%v u2=%v u3=%v u4=%v",
				hasU1, hasU2, hasU3, hasU4)
		}

		// Re-accessing u2 lazily rebuilds its runtime and reads its prior upload.
		u2List, err := h.restClient(t, "u2").ListManifestUploads(ctx)
		if err != nil {
			t.Fatalf("u2.ListManifestUploads() after eviction = %v", err)
		}
		if len(u2List.Records) != 1 || u2List.Records[0].Key != u2Doc.Key {
			t.Fatalf("u2 records after rebuild = %+v, want key %s", u2List.Records, u2Doc.Key)
		}
		if got := h.manager.cachedLen(); got != 3 {
			t.Fatalf("cachedLen after u2 rebuild = %d, want 3", got)
		}
	})

	t.Run("concurrent_rest_and_mcp_with_evictions", func(t *testing.T) {
		h := newMultiUserServeHarness(t, nil, nil, 3)
		const userCount = 8

		var (
			mu          sync.Mutex
			expectedIDs = make(map[string][]string, userCount)
			errCh       = make(chan error, userCount*2)
			wg          sync.WaitGroup
		)

		for idx := range userCount {
			user := fmt.Sprintf("user-%d", idx)
			wg.Add(1)
			go func(u string) {
				defer wg.Done()
				ctx := context.Background()
				client := h.restClient(t, u)

				res, err := client.UploadDocument(
					ctx,
					httpapi.DocumentMetadata{Name: u + ".md"},
					strings.NewReader(fmt.Sprintf("# %s\n\nBody for %s\n", u, u)),
				)
				if err != nil {
					errCh <- fmt.Errorf("%s rest upload: %w", u, err)
					return
				}
				if !strings.HasPrefix(res.Key, u+"/") {
					errCh <- fmt.Errorf("%s rest key %q outside prefix", u, res.Key)
					return
				}

				hc := &http.Client{
					Transport: &multiUserHeaderRoundTripper{
						userValues: []string{u},
						base:       h.server.Client().Transport,
					},
				}
				mcpClient := mcp.NewClient(&mcp.Implementation{
					Name:    "race-" + u,
					Version: "1.0.0",
				}, nil)
				session, err := mcpClient.Connect(ctx, &mcp.StreamableClientTransport{
					Endpoint:             h.server.URL + "/mcp",
					HTTPClient:           hc,
					MaxRetries:           -1,
					DisableStandaloneSSE: true,
				}, nil)
				if err != nil {
					errCh <- fmt.Errorf("%s mcp connect: %w", u, err)
					return
				}
				defer func() { _ = session.Close() }()

				mcpCall, err := session.CallTool(ctx, &mcp.CallToolParams{
					Name: "upload_document",
					Arguments: map[string]any{
						"name":    u + "-mcp.md",
						"content": fmt.Sprintf("# %s MCP\n\nMCP body %s\n", u, u),
					},
				})
				if err != nil || mcpCall.IsError {
					errCh <- fmt.Errorf("%s mcp upload: err=%v isError=%v",
						u, err, mcpCall != nil && mcpCall.IsError)
					return
				}
				var mcpRes httpapi.UploadResult
				raw, marshalErr := json.Marshal(mcpCall.StructuredContent)
				if marshalErr != nil {
					errCh <- fmt.Errorf("%s marshal mcp upload: %w", u, marshalErr)
					return
				}
				if unmarshalErr := json.Unmarshal(raw, &mcpRes); unmarshalErr != nil {
					errCh <- fmt.Errorf("%s unmarshal mcp upload: %w", u, unmarshalErr)
					return
				}

				mu.Lock()
				expectedIDs[u] = []string{res.ID, mcpRes.ID}
				mu.Unlock()
			}(user)
		}
		wg.Wait()
		close(errCh)
		for err := range errCh {
			t.Fatal(err)
		}

		if got := h.manager.cachedLen(); got > 3 {
			t.Fatalf("cachedLen = %d, want <= 3", got)
		}
		for user, wantIDs := range expectedIDs {
			gotStorage, err := h.restClient(t, user).ListStorageUploads(context.Background())
			if err != nil {
				t.Fatalf("%s ListStorageUploads = %v", user, err)
			}
			var gotIDs []string
			for _, item := range gotStorage.Uploads {
				gotIDs = append(gotIDs, item.ID)
			}
			slices.Sort(gotIDs)
			sortedWant := slices.Clone(wantIDs)
			slices.Sort(sortedWant)
			if !reflect.DeepEqual(gotIDs, sortedWant) {
				t.Fatalf("%s storage IDs = %v, want %v", user, gotIDs, sortedWant)
			}
		}
	})

	t.Run("coalesces_concurrent_cache_misses_per_user", func(t *testing.T) {
		h := newMultiUserServeHarness(t, nil, nil, 8)
		var buildCount atomic.Int32
		started := make(chan struct{})
		release := make(chan struct{})
		var startOnce sync.Once

		origBuilder := h.manager.buildRuntime
		h.manager.buildRuntime = func(ctx context.Context, user string) (*serveUserRuntime, error) {
			if user == "burst" {
				buildCount.Add(1)
				startOnce.Do(func() { close(started) })
				<-release
			}
			return origBuilder(ctx, user)
		}

		const workers = 16
		runtimes := make([]*serveUserRuntime, workers)
		errs := make([]error, workers)
		var wg sync.WaitGroup
		for i := range workers {
			wg.Add(1)
			go func(idx int) {
				defer wg.Done()
				runtimes[idx], errs[idx] = h.manager.runtimeForUser(context.Background(), "burst")
			}(i)
		}

		<-started
		// Verify a canceled waiter unblocks independently without canceling the shared build.
		cancelCtx, cancel := context.WithCancel(context.Background())
		cancelDone := make(chan error, 1)
		go func() {
			_, err := h.manager.runtimeForUser(cancelCtx, "burst")
			cancelDone <- err
		}()
		cancel()
		if err := <-cancelDone; !errors.Is(err, context.Canceled) {
			t.Fatalf("canceled waiter err = %v, want context.Canceled", err)
		}

		close(release)
		wg.Wait()

		if got := buildCount.Load(); got != 1 {
			t.Fatalf("buildCount = %d, want 1", got)
		}
		for i := range workers {
			if errs[i] != nil {
				t.Fatalf("worker %d err = %v", i, errs[i])
			}
			if runtimes[i] == nil || runtimes[i] != runtimes[0] {
				t.Fatalf("worker %d returned distinct runtime %p vs %p", i, runtimes[i], runtimes[0])
			}
		}
	})
}

func TestServeMultiUserCaseDistinctUsersIsolateManifests(t *testing.T) {
	h := newMultiUserServeHarness(t, nil, nil, 0)
	ctx := context.Background()

	upperClient := h.restClient(t, "Alice")
	lowerClient := h.restClient(t, "alice")

	upperDoc, err := upperClient.UploadDocument(
		ctx,
		httpapi.DocumentMetadata{Name: "upper.md", Slug: "upper"},
		strings.NewReader("# Alice upper\n"),
	)
	if err != nil {
		t.Fatalf("Alice upload = %v", err)
	}
	lowerDoc, err := lowerClient.UploadDocument(
		ctx,
		httpapi.DocumentMetadata{Name: "lower.md", Slug: "lower"},
		strings.NewReader("# alice lower\n"),
	)
	if err != nil {
		t.Fatalf("alice upload = %v", err)
	}

	upperManifest := userManifestPath(h.cfg.ManifestPath, "Alice")
	lowerManifest := userManifestPath(h.cfg.ManifestPath, "alice")
	wantUpper := filepath.Join(filepath.Dir(h.cfg.ManifestPath), "users", "416c696365", filepath.Base(h.cfg.ManifestPath))
	wantLower := filepath.Join(filepath.Dir(h.cfg.ManifestPath), "users", "616c696365", filepath.Base(h.cfg.ManifestPath))
	if upperManifest != wantUpper || lowerManifest != wantLower {
		t.Fatalf("paths = (%q, %q), want (%q, %q)", upperManifest, lowerManifest, wantUpper, wantLower)
	}

	upperInfo, err := os.Stat(upperManifest)
	if err != nil {
		t.Fatalf("stat Alice manifest: %v", err)
	}
	lowerInfo, err := os.Stat(lowerManifest)
	if err != nil {
		t.Fatalf("stat alice manifest: %v", err)
	}
	if os.SameFile(upperInfo, lowerInfo) {
		t.Fatalf("Alice (%q) and alice (%q) unexpectedly share the same file", upperManifest, lowerManifest)
	}

	upperList, err := upperClient.ListManifestUploads(ctx)
	if err != nil {
		t.Fatal(err)
	}
	if len(upperList.Records) != 1 || upperList.Records[0].Key != upperDoc.Key {
		t.Fatalf("Alice manifest records = %+v, want only %q", upperList.Records, upperDoc.Key)
	}

	lowerList, err := lowerClient.ListManifestUploads(ctx)
	if err != nil {
		t.Fatal(err)
	}
	if len(lowerList.Records) != 1 || lowerList.Records[0].Key != lowerDoc.Key {
		t.Fatalf("alice manifest records = %+v, want only %q", lowerList.Records, lowerDoc.Key)
	}
}
