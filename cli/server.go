package cli

import (
	"context"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net"
	"net/http"
	"os"
	"os/signal"
	"strconv"
	"strings"
	"syscall"
	"time"

	"github.com/jimeh/airplan/airplan"
	"github.com/jimeh/airplan/internal/httpapi"
	"github.com/jimeh/airplan/internal/serverlog"
	"github.com/spf13/cobra"
)

type serveOptions struct {
	config                string
	profile               string
	listen                string
	tokenFile             string
	allowedOrigins        []string
	tempDir               string
	logLevel              string
	allowNonLoopback      bool
	maxFiles              int
	serveObjects          bool
	serveObjectsSet       bool
	hideMarkers           bool
	objectSecurityHeaders bool
	objectSandboxCSP      bool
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
	flags.StringVar(&opts.tokenFile, "token-file", "",
		"file containing the static server bearer token")
	flags.StringSliceVar(&opts.allowedOrigins, "allowed-origin", nil,
		"allowed browser Origin for Streamable HTTP MCP (repeatable)")
	flags.StringVar(&opts.tempDir, "temp-dir", "",
		"directory for bounded collection upload spooling")
	flags.StringVar(&opts.logLevel, "log-level", "",
		"server log level: error, warn, info, debug, or trace (default: info)")
	flags.BoolVar(&opts.allowNonLoopback, "allow-non-loopback", false,
		"acknowledge non-loopback serving requires trusted reverse-proxy TLS")
	flags.IntVar(&opts.maxFiles, "max-files", airplan.DefaultMaxFiles,
		"document bundle item and collection file count limit; must be positive")
	flags.BoolVar(&opts.serveObjects, "serve-objects", false,
		"serve stored objects for anonymous GET and HEAD requests "+
			"(default: true for local, false for s3)")
	flags.BoolVar(&opts.hideMarkers, "hide-markers", false,
		"withhold ownership markers, protection sentinels, and revision-index "+
			"metadata from served objects")
	flags.BoolVar(&opts.objectSecurityHeaders, "object-security-headers", false,
		"set X-Content-Type-Options, Referrer-Policy, and X-Robots-Tag headers "+
			"on served object responses")
	flags.BoolVar(&opts.objectSandboxCSP, "object-sandbox-csp", false,
		"set a sandbox Content-Security-Policy header on served object responses")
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
	token, err := loadServerToken(opts.tokenFile, os.Getenv("AIRPLAN_SERVER_TOKEN"))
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
	serveObjects := opts.serveObjects
	if !opts.serveObjectsSet {
		serveObjects = cfg.EffectiveBackend() == airplan.BackendLocal
	}
	if cfg.EffectiveBackend() == airplan.BackendLocal && !serveObjects {
		return errors.New(
			"airplan: --serve-objects cannot be disabled for a local backend",
		)
	}
	client, err := airplan.New(cmd.Context(), cfg)
	if err != nil {
		return err
	}
	if err := client.StorageReady(cmd.Context()); err != nil {
		return err
	}
	// A local profile always serves stored objects on the same listener, and
	// an s3 profile can opt in via --serve-objects. Validate the served prefix
	// for s3 just as validateLocal does before constructing the object handler.
	var objects http.Handler
	if serveObjects {
		if cfg.EffectiveBackend() == airplan.BackendS3 {
			if err := cfg.ValidateServedPrefix(); err != nil {
				return err
			}
		}
		handler, err := airplan.NewStoredObjectHandlerWithOptions(
			client,
			airplan.StoredObjectOptions{
				HideMarkers:     opts.hideMarkers,
				SecurityHeaders: opts.objectSecurityHeaders,
				SandboxCSP:      opts.objectSandboxCSP,
			},
		)
		if err != nil {
			return err
		}
		objects = handler
	}

	operations := &airplan.HTTPOperations{
		Client: client, ServerVersion: buildVersion(),
	}
	rest, err := httpapi.NewHandler(operations, httpapi.Options{
		Token: token, TempDir: opts.tempDir, Logger: logger,
		MaxDocumentBytes:        DefaultServerDocumentBytes(),
		MaxCollectionFileBytes:  airplan.DefaultMaxCollectionFileSize,
		MaxCollectionTotalBytes: airplan.DefaultMaxCollectionTotalSize,
		MaxFiles:                opts.maxFiles,
	})
	if err != nil {
		return fmt.Errorf("airplan: construct HTTP API: %w", err)
	}
	mcpHandler, err := airplan.NewMCPHTTPHandlerWithOptions(
		client, buildVersion(), airplan.MCPHTTPOptions{
			AllowedOrigins: opts.allowedOrigins,
			Logger:         logger,
			MaxFiles:       opts.maxFiles,
		},
	)
	if err != nil {
		return err
	}
	auth, err := httpapi.NewBearerAuth(token)
	if err != nil {
		return fmt.Errorf("airplan: construct MCP authentication: %w", err)
	}
	handler := newServeHandler(rest, mcpHandler, auth, logger, objects)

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
	if _, err := resolveServerBoolOption(
		cmd, "allow-non-loopback", "AIRPLAN_SERVER_ALLOW_NON_LOOPBACK",
		&opts.allowNonLoopback,
	); err != nil {
		return err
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
	if !flags.Changed("temp-dir") {
		opts.tempDir = os.Getenv("AIRPLAN_SERVER_TEMP_DIR")
	}
	serveObjectsSet, err := resolveServerBoolOption(
		cmd, "serve-objects", "AIRPLAN_SERVER_SERVE_OBJECTS",
		&opts.serveObjects,
	)
	if err != nil {
		return err
	}
	opts.serveObjectsSet = serveObjectsSet
	for _, opt := range []struct {
		flag, env string
		target    *bool
	}{
		{
			"hide-markers", "AIRPLAN_SERVER_HIDE_MARKERS",
			&opts.hideMarkers,
		},
		{
			"object-security-headers",
			"AIRPLAN_SERVER_OBJECT_SECURITY_HEADERS",
			&opts.objectSecurityHeaders,
		},
		{
			"object-sandbox-csp", "AIRPLAN_SERVER_OBJECT_SANDBOX_CSP",
			&opts.objectSandboxCSP,
		},
	} {
		if _, err := resolveServerBoolOption(
			cmd, opt.flag, opt.env, opt.target,
		); err != nil {
			return err
		}
	}
	return nil
}

func resolveServerBoolOption(
	cmd *cobra.Command, flagName, envName string, target *bool,
) (bool, error) {
	if cmd.Flags().Changed(flagName) {
		return true, nil
	}
	value, ok := os.LookupEnv(envName)
	if !ok {
		return false, nil
	}
	parsed, err := parseServerBool(envName, value)
	if err != nil {
		return false, err
	}
	*target = parsed
	return true, nil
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
	values := strings.Split(value, ",")
	origins := make([]string, 0, len(values))
	for _, origin := range values {
		origin = strings.TrimSpace(origin)
		if origin == "" {
			return nil, errors.New(
				"airplan: AIRPLAN_SERVER_ALLOWED_ORIGINS contains an empty origin",
			)
		}
		origins = append(origins, origin)
	}
	return origins, nil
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

// newServeHandler builds the serve handler. objects serves stored objects when
// object serving is enabled (always for local, optional for s3) and is nil
// otherwise, in which case the serve mux answers every path as before.
func newServeHandler(
	rest, mcpHandler http.Handler,
	auth *httpapi.BearerAuth,
	logger *slog.Logger,
	objects http.Handler,
) http.Handler {
	mux := http.NewServeMux()
	mcpRoute := auth.WrapWithLogger(mcpHandler, logger, "mcp")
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
		return mux
	}
	// Object requests carry a key in their path, so the log line names only
	// the route class. Status and duration still describe each request.
	objects = serverlog.HTTPMiddleware(
		logger, "object", func(*http.Request) string { return "object" }, objects,
	)
	return &localServeRoot{mux: mux, objects: objects}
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

// localServeRoot routes requests when object serving is active: fixed routes go
// to the serve mux and every other path addresses a stored object.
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
