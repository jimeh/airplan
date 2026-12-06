package airplan

import (
	"bytes"
	"context"
	"errors"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func TestClientOperationsRejectUninitializedClient(t *testing.T) {
	tests := []struct {
		name string
		call func(*Client) error
	}{
		{
			name: "upload",
			call: func(client *Client) error {
				_, err := client.Upload(context.Background(), Input{})
				return err
			},
		},
		{
			name: "list remote",
			call: func(client *Client) error {
				_, err := client.ListRemote(context.Background())
				return err
			},
		},
		{
			name: "inspect upload",
			call: func(client *Client) error {
				_, err := client.InspectUpload(context.Background(), "key")
				return err
			},
		},
		{
			name: "inspect remote uploads",
			call: func(client *Client) error {
				_, err := client.InspectRemoteUploads(
					context.Background(), nil, 0,
				)
				return err
			},
		},
		{
			name: "sync manifest",
			call: func(client *Client) error {
				_, err := client.SyncManifest(
					context.Background(), SyncManifestOptions{},
				)
				return err
			},
		},
		{
			name: "get upload",
			call: func(client *Client) error {
				_, err := client.GetUpload(
					context.Background(), "key", GetOptions{},
				)
				return err
			},
		},
		{
			name: "delete upload",
			call: func(client *Client) error {
				_, err := client.DeleteUpload(context.Background(), "key")
				return err
			},
		},
	}

	for _, tt := range tests {
		t.Run(tt.name+" on zero value", func(t *testing.T) {
			if err := tt.call(&Client{}); !errors.Is(err, ErrUninitializedClient) {
				t.Fatalf("error = %v, want ErrUninitializedClient", err)
			}
		})
		t.Run(tt.name+" on nil receiver", func(t *testing.T) {
			if err := tt.call(nil); !errors.Is(err, ErrUninitializedClient) {
				t.Fatalf("error = %v, want ErrUninitializedClient", err)
			}
		})
	}
}

func TestPublicOperationsRejectNilContext(t *testing.T) {
	//nolint:staticcheck // The public boundary must reject a nil context.
	if _, err := New(nil, &Config{}); err == nil ||
		!strings.Contains(err.Error(), "nil context") {
		t.Fatalf("New(nil) error = %v", err)
	}
	//nolint:staticcheck // The public boundary must reject a nil context.
	if _, err := RenderInput(nil, Input{}, RenderInputOptions{}); err == nil ||
		!strings.Contains(err.Error(), "nil context") {
		t.Fatalf("RenderInput(nil) error = %v", err)
	}

	client := &Client{cfg: &Config{}, st: &storage{}}
	tests := []struct {
		name string
		call func() error
	}{
		{"upload", func() error {
			//nolint:staticcheck // The public boundary must reject a nil context.
			_, err := client.Upload(nil, Input{})
			return err
		}},
		{"list remote", func() error {
			//nolint:staticcheck // The public boundary must reject a nil context.
			_, err := client.ListRemote(nil)
			return err
		}},
		{"inspect upload", func() error {
			//nolint:staticcheck // The public boundary must reject a nil context.
			_, err := client.InspectUpload(nil, "key")
			return err
		}},
		{"inspect remote uploads", func() error {
			//nolint:staticcheck // The public boundary must reject a nil context.
			_, err := client.InspectRemoteUploads(nil, nil, 0)
			return err
		}},
		{"sync manifest", func() error {
			//nolint:staticcheck // The public boundary must reject a nil context.
			_, err := client.SyncManifest(nil, SyncManifestOptions{})
			return err
		}},
		{"get upload", func() error {
			//nolint:staticcheck // The public boundary must reject a nil context.
			_, err := client.GetUpload(nil, "key", GetOptions{})
			return err
		}},
		{"delete upload", func() error {
			//nolint:staticcheck // The public boundary must reject a nil context.
			_, err := client.DeleteUpload(nil, "key")
			return err
		}},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if err := tt.call(); err == nil ||
				!strings.Contains(err.Error(), "nil context") {
				t.Fatalf("error = %v, want nil context", err)
			}
		})
	}
}

func TestKeyFromURLOrKeyReturnsErrInvalidTarget(t *testing.T) {
	cfg := &Config{
		Endpoint:      "https://s3.example.com",
		Bucket:        "plans",
		PublicBaseURL: "https://plans.example.com",
		KeyPrefix:     "team/docs",
	}
	dir := strings.Repeat("a", 26)
	for _, tt := range []struct {
		name string
		in   string
	}{
		{name: "empty", in: ""},
		{name: "not an airplan key", in: "plain/path/file.html"},
		{name: "outside key prefix", in: "team/other/" + dir + "/plan.html"},
		{name: "wrong host", in: "https://other.example.com/team/docs/" + dir + "/plan.html"},
		{name: "wrong bucket", in: "https://s3.example.com/other/team/docs/" + dir + "/plan.html"},
		{name: "unsupported scheme", in: "ftp://plans.example.com/team/docs/" + dir + "/plan.html"},
	} {
		t.Run(tt.name, func(t *testing.T) {
			_, err := KeyFromURLOrKey(cfg, tt.in)
			if !errors.Is(err, ErrInvalidTarget) {
				t.Fatalf("KeyFromURLOrKey(%q) error = %v, want ErrInvalidTarget", tt.in, err)
			}
			if errors.Is(err, ErrNotFound) {
				t.Fatalf("KeyFromURLOrKey(%q) unexpectedly matched ErrNotFound: %v", tt.in, err)
			}
		})
	}
}

func TestClientManagementOperationsMatchNotFoundAndInvalidTarget(t *testing.T) {
	ctx := context.Background()
	storageDir := t.TempDir()
	manifestPath := filepath.Join(t.TempDir(), "manifest.jsonl")

	newLocalClient := func(disableManifest bool) *Client {
		t.Helper()
		client, err := New(ctx, &Config{
			Backend:         BackendLocal,
			StorageDir:      storageDir,
			PublicBaseURL:   "https://plans.example.com",
			ManifestPath:    manifestPath,
			DisableManifest: disableManifest,
			Repository:      "none",
		})
		if err != nil {
			t.Fatal(err)
		}
		return client
	}

	client := newLocalClient(false)
	statelessClient := newLocalClient(true)

	mdDoc, err := client.Upload(ctx, Input{
		Reader: strings.NewReader("# Plan\n\nBody.\n"),
		Name:   "plan.md",
	})
	if err != nil {
		t.Fatal(err)
	}
	htmlDoc, err := client.Upload(ctx, Input{
		Reader: strings.NewReader("<!doctype html><title>HTML</title><h1>Hi</h1>"),
		Name:   "page.html",
		Format: "html",
	})
	if err != nil {
		t.Fatal(err)
	}
	collection, err := client.UploadFiles(ctx, FilesInput{
		Files: []FileInput{{
			Name:   "notes.txt",
			Reader: strings.NewReader("notes\n"),
			Size:   6,
		}},
	})
	if err != nil {
		t.Fatal(err)
	}
	missingPayloadDoc, err := client.Upload(ctx, Input{
		Reader: strings.NewReader("# Missing payload\n"),
		Name:   "missing-payload.md",
	})
	if err != nil {
		t.Fatal(err)
	}
	if err := client.st.deleteObject(ctx, missingPayloadDoc.Key); err != nil {
		t.Fatal(err)
	}
	missingSourceDoc, err := client.Upload(ctx, Input{
		Reader: strings.NewReader("# Missing source\n"),
		Name:   "missing-source.md",
	})
	if err != nil {
		t.Fatal(err)
	}
	if err := client.st.deleteObject(ctx, missingSourceDoc.SourceKey); err != nil {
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

	newerBuiltinDoc, err := client.Upload(ctx, Input{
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

	newerChainRev1, err := client.Upload(ctx, Input{
		Reader: strings.NewReader("# Newer Chain\n\nFirst.\n"),
		Name:   "plan.md",
	})
	if err != nil {
		t.Fatal(err)
	}
	newerChainRev2, err := client.UpdateDocument(ctx, UpdateDocumentInput{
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
	if err := client.st.deleteObject(ctx, newerChainRev1.ID+"/"+VersionsFilename); err != nil {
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
	if err := client.st.put(ctx, object{
		Key:         v3MissingSourceDir + "/" + MarkerFilename,
		Body:        v3MarkerBody,
		ContentType: markerContentType,
	}); err != nil {
		t.Fatal(err)
	}
	if err := client.st.put(ctx, object{
		Key:         v3MissingSourceDir + "/plan.html",
		Body:        v3Page,
		ContentType: pageContentType,
	}); err != nil {
		t.Fatal(err)
	}
	v3MissingSourceURL := "https://plans.example.com/" + v3MissingSourceDir + "/plan.html"

	missingDir := strings.Repeat("z", 26)
	missingURL := "https://plans.example.com/" + missingDir + "/plan.html"

	// Create a missing-marker upload that still has an active manifest record so
	// undeclared child targets under it still report ErrInvalidTarget.
	reconcilableMissingDir := strings.Repeat("y", 26)
	if err := appendManifestRecord(ctx, manifestPath, ManifestRecord{
		Type:          "upload",
		Time:          mdDoc.CreatedAt,
		Key:           reconcilableMissingDir + "/plan.html",
		MarkerKey:     reconcilableMissingDir + "/" + MarkerFilename,
		URL:           "https://plans.example.com/" + reconcilableMissingDir + "/plan.html",
		Bucket:        client.cfg.Bucket,
		Kind:          string(UploadKindDocument),
		Bytes:         1,
		MarkerVersion: MarkerVersion,
	}); err != nil {
		t.Fatal(err)
	}

	assertSentinel := func(t *testing.T, name string, err, want, avoid error) {
		t.Helper()
		if !errors.Is(err, want) {
			t.Fatalf("%s: error = %v, want %v", name, err, want)
		}
		if avoid != nil && errors.Is(err, avoid) {
			t.Fatalf("%s: error = %v unexpectedly matched %v", name, err, avoid)
		}
	}

	t.Run("InspectUpload", func(t *testing.T) {
		for _, target := range []string{missingDir, missingURL} {
			_, err := client.InspectUpload(ctx, target)
			assertSentinel(t, "missing "+target, err, ErrNotFound, ErrInvalidTarget)
		}
		for _, target := range []string{
			"",
			"not-an-airplan-key",
			mdDoc.ID + "/nested/file.txt",
			mdDoc.ID + "/undeclared.txt",
		} {
			_, err := client.InspectUpload(ctx, target)
			assertSentinel(t, "invalid "+target, err, ErrInvalidTarget, ErrNotFound)
		}
	})

	t.Run("GetUpload and GetUploadTo", func(t *testing.T) {
		_, err := client.GetUpload(ctx, missingDir, GetOptions{})
		assertSentinel(t, "missing marker", err, ErrNotFound, ErrInvalidTarget)

		var dst bytes.Buffer
		_, err = client.GetUploadTo(ctx, missingDir, GetOptions{}, &dst)
		assertSentinel(t, "GetUploadTo missing marker", err, ErrNotFound, ErrInvalidTarget)

		_, err = client.GetUpload(ctx, missingPayloadDoc.ID, GetOptions{})
		assertSentinel(t, "missing payload", err, ErrNotFound, ErrInvalidTarget)

		dst.Reset()
		_, err = client.GetUploadTo(ctx, missingPayloadDoc.ID, GetOptions{}, &dst)
		assertSentinel(t, "GetUploadTo missing payload", err, ErrNotFound, ErrInvalidTarget)

		for _, tc := range []struct {
			name   string
			target string
			opts   GetOptions
		}{
			{name: "empty target", target: ""},
			{name: "bad target", target: "not-an-airplan-key"},
			{name: "undeclared child", target: mdDoc.ID + "/undeclared.txt"},
			{name: "undeclared source", target: htmlDoc.ID, opts: GetOptions{Source: true}},
			{name: "selector with explicit child", target: mdDoc.Key, opts: GetOptions{Source: true}},
		} {
			_, err := client.GetUpload(ctx, tc.target, tc.opts)
			assertSentinel(t, tc.name, err, ErrInvalidTarget, ErrNotFound)

			dst.Reset()
			_, err = client.GetUploadTo(ctx, tc.target, tc.opts, &dst)
			assertSentinel(t, "GetUploadTo "+tc.name, err, ErrInvalidTarget, ErrNotFound)
		}
	})

	t.Run("DeleteUpload and DeleteUploadWithOptions", func(t *testing.T) {
		_, err := client.DeleteUpload(ctx, missingDir)
		assertSentinel(t, "DeleteUpload missing", err, ErrNotFound, ErrInvalidTarget)

		_, err = client.DeleteUploadWithOptions(ctx, missingURL, DeleteOptions{Force: true})
		assertSentinel(t, "DeleteUploadWithOptions missing", err, ErrNotFound, ErrInvalidTarget)

		_, err = statelessClient.DeleteUpload(ctx, missingDir)
		assertSentinel(t, "stateless DeleteUpload missing", err, ErrNotFound, ErrInvalidTarget)

		for _, target := range []string{
			"",
			"not-an-airplan-key",
			mdDoc.ID + "/undeclared.txt",
			reconcilableMissingDir + "/undeclared.txt",
		} {
			_, err := client.DeleteUpload(ctx, target)
			assertSentinel(t, "DeleteUpload invalid "+target, err, ErrInvalidTarget, ErrNotFound)

			_, err = client.DeleteUploadWithOptions(ctx, target, DeleteOptions{Force: true})
			assertSentinel(t, "DeleteUploadWithOptions invalid "+target, err, ErrInvalidTarget, ErrNotFound)
		}
	})

	t.Run("ProtectUpload and UnprotectUpload", func(t *testing.T) {
		_, err := client.ProtectUpload(ctx, missingDir, "keep")
		assertSentinel(t, "ProtectUpload missing", err, ErrNotFound, ErrInvalidTarget)

		_, err = client.UnprotectUpload(ctx, missingURL)
		assertSentinel(t, "UnprotectUpload missing", err, ErrNotFound, ErrInvalidTarget)

		for _, target := range []string{
			"",
			"not-an-airplan-key",
			mdDoc.ID + "/undeclared.txt",
		} {
			_, err := client.ProtectUpload(ctx, target, "")
			assertSentinel(t, "ProtectUpload invalid "+target, err, ErrInvalidTarget, ErrNotFound)

			_, err = client.UnprotectUpload(ctx, target)
			assertSentinel(t, "UnprotectUpload invalid "+target, err, ErrInvalidTarget, ErrNotFound)
		}
	})

	t.Run("CreateDocumentRevision and UpdateDocument", func(t *testing.T) {
		newRev := func(target string) CreateDocumentRevisionInput {
			return CreateDocumentRevisionInput{
				Target: target,
				Document: DocumentInput{
					Entry: PageInput{
						Reader: strings.NewReader("# Plan\n\nUpdated.\n"),
						Path:   "plan.md",
					},
				},
			}
		}
		newLegacy := func(target string) UpdateDocumentInput {
			return UpdateDocumentInput{
				Target: target,
				Input: Input{
					Reader: strings.NewReader("# Plan\n\nUpdated.\n"),
					Name:   "plan.md",
				},
			}
		}

		_, err := client.CreateDocumentRevision(ctx, newRev(missingURL))
		assertSentinel(t, "CreateDocumentRevision missing", err, ErrNotFound, ErrInvalidTarget)

		_, err = client.UpdateDocument(ctx, newLegacy(missingURL))
		assertSentinel(t, "UpdateDocument missing", err, ErrNotFound, ErrInvalidTarget)

		_, err = client.CreateDocumentRevision(ctx, newRev(v3MissingSourceURL))
		assertSentinel(t, "CreateDocumentRevision v3 missing source", err, ErrNotFound, ErrInvalidTarget)

		_, err = client.UpdateDocument(ctx, newLegacy(v3MissingSourceURL))
		assertSentinel(t, "UpdateDocument v3 missing source", err, ErrNotFound, ErrInvalidTarget)

		for _, target := range []string{
			"",
			"   ",
			"not-an-airplan-key",
			mdDoc.ID + "/undeclared.txt",
			htmlDoc.ID + "/typo.html",
			collection.ID + "/typo.html",
			htmlDoc.URL,
			collection.URL,
			customDoc.URL,
			olderCustomDoc.URL,
			damagedOlderCustomDoc.URL,
			missingPageCustomDoc.URL,
			newerBuiltinDoc.URL,
			customChainLatestRev1.URL,
			customChainLatestRev2.URL,
			customChainPrevRev1.URL,
			customChainPrevRev2.URL,
			customChainReplicaRev1.URL,
			customChainReplicaRev2.URL,
			customChainRev1MetaRev1.URL,
			customChainRev1MetaRev2.URL,
			newerChainRev1.URL,
			newerChainRev2.URL,
		} {
			_, err := client.CreateDocumentRevision(ctx, newRev(target))
			assertSentinel(t, "CreateDocumentRevision invalid "+target, err, ErrInvalidTarget, ErrNotFound)

			_, err = client.UpdateDocument(ctx, newLegacy(target))
			assertSentinel(t, "UpdateDocument invalid "+target, err, ErrInvalidTarget, ErrNotFound)
		}

		_, err = client.CreateDocumentRevision(ctx, CreateDocumentRevisionInput{
			Target: customDoc.URL,
			Document: DocumentInput{
				Entry: PageInput{
					Reader: strings.NewReader("# Custom\n\nInitial.\n"),
					Path:   "plan.md",
				},
			},
		})
		assertSentinel(t, "CreateDocumentRevision identical custom template mismatch", err, ErrInvalidTarget, ErrNotFound)

		_, err = client.UpdateDocument(ctx, UpdateDocumentInput{
			Target: customDoc.URL,
			Input: Input{
				Reader: strings.NewReader("# Custom\n\nInitial.\n"),
				Name:   "plan.md",
			},
		})
		assertSentinel(t, "UpdateDocument identical custom template mismatch", err, ErrInvalidTarget, ErrNotFound)

		mismatchRev := newRev(mdDoc.URL)
		mismatchRev.Document.Entry.Path = "other.md"
		_, err = client.CreateDocumentRevision(ctx, mismatchRev)
		assertSentinel(t, "CreateDocumentRevision filename mismatch", err, ErrInvalidTarget, ErrNotFound)

		mismatchLegacy := newLegacy(mdDoc.URL)
		mismatchLegacy.Input.Name = "other.md"
		_, err = client.UpdateDocument(ctx, mismatchLegacy)
		assertSentinel(t, "UpdateDocument filename mismatch", err, ErrInvalidTarget, ErrNotFound)
	})

	t.Run("PlanUpgradeDocument and UpgradeDocument", func(t *testing.T) {
		for _, target := range []string{"", "   ", "not-an-airplan-key"} {
			_, err := client.PlanUpgradeDocument(ctx, target, UpgradeDocumentOptions{})
			assertSentinel(t, "PlanUpgradeDocument invalid "+target, err, ErrInvalidTarget, ErrNotFound)
		}
		for _, force := range []bool{false, true} {
			_, err := client.PlanUpgradeDocument(ctx, mdDoc.ID+"/typo.html", UpgradeDocumentOptions{Force: force})
			assertSentinel(t, "PlanUpgradeDocument undeclared child", err, ErrInvalidTarget, ErrNotFound)
		}

		missingPlan, err := client.PlanUpgradeDocument(ctx, missingDir, UpgradeDocumentOptions{})
		if err != nil {
			t.Fatalf("PlanUpgradeDocument missing error = %v", err)
		}
		if missingPlan.State != UpgradeStateMissing {
			t.Fatalf("missingPlan.State = %q, want %q", missingPlan.State, UpgradeStateMissing)
		}

		_, err = client.PlanUpgradeDocument(ctx, missingSourceDoc.ID, UpgradeDocumentOptions{})
		assertSentinel(t, "PlanUpgradeDocument missing source", err, ErrNotFound, ErrInvalidTarget)

		_, err = client.UpgradeDocument(ctx, *missingPlan)
		assertSentinel(t, "UpgradeDocument missing plan", err, ErrNotFound, ErrInvalidTarget)

		_, err = client.UpgradeDocument(ctx, UpgradeDocumentPlan{
			Target: missingDir,
			State:  UpgradeStateCurrent,
		})
		assertSentinel(t, "UpgradeDocument stale missing target", err, ErrNotFound, ErrInvalidTarget)

		for _, plan := range []UpgradeDocumentPlan{
			{Target: "", State: UpgradeStateCurrent},
			{Target: "not-an-airplan-key", State: UpgradeStateCurrent},
			{Target: htmlDoc.URL, State: UpgradeStateIneligible},
			{Target: htmlDoc.URL, State: UpgradeStateCurrent},
			{Target: collection.URL, State: UpgradeStateCurrent},
		} {
			_, err := client.UpgradeDocument(ctx, plan)
			assertSentinel(t, "UpgradeDocument invalid "+plan.Target, err, ErrInvalidTarget, ErrNotFound)
		}
	})
}
