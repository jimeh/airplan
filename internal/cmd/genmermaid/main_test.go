package main

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestRunGeneratesAndChecksPin(t *testing.T) {
	dir := t.TempDir()
	manifestPath := filepath.Join(dir, "mermaid.json")
	outputPath := filepath.Join(dir, "mermaid_generated.go")
	manifest := `{"package":"@mermaid-js/mermaid-max","version":"11.16.0",` +
		`"released_at":"2026-06-25T11:30:40.280Z"}`
	if err := os.WriteFile(manifestPath, []byte(manifest), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := run(manifestPath, outputPath, false); err != nil {
		t.Fatal(err)
	}
	generated, err := os.ReadFile(outputPath)
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(string(generated), `MermaidVersion = "11.16.0"`) {
		t.Fatalf("generated pin missing: %s", generated)
	}
	for _, part := range []string{
		`"https://cdn.jsdelivr.net/npm/@mermaid-js/mermaid-max@"`,
		`"/dist/mermaid-max.esm.min.mjs"`,
	} {
		if !strings.Contains(string(generated), part) {
			t.Fatalf("generated module URL lacks %s: %s", part, generated)
		}
	}
	if err := run(manifestPath, outputPath, true); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(outputPath, []byte("stale"), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := run(manifestPath, outputPath, true); err == nil {
		t.Fatal("check accepted stale output")
	}
}

func TestRunRejectsInvalidPin(t *testing.T) {
	for name, pin := range map[string]string{
		"prerelease version": `"package":"@mermaid-js/mermaid-max","version":"13.1.0-rc.1"`,
		"other package":      `"package":"mermaid","version":"13.0.0"`,
	} {
		t.Run(name, func(t *testing.T) {
			dir := t.TempDir()
			manifestPath := filepath.Join(dir, "mermaid.json")
			manifest := `{` + pin + `,"released_at":"2026-07-01T00:00:00Z"}`
			if err := os.WriteFile(manifestPath, []byte(manifest), 0o644); err != nil {
				t.Fatal(err)
			}
			if err := run(manifestPath, filepath.Join(dir, "out.go"), false); err == nil {
				t.Fatal("invalid pin accepted")
			}
		})
	}
}
