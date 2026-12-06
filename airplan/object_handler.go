package airplan

import (
	"context"
	"errors"
	"io"
	"net/http"
	"strconv"
	"strings"
)

// StoredObjectHandler answers anonymous GET and HEAD requests for single
// stored objects, addressed by object key in the request path. It gives a
// local storage directory the same public reach a public S3 bucket gives
// uploaded objects: whoever holds a key's URL can read it, markers included,
// and nothing else is exposed. It is the serving half of the local backend;
// the S3 backend needs no counterpart because its bucket is served by the
// storage provider.
type StoredObjectHandler struct {
	client *Client
}

// NewStoredObjectHandler returns a handler that reads objects through
// client's storage. Only the local backend can be served this way: it is the
// one backend whose storage nobody else serves. An S3 bucket is served by its
// storage provider, and a client that transports operations to an Airplan
// server has no objects of its own.
func NewStoredObjectHandler(client *Client) (*StoredObjectHandler, error) {
	if client == nil || client.cfg == nil ||
		client.cfg.EffectiveBackend() != BackendLocal {
		return nil, errors.New(
			"airplan: stored objects can only be served from a local backend",
		)
	}
	return &StoredObjectHandler{client: client}, nil
}

// ServeHTTP serves the object named by the request path.
//
// Every failure to name a readable object is the same 404. An empty key, a
// missing key, and a path that merely looks like a directory are
// indistinguishable to the client on purpose: the difference would tell a
// probing client how the storage is laid out without helping a legitimate
// reader, who always arrives with a key Airplan itself generated.
func (h *StoredObjectHandler) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet && r.Method != http.MethodHead {
		w.Header().Set("Allow", "GET, HEAD")
		respondObjectStatus(
			w, http.StatusMethodNotAllowed, "405 method not allowed",
		)
		return
	}
	body, size, contentType, err := h.client.openStoredObject(
		r.Context(), r.URL.Path,
	)
	if err != nil {
		h.respondError(w, err)
		return
	}
	defer func() { _ = body.Close() }()

	h.setObjectHeaders(w, contentType)
	// The length, the type, and the body all come from the one open, so they
	// describe the same stored object even if it is replaced while it is being
	// sent. A HEAD carries these headers and no body.
	w.Header().Set("Content-Length", strconv.FormatInt(size, 10))
	w.WriteHeader(http.StatusOK)
	if r.Method == http.MethodHead {
		return
	}
	// The status is already sent, so a failed copy leaves a truncated
	// response; the middleware records the status that was sent.
	if _, err := io.Copy(w, body); err != nil {
		return
	}
}

// servedObjectKey derives the object key from a decoded request path, and
// reports whether the path can name a served object at all.
//
// net/http percent-decodes the path into URL.Path exactly once, so "%2F" and
// "%2E" have already become "/" and "." by the time it reaches this function.
// The decoded form is the only one examined. After the leading slash is
// removed, a path with an empty, "." or ".." segment is refused. The local
// store can hold a key such as "a//b" or "../x", because a key is never a
// path there, but such a key is never served: every link Airplan prints has
// plain segments, and refusing the others keeps one request path from naming
// a key in more than one spelling.
func servedObjectKey(path string) (string, bool) {
	key := strings.TrimPrefix(path, "/")
	for _, segment := range strings.Split(key, "/") {
		if segment == "" || segment == "." || segment == ".." {
			return "", false
		}
	}
	return key, true
}

// respondError maps a failed read to its response.
func (h *StoredObjectHandler) respondError(w http.ResponseWriter, err error) {
	if errors.Is(err, errObjectNotFound) {
		respondObjectStatus(w, http.StatusNotFound, "404 page not found")
		return
	}
	respondObjectStatus(
		w, http.StatusInternalServerError, "500 internal server error",
	)
}

// setObjectHeaders sends the headers every object response shares.
func (h *StoredObjectHandler) setObjectHeaders(
	w http.ResponseWriter, contentType string,
) {
	// net/http sniffs the body when no content type is set, which could
	// reclassify an object's bytes. The stored type is authoritative, and
	// an object stored without one gets S3's default rather than a guess.
	if contentType == "" {
		contentType = "binary/octet-stream"
	}
	w.Header().Set("Content-Type", contentType)
	// Uploaded objects are always fetched fresh (SPEC.md §5). The S3 backend
	// relies on storage returning the stored header; the local backend stores
	// no such header, so the server states it for every object itself.
	w.Header().Set("Cache-Control", "no-store")
}

// openStoredObject opens one stored object for serving and returns its body,
// size, and content type from a single read.
func (c *Client) openStoredObject(
	ctx context.Context, path string,
) (io.ReadCloser, int64, string, error) {
	// A path that cannot name a served object, and a key the store cannot
	// hold, both name no object. Each is reported as not found, the same as
	// a key that is simply absent.
	key, served := servedObjectKey(path)
	if !served {
		return nil, 0, "", errObjectNotFound
	}
	if err := validateLocalKey(key); err != nil {
		return nil, 0, "", errObjectNotFound
	}
	if err := c.validate(ctx); err != nil {
		return nil, 0, "", err
	}
	if err := c.ensureStorage(ctx); err != nil {
		return nil, 0, "", err
	}
	body, _, contentType, size, err := c.st.openObject(ctx, key)
	if err != nil {
		return nil, 0, "", err
	}
	return body, size, contentType, nil
}

// respondObjectStatus sends a short status response. It deliberately avoids
// http.Error, which adds headers the storage providers do not send.
func respondObjectStatus(w http.ResponseWriter, status int, body string) {
	w.Header().Set("Content-Type", "text/plain; charset=utf-8")
	w.Header().Set("Content-Length", strconv.Itoa(len(body)+1))
	w.WriteHeader(status)
	if body != "" {
		_, _ = io.WriteString(w, body+"\n")
	}
}
