package airplan

import (
	_ "embed"
	"net/http"
	"strconv"
)

//go:embed assets/ui.html
var uiHTML []byte

//go:embed assets/generated/minified/ui.css
var uiCSS []byte

//go:embed assets/generated/minified/ui.js
var uiJS []byte

const uiContentSecurityPolicy = "default-src 'none'; " +
	"script-src 'self'; " +
	"style-src 'self'; " +
	"img-src 'self'; " +
	"font-src 'self'; " +
	"connect-src 'self'; " +
	"form-action 'none'; " +
	"frame-ancestors 'none'; " +
	"base-uri 'none'"

// NewUIHandler returns an http.Handler serving the embedded management web UI
// under /ui and /ui/* with strict security headers on every response.
func NewUIHandler() http.Handler {
	return http.HandlerFunc(serveUI)
}

func serveUI(w http.ResponseWriter, r *http.Request) {
	setUISecurityHeaders(w.Header())

	if r.Method != http.MethodGet && r.Method != http.MethodHead {
		w.Header().Set("Allow", "GET, HEAD")
		writeUIResponse(
			w, r, http.StatusMethodNotAllowed,
			"text/plain; charset=utf-8",
			[]byte("method not allowed\n"),
		)
		return
	}

	switch r.URL.Path {
	case "/ui":
		w.Header().Set("Location", "/ui/")
		writeUIResponse(
			w, r, http.StatusPermanentRedirect,
			"text/plain; charset=utf-8",
			[]byte("redirecting to /ui/\n"),
		)
	case "/ui/":
		writeUIResponse(
			w, r, http.StatusOK,
			"text/html; charset=utf-8",
			uiHTML,
		)
	case "/ui/ui.css":
		writeUIResponse(
			w, r, http.StatusOK,
			"text/css; charset=utf-8",
			uiCSS,
		)
	case "/ui/ui.js":
		writeUIResponse(
			w, r, http.StatusOK,
			"text/javascript; charset=utf-8",
			uiJS,
		)
	default:
		writeUIResponse(
			w, r, http.StatusNotFound,
			"text/plain; charset=utf-8",
			[]byte("not found\n"),
		)
	}
}

func setUISecurityHeaders(headers http.Header) {
	headers.Set("X-Content-Type-Options", "nosniff")
	headers.Set("Referrer-Policy", "no-referrer")
	headers.Set("X-Frame-Options", "DENY")
	headers.Set("Cache-Control", "no-store")
	headers.Set("Cross-Origin-Opener-Policy", "same-origin")
	headers.Set("Cross-Origin-Resource-Policy", "same-origin")
	headers.Set("Content-Security-Policy", uiContentSecurityPolicy)
}

func writeUIResponse(
	w http.ResponseWriter,
	r *http.Request,
	status int,
	contentType string,
	body []byte,
) {
	w.Header().Set("Content-Type", contentType)
	w.Header().Set("Content-Length", strconv.Itoa(len(body)))
	w.WriteHeader(status)
	if r.Method == http.MethodHead || len(body) == 0 {
		return
	}
	_, _ = w.Write(body)
}
