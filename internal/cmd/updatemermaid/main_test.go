package main

import (
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

type roundTripFunc func(*http.Request) (*http.Response, error)

func (f roundTripFunc) RoundTrip(req *http.Request) (*http.Response, error) {
	return f(req)
}

func TestUpdateMinimumAge(t *testing.T) {
	now := time.Date(2026, 7, 11, 12, 0, 0, 0, time.UTC)
	for _, tc := range []struct {
		name      string
		published time.Time
		wantProbe bool
	}{
		{"exactly eligible", now.Add(-72 * time.Hour), true},
		{"one nanosecond too new", now.Add(-72*time.Hour + time.Nanosecond), false},
	} {
		t.Run(tc.name, func(t *testing.T) {
			withManifest(t, `{"package":"@mermaid-js/mermaid-max","version":"11.15.0",`+
				`"released_at":"2026-06-01T00:00:00Z"}`)
			probed := false
			client := &http.Client{Transport: roundTripFunc(
				func(req *http.Request) (*http.Response, error) {
					body := ""
					status := http.StatusOK
					if req.URL.Host == "registry.npmjs.org" {
						body = `{"dist-tags":{"latest":"11.16.0"},` +
							`"versions":{"11.15.0":{},"11.16.0":{}},"time":{` +
							`"11.15.0":"2026-06-01T00:00:00Z",` +
							`"11.16.0":"` + tc.published.Format(time.RFC3339Nano) + `"}}`
					} else {
						probed = true
						status = http.StatusPartialContent
					}
					return &http.Response{
						StatusCode: status,
						Status:     http.StatusText(status),
						Body:       io.NopCloser(strings.NewReader(body)),
					}, nil
				},
			)}
			if err := update(now, client, options{dryRun: true, major: majorFail}); err != nil {
				t.Fatal(err)
			}
			if probed != tc.wantProbe {
				t.Fatalf("CDN probe = %v, want %v", probed, tc.wantProbe)
			}
		})
	}
}

func TestUpdateFailsClosedOnIncompleteRegistry(t *testing.T) {
	now := time.Date(2026, 7, 11, 12, 0, 0, 0, time.UTC)
	const currentTime = `"11.15.0":"2026-06-01T00:00:00Z"`
	for _, tc := range []struct {
		name    string
		body    string
		wantErr string
	}{
		{
			name: "malformed latest time",
			body: `{"dist-tags":{"latest":"11.16.0"},` +
				`"versions":{"11.16.0":{}},"time":{"11.16.0":"not-a-time"}}`,
			wantErr: "malformed registry time for latest release",
		},
		{
			name: "malformed candidate time",
			body: `{"dist-tags":{"latest":"11.15.0"},` +
				`"versions":{"11.15.0":{},"11.16.0":{}},` +
				`"time":{` + currentTime + `,"11.16.0":"not-a-time"}}`,
			wantErr: "malformed registry time for 11.16.0",
		},
		{
			name: "missing candidate time",
			body: `{"dist-tags":{"latest":"11.15.0"},` +
				`"versions":{"11.15.0":{},"11.16.0":{}},"time":{` + currentTime + `}}`,
			wantErr: "npm registry time is missing for 11.16.0",
		},
		{
			name: "empty versions",
			body: `{"dist-tags":{"latest":"11.15.0"},` +
				`"versions":{},"time":{` + currentTime + `}}`,
			wantErr: "npm registry metadata is incomplete",
		},
	} {
		t.Run(tc.name, func(t *testing.T) {
			withManifest(t, `{"package":"@mermaid-js/mermaid-max","version":"11.15.0",`+
				`"released_at":"2026-06-01T00:00:00Z"}`)
			err := update(now, registryClient(tc.body),
				options{dryRun: true, major: majorFail})
			if err == nil || !strings.Contains(err.Error(), tc.wantErr) {
				t.Fatalf("error = %v, want %q", err, tc.wantErr)
			}
		})
	}
}

func TestUpdateRequestsScopedPackageMetadata(t *testing.T) {
	now := time.Date(2026, 7, 11, 12, 0, 0, 0, time.UTC)
	withManifest(t, `{"package":"@mermaid-js/mermaid-max","version":"11.15.0",`+
		`"released_at":"2026-06-01T00:00:00Z"}`)
	requested := ""
	client := &http.Client{Transport: roundTripFunc(
		func(req *http.Request) (*http.Response, error) {
			requested = req.URL.String()
			return nil, errors.New("stop after the registry request")
		},
	)}
	if err := update(now, client, options{dryRun: true, major: majorFail}); err == nil {
		t.Fatal("registry failure was ignored")
	}
	want := "https://registry.npmjs.org/@mermaid-js/mermaid-max"
	if requested != want {
		t.Fatalf("registry URL = %q, want %q", requested, want)
	}
}

func TestUpdateRejectsOtherPackageBeforeRegistryAccess(t *testing.T) {
	now := time.Date(2026, 7, 11, 12, 0, 0, 0, time.UTC)
	withManifest(t, `{"package":"mermaid","version":"11.15.0",`+
		`"released_at":"2026-06-01T00:00:00Z"}`)
	client := &http.Client{Transport: roundTripFunc(
		func(req *http.Request) (*http.Response, error) {
			t.Errorf("requested %s for an unexpected package", req.URL)
			return nil, errors.New("unexpected request")
		},
	)}
	err := update(now, client, options{dryRun: true, major: majorFail})
	if err == nil || !strings.Contains(err.Error(), `package "mermaid"`) {
		t.Fatalf("error = %v, want manifest package rejection", err)
	}
}

func TestRequirePackageVersion(t *testing.T) {
	matching := []byte(`{"devDependencies":{"@mermaid-js/mermaid-max":"11.16.1"}}`)
	if err := requirePackageVersion(matching, "11.16.1"); err != nil {
		t.Fatal(err)
	}
	if err := requirePackageVersion(matching, "11.17.0"); err == nil {
		t.Fatal("mismatched package version was accepted")
	}
}

func TestReplacePackageVersion(t *testing.T) {
	original := []byte("{\n  \"devDependencies\": {\n    \"@mermaid-js/mermaid-max\": \"11.16.1\"\n  }\n}\n")
	got, err := replacePackageVersion(original, "11.16.1", "11.17.0")
	if err != nil {
		t.Fatal(err)
	}
	want := strings.Replace(string(original), "11.16.1", "11.17.0", 1)
	if string(got) != want {
		t.Fatalf("updated package = %q, want %q", got, want)
	}
}

func TestUpdateSelectsEligibleReleaseBehindTooNewLatest(t *testing.T) {
	now := time.Date(2026, 7, 11, 12, 0, 0, 0, time.UTC)
	withManifest(t, `{"package":"@mermaid-js/mermaid-max","version":"11.14.0",`+
		`"released_at":"2026-06-01T00:00:00Z"}`)
	probedURL := ""
	client := &http.Client{Transport: roundTripFunc(
		func(req *http.Request) (*http.Response, error) {
			body := ""
			status := http.StatusOK
			if req.URL.Host == "registry.npmjs.org" {
				body = `{"dist-tags":{"latest":"11.16.0"},` +
					`"versions":{"11.14.0":{},"11.15.0":{},"11.16.0":{}},"time":{` +
					`"11.14.0":"2026-06-01T00:00:00Z",` +
					`"11.15.0":"` + now.Add(-72*time.Hour).Format(time.RFC3339Nano) + `",` +
					`"11.16.0":"` + now.Add(-24*time.Hour).Format(time.RFC3339Nano) + `"}}`
			} else {
				probedURL = req.URL.String()
				status = http.StatusPartialContent
			}
			return &http.Response{
				StatusCode: status,
				Status:     http.StatusText(status),
				Body:       io.NopCloser(strings.NewReader(body)),
			}, nil
		},
	)}
	if err := update(now, client, options{dryRun: true, major: majorFail}); err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(probedURL, "/npm/@mermaid-js/mermaid-max@11.15.0/") {
		t.Fatalf("probed URL = %q, want eligible 11.15.0", probedURL)
	}
}

func TestUpdateNewerMajorPolicy(t *testing.T) {
	now := time.Date(2026, 7, 11, 12, 0, 0, 0, time.UTC)
	eligibleAt := now.Add(-72 * time.Hour).Format(time.RFC3339Nano)
	tooNewAt := now.Add(-24 * time.Hour).Format(time.RFC3339Nano)
	for _, tc := range []struct {
		name      string
		current   string
		major12At string
		policy    majorPolicy
		wantProbe string
		wantMajor string
	}{
		{
			name: "fail updates same major then reports major", current: "11.14.0",
			major12At: eligibleAt, policy: majorFail,
			wantProbe: "11.15.0", wantMajor: "12.0.0",
		},
		{
			name: "fail reports major without same-major update", current: "11.15.0",
			major12At: eligibleAt, policy: majorFail, wantMajor: "12.0.0",
		},
		{
			name: "fail ignores major inside minimum age", current: "11.14.0",
			major12At: tooNewAt, policy: majorFail, wantProbe: "11.15.0",
		},
		{
			name: "warn updates same major without failing", current: "11.14.0",
			major12At: eligibleAt, policy: majorWarn, wantProbe: "11.15.0",
		},
		{
			name: "allow crosses to newest eligible major", current: "11.14.0",
			major12At: eligibleAt, policy: majorAllow, wantProbe: "12.0.0",
		},
	} {
		t.Run(tc.name, func(t *testing.T) {
			withManifest(t, `{"package":"@mermaid-js/mermaid-max","version":"`+tc.current+`",`+
				`"released_at":"2026-06-01T00:00:00Z"}`)
			probedURL := ""
			client := registryProbeClient(
				newerMajorRegistry(eligibleAt, tc.major12At, tooNewAt), &probedURL,
			)

			err := update(now, client, options{dryRun: true, major: tc.policy})

			var majorErr *newerMajorError
			if tc.wantMajor == "" {
				if err != nil {
					t.Fatal(err)
				}
			} else if !errors.As(err, &majorErr) || majorErr.version != tc.wantMajor {
				t.Fatalf("error = %v, want newer major %s", err, tc.wantMajor)
			}
			wantURL := ""
			if tc.wantProbe != "" {
				wantURL = "https://cdn.jsdelivr.net/npm/@mermaid-js/mermaid-max@" +
					tc.wantProbe + "/dist/mermaid-max.esm.min.mjs"
			}
			if probedURL != wantURL {
				t.Fatalf("probed URL = %q, want %q", probedURL, wantURL)
			}
		})
	}
}

func TestUpdateFailWritesSameMajorBeforeReportingMajor(t *testing.T) {
	now := time.Date(2026, 7, 11, 12, 0, 0, 0, time.UTC)
	eligibleAt := now.Add(-72 * time.Hour).Format(time.RFC3339Nano)
	withManifest(t, `{"package":"@mermaid-js/mermaid-max","version":"11.14.0",`+
		`"released_at":"2026-06-01T00:00:00Z"}`)
	probedURL := ""
	client := registryProbeClient(
		newerMajorRegistry(eligibleAt, eligibleAt, eligibleAt), &probedURL,
	)
	var applied []string
	record := func(_ map[string][]byte, _ string, next release) error {
		applied = append(applied, next.raw)
		return nil
	}

	err := update(now, client, options{major: majorFail, apply: record})

	if len(applied) != 1 || applied[0] != "11.15.0" {
		t.Fatalf("applied = %q, want same-major [11.15.0]", applied)
	}
	var majorErr *newerMajorError
	if !errors.As(err, &majorErr) || majorErr.version != "12.1.0" {
		t.Fatalf("error = %v, want newer major 12.1.0", err)
	}
}

func TestUpdateFailedApplyStillReportsMajor(t *testing.T) {
	now := time.Date(2026, 7, 11, 12, 0, 0, 0, time.UTC)
	eligibleAt := now.Add(-72 * time.Hour).Format(time.RFC3339Nano)
	tooNewAt := now.Add(-24 * time.Hour).Format(time.RFC3339Nano)
	withManifest(t, `{"package":"@mermaid-js/mermaid-max","version":"11.14.0",`+
		`"released_at":"2026-06-01T00:00:00Z"}`)
	probedURL := ""
	client := registryProbeClient(
		newerMajorRegistry(eligibleAt, eligibleAt, tooNewAt), &probedURL,
	)
	errApply := errors.New("apply failed")
	failing := func(map[string][]byte, string, release) error { return errApply }

	err := update(now, client, options{major: majorFail, apply: failing})

	if !errors.Is(err, errApply) {
		t.Fatalf("error = %v, want apply failure", err)
	}
	var majorErr *newerMajorError
	if !errors.As(err, &majorErr) || majorErr.version != "12.0.0" {
		t.Fatalf("error = %v, want newer major 12.0.0", err)
	}
}

func TestUpdateIgnoresWithdrawnReleases(t *testing.T) {
	now := time.Date(2026, 7, 11, 12, 0, 0, 0, time.UTC)
	eligibleAt := now.Add(-72 * time.Hour).Format(time.RFC3339Nano)
	withManifest(t, `{"package":"@mermaid-js/mermaid-max","version":"11.14.0",`+
		`"released_at":"2026-06-01T00:00:00Z"}`)
	probedURL := ""
	// 11.16.0 and 12.0.0 keep eligible timestamps after being withdrawn.
	client := registryProbeClient(`{"dist-tags":{"latest":"11.15.0"},`+
		`"versions":{"11.14.0":{},"11.15.0":{}},"time":{`+
		`"11.14.0":"2026-06-01T00:00:00Z",`+
		`"11.15.0":"`+eligibleAt+`",`+
		`"11.16.0":"`+eligibleAt+`",`+
		`"12.0.0":"`+eligibleAt+`"}}`, &probedURL)

	if err := update(now, client, options{dryRun: true, major: majorFail}); err != nil {
		t.Fatalf("withdrawn release was reported: %v", err)
	}
	if !strings.Contains(probedURL, "/npm/@mermaid-js/mermaid-max@11.15.0/") {
		t.Fatalf("probed URL = %q, want published 11.15.0", probedURL)
	}
}

func TestMajorPolicySet(t *testing.T) {
	var policy majorPolicy
	if err := policy.Set("allow"); err != nil || policy != majorAllow {
		t.Fatalf("Set(allow) = %v, policy %q", err, policy)
	}
	if err := policy.Set("cross"); err == nil {
		t.Fatal("unknown major policy was accepted")
	}
}

func TestRestoreFilesRestoresGoldenDirectory(t *testing.T) {
	old, err := os.Getwd()
	if err != nil {
		t.Fatal(err)
	}
	dir := t.TempDir()
	if err := os.Chdir(dir); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = os.Chdir(old) })

	originalPath := filepath.Join(
		"airplan", "testdata", "TestRenderMarkdownGolden", "original.html",
	)
	newPath := filepath.Join(
		"airplan", "testdata", "TestRenderMarkdownGolden", "new.html",
	)
	if err := os.MkdirAll(filepath.Dir(originalPath), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(originalPath, []byte("changed"), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(newPath, []byte("new"), 0o644); err != nil {
		t.Fatal(err)
	}

	if err := restoreFiles(map[string][]byte{
		originalPath: []byte("original"),
	}); err != nil {
		t.Fatal(err)
	}

	got, err := os.ReadFile(originalPath)
	if err != nil {
		t.Fatal(err)
	}
	if string(got) != "original" {
		t.Fatalf("restored contents = %q, want %q", got, "original")
	}
	if _, err := os.Stat(newPath); !os.IsNotExist(err) {
		t.Fatalf("new golden still exists: %v", err)
	}
}

func TestRestoreFilesReportsFailures(t *testing.T) {
	old, err := os.Getwd()
	if err != nil {
		t.Fatal(err)
	}
	dir := t.TempDir()
	if err := os.Chdir(dir); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = os.Chdir(old) })

	goldenDir := filepath.Join(
		"airplan", "testdata", "TestRenderMarkdownGolden",
	)
	removePath := filepath.Join(goldenDir, "new.html")
	if err := os.MkdirAll(removePath, 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(
		filepath.Join(removePath, "child"), []byte("data"), 0o644,
	); err != nil {
		t.Fatal(err)
	}
	restorePath := filepath.Join(goldenDir, "original")
	if err := os.MkdirAll(restorePath, 0o755); err != nil {
		t.Fatal(err)
	}

	err = restoreFiles(map[string][]byte{restorePath: []byte("original")})
	if err == nil {
		t.Fatal("restoreFiles succeeded despite remove and restore failures")
	}
	for _, path := range []string{removePath, restorePath} {
		if !strings.Contains(err.Error(), path) {
			t.Errorf("error %q does not mention %q", err, path)
		}
	}
}

func withManifest(t *testing.T, contents string) {
	t.Helper()
	old, err := os.Getwd()
	if err != nil {
		t.Fatal(err)
	}
	dir := t.TempDir()
	if err := os.MkdirAll(filepath.Join(dir, "internal", "deps"), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(dir, manifestPath),
		[]byte(contents), 0o644); err != nil {
		t.Fatal(err)
	}
	var current manifest
	if err := json.Unmarshal([]byte(contents), &current); err != nil {
		t.Fatal(err)
	}
	packageJSON := fmt.Sprintf(
		"{\n  \"devDependencies\": {\n    \"@mermaid-js/mermaid-max\": %q\n  }\n}\n",
		current.Version,
	)
	if err := os.WriteFile(filepath.Join(dir, packageJSONPath),
		[]byte(packageJSON), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(dir, bunLockPath),
		[]byte("placeholder\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	trackedPaths := []string{
		"airplan/mermaid_generated.go",
		"airplan/testdata/TestRenderMarkdownGolden/basic.html",
	}
	for _, path := range trackedPaths {
		full := filepath.Join(dir, path)
		if err := os.MkdirAll(filepath.Dir(full), 0o755); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(full, []byte("placeholder"), 0o644); err != nil {
			t.Fatal(err)
		}
	}
	if err := os.Chdir(dir); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = os.Chdir(old) })
}

// newerMajorRegistry returns registry metadata with an eligible 11.15.0, the
// given 12.0.0 and 12.1.0 publish times, and an eligible 13.0.0 prerelease.
func newerMajorRegistry(eligibleAt, major12At, minor12At string) string {
	return `{"dist-tags":{"latest":"12.1.0"},` +
		`"versions":{"11.14.0":{},"11.15.0":{},"12.0.0":{},"12.1.0":{},` +
		`"13.0.0-beta.1":{}},"time":{` +
		`"11.14.0":"2026-06-01T00:00:00Z",` +
		`"11.15.0":"` + eligibleAt + `",` +
		`"12.0.0":"` + major12At + `",` +
		`"12.1.0":"` + minor12At + `",` +
		`"13.0.0-beta.1":"` + eligibleAt + `"}}`
}

// registryProbeClient serves body as registry metadata and records the CDN
// probe URL.
func registryProbeClient(body string, probedURL *string) *http.Client {
	return &http.Client{Transport: roundTripFunc(
		func(req *http.Request) (*http.Response, error) {
			status := http.StatusOK
			responseBody := body
			if req.URL.Host != "registry.npmjs.org" {
				*probedURL = req.URL.String()
				status = http.StatusPartialContent
				responseBody = ""
			}
			return &http.Response{
				StatusCode: status,
				Status:     http.StatusText(status),
				Body:       io.NopCloser(strings.NewReader(responseBody)),
			}, nil
		},
	)}
}

func registryClient(body string) *http.Client {
	return &http.Client{Transport: roundTripFunc(
		func(*http.Request) (*http.Response, error) {
			return &http.Response{
				StatusCode: http.StatusOK, Status: "OK",
				Body: io.NopCloser(strings.NewReader(body)),
			}, nil
		},
	)}
}
