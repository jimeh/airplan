package cli

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net"
	"net/http"
	"net/url"
	"os"
	"os/signal"
	"strconv"
	"strings"
	"syscall"
	"time"
	"unicode/utf8"

	"github.com/jimeh/airplan/airplan"
	"github.com/jimeh/airplan/internal/httpapi"
	"github.com/jimeh/airplan/internal/serverlog"
	"github.com/spf13/cobra"
)

type serveOptions struct {
	config            string
	profile           string
	listen            string
	authMode          string
	trustProxyAuth    bool
	multiUserPrefix   bool
	authUserHeader    string
	tokenFile         string
	allowedOrigins    []string
	mcpResourceURL    string
	mcpAuthServerURLs []string
	mcpOAuthScopes    []string
	tempDir           string
	logLevel          string
	allowNonLoopback  bool
	maxFiles          int

	authUserHeaderExplicit bool
}

type serveHandlerOptions struct {
	allowedOrigins    []string
	mcpResourceURL    string
	mcpAuthServerURLs []string
	mcpOAuthScopes    []string
}

type protectedResourceMetadata struct {
	Resource               string   `json:"resource"`
	AuthorizationServers   []string `json:"authorization_servers"`
	BearerMethodsSupported []string `json:"bearer_methods_supported"`
	ScopesSupported        []string `json:"scopes_supported,omitempty"`
}

type serveMCPMetadata struct {
	metadataURL string
	paths       []string
	body        []byte
}

func newServeCmd() *cobra.Command {
	opts := &serveOptions{}
	return newServeCmdWithOptions(opts)
}

func newServeCmdWithOptions(opts *serveOptions) *cobra.Command {
	cmd := &cobra.Command{
		Use:   "serve",
		Short: "Serve the Airplan REST API and Streamable HTTP MCP",
		Args:  cobra.NoArgs,
		RunE: func(cmd *cobra.Command, _ []string) error {
			return runServe(cmd, opts)
		},
	}
	flags := cmd.Flags()
	flags.StringVar(&opts.config, "config", "",
		"config file path (default: XDG config dir)")
	flags.StringVarP(&opts.profile, "profile", "p", "",
		"s3 or local config profile used by the server")
	flags.StringVar(&opts.listen, "listen", "127.0.0.1:8080",
		"HTTP listen address")
	flags.StringVar(&opts.authMode, "auth-mode", "bearer",
		"server authentication mode: bearer or header")
	flags.BoolVar(&opts.trustProxyAuth, "trust-proxy-auth", false,
		"acknowledge header auth requires a trusted reverse proxy stripping client headers")
	flags.BoolVar(&opts.multiUserPrefix, "multi-user-prefix", false,
		"isolate authenticated users by key prefix and per-user manifest in header auth mode")
	flags.StringVar(&opts.authUserHeader, "auth-user-header", "Remote-User",
		"authenticated user HTTP header name for header auth mode")
	flags.StringVar(&opts.tokenFile, "token-file", "",
		"file containing the static server bearer token")
	flags.StringSliceVar(&opts.allowedOrigins, "allowed-origin", nil,
		"allowed browser Origin for Streamable HTTP MCP (repeatable)")
	flags.StringVar(&opts.mcpResourceURL, "mcp-resource-url", "",
		"canonical MCP resource URL for RFC 9728 protected-resource metadata")
	flags.StringSliceVar(&opts.mcpAuthServerURLs, "mcp-auth-server-url", nil,
		"authorization server URL for RFC 9728 protected-resource metadata (repeatable)")
	flags.StringSliceVar(&opts.mcpOAuthScopes, "mcp-oauth-scopes", nil,
		"OAuth scopes advertised in RFC 9728 protected-resource metadata (repeatable)")
	flags.StringVar(&opts.tempDir, "temp-dir", "",
		"directory for bounded collection upload spooling")
	flags.StringVar(&opts.logLevel, "log-level", "",
		"server log level: error, warn, info, debug, or trace (default: info)")
	flags.BoolVar(&opts.allowNonLoopback, "allow-non-loopback", false,
		"acknowledge non-loopback serving requires trusted reverse-proxy TLS")
	flags.IntVar(&opts.maxFiles, "max-files", airplan.DefaultMaxFiles,
		"document bundle item and collection file count limit; must be positive")
	return cmd
}

func runServe(cmd *cobra.Command, opts *serveOptions) error {
	if err := resolveServeOptions(cmd, opts); err != nil {
		return err
	}
	// The server always enforces a file-count limit (SPEC.md §11).
	if opts.maxFiles <= 0 {
		return errors.New("airplan: --max-files must be positive")
	}
	level, err := serveLogLevel(cmd, opts.logLevel)
	if err != nil {
		return err
	}
	logger := serverlog.New(cmd.ErrOrStderr(), level)
	if !isLoopbackListen(opts.listen) && !opts.allowNonLoopback {
		return errors.New(
			"non-loopback --listen requires --allow-non-loopback; " +
				"terminate TLS at a trusted reverse proxy",
		)
	}
	auth, err := buildServeAuthenticator(opts)
	if err != nil {
		return err
	}
	cfg, err := loadCommandConfig(cmd, opts.config, opts.profile)
	if err != nil {
		return err
	}
	if cfg.EffectiveBackend() != airplan.BackendS3 &&
		cfg.EffectiveBackend() != airplan.BackendLocal {
		return errors.New("airplan serve requires an s3 or local backend profile")
	}
	client, err := airplan.New(cmd.Context(), cfg)
	if err != nil {
		return err
	}
	if err := client.StorageReady(cmd.Context()); err != nil {
		return err
	}
	handler, err := buildServeHTTPHandler(
		cfg, client, auth, logger, opts, defaultServeUserCacheCapacity,
	)
	if err != nil {
		return err
	}

	listener, err := net.Listen("tcp", opts.listen)
	if err != nil {
		return fmt.Errorf("airplan: listen on %s: %w", opts.listen, err)
	}
	defer func() { _ = listener.Close() }()
	server := &http.Server{
		Handler: handler, ReadHeaderTimeout: 10 * time.Second,
		IdleTimeout: 2 * time.Minute, MaxHeaderBytes: 1 << 20,
	}
	ctx, stop := signal.NotifyContext(
		cmd.Context(), os.Interrupt, syscall.SIGTERM,
	)
	defer stop()
	serveErr := make(chan error, 1)
	go func() { serveErr <- server.Serve(listener) }()
	writeServeListen(cmd.ErrOrStderr(), logger, listener.Addr().String())
	select {
	case err := <-serveErr:
		if errors.Is(err, http.ErrServerClosed) {
			return nil
		}
		return fmt.Errorf("airplan: HTTP server: %w", err)
	case <-ctx.Done():
	}
	shutdownCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	if err := server.Shutdown(shutdownCtx); err != nil {
		_ = server.Close()
		return fmt.Errorf("airplan: HTTP server shutdown: %w", err)
	}
	return nil
}

func buildServeHTTPHandler(
	cfg *airplan.Config,
	baseClient *airplan.Client,
	auth httpapi.Authenticator,
	logger *slog.Logger,
	opts *serveOptions,
	userCacheCapacity int,
) (http.Handler, error) {
	handler, _, err := buildServeHTTPHandlerWithManager(
		cfg, baseClient, auth, logger, opts, userCacheCapacity,
	)
	return handler, err
}

func buildServeHTTPHandlerWithManager(
	cfg *airplan.Config,
	baseClient *airplan.Client,
	auth httpapi.Authenticator,
	logger *slog.Logger,
	opts *serveOptions,
	userCacheCapacity int,
) (http.Handler, *serveUserManager, error) {
	// A local profile serves its stored objects on the same listener. The S3
	// backend leaves objects nil: its bucket is served by the storage
	// provider, not by this server.
	var objects http.Handler
	if cfg.EffectiveBackend() == airplan.BackendLocal {
		handler, err := airplan.NewStoredObjectHandler(baseClient)
		if err != nil {
			return nil, nil, err
		}
		objects = handler
	}

	maxFiles := opts.maxFiles
	if maxFiles <= 0 {
		maxFiles = airplan.DefaultMaxFiles
	}
	mcpOpts := airplan.MCPHTTPOptions{
		AllowedOrigins: opts.allowedOrigins,
		Logger:         logger,
		MaxFiles:       maxFiles,
	}

	var (
		operations   httpapi.Operations
		mcpHandler   http.Handler
		validateUser func(string) error
		manager      *serveUserManager
	)
	if opts.multiUserPrefix {
		if _, isHeader := auth.(*httpapi.HeaderAuth); !isHeader {
			return nil, nil, errors.New(
				"airplan: --multi-user-prefix requires header authentication",
			)
		}
		var err error
		manager, err = newServeUserManager(
			cfg, buildVersion(), mcpOpts, userCacheCapacity,
		)
		if err != nil {
			return nil, nil, err
		}
		validateUser = manager.validateUser
		operations = manager.operations()
		mcpHandler = httpapi.RequireValidUser(
			validateUser, logger, "mcp", manager.mcpHandler(),
		)
	} else {
		operations = &airplan.HTTPOperations{
			Client: baseClient, ServerVersion: buildVersion(),
		}
		var err error
		mcpHandler, err = airplan.NewMCPHTTPHandlerWithOptions(
			baseClient, buildVersion(), mcpOpts,
		)
		if err != nil {
			return nil, nil, err
		}
	}

	rest, err := httpapi.NewHandler(operations, httpapi.Options{
		Auth:                    auth,
		ValidateUser:            validateUser,
		TempDir:                 opts.tempDir,
		Logger:                  logger,
		MaxDocumentBytes:        DefaultServerDocumentBytes(),
		MaxCollectionFileBytes:  airplan.DefaultMaxCollectionFileSize,
		MaxCollectionTotalBytes: airplan.DefaultMaxCollectionTotalSize,
		MaxFiles:                maxFiles,
	})
	if err != nil {
		return nil, nil, fmt.Errorf("airplan: construct HTTP API: %w", err)
	}
	handler, err := newServeHandlerWithOptions(
		rest, mcpHandler, auth, logger, objects, serveHandlerOptions{
			allowedOrigins:    opts.allowedOrigins,
			mcpResourceURL:    opts.mcpResourceURL,
			mcpAuthServerURLs: opts.mcpAuthServerURLs,
			mcpOAuthScopes:    opts.mcpOAuthScopes,
		},
	)
	if err != nil {
		return nil, nil, fmt.Errorf("airplan: construct serve handler: %w", err)
	}
	return handler, manager, nil
}

func buildServeAuthenticator(opts *serveOptions) (httpapi.Authenticator, error) {
	switch opts.authMode {
	case "bearer", "":
		token, err := loadServerToken(opts.tokenFile, os.Getenv("AIRPLAN_SERVER_TOKEN"))
		if err != nil {
			return nil, err
		}
		auth, err := httpapi.NewBearerAuth(token)
		if err != nil {
			return nil, fmt.Errorf("airplan: construct server authentication: %w", err)
		}
		return auth, nil
	case "header":
		auth, err := httpapi.NewHeaderAuth(opts.authUserHeader)
		if err != nil {
			return nil, fmt.Errorf("airplan: construct server authentication: %w", err)
		}
		return auth, nil
	default:
		return nil, fmt.Errorf(
			"airplan: invalid auth mode %q (want bearer or header)",
			opts.authMode,
		)
	}
}

func resolveServeOptions(cmd *cobra.Command, opts *serveOptions) error {
	flags := cmd.Flags()
	if !flags.Changed("listen") {
		host := "127.0.0.1"
		if value, ok := os.LookupEnv("AIRPLAN_SERVER_HOST"); ok {
			if value == "" {
				return errors.New(
					"airplan: AIRPLAN_SERVER_HOST must not be empty",
				)
			}
			host = value
		}
		port := 8080
		if value, ok := os.LookupEnv("AIRPLAN_SERVER_PORT"); ok {
			parsed, err := parseServerPort(value)
			if err != nil {
				return err
			}
			port = parsed
		}
		opts.listen = net.JoinHostPort(host, strconv.Itoa(port))
	}
	if !flags.Changed("allow-non-loopback") {
		value, ok := os.LookupEnv("AIRPLAN_SERVER_ALLOW_NON_LOOPBACK")
		if ok {
			parsed, err := parseServerBool(
				"AIRPLAN_SERVER_ALLOW_NON_LOOPBACK", value,
			)
			if err != nil {
				return err
			}
			opts.allowNonLoopback = parsed
		}
	}
	if !flags.Changed("auth-mode") {
		if value, ok := os.LookupEnv("AIRPLAN_SERVER_AUTH_MODE"); ok {
			opts.authMode = value
		} else if opts.authMode == "" {
			opts.authMode = "bearer"
		}
	}
	if !flags.Changed("trust-proxy-auth") {
		if value, ok := os.LookupEnv("AIRPLAN_SERVER_TRUST_PROXY_AUTH"); ok {
			parsed, err := parseServerBool(
				"AIRPLAN_SERVER_TRUST_PROXY_AUTH", value,
			)
			if err != nil {
				return err
			}
			opts.trustProxyAuth = parsed
		}
	}
	if !flags.Changed("multi-user-prefix") {
		if value, ok := os.LookupEnv("AIRPLAN_SERVER_MULTI_USER_PREFIX"); ok {
			parsed, err := parseServerBool(
				"AIRPLAN_SERVER_MULTI_USER_PREFIX", value,
			)
			if err != nil {
				return err
			}
			opts.multiUserPrefix = parsed
		}
	}
	if flags.Changed("auth-user-header") {
		opts.authUserHeaderExplicit = true
	} else if value, ok := os.LookupEnv("AIRPLAN_SERVER_AUTH_USER_HEADER"); ok {
		opts.authUserHeader = value
		opts.authUserHeaderExplicit = true
	} else if opts.authUserHeader == "" {
		opts.authUserHeader = "Remote-User"
	}
	if !flags.Changed("token-file") {
		opts.tokenFile = os.Getenv("AIRPLAN_SERVER_TOKEN_FILE")
	}
	if !flags.Changed("allowed-origin") {
		value, ok := os.LookupEnv("AIRPLAN_SERVER_ALLOWED_ORIGINS")
		if ok {
			origins, err := parseServerOrigins(value)
			if err != nil {
				return err
			}
			opts.allowedOrigins = origins
		}
	}
	if !flags.Changed("mcp-resource-url") {
		if value, ok := os.LookupEnv("AIRPLAN_SERVER_MCP_RESOURCE_URL"); ok {
			if value == "" {
				return errors.New(
					"airplan: AIRPLAN_SERVER_MCP_RESOURCE_URL must not be empty",
				)
			}
			opts.mcpResourceURL = value
		}
	} else if opts.mcpResourceURL == "" {
		return errors.New("airplan: --mcp-resource-url must not be empty")
	}
	if !flags.Changed("mcp-auth-server-url") {
		if value, ok := os.LookupEnv("AIRPLAN_SERVER_MCP_AUTH_SERVER_URL"); ok {
			urls, err := parseServerList(
				"AIRPLAN_SERVER_MCP_AUTH_SERVER_URL",
				value,
				"authorization server URL",
			)
			if err != nil {
				return err
			}
			opts.mcpAuthServerURLs = urls
		}
	} else if len(opts.mcpAuthServerURLs) == 0 {
		return errors.New("airplan: --mcp-auth-server-url must not be empty")
	}
	if !flags.Changed("mcp-oauth-scopes") {
		if value, ok := os.LookupEnv("AIRPLAN_SERVER_MCP_OAUTH_SCOPES"); ok {
			scopes, err := parseServerList(
				"AIRPLAN_SERVER_MCP_OAUTH_SCOPES",
				value,
				"OAuth scope",
			)
			if err != nil {
				return err
			}
			opts.mcpOAuthScopes = scopes
		}
	} else if len(opts.mcpOAuthScopes) == 0 {
		return errors.New("airplan: --mcp-oauth-scopes must not be empty")
	}
	if !flags.Changed("temp-dir") {
		opts.tempDir = os.Getenv("AIRPLAN_SERVER_TEMP_DIR")
	}
	return validateServeOptions(flags.Changed("token-file"), opts)
}

func validateServeOptions(tokenFileFlagChanged bool, opts *serveOptions) error {
	switch opts.authMode {
	case "bearer":
		if opts.trustProxyAuth {
			return errors.New(
				"airplan: --trust-proxy-auth is only supported with --auth-mode=header",
			)
		}
		if opts.multiUserPrefix {
			return errors.New(
				"airplan: --multi-user-prefix is only supported with --auth-mode=header",
			)
		}
		if opts.authUserHeaderExplicit {
			return errors.New(
				"airplan: --auth-user-header and AIRPLAN_SERVER_AUTH_USER_HEADER " +
					"are only supported with --auth-mode=header",
			)
		}
	case "header":
		if !opts.trustProxyAuth {
			return errors.New(
				"airplan: --auth-mode=header requires --trust-proxy-auth; " +
					"strip client identity headers at a trusted reverse proxy",
			)
		}
		if opts.tokenFile != "" || tokenFileFlagChanged ||
			os.Getenv("AIRPLAN_SERVER_TOKEN") != "" {
			return errors.New(
				"airplan: --token-file, AIRPLAN_SERVER_TOKEN_FILE, and " +
					"AIRPLAN_SERVER_TOKEN cannot be used with --auth-mode=header",
			)
		}
		if _, err := httpapi.NewHeaderAuth(opts.authUserHeader); err != nil {
			return err
		}
	default:
		return fmt.Errorf(
			"airplan: invalid auth mode %q (want bearer or header)",
			opts.authMode,
		)
	}
	_, err := buildServeMCPMetadata(serveHandlerOptions{
		mcpResourceURL:    opts.mcpResourceURL,
		mcpAuthServerURLs: opts.mcpAuthServerURLs,
		mcpOAuthScopes:    opts.mcpOAuthScopes,
	})
	return err
}

func buildServeMCPMetadata(opts serveHandlerOptions) (*serveMCPMetadata, error) {
	hasResource := opts.mcpResourceURL != ""
	hasAuthServers := len(opts.mcpAuthServerURLs) > 0
	hasScopes := len(opts.mcpOAuthScopes) > 0
	if !hasResource && !hasAuthServers && !hasScopes {
		return nil, nil
	}
	if !hasResource {
		return nil, errors.New(
			"airplan: --mcp-resource-url is required when MCP OAuth metadata is configured",
		)
	}
	if !hasAuthServers {
		return nil, errors.New(
			"airplan: at least one --mcp-auth-server-url is required when " +
				"--mcp-resource-url or --mcp-oauth-scopes is set",
		)
	}
	resourceURL, err := validateServeMCPURL("--mcp-resource-url", opts.mcpResourceURL)
	if err != nil {
		return nil, err
	}
	rawPath := strings.TrimRight(resourceURL.EscapedPath(), "/")
	if hasDivertedSegments(resourceURL.Path) || hasDivertedSegments(rawPath) {
		return nil, fmt.Errorf(
			"airplan: invalid --mcp-resource-url %q: path must not contain empty, dot, or dot-dot segments",
			opts.mcpResourceURL,
		)
	}
	for _, authServerURL := range opts.mcpAuthServerURLs {
		if _, err := validateServeMCPURL("--mcp-auth-server-url", authServerURL); err != nil {
			return nil, err
		}
	}
	for _, scope := range opts.mcpOAuthScopes {
		if err := validateServeMCPScope(scope); err != nil {
			return nil, err
		}
	}

	metadataURL := fmt.Sprintf(
		"%s://%s/.well-known/oauth-protected-resource%s",
		resourceURL.Scheme,
		resourceURL.Host,
		rawPath,
	)
	paths := []string{"/.well-known/oauth-protected-resource"}
	if rawPath != "" {
		paths = append(paths, "/.well-known/oauth-protected-resource"+rawPath)
	}
	doc := protectedResourceMetadata{
		Resource:               opts.mcpResourceURL,
		AuthorizationServers:   append([]string(nil), opts.mcpAuthServerURLs...),
		BearerMethodsSupported: []string{"header"},
	}
	if len(opts.mcpOAuthScopes) > 0 {
		doc.ScopesSupported = append([]string(nil), opts.mcpOAuthScopes...)
	}
	body, err := json.Marshal(doc)
	if err != nil {
		return nil, fmt.Errorf("airplan: encode RFC 9728 metadata: %w", err)
	}
	return &serveMCPMetadata{
		metadataURL: metadataURL,
		paths:       paths,
		body:        body,
	}, nil
}

func validateServeMCPURL(name, raw string) (*url.URL, error) {
	if raw == "" || !utf8.ValidString(raw) || strings.TrimSpace(raw) != raw {
		return nil, fmt.Errorf("airplan: invalid %s %q", name, raw)
	}
	for i := 0; i < len(raw); i++ {
		if raw[i] < 0x20 || raw[i] == 0x7f {
			return nil, fmt.Errorf(
				"airplan: invalid %s %q: control characters are not allowed",
				name, raw,
			)
		}
	}
	u, err := url.Parse(raw)
	if err != nil {
		return nil, fmt.Errorf("airplan: invalid %s %q: %w", name, raw, err)
	}
	if u.Scheme != "http" && u.Scheme != "https" {
		return nil, fmt.Errorf(
			"airplan: invalid %s %q: scheme must be http or https", name, raw,
		)
	}
	if u.Host == "" || u.Hostname() == "" {
		return nil, fmt.Errorf(
			"airplan: invalid %s %q: host is required", name, raw,
		)
	}
	if u.Scheme != "https" && !isLoopbackURLHost(u.Hostname()) {
		return nil, fmt.Errorf(
			"airplan: invalid %s %q: HTTPS is required for non-loopback hosts",
			name, raw,
		)
	}
	if u.User != nil || u.RawQuery != "" || u.ForceQuery ||
		u.Fragment != "" || u.RawFragment != "" || strings.Contains(raw, "#") {
		return nil, fmt.Errorf(
			"airplan: invalid %s %q: user info, query, and fragment are not allowed",
			name, raw,
		)
	}
	return u, nil
}

// RFC 6749 §3.3: scope-token = 1*( %x21 / %x23-5B / %x5D-7E )
func validateServeMCPScope(scope string) error {
	if scope == "" {
		return errors.New(
			`airplan: invalid --mcp-oauth-scopes value "": must satisfy RFC 6749 scope-token syntax`,
		)
	}
	for i := 0; i < len(scope); i++ {
		b := scope[i]
		if b < 0x21 || b > 0x7e || b == '"' || b == '\\' {
			return fmt.Errorf(
				"airplan: invalid --mcp-oauth-scopes value %q: must satisfy RFC 6749 scope-token syntax",
				scope,
			)
		}
	}
	return nil
}

func parseServerPort(value string) (int, error) {
	if value == "" {
		return 0, errors.New(
			"airplan: AIRPLAN_SERVER_PORT must be a decimal port from 0 to 65535",
		)
	}
	for _, character := range value {
		if character < '0' || character > '9' {
			return 0, errors.New(
				"airplan: AIRPLAN_SERVER_PORT must be a decimal port " +
					"from 0 to 65535",
			)
		}
	}
	port, err := strconv.ParseUint(value, 10, 16)
	if err != nil {
		return 0, errors.New(
			"airplan: AIRPLAN_SERVER_PORT must be a decimal port from 0 to 65535",
		)
	}
	return int(port), nil
}

func parseServerBool(name, value string) (bool, error) {
	switch value {
	case "true":
		return true, nil
	case "false":
		return false, nil
	default:
		return false, fmt.Errorf(
			"airplan: %s must be true or false", name,
		)
	}
}

func parseServerOrigins(value string) ([]string, error) {
	return parseServerList("AIRPLAN_SERVER_ALLOWED_ORIGINS", value, "origin")
}

func parseServerList(envName, value, itemLabel string) ([]string, error) {
	values := strings.Split(value, ",")
	items := make([]string, 0, len(values))
	for _, item := range values {
		item = strings.TrimSpace(item)
		if item == "" {
			return nil, fmt.Errorf(
				"airplan: %s contains an empty %s", envName, itemLabel,
			)
		}
		items = append(items, item)
	}
	return items, nil
}

func writeServeListen(writer io.Writer, logger *slog.Logger, address string) {
	if logger.Enabled(context.Background(), slog.LevelInfo) {
		fmt.Fprintf(writer, "airplan: serving on http://%s\n", address)
	}
}

func serveLogLevel(cmd *cobra.Command, flagValue string) (slog.Level, error) {
	value := flagValue
	if !cmd.Flags().Changed("log-level") {
		value = os.Getenv("AIRPLAN_SERVER_LOG_LEVEL")
	}
	return serverlog.ParseLevel(value)
}

// newServeHandler builds the serve handler with default MCP CORS and no RFC 9728
// metadata. objects serves stored objects for a local profile and is nil
// otherwise, in which case the serve mux answers every path as before.
func newServeHandler(
	rest, mcpHandler http.Handler,
	auth httpapi.Authenticator,
	logger *slog.Logger,
	objects http.Handler,
) http.Handler {
	handler, err := newServeHandlerWithOptions(
		rest, mcpHandler, auth, logger, objects, serveHandlerOptions{},
	)
	if err != nil {
		panic(err)
	}
	return handler
}

func newServeHandlerWithOptions(
	rest, mcpHandler http.Handler,
	auth httpapi.Authenticator,
	logger *slog.Logger,
	objects http.Handler,
	opts serveHandlerOptions,
) (http.Handler, error) {
	mcpCORS, err := airplan.NewMCPCORSMiddleware(opts.allowedOrigins, logger)
	if err != nil {
		return nil, err
	}
	metadata, err := buildServeMCPMetadata(opts)
	if err != nil {
		return nil, err
	}

	mux := http.NewServeMux()
	challenge := ""
	if metadata != nil {
		challenge = fmt.Sprintf("Bearer resource_metadata=%q", metadata.metadataURL)
		registerMetadataRoutes(mux, logger, metadata.paths, newProtectedResourceMetadataHandler(metadata.body))
	}

	authenticatedMCP := auth.WrapWithOptions(mcpHandler, httpapi.AuthWrapOptions{
		Logger:                   logger,
		Transport:                "mcp",
		Challenge:                challenge,
		AllowCrossOriginRequests: true,
	})
	mcpRoute := mcpCORS(authenticatedMCP)
	mux.Handle("/mcp", serverlog.HTTPMiddleware(
		logger, "mcp", func(*http.Request) string { return "/mcp" }, mcpRoute,
	))
	mux.Handle("/mcp/", serverlog.HTTPMiddleware(
		logger, "mcp", func(*http.Request) string { return "/mcp" }, mcpRoute,
	))
	mux.Handle("/", serverlog.HTTPMiddleware(
		logger, "rest", safeRESTLogPath, rest,
	))
	if objects == nil {
		return mux, nil
	}
	// Object requests carry a key in their path, so the log line names only
	// the route class. Status and duration still describe each request.
	objects = serverlog.HTTPMiddleware(
		logger, "object", func(*http.Request) string { return "object" }, objects,
	)
	return &localServeRoot{mux: mux, objects: objects}, nil
}

func registerMetadataRoutes(
	mux *http.ServeMux,
	logger *slog.Logger,
	allowedEscapedPaths []string,
	handler http.Handler,
) {
	allowed := make(map[string]struct{}, len(allowedEscapedPaths))
	for _, p := range allowedEscapedPaths {
		allowed[p] = struct{}{}
	}
	dispatcher := serverlog.HTTPMiddleware(
		logger,
		"mcp",
		func(*http.Request) string { return "/.well-known/oauth-protected-resource" },
		http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if _, ok := allowed[r.URL.EscapedPath()]; !ok {
				http.NotFound(w, r)
				return
			}
			handler.ServeHTTP(w, r)
		}),
	)
	mux.Handle("/.well-known/oauth-protected-resource", dispatcher)
	mux.Handle("/.well-known/oauth-protected-resource/", dispatcher)
}

func newProtectedResourceMetadataHandler(body []byte) http.Handler {
	payload := append([]byte(nil), body...)
	contentLength := strconv.Itoa(len(payload))
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "no-store")
		w.Header().Set("Access-Control-Allow-Origin", "*")
		w.Header().Set("Access-Control-Allow-Methods", "GET, HEAD, OPTIONS")
		w.Header().Set(
			"Access-Control-Allow-Headers",
			"Authorization, Content-Type",
		)
		switch r.Method {
		case http.MethodOptions:
			w.WriteHeader(http.StatusNoContent)
		case http.MethodGet, http.MethodHead:
			w.Header().Set("Content-Type", "application/json")
			w.Header().Set("Content-Length", contentLength)
			w.WriteHeader(http.StatusOK)
			if r.Method == http.MethodGet {
				_, _ = w.Write(payload)
			}
		default:
			w.Header().Set("Allow", "GET, HEAD, OPTIONS")
			w.WriteHeader(http.StatusMethodNotAllowed)
		}
	})
}

// reservedServeRoute reports whether path belongs to a fixed route rather than
// a stored object. It is decided on the decoded path's first segment alone, so
// a key that merely extends a reserved name, such as "apix", stays an object.
// Local config validation refuses a served prefix that starts with a reserved
// segment, using the same list (SPEC.md §7).
func reservedServeRoute(path string) bool {
	segment, _, _ := strings.Cut(strings.TrimPrefix(path, "/"), "/")
	return airplan.IsReservedServeSegment(segment)
}

// localServeRoot routes requests for a local profile: fixed routes go to the
// serve mux and every other path addresses a stored object.
//
// The split happens before the serve mux sees a path. The mux cleans paths and
// answers a non-canonical one, such as "/a/../b", with a redirect, which is
// right for API routes but would turn an object request into a redirect to a
// different key. A path with a "." or ".." segment, or with a repeated
// separator, therefore goes to the object handler whatever its first segment
// and is answered as the key it spells: a 404, with no redirect. This also
// covers "/mcp/../<key>", whose first segment alone would otherwise send it
// to the mux. A single trailing slash is left alone, because the mux
// registers routes with one, such as "/mcp/".
type localServeRoot struct {
	mux     *http.ServeMux
	objects http.Handler
}

func (h *localServeRoot) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	if !hasDivertedSegments(r.URL.Path) && reservedServeRoute(r.URL.Path) {
		h.mux.ServeHTTP(w, r)
		return
	}
	h.objects.ServeHTTP(w, r)
}

// hasDivertedSegments reports whether path contains a "." or ".." segment or
// two consecutive slashes. A leading or trailing single slash is not one. It is
// decided on the decoded path, which is the only form the object handler
// examines too.
func hasDivertedSegments(path string) bool {
	if strings.Contains(path, "//") {
		return true
	}
	for _, segment := range strings.Split(path, "/") {
		if segment == "." || segment == ".." {
			return true
		}
	}
	return false
}

func safeRESTLogPath(request *http.Request) string {
	switch request.URL.Path {
	case "/healthz", "/openapi.yaml",
		"/api/v1/capabilities",
		"/api/v1/uploads",
		"/api/v1/storage/uploads",
		"/api/v1/uploads/documents",
		"/api/v1/uploads/documents/revisions",
		"/api/v1/uploads/documents/update",
		"/api/v1/uploads/collections",
		"/api/v1/uploads/get",
		"/api/v1/uploads/inspect",
		"/api/v1/uploads/delete",
		"/api/v1/uploads/protect",
		"/api/v1/uploads/unprotect",
		"/api/v1/upgrades/plan",
		"/api/v1/upgrades/execute",
		"/api/v1/upgrades/preview",
		"/api/v1/upgrades",
		"/api/v1/sync",
		"/api/v1/purge/preview",
		"/api/v1/purge":
		return request.URL.Path
	default:
		return "unmatched"
	}
}

// DefaultServerDocumentBytes keeps CLI server construction explicit while the
// transport enforces the same documented library default.
func DefaultServerDocumentBytes() int64 { return airplan.DefaultMaxInputSize }

func loadServerToken(tokenFile, environment string) (string, error) {
	if tokenFile != "" && environment != "" {
		return "", errors.New(
			"airplan: set either a server token file or " +
				"AIRPLAN_SERVER_TOKEN, not both",
		)
	}
	token := environment
	if tokenFile != "" {
		body, err := os.ReadFile(tokenFile)
		if err != nil {
			return "", fmt.Errorf("airplan: read server token file: %w", err)
		}
		token = strings.TrimSpace(string(body))
	}
	if len(token) < 32 {
		return "", errors.New(
			"airplan: server bearer token must be at least 32 bytes",
		)
	}
	return token, nil
}

func isLoopbackListen(address string) bool {
	host, _, err := net.SplitHostPort(address)
	if err != nil {
		return false
	}
	return isLoopbackURLHost(host)
}

func isLoopbackURLHost(host string) bool {
	if strings.EqualFold(host, "localhost") {
		return true
	}
	ip := net.ParseIP(host)
	return ip != nil && ip.IsLoopback()
}

type mcpOptions struct {
	config  string
	profile string
}

func newMCPCmd() *cobra.Command {
	opts := &mcpOptions{}
	cmd := &cobra.Command{
		Use:   "mcp",
		Short: "Serve Airplan tools over MCP stdio",
		Args:  cobra.NoArgs,
		RunE: func(cmd *cobra.Command, _ []string) error {
			cfg, err := loadCommandConfig(cmd, opts.config, opts.profile)
			if err != nil {
				return err
			}
			client, err := airplan.New(cmd.Context(), cfg)
			if err != nil {
				return err
			}
			return airplan.RunMCPStdio(cmd.Context(), client, buildVersion())
		},
	}
	cmd.Flags().StringVar(&opts.config, "config", "",
		"config file path (default: XDG config dir)")
	cmd.Flags().StringVarP(&opts.profile, "profile", "p", "",
		"config profile (s3 or airplan backend)")
	return cmd
}
