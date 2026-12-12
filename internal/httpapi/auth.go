package httpapi

import (
	"context"
	"crypto/sha256"
	"crypto/subtle"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"net/textproto"
	"net/url"
	"strings"
	"unicode"
	"unicode/utf8"

	"github.com/jimeh/airplan/internal/serverlog"
)

type authFailureReason string

const (
	authMissing       authFailureReason = "missing"
	authDuplicate     authFailureReason = "duplicate"
	authWrongScheme   authFailureReason = "wrong_scheme"
	authMalformed     authFailureReason = "malformed"
	authTokenMismatch authFailureReason = "token_mismatch"
	authCrossOrigin   authFailureReason = "cross_origin"

	defaultAuthChallenge     = "Bearer"
	bearerUnauthorizedDetail = "A valid bearer token is required."
	headerUnauthorizedDetail = "A valid authenticated user header is required."
	headerCrossOriginDetail  = "Cross-origin write requests are not allowed."
)

type authenticatedUserContextKey struct{}

// WithAuthenticatedUser returns a copy of ctx carrying the authenticated user
// string.
func WithAuthenticatedUser(ctx context.Context, user string) context.Context {
	return context.WithValue(ctx, authenticatedUserContextKey{}, user)
}

// AuthenticatedUser returns the authenticated user stored on ctx, if present
// and non-empty.
func AuthenticatedUser(ctx context.Context) (string, bool) {
	if ctx == nil {
		return "", false
	}
	user, ok := ctx.Value(authenticatedUserContextKey{}).(string)
	if !ok || user == "" {
		return "", false
	}
	return user, true
}

// AuthWrapOptions configures request authentication middleware.
type AuthWrapOptions struct {
	Logger    *slog.Logger
	Transport string
	// Challenge sets the WWW-Authenticate header on 401 responses.
	// When empty, it defaults to "Bearer".
	Challenge string
	// AllowCrossOriginRequests disables HeaderAuth's same-origin browser write
	// check on this route when another middleware (such as MCP Origin/CORS)
	// enforces an explicit Origin policy before authentication.
	AllowCrossOriginRequests bool
}

func (o AuthWrapOptions) challenge() string {
	if o.Challenge == "" {
		return defaultAuthChallenge
	}
	return o.Challenge
}

// Authenticator wraps HTTP handlers with request authentication.
type Authenticator interface {
	Wrap(next http.Handler) http.Handler
	WrapWithLogger(next http.Handler, logger *slog.Logger, transport string) http.Handler
	WrapWithOptions(next http.Handler, opts AuthWrapOptions) http.Handler
}

// BearerAuth authenticates one static token using fixed-size digests.
type BearerAuth struct {
	digest [sha256.Size]byte
}

var _ Authenticator = (*BearerAuth)(nil)

// NewBearerAuth prepares static bearer authentication.
func NewBearerAuth(token string) (*BearerAuth, error) {
	if token == "" {
		return nil, errors.New("airplan HTTP API token is empty")
	}
	return &BearerAuth{digest: sha256.Sum256([]byte(token))}, nil
}

// Wrap rejects missing, duplicate, malformed, and incorrect credentials
// before the downstream handler reads a request body.
func (a *BearerAuth) Wrap(next http.Handler) http.Handler {
	return a.WrapWithOptions(next, AuthWrapOptions{})
}

// WrapWithLogger authenticates like Wrap and logs only a safe rejection reason.
func (a *BearerAuth) WrapWithLogger(
	next http.Handler, logger *slog.Logger, transport string,
) http.Handler {
	return a.WrapWithOptions(next, AuthWrapOptions{
		Logger:    logger,
		Transport: transport,
	})
}

// WrapWithOptions authenticates like Wrap with configurable logging and
// WWW-Authenticate challenge.
func (a *BearerAuth) WrapWithOptions(
	next http.Handler, opts AuthWrapOptions,
) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if a == nil {
			writeUnauthorized(w, r, opts, authMissing, bearerUnauthorizedDetail)
			return
		}
		if reason := a.failureReason(r.Header.Values("Authorization")); reason != "" {
			writeUnauthorized(w, r, opts, reason, bearerUnauthorizedDetail)
			return
		}
		next.ServeHTTP(w, r)
	})
}

func (a *BearerAuth) failureReason(values []string) authFailureReason {
	if len(values) == 0 {
		return authMissing
	}
	if len(values) != 1 {
		return authDuplicate
	}
	header := values[0]
	scheme, token, found := strings.Cut(header, " ")
	if scheme != "Bearer" {
		return authWrongScheme
	}
	if !found {
		return authMalformed
	}
	if token == "" || strings.TrimSpace(token) != token ||
		strings.ContainsAny(token, " \t\r\n") {
		return authMalformed
	}
	digest := sha256.Sum256([]byte(token))
	if subtle.ConstantTimeCompare(a.digest[:], digest[:]) != 1 {
		return authTokenMismatch
	}
	return ""
}

// RequireValidUser runs validate against the authenticated user on ctx before
// downstream handlers inspect request bodies. Missing identity fails with 401;
// rejected usernames fail with 403 ("forbidden"), Cache-Control: no-store, and
// no username value logged or reflected.
func RequireValidUser(
	validate func(string) error,
	logger *slog.Logger,
	transport string,
	next http.Handler,
) http.Handler {
	if validate == nil {
		return next
	}
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		ensureCacheControlNoStore(w.Header())
		user, ok := AuthenticatedUser(r.Context())
		if !ok {
			writeUnauthorized(w, r, AuthWrapOptions{
				Logger:    logger,
				Transport: transport,
			}, authMissing, headerUnauthorizedDetail)
			return
		}
		if err := validate(user); err != nil {
			if logger != nil {
				logger.DebugContext(r.Context(), "authenticated user rejected",
					"transport", transport,
					"reason", "invalid_user",
					"request_id", serverlog.RequestID(r.Context()),
				)
			}
			writeProblem(w, r, Problem{
				Type:   problemBaseURL + "forbidden",
				Title:  "Forbidden",
				Status: http.StatusForbidden,
				Detail: safeProblemDetail("forbidden"),
				Code:   "forbidden",
			})
			return
		}
		next.ServeHTTP(w, r)
	})
}

// HeaderAuth authenticates requests using a reverse-proxy-supplied user header.
type HeaderAuth struct {
	headerName string
}

var _ Authenticator = (*HeaderAuth)(nil)

// NewHeaderAuth validates that headerName is a non-empty RFC 9110 HTTP token
// and returns a HeaderAuth reading the canonicalized header.
func NewHeaderAuth(headerName string) (*HeaderAuth, error) {
	if !isHTTPToken(headerName) {
		return nil, fmt.Errorf(
			"airplan HTTP API auth header %q must be a valid HTTP header name",
			headerName,
		)
	}
	return &HeaderAuth{
		headerName: textproto.CanonicalMIMEHeaderKey(headerName),
	}, nil
}

// Wrap rejects missing, duplicate, or malformed user headers before the
// downstream handler reads a request body.
func (a *HeaderAuth) Wrap(next http.Handler) http.Handler {
	return a.WrapWithOptions(next, AuthWrapOptions{})
}

// WrapWithLogger authenticates like Wrap and logs only a safe rejection reason.
func (a *HeaderAuth) WrapWithLogger(
	next http.Handler, logger *slog.Logger, transport string,
) http.Handler {
	return a.WrapWithOptions(next, AuthWrapOptions{
		Logger:    logger,
		Transport: transport,
	})
}

// WrapWithOptions authenticates like Wrap with configurable logging and
// WWW-Authenticate challenge, attaching the authenticated user to the request
// context.
func (a *HeaderAuth) WrapWithOptions(
	next http.Handler, opts AuthWrapOptions,
) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		nw := &noStoreResponseWriter{ResponseWriter: w}
		nw.Header().Set("Cache-Control", "no-store")
		if a == nil || a.headerName == "" {
			writeUnauthorized(nw, r, opts, authMissing, headerUnauthorizedDetail)
			return
		}
		user, reason := a.authenticate(r.Header.Values(a.headerName))
		if reason != "" {
			writeUnauthorized(nw, r, opts, reason, headerUnauthorizedDetail)
			return
		}
		if !opts.AllowCrossOriginRequests && !isSafeHTTPMethod(r.Method) &&
			!sameOriginWriteRequest(r) {
			writeForbiddenOrigin(nw, r, opts)
			return
		}
		next.ServeHTTP(nw, r.WithContext(WithAuthenticatedUser(r.Context(), user)))
	})
}

type noStoreResponseWriter struct {
	http.ResponseWriter
	wroteHeader bool
}

func (w *noStoreResponseWriter) WriteHeader(statusCode int) {
	if !w.wroteHeader {
		ensureCacheControlNoStore(w.Header())
		w.wroteHeader = true
	}
	w.ResponseWriter.WriteHeader(statusCode)
}

func (w *noStoreResponseWriter) Write(p []byte) (int, error) {
	if !w.wroteHeader {
		ensureCacheControlNoStore(w.Header())
		w.wroteHeader = true
	}
	return w.ResponseWriter.Write(p)
}

func (w *noStoreResponseWriter) Flush() {
	if !w.wroteHeader {
		ensureCacheControlNoStore(w.Header())
		w.wroteHeader = true
	}
	if flusher, ok := w.ResponseWriter.(http.Flusher); ok {
		flusher.Flush()
	}
}

func (w *noStoreResponseWriter) Unwrap() http.ResponseWriter {
	return w.ResponseWriter
}

func ensureCacheControlNoStore(headers http.Header) {
	values := headers.Values("Cache-Control")
	if len(values) == 0 {
		headers.Set("Cache-Control", "no-store")
		return
	}
	for _, value := range values {
		for _, directive := range strings.Split(value, ",") {
			if strings.EqualFold(strings.TrimSpace(directive), "no-store") {
				return
			}
		}
	}
	joined := strings.Join(values, ", ")
	if strings.TrimSpace(joined) == "" {
		headers.Set("Cache-Control", "no-store")
		return
	}
	headers.Set("Cache-Control", "no-store, "+joined)
}

func isSafeHTTPMethod(method string) bool {
	return method == http.MethodGet ||
		method == http.MethodHead ||
		method == http.MethodOptions
}

func sameOriginWriteRequest(r *http.Request) bool {
	secFetchSites := r.Header.Values("Sec-Fetch-Site")
	if len(secFetchSites) > 1 {
		return false
	}
	if len(secFetchSites) == 1 {
		switch secFetchSites[0] {
		case "same-origin", "none":
		default:
			return false
		}
	}
	origins := r.Header.Values("Origin")
	if len(origins) > 1 {
		return false
	}
	if len(origins) == 1 {
		origin, err := canonicalOrigin(origins[0])
		if err != nil || r.Host == "" {
			return false
		}
		parsed, err := url.Parse(origin)
		if err != nil || !strings.EqualFold(parsed.Host, r.Host) {
			return false
		}
		reqScheme, ok := effectiveRequestScheme(r)
		if !ok || parsed.Scheme != reqScheme {
			return false
		}
	}
	return true
}

func effectiveRequestScheme(r *http.Request) (string, bool) {
	protos := r.Header.Values("X-Forwarded-Proto")
	if len(protos) > 1 {
		return "", false
	}
	if len(protos) == 1 {
		switch strings.ToLower(protos[0]) {
		case "http":
			return "http", true
		case "https":
			return "https", true
		default:
			return "", false
		}
	}
	if r.TLS != nil {
		return "https", true
	}
	return "http", true
}

func (a *HeaderAuth) authenticate(values []string) (string, authFailureReason) {
	if a == nil || a.headerName == "" || len(values) == 0 {
		return "", authMissing
	}
	if len(values) != 1 {
		return "", authDuplicate
	}
	value := values[0]
	if !validHeaderUserValue(value) {
		return "", authMalformed
	}
	return value, ""
}

func validHeaderUserValue(value string) bool {
	if value == "" || !utf8.ValidString(value) || strings.TrimSpace(value) != value {
		return false
	}
	return strings.IndexFunc(value, func(r rune) bool {
		return unicode.IsSpace(r) || unicode.IsControl(r)
	}) == -1
}

func writeForbiddenOrigin(
	w http.ResponseWriter,
	r *http.Request,
	opts AuthWrapOptions,
) {
	if opts.Logger != nil {
		opts.Logger.DebugContext(r.Context(), "cross-origin write rejected",
			"transport", opts.Transport,
			"reason", authCrossOrigin,
			"request_id", serverlog.RequestID(r.Context()),
		)
	}
	writeProblem(w, r, Problem{
		Type:   problemBaseURL + "origin-forbidden",
		Title:  "Origin forbidden",
		Status: http.StatusForbidden,
		Detail: headerCrossOriginDetail,
		Code:   "origin_forbidden",
	})
}

func writeUnauthorized(
	w http.ResponseWriter,
	r *http.Request,
	opts AuthWrapOptions,
	reason authFailureReason,
	detail string,
) {
	if opts.Logger != nil {
		opts.Logger.DebugContext(r.Context(), "authentication rejected",
			"transport", opts.Transport,
			"reason", reason,
			"request_id", serverlog.RequestID(r.Context()),
		)
	}
	w.Header().Set("WWW-Authenticate", opts.challenge())
	writeProblem(w, r, Problem{
		Type:   problemBaseURL + "unauthorized",
		Title:  "Unauthorized",
		Status: http.StatusUnauthorized,
		Detail: detail,
		Code:   "unauthorized",
	})
}

func isHTTPToken(s string) bool {
	if s == "" {
		return false
	}
	for i := 0; i < len(s); i++ {
		if !isHTTPTChar(s[i]) {
			return false
		}
	}
	return true
}

func isHTTPTChar(c byte) bool {
	if (c >= '0' && c <= '9') ||
		(c >= 'A' && c <= 'Z') ||
		(c >= 'a' && c <= 'z') {
		return true
	}
	switch c {
	case '!', '#', '$', '%', '&', '\'', '*', '+', '-', '.', '^', '_', '`', '|', '~':
		return true
	default:
		return false
	}
}
