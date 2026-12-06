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
	"strings"
	"unicode"

	"github.com/jimeh/airplan/internal/serverlog"
)

type authFailureReason string

const (
	authMissing       authFailureReason = "missing"
	authDuplicate     authFailureReason = "duplicate"
	authWrongScheme   authFailureReason = "wrong_scheme"
	authMalformed     authFailureReason = "malformed"
	authTokenMismatch authFailureReason = "token_mismatch"

	defaultAuthChallenge     = "Bearer"
	bearerUnauthorizedDetail = "A valid bearer token is required."
	headerUnauthorizedDetail = "A valid authenticated user header is required."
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
		user, reason := a.authenticate(r.Header.Values(a.headerName))
		if reason != "" {
			writeUnauthorized(w, r, opts, reason, headerUnauthorizedDetail)
			return
		}
		next.ServeHTTP(w, r.WithContext(WithAuthenticatedUser(r.Context(), user)))
	})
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
	if value == "" || strings.TrimSpace(value) != value {
		return false
	}
	for i := 0; i < len(value); i++ {
		b := value[i]
		if b == ' ' || b == '\t' || b < 0x20 || b == 0x7f {
			return false
		}
	}
	return strings.IndexFunc(value, unicode.IsSpace) == -1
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
