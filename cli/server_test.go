package cli

import (
	"bytes"
	"context"
	"encoding/json"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"reflect"
	"regexp"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/jimeh/airplan/airplan"
	"github.com/jimeh/airplan/api"
	"github.com/jimeh/airplan/internal/httpapi"
	"github.com/jimeh/airplan/internal/serverlog"
	"github.com/modelcontextprotocol/go-sdk/mcp"
	"gopkg.in/yaml.v3"
)

func TestServerAndMCPCommandsRegistered(t *testing.T) {
	isolateEnv(t)
	root := newRootCmd()
	for _, name := range []string{"serve", "mcp"} {
		command, _, err := root.Find([]string{name})
		if err != nil || command == nil || command.Name() != name {
			t.Fatalf("find %s = %v, %v", name, command, err)
		}
		if command.Flag("manifest") == nil {
			t.Fatalf("%s does not inherit --manifest", name)
		}
	}
}

func TestSafeRESTLogPathCoversEveryOpenAPIRoute(t *testing.T) {
	isolateEnv(t)
	var document struct {
		Paths map[string]map[string]any `yaml:"paths"`
	}
	if err := yaml.Unmarshal(api.OpenAPI(), &document); err != nil {
		t.Fatal(err)
	}
	for route := range document.Paths {
		request := httptest.NewRequest(http.MethodPost, route, nil)
		if got := safeRESTLogPath(request); got != route {
			t.Errorf("safeRESTLogPath(%q) = %q", route, got)
		}
	}
	request := httptest.NewRequest(http.MethodGet, "/secret/capability", nil)
	if got := safeRESTLogPath(request); got != "unmatched" {
		t.Fatalf("unknown safeRESTLogPath = %q", got)
	}
}

func TestLoadServerToken(t *testing.T) {
	isolateEnv(t)
	const token = "01234567890123456789012345678901"
	path := filepath.Join(t.TempDir(), "token")
	if err := os.WriteFile(path, []byte(token+"\n"), 0o600); err != nil {
		t.Fatal(err)
	}
	got, err := loadServerToken(path, "")
	if err != nil || got != token {
		t.Fatalf("token = %q, error = %v", got, err)
	}
	for _, test := range []struct {
		file, environment string
	}{
		{path, token},
		{"", "short"},
		{"", ""},
	} {
		if _, err := loadServerToken(test.file, test.environment); err == nil {
			t.Fatalf("loadServerToken(%q, %q) succeeded", test.file, test.environment)
		}
	}
}

func TestServeLogLevelPrecedence(t *testing.T) {
	isolateEnv(t)
	t.Setenv("AIRPLAN_SERVER_LOG_LEVEL", "debug")
	command := newServeCmd()
	level, err := serveLogLevel(command, "")
	if err != nil || level != slog.LevelDebug {
		t.Fatalf("environment level = %v, %v", level, err)
	}
	if err := command.Flags().Set("log-level", "trace"); err != nil {
		t.Fatal(err)
	}
	level, err = serveLogLevel(command, "trace")
	if err != nil || level != serverlog.LevelTrace {
		t.Fatalf("flag level = %v, %v", level, err)
	}
}

func TestResolveServeOptionsDefaults(t *testing.T) {
	isolateEnv(t)
	opts := &serveOptions{}
	command := newServeCmdWithOptions(opts)
	if err := resolveServeOptions(command, opts); err != nil {
		t.Fatal(err)
	}
	if opts.listen != "127.0.0.1:8080" {
		t.Fatalf("listen = %q", opts.listen)
	}
	if opts.allowNonLoopback {
		t.Fatal("non-loopback acknowledgement enabled by default")
	}
	if opts.authMode != "bearer" || opts.trustProxyAuth || opts.multiUserPrefix ||
		opts.authUserHeader != "Remote-User" || opts.authUserHeaderExplicit {
		t.Fatalf("unexpected auth defaults: %+v", opts)
	}
	if opts.tokenFile != "" || len(opts.allowedOrigins) != 0 ||
		opts.mcpResourceURL != "" || len(opts.mcpAuthServerURLs) != 0 ||
		len(opts.mcpOAuthScopes) != 0 || opts.tempDir != "" {
		t.Fatalf("unexpected defaults: %+v", opts)
	}
}

func TestResolveServeOptionsEnvironment(t *testing.T) {
	isolateEnv(t)
	t.Setenv("AIRPLAN_SERVER_HOST", "2001:db8::1")
	t.Setenv("AIRPLAN_SERVER_PORT", "9090")
	t.Setenv("AIRPLAN_SERVER_ALLOW_NON_LOOPBACK", "true")
	t.Setenv("AIRPLAN_SERVER_TOKEN_FILE", "/run/secrets/airplan-token")
	t.Setenv(
		"AIRPLAN_SERVER_ALLOWED_ORIGINS",
		"https://one.example, https://two.example",
	)
	t.Setenv("AIRPLAN_SERVER_MCP_RESOURCE_URL", "https://plans.example.com/mcp")
	t.Setenv(
		"AIRPLAN_SERVER_MCP_AUTH_SERVER_URL",
		"https://auth1.example.com, https://auth2.example.com",
	)
	t.Setenv("AIRPLAN_SERVER_MCP_OAUTH_SCOPES", "openid, profile, email")
	t.Setenv("AIRPLAN_SERVER_TEMP_DIR", "/var/tmp/airplan")

	opts := &serveOptions{}
	command := newServeCmdWithOptions(opts)
	if err := resolveServeOptions(command, opts); err != nil {
		t.Fatal(err)
	}
	if opts.listen != "[2001:db8::1]:9090" {
		t.Fatalf("listen = %q", opts.listen)
	}
	if !opts.allowNonLoopback {
		t.Fatal("non-loopback acknowledgement was not enabled")
	}
	if opts.tokenFile != "/run/secrets/airplan-token" {
		t.Fatalf("token file = %q", opts.tokenFile)
	}
	wantOrigins := []string{
		"https://one.example", "https://two.example",
	}
	if !reflect.DeepEqual(opts.allowedOrigins, wantOrigins) {
		t.Fatalf("origins = %#v", opts.allowedOrigins)
	}
	if opts.mcpResourceURL != "https://plans.example.com/mcp" {
		t.Fatalf("mcpResourceURL = %q", opts.mcpResourceURL)
	}
	if !reflect.DeepEqual(opts.mcpAuthServerURLs, []string{
		"https://auth1.example.com", "https://auth2.example.com",
	}) {
		t.Fatalf("mcpAuthServerURLs = %#v", opts.mcpAuthServerURLs)
	}
	if !reflect.DeepEqual(opts.mcpOAuthScopes, []string{"openid", "profile", "email"}) {
		t.Fatalf("mcpOAuthScopes = %#v", opts.mcpOAuthScopes)
	}
	if opts.tempDir != "/var/tmp/airplan" {
		t.Fatalf("temp directory = %q", opts.tempDir)
	}
}

func TestResolveServeOptionsHeaderAuthAndPrecedence(t *testing.T) {
	isolateEnv(t)
	t.Setenv("AIRPLAN_SERVER_AUTH_MODE", "header")
	t.Setenv("AIRPLAN_SERVER_TRUST_PROXY_AUTH", "true")
	t.Setenv("AIRPLAN_SERVER_MULTI_USER_PREFIX", "true")
	t.Setenv("AIRPLAN_SERVER_AUTH_USER_HEADER", "X-Env-User")
	t.Setenv("AIRPLAN_SERVER_MCP_RESOURCE_URL", "https://env.example.com/mcp")
	t.Setenv("AIRPLAN_SERVER_MCP_AUTH_SERVER_URL", "https://auth-env.example.com")
	t.Setenv("AIRPLAN_SERVER_MCP_OAUTH_SCOPES", "openid")

	opts := &serveOptions{}
	command := newServeCmdWithOptions(opts)
	if err := resolveServeOptions(command, opts); err != nil {
		t.Fatal(err)
	}
	if opts.authMode != "header" || !opts.trustProxyAuth || !opts.multiUserPrefix ||
		opts.authUserHeader != "X-Env-User" || !opts.authUserHeaderExplicit {
		t.Fatalf("resolved header auth env = %+v", opts)
	}

	// Flags override env vars.
	opts = &serveOptions{}
	command = newServeCmdWithOptions(opts)
	for _, kv := range []struct{ name, value string }{
		{"auth-mode", "header"},
		{"trust-proxy-auth", "true"},
		{"multi-user-prefix", "false"},
		{"auth-user-header", "X-Flag-User"},
		{"mcp-resource-url", "https://flag.example.com/mcp"},
		{"mcp-auth-server-url", "https://auth-flag1.example.com"},
		{"mcp-auth-server-url", "https://auth-flag2.example.com"},
		{"mcp-oauth-scopes", "profile"},
		{"mcp-oauth-scopes", "email"},
	} {
		if err := command.Flags().Set(kv.name, kv.value); err != nil {
			t.Fatalf("set %s: %v", kv.name, err)
		}
	}
	if err := resolveServeOptions(command, opts); err != nil {
		t.Fatal(err)
	}
	if opts.authUserHeader != "X-Flag-User" || opts.multiUserPrefix ||
		opts.mcpResourceURL != "https://flag.example.com/mcp" ||
		!reflect.DeepEqual(opts.mcpAuthServerURLs, []string{
			"https://auth-flag1.example.com", "https://auth-flag2.example.com",
		}) ||
		!reflect.DeepEqual(opts.mcpOAuthScopes, []string{"profile", "email"}) {
		t.Fatalf("flag precedence failed: %+v", opts)
	}
}

func TestResolveServeOptionsFlagPrecedence(t *testing.T) {
	isolateEnv(t)
	t.Setenv("AIRPLAN_SERVER_HOST", "0.0.0.0")
	t.Setenv("AIRPLAN_SERVER_PORT", "9090")
	t.Setenv("AIRPLAN_SERVER_ALLOW_NON_LOOPBACK", "true")
	t.Setenv("AIRPLAN_SERVER_TOKEN_FILE", "/environment/token")
	t.Setenv(
		"AIRPLAN_SERVER_ALLOWED_ORIGINS",
		"https://environment.example",
	)
	t.Setenv("AIRPLAN_SERVER_TEMP_DIR", "/environment/tmp")

	opts := &serveOptions{}
	command := newServeCmdWithOptions(opts)
	for name, value := range map[string]string{
		"listen":             "localhost:7070",
		"allow-non-loopback": "false",
		"token-file":         "/flag/token",
		"allowed-origin":     "https://flag.example",
		"temp-dir":           "/flag/tmp",
	} {
		if err := command.Flags().Set(name, value); err != nil {
			t.Fatalf("set %s: %v", name, err)
		}
	}
	if err := resolveServeOptions(command, opts); err != nil {
		t.Fatal(err)
	}
	if opts.listen != "localhost:7070" || opts.allowNonLoopback ||
		opts.tokenFile != "/flag/token" ||
		opts.tempDir != "/flag/tmp" {
		t.Fatalf("resolved options = %+v", opts)
	}
	if len(opts.allowedOrigins) != 1 ||
		opts.allowedOrigins[0] != "https://flag.example" {
		t.Fatalf("origins = %#v", opts.allowedOrigins)
	}
}

func TestResolveServeOptionsHostAssembly(t *testing.T) {
	for _, test := range []struct {
		host string
		want string
	}{
		{host: "127.0.0.1", want: "127.0.0.1:8080"},
		{host: "localhost", want: "localhost:8080"},
		{host: "::1", want: "[::1]:8080"},
	} {
		t.Run(test.host, func(t *testing.T) {
			isolateEnv(t)
			t.Setenv("AIRPLAN_SERVER_HOST", test.host)
			opts := &serveOptions{}
			command := newServeCmdWithOptions(opts)
			if err := resolveServeOptions(command, opts); err != nil {
				t.Fatal(err)
			}
			if opts.listen != test.want {
				t.Fatalf("listen = %q, want %q", opts.listen, test.want)
			}
		})
	}
}

func TestResolveServeOptionsRejectsInvalidEnvironment(t *testing.T) {
	tests := []struct {
		name, environment, value string
	}{
		{name: "empty host", environment: "AIRPLAN_SERVER_HOST"},
		{name: "empty port", environment: "AIRPLAN_SERVER_PORT"},
		{
			name: "negative port", environment: "AIRPLAN_SERVER_PORT",
			value: "-1",
		},
		{
			name: "above maximum port", environment: "AIRPLAN_SERVER_PORT",
			value: "65536",
		},
		{
			name: "non-numeric port", environment: "AIRPLAN_SERVER_PORT",
			value: "http",
		},
		{
			name: "whitespace port", environment: "AIRPLAN_SERVER_PORT",
			value: " 8080",
		},
		{
			name:        "invalid boolean",
			environment: "AIRPLAN_SERVER_ALLOW_NON_LOOPBACK",
			value:       "1",
		},
		{
			name:        "empty origins",
			environment: "AIRPLAN_SERVER_ALLOWED_ORIGINS",
		},
		{
			name:        "empty origin entry",
			environment: "AIRPLAN_SERVER_ALLOWED_ORIGINS",
			value:       "https://one.example,,https://two.example",
		},
	}
	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			isolateEnv(t)
			t.Setenv(test.environment, test.value)
			opts := &serveOptions{}
			command := newServeCmdWithOptions(opts)
			if err := resolveServeOptions(command, opts); err == nil {
				t.Fatal("resolution succeeded")
			}
		})
	}

	isolateEnv(t)
	t.Setenv("AIRPLAN_SERVER_PORT", "0")
	opts := &serveOptions{}
	command := newServeCmdWithOptions(opts)
	if err := resolveServeOptions(command, opts); err != nil {
		t.Fatal(err)
	}
	if opts.listen != "127.0.0.1:0" {
		t.Fatalf("port-zero listen = %q", opts.listen)
	}
}

func TestResolveServeOptionsTokenSourceConflict(t *testing.T) {
	isolateEnv(t)
	const token = "01234567890123456789012345678901"
	t.Setenv("AIRPLAN_SERVER_TOKEN_FILE", "/run/secrets/token")
	t.Setenv("AIRPLAN_SERVER_TOKEN", token)
	opts := &serveOptions{}
	command := newServeCmdWithOptions(opts)
	if err := resolveServeOptions(command, opts); err != nil {
		t.Fatal(err)
	}
	if _, err := loadServerToken(
		opts.tokenFile, os.Getenv("AIRPLAN_SERVER_TOKEN"),
	); err == nil {
		t.Fatal("token source conflict was accepted")
	}
}

func unsetServerEnvironment(t *testing.T) {
	t.Helper()
	for _, name := range []string{
		"AIRPLAN_SERVER_HOST",
		"AIRPLAN_SERVER_PORT",
		"AIRPLAN_SERVER_ALLOW_NON_LOOPBACK",
		"AIRPLAN_SERVER_AUTH_MODE",
		"AIRPLAN_SERVER_TRUST_PROXY_AUTH",
		"AIRPLAN_SERVER_MULTI_USER_PREFIX",
		"AIRPLAN_SERVER_AUTH_USER_HEADER",
		"AIRPLAN_SERVER_TOKEN",
		"AIRPLAN_SERVER_TOKEN_FILE",
		"AIRPLAN_SERVER_ALLOWED_ORIGINS",
		"AIRPLAN_SERVER_MCP_RESOURCE_URL",
		"AIRPLAN_SERVER_MCP_AUTH_SERVER_URL",
		"AIRPLAN_SERVER_MCP_OAUTH_SCOPES",
		"AIRPLAN_SERVER_TEMP_DIR",
		"AIRPLAN_SERVER_LOG_LEVEL",
	} {
		value, exists := os.LookupEnv(name)
		if err := os.Unsetenv(name); err != nil {
			t.Fatal(err)
		}
		t.Cleanup(func() {
			if exists {
				_ = os.Setenv(name, value)
			} else {
				_ = os.Unsetenv(name)
			}
		})
	}
}

func TestServeListenLineFollowsInfoThreshold(t *testing.T) {
	isolateEnv(t)
	const want = "airplan: serving on http://127.0.0.1:8080\n"
	for _, test := range []struct {
		level slog.Level
		want  bool
	}{
		{level: slog.LevelError},
		{level: slog.LevelWarn},
		{level: slog.LevelInfo, want: true},
		{level: slog.LevelDebug, want: true},
		{level: serverlog.LevelTrace, want: true},
	} {
		var output bytes.Buffer
		logger := serverlog.New(&output, test.level)
		writeServeListen(&output, logger, "127.0.0.1:8080")
		if got := output.String(); (got == want) != test.want {
			t.Fatalf("level %v output = %q, want line = %t",
				test.level, got, test.want)
		}
	}
}

func TestLoopbackListenGuard(t *testing.T) {
	isolateEnv(t)
	for _, address := range []string{
		"127.0.0.1:8080", "[::1]:8080", "localhost:8080",
	} {
		if !isLoopbackListen(address) {
			t.Errorf("%s was not accepted", address)
		}
	}
	for _, address := range []string{"0.0.0.0:8080", ":8080", "bad"} {
		if isLoopbackListen(address) {
			t.Errorf("%s was accepted", address)
		}
	}
}

func TestMCPHelpDoesNotExposeServerCredentials(t *testing.T) {
	isolateEnv(t)
	root := newRootCmd()
	root.SetArgs([]string{"mcp", "--help"})
	var output strings.Builder
	root.SetOut(&output)
	root.SetErr(&output)
	if err := root.Execute(); err != nil {
		t.Fatal(err)
	}
	if strings.Contains(output.String(), "token-file") {
		t.Fatalf("mcp help exposes server token flags: %s", output.String())
	}
}

func TestServeHandlerAuthenticatesRESTAndHostedMCP(t *testing.T) {
	isolateEnv(t)
	const token = "01234567890123456789012345678901"
	client, err := airplan.New(context.Background(), &airplan.Config{
		Backend:      airplan.BackendS3,
		ManifestPath: filepath.Join(t.TempDir(), "manifest.jsonl"),
		Repository:   "none",
	})
	if err != nil {
		t.Fatal(err)
	}
	operations := &airplan.HTTPOperations{
		Client: client, ServerVersion: "test",
	}
	rest, err := httpapi.NewHandler(operations, httpapi.Options{
		Token: token,
	})
	if err != nil {
		t.Fatal(err)
	}
	auth, err := httpapi.NewBearerAuth(token)
	if err != nil {
		t.Fatal(err)
	}
	var logs serveLogBuffer
	logger := serverlog.New(&logs, serverlog.LevelTrace)
	mcpHandler, err := airplan.NewMCPHTTPHandlerWithOptions(
		client, "test", airplan.MCPHTTPOptions{Logger: logger},
	)
	if err != nil {
		t.Fatal(err)
	}
	server := httptest.NewServer(newServeHandler(
		rest, mcpHandler, auth, logger, nil,
	))
	t.Cleanup(server.Close)

	restClient, err := httpapi.NewClient(server.URL, token, server.Client())
	if err != nil {
		t.Fatal(err)
	}
	capabilities, err := restClient.Capabilities(context.Background())
	if err != nil {
		t.Fatalf("authenticated REST request: %v", err)
	}
	if capabilities.APIVersion != "v1" {
		t.Fatalf("REST API version = %q, want v1", capabilities.APIVersion)
	}

	protocolClient := mcp.NewClient(&mcp.Implementation{
		Name: "airplan-test", Version: "test",
	}, nil)
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	session, err := protocolClient.Connect(ctx, &mcp.StreamableClientTransport{
		Endpoint: server.URL + "/mcp",
		HTTPClient: &http.Client{Transport: serveBearerRoundTripper{
			base: server.Client().Transport, token: token,
		}},
		MaxRetries: -1, DisableStandaloneSSE: true,
	}, nil)
	if err != nil {
		t.Fatalf("authenticated MCP connect: %v", err)
	}
	defer func() { _ = session.Close() }()
	result, err := session.CallTool(ctx, &mcp.CallToolParams{
		Name: "list_uploads",
		Arguments: map[string]any{
			"source": "manifest",
		},
	})
	if err != nil {
		t.Fatalf("authenticated MCP tool call: %v", err)
	}
	if result.IsError || len(result.Content) == 0 {
		t.Fatalf("authenticated MCP result = %+v", result)
	}
	if !regexp.MustCompile(
		`mcp tool completed.*request_id=[A-Za-z0-9._-]+`,
	).MatchString(logs.String()) {
		t.Fatalf("MCP tool log has no request ID: %s", logs.String())
	}
}

func TestServeHostedMCPAuthRejectsBeforeDownstream(t *testing.T) {
	const (
		token          = "01234567890123456789012345678901"
		headerSentinel = "private-auth-header-sentinel"
		bodySentinel   = "private-mcp-body-sentinel"
		pathSentinel   = "private-mcp-path-sentinel"
	)
	tests := []struct {
		name   string
		values []string
		reason string
	}{
		{name: "missing", reason: "missing"},
		{
			name:   "incorrect",
			values: []string{"Bearer " + headerSentinel},
			reason: "token_mismatch",
		},
		{
			name:   "malformed",
			values: []string{"Bearer  " + headerSentinel},
			reason: "malformed",
		},
		{
			name: "duplicate",
			values: []string{
				"Bearer " + token,
				"Bearer " + headerSentinel,
			},
			reason: "duplicate",
		},
	}
	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			isolateEnv(t)
			var logs bytes.Buffer
			logger := slog.New(slog.NewTextHandler(&logs, &slog.HandlerOptions{
				Level: slog.LevelDebug,
			}))
			auth, err := httpapi.NewBearerAuth(token)
			if err != nil {
				t.Fatal(err)
			}
			downstreamCalls := 0
			mcpHandler := http.HandlerFunc(func(
				http.ResponseWriter, *http.Request,
			) {
				downstreamCalls++
			})
			handler := newServeHandler(
				http.NotFoundHandler(), mcpHandler, auth, logger, nil,
			)
			body := &serveRecordingBody{
				Reader: strings.NewReader(bodySentinel),
			}
			request := httptest.NewRequest(
				http.MethodPost, "/mcp?target="+pathSentinel, body,
			)
			request.Body = body
			for _, value := range test.values {
				request.Header.Add("Authorization", value)
			}
			recorder := httptest.NewRecorder()
			handler.ServeHTTP(recorder, request)
			if recorder.Code != http.StatusUnauthorized {
				t.Fatalf("status = %d, want 401", recorder.Code)
			}
			if downstreamCalls != 0 || body.reads != 0 {
				t.Fatalf("downstream calls = %d, body reads = %d",
					downstreamCalls, body.reads)
			}
			if recorder.Header().Get("WWW-Authenticate") != "Bearer" {
				t.Fatal("missing generic bearer challenge")
			}
			output := logs.String()
			if !strings.Contains(output, "reason="+test.reason) {
				t.Fatalf("logs do not contain reason %q: %s",
					test.reason, output)
			}
			for _, sentinel := range []string{
				token, headerSentinel, bodySentinel, pathSentinel,
				"Authorization",
			} {
				if strings.Contains(output, sentinel) {
					t.Fatalf("logs contain sensitive sentinel %q: %s",
						sentinel, output)
				}
			}
			if strings.Contains(recorder.Body.String(), headerSentinel) {
				t.Fatalf("response leaked credential: %s", recorder.Body)
			}
		})
	}
}

type serveRecordingBody struct {
	io.Reader
	reads int
}

func (r *serveRecordingBody) Read(buffer []byte) (int, error) {
	r.reads++
	return r.Reader.Read(buffer)
}

func (r *serveRecordingBody) Close() error { return nil }

type serveLogBuffer struct {
	mu     sync.Mutex
	buffer bytes.Buffer
}

func (b *serveLogBuffer) Write(body []byte) (int, error) {
	b.mu.Lock()
	defer b.mu.Unlock()
	return b.buffer.Write(body)
}

func (b *serveLogBuffer) String() string {
	b.mu.Lock()
	defer b.mu.Unlock()
	return b.buffer.String()
}

type serveBearerRoundTripper struct {
	base  http.RoundTripper
	token string
}

func (r serveBearerRoundTripper) RoundTrip(
	request *http.Request,
) (*http.Response, error) {
	clone := request.Clone(request.Context())
	clone.Header.Set("Authorization", "Bearer "+r.token)
	return r.base.RoundTrip(clone)
}

func TestResolveServeOptionsRejectsInvalidAuthAndMCPMetadata(t *testing.T) {
	tests := []struct {
		name  string
		env   map[string]string
		flags map[string]string
	}{
		{
			name: "unsupported auth mode",
			env:  map[string]string{"AIRPLAN_SERVER_AUTH_MODE": "oauth"},
		},
		{
			name: "empty auth mode",
			env:  map[string]string{"AIRPLAN_SERVER_AUTH_MODE": ""},
		},
		{
			name: "header mode without trust-proxy-auth",
			env:  map[string]string{"AIRPLAN_SERVER_AUTH_MODE": "header"},
		},
		{
			name: "trust-proxy-auth in bearer mode",
			env:  map[string]string{"AIRPLAN_SERVER_TRUST_PROXY_AUTH": "true"},
		},
		{
			name: "multi-user-prefix in bearer mode via env",
			env:  map[string]string{"AIRPLAN_SERVER_MULTI_USER_PREFIX": "true"},
		},
		{
			name:  "multi-user-prefix in bearer mode via flag",
			flags: map[string]string{"multi-user-prefix": "true"},
		},
		{
			name: "invalid multi-user-prefix boolean",
			env: map[string]string{
				"AIRPLAN_SERVER_AUTH_MODE":         "header",
				"AIRPLAN_SERVER_TRUST_PROXY_AUTH":  "true",
				"AIRPLAN_SERVER_MULTI_USER_PREFIX": "yes",
			},
		},
		{
			name: "invalid trust-proxy-auth boolean",
			env: map[string]string{
				"AIRPLAN_SERVER_AUTH_MODE":        "header",
				"AIRPLAN_SERVER_TRUST_PROXY_AUTH": "yes",
			},
		},
		{
			name: "explicit auth-user-header env in bearer mode",
			env: map[string]string{
				"AIRPLAN_SERVER_AUTH_USER_HEADER": "Remote-User",
			},
		},
		{
			name:  "explicit auth-user-header flag in bearer mode",
			flags: map[string]string{"auth-user-header": "Remote-User"},
		},
		{
			name: "invalid auth-user-header in header mode",
			env: map[string]string{
				"AIRPLAN_SERVER_AUTH_MODE":        "header",
				"AIRPLAN_SERVER_TRUST_PROXY_AUTH": "true",
				"AIRPLAN_SERVER_AUTH_USER_HEADER": "Bad Header",
			},
		},
		{
			name: "empty auth-user-header in header mode",
			env: map[string]string{
				"AIRPLAN_SERVER_AUTH_MODE":        "header",
				"AIRPLAN_SERVER_TRUST_PROXY_AUTH": "true",
				"AIRPLAN_SERVER_AUTH_USER_HEADER": "",
			},
		},
		{
			name: "token-file rejected in header mode",
			env: map[string]string{
				"AIRPLAN_SERVER_AUTH_MODE":        "header",
				"AIRPLAN_SERVER_TRUST_PROXY_AUTH": "true",
				"AIRPLAN_SERVER_TOKEN_FILE":       "/run/secrets/token",
			},
		},
		{
			name: "token-file flag rejected in header mode",
			env: map[string]string{
				"AIRPLAN_SERVER_AUTH_MODE":        "header",
				"AIRPLAN_SERVER_TRUST_PROXY_AUTH": "true",
			},
			flags: map[string]string{"token-file": "/run/secrets/token"},
		},
		{
			name: "AIRPLAN_SERVER_TOKEN rejected in header mode",
			env: map[string]string{
				"AIRPLAN_SERVER_AUTH_MODE":        "header",
				"AIRPLAN_SERVER_TRUST_PROXY_AUTH": "true",
				"AIRPLAN_SERVER_TOKEN":            "01234567890123456789012345678901",
			},
		},
		{
			name: "resource url without auth server",
			env: map[string]string{
				"AIRPLAN_SERVER_MCP_RESOURCE_URL": "https://plans.example.com/mcp",
			},
		},
		{
			name: "auth server without resource url",
			env: map[string]string{
				"AIRPLAN_SERVER_MCP_AUTH_SERVER_URL": "https://auth.example.com",
			},
		},
		{
			name: "scopes without resource and auth server",
			env: map[string]string{
				"AIRPLAN_SERVER_MCP_OAUTH_SCOPES": "openid",
			},
		},
		{
			name: "resource and scopes without auth server",
			env: map[string]string{
				"AIRPLAN_SERVER_MCP_RESOURCE_URL": "https://plans.example.com/mcp",
				"AIRPLAN_SERVER_MCP_OAUTH_SCOPES": "openid",
			},
		},
		{
			name: "non-loopback http resource url",
			env: map[string]string{
				"AIRPLAN_SERVER_MCP_RESOURCE_URL":    "http://plans.example.com/mcp",
				"AIRPLAN_SERVER_MCP_AUTH_SERVER_URL": "https://auth.example.com",
			},
		},
		{
			name: "non-loopback 0.0.0.0 http auth server url",
			env: map[string]string{
				"AIRPLAN_SERVER_MCP_RESOURCE_URL":    "https://plans.example.com/mcp",
				"AIRPLAN_SERVER_MCP_AUTH_SERVER_URL": "http://0.0.0.0:8080",
			},
		},
		{
			name: "resource url with userinfo",
			env: map[string]string{
				"AIRPLAN_SERVER_MCP_RESOURCE_URL":    "https://user@plans.example.com/mcp",
				"AIRPLAN_SERVER_MCP_AUTH_SERVER_URL": "https://auth.example.com",
			},
		},
		{
			name: "resource url with query",
			env: map[string]string{
				"AIRPLAN_SERVER_MCP_RESOURCE_URL":    "https://plans.example.com/mcp?foo=bar",
				"AIRPLAN_SERVER_MCP_AUTH_SERVER_URL": "https://auth.example.com",
			},
		},
		{
			name: "resource url with bare question mark",
			env: map[string]string{
				"AIRPLAN_SERVER_MCP_RESOURCE_URL":    "https://plans.example.com/mcp?",
				"AIRPLAN_SERVER_MCP_AUTH_SERVER_URL": "https://auth.example.com",
			},
		},
		{
			name: "auth server url with fragment",
			env: map[string]string{
				"AIRPLAN_SERVER_MCP_RESOURCE_URL":    "https://plans.example.com/mcp",
				"AIRPLAN_SERVER_MCP_AUTH_SERVER_URL": "https://auth.example.com/#frag",
			},
		},
		{
			name: "auth server url with bare hash",
			env: map[string]string{
				"AIRPLAN_SERVER_MCP_RESOURCE_URL":    "https://plans.example.com/mcp",
				"AIRPLAN_SERVER_MCP_AUTH_SERVER_URL": "https://auth.example.com#",
			},
		},
		{
			name: "empty auth server entry",
			env: map[string]string{
				"AIRPLAN_SERVER_MCP_RESOURCE_URL":    "https://plans.example.com/mcp",
				"AIRPLAN_SERVER_MCP_AUTH_SERVER_URL": "https://auth.example.com, ",
			},
		},
		{
			name: "empty scopes env",
			env: map[string]string{
				"AIRPLAN_SERVER_MCP_RESOURCE_URL":    "https://plans.example.com/mcp",
				"AIRPLAN_SERVER_MCP_AUTH_SERVER_URL": "https://auth.example.com",
				"AIRPLAN_SERVER_MCP_OAUTH_SCOPES":    "",
			},
		},
		{
			name: "scope with embedded whitespace",
			env: map[string]string{
				"AIRPLAN_SERVER_MCP_RESOURCE_URL":    "https://plans.example.com/mcp",
				"AIRPLAN_SERVER_MCP_AUTH_SERVER_URL": "https://auth.example.com",
				"AIRPLAN_SERVER_MCP_OAUTH_SCOPES":    "openid,bad scope",
			},
		},
		{
			name: "scope with control char",
			flags: map[string]string{
				"mcp-resource-url":    "https://plans.example.com/mcp",
				"mcp-auth-server-url": "https://auth.example.com",
				"mcp-oauth-scopes":    "bad\tscope",
			},
		},
		{
			name: "scope with double quote",
			env: map[string]string{
				"AIRPLAN_SERVER_MCP_RESOURCE_URL":    "https://plans.example.com/mcp",
				"AIRPLAN_SERVER_MCP_AUTH_SERVER_URL": "https://auth.example.com",
				"AIRPLAN_SERVER_MCP_OAUTH_SCOPES":    `bad"scope`,
			},
		},
		{
			name: "scope with backslash",
			flags: map[string]string{
				"mcp-resource-url":    "https://plans.example.com/mcp",
				"mcp-auth-server-url": "https://auth.example.com",
				"mcp-oauth-scopes":    `bad\scope`,
			},
		},
		{
			name: "scope with non-ASCII character",
			flags: map[string]string{
				"mcp-resource-url":    "https://plans.example.com/mcp",
				"mcp-auth-server-url": "https://auth.example.com",
				"mcp-oauth-scopes":    "bad\u00e9scope",
			},
		},
		{
			name: "empty mcp-resource-url flag",
			flags: map[string]string{
				"mcp-resource-url":    "",
				"mcp-auth-server-url": "https://auth.example.com",
			},
		},
		{
			name: "empty mcp-auth-server-url flag",
			flags: map[string]string{
				"mcp-resource-url":    "https://plans.example.com/mcp",
				"mcp-auth-server-url": "",
			},
		},
		{
			name: "empty mcp-oauth-scopes flag",
			flags: map[string]string{
				"mcp-resource-url":    "https://plans.example.com/mcp",
				"mcp-auth-server-url": "https://auth.example.com",
				"mcp-oauth-scopes":    "",
			},
		},
	}

	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			isolateEnv(t)
			for k, v := range test.env {
				t.Setenv(k, v)
			}
			opts := &serveOptions{}
			command := newServeCmdWithOptions(opts)
			for k, v := range test.flags {
				if err := command.Flags().Set(k, v); err != nil {
					t.Fatalf("set %s: %v", k, err)
				}
			}
			if err := resolveServeOptions(command, opts); err == nil {
				t.Fatal("resolveServeOptions succeeded, want error")
			}
		})
	}

	// Loopback http:// is accepted for both MCP URLs.
	t.Run("loopback http urls accepted", func(t *testing.T) {
		isolateEnv(t)
		t.Setenv("AIRPLAN_SERVER_MCP_RESOURCE_URL", "http://127.0.0.1:8080/mcp")
		t.Setenv("AIRPLAN_SERVER_MCP_AUTH_SERVER_URL", "http://localhost:9000,http://[::1]:9001")
		opts := &serveOptions{}
		command := newServeCmdWithOptions(opts)
		if err := resolveServeOptions(command, opts); err != nil {
			t.Fatalf("loopback MCP URLs rejected: %v", err)
		}
	})
}

func TestServeHandlerHeaderAuthRFC9728AndMCPCORS(t *testing.T) {
	isolateEnv(t)
	client, err := airplan.New(context.Background(), &airplan.Config{
		Backend:      airplan.BackendS3,
		ManifestPath: filepath.Join(t.TempDir(), "manifest.jsonl"),
		Repository:   "none",
	})
	if err != nil {
		t.Fatal(err)
	}
	auth, err := httpapi.NewHeaderAuth("X-Forwarded-User")
	if err != nil {
		t.Fatal(err)
	}

	var restUser string
	var logs serveLogBuffer
	logger := serverlog.New(&logs, slog.LevelDebug)
	operations := &recordingAuthOperations{
		Operations: &airplan.HTTPOperations{
			Client: client, ServerVersion: "test",
		},
		onCapabilities: func(ctx context.Context) {
			restUser, _ = httpapi.AuthenticatedUser(ctx)
		},
	}
	rest, err := httpapi.NewHandler(operations, httpapi.Options{
		Auth:   auth,
		Logger: logger,
	})
	if err != nil {
		t.Fatal(err)
	}

	// Wrap mcpHandler to observe AuthenticatedUser in request context.
	innerMCP, err := airplan.NewMCPHTTPHandlerWithOptions(
		client, "test", airplan.MCPHTTPOptions{
			AllowedOrigins: []string{"https://claude.ai"},
			Logger:         logger,
		},
	)
	if err != nil {
		t.Fatal(err)
	}
	var mcpUser string
	mcpHandler := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		mcpUser, _ = httpapi.AuthenticatedUser(r.Context())
		innerMCP.ServeHTTP(w, r)
	})

	handler, err := newServeHandlerWithOptions(
		rest, mcpHandler, auth, logger, nil, serveHandlerOptions{
			allowedOrigins:    []string{"https://claude.ai"},
			mcpResourceURL:    "https://plans.example.com/mcp/",
			mcpAuthServerURLs: []string{"https://auth.example.com"},
			mcpOAuthScopes:    []string{"openid", "profile"},
		},
	)
	if err != nil {
		t.Fatal(err)
	}
	server := httptest.NewServer(handler)
	t.Cleanup(server.Close)

	const wantMetadataURL = "https://plans.example.com/.well-known/oauth-protected-resource/mcp"
	const wantChallenge = `Bearer resource_metadata="` + wantMetadataURL + `"`

	// 1. Metadata endpoints (root + path-suffixed) are unauthenticated and CORS-enabled.
	for _, metaPath := range []string{
		"/.well-known/oauth-protected-resource",
		"/.well-known/oauth-protected-resource/mcp",
	} {
		// GET
		resp, err := server.Client().Get(server.URL + metaPath)
		if err != nil {
			t.Fatal(err)
		}
		body, _ := io.ReadAll(resp.Body)
		_ = resp.Body.Close()
		if resp.StatusCode != http.StatusOK {
			t.Fatalf("GET %s = %d", metaPath, resp.StatusCode)
		}
		if resp.Header.Get("Cache-Control") != "no-store" ||
			resp.Header.Get("Access-Control-Allow-Origin") != "*" ||
			resp.Header.Get("Content-Type") != "application/json" {
			t.Fatalf("GET %s headers = %+v", metaPath, resp.Header)
		}
		var doc protectedResourceMetadata
		if err := json.Unmarshal(body, &doc); err != nil {
			t.Fatalf("decode %s: %v", metaPath, err)
		}
		if doc.Resource != "https://plans.example.com/mcp/" ||
			!reflect.DeepEqual(doc.AuthorizationServers, []string{"https://auth.example.com"}) ||
			!reflect.DeepEqual(doc.BearerMethodsSupported, []string{"header"}) ||
			!reflect.DeepEqual(doc.ScopesSupported, []string{"openid", "profile"}) {
			t.Fatalf("metadata %s = %+v", metaPath, doc)
		}

		// HEAD
		headReq, _ := http.NewRequest(http.MethodHead, server.URL+metaPath, nil)
		headResp, err := server.Client().Do(headReq)
		if err != nil {
			t.Fatal(err)
		}
		headBody, _ := io.ReadAll(headResp.Body)
		_ = headResp.Body.Close()
		if headResp.StatusCode != http.StatusOK || len(headBody) != 0 {
			t.Fatalf("HEAD %s = %d, body=%q", metaPath, headResp.StatusCode, headBody)
		}

		// OPTIONS
		optReq, _ := http.NewRequest(http.MethodOptions, server.URL+metaPath, nil)
		optResp, err := server.Client().Do(optReq)
		if err != nil {
			t.Fatal(err)
		}
		_ = optResp.Body.Close()
		if optResp.StatusCode != http.StatusNoContent {
			t.Fatalf("OPTIONS %s = %d, want 204", metaPath, optResp.StatusCode)
		}

		// POST -> 405 with Allow
		postResp, err := server.Client().Post(server.URL+metaPath, "application/json", nil)
		if err != nil {
			t.Fatal(err)
		}
		_ = postResp.Body.Close()
		if postResp.StatusCode != http.StatusMethodNotAllowed ||
			postResp.Header.Get("Allow") != "GET, HEAD, OPTIONS" {
			t.Fatalf("POST %s = %d, Allow=%q", metaPath, postResp.StatusCode, postResp.Header.Get("Allow"))
		}
	}

	// 2. Unauthenticated REST keeps plain WWW-Authenticate: Bearer.
	restUnauth, err := server.Client().Get(server.URL + "/api/v1/capabilities")
	if err != nil {
		t.Fatal(err)
	}
	_ = restUnauth.Body.Close()
	if restUnauth.StatusCode != http.StatusUnauthorized ||
		restUnauth.Header.Get("WWW-Authenticate") != "Bearer" {
		t.Fatalf("unauthenticated REST status=%d WWW-Authenticate=%q",
			restUnauth.StatusCode, restUnauth.Header.Get("WWW-Authenticate"))
	}

	// 3. Authenticated REST works with configured custom header.
	restReq, _ := http.NewRequest(http.MethodGet, server.URL+"/api/v1/capabilities", nil)
	restReq.Header.Set("X-Forwarded-User", "alice")
	restResp, err := server.Client().Do(restReq)
	if err != nil {
		t.Fatal(err)
	}
	_ = restResp.Body.Close()
	if restResp.StatusCode != http.StatusOK {
		t.Fatalf("authenticated REST = %d, want 200", restResp.StatusCode)
	}
	if restUser != "alice" {
		t.Fatalf("restUser = %q, want alice", restUser)
	}

	// 4. Unauthenticated OPTIONS preflight on /mcp and /mcp/ succeeds before auth.
	for _, mcpPath := range []string{"/mcp", "/mcp/"} {
		optReq, _ := http.NewRequest(http.MethodOptions, server.URL+mcpPath, nil)
		optReq.Header.Set("Origin", "https://claude.ai")
		optResp, err := server.Client().Do(optReq)
		if err != nil {
			t.Fatal(err)
		}
		_ = optResp.Body.Close()
		if optResp.StatusCode != http.StatusNoContent {
			t.Fatalf("OPTIONS %s = %d, want 204", mcpPath, optResp.StatusCode)
		}
		if got := optResp.Header.Get("Access-Control-Allow-Origin"); got != "https://claude.ai" {
			t.Fatalf("OPTIONS %s ACAO = %q", mcpPath, got)
		}
		if got := optResp.Header.Get("Access-Control-Max-Age"); got != "86400" {
			t.Fatalf("OPTIONS %s Max-Age = %q", mcpPath, got)
		}
		if got := optResp.Header.Get("Access-Control-Expose-Headers"); got != "Mcp-Session-Id, WWW-Authenticate" {
			t.Fatalf("OPTIONS %s Expose = %q", mcpPath, got)
		}
	}

	// 5. Disallowed or duplicate Origin returns 403 before auth with Vary: Origin.
	for _, bad := range []struct {
		name    string
		origins []string
	}{
		{"disallowed", []string{"https://evil.example"}},
		{"duplicate", []string{"https://claude.ai", "https://other.example"}},
	} {
		req, _ := http.NewRequest(http.MethodPost, server.URL+"/mcp", nil)
		for _, origin := range bad.origins {
			req.Header.Add("Origin", origin)
		}
		resp, err := server.Client().Do(req)
		if err != nil {
			t.Fatal(err)
		}
		_ = resp.Body.Close()
		if resp.StatusCode != http.StatusForbidden {
			t.Fatalf("%s origin status = %d, want 403", bad.name, resp.StatusCode)
		}
		if resp.Header.Get("Vary") != "Origin" ||
			resp.Header.Get("Access-Control-Allow-Origin") != "" {
			t.Fatalf("%s origin headers = %+v", bad.name, resp.Header)
		}
	}

	// 6. Unauthenticated POST /mcp with allowlisted Origin returns 401 with BOTH
	//    CORS headers AND RFC 9728 WWW-Authenticate challenge.
	unauthMCP, _ := http.NewRequest(http.MethodPost, server.URL+"/mcp", nil)
	unauthMCP.Header.Set("Origin", "https://claude.ai")
	unauthMCPResp, err := server.Client().Do(unauthMCP)
	if err != nil {
		t.Fatal(err)
	}
	unauthBody, _ := io.ReadAll(unauthMCPResp.Body)
	_ = unauthMCPResp.Body.Close()
	if unauthMCPResp.StatusCode != http.StatusUnauthorized {
		t.Fatalf("unauthenticated MCP status = %d, want 401", unauthMCPResp.StatusCode)
	}
	if got := unauthMCPResp.Header.Get("WWW-Authenticate"); got != wantChallenge {
		t.Fatalf("WWW-Authenticate = %q, want %q", got, wantChallenge)
	}
	if got := unauthMCPResp.Header.Get("Access-Control-Allow-Origin"); got != "https://claude.ai" {
		t.Fatalf("401 Access-Control-Allow-Origin = %q", got)
	}
	if got := unauthMCPResp.Header.Get("Access-Control-Expose-Headers"); got != "Mcp-Session-Id, WWW-Authenticate" {
		t.Fatalf("401 Access-Control-Expose-Headers = %q", got)
	}
	if !strings.Contains(string(unauthBody), "A valid authenticated user header is required.") {
		t.Fatalf("401 body = %s", unauthBody)
	}

	// 7. Authenticated POST /mcp with allowlisted Origin reaches MCP handler with user in context.
	authMCP, _ := http.NewRequest(http.MethodPost, server.URL+"/mcp", strings.NewReader(
		`{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-03-26","capabilities":{},"clientInfo":{"name":"test","version":"1.0"}}}`,
	))
	authMCP.Header.Set("Origin", "https://claude.ai")
	authMCP.Header.Set("X-Forwarded-User", "bob")
	authMCP.Header.Set("Content-Type", "application/json")
	authMCP.Header.Set("Accept", "application/json, text/event-stream")
	authMCPResp, err := server.Client().Do(authMCP)
	if err != nil {
		t.Fatal(err)
	}
	_ = authMCPResp.Body.Close()
	if authMCPResp.StatusCode != http.StatusOK {
		t.Fatalf("authenticated MCP = %d, want 200", authMCPResp.StatusCode)
	}
	if mcpUser != "bob" {
		t.Fatalf("mcpUser = %q, want bob", mcpUser)
	}
	if cc := authMCPResp.Header.Get("Cache-Control"); !strings.Contains(cc, "no-store") {
		t.Fatalf("authenticated MCP Cache-Control = %q, want no-store preserved", cc)
	}
	if vary := authMCPResp.Header.Values("Vary"); len(vary) != 1 || vary[0] != "Origin" {
		t.Fatalf("Vary = %#v, want single Origin", vary)
	}

	// 8. Authenticated GET /api/v1/uploads returns Cache-Control: no-store and
	//    cross-origin REST POST in header mode returns 403 origin_forbidden.
	uploadsReq, _ := http.NewRequest(http.MethodGet, server.URL+"/api/v1/uploads", nil)
	uploadsReq.Header.Set("X-Forwarded-User", "alice")
	uploadsResp, err := server.Client().Do(uploadsReq)
	if err != nil {
		t.Fatal(err)
	}
	_ = uploadsResp.Body.Close()
	if uploadsResp.StatusCode != http.StatusOK ||
		uploadsResp.Header.Get("Cache-Control") != "no-store" {
		t.Fatalf("GET /api/v1/uploads status=%d Cache-Control=%q",
			uploadsResp.StatusCode, uploadsResp.Header.Get("Cache-Control"))
	}

	csrfReq, _ := http.NewRequest(http.MethodPost, server.URL+"/api/v1/sync", strings.NewReader(`{"dry_run":true}`))
	csrfReq.Header.Set("X-Forwarded-User", "alice")
	csrfReq.Header.Set("Content-Type", "application/json")
	csrfReq.Header.Set("Sec-Fetch-Site", "same-site")
	csrfReq.Header.Set("Origin", "https://plans.example.com")
	csrfResp, err := server.Client().Do(csrfReq)
	if err != nil {
		t.Fatal(err)
	}
	_ = csrfResp.Body.Close()
	if csrfResp.StatusCode != http.StatusForbidden {
		t.Fatalf("cross-origin POST /api/v1/sync status = %d, want 403", csrfResp.StatusCode)
	}
}

func TestServeMetadataOmitsScopesWhenEmptyAndHandlesRootPath(t *testing.T) {
	isolateEnv(t)
	auth, err := httpapi.NewBearerAuth("01234567890123456789012345678901")
	if err != nil {
		t.Fatal(err)
	}
	handler, err := newServeHandlerWithOptions(
		http.NotFoundHandler(), http.NotFoundHandler(), auth, nil, nil,
		serveHandlerOptions{
			mcpResourceURL:    "https://plans.example.com/",
			mcpAuthServerURLs: []string{"https://auth.example.com"},
		},
	)
	if err != nil {
		t.Fatal(err)
	}
	rec := httptest.NewRecorder()
	handler.ServeHTTP(rec, httptest.NewRequest(
		http.MethodGet, "/.well-known/oauth-protected-resource", nil,
	))
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, want 200", rec.Code)
	}
	if strings.Contains(rec.Body.String(), "scopes_supported") {
		t.Fatalf("unexpected scopes_supported in JSON: %s", rec.Body.String())
	}
	// Root resource URL must NOT mount /.well-known/oauth-protected-resource/mcp.
	subRec := httptest.NewRecorder()
	handler.ServeHTTP(subRec, httptest.NewRequest(
		http.MethodGet, "/.well-known/oauth-protected-resource/mcp", nil,
	))
	if subRec.Code != http.StatusNotFound {
		t.Fatalf("sub-path status = %d, want 404", subRec.Code)
	}
	// /mcp 401 points at root metadata URL.
	mcpRec := httptest.NewRecorder()
	handler.ServeHTTP(mcpRec, httptest.NewRequest(http.MethodPost, "/mcp", nil))
	if got := mcpRec.Header().Get("WWW-Authenticate"); got !=
		`Bearer resource_metadata="https://plans.example.com/.well-known/oauth-protected-resource"` {
		t.Fatalf("WWW-Authenticate = %q", got)
	}
}

func TestServeMetadataEscapedResourceURLDoesNotPanicAndMatchesExactAdvertisedPath(t *testing.T) {
	isolateEnv(t)
	auth, err := httpapi.NewBearerAuth("01234567890123456789012345678901")
	if err != nil {
		t.Fatal(err)
	}
	for _, tc := range []struct {
		name           string
		resourceURL    string
		wantSuffix     string
		mismatchSuffix string
	}{
		{
			name:        "percent-encoded space",
			resourceURL: "https://plans.example.com/team%20one/mcp",
			wantSuffix:  "/team%20one/mcp",
		},
		{
			name:           "percent-encoded slash",
			resourceURL:    "https://plans.example.com/a%2Fb/mcp",
			wantSuffix:     "/a%2Fb/mcp",
			mismatchSuffix: "/a/b/mcp",
		},
		{
			name:        "braces in path",
			resourceURL: "https://plans.example.com/%7Bteam%7D/mcp",
			wantSuffix:  "/%7Bteam%7D/mcp",
		},
	} {
		t.Run(tc.name, func(t *testing.T) {
			handler, err := newServeHandlerWithOptions(
				http.NotFoundHandler(), http.NotFoundHandler(), auth, nil, nil,
				serveHandlerOptions{
					mcpResourceURL:    tc.resourceURL,
					mcpAuthServerURLs: []string{"https://auth.example.com"},
				},
			)
			if err != nil {
				t.Fatalf("newServeHandlerWithOptions(%s): %v", tc.resourceURL, err)
			}
			advertised := "/.well-known/oauth-protected-resource" + tc.wantSuffix
			mcpRec := httptest.NewRecorder()
			handler.ServeHTTP(mcpRec, httptest.NewRequest(http.MethodPost, "/mcp", nil))
			wantChallenge := `Bearer resource_metadata="https://plans.example.com` + advertised + `"`
			if got := mcpRec.Header().Get("WWW-Authenticate"); got != wantChallenge {
				t.Fatalf("WWW-Authenticate = %q, want %q", got, wantChallenge)
			}

			getRec := httptest.NewRecorder()
			handler.ServeHTTP(getRec, httptest.NewRequest(http.MethodGet, advertised, nil))
			if getRec.Code != http.StatusOK {
				t.Fatalf("GET %s = %d, want 200", advertised, getRec.Code)
			}
			var doc protectedResourceMetadata
			if err := json.Unmarshal(getRec.Body.Bytes(), &doc); err != nil {
				t.Fatalf("decode metadata: %v", err)
			}
			if doc.Resource != tc.resourceURL {
				t.Fatalf("doc.Resource = %q, want %q", doc.Resource, tc.resourceURL)
			}
			if tc.mismatchSuffix != "" {
				missRec := httptest.NewRecorder()
				handler.ServeHTTP(missRec, httptest.NewRequest(
					http.MethodGet, "/.well-known/oauth-protected-resource"+tc.mismatchSuffix, nil,
				))
				if missRec.Code != http.StatusNotFound {
					t.Fatalf("GET %s = %d, want 404", tc.mismatchSuffix, missRec.Code)
				}
			}
		})
	}
}

func TestServeCommandRejectsInvalidAuthFlagsBeforeStorage(t *testing.T) {
	isolateEnv(t)
	_, _, err := executeCommand(t, "", "", "serve", "--auth-mode=header")
	if err == nil || !strings.Contains(err.Error(), "--trust-proxy-auth") {
		t.Fatalf("serve --auth-mode=header without trust flag = %v", err)
	}

	isolateEnv(t)
	_, _, err = executeCommand(t, "", "", "serve", "--multi-user-prefix")
	if err == nil || !strings.Contains(err.Error(), "--auth-mode=header") {
		t.Fatalf("serve --multi-user-prefix in bearer mode = %v", err)
	}

	isolateEnv(t)
	t.Setenv("AIRPLAN_SERVER_TOKEN", "01234567890123456789012345678901")
	_, _, err = executeCommand(
		t, "", "", "serve", "--auth-mode=header", "--trust-proxy-auth",
	)
	if err == nil || !strings.Contains(err.Error(), "AIRPLAN_SERVER_TOKEN") {
		t.Fatalf("serve --auth-mode=header with token = %v", err)
	}

	isolateEnv(t)
	headerAuth, err := buildServeAuthenticator(&serveOptions{
		authMode:       "header",
		authUserHeader: "x-forwarded-user",
	})
	if err != nil {
		t.Fatalf("buildServeAuthenticator header = %v", err)
	}
	if _, ok := headerAuth.(*httpapi.HeaderAuth); !ok {
		t.Fatalf("auth type = %T, want *httpapi.HeaderAuth", headerAuth)
	}
}

type recordingAuthOperations struct {
	httpapi.Operations
	onCapabilities func(context.Context)
}

func (o *recordingAuthOperations) Capabilities(
	ctx context.Context,
) (httpapi.Capabilities, error) {
	if o.onCapabilities != nil {
		o.onCapabilities(ctx)
	}
	return o.Operations.Capabilities(ctx)
}
