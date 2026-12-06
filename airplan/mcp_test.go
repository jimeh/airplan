package airplan

import (
	"bytes"
	"context"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/jimeh/airplan/internal/httpapi"
	"github.com/jimeh/airplan/internal/serverlog"
	"github.com/modelcontextprotocol/go-sdk/mcp"
)

func TestMCPToolSurfaceAndManifestList(t *testing.T) {
	client, err := New(context.Background(), &Config{
		Backend: BackendS3, ManifestPath: t.TempDir() + "/manifest.jsonl",
		Repository: "none",
	})
	if err != nil {
		t.Fatal(err)
	}

	for _, test := range []struct {
		name       string
		localFiles bool
		wantTools  int
	}{
		{name: "stdio", localFiles: true, wantTools: 17},
		{name: "hosted HTTP", localFiles: false, wantTools: 13},
	} {
		t.Run(test.name, func(t *testing.T) {
			ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
			defer cancel()
			server := NewMCPServer(client, "test", test.localFiles)
			clientTransport, serverTransport := mcp.NewInMemoryTransports()
			serverSession, err := server.Connect(ctx, serverTransport, nil)
			if err != nil {
				t.Fatal(err)
			}
			defer func() { _ = serverSession.Close() }()
			protocolClient := mcp.NewClient(&mcp.Implementation{
				Name: "test", Version: "test",
			}, nil)
			session, err := protocolClient.Connect(ctx, clientTransport, nil)
			if err != nil {
				t.Fatal(err)
			}
			defer func() { _ = session.Close() }()
			tools, err := session.ListTools(ctx, nil)
			if err != nil {
				t.Fatal(err)
			}
			if len(tools.Tools) != test.wantTools {
				t.Fatalf("tools = %d, want %d", len(tools.Tools), test.wantTools)
			}
			hasUploadFiles := false
			hasUploadPaths := false
			hasUploadDocumentFiles := false
			hasRevisionFiles := false
			hasNewRevision := false
			hasUpdateDocument := false
			uploadDocumentDescription := ""
			for _, tool := range tools.Tools {
				hasUploadFiles = hasUploadFiles || tool.Name == "upload_files"
				hasUploadPaths = hasUploadPaths || tool.Name == "upload_paths"
				hasUploadDocumentFiles = hasUploadDocumentFiles || tool.Name == "upload_document_files"
				hasRevisionFiles = hasRevisionFiles || tool.Name == "new_document_revision_files"
				hasNewRevision = hasNewRevision || tool.Name == "new_document_revision"
				hasUpdateDocument = hasUpdateDocument || tool.Name == "update_document"
				if tool.Name == "upload_document" {
					uploadDocumentDescription = tool.Description
				}
			}
			if hasUploadFiles != test.localFiles {
				t.Fatalf("upload_files present = %t", hasUploadFiles)
			}
			if hasUploadPaths != test.localFiles {
				t.Fatalf("upload_paths present = %t", hasUploadPaths)
			}
			if hasUploadDocumentFiles != test.localFiles || hasRevisionFiles != test.localFiles {
				t.Fatalf("local document tools = upload %t revision %t", hasUploadDocumentFiles, hasRevisionFiles)
			}
			if !hasNewRevision || !hasUpdateDocument {
				t.Fatalf("revision tools = canonical %t compatibility %t", hasNewRevision, hasUpdateDocument)
			}
			for _, feature := range []string{
				"Mermaid fences", "GitHub alerts", "responsive columns",
			} {
				if !strings.Contains(uploadDocumentDescription, feature) {
					t.Errorf(
						"upload_document description %q does not mention %q",
						uploadDocumentDescription, feature,
					)
				}
			}
			result, err := session.CallTool(ctx, &mcp.CallToolParams{
				Name:      "list_uploads",
				Arguments: map[string]any{"source": "manifest"},
			})
			if err != nil {
				t.Fatal(err)
			}
			if result.IsError || len(result.Content) == 0 {
				t.Fatalf("result = %+v", result)
			}
		})
	}
}

func TestMCPUpgradeDocumentPreviewsByDefault(t *testing.T) {
	transport := &mcpTestTransport{
		upgradePlan: &UpgradeDocumentPlan{
			Target: "dir/plan.html", State: UpgradeStateUpgradeable,
			TargetMarkerVersion:      MarkerVersion,
			TargetRendererGeneration: RendererGeneration,
		},
		upgradeResult: &UpgradeDocumentResult{Upgraded: true},
	}
	client := &Client{cfg: &Config{}, remote: transport}
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	server := NewMCPServer(client, "test", true)
	clientTransport, serverTransport := mcp.NewInMemoryTransports()
	serverSession, err := server.Connect(ctx, serverTransport, nil)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = serverSession.Close() }()
	protocolClient := mcp.NewClient(&mcp.Implementation{Name: "test", Version: "test"}, nil)
	session, err := protocolClient.Connect(ctx, clientTransport, nil)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = session.Close() }()

	result, err := session.CallTool(ctx, &mcp.CallToolParams{
		Name:      "upgrade_document",
		Arguments: map[string]any{"url_or_key": "dir/plan.html"},
	})
	if err != nil || result.IsError {
		t.Fatalf("preview result = %+v, err = %v", result, err)
	}
	if transport.planUpgradeCalls != 1 || transport.upgradeCalls != 0 {
		t.Fatalf("calls = plan %d, execute %d", transport.planUpgradeCalls, transport.upgradeCalls)
	}
	result, err = session.CallTool(ctx, &mcp.CallToolParams{
		Name:      "upgrade_document",
		Arguments: map[string]any{"url_or_key": "dir/plan.html", "apply": true},
	})
	if err != nil || result.IsError {
		t.Fatalf("apply result = %+v, err = %v", result, err)
	}
	if transport.planUpgradeCalls != 2 || transport.upgradeCalls != 1 {
		t.Fatalf("calls = plan %d, execute %d", transport.planUpgradeCalls, transport.upgradeCalls)
	}
}

func TestMCPUpdateDocumentInvokesRevisionOperation(t *testing.T) {
	transport := &mcpTestTransport{revisionResult: &DocumentRevisionResult{
		DocumentResult: DocumentResult{Result: Result{
			ID: "bbbbbbbbbbbbbbbbbbbbbbbbbb", Kind: string(UploadKindDocument),
			URL: "https://plans.example.com/bbbbbbbbbbbbbbbbbbbbbbbbbb/plan.html",
			Key: "bbbbbbbbbbbbbbbbbbbbbbbbbb/plan.html",
		}},
		PreviousURL: "https://plans.example.com/aaaaaaaaaaaaaaaaaaaaaaaaaa/plan.html",
		DiffURL:     "https://plans.example.com/bbbbbbbbbbbbbbbbbbbbbbbbbb/" + DiffFilename,
	}}
	transport.revisionResult.Revision = 2
	transport.revisionResult.LatestRevision = 2
	client := &Client{cfg: &Config{}, remote: transport}
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	server := NewMCPServer(client, "test", false)
	clientTransport, serverTransport := mcp.NewInMemoryTransports()
	serverSession, err := server.Connect(ctx, serverTransport, nil)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = serverSession.Close() }()
	protocolClient := mcp.NewClient(&mcp.Implementation{Name: "test", Version: "test"}, nil)
	session, err := protocolClient.Connect(ctx, clientTransport, nil)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = session.Close() }()

	result, err := session.CallTool(ctx, &mcp.CallToolParams{
		Name: "update_document", Arguments: map[string]any{
			"url_or_key": "aaaaaaaaaaaaaaaaaaaaaaaaaa/plan.html",
			"content":    "# Revised\n", "name": "agent-plan.md",
			"title": "Revised plan", "max_size": 4096,
		},
	})
	if err != nil || result.IsError {
		t.Fatalf("result = %+v, err = %v", result, err)
	}
	if transport.revisionCalls != 1 ||
		transport.revisionInput.Target != "aaaaaaaaaaaaaaaaaaaaaaaaaa/plan.html" ||
		transport.revisionContent != "# Revised\n" ||
		transport.revisionInput.Document.Entry.Path != "agent-plan.md" ||
		transport.revisionInput.Document.Entry.Title != "Revised plan" ||
		transport.revisionInput.Document.MaxPageSize != 4096 {
		t.Fatalf("revision invocation = %#v, content %q, calls %d",
			transport.revisionInput, transport.revisionContent, transport.revisionCalls)
	}
	encoded, err := json.Marshal(result.StructuredContent)
	if err != nil {
		t.Fatal(err)
	}
	var output DocumentRevisionResult
	if err := json.Unmarshal(encoded, &output); err != nil {
		t.Fatal(err)
	}
	if output.URL != transport.revisionResult.URL || output.Revision != 2 ||
		output.PreviousURL != transport.revisionResult.PreviousURL {
		t.Fatalf("structured result = %+v", output)
	}
}

func TestMCPUploadDocumentAcceptsInlinePagesAndAssets(t *testing.T) {
	transport := &mcpTestTransport{documentResult: &DocumentResult{Result: Result{
		URL: "https://plans.example.com/bbbbbbbbbbbbbbbbbbbbbbbbbb/plan.html",
		Key: "bbbbbbbbbbbbbbbbbbbbbbbbbb/plan.html", Kind: string(UploadKindDocument),
	}}}
	client := &Client{cfg: &Config{}, remote: transport}
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	server := NewMCPServer(client, "test", false)
	clientTransport, serverTransport := mcp.NewInMemoryTransports()
	serverSession, err := server.Connect(ctx, serverTransport, nil)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = serverSession.Close() }()
	protocolClient := mcp.NewClient(&mcp.Implementation{Name: "test", Version: "test"}, nil)
	session, err := protocolClient.Connect(ctx, clientTransport, nil)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = session.Close() }()

	result, err := session.CallTool(ctx, &mcp.CallToolParams{
		Name: "upload_document", Arguments: map[string]any{
			"content": "# Entry\n", "name": "plan.md",
			"pages": []any{map[string]any{
				"path": "docs/design.md", "content": "# Design\n", "lang": "md",
			}},
			"assets": []any{map[string]any{
				"path": "images/flow.svg", "content_base64": "PHN2Zz5mbG93PC9zdmc+",
				"content_type": "image/svg+xml",
			}},
		},
	})
	if err != nil || result.IsError {
		t.Fatalf("result = %+v, error = %v", result, err)
	}
	if transport.documentCalls != 1 || len(transport.documentInput.Pages) != 1 ||
		len(transport.documentInput.Assets) != 1 {
		t.Fatalf("document input = %+v, calls = %d", transport.documentInput, transport.documentCalls)
	}
	assetBody, err := io.ReadAll(transport.documentInput.Assets[0].Reader)
	if err != nil || string(assetBody) != "<svg>flow</svg>" {
		t.Fatalf("asset = %q, error = %v", assetBody, err)
	}

	invalid, err := session.CallTool(ctx, &mcp.CallToolParams{
		Name: "upload_document", Arguments: map[string]any{
			"content": "# Entry\n", "assets": []any{map[string]any{
				"path": "bad.bin", "content_base64": "not base64",
			}},
		},
	})
	if err != nil {
		t.Fatal(err)
	}
	if !invalid.IsError || transport.documentCalls != 1 {
		t.Fatalf("invalid result = %+v, calls = %d", invalid, transport.documentCalls)
	}
}

func TestMCPUploadPathsInfersLocalDocumentRoles(t *testing.T) {
	root := t.TempDir()
	entry := filepath.Join(root, "README.md")
	page := filepath.Join(root, "main.go")
	asset := filepath.Join(root, "flow.svg")
	for name, body := range map[string]string{
		entry: "# Entry\n", page: "package main\n", asset: "<svg></svg>",
	} {
		if err := os.WriteFile(name, []byte(body), 0o600); err != nil {
			t.Fatal(err)
		}
	}
	transport := &mcpTestTransport{documentResult: &DocumentResult{Result: Result{
		URL: "https://plans.example.com/bbbbbbbbbbbbbbbbbbbbbbbbbb/readme.html",
		Key: "bbbbbbbbbbbbbbbbbbbbbbbbbb/readme.html", Kind: string(UploadKindDocument),
	}}}
	client := &Client{cfg: &Config{}, remote: transport}
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	server := NewMCPServer(client, "test", true)
	clientTransport, serverTransport := mcp.NewInMemoryTransports()
	serverSession, err := server.Connect(ctx, serverTransport, nil)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = serverSession.Close() }()
	protocolClient := mcp.NewClient(&mcp.Implementation{Name: "test", Version: "test"}, nil)
	session, err := protocolClient.Connect(ctx, clientTransport, nil)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = session.Close() }()

	result, err := session.CallTool(ctx, &mcp.CallToolParams{
		Name: "upload_paths", Arguments: map[string]any{
			"paths": []any{page, asset, entry},
		},
	})
	if err != nil || result.IsError {
		t.Fatalf("result = %+v, error = %v", result, err)
	}
	if transport.documentCalls != 1 || transport.documentInput.Entry.Path != "README.md" ||
		len(transport.documentInput.Pages) != 1 ||
		transport.documentInput.Pages[0].Path != "main.go" ||
		len(transport.documentInput.Assets) != 1 ||
		transport.documentInput.Assets[0].Path != "flow.svg" {
		t.Fatalf("document input = %+v, calls = %d", transport.documentInput, transport.documentCalls)
	}
}

// TestMCPListUploadsOrdersManifestByRecordTime covers the MCP tool's manifest
// listing, which reduces the manifest through the service scope rather than
// through ListManifestHistory (SPEC.md §9).
func TestMCPListUploadsOrdersManifestByRecordTime(t *testing.T) {
	client, err := New(context.Background(), &Config{
		Backend: BackendS3, Bucket: "plans", Profile: "work",
		ManifestPath: writeUnorderedManifest(t), Repository: "none",
	})
	if err != nil {
		t.Fatal(err)
	}
	encoded := callMCPListUploads(t, client, true,
		map[string]any{"source": "manifest"})
	var output struct {
		Manifest ManifestList `json:"manifest"`
	}
	if err := json.Unmarshal(encoded, &output); err != nil {
		t.Fatalf("json.Unmarshal %s: %v", encoded, err)
	}
	assertRecordTitles(t, output.Manifest.Records, "a", "b", "c")
}

func TestMCPListManifestProfileVisibility(t *testing.T) {
	for _, test := range []struct {
		name       string
		localFiles bool
		want       string
	}{
		{"local retains profile", true, "private-profile"},
		{"hosted blanks profile", false, ""},
	} {
		t.Run(test.name, func(t *testing.T) {
			transport := &mcpTestTransport{listResult: &ManifestList{
				Records: []ManifestRecord{{
					Type: "upload", Profile: "private-profile", Title: "plan",
				}},
			}}
			client := &Client{cfg: &Config{}, remote: transport}
			encoded := callMCPListUploads(t, client, test.localFiles,
				map[string]any{"source": "manifest"})
			var fields map[string]json.RawMessage
			if err := json.Unmarshal(encoded, &fields); err != nil {
				t.Fatal(err)
			}
			if _, exists := fields["storage"]; exists {
				t.Fatalf("manifest output unexpectedly contains storage: %s", encoded)
			}
			var output mcpListOutput
			if err := json.Unmarshal(encoded, &output); err != nil {
				t.Fatal(err)
			}
			if output.Manifest == nil || len(output.Manifest.Records) != 1 ||
				output.Manifest.Records[0].Profile != test.want {
				t.Fatalf("output = %s, want profile %q", encoded, test.want)
			}
		})
	}
}

func TestMCPListEmptyStorageSerializesArray(t *testing.T) {
	transport := &mcpTestTransport{remoteResult: nil}
	client := &Client{cfg: &Config{}, remote: transport}
	encoded := callMCPListUploads(t, client, true,
		map[string]any{"source": "storage"})
	var fields map[string]json.RawMessage
	if err := json.Unmarshal(encoded, &fields); err != nil {
		t.Fatal(err)
	}
	storage, ok := fields["storage"]
	if !ok || string(storage) != "[]" {
		t.Fatalf("output = %s, want storage: []", encoded)
	}
}

func TestMCPListProtectedFilter(t *testing.T) {
	list := func(t *testing.T, protected bool) []string {
		t.Helper()
		transport := &mcpTestTransport{listResult: &ManifestList{
			Records: []ManifestRecord{
				{Type: "upload", Title: "plain"},
				{Type: "upload", Title: "kept", Protected: true},
			},
		}}
		client := &Client{cfg: &Config{}, remote: transport}
		encoded := callMCPListUploads(t, client, true, map[string]any{
			"source": "manifest", "protected": protected,
		})
		var output struct {
			Manifest ManifestList `json:"manifest"`
		}
		if err := json.Unmarshal(encoded, &output); err != nil {
			t.Fatalf("json.Unmarshal %s: %v", encoded, err)
		}
		return recordTitles(output.Manifest.Records)
	}

	assertTitles(t, list(t, true), "kept")
	assertTitles(t, list(t, false), "plain")
}

// TestMCPListUploadsFilters covers filter parity with the CLI: the MCP tool
// selects the same uploads from the same fixture (SPEC.md §9).
func TestMCPListUploadsFilters(t *testing.T) {
	path := writeUnorderedManifest(t)
	client, err := New(context.Background(), &Config{
		Backend: BackendS3, Bucket: "plans", Profile: "work",
		ManifestPath: path, Repository: "none",
	})
	if err != nil {
		t.Fatal(err)
	}
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	server := NewMCPServer(client, "test", true)
	clientTransport, serverTransport := mcp.NewInMemoryTransports()
	serverSession, err := server.Connect(ctx, serverTransport, nil)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = serverSession.Close() }()
	protocolClient := mcp.NewClient(&mcp.Implementation{
		Name: "test", Version: "test",
	}, nil)
	session, err := protocolClient.Connect(ctx, clientTransport, nil)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = session.Close() }()

	listTitles := func(t *testing.T, args map[string]any) []string {
		t.Helper()
		result, err := session.CallTool(ctx, &mcp.CallToolParams{
			Name: "list_uploads", Arguments: args,
		})
		if err != nil {
			t.Fatal(err)
		}
		if result.IsError {
			t.Fatalf("result = %+v", result)
		}
		encoded, err := json.Marshal(result.StructuredContent)
		if err != nil {
			t.Fatal(err)
		}
		var output struct {
			Manifest ManifestList `json:"manifest"`
		}
		if err := json.Unmarshal(encoded, &output); err != nil {
			t.Fatalf("json.Unmarshal %s: %v", encoded, err)
		}
		titles := make([]string, 0, len(output.Manifest.Records))
		for _, record := range output.Manifest.Records {
			titles = append(titles, record.Title)
		}
		return titles
	}

	// writeUnorderedManifest records three uploads an hour apart at 12:00,
	// 13:00, and 14:00 UTC on 2026-07-08.
	tests := []struct {
		name string
		args map[string]any
		want []string
	}{
		{
			"unfiltered",
			map[string]any{"source": "manifest"},
			[]string{"a", "b", "c"},
		},
		{
			"newer than keeps the threshold",
			map[string]any{
				"source": "manifest", "newer_than": "2026-07-08T13:00:00Z",
			},
			[]string{"b", "c"},
		},
		{
			"older than excludes the threshold",
			map[string]any{
				"source": "manifest", "older_than": "2026-07-08T13:00:00Z",
			},
			[]string{"a"},
		},
		{
			// Year one is a boundary, not an absent argument.
			"older than year one selects nothing",
			map[string]any{
				"source": "manifest", "older_than": "0001-01-01T00:00:00Z",
			},
			nil,
		},
		{
			"limit keeps the most recent",
			map[string]any{"source": "manifest", "limit": 1},
			[]string{"c"},
		},
		{
			"limit zero selects nothing",
			map[string]any{"source": "manifest", "limit": 0},
			nil,
		},
		{
			"kind",
			map[string]any{"source": "manifest", "kind": "collection"},
			nil,
		},
		{
			"slug glob",
			map[string]any{"source": "manifest", "slug": "b"},
			[]string{"b"},
		},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			got := listTitles(t, tt.args)
			if len(got) != len(tt.want) {
				t.Fatalf("titles = %q, want %q", got, tt.want)
			}
			for index := range tt.want {
				if got[index] != tt.want[index] {
					t.Fatalf("titles = %q, want %q", got, tt.want)
				}
			}
		})
	}

	result, err := session.CallTool(ctx, &mcp.CallToolParams{
		Name: "list_uploads",
		Arguments: map[string]any{
			"source": "manifest", "kind": "page",
		},
	})
	if err != nil {
		t.Fatal(err)
	}
	if !result.IsError {
		t.Fatalf("result = %+v, want an invalid-kind error", result)
	}
}

func TestMCPListFilterPresence(t *testing.T) {
	for _, field := range []string{"newer_than", "older_than", "kind", "slug"} {
		t.Run("explicit empty "+field, func(t *testing.T) {
			var input mcpListInput
			if err := json.Unmarshal([]byte(`{"`+field+`":""}`), &input); err != nil {
				t.Fatal(err)
			}
			if _, err := input.listFilter(time.Now()); err == nil {
				t.Fatalf("explicit empty %s was treated as omitted", field)
			}
		})
	}
	omitted, err := (mcpListInput{}).listFilter(time.Now())
	if err != nil || omitted != (ListFilter{}) {
		t.Fatalf("omitted filters = %+v, %v; want zero-value filter", omitted, err)
	}
	zero := 0
	filter, err := (mcpListInput{Limit: &zero}).listFilter(time.Now())
	if err != nil {
		t.Fatal(err)
	}
	if selected := filter.FilterManifestRecords([]ManifestRecord{{Title: "one"}}); len(selected) != 0 {
		t.Fatalf("explicit limit zero selected %+v", selected)
	}
}

func TestHostedMCPSanitizesUpdateRefusalsWithActionableDetails(t *testing.T) {
	for _, test := range []struct {
		kind updateRefusalKind
		want string
	}{
		{updateRefusalMissing, "marker-managed upload could not be found"},
		{updateRefusalInvalidTarget, "not eligible for a linked revision update"},
		{updateRefusalInvalidUpload, "revision chain cannot be safely reconciled"},
	} {
		err := mcpOperationError(context.Background(), &updateRefusalError{
			kind: test.kind, err: errors.New("private update refusal detail"),
		}, true, nil)
		if !strings.Contains(err.Error(), test.want) ||
			strings.Contains(err.Error(), "private update refusal detail") {
			t.Fatalf("kind %q error = %q", test.kind, err)
		}
	}
}

func TestHostedMCPSanitizesRevisionHistoryCapacity(t *testing.T) {
	err := mcpOperationError(context.Background(), errors.Join(
		ErrRevisionHistoryFull, errors.New("private capacity detail"),
	), true, nil)
	if !strings.Contains(err.Error(), "revision chain cannot accept another revision") ||
		strings.Contains(err.Error(), "private capacity detail") ||
		mcpErrorClass(err) != "revision_history_full" {
		t.Fatalf("capacity error = %q, class = %q", err, mcpErrorClass(err))
	}
}

func TestHostedMCPListFilterErrorsAreSanitizedBeforeListing(t *testing.T) {
	const sentinel = "private-filter-value-sentinel"
	transport := &mcpTestTransport{listResult: &ManifestList{}}
	client := &Client{cfg: &Config{}, remote: transport}
	var logs bytes.Buffer
	logger := serverlog.New(&logs, serverlog.LevelTrace)
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	server := NewMCPServerWithOptions(client, "test", MCPServerOptions{
		Logger: logger,
	})
	clientTransport, serverTransport := mcp.NewInMemoryTransports()
	serverSession, err := server.Connect(ctx, serverTransport, nil)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = serverSession.Close() }()
	protocolClient := mcp.NewClient(&mcp.Implementation{Name: "test", Version: "test"}, nil)
	session, err := protocolClient.Connect(ctx, clientTransport, nil)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = session.Close() }()

	result, err := session.CallTool(ctx, &mcp.CallToolParams{
		Name: "list_uploads", Arguments: map[string]any{
			"source": "manifest", "newer_than": sentinel,
		},
	})
	if err != nil {
		t.Fatal(err)
	}
	encoded, err := json.Marshal(result)
	if err != nil {
		t.Fatal(err)
	}
	visible := string(encoded)
	if !result.IsError || strings.Contains(visible, sentinel) ||
		!strings.Contains(visible, "invalid list filter arguments") {
		t.Fatalf("hosted result = %s, want sanitized tool error", visible)
	}
	if output := logs.String(); strings.Contains(output, sentinel) ||
		!strings.Contains(output, "error_class=invalid_list_filter") {
		t.Fatalf("hosted logs = %s, want safe invalid-list-filter class", output)
	}
	if transport.listCalls != 0 {
		t.Fatalf("invalid filter performed %d list calls", transport.listCalls)
	}
	invalidSource, err := session.CallTool(ctx, &mcp.CallToolParams{
		Name: "list_uploads", Arguments: map[string]any{
			"source": "private-invalid-source-sentinel",
		},
	})
	if err != nil {
		t.Fatal(err)
	}
	encoded, err = json.Marshal(invalidSource)
	if err != nil {
		t.Fatal(err)
	}
	if visible := string(encoded); !invalidSource.IsError ||
		!strings.Contains(visible, "source must be manifest or storage") ||
		strings.Contains(visible, "private-invalid-source-sentinel") {
		t.Fatalf("hosted source result = %s, want safe enumeration error", visible)
	}
	var localInput mcpListInput
	if err := json.Unmarshal([]byte(`{"newer_than":"`+sentinel+`"}`), &localInput); err != nil {
		t.Fatal(err)
	}
	if _, err := localInput.listFilter(time.Now()); err == nil || !strings.Contains(err.Error(), sentinel) {
		t.Fatalf("local filter error = %v, want detailed request value", err)
	}
}

func TestMCPHTTPOriginGuard(t *testing.T) {
	const originSentinel = "https://private-origin-sentinel.example"
	client, err := New(context.Background(), &Config{
		Backend: BackendS3, ManifestPath: t.TempDir() + "/manifest.jsonl",
		Repository: "none",
	})
	if err != nil {
		t.Fatal(err)
	}
	var logs bytes.Buffer
	handler, err := NewMCPHTTPHandlerWithOptions(
		client, "test", MCPHTTPOptions{
			AllowedOrigins: []string{"https://agent.example"},
			Logger:         serverlog.New(&logs, slog.LevelDebug),
		},
	)
	if err != nil {
		t.Fatal(err)
	}

	t.Run("disallowed origin POST", func(t *testing.T) {
		logs.Reset()
		request := httptest.NewRequest(http.MethodPost, "/mcp", strings.NewReader(
			`{"jsonrpc":"2.0","id":1,"method":"initialize","params":{}}`,
		))
		request.Header.Set("Origin", originSentinel)
		recorder := httptest.NewRecorder()
		handler.ServeHTTP(recorder, request)
		if recorder.Code != http.StatusForbidden {
			t.Fatalf("status = %d, want 403", recorder.Code)
		}
		if got := recorder.Header().Get("Vary"); got != "Origin" {
			t.Fatalf("Vary = %q, want Origin", got)
		}
		if got := recorder.Header().Get("Access-Control-Allow-Origin"); got != "" {
			t.Fatalf("Access-Control-Allow-Origin = %q, want empty", got)
		}
		if !strings.Contains(logs.String(), "reason=origin_not_allowed") {
			t.Fatalf("origin rejection was not logged: %s", logs.String())
		}
		if strings.Contains(logs.String(), originSentinel) {
			t.Fatalf("origin value leaked: %s", logs.String())
		}
	})

	t.Run("disallowed origin OPTIONS", func(t *testing.T) {
		logs.Reset()
		request := httptest.NewRequest(http.MethodOptions, "/mcp", nil)
		request.Header.Set("Origin", originSentinel)
		recorder := httptest.NewRecorder()
		handler.ServeHTTP(recorder, request)
		if recorder.Code != http.StatusForbidden {
			t.Fatalf("status = %d, want 403", recorder.Code)
		}
		if got := recorder.Header().Get("Vary"); got != "Origin" {
			t.Fatalf("Vary = %q, want Origin", got)
		}
		if got := recorder.Header().Get("Access-Control-Allow-Origin"); got != "" {
			t.Fatalf("Access-Control-Allow-Origin = %q, want empty", got)
		}
	})

	t.Run("duplicate origin", func(t *testing.T) {
		logs.Reset()
		request := httptest.NewRequest(http.MethodOptions, "/mcp", nil)
		request.Header.Add("Origin", "https://agent.example")
		request.Header.Add("Origin", originSentinel)
		recorder := httptest.NewRecorder()
		handler.ServeHTTP(recorder, request)
		if recorder.Code != http.StatusForbidden {
			t.Fatalf("status = %d, want 403", recorder.Code)
		}
		if got := recorder.Header().Get("Vary"); got != "Origin" {
			t.Fatalf("Vary = %q, want Origin", got)
		}
		if got := recorder.Header().Get("Access-Control-Allow-Origin"); got != "" {
			t.Fatalf("Access-Control-Allow-Origin = %q, want empty", got)
		}
		if !strings.Contains(logs.String(), "reason=origin_duplicate") {
			t.Fatalf("duplicate origin was not logged: %s", logs.String())
		}
		if strings.Contains(logs.String(), originSentinel) {
			t.Fatalf("origin value leaked: %s", logs.String())
		}
	})

	t.Run("allowlisted origin OPTIONS preflight", func(t *testing.T) {
		request := httptest.NewRequest(http.MethodOptions, "/mcp", nil)
		request.Header.Set("Origin", "https://agent.example")
		recorder := httptest.NewRecorder()
		handler.ServeHTTP(recorder, request)
		if recorder.Code != http.StatusNoContent {
			t.Fatalf("status = %d, want 204", recorder.Code)
		}
		assertMCPAllowlistedCORSHeaders(t, recorder.Header(), "https://agent.example", true)
	})

	t.Run("absent origin OPTIONS preflight", func(t *testing.T) {
		request := httptest.NewRequest(http.MethodOptions, "/mcp", nil)
		recorder := httptest.NewRecorder()
		handler.ServeHTTP(recorder, request)
		if recorder.Code != http.StatusNoContent {
			t.Fatalf("status = %d, want 204", recorder.Code)
		}
		if got := recorder.Header().Get("Access-Control-Allow-Origin"); got != "" {
			t.Fatalf("Access-Control-Allow-Origin = %q, want empty", got)
		}
		assertMCPPreflightHeaders(t, recorder.Header())
	})

	t.Run("allowlisted origin POST", func(t *testing.T) {
		request := httptest.NewRequest(http.MethodPost, "/mcp", strings.NewReader(
			`{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-03-26","capabilities":{},"clientInfo":{"name":"test","version":"1.0"}}}`,
		))
		request.Header.Set("Origin", "https://agent.example")
		request.Header.Set("Content-Type", "application/json")
		request.Header.Set("Accept", "application/json, text/event-stream")
		recorder := httptest.NewRecorder()
		handler.ServeHTTP(recorder, request)
		if recorder.Code != http.StatusOK {
			t.Fatalf("status = %d (%s), want 200", recorder.Code, recorder.Body.String())
		}
		assertMCPAllowlistedCORSHeaders(t, recorder.Header(), "https://agent.example", false)
	})

	t.Run("middleware parity", func(t *testing.T) {
		mw, err := NewMCPCORSMiddleware([]string{"https://agent.example"}, nil)
		if err != nil {
			t.Fatal(err)
		}
		downstream := false
		wrapped := mw(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
			downstream = true
			w.WriteHeader(http.StatusUnauthorized)
		}))

		// Allowlisted OPTIONS short-circuits before downstream.
		req := httptest.NewRequest(http.MethodOptions, "/mcp", nil)
		req.Header.Set("Origin", "https://agent.example")
		rec := httptest.NewRecorder()
		wrapped.ServeHTTP(rec, req)
		if rec.Code != http.StatusNoContent || downstream {
			t.Fatalf("OPTIONS status=%d downstream=%t", rec.Code, downstream)
		}
		assertMCPAllowlistedCORSHeaders(t, rec.Header(), "https://agent.example", true)

		// Allowlisted POST forwards to downstream and keeps CORS headers on 401.
		req = httptest.NewRequest(http.MethodPost, "/mcp", nil)
		req.Header.Set("Origin", "https://agent.example")
		rec = httptest.NewRecorder()
		wrapped.ServeHTTP(rec, req)
		if rec.Code != http.StatusUnauthorized || !downstream {
			t.Fatalf("POST status=%d downstream=%t", rec.Code, downstream)
		}
		assertMCPAllowlistedCORSHeaders(t, rec.Header(), "https://agent.example", false)
	})

	if _, err := NewMCPCORSMiddleware([]string{"https://agent.example/path"}, nil); err == nil {
		t.Fatal("NewMCPCORSMiddleware accepted origin with path")
	}
}

func assertMCPAllowlistedCORSHeaders(
	t *testing.T, header http.Header, wantOrigin string, preflight bool,
) {
	t.Helper()
	if got := header.Get("Access-Control-Allow-Origin"); got != wantOrigin {
		t.Fatalf("Access-Control-Allow-Origin = %q, want %q", got, wantOrigin)
	}
	if got := header.Get("Access-Control-Allow-Origin"); got == "*" {
		t.Fatal("Access-Control-Allow-Origin must never be *")
	}
	if got := header.Values("Vary"); len(got) != 1 || got[0] != "Origin" {
		t.Fatalf("Vary = %#v, want [Origin]", got)
	}
	wantExpose := "Mcp-Session-Id, WWW-Authenticate"
	if got := header.Get("Access-Control-Expose-Headers"); got != wantExpose {
		t.Fatalf("Access-Control-Expose-Headers = %q, want %q", got, wantExpose)
	}
	if preflight {
		assertMCPPreflightHeaders(t, header)
	}
}

func assertMCPPreflightHeaders(t *testing.T, header http.Header) {
	t.Helper()
	if got := header.Values("Vary"); len(got) != 1 || got[0] != "Origin" {
		t.Fatalf("Vary = %#v, want [Origin]", got)
	}
	if got := header.Get("Access-Control-Allow-Methods"); got != "GET, POST, DELETE, OPTIONS" {
		t.Fatalf("Access-Control-Allow-Methods = %q", got)
	}
	wantHeaders := "Accept, Authorization, Content-Type, Last-Event-ID, Mcp-Protocol-Version, Mcp-Session-Id"
	if got := header.Get("Access-Control-Allow-Headers"); got != wantHeaders {
		t.Fatalf("Access-Control-Allow-Headers = %q, want %q", got, wantHeaders)
	}
	if got := header.Get("Access-Control-Max-Age"); got != "86400" {
		t.Fatalf("Access-Control-Max-Age = %q, want 86400", got)
	}
}

func TestMCPStreamableHTTPWithOfficialClient(t *testing.T) {
	client, err := New(context.Background(), &Config{
		Backend: BackendS3, ManifestPath: t.TempDir() + "/manifest.jsonl",
		Repository: "none",
	})
	if err != nil {
		t.Fatal(err)
	}
	mcpHandler, err := NewMCPHTTPHandler(client, "test", nil)
	if err != nil {
		t.Fatal(err)
	}
	const token = "01234567890123456789012345678901"
	auth, err := httpapi.NewBearerAuth(token)
	if err != nil {
		t.Fatal(err)
	}
	server := httptest.NewServer(auth.Wrap(mcpHandler))
	t.Cleanup(server.Close)
	protocolClient := mcp.NewClient(&mcp.Implementation{
		Name: "airplan-test", Version: "test",
	}, nil)
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	session, err := protocolClient.Connect(ctx, &mcp.StreamableClientTransport{
		Endpoint: server.URL,
		HTTPClient: &http.Client{Transport: bearerRoundTripper{
			base: http.DefaultTransport, token: token,
		}},
		MaxRetries: -1, DisableStandaloneSSE: true,
	}, nil)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = session.Close() }()
	result, err := session.CallTool(ctx, &mcp.CallToolParams{
		Name: "list_uploads",
		Arguments: map[string]any{
			"source": "manifest",
		},
	})
	if err != nil {
		t.Fatal(err)
	}
	if result.IsError || len(result.Content) == 0 {
		t.Fatalf("result = %+v", result)
	}
}

func TestMCPPartialResultsRetainStructuredContent(t *testing.T) {
	transport := &mcpTestTransport{
		syncResult: &SyncManifestResult{Unchanged: 2},
		syncErr:    errors.New("one marker failed"),
		purgeResult: &PurgeResult{Items: []PurgeItemResult{
			{UploadID: "aaaaaaaaaaaaaaaaaaaaaaaaaa", Error: "delete failed"},
		}},
		purgeErr: errors.New("one purge failed"),
		bulkResult: &BulkUpgradeResult{Failed: 1, Items: []BulkUpgradeItemResult{
			{Error: "upgrade failed"},
		}},
		bulkErr: errors.New("one upgrade failed"),
	}
	client := &Client{cfg: &Config{}, remote: transport}
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	server := NewMCPServer(client, "test", true)
	clientTransport, serverTransport := mcp.NewInMemoryTransports()
	serverSession, err := server.Connect(ctx, serverTransport, nil)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = serverSession.Close() }()
	protocolClient := mcp.NewClient(&mcp.Implementation{
		Name: "test", Version: "test",
	}, nil)
	session, err := protocolClient.Connect(ctx, clientTransport, nil)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = session.Close() }()
	for _, test := range []struct {
		call *mcp.CallToolParams
		want string
	}{
		{
			call: &mcp.CallToolParams{Name: "sync_manifest", Arguments: map[string]any{}},
			want: `"unchanged":2`,
		},
		{
			call: &mcp.CallToolParams{Name: "execute_purge", Arguments: map[string]any{
				"upload_ids": []string{"aaaaaaaaaaaaaaaaaaaaaaaaaa"},
			}},
			want: `"error":"delete failed"`,
		},
		{
			call: &mcp.CallToolParams{Name: "upgrade_documents", Arguments: map[string]any{
				"apply": true,
				"items": []map[string]any{{
					"target": "aaaaaaaaaaaaaaaaaaaaaaaaaa", "state": "upgradeable",
					"target_marker_version": 7, "target_producer_version": "test",
					"target_renderer_generation": 1,
				}},
			}},
			want: `"error":"upgrade failed"`,
		},
	} {
		result, err := session.CallTool(ctx, test.call)
		if err != nil {
			t.Fatal(err)
		}
		if !result.IsError || result.StructuredContent == nil {
			t.Fatalf("%s result = %+v", test.call.Name, result)
		}
		structured, err := json.Marshal(result.StructuredContent)
		if err != nil {
			t.Fatal(err)
		}
		if !strings.Contains(string(structured), test.want) {
			t.Fatalf("%s structured content = %s, want %s",
				test.call.Name, structured, test.want)
		}
	}
}

// TestMCPProtectionToolsForwardArguments exercises the protect_upload,
// unprotect_upload, and delete_upload handler bodies. The tool surface test
// only counts registered tools, so without this a broken argument binding or a
// handler wired to the wrong operation stays green (SPEC.md §11).
func TestMCPProtectionToolsForwardArguments(t *testing.T) {
	const target = "https://plans.example.com/aaaaaaaaaaaaaaaaaaaaaaaaaa/plan.html"
	transport := &mcpTestTransport{}
	client := &Client{cfg: &Config{}, remote: transport}
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	server := NewMCPServer(client, "test", true)
	clientTransport, serverTransport := mcp.NewInMemoryTransports()
	serverSession, err := server.Connect(ctx, serverTransport, nil)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = serverSession.Close() }()
	protocolClient := mcp.NewClient(&mcp.Implementation{
		Name: "test", Version: "test",
	}, nil)
	session, err := protocolClient.Connect(ctx, clientTransport, nil)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = session.Close() }()

	call := func(t *testing.T, name string, args map[string]any) {
		t.Helper()
		result, err := session.CallTool(ctx,
			&mcp.CallToolParams{Name: name, Arguments: args})
		if err != nil {
			t.Fatal(err)
		}
		if result.IsError {
			t.Fatalf("%s result = %+v", name, result)
		}
	}

	call(t, "protect_upload", map[string]any{
		"url_or_key": target, "reason": "README demo link",
	})
	if transport.protectTarget != target ||
		transport.protectReason != "README demo link" {
		t.Fatalf("protect forwarded target %q reason %q",
			transport.protectTarget, transport.protectReason)
	}

	call(t, "unprotect_upload", map[string]any{"url_or_key": target})
	if transport.unprotectTarget != target {
		t.Fatalf("unprotect forwarded target %q", transport.unprotectTarget)
	}

	// force defaults to false and must be forwarded when set, otherwise the
	// tool could never delete a protected upload.
	call(t, "delete_upload", map[string]any{"url_or_key": target})
	if transport.deleteTarget != target || transport.deleteOptions.Force {
		t.Fatalf("delete without force = %q %+v",
			transport.deleteTarget, transport.deleteOptions)
	}
	call(t, "delete_upload", map[string]any{
		"url_or_key": target, "force": true,
	})
	if !transport.deleteOptions.Force {
		t.Fatalf("delete did not forward force: %+v", transport.deleteOptions)
	}
}

func TestHostedMCPHidesServerPaths(t *testing.T) {
	const privatePath = "/private/airplan/template.html"
	for _, test := range []struct {
		name      string
		result    *Result
		uploadErr error
	}{
		{
			name:      "error",
			uploadErr: errors.New("read template " + privatePath + ": denied"),
		},
		{
			name: "warning",
			result: &Result{
				URL: "https://plans.example/upload", Title: "upload",
				Warnings: []string{
					"custom template ignored for HTML input — HTML input is used as-is " +
						"(note: the template also failed to load: read " + privatePath + ")",
				},
			},
		},
	} {
		t.Run(test.name, func(t *testing.T) {
			client := &Client{cfg: &Config{}, remote: &mcpTestTransport{
				uploadResult: test.result, uploadErr: test.uploadErr,
			}}
			ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
			defer cancel()
			server := NewMCPServer(client, "test", false)
			clientTransport, serverTransport := mcp.NewInMemoryTransports()
			serverSession, err := server.Connect(ctx, serverTransport, nil)
			if err != nil {
				t.Fatal(err)
			}
			defer func() { _ = serverSession.Close() }()
			protocolClient := mcp.NewClient(&mcp.Implementation{
				Name: "test", Version: "test",
			}, nil)
			session, err := protocolClient.Connect(ctx, clientTransport, nil)
			if err != nil {
				t.Fatal(err)
			}
			defer func() { _ = session.Close() }()
			result, err := session.CallTool(ctx, &mcp.CallToolParams{
				Name: "upload_document", Arguments: map[string]any{
					"content": "<html></html>", "format": "html",
				},
			})
			if err != nil {
				t.Fatal(err)
			}
			if strings.Contains(fmt.Sprint(result), privatePath) {
				t.Fatalf("server path leaked: %+v", result)
			}
		})
	}
}

func TestHostedMCPHidesProtectedPurgeWarnings(t *testing.T) {
	const privatePath = "/private/airplan/manifest.jsonl"
	client := &Client{cfg: &Config{}, remote: &mcpTestTransport{
		planResult: &PurgePlan{
			Candidates: []PurgeCandidate{},
			Protected: []PurgeCandidate{{
				UploadID: "aaaaaaaaaaaaaaaaaaaaaaaaaa",
				Warnings: []string{"read " + privatePath + ": denied"},
			}},
		},
	}}
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	server := NewMCPServer(client, "test", false)
	clientTransport, serverTransport := mcp.NewInMemoryTransports()
	serverSession, err := server.Connect(ctx, serverTransport, nil)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = serverSession.Close() }()
	protocolClient := mcp.NewClient(&mcp.Implementation{
		Name: "test", Version: "test",
	}, nil)
	session, err := protocolClient.Connect(ctx, clientTransport, nil)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = session.Close() }()
	result, err := session.CallTool(ctx, &mcp.CallToolParams{
		Name: "preview_purge", Arguments: map[string]any{"all": true},
	})
	if err != nil {
		t.Fatal(err)
	}
	encoded, err := json.Marshal(result.StructuredContent)
	if err != nil {
		t.Fatal(err)
	}
	if strings.Contains(string(encoded), privatePath) {
		t.Fatalf("server path leaked in protected warning: %s", encoded)
	}
}

// TestHostedMCPRedactsNestedProgress covers hosted results whose profile names,
// storage locations, and warnings sit below the top level (SPEC.md §11).
// Partial results reach the caller through StructuredContent rather than the
// SDK's typed output, so each tool is exercised on both paths where they
// differ. The server uses a local backend, whose bucket is a storage path.
func TestHostedMCPRedactsNestedProgress(t *testing.T) {
	const (
		privateProfile = "private-profile"
		privatePath    = "/private/airplan/manifest.jsonl"
		privateStorage = "/private/airplan/storage"
		markerKey      = "aaaaaaaaaaaaaaaaaaaaaaaaaa/.airplan.json"
	)
	privateWarning := "manifest not recorded: open " + privatePath + ": denied"
	record := func() ManifestRecord {
		return ManifestRecord{
			Type: "upload", MarkerKey: markerKey, Profile: privateProfile,
			Bucket: privateStorage,
		}
	}
	syncResult := func() *SyncManifestResult {
		return &SyncManifestResult{
			Added: []ManifestRecord{record()}, Enriched: []ManifestRecord{record()},
			Tombstoned: []ManifestRecord{record()},
			Protection: []ManifestRecord{record()},
		}
	}
	bulkResult := func() *BulkUpgradeResult {
		return &BulkUpgradeResult{Upgraded: 1, Items: []BulkUpgradeItemResult{{
			Plan: UpgradeDocumentPlan{Bucket: privateStorage},
			Result: &UpgradeDocumentResult{
				Upgraded: true,
				Result: Result{
					MarkerKey: markerKey, Warnings: []string{privateWarning},
					Bucket: privateStorage,
				},
			},
		}}}
	}
	purgeCandidate := func() PurgeCandidate {
		return PurgeCandidate{
			UploadID: "aaaaaaaaaaaaaaaaaaaaaaaaaa", Record: record(),
			Inspection: &UploadInspection{
				MarkerKey: markerKey, Warnings: []string{privateWarning},
			},
		}
	}
	bulkApply := &mcp.CallToolParams{Name: "upgrade_documents", Arguments: map[string]any{
		"apply": true,
		"items": []map[string]any{{
			"target": "aaaaaaaaaaaaaaaaaaaaaaaaaa", "state": "upgradeable",
			"target_marker_version": 7, "target_producer_version": "test",
			"target_renderer_generation": 1,
		}},
	}}
	for _, test := range []struct {
		name      string
		transport *mcpTestTransport
		call      *mcp.CallToolParams
		partial   bool
		// records counts the marker keys every redacted collection must keep.
		records int
		// buckets counts the bucket fields the result carries: one per
		// record, plan, and upload result.
		buckets int
	}{
		{
			name:      "sync_manifest success",
			transport: &mcpTestTransport{syncResult: syncResult()},
			call:      &mcp.CallToolParams{Name: "sync_manifest", Arguments: map[string]any{}},
			records:   4,
			buckets:   4,
		},
		{
			name: "sync_manifest partial",
			transport: &mcpTestTransport{
				syncResult: syncResult(), syncErr: errors.New("one marker failed"),
			},
			call:    &mcp.CallToolParams{Name: "sync_manifest", Arguments: map[string]any{}},
			partial: true,
			records: 4,
			buckets: 4,
		},
		{
			name:      "upgrade_documents success",
			transport: &mcpTestTransport{bulkResult: bulkResult()},
			call:      bulkApply,
			records:   1,
			buckets:   2,
		},
		{
			name: "upgrade_documents partial",
			transport: &mcpTestTransport{
				bulkResult: bulkResult(), bulkErr: errors.New("one upgrade failed"),
			},
			call:    bulkApply,
			partial: true,
			records: 1,
			buckets: 2,
		},
		{
			name: "upgrade_document apply",
			transport: &mcpTestTransport{
				upgradePlan: &UpgradeDocumentPlan{
					Target: "aaaaaaaaaaaaaaaaaaaaaaaaaa", State: UpgradeStateUpgradeable,
					Bucket: privateStorage,
				},
				upgradeResult: &UpgradeDocumentResult{
					Upgraded: true,
					Result: Result{
						MarkerKey: markerKey, Warnings: []string{privateWarning},
						Bucket: privateStorage,
					},
				},
			},
			call: &mcp.CallToolParams{Name: "upgrade_document", Arguments: map[string]any{
				"url_or_key": "aaaaaaaaaaaaaaaaaaaaaaaaaa", "apply": true,
			}},
			records: 1,
			buckets: 1,
		},
		{
			name: "preview_purge",
			transport: &mcpTestTransport{planResult: &PurgePlan{
				Candidates: []PurgeCandidate{purgeCandidate()},
				Protected:  []PurgeCandidate{purgeCandidate()},
				Versioned:  []PurgeCandidate{purgeCandidate()},
			}},
			call:    &mcp.CallToolParams{Name: "preview_purge", Arguments: map[string]any{"all": true}},
			records: 6,
			buckets: 3,
		},
	} {
		t.Run(test.name, func(t *testing.T) {
			client := &Client{
				cfg: &Config{Backend: BackendLocal}, remote: test.transport,
			}
			ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
			defer cancel()
			server := NewMCPServer(client, "test", false)
			clientTransport, serverTransport := mcp.NewInMemoryTransports()
			serverSession, err := server.Connect(ctx, serverTransport, nil)
			if err != nil {
				t.Fatal(err)
			}
			defer func() { _ = serverSession.Close() }()
			protocolClient := mcp.NewClient(&mcp.Implementation{
				Name: "test", Version: "test",
			}, nil)
			session, err := protocolClient.Connect(ctx, clientTransport, nil)
			if err != nil {
				t.Fatal(err)
			}
			defer func() { _ = session.Close() }()
			result, err := session.CallTool(ctx, test.call)
			if err != nil {
				t.Fatal(err)
			}
			if result.IsError != test.partial || result.StructuredContent == nil {
				t.Fatalf("result = %+v, want partial %v", result, test.partial)
			}
			encoded, err := json.Marshal(result)
			if err != nil {
				t.Fatal(err)
			}
			visible := string(encoded)
			structured, err := json.Marshal(result.StructuredContent)
			if err != nil {
				t.Fatal(err)
			}
			if got := strings.Count(string(structured), markerKey); got != test.records {
				t.Fatalf("structured content has %d records, want %d: %s",
					got, test.records, structured)
			}
			if strings.Contains(visible, privateProfile) ||
				strings.Contains(visible, privatePath) ||
				strings.Contains(visible, privateStorage) {
				t.Fatalf("server detail leaked: %s", visible)
			}
			// An omitted bucket shows up as a count below the expected one.
			if got := strings.Count(string(structured), `"bucket":"local"`); got != test.buckets {
				t.Fatalf("structured content reports the local bucket %d times, want %d: %s",
					got, test.buckets, structured)
			}
		})
	}
}

func TestHostedMCPLogsSafeToolOutcome(t *testing.T) {
	const (
		contentSentinel  = "private-upload-content-sentinel"
		urlSentinel      = "private-url-sentinel.example"
		pathSentinel     = "private/path/sentinel.md"
		errorSentinel    = "private-s3-response-sentinel"
		endpointSentinel = "https://private-s3-endpoint.example"
		bucketSentinel   = "private-bucket-sentinel"
		fsSentinel       = "/private/server/path/sentinel"
	)
	client := &Client{cfg: &Config{}, remote: &mcpTestTransport{
		uploadErr: fmt.Errorf(
			"%s %s %s %s: %w",
			errorSentinel,
			endpointSentinel,
			bucketSentinel,
			fsSentinel,
			ErrInputTooLarge,
		),
	}}
	var logs bytes.Buffer
	logger := serverlog.New(&logs, serverlog.LevelTrace)
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	server := NewMCPServerWithOptions(client, "test", MCPServerOptions{
		Logger: logger,
	})
	clientTransport, serverTransport := mcp.NewInMemoryTransports()
	serverSession, err := server.Connect(ctx, serverTransport, nil)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = serverSession.Close() }()
	protocolClient := mcp.NewClient(&mcp.Implementation{
		Name: "test", Version: "test",
	}, nil)
	session, err := protocolClient.Connect(ctx, clientTransport, nil)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = session.Close() }()
	result, err := session.CallTool(ctx, &mcp.CallToolParams{
		Name: "upload_document",
		Arguments: map[string]any{
			"content":        contentSentinel,
			"name":           pathSentinel,
			"repository_url": "https://" + urlSentinel + "/owner/repo",
		},
	})
	if err != nil {
		t.Fatal(err)
	}
	if !result.IsError {
		t.Fatalf("result = %+v, want tool error", result)
	}
	output := logs.String()
	for _, want := range []string{
		"mcp tool completed",
		"tool=upload_document",
		"outcome=error",
		"error_class=tool",
		"error_class=input_too_large",
	} {
		if !strings.Contains(output, want) {
			t.Fatalf("logs do not contain %q: %s", want, output)
		}
	}
	for _, sentinel := range []string{
		contentSentinel, urlSentinel, pathSentinel, errorSentinel,
		endpointSentinel, bucketSentinel, fsSentinel,
	} {
		if strings.Contains(output, sentinel) {
			t.Fatalf("logs contain sensitive sentinel %q: %s",
				sentinel, output)
		}
	}
}

func TestMCPLogsSDKLevelFailuresWithSafeClasses(t *testing.T) {
	const unknownToolSentinel = "private-unknown-tool-sentinel"
	client := &Client{cfg: &Config{}, remote: &mcpTestTransport{}}
	var logs bytes.Buffer
	logger := serverlog.New(&logs, slog.LevelDebug)
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	server := NewMCPServerWithOptions(client, "test", MCPServerOptions{
		Logger: logger,
	})
	clientTransport, serverTransport := mcp.NewInMemoryTransports()
	serverSession, err := server.Connect(ctx, serverTransport, nil)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = serverSession.Close() }()
	protocolClient := mcp.NewClient(&mcp.Implementation{
		Name: "test", Version: "test",
	}, nil)
	session, err := protocolClient.Connect(ctx, clientTransport, nil)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = session.Close() }()

	if _, err := session.CallTool(ctx, &mcp.CallToolParams{
		Name: unknownToolSentinel,
	}); err == nil {
		t.Fatal("unknown tool call succeeded")
	}
	invalid, err := session.CallTool(ctx, &mcp.CallToolParams{
		Name: "upload_document",
		Arguments: map[string]any{
			"content": 123,
		},
	})
	if err != nil {
		t.Fatal(err)
	}
	if !invalid.IsError {
		t.Fatalf("invalid argument result = %+v", invalid)
	}

	output := logs.String()
	for _, want := range []string{
		"tool=unknown outcome=error error_class=protocol",
		"tool=upload_document outcome=error error_class=tool",
	} {
		if !strings.Contains(output, want) {
			t.Fatalf("logs do not contain %q: %s", want, output)
		}
	}
	if strings.Contains(output, unknownToolSentinel) {
		t.Fatalf("unknown tool name leaked: %s", output)
	}
}

func TestMCPRequestBodyLimit(t *testing.T) {
	reader := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if _, err := io.ReadAll(r.Body); err != nil {
			http.Error(w, "failed to read body", http.StatusBadRequest)
			return
		}
		w.WriteHeader(http.StatusNoContent)
	})
	handler := limitMCPRequestBody(reader, 8)
	for _, test := range []struct {
		name    string
		chunked bool
	}{
		{name: "fixed length"},
		{name: "chunked", chunked: true},
	} {
		t.Run(test.name, func(t *testing.T) {
			request := httptest.NewRequest(
				http.MethodPost, "/mcp", strings.NewReader("123456789"),
			)
			if test.chunked {
				request.ContentLength = -1
			}
			recorder := httptest.NewRecorder()
			handler.ServeHTTP(recorder, request)
			if recorder.Code != http.StatusRequestEntityTooLarge {
				t.Fatalf("status = %d, want 413", recorder.Code)
			}
		})
	}
}

func TestMCPRequestBodyLimitLogsWithoutBody(t *testing.T) {
	const bodySentinel = "private-body-sentinel"
	var logs bytes.Buffer
	logger := serverlog.New(&logs, slog.LevelDebug)
	handler := serverlog.RequestIDMiddleware(limitMCPRequestBodyWithLogger(
		http.HandlerFunc(func(http.ResponseWriter, *http.Request) {
			t.Fatal("oversized request reached downstream handler")
		}),
		8,
		logger,
	))
	request := httptest.NewRequest(
		http.MethodPost, "/mcp", strings.NewReader(bodySentinel),
	)
	recorder := httptest.NewRecorder()
	handler.ServeHTTP(recorder, request)
	if recorder.Code != http.StatusRequestEntityTooLarge {
		t.Fatalf("status = %d, want 413", recorder.Code)
	}
	if !strings.Contains(logs.String(), "reason=body_limit") {
		t.Fatalf("body limit rejection was not logged: %s", logs.String())
	}
	if strings.Contains(logs.String(), bodySentinel) {
		t.Fatalf("request body leaked: %s", logs.String())
	}
}

func TestMCPHostedDocumentLimitAndPerCallTimeout(t *testing.T) {
	for _, test := range []struct {
		requested int64
		hosted    bool
		want      int64
	}{
		{requested: -1, hosted: true, want: DefaultMaxInputSize},
		{requested: DefaultMaxInputSize + 1, hosted: true, want: DefaultMaxInputSize},
		{requested: 1024, hosted: true, want: 1024},
		{requested: -1, hosted: false, want: -1},
	} {
		if got := mcpDocumentLimit(test.requested, test.hosted); got != test.want {
			t.Errorf("mcpDocumentLimit(%d, %t) = %d, want %d",
				test.requested, test.hosted, got, test.want)
		}
	}
	document, err := mcpInlineDocument(mcpUploadDocumentInput{
		Content: "# Plan\n", MaxSize: -1, MaxTotalPageSize: -1,
		MaxAssetSize: -1, MaxTotalSize: -1,
	}, "none", true)
	if err != nil {
		t.Fatal(err)
	}
	if document.MaxPageSize != DefaultMaxInputSize ||
		document.MaxTotalPageSize != DefaultMaxTotalPageSize ||
		document.MaxAssetSize != DefaultMaxAssetSize ||
		document.MaxTotalSize != DefaultMaxDocumentAssetTotalSize {
		t.Fatalf("hosted limits = %+v", document)
	}
	document, err = mcpInlineDocument(mcpUploadDocumentInput{
		Content: "# Plan\n", MaxSize: 1, MaxTotalPageSize: 2,
		MaxAssetSize: 3, MaxTotalSize: 4,
	}, "none", true)
	if err != nil {
		t.Fatal(err)
	}
	if document.MaxPageSize != 1 || document.MaxTotalPageSize != 2 ||
		document.MaxAssetSize != 3 || document.MaxTotalSize != 4 {
		t.Fatalf("lower hosted limits = %+v", document)
	}

	base := context.Background()
	client := &Client{cfg: &Config{Timeout: time.Second}}
	ctx, cancel := mcpOperationContext(base, client)
	defer cancel()
	if _, ok := base.Deadline(); ok {
		t.Fatal("base session context unexpectedly has a deadline")
	}
	if _, ok := ctx.Deadline(); !ok {
		t.Fatal("tool operation context has no configured deadline")
	}
}

func TestMCPDocumentToolsHandleNilOperationResults(t *testing.T) {
	entry := filepath.Join(t.TempDir(), "plan.md")
	if err := os.WriteFile(entry, []byte("# Plan\n"), 0o600); err != nil {
		t.Fatal(err)
	}
	transport := &mcpTestTransport{}
	client := &Client{cfg: &Config{}, remote: transport}
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	server := NewMCPServer(client, "test", true)
	clientTransport, serverTransport := mcp.NewInMemoryTransports()
	serverSession, err := server.Connect(ctx, serverTransport, nil)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = serverSession.Close() }()
	protocolClient := mcp.NewClient(&mcp.Implementation{
		Name: "test", Version: "test",
	}, nil)
	session, err := protocolClient.Connect(ctx, clientTransport, nil)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = session.Close() }()

	for _, test := range []struct {
		name      string
		arguments map[string]any
	}{
		{name: "upload_document", arguments: map[string]any{"content": "# Plan\n"}},
		{name: "upload_document_files", arguments: map[string]any{"entry_path": entry}},
		{name: "new_document_revision_files", arguments: map[string]any{
			"url_or_key": "old/plan.html", "entry_path": entry,
		}},
	} {
		t.Run(test.name, func(t *testing.T) {
			result, callErr := session.CallTool(ctx, &mcp.CallToolParams{
				Name: test.name, Arguments: test.arguments,
			})
			if callErr != nil {
				t.Fatal(callErr)
			}
			if !result.IsError {
				t.Fatalf("result = %+v, want tool error", result)
			}
		})
	}
}

type mcpTestTransport struct {
	operationTransport
	uploadResult     *Result
	uploadErr        error
	documentInput    DocumentInput
	documentResult   *DocumentResult
	documentCalls    int
	syncResult       *SyncManifestResult
	syncErr          error
	purgeResult      *PurgeResult
	purgeErr         error
	bulkResult       *BulkUpgradeResult
	bulkErr          error
	planResult       *PurgePlan
	planErr          error
	listResult       *ManifestList
	listCalls        int
	remoteResult     []RemoteUpload
	upgradePlan      *UpgradeDocumentPlan
	upgradeResult    *UpgradeDocumentResult
	planUpgradeCalls int
	upgradeCalls     int
	updateInput      UpdateDocumentInput
	updateContent    string
	updateResult     *UpdateDocumentResult
	updateErr        error
	updateCalls      int
	revisionInput    CreateDocumentRevisionInput
	revisionContent  string
	revisionResult   *DocumentRevisionResult
	revisionCalls    int

	// Protection call recording for the protect/unprotect/delete tools.
	protectTarget   string
	protectReason   string
	unprotectTarget string
	deleteTarget    string
	deleteOptions   DeleteOptions
}

func (t *mcpTestTransport) UploadDocument(
	_ context.Context, input DocumentInput,
) (*DocumentResult, error) {
	t.documentCalls++
	t.documentInput = input
	if t.documentResult != nil {
		return t.documentResult, t.uploadErr
	}
	if t.uploadResult == nil {
		return nil, t.uploadErr
	}
	return &DocumentResult{Result: *t.uploadResult}, t.uploadErr
}

func (t *mcpTestTransport) CreateDocumentRevision(
	_ context.Context, input CreateDocumentRevisionInput,
) (*DocumentRevisionResult, error) {
	t.revisionCalls++
	t.revisionInput = input
	body, err := io.ReadAll(input.Document.Entry.Reader)
	if err != nil {
		return nil, err
	}
	t.revisionContent = string(body)
	return t.revisionResult, t.updateErr
}

func (t *mcpTestTransport) UpdateDocument(
	_ context.Context, input UpdateDocumentInput,
) (*UpdateDocumentResult, error) {
	t.updateCalls++
	t.updateInput = input
	body, err := io.ReadAll(input.Input.Reader)
	if err != nil {
		return nil, err
	}
	t.updateContent = string(body)
	return t.updateResult, t.updateErr
}

func (t *mcpTestTransport) PlanUpgradeDocument(
	context.Context, string, UpgradeDocumentOptions,
) (*UpgradeDocumentPlan, error) {
	t.planUpgradeCalls++
	return t.upgradePlan, nil
}

func (t *mcpTestTransport) UpgradeDocument(
	context.Context, UpgradeDocumentPlan,
) (*UpgradeDocumentResult, error) {
	t.upgradeCalls++
	return t.upgradeResult, nil
}

func (t *mcpTestTransport) ListManifest(
	context.Context, ListManifestOptions,
) (*ManifestList, error) {
	t.listCalls++
	return t.listResult, nil
}

func (t *mcpTestTransport) ListRemote(context.Context) ([]RemoteUpload, error) {
	return t.remoteResult, nil
}

func callMCPListUploads(
	t *testing.T, client *Client, localFiles bool, arguments map[string]any,
) []byte {
	t.Helper()
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	server := NewMCPServer(client, "test", localFiles)
	clientTransport, serverTransport := mcp.NewInMemoryTransports()
	serverSession, err := server.Connect(ctx, serverTransport, nil)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = serverSession.Close() }()
	protocolClient := mcp.NewClient(&mcp.Implementation{
		Name: "test", Version: "test",
	}, nil)
	session, err := protocolClient.Connect(ctx, clientTransport, nil)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = session.Close() }()
	result, err := session.CallTool(ctx, &mcp.CallToolParams{
		Name: "list_uploads", Arguments: arguments,
	})
	if err != nil {
		t.Fatal(err)
	}
	if result.IsError {
		t.Fatalf("result = %+v", result)
	}
	encoded, err := json.Marshal(result.StructuredContent)
	if err != nil {
		t.Fatal(err)
	}
	return encoded
}

func (t *mcpTestTransport) ProtectUpload(
	_ context.Context, urlOrKey, reason string,
) (*ProtectionResult, error) {
	t.protectTarget = urlOrKey
	t.protectReason = reason
	return &ProtectionResult{
		ID: urlOrKey, Protected: true, Reason: reason,
	}, nil
}

func (t *mcpTestTransport) UnprotectUpload(
	_ context.Context, urlOrKey string,
) (*ProtectionResult, error) {
	t.unprotectTarget = urlOrKey
	return &ProtectionResult{ID: urlOrKey}, nil
}

func (t *mcpTestTransport) DeleteUpload(
	_ context.Context, urlOrKey string, opts DeleteOptions,
) (*DeleteResult, error) {
	t.deleteTarget = urlOrKey
	t.deleteOptions = opts
	return &DeleteResult{PageKey: urlOrKey}, nil
}

func (t *mcpTestTransport) Upload(context.Context, Input) (*Result, error) {
	return t.uploadResult, t.uploadErr
}

func (t *mcpTestTransport) ExecuteBulkUpgrade(
	context.Context, BulkUpgradeRequest,
) (*BulkUpgradeResult, error) {
	return t.bulkResult, t.bulkErr
}

func (t *mcpTestTransport) SyncManifest(
	context.Context, SyncManifestOptions,
) (*SyncManifestResult, error) {
	return t.syncResult, t.syncErr
}

func (t *mcpTestTransport) Purge(
	context.Context, PurgeRequest,
) (*PurgeResult, error) {
	return t.purgeResult, t.purgeErr
}

func (t *mcpTestTransport) PlanPurge(
	context.Context, PurgePlanOptions,
) (*PurgePlan, error) {
	return t.planResult, t.planErr
}

type bearerRoundTripper struct {
	base  http.RoundTripper
	token string
}

func (r bearerRoundTripper) RoundTrip(
	request *http.Request,
) (*http.Response, error) {
	clone := request.Clone(request.Context())
	clone.Header.Set("Authorization", "Bearer "+r.token)
	return r.base.RoundTrip(clone)
}

func TestMCPInlineAssetsRejectDecodedLimitBeforeAllocation(t *testing.T) {
	encoded := strings.Repeat("A", base64.StdEncoding.EncodedLen(
		int(maxMCPInlineAssetBytes)+1,
	))
	_, err := mcpInlineDocument(mcpUploadDocumentInput{
		Content: "# Plan\n",
		Assets: []mcpDocumentAssetInput{{
			Path: "large.bin", ContentBase64: encoded,
		}},
	}, "none", false)
	if err == nil || !strings.Contains(err.Error(), "decoded aggregate limit") {
		t.Fatalf("error = %v", err)
	}
}

func TestOpenMCPDocumentFilesUsesDeclaredSymlinkEntryName(t *testing.T) {
	root := t.TempDir()
	realEntry := filepath.Join(root, "real.md")
	declaredEntry := filepath.Join(root, "declared.md")
	member := filepath.Join(root, "docs", "member.md")
	if err := os.MkdirAll(filepath.Dir(member), 0o700); err != nil {
		t.Fatal(err)
	}
	for name, body := range map[string]string{
		realEntry: "# Entry\n", member: "# Member\n",
	} {
		if err := os.WriteFile(name, []byte(body), 0o600); err != nil {
			t.Fatal(err)
		}
	}
	if err := os.Symlink(realEntry, declaredEntry); err != nil {
		t.Skipf("create symlink: %v", err)
	}
	opened, err := openMCPDocumentFiles(mcpUploadDocumentFilesInput{
		EntryPath: declaredEntry, PagePaths: []string{member},
	})
	if err != nil {
		t.Fatal(err)
	}
	defer opened.close()
	if opened.input.Entry.Path != "declared.md" ||
		len(opened.input.Pages) != 1 || opened.input.Pages[0].Path != "docs/member.md" {
		t.Fatalf("document paths = %+v", opened.input)
	}
}

func TestOpenMCPDocumentFilesRejectsResolvedMemberEscape(t *testing.T) {
	root := t.TempDir()
	outside := t.TempDir()
	entry := filepath.Join(root, "plan.md")
	target := filepath.Join(outside, "member.md")
	link := filepath.Join(root, "member.md")
	if err := os.WriteFile(entry, []byte("# Entry\n"), 0o600); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(target, []byte("# Outside\n"), 0o600); err != nil {
		t.Fatal(err)
	}
	if err := os.Symlink(target, link); err != nil {
		t.Skipf("create symlink: %v", err)
	}
	_, err := openMCPDocumentFiles(mcpUploadDocumentFilesInput{
		EntryPath: entry, PagePaths: []string{link},
	})
	if err == nil || !strings.Contains(err.Error(), "resolves outside") {
		t.Fatalf("error = %v", err)
	}
}

func TestMCPFileLimitCapsHostedTools(t *testing.T) {
	for _, tt := range []struct {
		name               string
		requested, ceiling int
		hosted             bool
		want               int
	}{
		{"local default", 0, 0, false, 0},
		{"local disabled", -1, 0, false, -1},
		{"local above default", 5000, 0, false, 5000},
		{"hosted default ceiling", 0, 0, true, DefaultMaxFiles},
		{"hosted zero under higher ceiling", 0, 2000, true, DefaultMaxFiles},
		{"hosted zero under lower ceiling", 0, 500, true, 500},
		{"hosted cannot disable", -1, 2000, true, 2000},
		{"hosted lower request", 10, 2000, true, 10},
		{"hosted request above ceiling", 5000, 2000, true, 2000},
	} {
		t.Run(tt.name, func(t *testing.T) {
			if got := mcpFileLimit(tt.requested, tt.hosted, tt.ceiling); got != tt.want {
				t.Fatalf("mcpFileLimit(%d, %t, %d) = %d, want %d",
					tt.requested, tt.hosted, tt.ceiling, got, tt.want)
			}
		})
	}
}
