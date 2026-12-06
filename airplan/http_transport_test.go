package airplan

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"github.com/jimeh/airplan/internal/httpapi"
)

func TestAirplanBackendUsesHTTPWithoutS3Credentials(t *testing.T) {
	const token = "01234567890123456789012345678901"
	server := httptest.NewServer(http.HandlerFunc(
		func(w http.ResponseWriter, r *http.Request) {
			if r.Header.Get("Authorization") != "Bearer "+token {
				t.Fatalf("authorization = %q", r.Header.Get("Authorization"))
			}
			if r.URL.Path != "/api/v1/uploads" {
				t.Fatalf("path = %q", r.URL.Path)
			}
			_ = json.NewEncoder(w).Encode(ManifestList{
				Records: []ManifestRecord{},
			})
		},
	))
	defer server.Close()

	client, err := New(context.Background(), &Config{
		Backend: BackendAirplan, APIURL: server.URL, APIToken: token,
		Repository: "none",
	})
	if err != nil {
		t.Fatal(err)
	}
	result, err := client.ListManifest(context.Background(),
		ListManifestOptions{Scope: ManifestScopeService})
	if err != nil {
		t.Fatal(err)
	}
	if result.Records == nil || len(result.Records) != 0 {
		t.Fatalf("records = %#v", result.Records)
	}
}

func TestAirplanBackendValidatesManifestInventoryEncoding(t *testing.T) {
	tests := []struct {
		name        string
		inventory   map[string]any
		wantError   bool
		wantObjects int
		wantBytes   int64
	}{
		{name: "omitted inventory"},
		{
			name: "positive inventory",
			inventory: map[string]any{
				"objects": 3, "total_bytes": 42,
			},
			wantObjects: 3, wantBytes: 42,
		},
		{
			name:      "partial inventory",
			inventory: map[string]any{"objects": 3},
			wantError: true,
		},
		{
			name: "explicit zero inventory",
			inventory: map[string]any{
				"objects": 0, "total_bytes": 0,
			},
			wantError: true,
		},
		{
			name: "null inventory",
			inventory: map[string]any{
				"objects": nil, "total_bytes": nil,
			},
			wantError: true,
		},
	}
	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			server := httptest.NewServer(http.HandlerFunc(
				func(w http.ResponseWriter, _ *http.Request) {
					record := map[string]any{
						"type": "upload", "time": "2026-08-11T00:00:00Z",
						"key": "aaaaaaaaaaaaaaaaaaaaaaaaaa/plan.html",
						"url": "https://plans.example/plan", "bucket": "plans",
						"bytes": 12,
					}
					for name, value := range test.inventory {
						record[name] = value
					}
					_ = json.NewEncoder(w).Encode(map[string]any{
						"records": []any{record}, "warnings": []string{},
					})
				},
			))
			t.Cleanup(server.Close)
			client, err := New(context.Background(), &Config{
				Backend: BackendAirplan, APIURL: server.URL,
				APIToken:   "01234567890123456789012345678901",
				Repository: "none",
			})
			if err != nil {
				t.Fatal(err)
			}
			listed, err := client.ListManifest(context.Background(),
				ListManifestOptions{Scope: ManifestScopeService})
			if test.wantError {
				if err == nil || !strings.Contains(
					err.Error(), "objects and total_bytes",
				) {
					t.Fatalf("error = %v, want invalid inventory pair", err)
				}
				return
			}
			if err != nil {
				t.Fatal(err)
			}
			if len(listed.Records) != 1 ||
				listed.Records[0].Objects != test.wantObjects ||
				listed.Records[0].TotalBytes != test.wantBytes {
				t.Fatalf("records = %+v, want inventory %d/%d",
					listed.Records, test.wantObjects, test.wantBytes)
			}
		})
	}
}

func TestAirplanBackendMapsProtectedProblemToTypedError(t *testing.T) {
	const token = "01234567890123456789012345678901"
	server := httptest.NewServer(http.HandlerFunc(
		func(w http.ResponseWriter, r *http.Request) {
			if r.URL.Path != "/api/v1/uploads/delete" {
				t.Fatalf("path = %q", r.URL.Path)
			}
			var request struct {
				URLOrKey string `json:"url_or_key"`
				Force    bool   `json:"force"`
			}
			if err := json.NewDecoder(r.Body).Decode(&request); err != nil {
				t.Fatal(err)
			}
			if request.Force {
				t.Fatal("force sent without --force")
			}
			w.Header().Set("Content-Type", "application/problem+json")
			w.WriteHeader(http.StatusConflict)
			_ = json.NewEncoder(w).Encode(map[string]any{
				"type":       "https://airplan.dev/problems/upload-protected",
				"title":      "Upload protected",
				"status":     http.StatusConflict,
				"code":       "upload_protected",
				"request_id": "test",
			})
		},
	))
	defer server.Close()

	client, err := New(context.Background(), &Config{
		Backend: BackendAirplan, APIURL: server.URL, APIToken: token,
		Repository: "none",
	})
	if err != nil {
		t.Fatal(err)
	}
	_, err = client.DeleteUpload(context.Background(), "dir/plan.html")
	var protectedErr *UploadProtectedError
	if !errors.As(err, &protectedErr) ||
		protectedErr.Target != "dir/plan.html" {
		t.Fatalf("error = %v, want UploadProtectedError", err)
	}
}

func TestAirplanBackendForwardsDiffDownloadSelection(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(
		func(w http.ResponseWriter, r *http.Request) {
			if r.URL.Path != "/api/v1/uploads/get" {
				t.Fatalf("path = %q", r.URL.Path)
			}
			var request httpapi.GetUploadRequest
			if err := json.NewDecoder(r.Body).Decode(&request); err != nil {
				t.Fatal(err)
			}
			if request.URLOrKey != "dir/plan.html" || !request.Diff || request.Source {
				t.Fatalf("request = %+v", request)
			}
			w.Header().Set("X-Airplan-Object-Key", "dir/"+DiffFilename)
			_, _ = io.WriteString(w, "diff body")
		},
	))
	t.Cleanup(server.Close)
	client, err := New(context.Background(), &Config{
		Backend: BackendAirplan, APIURL: server.URL,
		APIToken: "01234567890123456789012345678901", Repository: "none",
	})
	if err != nil {
		t.Fatal(err)
	}
	var output bytes.Buffer
	key, err := client.GetUploadTo(context.Background(), "dir/plan.html",
		GetOptions{Diff: true}, &output)
	if err != nil || key != "dir/"+DiffFilename || output.String() != "diff body" {
		t.Fatalf("key = %q, body = %q, error = %v", key, output.String(), err)
	}
}

func TestAirplanBackendForwardsBundleDownloadSelectors(t *testing.T) {
	for _, test := range []struct {
		name string
		opts GetOptions
	}{
		{name: "page source", opts: GetOptions{Page: "guides/start.md", Source: true}},
		{name: "asset", opts: GetOptions{Asset: "images/flow.svg"}},
	} {
		t.Run(test.name, func(t *testing.T) {
			server := httptest.NewServer(http.HandlerFunc(
				func(w http.ResponseWriter, r *http.Request) {
					var request httpapi.GetUploadRequest
					if err := json.NewDecoder(r.Body).Decode(&request); err != nil {
						t.Fatal(err)
					}
					if request.URLOrKey != "bundle" || request.Page != test.opts.Page ||
						request.Asset != test.opts.Asset || request.Source != test.opts.Source {
						t.Fatalf("request = %+v", request)
					}
					w.Header().Set("X-Airplan-Object-Key", "bundle/object")
					_, _ = io.WriteString(w, "body")
				},
			))
			t.Cleanup(server.Close)
			client, err := New(context.Background(), &Config{
				Backend: BackendAirplan, APIURL: server.URL,
				APIToken: "01234567890123456789012345678901", Repository: "none",
			})
			if err != nil {
				t.Fatal(err)
			}
			if _, err := client.GetUpload(
				context.Background(), "bundle", test.opts,
			); err != nil {
				t.Fatal(err)
			}
		})
	}
}

func TestHTTPInspectionPreservesObjectIdentityAndDigests(t *testing.T) {
	wire := wireInspectedObject(&InspectedObject{
		Name: "guide.html", Role: MarkerRolePage, Key: "dir/guide.html",
		Exists: true, SHA256: strings.Repeat("a", 64),
		ExpectedSHA256: strings.Repeat("b", 64),
	})
	body, err := json.Marshal(wire)
	if err != nil {
		t.Fatal(err)
	}
	var decoded httpapi.InspectedObject
	if err := json.Unmarshal(body, &decoded); err != nil {
		t.Fatal(err)
	}
	got := coreInspectedObject(&decoded)
	if got.Name != "guide.html" || got.Role != MarkerRolePage ||
		got.SHA256 != strings.Repeat("a", 64) ||
		got.ExpectedSHA256 != strings.Repeat("b", 64) {
		t.Fatalf("inspection object = %+v", got)
	}
}

func TestAirplanBackendDropsInvalidProtectionReasons(t *testing.T) {
	const invalid = "keep\n\x1b[31mPROTECTED no"
	inspection := coreInspection(httpapi.UploadInspection{
		ProtectReason: invalid,
	})
	protection := coreProtectionResult(httpapi.ProtectionResult{
		Reason: invalid,
	})
	record := coreManifestRecord(httpapi.ManifestRecord{
		ProtectReason: invalid,
	})
	if inspection.ProtectReason != "" || protection.Reason != "" ||
		record.ProtectReason != "" {
		t.Fatalf("invalid reasons survived: inspection=%q protection=%q record=%q",
			inspection.ProtectReason, protection.Reason, record.ProtectReason)
	}

	const valid = "README demo link"
	if got := coreInspection(httpapi.UploadInspection{
		ProtectReason: valid,
	}).ProtectReason; got != valid {
		t.Fatalf("valid reason = %q, want %q", got, valid)
	}
}

func TestAirplanBackendNormalizesEmptyPurgeArrays(t *testing.T) {
	const token = "01234567890123456789012345678901"
	server := httptest.NewServer(http.HandlerFunc(
		func(w http.ResponseWriter, r *http.Request) {
			if r.URL.Path != "/api/v1/purge/preview" {
				t.Fatalf("path = %q", r.URL.Path)
			}
			w.Header().Set("Content-Type", "application/json")
			_ = json.NewEncoder(w).Encode(map[string]any{
				"candidates": []any{}, "protected": []any{},
				"invalid": 0, "warnings": []any{},
			})
		},
	))
	defer server.Close()

	client, err := New(context.Background(), &Config{
		Backend: BackendAirplan, APIURL: server.URL, APIToken: token,
		Repository: "none",
	})
	if err != nil {
		t.Fatal(err)
	}
	plan, err := client.PlanPurge(context.Background(), PurgePlanOptions{
		Source: UploadSourceStorage, All: true,
	})
	if err != nil {
		t.Fatal(err)
	}
	if plan.Candidates == nil || plan.Protected == nil {
		t.Fatalf("required arrays are nil: %+v", plan)
	}
}

func TestAirplanBackendPreservesPresentBulkNoOpResult(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(
		func(w http.ResponseWriter, r *http.Request) {
			if r.URL.Path != "/api/v1/upgrades" {
				t.Fatalf("path = %q", r.URL.Path)
			}
			w.Header().Set("Content-Type", "application/json")
			_, _ = io.WriteString(w, `{
  "items": [{
    "plan": {
      "target": "dir/plan.html",
      "state": "current",
      "target_marker_version": 4,
      "target_producer_version": "0.8.0",
      "target_renderer_generation": 1
    },
    "result": {
      "result": {
        "id": "dir",
        "kind": "document",
        "url": "https://plans.example.com/dir/plan.html",
        "key": "dir/plan.html",
        "bucket": "plans",
        "bytes": 0,
        "content_type": "text/html; charset=utf-8",
        "created_at": "2026-08-15T12:00:00Z",
        "marker_version": 4,
        "marker_key": "dir/.airplan.json",
        "warnings": []
      },
      "state": "current",
      "upgraded": false,
      "reason": "already current"
    }
  }],
  "upgraded": 0,
  "failed": 0
}`)
		},
	))
	t.Cleanup(server.Close)
	client, err := New(context.Background(), &Config{
		Backend: BackendAirplan, APIURL: server.URL,
		APIToken: "01234567890123456789012345678901", Repository: "none",
	})
	if err != nil {
		t.Fatal(err)
	}
	result, err := client.ExecuteBulkUpgrade(context.Background(),
		BulkUpgradeRequest{Items: []UpgradeDocumentPlan{{
			Target: "dir/plan.html", State: UpgradeStateCurrent,
			TargetMarkerVersion:      MarkerVersion,
			TargetProducerVersion:    "0.8.0",
			TargetRendererGeneration: RendererGeneration,
		}}})
	if err != nil {
		t.Fatal(err)
	}
	if len(result.Items) != 1 || result.Items[0].Result == nil ||
		result.Items[0].Result.State != UpgradeStateCurrent ||
		result.Items[0].Result.Reason != "already current" ||
		result.Items[0].Result.Result.URL != "https://plans.example.com/dir/plan.html" {
		t.Fatalf("result = %+v", result)
	}
}

func TestTransportUpgradeConflictPreservesProblemError(t *testing.T) {
	problem := httpapi.NewProblemError(
		http.StatusConflict, "upgrade_conflict", "Upgrade conflict", "stale",
	)
	problem.Problem.RequestID = "request-123"
	err := transportError(problem)
	var got *httpapi.ProblemError
	if !errors.Is(err, ErrConflict) || !errors.As(err, &got) ||
		got.Problem.Status != http.StatusConflict ||
		got.Problem.RequestID != "request-123" {
		t.Fatalf("error = %v, problem = %+v", err, got)
	}
}

func TestTransportPreservesStableCapacityErrors(t *testing.T) {
	for _, test := range []struct {
		code     string
		sentinel error
	}{
		{code: "input_too_large", sentinel: ErrInputTooLarge},
		{code: "request_too_large", sentinel: ErrInputTooLarge},
		{code: "revision_history_full", sentinel: ErrRevisionHistoryFull},
	} {
		t.Run(test.code, func(t *testing.T) {
			problem := httpapi.NewProblemError(
				http.StatusUnprocessableEntity, test.code, "Capacity refusal", "full",
			)
			problem.Problem.RequestID = "request-123"
			err := transportError(problem)
			var got *httpapi.ProblemError
			if !errors.Is(err, test.sentinel) || !errors.As(err, &got) ||
				got.Problem.Code != test.code ||
				got.Problem.RequestID != "request-123" {
				t.Fatalf("error = %v, problem = %+v", err, got)
			}
		})
	}
}

func TestTransportPreservesNotFoundAndInvalidTargetProblemErrors(t *testing.T) {
	for _, test := range []struct {
		code     string
		status   int
		sentinel error
		avoid    error
	}{
		{
			code: "upload_not_found", status: http.StatusNotFound,
			sentinel: ErrNotFound, avoid: ErrInvalidTarget,
		},
		{
			code: "invalid_target", status: http.StatusUnprocessableEntity,
			sentinel: ErrInvalidTarget, avoid: ErrNotFound,
		},
	} {
		t.Run(test.code, func(t *testing.T) {
			problem := httpapi.NewProblemError(
				test.status, test.code, "Refusal", "detail",
			)
			problem.Problem.RequestID = "request-123"
			err := transportError(problem)
			var got *httpapi.ProblemError
			if !strings.HasPrefix(err.Error(), "airplan: server: ") ||
				!errors.Is(err, test.sentinel) || errors.Is(err, test.avoid) ||
				!errors.As(err, &got) ||
				got.Problem.Code != test.code ||
				got.Problem.Status != test.status ||
				got.Problem.RequestID != "request-123" {
				t.Fatalf("error = %v, problem = %+v", err, got)
			}
		})
	}

	// Generic 400 invalid_request stays unclassified.
	generic := transportError(httpapi.NewProblemError(
		http.StatusBadRequest, "invalid_request", "Invalid request", "bad body",
	))
	if errors.Is(generic, ErrNotFound) || errors.Is(generic, ErrInvalidTarget) {
		t.Fatalf("generic invalid_request unexpectedly matched sentinel: %v", generic)
	}
}

func TestAirplanBackendPreservesNotFoundAndInvalidTargetErrors(t *testing.T) {
	ctx := context.Background()
	const token = "01234567890123456789012345678901"
	storageDir := t.TempDir()
	manifestPath := filepath.Join(t.TempDir(), "manifest.jsonl")

	serverClient, err := New(ctx, &Config{
		Backend:       BackendLocal,
		StorageDir:    storageDir,
		PublicBaseURL: "https://plans.example.com",
		ManifestPath:  manifestPath,
		Repository:    "none",
	})
	if err != nil {
		t.Fatal(err)
	}

	mdDoc, err := serverClient.Upload(ctx, Input{
		Reader: strings.NewReader("# Plan\n"),
		Name:   "plan.md",
	})
	if err != nil {
		t.Fatal(err)
	}
	htmlDoc, err := serverClient.Upload(ctx, Input{
		Reader: strings.NewReader("<!doctype html><title>HTML</title>"),
		Name:   "page.html",
		Format: "html",
	})
	if err != nil {
		t.Fatal(err)
	}
	collection, err := serverClient.UploadFiles(ctx, FilesInput{
		Files: []FileInput{{
			Name:   "notes.txt",
			Reader: strings.NewReader("notes\n"),
			Size:   6,
		}},
	})
	if err != nil {
		t.Fatal(err)
	}
	customTemplatePath := filepath.Join(t.TempDir(), "custom.html")
	if err := os.WriteFile(
		customTemplatePath,
		[]byte(`<!doctype html><title>{{.Title}}</title>{{.RenderedHTML}}`),
		0o600,
	); err != nil {
		t.Fatal(err)
	}
	customClient, err := New(ctx, &Config{
		Backend:       BackendLocal,
		StorageDir:    storageDir,
		PublicBaseURL: "https://plans.example.com",
		ManifestPath:  manifestPath,
		Template:      customTemplatePath,
		Repository:    "none",
	})
	if err != nil {
		t.Fatal(err)
	}
	customDoc, err := customClient.Upload(ctx, Input{
		Reader: strings.NewReader("# Custom\n\nInitial.\n"),
		Name:   "plan.md",
	})
	if err != nil {
		t.Fatal(err)
	}
	setRenderGeneration := func(doc *Result, generation int) {
		t.Helper()
		raw, _, _, err := customClient.st.getBytesWithETag(ctx, doc.MarkerKey, MaxMarkerSize)
		if err != nil {
			t.Fatal(err)
		}
		marker, err := DecodeUploadMarker(raw, doc.ID)
		if err != nil {
			t.Fatal(err)
		}
		marker.Render.Generation = generation
		encoded, err := EncodeUploadMarker(*marker)
		if err != nil {
			t.Fatal(err)
		}
		if err := customClient.st.put(ctx, object{
			Key:         doc.MarkerKey,
			Body:        encoded,
			ContentType: markerContentType,
		}); err != nil {
			t.Fatal(err)
		}
	}
	olderCustomDoc, err := customClient.Upload(ctx, Input{
		Reader: strings.NewReader("# Older custom\n\nInitial.\n"),
		Name:   "plan.md",
	})
	if err != nil {
		t.Fatal(err)
	}
	setRenderGeneration(olderCustomDoc, RendererGeneration-1)
	damagedOlderCustomDoc, err := customClient.Upload(ctx, Input{
		Reader: strings.NewReader("# Damaged older custom\n\nInitial.\n"),
		Name:   "plan.md",
	})
	if err != nil {
		t.Fatal(err)
	}
	setRenderGeneration(damagedOlderCustomDoc, RendererGeneration-1)
	if err := customClient.st.put(ctx, object{
		Key:         damagedOlderCustomDoc.Key,
		Body:        []byte("<html>damaged</html>"),
		ContentType: pageContentType,
	}); err != nil {
		t.Fatal(err)
	}
	missingPageCustomDoc, err := customClient.Upload(ctx, Input{
		Reader: strings.NewReader("# Missing page custom\n\nInitial.\n"),
		Name:   "plan.md",
	})
	if err != nil {
		t.Fatal(err)
	}
	if err := customClient.st.deleteObject(ctx, missingPageCustomDoc.Key); err != nil {
		t.Fatal(err)
	}
	newerBuiltinDoc, err := serverClient.Upload(ctx, Input{
		Reader: strings.NewReader("# Newer builtin\n\nInitial.\n"),
		Name:   "plan.md",
	})
	if err != nil {
		t.Fatal(err)
	}
	setRenderGeneration(newerBuiltinDoc, RendererGeneration+1)
	makeCustomChain := func(seed string) (*Result, *UpdateDocumentResult) {
		t.Helper()
		rev1, err := customClient.Upload(ctx, Input{
			Reader: strings.NewReader("# " + seed + "\n\nFirst.\n"),
			Name:   "plan.md",
		})
		if err != nil {
			t.Fatal(err)
		}
		rev2, err := customClient.UpdateDocument(ctx, UpdateDocumentInput{
			Target: rev1.URL,
			Input: Input{
				Reader: strings.NewReader("# " + seed + "\n\nSecond.\n"),
				Name:   "plan.md",
			},
		})
		if err != nil {
			t.Fatal(err)
		}
		return rev1, rev2
	}
	customChainLatestRev1, customChainLatestRev2 := makeCustomChain("Latest Missing")
	if err := customClient.st.deleteObject(ctx, customChainLatestRev2.Key); err != nil {
		t.Fatal(err)
	}
	customChainPrevRev1, customChainPrevRev2 := makeCustomChain("Prev Missing")
	if err := customClient.st.deleteObject(ctx, customChainPrevRev1.Key); err != nil {
		t.Fatal(err)
	}
	customChainReplicaRev1, customChainReplicaRev2 := makeCustomChain("Prev Replica Missing")
	if err := customClient.st.deleteObject(ctx, customChainReplicaRev1.Key); err != nil {
		t.Fatal(err)
	}
	if err := customClient.st.deleteObject(ctx, customChainReplicaRev2.ID+"/"+VersionsFilename); err != nil {
		t.Fatal(err)
	}
	customChainRev1MetaRev1, customChainRev1MetaRev2 := makeCustomChain("Rev1 Meta Missing")
	if err := customClient.st.deleteObject(ctx, customChainRev1MetaRev1.ID+"/"+VersionsFilename); err != nil {
		t.Fatal(err)
	}
	newerChainRev1, err := serverClient.Upload(ctx, Input{
		Reader: strings.NewReader("# Newer Chain\n\nFirst.\n"),
		Name:   "plan.md",
	})
	if err != nil {
		t.Fatal(err)
	}
	newerChainRev2, err := serverClient.UpdateDocument(ctx, UpdateDocumentInput{
		Target: newerChainRev1.URL,
		Input: Input{
			Reader: strings.NewReader("# Newer Chain\n\nSecond.\n"),
			Name:   "plan.md",
		},
	})
	if err != nil {
		t.Fatal(err)
	}
	setRenderGeneration(newerChainRev1, RendererGeneration+1)
	setRenderGeneration(&newerChainRev2.Result, RendererGeneration+1)
	if err := serverClient.st.deleteObject(ctx, newerChainRev1.ID+"/"+VersionsFilename); err != nil {
		t.Fatal(err)
	}
	v3MissingSourceDir := strings.Repeat("v", 26)
	v3Page := []byte("old")
	v3Source := []byte("# Plan\n")
	v3MarkerBody, err := EncodeUploadMarker(UploadMarker{
		Schema: MarkerSchema, Version: 3, Directory: v3MissingSourceDir,
		CreatedAt: time.Now().UTC().Truncate(time.Second), Kind: UploadKindDocument,
		Slug: "plan", Format: "md", Objects: []MarkerObject{
			{Name: "plan.html", Role: MarkerRolePage, Bytes: int64(len(v3Page)), ContentType: pageContentType},
			{Name: "plan.md", Role: MarkerRoleSource, Bytes: int64(len(v3Source)), ContentType: sourceContentType},
		},
	})
	if err != nil {
		t.Fatal(err)
	}
	if err := serverClient.st.put(ctx, object{
		Key:         v3MissingSourceDir + "/" + MarkerFilename,
		Body:        v3MarkerBody,
		ContentType: markerContentType,
	}); err != nil {
		t.Fatal(err)
	}
	if err := serverClient.st.put(ctx, object{
		Key:         v3MissingSourceDir + "/plan.html",
		Body:        v3Page,
		ContentType: pageContentType,
	}); err != nil {
		t.Fatal(err)
	}
	v3MissingSourceURL := "https://plans.example.com/" + v3MissingSourceDir + "/plan.html"
	missingPayloadDoc, err := serverClient.Upload(ctx, Input{
		Reader: strings.NewReader("# Missing payload\n"),
		Name:   "missing-payload.md",
	})
	if err != nil {
		t.Fatal(err)
	}
	if err := serverClient.st.deleteObject(ctx, missingPayloadDoc.Key); err != nil {
		t.Fatal(err)
	}
	missingSourceDoc, err := serverClient.Upload(ctx, Input{
		Reader: strings.NewReader("# Missing source\n"),
		Name:   "missing-source.md",
	})
	if err != nil {
		t.Fatal(err)
	}
	if err := serverClient.st.deleteObject(ctx, missingSourceDoc.SourceKey); err != nil {
		t.Fatal(err)
	}

	handler, err := httpapi.NewHandler(
		&HTTPOperations{Client: serverClient, ServerVersion: "test"},
		httpapi.Options{Token: token},
	)
	if err != nil {
		t.Fatal(err)
	}
	server := httptest.NewServer(handler)
	t.Cleanup(server.Close)

	remote, err := New(ctx, &Config{
		Backend:    BackendAirplan,
		APIURL:     server.URL,
		APIToken:   token,
		Repository: "none",
	})
	if err != nil {
		t.Fatal(err)
	}

	missingDir := strings.Repeat("z", 26)
	missingURL := "https://plans.example.com/" + missingDir + "/plan.html"

	assertRemoteSentinel := func(t *testing.T, name string, err, want, avoid error) {
		t.Helper()
		if !errors.Is(err, want) {
			t.Fatalf("%s: error = %v, want %v", name, err, want)
		}
		if avoid != nil && errors.Is(err, avoid) {
			t.Fatalf("%s: error = %v unexpectedly matched %v", name, err, avoid)
		}
	}

	t.Run("InspectUpload", func(t *testing.T) {
		_, err := remote.InspectUpload(ctx, missingDir)
		assertRemoteSentinel(t, "missing", err, ErrNotFound, ErrInvalidTarget)

		for _, target := range []string{"", "not-a-key", mdDoc.ID + "/nested/file"} {
			_, err := remote.InspectUpload(ctx, target)
			assertRemoteSentinel(t, "invalid "+target, err, ErrInvalidTarget, ErrNotFound)
		}
	})

	t.Run("GetUpload", func(t *testing.T) {
		_, err := remote.GetUpload(ctx, missingDir, GetOptions{})
		assertRemoteSentinel(t, "missing marker", err, ErrNotFound, ErrInvalidTarget)

		_, err = remote.GetUpload(ctx, missingPayloadDoc.ID, GetOptions{})
		assertRemoteSentinel(t, "missing payload", err, ErrNotFound, ErrInvalidTarget)

		for _, target := range []string{"", "not-a-key", mdDoc.ID + "/other.html"} {
			_, err := remote.GetUpload(ctx, target, GetOptions{})
			assertRemoteSentinel(t, "invalid "+target, err, ErrInvalidTarget, ErrNotFound)
		}
	})

	t.Run("DeleteUpload and DeleteUploadWithOptions", func(t *testing.T) {
		_, err := remote.DeleteUpload(ctx, missingDir)
		assertRemoteSentinel(t, "DeleteUpload missing", err, ErrNotFound, ErrInvalidTarget)

		_, err = remote.DeleteUploadWithOptions(ctx, missingURL, DeleteOptions{Force: true})
		assertRemoteSentinel(t, "DeleteUploadWithOptions missing", err, ErrNotFound, ErrInvalidTarget)

		for _, target := range []string{"", "not-a-key", mdDoc.ID + "/other.html"} {
			_, err := remote.DeleteUpload(ctx, target)
			assertRemoteSentinel(t, "DeleteUpload invalid "+target, err, ErrInvalidTarget, ErrNotFound)

			_, err = remote.DeleteUploadWithOptions(ctx, target, DeleteOptions{Force: true})
			assertRemoteSentinel(t, "DeleteUploadWithOptions invalid "+target, err, ErrInvalidTarget, ErrNotFound)
		}
	})

	t.Run("ProtectUpload and UnprotectUpload", func(t *testing.T) {
		_, err := remote.ProtectUpload(ctx, missingDir, "")
		assertRemoteSentinel(t, "ProtectUpload missing", err, ErrNotFound, ErrInvalidTarget)

		_, err = remote.UnprotectUpload(ctx, missingURL)
		assertRemoteSentinel(t, "UnprotectUpload missing", err, ErrNotFound, ErrInvalidTarget)

		for _, target := range []string{"", "not-a-key", mdDoc.ID + "/other.html"} {
			_, err := remote.ProtectUpload(ctx, target, "")
			assertRemoteSentinel(t, "ProtectUpload invalid "+target, err, ErrInvalidTarget, ErrNotFound)

			_, err = remote.UnprotectUpload(ctx, target)
			assertRemoteSentinel(t, "UnprotectUpload invalid "+target, err, ErrInvalidTarget, ErrNotFound)
		}
	})

	t.Run("CreateDocumentRevision and UpdateDocument", func(t *testing.T) {
		newRev := func(target string) CreateDocumentRevisionInput {
			return CreateDocumentRevisionInput{
				Target: target,
				Document: DocumentInput{
					Entry: PageInput{
						Reader: strings.NewReader("# Plan\n\nRevised.\n"),
						Path:   "plan.md",
					},
				},
			}
		}
		newLegacy := func(target string) UpdateDocumentInput {
			return UpdateDocumentInput{
				Target: target,
				Input: Input{
					Reader: strings.NewReader("# Plan\n\nRevised.\n"),
					Name:   "plan.md",
				},
			}
		}

		_, err := remote.CreateDocumentRevision(ctx, newRev(missingURL))
		assertRemoteSentinel(t, "missing", err, ErrNotFound, ErrInvalidTarget)
		_, err = remote.UpdateDocument(ctx, newLegacy(missingURL))
		assertRemoteSentinel(t, "UpdateDocument missing", err, ErrNotFound, ErrInvalidTarget)

		for _, target := range []string{
			"",
			"   ",
			"not-a-key",
			mdDoc.ID + "/other.html",
			htmlDoc.URL,
		} {
			_, err := remote.CreateDocumentRevision(ctx, newRev(target))
			assertRemoteSentinel(t, "invalid "+target, err, ErrInvalidTarget, ErrNotFound)
			_, err = remote.UpdateDocument(ctx, newLegacy(target))
			assertRemoteSentinel(t, "UpdateDocument invalid "+target, err, ErrInvalidTarget, ErrNotFound)
		}

		assertRemoteProblem := func(
			t *testing.T, name string, err, want, avoid error, status int, code string,
		) {
			t.Helper()
			assertRemoteSentinel(t, name, err, want, avoid)
			var problem *httpapi.ProblemError
			if !errors.As(err, &problem) ||
				problem.Problem.Status != status ||
				problem.Problem.Code != code {
				t.Fatalf("%s: problem = %+v, err = %v, want %d %s", name, problem, err, status, code)
			}
		}

		for _, tc := range []struct {
			name   string
			revIn  CreateDocumentRevisionInput
			legacy UpdateDocumentInput
			want   error
			avoid  error
			status int
			code   string
		}{
			{
				name:   "v3 missing source",
				revIn:  newRev(v3MissingSourceURL),
				legacy: newLegacy(v3MissingSourceURL),
				want:   ErrNotFound,
				avoid:  ErrInvalidTarget,
				status: http.StatusNotFound,
				code:   "upload_not_found",
			},
			{
				name:   "undeclared html child",
				revIn:  newRev(htmlDoc.ID + "/typo.html"),
				legacy: newLegacy(htmlDoc.ID + "/typo.html"),
				want:   ErrInvalidTarget,
				avoid:  ErrNotFound,
				status: http.StatusUnprocessableEntity,
				code:   "invalid_target",
			},
			{
				name:   "undeclared collection child",
				revIn:  newRev(collection.ID + "/typo.html"),
				legacy: newLegacy(collection.ID + "/typo.html"),
				want:   ErrInvalidTarget,
				avoid:  ErrNotFound,
				status: http.StatusUnprocessableEntity,
				code:   "invalid_target",
			},
			{
				name:   "collection url",
				revIn:  newRev(collection.URL),
				legacy: newLegacy(collection.URL),
				want:   ErrInvalidTarget,
				avoid:  ErrNotFound,
				status: http.StatusUnprocessableEntity,
				code:   "invalid_target",
			},
			{
				name:   "custom template mismatch",
				revIn:  newRev(customDoc.URL),
				legacy: newLegacy(customDoc.URL),
				want:   ErrInvalidTarget,
				avoid:  ErrNotFound,
				status: http.StatusUnprocessableEntity,
				code:   "invalid_target",
			},
			{
				name:   "older renderer ineligible custom template",
				revIn:  newRev(olderCustomDoc.URL),
				legacy: newLegacy(olderCustomDoc.URL),
				want:   ErrInvalidTarget,
				avoid:  ErrNotFound,
				status: http.StatusUnprocessableEntity,
				code:   "invalid_target",
			},
			{
				name:   "damaged older renderer custom template",
				revIn:  newRev(damagedOlderCustomDoc.URL),
				legacy: newLegacy(damagedOlderCustomDoc.URL),
				want:   ErrInvalidTarget,
				avoid:  ErrNotFound,
				status: http.StatusUnprocessableEntity,
				code:   "invalid_target",
			},
			{
				name:   "missing page custom template",
				revIn:  newRev(missingPageCustomDoc.URL),
				legacy: newLegacy(missingPageCustomDoc.URL),
				want:   ErrInvalidTarget,
				avoid:  ErrNotFound,
				status: http.StatusUnprocessableEntity,
				code:   "invalid_target",
			},
			{
				name:   "newer renderer generation builtin",
				revIn:  newRev(newerBuiltinDoc.URL),
				legacy: newLegacy(newerBuiltinDoc.URL),
				want:   ErrInvalidTarget,
				avoid:  ErrNotFound,
				status: http.StatusUnprocessableEntity,
				code:   "invalid_target",
			},
			{
				name:   "custom chain latest missing page from rev 1",
				revIn:  newRev(customChainLatestRev1.URL),
				legacy: newLegacy(customChainLatestRev1.URL),
				want:   ErrInvalidTarget,
				avoid:  ErrNotFound,
				status: http.StatusUnprocessableEntity,
				code:   "invalid_target",
			},
			{
				name:   "custom chain latest missing page from rev 2",
				revIn:  newRev(customChainLatestRev2.URL),
				legacy: newLegacy(customChainLatestRev2.URL),
				want:   ErrInvalidTarget,
				avoid:  ErrNotFound,
				status: http.StatusUnprocessableEntity,
				code:   "invalid_target",
			},
			{
				name:   "custom chain predecessor missing page from rev 1",
				revIn:  newRev(customChainPrevRev1.URL),
				legacy: newLegacy(customChainPrevRev1.URL),
				want:   ErrInvalidTarget,
				avoid:  ErrNotFound,
				status: http.StatusUnprocessableEntity,
				code:   "invalid_target",
			},
			{
				name:   "custom chain predecessor missing page from rev 2",
				revIn:  newRev(customChainPrevRev2.URL),
				legacy: newLegacy(customChainPrevRev2.URL),
				want:   ErrInvalidTarget,
				avoid:  ErrNotFound,
				status: http.StatusUnprocessableEntity,
				code:   "invalid_target",
			},
			{
				name:   "custom chain predecessor missing page and rev 2 replica from rev 1",
				revIn:  newRev(customChainReplicaRev1.URL),
				legacy: newLegacy(customChainReplicaRev1.URL),
				want:   ErrInvalidTarget,
				avoid:  ErrNotFound,
				status: http.StatusUnprocessableEntity,
				code:   "invalid_target",
			},
			{
				name:   "custom chain predecessor missing page and rev 2 replica from rev 2",
				revIn:  newRev(customChainReplicaRev2.URL),
				legacy: newLegacy(customChainReplicaRev2.URL),
				want:   ErrInvalidTarget,
				avoid:  ErrNotFound,
				status: http.StatusUnprocessableEntity,
				code:   "invalid_target",
			},
			{
				name:   "custom chain missing rev 1 replica from rev 1",
				revIn:  newRev(customChainRev1MetaRev1.URL),
				legacy: newLegacy(customChainRev1MetaRev1.URL),
				want:   ErrInvalidTarget,
				avoid:  ErrNotFound,
				status: http.StatusUnprocessableEntity,
				code:   "invalid_target",
			},
			{
				name:   "custom chain missing rev 1 replica from rev 2",
				revIn:  newRev(customChainRev1MetaRev2.URL),
				legacy: newLegacy(customChainRev1MetaRev2.URL),
				want:   ErrInvalidTarget,
				avoid:  ErrNotFound,
				status: http.StatusUnprocessableEntity,
				code:   "invalid_target",
			},
			{
				name:   "newer generation chain missing rev 1 replica from rev 1",
				revIn:  newRev(newerChainRev1.URL),
				legacy: newLegacy(newerChainRev1.URL),
				want:   ErrInvalidTarget,
				avoid:  ErrNotFound,
				status: http.StatusUnprocessableEntity,
				code:   "invalid_target",
			},
			{
				name:   "newer generation chain missing rev 1 replica from rev 2",
				revIn:  newRev(newerChainRev2.URL),
				legacy: newLegacy(newerChainRev2.URL),
				want:   ErrInvalidTarget,
				avoid:  ErrNotFound,
				status: http.StatusUnprocessableEntity,
				code:   "invalid_target",
			},
			{
				name: "identical custom template mismatch",
				revIn: CreateDocumentRevisionInput{
					Target: customDoc.URL,
					Document: DocumentInput{
						Entry: PageInput{
							Reader: strings.NewReader("# Custom\n\nInitial.\n"),
							Path:   "plan.md",
						},
					},
				},
				legacy: UpdateDocumentInput{
					Target: customDoc.URL,
					Input: Input{
						Reader: strings.NewReader("# Custom\n\nInitial.\n"),
						Name:   "plan.md",
					},
				},
				want:   ErrInvalidTarget,
				avoid:  ErrNotFound,
				status: http.StatusUnprocessableEntity,
				code:   "invalid_target",
			},
		} {
			_, err := remote.CreateDocumentRevision(ctx, tc.revIn)
			assertRemoteProblem(t, "CreateDocumentRevision "+tc.name, err, tc.want, tc.avoid, tc.status, tc.code)
			_, err = remote.UpdateDocument(ctx, tc.legacy)
			assertRemoteProblem(t, "UpdateDocument "+tc.name, err, tc.want, tc.avoid, tc.status, tc.code)
		}

		mismatchRev := newRev(mdDoc.URL)
		mismatchRev.Document.Entry.Path = "other.md"
		_, err = remote.CreateDocumentRevision(ctx, mismatchRev)
		assertRemoteSentinel(t, "CreateDocumentRevision filename mismatch", err, ErrInvalidTarget, ErrNotFound)

		mismatchLegacy := newLegacy(mdDoc.URL)
		mismatchLegacy.Input.Name = "other.md"
		_, err = remote.UpdateDocument(ctx, mismatchLegacy)
		assertRemoteSentinel(t, "UpdateDocument filename mismatch", err, ErrInvalidTarget, ErrNotFound)
	})

	t.Run("PlanUpgradeDocument and UpgradeDocument", func(t *testing.T) {
		for _, target := range []string{"", "   ", "not-a-key"} {
			_, err := remote.PlanUpgradeDocument(ctx, target, UpgradeDocumentOptions{})
			assertRemoteSentinel(t, "PlanUpgradeDocument invalid "+target, err, ErrInvalidTarget, ErrNotFound)
		}
		for _, force := range []bool{false, true} {
			_, err := remote.PlanUpgradeDocument(ctx, mdDoc.ID+"/typo.html", UpgradeDocumentOptions{Force: force})
			assertRemoteSentinel(t, "PlanUpgradeDocument undeclared child", err, ErrInvalidTarget, ErrNotFound)
		}

		_, err := remote.PlanUpgradeDocument(ctx, missingSourceDoc.ID, UpgradeDocumentOptions{})
		assertRemoteSentinel(t, "PlanUpgradeDocument missing source", err, ErrNotFound, ErrInvalidTarget)

		missingPlan, err := remote.PlanUpgradeDocument(ctx, missingDir, UpgradeDocumentOptions{})
		if err != nil || missingPlan.State != UpgradeStateMissing {
			t.Fatalf("plan = %+v, error = %v", missingPlan, err)
		}

		_, err = remote.UpgradeDocument(ctx, *missingPlan)
		assertRemoteSentinel(t, "UpgradeDocument missing", err, ErrNotFound, ErrInvalidTarget)

		_, err = remote.UpgradeDocument(ctx, UpgradeDocumentPlan{
			Target:                   missingDir,
			State:                    UpgradeStateCurrent,
			TargetMarkerVersion:      MarkerVersion,
			TargetProducerVersion:    "0.8.0",
			TargetRendererGeneration: RendererGeneration,
		})
		assertRemoteSentinel(t, "UpgradeDocument stale missing", err, ErrNotFound, ErrInvalidTarget)

		for _, plan := range []UpgradeDocumentPlan{
			{
				Target:                   "",
				State:                    UpgradeStateCurrent,
				TargetMarkerVersion:      MarkerVersion,
				TargetProducerVersion:    "0.8.0",
				TargetRendererGeneration: RendererGeneration,
			},
			{
				Target:                   "not-a-key",
				State:                    UpgradeStateCurrent,
				TargetMarkerVersion:      MarkerVersion,
				TargetProducerVersion:    "0.8.0",
				TargetRendererGeneration: RendererGeneration,
			},
			{
				Target:                   htmlDoc.URL,
				State:                    UpgradeStateIneligible,
				TargetMarkerVersion:      MarkerVersion,
				TargetProducerVersion:    "0.8.0",
				TargetRendererGeneration: RendererGeneration,
			},
			{
				Target:                   htmlDoc.URL,
				State:                    UpgradeStateCurrent,
				TargetMarkerVersion:      MarkerVersion,
				TargetProducerVersion:    "0.8.0",
				TargetRendererGeneration: RendererGeneration,
			},
		} {
			_, err := remote.UpgradeDocument(ctx, plan)
			assertRemoteSentinel(t, "UpgradeDocument invalid "+plan.Target, err, ErrInvalidTarget, ErrNotFound)
		}
	})
}

func TestAirplanBackendPreflightsAdvertisedPageLimit(t *testing.T) {
	const token = "01234567890123456789012345678901"
	handler, err := httpapi.NewHandler(&HTTPOperations{Client: &Client{}},
		httpapi.Options{Token: token, MaxDocumentBytes: 3})
	if err != nil {
		t.Fatal(err)
	}
	server := httptest.NewServer(handler)
	t.Cleanup(server.Close)
	client, err := New(context.Background(), &Config{
		Backend: BackendAirplan, APIURL: server.URL, APIToken: token,
		Repository: "none",
	})
	if err != nil {
		t.Fatal(err)
	}
	_, err = client.UpdateDocument(context.Background(), UpdateDocumentInput{
		Target: "https://plans.example.com/aaaaaaaaaaaaaaaaaaaaaaaaaa/plan.html",
		Input:  Input{Reader: strings.NewReader("four"), Name: "plan.md"},
	})
	var problem *httpapi.ProblemError
	if !errors.Is(err, ErrInputTooLarge) || errors.As(err, &problem) {
		t.Fatalf("error = %v, problem = %+v", err, problem)
	}
}

func TestAirplanBackendStreamsDocumentMultipart(t *testing.T) {
	const token = "01234567890123456789012345678901"
	server := httptest.NewServer(http.HandlerFunc(
		func(w http.ResponseWriter, r *http.Request) {
			if err := r.ParseMultipartForm(DefaultMaxInputSize + 1<<20); err != nil {
				t.Fatal(err)
			}
			var metadata map[string]json.RawMessage
			if err := json.Unmarshal(
				[]byte(r.FormValue("metadata")), &metadata,
			); err != nil {
				t.Fatal(err)
			}
			if _, exists := metadata["max_size"]; exists {
				t.Fatalf("metadata = %s, want no unlimited lower bound",
					r.FormValue("metadata"))
			}
			file, _, err := r.FormFile("document")
			if err != nil {
				t.Fatal(err)
			}
			defer func() { _ = file.Close() }()
			body := make([]byte, 5)
			if _, err := file.Read(body); err != nil {
				t.Fatal(err)
			}
			if string(body) != "hello" {
				t.Fatalf("document = %q", body)
			}
			w.WriteHeader(http.StatusCreated)
			_ = json.NewEncoder(w).Encode(Result{
				ID: "aaaaaaaaaaaaaaaaaaaaaaaaaa", Kind: "document",
				URL: "https://plans.example/plan", Key: "key",
				MarkerKey: "aaaaaaaaaaaaaaaaaaaaaaaaaa/.airplan.json",
				Format:    "md", Slug: "plan",
			})
		},
	))
	defer server.Close()
	client, err := New(context.Background(), &Config{
		Backend: BackendAirplan, APIURL: server.URL, APIToken: token,
		Repository: "none",
	})
	if err != nil {
		t.Fatal(err)
	}
	result, err := client.Upload(context.Background(), Input{
		Reader: strings.NewReader("hello"), Name: "plan.md",
		MaxSize: -1,
	})
	if err != nil {
		t.Fatal(err)
	}
	if result.URL != "https://plans.example/plan" ||
		result.MarkerKey != "aaaaaaaaaaaaaaaaaaaaaaaaaa/.airplan.json" ||
		result.Format != "md" || result.Slug != "plan" {
		t.Fatalf("result = %+v", result)
	}
}

func TestPortableUploadLimit(t *testing.T) {
	for _, test := range []struct {
		input int64
		want  int64
	}{
		{input: -1, want: 0},
		{input: 0, want: 0},
		{input: 42, want: 42},
	} {
		if got := portableUploadLimit(test.input); got != test.want {
			t.Errorf("portableUploadLimit(%d) = %d, want %d",
				test.input, got, test.want)
		}
	}
}

func TestAirplanBackendNegotiatesCanonicalRevisionBeforeReading(t *testing.T) {
	const token = "01234567890123456789012345678901"
	var capabilitySeen atomic.Bool
	var unexpectedPath atomic.Value
	reader := &capabilityGuardReader{
		check:  capabilitySeen.Load,
		Reader: strings.NewReader("# Revised\n"),
	}
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/api/v1/capabilities":
			capabilitySeen.Store(true)
			writeBundleCapabilities(t, w, true)
		case "/api/v1/uploads/documents/revisions":
			_, _ = io.Copy(io.Discard, r.Body)
			w.WriteHeader(http.StatusCreated)
			_, _ = io.WriteString(w, `{"id":"revision","kind":"document","url":"https://example/revision/plan.html","key":"revision/plan.html","bucket":"plans","bytes":1,"content_type":"text/html","created_at":"2026-08-19T00:00:00Z","marker_version":6,"marker_key":"revision/.airplan.json","warnings":[],"unchanged":false}`)
		default:
			unexpectedPath.Store(r.URL.Path)
			http.Error(w, "unexpected path", http.StatusInternalServerError)
		}
	}))
	t.Cleanup(server.Close)
	client, err := New(context.Background(), &Config{
		Backend: BackendAirplan, APIURL: server.URL, APIToken: token,
		Repository: "none",
	})
	if err != nil {
		t.Fatal(err)
	}
	result, err := client.CreateDocumentRevision(context.Background(),
		CreateDocumentRevisionInput{
			Target: "old/plan.html",
			Document: DocumentInput{Entry: PageInput{
				Reader: reader, Path: "plan.md", Format: "md",
			}},
		})
	if path, ok := unexpectedPath.Load().(string); ok {
		t.Fatalf("unexpected path %q", path)
	}
	if err != nil || result.ID != "revision" || !reader.read.Load() {
		t.Fatalf("result = %+v, read = %t, error = %v", result, reader.read.Load(), err)
	}
}

func TestAirplanBackendRejectsBundleBeforeReadingWhenCapabilityAbsent(t *testing.T) {
	const token = "01234567890123456789012345678901"
	reader := &capabilityGuardReader{
		check: func() bool { return true }, Reader: strings.NewReader("# Entry\n"),
	}
	var posts atomic.Int32
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/api/v1/capabilities" {
			_, _ = io.WriteString(w, `{"api_version":"v1","server_version":"old","operations":["upload_document"],"upload_formats":["md"],"limits":{"document_bytes":10485760,"collection_file_bytes":1073741824,"collection_total_bytes":2147483648},"marker_versions":[5]}`)
			return
		}
		posts.Add(1)
	}))
	t.Cleanup(server.Close)
	client, err := New(context.Background(), &Config{
		Backend: BackendAirplan, APIURL: server.URL, APIToken: token,
		Repository: "none",
	})
	if err != nil {
		t.Fatal(err)
	}
	_, err = client.UploadDocument(context.Background(), DocumentInput{
		Entry: PageInput{Reader: reader, Path: "README.md", Format: "md"},
		Pages: []PageInput{{Reader: strings.NewReader("page"), Path: "page.md"}},
	})
	if err == nil || !strings.Contains(err.Error(), "upgrade the server") ||
		reader.read.Load() || posts.Load() != 0 {
		t.Fatalf("error = %v, read = %t, posts = %d", err, reader.read.Load(), posts.Load())
	}
}

type capabilityGuardReader struct {
	Reader io.Reader
	check  func() bool
	read   atomic.Bool
}

func (r *capabilityGuardReader) Read(buffer []byte) (int, error) {
	if !r.check() {
		return 0, errors.New("reader opened before capability negotiation")
	}
	r.read.Store(true)
	return r.Reader.Read(buffer)
}

func writeBundleCapabilities(t *testing.T, w http.ResponseWriter, canonical bool) {
	t.Helper()
	_ = json.NewEncoder(w).Encode(map[string]any{
		"api_version": "v1", "server_version": "new",
		"operations":     []string{"upload_document", "create_document_revision"},
		"upload_formats": []string{"md", "html", "txt"},
		"limits": map[string]any{
			"document_bytes": 10 << 20, "collection_file_bytes": 1 << 30,
			"collection_total_bytes": 2 << 30,
		},
		"marker_versions": []int{6},
		"document_bundle": map[string]any{
			"managed_pages": true, "assets": true,
			"canonical_revision_route": canonical, "max_items": 100,
			"max_page_bytes": 10 << 20, "max_total_page_bytes": 100 << 20,
			"max_generated_page_bytes": 100 << 20, "max_asset_bytes": 1 << 30,
			"max_total_asset_bytes": int64(2) << 30,
			"max_metadata_bytes":    256 << 10,
			"max_request_bytes":     int64(2)<<30 + 116<<20,
		},
	})
}

func TestAirplanBackendPreflightsCollectionFiles(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(
		func(w http.ResponseWriter, r *http.Request) {
			if r.URL.Path == "/api/v1/capabilities" {
				writeBundleCapabilities(t, w, true)
				return
			}
			if err := r.ParseMultipartForm(1 << 20); err != nil {
				t.Fatal(err)
			}
			file, header, err := r.FormFile("files")
			if err != nil {
				t.Fatal(err)
			}
			defer func() { _ = file.Close() }()
			if header.Filename != "shot.png" ||
				header.Header.Get("Content-Type") != "image/png" {
				t.Fatalf("file header = %+v", header)
			}
			var metadata map[string]any
			if err := json.Unmarshal(
				[]byte(r.FormValue("metadata")), &metadata,
			); err != nil {
				t.Fatal(err)
			}
			if metadata["title"] != "shot.png" {
				t.Fatalf("metadata = %+v", metadata)
			}
			w.WriteHeader(http.StatusCreated)
			_ = json.NewEncoder(w).Encode(Result{
				ID: "aaaaaaaaaaaaaaaaaaaaaaaaaa", Kind: "collection",
				URL: "https://plans.example/collection", Key: "index.html",
			})
		},
	))
	t.Cleanup(server.Close)
	client, err := New(context.Background(), &Config{
		Backend: BackendAirplan, APIURL: server.URL,
		APIToken: "01234567890123456789012345678901", Repository: "none",
	})
	if err != nil {
		t.Fatal(err)
	}
	result, err := client.UploadFiles(context.Background(), FilesInput{
		Files: []FileInput{{
			Name:   "screenshots/shot.png",
			Reader: bytes.NewReader([]byte("png")), Size: 3,
		}},
	})
	if err != nil || result.URL != "https://plans.example/collection" {
		t.Fatalf("result = %+v, error = %v", result, err)
	}
}

func TestAirplanBackendRejectsTruncatedCollectionFile(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(
		func(w http.ResponseWriter, r *http.Request) {
			if r.URL.Path == "/api/v1/capabilities" {
				writeBundleCapabilities(t, w, true)
				return
			}
			_, _ = io.Copy(io.Discard, r.Body)
			w.WriteHeader(http.StatusCreated)
		},
	))
	t.Cleanup(server.Close)
	client, err := New(context.Background(), &Config{
		Backend: BackendAirplan, APIURL: server.URL,
		APIToken: "01234567890123456789012345678901", Repository: "none",
	})
	if err != nil {
		t.Fatal(err)
	}
	_, err = client.UploadFiles(context.Background(), FilesInput{
		Files: []FileInput{{
			Name: "short.bin", Reader: bytes.NewReader([]byte("short")), Size: 10,
		}},
	})
	if err == nil || !strings.Contains(err.Error(), "truncated") {
		t.Fatalf("error = %v, want truncated input", err)
	}
}

func TestValidateBundleCapabilityAcceptsLowerGeneratedPageLimit(t *testing.T) {
	capability := httpapi.DocumentBundleCapabilities{
		ManagedPages: true, Assets: true, MaxItems: DefaultMaxFiles,
		MaxPageBytes: 1 << 20, MaxTotalPageBytes: 2 << 20,
		MaxGeneratedPageBytes: 1,
		MaxAssetBytes:         1 << 20, MaxTotalAssetBytes: 2 << 20,
		MaxMetadataBytes: 1 << 20, MaxRequestBytes: 4 << 20,
	}
	upload := httpapi.DocumentUpload{
		Metadata: httpapi.DocumentMetadata{Name: "plan.md"}, DocumentSize: 1,
	}
	if err := validateBundleCapability(capability, upload); err != nil {
		t.Fatalf("lower generated-page capability was rejected: %v", err)
	}
}

func TestValidateBundleCapabilityRejectsNegativeAssetSize(t *testing.T) {
	capability := httpapi.DocumentBundleCapabilities{
		ManagedPages: true, Assets: true, MaxItems: DefaultMaxFiles,
		MaxPageBytes: 1 << 20, MaxTotalPageBytes: 2 << 20,
		MaxGeneratedPageBytes: 2 << 20,
		MaxAssetBytes:         1 << 20, MaxTotalAssetBytes: 2 << 20,
		MaxMetadataBytes: 1 << 20, MaxRequestBytes: 4 << 20,
	}
	upload := httpapi.DocumentUpload{
		Metadata: httpapi.DocumentMetadata{Name: "plan.md"}, DocumentSize: 1,
		Assets: []httpapi.DocumentAsset{{
			DocumentAssetDescriptor: httpapi.DocumentAssetDescriptor{
				Path: "asset.bin", Size: -1,
			},
		}},
	}
	err := validateBundleCapability(capability, upload)
	if err == nil || !strings.Contains(err.Error(), "invalid size") {
		t.Fatalf("error = %v", err)
	}
}

// The advertised document_bundle.max_items also bounds collection files, so
// the client rejects an over-limit collection before streaming any part.
func TestAirplanBackendRejectsCollectionOverAdvertisedLimit(t *testing.T) {
	var uploads atomic.Int32
	server := httptest.NewServer(http.HandlerFunc(
		func(w http.ResponseWriter, r *http.Request) {
			if r.URL.Path == "/api/v1/capabilities" {
				writeBundleCapabilities(t, w, true) // advertises max_items 100
				return
			}
			uploads.Add(1)
			w.WriteHeader(http.StatusInternalServerError)
		},
	))
	t.Cleanup(server.Close)
	client, err := New(context.Background(), &Config{
		Backend: BackendAirplan, APIURL: server.URL,
		APIToken: "01234567890123456789012345678901", Repository: "none",
	})
	if err != nil {
		t.Fatal(err)
	}
	files := make([]FileInput, 101)
	for index := range files {
		files[index] = FileInput{
			Name: fmt.Sprintf("file-%03d.txt", index), Reader: bytes.NewReader(nil),
		}
	}
	_, err = client.UploadFiles(context.Background(), FilesInput{Files: files})
	if err == nil || !strings.Contains(err.Error(), "collection has 101 files; server maximum is 100") {
		t.Fatalf("error = %v, want advertised file-count limit", err)
	}
	if uploads.Load() != 0 {
		t.Fatalf("upload requests = %d, want none", uploads.Load())
	}
}
