package httpapi

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"io"
	"log/slog"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"net/textproto"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"testing"
)

const testToken = "01234567890123456789012345678901"

type stubOperations struct {
	uploadDocument   func(context.Context, DocumentUpload) (UploadResult, error)
	updateDocument   func(context.Context, UpdateDocumentUpload) (UpdateDocumentResult, error)
	uploadCollection func(context.Context, CollectionUpload) (UploadResult, error)
	getUpload        func(context.Context, GetUploadRequest) (Download, error)
	capabilities     func(context.Context) (Capabilities, error)
	capabilitiesErr  error
}

func (s *stubOperations) UpdateDocument(
	ctx context.Context, request UpdateDocumentUpload,
) (UpdateDocumentResult, error) {
	if s.updateDocument == nil {
		return UpdateDocumentResult{}, errors.New("unexpected UpdateDocument call")
	}
	return s.updateDocument(ctx, request)
}

func (s *stubOperations) CreateDocumentRevision(
	ctx context.Context, request CreateDocumentRevisionUpload,
) (DocumentRevisionResult, error) {
	if s.updateDocument == nil {
		return DocumentRevisionResult{}, errors.New(
			"unexpected CreateDocumentRevision call",
		)
	}
	return s.updateDocument(ctx, request)
}

func (s *stubOperations) Capabilities(ctx context.Context) (Capabilities, error) {
	if s.capabilities != nil {
		return s.capabilities(ctx)
	}
	return Capabilities{
		APIVersion:     "v1",
		ServerVersion:  "test",
		Operations:     []string{"upload_document"},
		UploadFormats:  []CapabilitiesUploadFormats{"md"},
		Limits:         UploadLimits{DocumentBytes: 1024},
		MarkerVersions: []int{3},
	}, s.capabilitiesErr
}

func (s *stubOperations) UploadDocument(
	ctx context.Context,
	request DocumentUpload,
) (UploadResult, error) {
	if s.uploadDocument == nil {
		return UploadResult{}, errors.New("unexpected UploadDocument call")
	}
	return s.uploadDocument(ctx, request)
}

func (s *stubOperations) UploadCollection(
	ctx context.Context,
	request CollectionUpload,
) (UploadResult, error) {
	if s.uploadCollection == nil {
		return UploadResult{}, errors.New("unexpected UploadCollection call")
	}
	return s.uploadCollection(ctx, request)
}

func (s *stubOperations) PlanDocumentUpgrade(
	context.Context, UpgradePlanRequest,
) (UpgradeDocumentPlan, error) {
	return UpgradeDocumentPlan{}, nil
}

func (s *stubOperations) ExecuteDocumentUpgrade(
	context.Context, UpgradeDocumentPlan,
) (UpgradeDocumentResult, error) {
	return UpgradeDocumentResult{}, nil
}

func (s *stubOperations) PlanBulkUpgrade(
	context.Context, BulkUpgradeOptions,
) (BulkUpgradePlan, error) {
	return BulkUpgradePlan{Items: []UpgradeDocumentPlan{}, Counts: map[string]int{}}, nil
}

func (s *stubOperations) ExecuteBulkUpgrade(
	context.Context, BulkUpgradeRequest,
) (BulkUpgradeResult, error) {
	return BulkUpgradeResult{Items: []BulkUpgradeItemResult{}}, nil
}

func (s *stubOperations) InspectUpload(
	context.Context,
	TargetRequest,
) (UploadInspection, error) {
	return UploadInspection{State: "complete", ID: "id"}, nil
}

func (s *stubOperations) GetUpload(
	ctx context.Context,
	request GetUploadRequest,
) (Download, error) {
	if s.getUpload == nil {
		return Download{}, errors.New("unexpected GetUpload call")
	}
	return s.getUpload(ctx, request)
}

func (s *stubOperations) DeleteUpload(
	context.Context,
	DeleteRequest,
) (DeleteResult, error) {
	return DeleteResult{ID: "id"}, nil
}

func (s *stubOperations) ProtectUpload(
	context.Context,
	ProtectRequest,
) (ProtectionResult, error) {
	return ProtectionResult{ID: "id", Protected: true}, nil
}

func (s *stubOperations) UnprotectUpload(
	context.Context,
	TargetRequest,
) (ProtectionResult, error) {
	return ProtectionResult{ID: "id"}, nil
}

func (s *stubOperations) ListManifestUploads(context.Context) (ManifestList, error) {
	return ManifestList{}, nil
}

func (s *stubOperations) ListStorageUploads(context.Context) (StorageList, error) {
	return StorageList{}, nil
}

func (s *stubOperations) SyncManifest(
	context.Context,
	SyncRequest,
) (SyncResult, error) {
	return SyncResult{}, nil
}

func (s *stubOperations) PreviewPurge(
	context.Context,
	PurgePreviewRequest,
) (PurgePreview, error) {
	return PurgePreview{}, nil
}

func (s *stubOperations) ExecutePurge(
	context.Context,
	PurgeRequest,
) (PurgeResult, error) {
	return PurgeResult{}, nil
}

func TestOpenAPIIsPublicAndByteExact(t *testing.T) {
	handler := newTestHandler(t, &stubOperations{}, Options{})
	request := httptest.NewRequest(http.MethodGet, "/openapi.yaml", nil)
	recorder := httptest.NewRecorder()
	handler.ServeHTTP(recorder, request)

	want, err := os.ReadFile(filepath.Join("..", "..", "api", "openapi.yaml"))
	if err != nil {
		t.Fatal(err)
	}
	if recorder.Code != http.StatusOK {
		t.Fatalf("status = %d, want 200", recorder.Code)
	}
	if !bytes.Equal(recorder.Body.Bytes(), want) {
		t.Fatal("served schema differs from source bytes")
	}
}

func TestCapabilitiesUseEffectiveServerLimits(t *testing.T) {
	handler := newTestHandler(t, &stubOperations{}, Options{
		MaxDocumentBytes:        101,
		MaxCollectionFileBytes:  202,
		MaxCollectionTotalBytes: 303,
	})
	server := httptest.NewServer(handler)
	t.Cleanup(server.Close)
	client := newTestClient(t, server.URL)
	capabilities, err := client.Capabilities(context.Background())
	if err != nil {
		t.Fatal(err)
	}
	if capabilities.Limits.DocumentBytes != 101 ||
		capabilities.Limits.CollectionFileBytes != 202 ||
		capabilities.Limits.CollectionTotalBytes != 303 {
		t.Fatalf("limits = %+v", capabilities.Limits)
	}
	if capabilities.DocumentBundle == nil ||
		!capabilities.DocumentBundle.CanonicalRevisionRoute ||
		capabilities.DocumentBundle.MaxPageBytes != 101 ||
		capabilities.DocumentBundle.MaxMetadataBytes != 4<<20 ||
		capabilities.DocumentBundle.MaxItems != 1000 {
		t.Fatalf("document bundle capability = %+v", capabilities.DocumentBundle)
	}
}

func TestTypedClientStreamsOrderedDocumentBundleAndCleansTempFiles(t *testing.T) {
	tempDir := t.TempDir()
	operations := &stubOperations{uploadDocument: func(
		_ context.Context, request DocumentUpload,
	) (UploadResult, error) {
		entry, _ := io.ReadAll(request.Document)
		page, _ := io.ReadAll(request.Pages[0].Reader)
		if request.Assets[0].Reader != nil || request.Assets[0].Open == nil {
			t.Errorf("asset handoff = %+v, want Open only", request.Assets[0])
			return UploadResult{}, nil
		}
		opened, err := request.Assets[0].Open()
		if err != nil {
			t.Error(err)
			return UploadResult{}, nil
		}
		asset, _ := io.ReadAll(opened)
		_ = opened.Close()
		if string(entry) != "# Entry\n" || string(page) != "package main\n" ||
			string(asset) != "asset" || request.Pages[0].Path != "src/main.go" ||
			request.Assets[0].Path != "images/flow.svg" {
			t.Errorf("unexpected bundle: %+v %q %q %q", request, entry, page, asset)
		}
		return UploadResult{
			ID: "bundle", Kind: "document", URL: "https://example/bundle",
			Key: "bundle/entry.html", Warnings: []string{},
		}, nil
	}}
	handler := newTestHandler(t, operations, Options{TempDir: tempDir})
	server := httptest.NewServer(handler)
	t.Cleanup(server.Close)
	client := newTestClient(t, server.URL)
	result, err := client.UploadDocumentBundle(context.Background(), DocumentUpload{
		Metadata: DocumentMetadata{
			Name:   "README.md",
			Pages:  []DocumentPageDescriptor{{Path: "src/main.go", Format: "txt"}},
			Assets: []DocumentAssetDescriptor{{Path: "images/flow.svg", Size: 5}},
		},
		Document: strings.NewReader("# Entry\n"), DocumentSize: 8,
		Pages: []DocumentPage{{
			DocumentPageDescriptor: DocumentPageDescriptor{Path: "src/main.go", Format: "txt"},
			Reader:                 strings.NewReader("package main\n"), Size: 13,
		}},
		Assets: []DocumentAsset{{
			DocumentAssetDescriptor: DocumentAssetDescriptor{Path: "images/flow.svg", Size: 5},
			Reader:                  strings.NewReader("asset"),
		}},
	})
	if err != nil || result.ID != "bundle" {
		t.Fatalf("result = %+v, error = %v", result, err)
	}
	assertDirEmpty(t, tempDir)
}

func TestDocumentUploadPassesLowerGeneratedPageLimit(t *testing.T) {
	const generatedLimit = int64(1)
	operations := &stubOperations{uploadDocument: func(
		ctx context.Context, _ DocumentUpload,
	) (UploadResult, error) {
		if got := GeneratedPageLimit(ctx); got != generatedLimit {
			t.Errorf("generated page limit = %d, want %d", got, generatedLimit)
		}
		return UploadResult{ID: "document", Kind: "document", URL: "https://example/document"}, nil
	}}
	handler := newTestHandler(t, operations, Options{MaxGeneratedPageBytes: generatedLimit})
	server := httptest.NewServer(handler)
	t.Cleanup(server.Close)

	if _, err := newTestClient(t, server.URL).UploadDocument(
		context.Background(), DocumentMetadata{Name: "plan.md"},
		strings.NewReader("# Plan\n"),
	); err != nil {
		t.Fatal(err)
	}
}

func TestDocumentMultipartPreflightsDeclaredAssetsBeforeSpooling(t *testing.T) {
	tempDir := t.TempDir()
	called := false
	operations := &stubOperations{uploadDocument: func(
		context.Context, DocumentUpload,
	) (UploadResult, error) {
		called = true
		return UploadResult{}, nil
	}}
	handler := newTestHandler(t, operations, Options{
		TempDir: tempDir, MaxAssetBytes: 3,
	})
	body := new(bytes.Buffer)
	writer := multipart.NewWriter(body)
	if err := writeMetadataPart(writer, DocumentMetadata{
		Name:   "plan.md",
		Assets: []DocumentAssetDescriptor{{Path: "asset.bin", Size: 4}},
	}); err != nil {
		t.Fatal(err)
	}
	document, err := writer.CreateFormFile("document", "plan.md")
	if err != nil {
		t.Fatal(err)
	}
	_, _ = io.WriteString(document, "# Plan\n")
	asset, err := writer.CreateFormFile("assets", "asset.bin")
	if err != nil {
		t.Fatal(err)
	}
	_, _ = io.WriteString(asset, "four")
	if err := writer.Close(); err != nil {
		t.Fatal(err)
	}
	request := authorizedRequest(http.MethodPost, "/api/v1/uploads/documents", body)
	request.Header.Set("Content-Type", writer.FormDataContentType())
	recorder := httptest.NewRecorder()
	handler.ServeHTTP(recorder, request)

	if recorder.Code != http.StatusRequestEntityTooLarge {
		t.Fatalf("status = %d, want 413: %s", recorder.Code, recorder.Body.String())
	}
	if called {
		t.Fatal("operation called for oversized declared asset")
	}
	assertDirEmpty(t, tempDir)
}

func TestDocumentDescriptorPathsUsePortableBundleRules(t *testing.T) {
	for _, value := range []string{
		"CON.txt", "folder/aux", "folder/trailing.", "folder/trailing ",
	} {
		t.Run(value, func(t *testing.T) {
			if err := validateLogicalPath(value); err == nil {
				t.Fatalf("path %q was accepted", value)
			}
		})
	}
	if err := validateLogicalPath("guides/getting-started.md"); err != nil {
		t.Fatal(err)
	}
}

func TestDocumentMultipartRejectsConflictingPageLimitAliases(t *testing.T) {
	called := false
	operations := &stubOperations{uploadDocument: func(
		context.Context, DocumentUpload,
	) (UploadResult, error) {
		called = true
		return UploadResult{}, nil
	}}
	handler := newTestHandler(t, operations, Options{})
	server := httptest.NewServer(handler)
	t.Cleanup(server.Close)
	_, err := newTestClient(t, server.URL).UploadDocumentBundle(
		context.Background(), DocumentUpload{
			Metadata: DocumentMetadata{Name: "plan.md", MaxSize: 10, MaxPageSize: 11}, //nolint:staticcheck // Verify conflicting legacy and current limits are rejected.
			Document: strings.NewReader("body"),
		},
	)
	var problem *ProblemError
	if !errors.As(err, &problem) || problem.Problem.Status != http.StatusBadRequest {
		t.Fatalf("error = %v, want 400 problem", err)
	}
	if called {
		t.Fatal("operation called for conflicting aliases")
	}
}

func TestValidatePurgePreviewHandlesOptionalCreatedBefore(t *testing.T) {
	for _, test := range []struct {
		name    string
		request PurgePreviewRequest
		wantErr bool
	}{
		{
			name: "slug only",
			request: PurgePreviewRequest{
				Source: "manifest", Slug: "old-*",
			},
		},
		{
			name: "missing filter",
			request: PurgePreviewRequest{
				Source: "manifest",
			},
			wantErr: true,
		},
		{
			name: "invalid slug",
			request: PurgePreviewRequest{
				Source: "manifest", All: true, Slug: "[",
			},
			wantErr: true,
		},
	} {
		t.Run(test.name, func(t *testing.T) {
			err := validatePurgePreview(test.request)
			if (err != nil) != test.wantErr {
				t.Fatalf("error = %v, wantErr %t", err, test.wantErr)
			}
		})
	}
}

func TestBearerAuthRejectsBeforeReadingBody(t *testing.T) {
	handler := newTestHandler(t, &stubOperations{}, Options{})
	body := &recordingBody{Reader: strings.NewReader("secret body")}
	request := httptest.NewRequest(
		http.MethodPost,
		"/api/v1/uploads/documents",
		body,
	)
	request.Body = body
	recorder := httptest.NewRecorder()
	handler.ServeHTTP(recorder, request)

	if recorder.Code != http.StatusUnauthorized {
		t.Fatalf("status = %d, want 401", recorder.Code)
	}
	if body.reads != 0 {
		t.Fatalf("unauthorized request body read %d times", body.reads)
	}
	if got := recorder.Header().Get("WWW-Authenticate"); got != "Bearer" {
		t.Fatalf("WWW-Authenticate = %q, want Bearer", got)
	}
	problem := decodeProblem(t, recorder)
	if problem.Code != "unauthorized" || problem.RequestID == "" {
		t.Fatalf("unexpected problem: %+v", problem)
	}
}

func TestRESTBearerAuthAcceptsValidCredentials(t *testing.T) {
	called := false
	operations := &stubOperations{
		capabilities: func(context.Context) (Capabilities, error) {
			called = true
			return Capabilities{
				APIVersion:     "v1",
				ServerVersion:  "test",
				Operations:     []string{},
				UploadFormats:  []CapabilitiesUploadFormats{},
				Limits:         UploadLimits{},
				MarkerVersions: []int{},
			}, nil
		},
	}
	handler := newTestHandler(t, operations, Options{})
	request := authorizedRequest(
		http.MethodGet, "/api/v1/capabilities", nil,
	)
	recorder := httptest.NewRecorder()
	handler.ServeHTTP(recorder, request)
	if recorder.Code != http.StatusOK {
		t.Fatalf("status = %d, want 200: %s", recorder.Code, recorder.Body)
	}
	if !called {
		t.Fatal("valid bearer token did not reach REST operation")
	}
}

func TestBearerAuthLogsSafeRejectionReasons(t *testing.T) {
	const (
		bodySentinel   = "private-upload-body-sentinel"
		pathSentinel   = "private-path-sentinel"
		headerSentinel = "private-header-sentinel"
	)
	tests := []struct {
		name   string
		values []string
		reason authFailureReason
	}{
		{name: "missing", reason: authMissing},
		{
			name: "duplicate",
			values: []string{
				"Bearer " + testToken,
				"Bearer " + headerSentinel,
			},
			reason: authDuplicate,
		},
		{
			name:   "wrong scheme",
			values: []string{"Basic " + headerSentinel},
			reason: authWrongScheme,
		},
		{
			name:   "malformed",
			values: []string{"Bearer  " + headerSentinel},
			reason: authMalformed,
		},
		{
			name:   "mismatch",
			values: []string{"Bearer " + headerSentinel},
			reason: authTokenMismatch,
		},
	}
	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			var logs bytes.Buffer
			logger := slog.New(slog.NewTextHandler(&logs, &slog.HandlerOptions{
				Level: slog.LevelDebug,
			}))
			handler := newTestHandler(t, &stubOperations{}, Options{
				Logger: logger,
			})
			body := &recordingBody{Reader: strings.NewReader(bodySentinel)}
			request := httptest.NewRequest(
				http.MethodPost,
				"/api/v1/uploads/documents?source="+pathSentinel,
				body,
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
			if body.reads != 0 {
				t.Fatalf("unauthorized body read %d times", body.reads)
			}
			output := logs.String()
			if !strings.Contains(output, "reason="+string(test.reason)) {
				t.Fatalf("logs do not contain reason %q: %s", test.reason, output)
			}
			for _, sentinel := range []string{
				testToken, headerSentinel, bodySentinel, pathSentinel,
				"Authorization",
			} {
				if strings.Contains(output, sentinel) {
					t.Fatalf("logs contain sensitive sentinel %q: %s",
						sentinel, output)
				}
			}
			problem := decodeProblem(t, recorder)
			if problem.Code != "unauthorized" ||
				strings.Contains(recorder.Body.String(), headerSentinel) {
				t.Fatalf("unexpected problem: %+v", problem)
			}
		})
	}
}

func TestBearerAuthRejectsDuplicateAndMalformedValues(t *testing.T) {
	handler := newTestHandler(t, &stubOperations{}, Options{})
	tests := []struct {
		name   string
		values []string
	}{
		{name: "wrong scheme", values: []string{"Basic abc"}},
		{name: "extra whitespace", values: []string{"Bearer  abc"}},
		{name: "wrong token", values: []string{"Bearer wrong"}},
		{name: "duplicate", values: []string{"Bearer " + testToken, "Bearer " + testToken}},
	}
	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			request := httptest.NewRequest(
				http.MethodGet,
				"/api/v1/capabilities",
				nil,
			)
			for _, value := range test.values {
				request.Header.Add("Authorization", value)
			}
			recorder := httptest.NewRecorder()
			handler.ServeHTTP(recorder, request)
			if recorder.Code != http.StatusUnauthorized {
				t.Fatalf("status = %d, want 401", recorder.Code)
			}
		})
	}
}

func TestRequestIDIsServerGenerated(t *testing.T) {
	handler := newTestHandler(t, &stubOperations{}, Options{})
	for _, incoming := range []string{
		"agent.request-42_ok",
		"bad request id",
		strings.Repeat("a", 65),
	} {
		request := authorizedRequest(
			http.MethodGet,
			"/api/v1/capabilities",
			nil,
		)
		request.Header.Set(requestIDHeader, incoming)
		recorder := httptest.NewRecorder()
		handler.ServeHTTP(recorder, request)
		got := recorder.Header().Get(requestIDHeader)
		if got == "" {
			t.Fatal("response request ID is empty")
		}
		if got == incoming {
			t.Fatalf("response reflected client request ID %q", incoming)
		}
	}
}

func TestUnknownErrorsAreRedacted(t *testing.T) {
	operations := &stubOperations{
		capabilitiesErr: errors.New("s3 secret response and /private/path"),
	}
	handler := newTestHandler(t, operations, Options{})
	request := authorizedRequest(
		http.MethodGet,
		"/api/v1/capabilities",
		nil,
	)
	recorder := httptest.NewRecorder()
	handler.ServeHTTP(recorder, request)

	problem := decodeProblem(t, recorder)
	if problem.Code != "internal_server_error" {
		t.Fatalf("problem code = %q", problem.Code)
	}
	if strings.Contains(recorder.Body.String(), "secret") ||
		strings.Contains(recorder.Body.String(), "/private") {
		t.Fatalf("internal detail leaked: %s", recorder.Body.String())
	}
}

func TestTypedClientStreamsDocumentAndCleansTempFile(t *testing.T) {
	tempDir := t.TempDir()
	operations := &stubOperations{}
	operations.uploadDocument = func(
		_ context.Context,
		request DocumentUpload,
	) (UploadResult, error) {
		spooled, err := os.ReadDir(tempDir)
		if err != nil || len(spooled) != 1 {
			t.Fatalf("spooled files = %v, error = %v", spooled, err)
		}
		info, err := spooled[0].Info()
		if err != nil {
			t.Fatal(err)
		}
		if runtime.GOOS != "windows" && info.Mode().Perm() != 0o600 {
			t.Fatalf("temp mode = %o, want 600", info.Mode().Perm())
		}
		body, err := io.ReadAll(request.Document)
		if err != nil {
			t.Fatal(err)
		}
		if request.Metadata.Name != "plan.md" || string(body) != "# Plan\n" {
			t.Fatalf("unexpected upload: %+v %q", request.Metadata, body)
		}
		return UploadResult{
			ID:       "upload-id",
			Kind:     "document",
			URL:      "https://example.test/upload-id/plan.html",
			Warnings: []string{},
			Files:    []FileResult{},
		}, nil
	}
	handler := newTestHandler(t, operations, Options{TempDir: tempDir})
	server := httptest.NewServer(handler)
	t.Cleanup(server.Close)
	client := newTestClient(t, server.URL)

	result, err := client.UploadDocument(
		context.Background(),
		DocumentMetadata{Name: "plan.md", Format: "md"},
		strings.NewReader("# Plan\n"),
	)
	if err != nil {
		t.Fatal(err)
	}
	if result.ID != "upload-id" {
		t.Fatalf("upload ID = %q", result.ID)
	}
	assertDirEmpty(t, tempDir)
}

func TestTypedClientStreamsDocumentUpdateAndCleansTempFile(t *testing.T) {
	tempDir := t.TempDir()
	operations := &stubOperations{}
	operations.updateDocument = func(
		_ context.Context, request UpdateDocumentUpload,
	) (UpdateDocumentResult, error) {
		body, err := io.ReadAll(request.Document)
		if err != nil {
			t.Fatal(err)
		}
		if request.Metadata.Target != "old-id" || string(body) != "# Revised\n" {
			t.Fatalf("unexpected update: %+v %q", request.Metadata, body)
		}
		return UpdateDocumentResult{
			ID: "new-id", Kind: "document",
			URL:      "https://example.test/new-id/plan.html",
			Revision: 2, LatestRevision: 2,
			Warnings: []string{}, Files: []FileResult{},
			PreviousURL: "https://example.test/old-id/plan.html",
		}, nil
	}
	handler := newTestHandler(t, operations, Options{TempDir: tempDir})
	server := httptest.NewServer(handler)
	t.Cleanup(server.Close)
	client := newTestClient(t, server.URL)

	result, err := client.UpdateDocument(context.Background(),
		UpdateDocumentMetadata{Target: "old-id", Name: "plan.md"},
		strings.NewReader("# Revised\n"))
	if err != nil {
		t.Fatal(err)
	}
	if result.ID != "new-id" || result.Revision != 2 ||
		result.PreviousURL == "" {
		t.Fatalf("update result = %+v", result)
	}
	assertDirEmpty(t, tempDir)
}

func TestUpdateDocumentMetadataValidationRejectsBeforeOperation(t *testing.T) {
	for _, test := range []struct {
		name     string
		metadata UpdateDocumentMetadata
	}{
		{"long name", UpdateDocumentMetadata{
			Target: "old-id", Name: strings.Repeat("a", 256),
		}},
		{"negative max size", UpdateDocumentMetadata{
			Target: "old-id", MaxSize: -1, //nolint:staticcheck // Verify validation of the legacy limit.
		}},
	} {
		t.Run(test.name, func(t *testing.T) {
			tempDir := t.TempDir()
			called := false
			operations := &stubOperations{updateDocument: func(
				context.Context, UpdateDocumentUpload,
			) (UpdateDocumentResult, error) {
				called = true
				return UpdateDocumentResult{}, nil
			}}
			server := httptest.NewServer(newTestHandler(t, operations,
				Options{TempDir: tempDir}))
			t.Cleanup(server.Close)
			_, err := newTestClient(t, server.URL).UpdateDocument(
				context.Background(), test.metadata, strings.NewReader("body"),
			)
			var problem *ProblemError
			if !errors.As(err, &problem) || problem.Problem.Status != http.StatusBadRequest {
				t.Fatalf("error = %v, want 400 problem", err)
			}
			if called {
				t.Fatal("operation called for invalid update metadata")
			}
			assertDirEmpty(t, tempDir)
		})
	}
}

func TestTypedClientAllowsUnnamedStdinDocument(t *testing.T) {
	operations := &stubOperations{}
	operations.uploadDocument = func(
		_ context.Context, request DocumentUpload,
	) (UploadResult, error) {
		if request.Metadata.Name != "" {
			t.Fatalf("name = %q, want empty stdin name", request.Metadata.Name)
		}
		return UploadResult{
			ID: "upload-id", Kind: UploadResultKind("document"),
			URL:      "https://example.test/upload-id/plan.html",
			Warnings: []string{}, Files: []FileResult{},
		}, nil
	}
	handler := newTestHandler(t, operations, Options{})
	server := httptest.NewServer(handler)
	t.Cleanup(server.Close)
	client := newTestClient(t, server.URL)
	if _, err := client.UploadDocument(
		context.Background(), DocumentMetadata{}, strings.NewReader("# Plan\n"),
	); err != nil {
		t.Fatal(err)
	}
}

func TestDocumentMetadataNameLimit(t *testing.T) {
	if err := validateDocumentMetadata(DocumentMetadata{
		Name: strings.Repeat("a", 256),
	}); err == nil {
		t.Fatal("256-character document name was accepted")
	}
	if err := validateDocumentMetadata(DocumentMetadata{}); err != nil {
		t.Fatalf("empty stdin document name was rejected: %v", err)
	}
}

func TestDocumentClientLimitRejectsBeforeOperation(t *testing.T) {
	tempDir := t.TempDir()
	called := false
	operations := &stubOperations{
		uploadDocument: func(
			context.Context,
			DocumentUpload,
		) (UploadResult, error) {
			called = true
			return UploadResult{}, nil
		},
	}
	handler := newTestHandler(t, operations, Options{
		TempDir:          tempDir,
		MaxDocumentBytes: 64,
	})
	server := httptest.NewServer(handler)
	t.Cleanup(server.Close)
	client := newTestClient(t, server.URL)

	_, err := client.UploadDocument(
		context.Background(),
		DocumentMetadata{Name: "plan.md", MaxSize: 3}, //nolint:staticcheck // Verify enforcement of the legacy limit.
		strings.NewReader("four"),
	)
	var problem *ProblemError
	if !errors.As(err, &problem) || problem.Problem.Status != 413 {
		t.Fatalf("error = %v, want 413 problem", err)
	}
	if called {
		t.Fatal("operation called for oversized document")
	}
	assertDirEmpty(t, tempDir)
}

func TestCollectionClientRejectsInputBeyondDeclaredSize(t *testing.T) {
	called := false
	operations := &stubOperations{
		uploadCollection: func(
			context.Context,
			CollectionUpload,
		) (UploadResult, error) {
			called = true
			return UploadResult{}, nil
		},
	}
	handler := newTestHandler(t, operations, Options{})
	server := httptest.NewServer(handler)
	t.Cleanup(server.Close)
	client := newTestClient(t, server.URL)

	_, err := client.UploadCollection(
		context.Background(),
		CollectionMetadata{},
		[]CollectionFile{{
			Name: "plan.md", Size: 3,
			Reader: strings.NewReader("four"),
		}},
	)
	if err == nil || !strings.Contains(err.Error(), "exceeds its declared size") {
		t.Fatalf("error = %v, want declared-size mismatch", err)
	}
	if called {
		t.Fatal("operation called for collection with extra input bytes")
	}
}

func TestCollectionRejectsDuplicateBasenamesAndCleansTempFiles(t *testing.T) {
	tempDir := t.TempDir()
	handler := newTestHandler(t, &stubOperations{}, Options{TempDir: tempDir})
	body := new(bytes.Buffer)
	writer := multipart.NewWriter(body)
	if err := writeMetadataPart(writer, CollectionMetadata{}); err != nil {
		t.Fatal(err)
	}
	for range 2 {
		header := make(textproto.MIMEHeader)
		header.Set("Content-Disposition", `form-data; name="files"; filename="same.txt"`)
		part, err := writer.CreatePart(header)
		if err != nil {
			t.Fatal(err)
		}
		_, _ = io.WriteString(part, "content")
	}
	if err := writer.Close(); err != nil {
		t.Fatal(err)
	}
	request := authorizedRequest(
		http.MethodPost,
		"/api/v1/uploads/collections",
		body,
	)
	request.Header.Set("Content-Type", writer.FormDataContentType())
	recorder := httptest.NewRecorder()
	handler.ServeHTTP(recorder, request)

	if recorder.Code != http.StatusBadRequest {
		t.Fatalf("status = %d, want 400: %s", recorder.Code, recorder.Body.String())
	}
	assertDirEmpty(t, tempDir)
}

func TestTypedClientStreamsDownload(t *testing.T) {
	operations := &stubOperations{
		getUpload: func(
			_ context.Context,
			request GetUploadRequest,
		) (Download, error) {
			if request.URLOrKey != "upload-id" || !request.Source ||
				request.Page != "guides/start.md" || request.Asset != "" {
				t.Fatalf("unexpected get request: %+v", request)
			}
			return Download{
				Body:        io.NopCloser(strings.NewReader("download body")),
				Key:         "prefix/upload-id/plan.html",
				Filename:    "plan.html",
				ContentType: "text/html; charset=utf-8",
			}, nil
		},
	}
	handler := newTestHandler(t, operations, Options{})
	server := httptest.NewServer(handler)
	t.Cleanup(server.Close)
	client := newTestClient(t, server.URL)

	download, err := client.GetUpload(
		context.Background(),
		GetUploadRequest{
			URLOrKey: "upload-id", Source: true, Page: "guides/start.md",
		},
	)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = download.Body.Close() }()
	body, err := io.ReadAll(download.Body)
	if err != nil {
		t.Fatal(err)
	}
	if string(body) != "download body" || download.Filename != "plan.html" ||
		download.ContentType != "text/html; charset=utf-8" {
		t.Fatalf("unexpected download: %+v %q", download, body)
	}
}

func TestOriginGuard(t *testing.T) {
	guard, err := NewOriginGuard([]string{"https://agent.example"})
	if err != nil {
		t.Fatal(err)
	}
	handler := requestIDMiddleware(guard.Wrap(http.HandlerFunc(
		func(w http.ResponseWriter, _ *http.Request) {
			w.WriteHeader(http.StatusNoContent)
		},
	)))
	for _, test := range []struct {
		name   string
		origin string
		status int
	}{
		{name: "absent", status: http.StatusNoContent},
		{name: "allowed", origin: "https://agent.example", status: http.StatusNoContent},
		{name: "not allowed", origin: "https://other.example", status: http.StatusForbidden},
		{name: "malformed", origin: "https://agent.example/path", status: http.StatusForbidden},
	} {
		t.Run(test.name, func(t *testing.T) {
			request := httptest.NewRequest(http.MethodPost, "/mcp", nil)
			if test.origin != "" {
				request.Header.Set("Origin", test.origin)
			}
			recorder := httptest.NewRecorder()
			handler.ServeHTTP(recorder, request)
			if recorder.Code != test.status {
				t.Fatalf("status = %d, want %d", recorder.Code, test.status)
			}
		})
	}
}

func TestBearerAuthWrapWithOptionsChallenge(t *testing.T) {
	auth, err := NewBearerAuth(testToken)
	if err != nil {
		t.Fatal(err)
	}
	const challenge = `Bearer resource_metadata="https://plans.example.com/.well-known/oauth-protected-resource/mcp"`
	handler := requestIDMiddleware(auth.WrapWithOptions(
		http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
			w.WriteHeader(http.StatusOK)
		}),
		AuthWrapOptions{Challenge: challenge},
	))
	recorder := httptest.NewRecorder()
	handler.ServeHTTP(recorder, httptest.NewRequest(http.MethodPost, "/mcp", nil))
	if recorder.Code != http.StatusUnauthorized {
		t.Fatalf("status = %d, want 401", recorder.Code)
	}
	if got := recorder.Header().Get("WWW-Authenticate"); got != challenge {
		t.Fatalf("WWW-Authenticate = %q, want %q", got, challenge)
	}
	problem := decodeProblem(t, recorder)
	if problem.Detail != bearerUnauthorizedDetail {
		t.Fatalf("problem.Detail = %q, want %q", problem.Detail, bearerUnauthorizedDetail)
	}
}

func TestNewHeaderAuthValidation(t *testing.T) {
	for _, valid := range []string{
		"Remote-User",
		"remote-user",
		"X-Forwarded-User",
		"X_Custom.Auth!Header~1",
	} {
		auth, err := NewHeaderAuth(valid)
		if err != nil {
			t.Fatalf("NewHeaderAuth(%q) error = %v", valid, err)
		}
		if auth.headerName != textproto.CanonicalMIMEHeaderKey(valid) {
			t.Fatalf("headerName = %q, want %q",
				auth.headerName, textproto.CanonicalMIMEHeaderKey(valid))
		}
	}
	for _, invalid := range []string{
		"",
		"Remote User",
		"Remote\tUser",
		"Remote\nUser",
		"Remote:User",
		"Remote/User",
		"Remote(User)",
		" Remote-User",
		"Remote-User ",
		"X-\x7f-User",
		"X-Üser",
	} {
		if _, err := NewHeaderAuth(invalid); err == nil {
			t.Errorf("NewHeaderAuth(%q) succeeded, want error", invalid)
		}
	}
}

func TestHeaderAuthRejectsInvalidAndLogsSafely(t *testing.T) {
	const (
		headerSentinel = "private-user-sentinel"
		bodySentinel   = "private-body-sentinel"
	)
	auth, err := NewHeaderAuth("x-forwarded-user")
	if err != nil {
		t.Fatal(err)
	}
	tests := []struct {
		name   string
		values []string
		reason authFailureReason
	}{
		{name: "missing", reason: authMissing},
		{
			name:   "duplicate",
			values: []string{"alice", headerSentinel},
			reason: authDuplicate,
		},
		{name: "empty", values: []string{""}, reason: authMalformed},
		{name: "leading space", values: []string{" " + headerSentinel}, reason: authMalformed},
		{name: "trailing space", values: []string{headerSentinel + " "}, reason: authMalformed},
		{name: "embedded space", values: []string{"alice " + headerSentinel}, reason: authMalformed},
		{name: "embedded tab", values: []string{"alice\t" + headerSentinel}, reason: authMalformed},
		{name: "control char 0x00", values: []string{"alice\x00" + headerSentinel}, reason: authMalformed},
		{name: "control char 0x1f", values: []string{"alice\x1f" + headerSentinel}, reason: authMalformed},
		{name: "control char 0x7f", values: []string{"alice\x7f" + headerSentinel}, reason: authMalformed},
		{name: "unicode control char 0x009f", values: []string{"alice\u009f" + headerSentinel}, reason: authMalformed},
		{name: "invalid utf8", values: []string{"alice\xff" + headerSentinel}, reason: authMalformed},
	}
	const challenge = `Bearer resource_metadata="https://plans.example.com/.well-known/oauth-protected-resource"`
	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			var logs bytes.Buffer
			logger := slog.New(slog.NewTextHandler(&logs, &slog.HandlerOptions{
				Level: slog.LevelDebug,
			}))
			downstream := false
			handler := requestIDMiddleware(auth.WrapWithOptions(
				http.HandlerFunc(func(http.ResponseWriter, *http.Request) {
					downstream = true
				}),
				AuthWrapOptions{
					Logger:    logger,
					Transport: "mcp",
					Challenge: challenge,
				},
			))
			body := &recordingBody{Reader: strings.NewReader(bodySentinel)}
			request := httptest.NewRequest(http.MethodPost, "/mcp", body)
			request.Body = body
			for _, value := range test.values {
				request.Header.Add("X-Forwarded-User", value)
			}
			recorder := httptest.NewRecorder()
			handler.ServeHTTP(recorder, request)

			if recorder.Code != http.StatusUnauthorized {
				t.Fatalf("status = %d, want 401", recorder.Code)
			}
			if downstream || body.reads != 0 {
				t.Fatalf("downstream = %t, body.reads = %d", downstream, body.reads)
			}
			if got := recorder.Header().Get("WWW-Authenticate"); got != challenge {
				t.Fatalf("WWW-Authenticate = %q, want %q", got, challenge)
			}
			problem := decodeProblem(t, recorder)
			if problem.Code != "unauthorized" ||
				problem.Title != "Unauthorized" ||
				problem.Detail != headerUnauthorizedDetail ||
				problem.RequestID == "" {
				t.Fatalf("unexpected problem: %+v", problem)
			}
			if strings.Contains(recorder.Body.String(), headerSentinel) {
				t.Fatalf("response leaked header value: %s", recorder.Body.String())
			}
			output := logs.String()
			if !strings.Contains(output, "reason="+string(test.reason)) {
				t.Fatalf("logs missing reason %q: %s", test.reason, output)
			}
			if strings.Contains(output, headerSentinel) ||
				strings.Contains(output, bodySentinel) ||
				strings.Contains(output, "X-Forwarded-User") {
				t.Fatalf("logs leaked sensitive value: %s", output)
			}
		})
	}
}

func TestHeaderAuthAcceptsAndAttachesContextUser(t *testing.T) {
	if _, ok := AuthenticatedUser(context.Background()); ok {
		t.Fatal("empty context reported an authenticated user")
	}
	if _, ok := AuthenticatedUser(WithAuthenticatedUser(context.Background(), "")); ok {
		t.Fatal("blank context user reported as authenticated")
	}

	auth, err := NewHeaderAuth("remote-user")
	if err != nil {
		t.Fatal(err)
	}
	for _, user := range []string{"alice", "alice@example.com", "josé"} {
		t.Run(user, func(t *testing.T) {
			var gotUser string
			var gotOK bool
			handler := requestIDMiddleware(auth.Wrap(http.HandlerFunc(
				func(w http.ResponseWriter, r *http.Request) {
					gotUser, gotOK = AuthenticatedUser(r.Context())
					w.WriteHeader(http.StatusNoContent)
				},
			)))
			request := httptest.NewRequest(http.MethodGet, "/api/v1/capabilities", nil)
			request.Header.Set("Remote-User", user)
			recorder := httptest.NewRecorder()
			handler.ServeHTTP(recorder, request)
			if recorder.Code != http.StatusNoContent {
				t.Fatalf("status = %d, want 204", recorder.Code)
			}
			if !gotOK || gotUser != user {
				t.Fatalf("AuthenticatedUser = (%q, %t), want (%q, true)", gotUser, gotOK, user)
			}
		})
	}
}

func TestNewServerAuthOptions(t *testing.T) {
	auth, err := NewHeaderAuth("Remote-User")
	if err != nil {
		t.Fatal(err)
	}
	if _, err := NewServer(&stubOperations{}, Options{
		Token: testToken,
		Auth:  auth,
	}); err == nil {
		t.Fatal("NewServer accepted both Token and Auth")
	}
	if _, err := NewServer(&stubOperations{}, Options{}); err == nil {
		t.Fatal("NewServer accepted neither Token nor Auth")
	}
	var typedNilHeader *HeaderAuth
	if _, err := NewServer(&stubOperations{}, Options{Auth: typedNilHeader}); err == nil {
		t.Fatal("NewServer accepted typed-nil *HeaderAuth")
	}
	var typedNilBearer *BearerAuth
	if _, err := NewServer(&stubOperations{}, Options{Auth: typedNilBearer, Token: testToken}); err == nil {
		t.Fatal("NewServer accepted typed-nil *BearerAuth with Token")
	}

	// Nil receiver guards never panic if invoked directly.
	nilRec := httptest.NewRecorder()
	typedNilHeader.Wrap(http.NotFoundHandler()).ServeHTTP(
		nilRec, httptest.NewRequest(http.MethodGet, "/api/v1/capabilities", nil),
	)
	if nilRec.Code != http.StatusUnauthorized {
		t.Fatalf("typedNilHeader status = %d, want 401", nilRec.Code)
	}

	var gotUser string
	operations := &stubOperations{
		capabilities: func(ctx context.Context) (Capabilities, error) {
			gotUser, _ = AuthenticatedUser(ctx)
			return Capabilities{
				APIVersion:     "v1",
				ServerVersion:  "test",
				Operations:     []string{},
				UploadFormats:  []CapabilitiesUploadFormats{},
				Limits:         UploadLimits{},
				MarkerVersions: []int{},
			}, nil
		},
	}
	handler, err := NewHandler(operations, Options{Auth: auth})
	if err != nil {
		t.Fatal(err)
	}

	// Public routes stay unauthenticated.
	rec := httptest.NewRecorder()
	handler.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/healthz", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("GET /healthz = %d, want 200", rec.Code)
	}

	// API route without header returns 401 with plain Bearer challenge.
	rec = httptest.NewRecorder()
	handler.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/v1/capabilities", nil))
	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("unauthenticated /api/v1/capabilities = %d, want 401", rec.Code)
	}
	if got := rec.Header().Get("WWW-Authenticate"); got != "Bearer" {
		t.Fatalf("WWW-Authenticate = %q, want Bearer", got)
	}
	if problem := decodeProblem(t, rec); problem.Detail != headerUnauthorizedDetail {
		t.Fatalf("problem.Detail = %q, want %q", problem.Detail, headerUnauthorizedDetail)
	}

	// API route with Remote-User succeeds and propagates user into operation context.
	req := httptest.NewRequest(http.MethodGet, "/api/v1/capabilities", nil)
	req.Header.Set("Remote-User", "alice")
	rec = httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("authenticated /api/v1/capabilities = %d, want 200: %s",
			rec.Code, rec.Body.String())
	}
	if got := rec.Header().Get("Cache-Control"); got != "no-store" {
		t.Fatalf("/api/v1/capabilities Cache-Control = %q, want no-store", got)
	}
	if gotUser != "alice" {
		t.Fatalf("operation AuthenticatedUser = %q, want alice", gotUser)
	}

	// Protected GET /api/v1/uploads returns Cache-Control: no-store in header mode.
	uploadsReq := httptest.NewRequest(http.MethodGet, "/api/v1/uploads", nil)
	uploadsReq.Header.Set("Remote-User", "alice")
	uploadsRec := httptest.NewRecorder()
	handler.ServeHTTP(uploadsRec, uploadsReq)
	if uploadsRec.Code != http.StatusOK {
		t.Fatalf("authenticated /api/v1/uploads = %d, want 200: %s",
			uploadsRec.Code, uploadsRec.Body.String())
	}
	if got := uploadsRec.Header().Get("Cache-Control"); got != "no-store" {
		t.Fatalf("/api/v1/uploads Cache-Control = %q, want no-store", got)
	}
}

func TestHeaderAuthRejectsCrossOriginWritesAndAllowsMCPWhenConfigured(t *testing.T) {
	auth, err := NewHeaderAuth("Remote-User")
	if err != nil {
		t.Fatal(err)
	}

	var opCalls int
	operations := &stubOperations{
		uploadDocument: func(context.Context, DocumentUpload) (UploadResult, error) {
			opCalls++
			return UploadResult{
				ID: "doc", Kind: "document", URL: "https://example/doc",
				Key: "doc/plan.html", Bucket: "plans", ContentType: "text/html",
				Warnings: []string{},
			}, nil
		},
	}
	handler, err := NewHandler(operations, Options{Auth: auth})
	if err != nil {
		t.Fatal(err)
	}

	rejectCases := []struct {
		name         string
		secFetchSite []string
		origins      []string
		host         string
		proto        string
	}{
		{
			name:         "cross-site Sec-Fetch-Site",
			secFetchSite: []string{"cross-site"},
			origins:      []string{"https://evil.example"},
			host:         "api.example.com",
		},
		{
			name:         "same-site sibling origin",
			secFetchSite: []string{"same-site"},
			origins:      []string{"https://plans.example.com"},
			host:         "api.example.com",
		},
		{
			name:         "null Origin",
			secFetchSite: []string{"same-origin"},
			origins:      []string{"null"},
			host:         "api.example.com",
		},
		{
			name:    "mismatched Origin without Sec-Fetch-Site",
			origins: []string{"https://plans.example.com"},
			host:    "api.example.com",
		},
		{
			name:         "mismatched Origin even with Sec-Fetch-Site same-origin",
			secFetchSite: []string{"same-origin"},
			origins:      []string{"https://plans.example.com"},
			host:         "api.example.com",
		},
		{
			name:         "duplicate Sec-Fetch-Site",
			secFetchSite: []string{"same-origin", "cross-site"},
			origins:      []string{"https://api.example.com"},
			host:         "api.example.com",
		},
		{
			name:    "duplicate Origin",
			origins: []string{"https://api.example.com", "https://evil.example"},
			host:    "api.example.com",
		},
		{
			name:    "http Origin for https forwarded request",
			origins: []string{"http://api.example.com"},
			host:    "api.example.com",
			proto:   "https",
		},
		{
			name:    "https Origin for direct http target",
			origins: []string{"https://api.example.com"},
			host:    "api.example.com",
		},
		{
			name:    "https Origin for explicit http forwarded target",
			origins: []string{"https://api.example.com"},
			host:    "api.example.com",
			proto:   "http",
		},
		{
			name:    "invalid X-Forwarded-Proto with Origin",
			origins: []string{"https://api.example.com"},
			host:    "api.example.com",
			proto:   "ftp",
		},
		{
			name:         "empty Sec-Fetch-Site",
			secFetchSite: []string{""},
			host:         "api.example.com",
		},
	}

	for _, tc := range rejectCases {
		for _, target := range []struct {
			label       string
			path        string
			contentType string
			body        string
		}{
			{"multipart", "/api/v1/uploads/documents", "multipart/form-data; boundary=abc", "--abc--\r\n"},
			{"json", "/api/v1/sync", "application/json", `{}`},
		} {
			t.Run(tc.name+"/"+target.label, func(t *testing.T) {
				opCalls = 0
				body := &recordingBody{Reader: strings.NewReader(target.body)}
				req := httptest.NewRequest(http.MethodPost, target.path, body)
				req.Body = body
				req.Host = tc.host
				req.Header.Set("Remote-User", "alice")
				req.Header.Set("Content-Type", target.contentType)
				for _, sfs := range tc.secFetchSite {
					req.Header.Add("Sec-Fetch-Site", sfs)
				}
				for _, o := range tc.origins {
					req.Header.Add("Origin", o)
				}
				if tc.proto != "" {
					req.Header.Set("X-Forwarded-Proto", tc.proto)
				}
				rec := httptest.NewRecorder()
				handler.ServeHTTP(rec, req)
				if rec.Code != http.StatusForbidden {
					t.Fatalf("status = %d, want 403 (%s)", rec.Code, rec.Body.String())
				}
				if rec.Header().Get("Cache-Control") != "no-store" {
					t.Fatalf("Cache-Control = %q, want no-store", rec.Header().Get("Cache-Control"))
				}
				if body.reads != 0 || opCalls != 0 {
					t.Fatalf("body reads = %d, opCalls = %d, want 0 before body read", body.reads, opCalls)
				}
				problem := decodeProblem(t, rec)
				if problem.Code != "origin_forbidden" || problem.Detail != headerCrossOriginDetail {
					t.Fatalf("problem = %+v", problem)
				}
			})
		}
	}

	// Same-origin browser POST and non-browser POST without Origin/Sec-Fetch-Site succeed.
	for _, allow := range []struct {
		name         string
		secFetchSite string
		origin       string
		proto        string
	}{
		{"same-origin https browser", "same-origin", "https://api.example.com", "https"},
		{"same-origin http browser", "", "http://api.example.com", ""},
		{"Sec-Fetch-Site none", "none", "", ""},
		{"non-browser client", "", "", ""},
	} {
		t.Run("allowed/"+allow.name, func(t *testing.T) {
			req := httptest.NewRequest(http.MethodPost, "/api/v1/sync", strings.NewReader(`{"dry_run":true}`))
			req.Host = "api.example.com"
			req.Header.Set("Remote-User", "alice")
			req.Header.Set("Content-Type", "application/json")
			if allow.secFetchSite != "" {
				req.Header.Set("Sec-Fetch-Site", allow.secFetchSite)
			}
			if allow.origin != "" {
				req.Header.Set("Origin", allow.origin)
			}
			if allow.proto != "" {
				req.Header.Set("X-Forwarded-Proto", allow.proto)
			}
			rec := httptest.NewRecorder()
			handler.ServeHTTP(rec, req)
			if rec.Code != http.StatusOK {
				t.Fatalf("status = %d, want 200: %s", rec.Code, rec.Body.String())
			}
			if rec.Header().Get("Cache-Control") != "no-store" {
				t.Fatalf("Cache-Control = %q, want no-store", rec.Header().Get("Cache-Control"))
			}
		})
	}

	// AllowCrossOriginRequests permits cross-origin writes on wrapped routes
	// and preserves no-store even when downstream overwrites Cache-Control (e.g. MCP SSE).
	mcpCalled := false
	mcpHandler := auth.WrapWithOptions(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		mcpCalled = true
		w.Header().Set("Cache-Control", "no-cache, no-transform")
		w.WriteHeader(http.StatusOK)
		if flusher, ok := w.(http.Flusher); ok {
			flusher.Flush()
		}
	}), AuthWrapOptions{AllowCrossOriginRequests: true})
	mcpReq := httptest.NewRequest(http.MethodPost, "/mcp", strings.NewReader("{}"))
	mcpReq.Host = "api.example.com"
	mcpReq.Header.Set("Remote-User", "alice")
	mcpReq.Header.Set("Origin", "https://claude.ai")
	mcpReq.Header.Set("Sec-Fetch-Site", "cross-site")
	mcpRec := httptest.NewRecorder()
	mcpHandler.ServeHTTP(mcpRec, mcpReq)
	if mcpRec.Code != http.StatusOK || !mcpCalled {
		t.Fatalf("MCP cross-origin status = %d, called = %t", mcpRec.Code, mcpCalled)
	}
	if got := mcpRec.Header().Get("Cache-Control"); got != "no-store, no-cache, no-transform" {
		t.Fatalf("SSE Cache-Control = %q, want no-store, no-cache, no-transform", got)
	}
}

func TestUnknownJSONFieldsAreRejected(t *testing.T) {
	const sentinel = "private-validation-detail-sentinel"
	handler := newTestHandler(t, &stubOperations{}, Options{})
	request := authorizedRequest(
		http.MethodPost,
		"/api/v1/uploads/inspect",
		strings.NewReader(
			`{"url_or_key":"id","future":"`+sentinel+`"}`,
		),
	)
	request.Header.Set("Content-Type", "application/json")
	recorder := httptest.NewRecorder()
	handler.ServeHTTP(recorder, request)
	if recorder.Code != http.StatusBadRequest {
		t.Fatalf("status = %d, want 400", recorder.Code)
	}
	problem := decodeProblem(t, recorder)
	if problem.Detail != safeProblemDetail("invalid_request") ||
		strings.Contains(recorder.Body.String(), sentinel) {
		t.Fatalf("unsafe validation problem: %+v", problem)
	}
}

func TestProblemDetailsAreSanitizedAtResponseBoundary(t *testing.T) {
	const sentinel = "private-problem-detail-sentinel"
	err := NewProblemError(
		http.StatusBadRequest, "invalid_request", "Invalid request", sentinel,
	)
	if !strings.Contains(err.Error(), sentinel) {
		t.Fatalf("internal error lost diagnostic detail: %v", err)
	}
	problem := problemFromError(err)
	if problem.Detail != safeProblemDetail("invalid_request") ||
		strings.Contains(problem.Detail, sentinel) {
		t.Fatalf("problem detail was not sanitized: %+v", problem)
	}

	recorder := httptest.NewRecorder()
	request := httptest.NewRequest(http.MethodGet, "/", nil)
	requestIDMiddleware(http.HandlerFunc(func(
		w http.ResponseWriter, r *http.Request,
	) {
		writeProblem(w, r, Problem{
			Status: http.StatusBadRequest,
			Code:   "invalid_request",
			Title:  "Invalid request",
			Detail: sentinel,
		})
	})).ServeHTTP(recorder, request)
	if strings.Contains(recorder.Body.String(), sentinel) {
		t.Fatalf("direct problem response leaked detail: %s", recorder.Body)
	}

	forbiddenErr := NewProblemError(http.StatusForbidden, "forbidden", "Forbidden", sentinel)
	if forbiddenErr.Problem.Detail != safeProblemDetail("forbidden") ||
		strings.Contains(forbiddenErr.Problem.Detail, sentinel) {
		t.Fatalf("forbidden problem detail was not sanitized: %+v", forbiddenErr.Problem)
	}
	forbiddenRec := httptest.NewRecorder()
	requestIDMiddleware(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		writeProblem(w, r, Problem{
			Status: http.StatusForbidden,
			Code:   "forbidden",
			Title:  "Forbidden",
			Detail: sentinel,
		})
	})).ServeHTTP(forbiddenRec, request)
	if forbiddenRec.Code != http.StatusForbidden {
		t.Fatalf("forbidden status = %d, want 403", forbiddenRec.Code)
	}
	if strings.Contains(forbiddenRec.Body.String(), sentinel) {
		t.Fatalf("forbidden problem response leaked detail: %s", forbiddenRec.Body)
	}
}

func TestOptionsValidateUserRejectsBeforeReadingBody(t *testing.T) {
	if _, err := NewServer(&stubOperations{}, Options{
		Token:        testToken,
		ValidateUser: func(string) error { return nil },
	}); err == nil {
		t.Fatal("NewServer accepted ValidateUser with BearerAuth")
	}

	auth, err := NewHeaderAuth("Remote-User")
	if err != nil {
		t.Fatal(err)
	}
	const userSentinel = "untrusted-user-sentinel"
	var logs bytes.Buffer
	logger := slog.New(slog.NewTextHandler(&logs, &slog.HandlerOptions{
		Level: slog.LevelDebug,
	}))
	opCalls := 0
	handler, err := NewHandler(&stubOperations{
		capabilities: func(ctx context.Context) (Capabilities, error) {
			opCalls++
			user, ok := AuthenticatedUser(ctx)
			if !ok || user != "alice" {
				t.Errorf("AuthenticatedUser = (%q, %t), want alice", user, ok)
			}
			return Capabilities{
				APIVersion:     "v1",
				ServerVersion:  "test",
				Operations:     []string{},
				UploadFormats:  []CapabilitiesUploadFormats{},
				Limits:         UploadLimits{},
				MarkerVersions: []int{},
			}, nil
		},
		uploadDocument: func(context.Context, DocumentUpload) (UploadResult, error) {
			opCalls++
			return UploadResult{}, nil
		},
	}, Options{
		Auth:   auth,
		Logger: logger,
		ValidateUser: func(user string) error {
			if user != "alice" {
				return errors.New("rejected user: " + user)
			}
			return nil
		},
	})
	if err != nil {
		t.Fatal(err)
	}

	// Public endpoints stay accessible without or with invalid user headers.
	for _, publicPath := range []string{"/healthz", "/openapi.yaml"} {
		rec := httptest.NewRecorder()
		req := httptest.NewRequest(http.MethodGet, publicPath, nil)
		req.Header.Set("Remote-User", userSentinel)
		handler.ServeHTTP(rec, req)
		if rec.Code != http.StatusOK {
			t.Fatalf("GET %s = %d, want 200", publicPath, rec.Code)
		}
	}

	// Rejected username stops before reading multipart or JSON bodies.
	for _, tc := range []struct {
		name        string
		method      string
		path        string
		contentType string
		body        string
	}{
		{"capabilities", http.MethodGet, "/api/v1/capabilities", "", ""},
		{"multipart", http.MethodPost, "/api/v1/uploads/documents", "multipart/form-data; boundary=abc", "--abc--\r\n"},
		{"json", http.MethodPost, "/api/v1/sync", "application/json", `{}`},
	} {
		t.Run(tc.name, func(t *testing.T) {
			opCalls = 0
			body := &recordingBody{Reader: strings.NewReader(tc.body)}
			req := httptest.NewRequest(tc.method, tc.path, body)
			req.Body = body
			req.Header.Set("Remote-User", userSentinel)
			if tc.contentType != "" {
				req.Header.Set("Content-Type", tc.contentType)
			}
			rec := httptest.NewRecorder()
			handler.ServeHTTP(rec, req)

			if rec.Code != http.StatusForbidden {
				t.Fatalf("status = %d, want 403 (%s)", rec.Code, rec.Body.String())
			}
			if rec.Header().Get("Cache-Control") != "no-store" {
				t.Fatalf("Cache-Control = %q, want no-store", rec.Header().Get("Cache-Control"))
			}
			if body.reads != 0 || opCalls != 0 {
				t.Fatalf("body.reads = %d, opCalls = %d, want 0", body.reads, opCalls)
			}
			problem := decodeProblem(t, rec)
			if problem.Code != "forbidden" || problem.Detail != safeProblemDetail("forbidden") ||
				problem.RequestID == "" {
				t.Fatalf("unexpected problem: %+v", problem)
			}
			if strings.Contains(rec.Body.String(), userSentinel) {
				t.Fatalf("response reflected rejected username: %s", rec.Body.String())
			}
		})
	}

	if strings.Contains(logs.String(), userSentinel) {
		t.Fatalf("logs reflected rejected username: %s", logs.String())
	}
	if !strings.Contains(logs.String(), "reason=invalid_user") {
		t.Fatalf("logs missing invalid_user reason: %s", logs.String())
	}

	// Valid user succeeds.
	opCalls = 0
	okReq := httptest.NewRequest(http.MethodGet, "/api/v1/capabilities", nil)
	okReq.Header.Set("Remote-User", "alice")
	okRec := httptest.NewRecorder()
	handler.ServeHTTP(okRec, okReq)
	if okRec.Code != http.StatusOK || opCalls != 1 {
		t.Fatalf("valid user status=%d opCalls=%d", okRec.Code, opCalls)
	}
}

type recordingBody struct {
	io.Reader
	reads int
}

func (r *recordingBody) Read(buffer []byte) (int, error) {
	r.reads++
	return r.Reader.Read(buffer)
}

func (r *recordingBody) Close() error { return nil }

func newTestHandler(
	t *testing.T,
	operations Operations,
	options Options,
) http.Handler {
	t.Helper()
	options.Token = testToken
	handler, err := NewHandler(operations, options)
	if err != nil {
		t.Fatal(err)
	}
	return handler
}

func newTestClient(t *testing.T, baseURL string) *Client {
	t.Helper()
	client, err := NewClient(baseURL, testToken, nil)
	if err != nil {
		t.Fatal(err)
	}
	return client
}

func authorizedRequest(method, target string, body io.Reader) *http.Request {
	request := httptest.NewRequest(method, target, body)
	request.Header.Set("Authorization", "Bearer "+testToken)
	return request
}

func decodeProblem(t *testing.T, recorder *httptest.ResponseRecorder) Problem {
	t.Helper()
	var problem Problem
	if err := json.Unmarshal(recorder.Body.Bytes(), &problem); err != nil {
		t.Fatal(err)
	}
	return problem
}

func assertDirEmpty(t *testing.T, dir string) {
	t.Helper()
	entries, err := os.ReadDir(dir)
	if err != nil {
		t.Fatal(err)
	}
	if len(entries) != 0 {
		t.Fatalf("temporary directory contains %v", entries)
	}
}
