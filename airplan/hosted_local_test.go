package airplan

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/jimeh/airplan/internal/httpapi"
	"github.com/modelcontextprotocol/go-sdk/mcp"
)

// hostedLocalFixture is a local-backend server client over a storage
// directory holding uploads in every state the hosted redaction tests need.
type hostedLocalFixture struct {
	storage string
	// server is the client a server runs. Its producer version is newer than
	// the one the seeded uploads were written with, so they are upgradeable.
	server *Client
	// seeded are recorded in the server's manifest and present in storage.
	seeded []*Result
}

func newHostedLocalFixture(t *testing.T) *hostedLocalFixture {
	t.Helper()

	ctx := context.Background()
	storage := filepath.Join(t.TempDir(), "storage")
	manifest := filepath.Join(t.TempDir(), "manifest.jsonl")
	newClient := func(producer, manifestPath string) *Client {
		t.Helper()

		client, err := New(ctx, &Config{
			Backend: BackendLocal, StorageDir: storage,
			PublicBaseURL: "https://plans.example.com", Repository: "none",
			ManifestPath: manifestPath, ProducerVersion: producer,
		})
		if err != nil {
			t.Fatal(err)
		}
		return client
	}
	upload := func(client *Client, name string) *Result {
		t.Helper()

		result, err := client.Upload(ctx, Input{
			Reader: strings.NewReader("# " + name + "\n\nBody.\n"), Name: name,
		})
		if err != nil {
			t.Fatal(err)
		}
		return result
	}

	seed := newClient("0.0.1", manifest)
	// unrecorded writes to the same storage through another manifest, so a
	// sync of the server's manifest finds its upload to add and finds the
	// upload it deletes to tombstone.
	unrecorded := newClient("0.0.1", filepath.Join(t.TempDir(), "other.jsonl"))
	fixture := &hostedLocalFixture{
		storage: storage,
		seeded:  []*Result{upload(seed, "first.md"), upload(seed, "second.md")},
	}
	upload(unrecorded, "unrecorded.md")
	gone := upload(seed, "gone.md")
	if _, err := unrecorded.DeleteUpload(ctx, gone.URL); err != nil {
		t.Fatal(err)
	}
	fixture.server = newClient("9.9.9", manifest)
	return fixture
}

// corrupt replaces key's object file with bytes that are not an object.
func (f *hostedLocalFixture) corrupt(t *testing.T, key string) {
	t.Helper()

	path := filepath.Join(f.storage, filepath.FromSlash(localObjectPath(key)))
	if err := os.WriteFile(path, []byte("not an object file"), 0o600); err != nil {
		t.Fatal(err)
	}
}

// assertNoStoragePath fails when text holds the storage directory in its raw
// or JSON-escaped form.
func (f *hostedLocalFixture) assertNoStoragePath(t *testing.T, what, text string) {
	t.Helper()

	escaped, err := json.Marshal(f.storage)
	if err != nil {
		t.Fatal(err)
	}
	if strings.Contains(text, f.storage) ||
		strings.Contains(text, strings.Trim(string(escaped), `"`)) {
		t.Fatalf("%s exposes the storage directory %q: %s", what, f.storage, text)
	}
}

// responseLog records every response body a handler sends.
type responseLog struct {
	mu     sync.Mutex
	bodies []string
}

func (l *responseLog) wrap(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		recorder := httptest.NewRecorder()
		next.ServeHTTP(recorder, r)
		l.mu.Lock()
		l.bodies = append(l.bodies, recorder.Body.String())
		l.mu.Unlock()
		for name, values := range recorder.Header() {
			w.Header()[name] = values
		}
		w.WriteHeader(recorder.Code)
		_, _ = w.Write(recorder.Body.Bytes())
	})
}

func (l *responseLog) String() string {
	l.mu.Lock()
	defer l.mu.Unlock()
	return strings.Join(l.bodies, "\n")
}

// A local server's bucket is its absolute storage directory. Hosted REST
// responses report "local" instead and never carry that path, including in
// results the server builds from manifest records and in the failure a
// corrupt object causes (SPEC.md §11).
func TestHostedRESTReportsLocalBucketWithoutStoragePath(t *testing.T) {
	fixture := newHostedLocalFixture(t)
	ctx := context.Background()
	const token = "01234567890123456789012345678901"
	handler, err := httpapi.NewHandler(&HTTPOperations{
		Client: fixture.server, ServerVersion: "test",
	}, httpapi.Options{Token: token})
	if err != nil {
		t.Fatal(err)
	}
	var responses responseLog
	server := httptest.NewServer(responses.wrap(handler))
	t.Cleanup(server.Close)
	remote, err := New(ctx, &Config{
		Backend: BackendAirplan, APIURL: server.URL, APIToken: token,
		Repository: "none",
	})
	if err != nil {
		t.Fatal(err)
	}
	assertBucket := func(what, bucket string) {
		t.Helper()

		if bucket != hostedLocalBucket {
			t.Errorf("%s bucket = %q, want %q", what, bucket, hostedLocalBucket)
		}
	}

	document, err := remote.Upload(ctx, Input{
		Reader: strings.NewReader("# Hosted\n"), Name: "hosted.md",
	})
	if err != nil {
		t.Fatal(err)
	}
	assertBucket("document upload", document.Bucket)
	collection, err := remote.UploadFiles(ctx, FilesInput{Files: []FileInput{{
		Name: "notes.txt", Reader: strings.NewReader("notes\n"), Size: 6,
	}}})
	if err != nil {
		t.Fatal(err)
	}
	assertBucket("collection upload", collection.Bucket)
	revision, err := remote.CreateDocumentRevision(ctx, CreateDocumentRevisionInput{
		Target: document.URL,
		Document: DocumentInput{Entry: PageInput{
			Reader: strings.NewReader("# Hosted, revised\n"), Path: "hosted.md",
		}},
	})
	if err != nil {
		t.Fatal(err)
	}
	assertBucket("revision", revision.Bucket)
	// The update alias shares the revision operation; its wire result is
	// checked directly because the HTTP client always sends revisions.
	operations := &HTTPOperations{Client: fixture.server}
	updated, err := operations.UpdateDocument(ctx, httpapi.UpdateDocumentUpload{
		Metadata: httpapi.UpdateDocumentMetadata{Target: document.URL, Name: "hosted.md"},
		Document: strings.NewReader("# Hosted, updated\n"),
	})
	if err != nil {
		t.Fatal(err)
	}
	assertBucket("update", updated.Bucket)

	listed, err := remote.ListManifest(ctx, ListManifestOptions{})
	if err != nil {
		t.Fatal(err)
	}
	if len(listed.Records) == 0 {
		t.Fatal("manifest list is empty")
	}
	for _, record := range listed.Records {
		assertBucket("manifest record", record.Bucket)
	}

	plan, err := remote.PlanUpgradeDocument(ctx, fixture.seeded[0].URL, UpgradeDocumentOptions{})
	if err != nil {
		t.Fatal(err)
	}
	if plan.State != UpgradeStateUpgradeable {
		t.Fatalf("upgrade plan = %+v, want upgradeable", plan)
	}
	assertBucket("upgrade plan", plan.Bucket)
	upgraded, err := remote.UpgradeDocument(ctx, *plan)
	if err != nil {
		t.Fatal(err)
	}
	assertBucket("upgrade result", upgraded.Result.Bucket)

	bulkPlan, err := remote.PlanBulkUpgrade(ctx, BulkUpgradeOptions{})
	if err != nil {
		t.Fatal(err)
	}
	var upgradeable []UpgradeDocumentPlan
	for _, item := range bulkPlan.Items {
		assertBucket("bulk upgrade plan item", item.Bucket)
		if item.State == UpgradeStateUpgradeable {
			upgradeable = append(upgradeable, item)
		}
	}
	if len(upgradeable) == 0 {
		t.Fatalf("bulk plan has no upgradeable item: %+v", bulkPlan)
	}
	// The items go back exactly as previewed, public bucket included, and
	// still upgrade: execution replans from target and identity alone.
	bulk, err := remote.ExecuteBulkUpgrade(ctx, BulkUpgradeRequest{Items: upgradeable})
	if err != nil {
		t.Fatal(err)
	}
	if bulk.Upgraded != len(upgradeable) || bulk.Failed != 0 {
		t.Fatalf("bulk upgrade = %+v, want %d upgraded", bulk, len(upgradeable))
	}
	for _, item := range bulk.Items {
		assertBucket("bulk upgrade item plan", item.Plan.Bucket)
		assertBucket("bulk upgrade item result", item.Result.Result.Bucket)
	}

	synced, err := remote.SyncManifest(ctx, SyncManifestOptions{DryRun: true, Prune: true})
	if err != nil {
		t.Fatal(err)
	}
	if len(synced.Added) == 0 || len(synced.Tombstoned) == 0 {
		t.Fatalf("sync = %+v, want added and tombstoned records", synced)
	}
	for _, records := range [][]ManifestRecord{
		synced.Added, synced.Enriched, synced.Tombstoned, synced.Protection,
	} {
		for _, record := range records {
			assertBucket("sync record", record.Bucket)
		}
	}

	purge, err := remote.PlanPurge(ctx, PurgePlanOptions{All: true})
	if err != nil {
		t.Fatal(err)
	}
	if len(purge.Candidates) == 0 {
		t.Fatalf("purge preview = %+v, want candidates", purge)
	}
	for _, candidate := range purge.Candidates {
		assertBucket("purge candidate", candidate.Record.Bucket)
	}

	// A corrupt object fails with an error that names its file on the
	// server, and the hosted failure carries none of it.
	fixture.corrupt(t, fixture.seeded[1].MarkerKey)
	if _, err := fixture.server.InspectUpload(ctx, fixture.seeded[1].URL); err == nil ||
		!strings.Contains(err.Error(), fixture.storage) {
		t.Fatalf("direct inspection of a corrupt upload = %v, want an error naming its file", err)
	}
	if _, err := remote.InspectUpload(ctx, fixture.seeded[1].URL); err == nil {
		t.Fatal("hosted inspection of a corrupt upload succeeded")
	}
	if _, err := remote.ListRemote(ctx); err == nil {
		t.Fatal("hosted storage listing with a corrupt object succeeded")
	}

	body := responses.String()
	if !strings.Contains(body, `"bucket":"local"`) {
		t.Fatalf("no hosted response reported the local bucket:\n%s", body)
	}
	fixture.assertNoStoragePath(t, "hosted REST responses", body)
	encoded, err := json.Marshal(updated)
	if err != nil {
		t.Fatal(err)
	}
	fixture.assertNoStoragePath(t, "update result", string(encoded))
}

// Hosted MCP results report a local server's bucket as "local" and never
// carry its storage directory. Local stdio MCP keeps the absolute path, as
// CLI output does.
func TestHostedMCPReportsLocalBucketWithoutStoragePath(t *testing.T) {
	fixture := newHostedLocalFixture(t)
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()
	connect := func(localFiles bool) *mcp.ClientSession {
		t.Helper()

		server := NewMCPServer(fixture.server, "test", localFiles)
		clientTransport, serverTransport := mcp.NewInMemoryTransports()
		serverSession, err := server.Connect(ctx, serverTransport, nil)
		if err != nil {
			t.Fatal(err)
		}
		t.Cleanup(func() { _ = serverSession.Close() })
		session, err := mcp.NewClient(&mcp.Implementation{
			Name: "test", Version: "test",
		}, nil).Connect(ctx, clientTransport, nil)
		if err != nil {
			t.Fatal(err)
		}
		t.Cleanup(func() { _ = session.Close() })
		return session
	}
	hosted := connect(false)
	// call runs one hosted tool and returns its structured content. wantError
	// is whether the tool must fail; a successful one must report the local
	// bucket at least once.
	call := func(name string, arguments map[string]any, wantError bool) json.RawMessage {
		t.Helper()

		result, err := hosted.CallTool(ctx, &mcp.CallToolParams{
			Name: name, Arguments: arguments,
		})
		if err != nil {
			t.Fatalf("%s: %v", name, err)
		}
		encoded, err := json.Marshal(result)
		if err != nil {
			t.Fatal(err)
		}
		fixture.assertNoStoragePath(t, name, string(encoded))
		if result.IsError != wantError {
			t.Fatalf("%s result = %s, want error %v", name, encoded, wantError)
		}
		structured, err := json.Marshal(result.StructuredContent)
		if err != nil {
			t.Fatal(err)
		}
		if !wantError && !bytes.Contains(structured, []byte(`"bucket":"local"`)) {
			t.Fatalf("%s did not report the local bucket: %s", name, structured)
		}
		return structured
	}

	var uploaded struct {
		URL string `json:"url"`
	}
	if err := json.Unmarshal(call("upload_document", map[string]any{
		"content": "# Hosted\n", "name": "hosted.md",
	}, false), &uploaded); err != nil {
		t.Fatal(err)
	}
	call("new_document_revision", map[string]any{
		"url_or_key": uploaded.URL, "content": "# Hosted, revised\n", "name": "hosted.md",
	}, false)
	call("update_document", map[string]any{
		"url_or_key": uploaded.URL, "content": "# Hosted, updated\n", "name": "hosted.md",
	}, false)
	call("list_uploads", map[string]any{}, false)
	call("upgrade_document", map[string]any{"url_or_key": fixture.seeded[0].URL}, false)
	call("upgrade_document", map[string]any{
		"url_or_key": fixture.seeded[0].URL, "apply": true,
	}, false)

	var preview BulkUpgradePlan
	if err := json.Unmarshal(call("upgrade_documents", map[string]any{}, false), &preview); err != nil {
		t.Fatal(err)
	}
	var upgradeable []UpgradeDocumentPlan
	for _, item := range preview.Items {
		if item.State == UpgradeStateUpgradeable {
			upgradeable = append(upgradeable, item)
		}
	}
	if len(upgradeable) == 0 {
		t.Fatalf("bulk preview has no upgradeable item: %+v", preview)
	}
	var applied BulkUpgradeResult
	if err := json.Unmarshal(call("upgrade_documents", map[string]any{
		"apply": true, "items": upgradeable,
	}, false), &applied); err != nil {
		t.Fatal(err)
	}
	if applied.Upgraded != len(upgradeable) || applied.Failed != 0 {
		t.Fatalf("bulk apply = %+v, want %d upgraded", applied, len(upgradeable))
	}
	call("sync_manifest", map[string]any{"prune": true}, false)
	call("preview_purge", map[string]any{"all": true}, false)

	fixture.corrupt(t, fixture.seeded[1].MarkerKey)
	call("inspect_upload", map[string]any{"url_or_key": fixture.seeded[1].URL}, true)
	call("list_uploads", map[string]any{"source": "storage"}, true)

	result, err := connect(true).CallTool(ctx, &mcp.CallToolParams{
		Name:      "upload_document",
		Arguments: map[string]any{"content": "# Local\n", "name": "local.md"},
	})
	if err != nil || result.IsError {
		t.Fatalf("stdio upload_document = %+v, %v", result, err)
	}
	structured, err := json.Marshal(result.StructuredContent)
	if err != nil {
		t.Fatal(err)
	}
	var local Result
	if err := json.Unmarshal(structured, &local); err != nil {
		t.Fatal(err)
	}
	if local.Bucket != fixture.storage {
		t.Fatalf("stdio bucket = %q, want the storage directory %q", local.Bucket, fixture.storage)
	}
}
