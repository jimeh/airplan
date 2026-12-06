package cli

import (
	"encoding/json"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"testing"
)

// The local backend runs the same commands as s3 against a storage
// directory. Its manifest records must be tied to that directory, so the
// test switches directories between commands and expects each to see only
// its own uploads.
func TestLocalBackendCommandsAreScopedToTheStorageDirectory(t *testing.T) {
	isolateEnv(t)
	t.Setenv("AIRPLAN_ACCESS_KEY_ID", "")
	t.Setenv("AIRPLAN_SECRET_ACCESS_KEY", "")
	t.Setenv("AIRPLAN_REPO", "none")
	t.Setenv("AIRPLAN_BACKEND", "local")
	t.Setenv("AIRPLAN_PUBLIC_BASE_URL", "https://plans.example.com")

	root := t.TempDir()
	first := filepath.Join(root, "first")
	second := filepath.Join(root, "second")
	document := filepath.Join(root, "plan.md")
	if err := os.WriteFile(document, []byte("# Local Plan\n\nBody.\n"), 0o600); err != nil {
		t.Fatal(err)
	}
	useStorage := func(dir string) {
		t.Setenv("AIRPLAN_STORAGE_DIR", dir)
	}
	listedUploads := func() int {
		t.Helper()

		stdout, _, err := executeCommand(t, "", "", "list", "--json")
		if err != nil {
			t.Fatalf("list: %v", err)
		}
		var records []struct {
			Bucket string `json:"bucket"`
		}
		if err := json.Unmarshal([]byte(stdout), &records); err != nil {
			t.Fatalf("decode list output %q: %v", stdout, err)
		}
		for _, record := range records {
			if record.Bucket != first {
				t.Fatalf("record bucket = %q, want the storage directory %q", record.Bucket, first)
			}
		}
		return len(records)
	}

	useStorage(first)
	stdout, _, err := executeCommand(t, "", "", document)
	if err != nil {
		t.Fatalf("upload: %v", err)
	}
	url := strings.TrimSpace(stdout)
	if !strings.HasPrefix(url, "https://plans.example.com/") ||
		!strings.HasSuffix(url, "/plan.html") || strings.Count(stdout, "\n") != 1 {
		t.Fatalf("upload stdout = %q, want one public URL", stdout)
	}
	if _, err := os.Stat(filepath.Join(first, "objects")); err != nil {
		t.Fatalf("storage directory was not created on first write: %v", err)
	}

	if count := listedUploads(); count != 1 {
		t.Fatalf("list reported %d uploads, want 1", count)
	}

	// Plain list is scoped by profile, so a second storage directory selected
	// at the root level sees the same manifest. Sync is where that shared
	// file could do damage: it tombstones records whose marker is missing
	// from the listing, and the first directory's upload is missing from the
	// second directory's listing. The storage directory recorded as the
	// bucket must keep those records out of the second directory's scope.
	useStorage(second)
	if _, _, err := executeCommand(t, "", "", "sync"); err != nil {
		t.Fatalf("sync against another storage directory: %v", err)
	}
	manifest, err := os.ReadFile(filepath.Join(
		os.Getenv("XDG_STATE_HOME"), "airplan", "manifest.jsonl",
	))
	if err != nil {
		t.Fatal(err)
	}
	if strings.Contains(string(manifest), `"type":"delete"`) {
		t.Fatalf("sync tombstoned another storage directory's upload:\n%s", manifest)
	}
	useStorage(first)
	if count := listedUploads(); count != 1 {
		t.Fatalf("list reported %d uploads after syncing another directory, want 1", count)
	}

	useStorage(first)
	stdout, _, err = executeCommand(t, "", "", "list", "--remote")
	if err != nil {
		t.Fatalf("list --remote: %v", err)
	}
	if strings.Count(stdout, "plan.html") != 1 {
		t.Fatalf("list --remote stdout = %q, want the uploaded page", stdout)
	}
	if _, _, err := executeCommand(t, "", "", "show", url); err != nil {
		t.Fatalf("show: %v", err)
	}
	if _, _, err := executeCommand(t, "", "", "delete", url); err != nil {
		t.Fatalf("delete: %v", err)
	}
	stdout, _, err = executeCommand(t, "", "", "list", "--remote")
	if err != nil {
		t.Fatalf("list --remote after delete: %v", err)
	}
	if strings.Contains(stdout, "plan.html") {
		t.Fatalf("list --remote still shows the deleted page: %q", stdout)
	}
}

func TestLocalBackendReportsNoCredentials(t *testing.T) {
	isolateEnv(t)
	// A real temporary directory is absolute in the platform's own form, so
	// the resolved value the command prints is the same string on Windows.
	storage := filepath.Join(t.TempDir(), "plans")
	t.Setenv("AIRPLAN_BACKEND", "local")
	t.Setenv("AIRPLAN_STORAGE_DIR", storage)
	t.Setenv("AIRPLAN_PUBLIC_BASE_URL", "https://plans.example.com")

	stdout, _, err := executeCommand(t, "", "", "config", "show")
	if err != nil {
		t.Fatal(err)
	}
	// The bucket row is the storage directory and must name the source of
	// storage_dir, not read as an unset field.
	for _, want := range [][]string{
		{"backend", "local", "AIRPLAN_BACKEND"},
		{"bucket", storage, "AIRPLAN_STORAGE_DIR"},
		{"storage_dir", storage, "AIRPLAN_STORAGE_DIR"},
	} {
		row := regexp.MustCompile(`(?m)^` + want[0] + `\s+.*$`).FindString(stdout)
		for _, column := range want[1:] {
			if row == "" || !strings.Contains(row, column) {
				t.Fatalf("config show row %q lacks %q:\n%s", want[0], column, stdout)
			}
		}
	}
	if !strings.Contains(stdout, "none (local storage needs no credentials)") {
		t.Fatalf("config show output lacks the credential mode:\n%s", stdout)
	}
}

func TestLocalBackendIsRejectedWithoutPublicBaseURL(t *testing.T) {
	isolateEnv(t)
	t.Setenv("AIRPLAN_BACKEND", "local")
	t.Setenv("AIRPLAN_STORAGE_DIR", filepath.Join(t.TempDir(), "plans"))
	t.Setenv("AIRPLAN_REPO", "none")

	_, _, err := executeCommand(t, "# Plan\n", "", "--format", "md")
	if err == nil || !strings.Contains(err.Error(), "public_base_url") {
		t.Fatalf("upload without public_base_url = %v, want a missing-field error", err)
	}
}
