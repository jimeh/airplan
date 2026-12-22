// Command updatemermaid safely updates the repository's Mermaid pin.
package main

import (
	"bytes"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"io"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"sort"
	"strconv"
	"strings"
	"time"
)

const (
	manifestPath        = "internal/deps/mermaid.json"
	packageJSONPath     = "package.json"
	bunLockPath         = "bun.lock"
	renderGoldenPattern = "airplan/testdata/TestRenderMarkdownGolden/*.html"
	minimumAge          = 72 * time.Hour

	// mermaidPackage is the only npm package this command updates; the
	// manifest and package.json must both name it.
	mermaidPackage = "@mermaid-js/mermaid-max"
	registryURL    = "https://registry.npmjs.org/" + mermaidPackage
)

// moduleURL returns the browser module that built-in pages load for version.
func moduleURL(version string) string {
	return "https://cdn.jsdelivr.net/npm/" + mermaidPackage + "@" + version +
		"/dist/mermaid-max.esm.min.mjs"
}

type manifest struct {
	Package    string `json:"package"`
	Version    string `json:"version"`
	ReleasedAt string `json:"released_at"`
}

type registryDocument struct {
	DistTags map[string]string `json:"dist-tags"`
	// Versions lists published releases. Time can retain entries for
	// withdrawn releases, so only Versions decides which releases exist.
	Versions map[string]struct{} `json:"versions"`
	Time     map[string]string   `json:"time"`
}

type version struct{ major, minor, patch int }

type release struct {
	value version
	raw   string
	time  time.Time
}

// majorPolicy decides what happens when a newer Mermaid major is eligible.
type majorPolicy string

const (
	// majorFail updates within the current major, then fails so a newer
	// major cannot go unnoticed.
	majorFail majorPolicy = "fail"
	// majorWarn updates within the current major and only reports the newer
	// major on stderr.
	majorWarn majorPolicy = "warn"
	// majorAllow updates to the newest eligible release of any major.
	majorAllow majorPolicy = "allow"
)

func (p *majorPolicy) String() string { return string(*p) }

func (p *majorPolicy) Set(raw string) error {
	switch policy := majorPolicy(raw); policy {
	case majorFail, majorWarn, majorAllow:
		*p = policy
		return nil
	}
	return fmt.Errorf("must be %s, %s, or %s", majorFail, majorWarn, majorAllow)
}

// newerMajorError reports an eligible newer major after any same-major
// update attempt.
type newerMajorError struct{ version string }

func (e *newerMajorError) Error() string {
	return fmt.Sprintf(
		"Mermaid %s is an eligible new major release; review its breaking "+
			"changes, then rerun with -major=%s", e.version, majorAllow,
	)
}

// applyFunc writes an eligible update; tests replace it to observe writes.
type applyFunc func(
	originals map[string][]byte, currentRaw string, next release,
) error

type options struct {
	dryRun bool
	major  majorPolicy
	// apply defaults to the transactional apply when nil.
	apply applyFunc
}

func main() {
	opts := options{major: majorFail}
	flag.BoolVar(
		&opts.dryRun,
		"dry-run",
		false,
		"report the eligible update without writing files",
	)
	flag.Var(
		&opts.major,
		"major",
		"newer major release policy: fail (update within the current major, "+
			"then exit non-zero), warn (only report it), allow (cross to it)",
	)
	flag.Parse()
	client := &http.Client{Timeout: 15 * time.Second}
	if err := update(time.Now().UTC(), client, opts); err != nil {
		fmt.Fprintln(os.Stderr, "update Mermaid:", err)
		os.Exit(1)
	}
}

func update(now time.Time, client *http.Client, opts options) error {
	renderGoldenPaths, err := findRenderGoldens()
	if err != nil {
		return err
	}
	trackedPaths := append([]string{
		manifestPath,
		packageJSONPath,
		bunLockPath,
		"airplan/mermaid_generated.go",
	}, renderGoldenPaths...)
	originals := make(map[string][]byte, len(trackedPaths))
	for _, path := range trackedPaths {
		data, err := os.ReadFile(path)
		if err != nil {
			return err
		}
		originals[path] = data
	}
	original := originals[manifestPath]
	var current manifest
	if err := json.Unmarshal(original, &current); err != nil {
		return err
	}
	if current.Package != mermaidPackage {
		return fmt.Errorf("%s package %q is not %q",
			manifestPath, current.Package, mermaidPackage)
	}
	currentVersion, err := parseVersion(current.Version)
	if err != nil {
		return err
	}
	if err := requirePackageVersion(originals[packageJSONPath], current.Version); err != nil {
		return err
	}

	registry, err := fetchRegistry(client)
	if err != nil {
		return err
	}
	if _, err := parseVersion(registry.DistTags["latest"]); err != nil {
		return fmt.Errorf("invalid or missing latest dist-tag: %w", err)
	}
	latestTime, ok := registry.Time[registry.DistTags["latest"]]
	if !ok {
		return errors.New("npm registry time is missing for latest release")
	}
	if _, err := time.Parse(time.RFC3339Nano, latestTime); err != nil {
		return fmt.Errorf("malformed registry time for latest release: %w", err)
	}

	var eligible []release
	for raw := range registry.Versions {
		v, parseErr := parseVersion(raw)
		if parseErr != nil || compareVersion(v, currentVersion) <= 0 {
			continue
		}
		publishedRaw, ok := registry.Time[raw]
		if !ok {
			return fmt.Errorf("npm registry time is missing for %s", raw)
		}
		published, parseErr := time.Parse(time.RFC3339Nano, publishedRaw)
		if parseErr != nil {
			return fmt.Errorf("malformed registry time for %s: %w", raw, parseErr)
		}
		if !published.After(now.Add(-minimumAge)) {
			eligible = append(eligible, release{v, raw, published})
		}
	}
	sort.Slice(eligible, func(i, j int) bool {
		return compareVersion(eligible[i].value, eligible[j].value) > 0
	})
	var next, newerMajor *release
	for i := range eligible {
		c := &eligible[i]
		if c.value.major > currentVersion.major && opts.major != majorAllow {
			if newerMajor == nil {
				newerMajor = c
			}
			continue
		}
		next = c
		break
	}
	write := opts.apply
	if write == nil {
		write = apply
	}
	// A same-major update is written before a newer major is reported, so
	// scheduled automation can still propose it. A failed update still
	// reports the newer major alongside its own error.
	var updateErr error
	if next == nil {
		fmt.Println("Mermaid is current; no eligible update")
	} else {
		if err := probe(client, moduleURL(next.raw)); err != nil {
			updateErr = err
		} else if opts.dryRun {
			fmt.Printf("would update Mermaid %s -> %s\n", current.Version, next.raw)
		} else {
			updateErr = write(originals, current.Version, *next)
		}
	}
	return reportNewerMajor(updateErr, newerMajor, opts.major)
}

// reportNewerMajor combines the same-major update result with the policy for
// an eligible newer major.
func reportNewerMajor(
	updateErr error, newerMajor *release, policy majorPolicy,
) error {
	if newerMajor == nil {
		return updateErr
	}
	if policy == majorWarn {
		fmt.Fprintf(os.Stderr,
			"new Mermaid major available: %s (rerun with -major=%s)\n",
			newerMajor.raw, majorAllow)
		return updateErr
	}
	majorErr := &newerMajorError{version: newerMajor.raw}
	if updateErr == nil {
		return majorErr
	}
	return errors.Join(updateErr, majorErr)
}

// apply writes next as one transaction, restoring originals on failure.
func apply(
	originals map[string][]byte, currentRaw string, next release,
) (retErr error) {
	updated := manifest{
		Package: mermaidPackage, Version: next.raw,
		ReleasedAt: next.time.UTC().Format(time.RFC3339Nano),
	}
	encoded, err := json.MarshalIndent(updated, "", "  ")
	if err != nil {
		return err
	}
	encoded = append(encoded, '\n')
	rollback := true
	defer func() {
		if rollback {
			if err := restoreFiles(originals); err != nil {
				retErr = errors.Join(
					retErr,
					fmt.Errorf("restore Mermaid update files: %w", err),
				)
			}
		}
	}()
	if err := os.WriteFile(manifestPath, encoded, 0o644); err != nil {
		return err
	}
	packageJSON, err := replacePackageVersion(
		originals[packageJSONPath], currentRaw, next.raw,
	)
	if err != nil {
		return err
	}
	if err := os.WriteFile(packageJSONPath, packageJSON, 0o644); err != nil {
		return err
	}
	commands := [][]string{
		{
			"bun", "install", "--lockfile-only",
			"--minimum-release-age=" +
				strconv.FormatInt(int64(minimumAge/time.Second), 10),
		},
		{
			"go", "run", "./internal/cmd/genmermaid",
			manifestPath, "airplan/mermaid_generated.go",
		},
		{"go", "test", "./airplan", "-run", "TestRenderMarkdownGolden"},
	}
	for _, args := range commands {
		cmd := exec.Command(args[0], args[1:]...)
		cmd.Env = append(os.Environ(), "GOLDEN_UPDATE=1")
		cmd.Stdout, cmd.Stderr = os.Stdout, os.Stderr
		if err := cmd.Run(); err != nil {
			return fmt.Errorf("run %s: %w", strings.Join(args, " "), err)
		}
	}
	rollback = false
	fmt.Printf("updated Mermaid %s -> %s\n", currentRaw, next.raw)
	return nil
}

func requirePackageVersion(data []byte, want string) error {
	var packageJSON struct {
		DevDependencies map[string]string `json:"devDependencies"`
	}
	if err := json.Unmarshal(data, &packageJSON); err != nil {
		return fmt.Errorf("parse %s: %w", packageJSONPath, err)
	}
	got := packageJSON.DevDependencies[mermaidPackage]
	if got != want {
		return fmt.Errorf(
			"%s %s version %q does not match %s version %q",
			packageJSONPath, mermaidPackage, got, manifestPath, want,
		)
	}
	return nil
}

func replacePackageVersion(data []byte, current, next string) ([]byte, error) {
	if err := requirePackageVersion(data, current); err != nil {
		return nil, err
	}
	key := `"` + mermaidPackage + `": "`
	oldValue := []byte(key + current + `"`)
	newValue := []byte(key + next + `"`)
	if bytes.Count(data, oldValue) != 1 {
		return nil, fmt.Errorf(
			"%s must contain one formatted %s dependency",
			packageJSONPath, mermaidPackage,
		)
	}
	return bytes.Replace(data, oldValue, newValue, 1), nil
}

func findRenderGoldens() ([]string, error) {
	paths, err := globRenderGoldens()
	if err != nil {
		return nil, err
	}
	if len(paths) == 0 {
		return nil, fmt.Errorf(
			"no render golden files match %q", renderGoldenPattern,
		)
	}
	return paths, nil
}

func restoreFiles(originals map[string][]byte) error {
	var restoreErr error
	currentGoldens, err := globRenderGoldens()
	if err != nil {
		restoreErr = errors.Join(
			restoreErr,
			fmt.Errorf("find current render goldens: %w", err),
		)
	} else {
		for _, path := range currentGoldens {
			if _, existed := originals[path]; existed {
				continue
			}
			if err := os.Remove(path); err != nil {
				restoreErr = errors.Join(
					restoreErr,
					fmt.Errorf("remove %s: %w", path, err),
				)
			}
		}
	}
	for path, data := range originals {
		if err := os.WriteFile(path, data, 0o644); err != nil {
			restoreErr = errors.Join(
				restoreErr,
				fmt.Errorf("restore %s: %w", path, err),
			)
		}
	}
	return restoreErr
}

func globRenderGoldens() ([]string, error) {
	return filepath.Glob(filepath.FromSlash(renderGoldenPattern))
}

func fetchRegistry(client *http.Client) (registryDocument, error) {
	var doc registryDocument
	req, err := http.NewRequest(http.MethodGet, registryURL, nil)
	if err != nil {
		return doc, err
	}
	resp, err := client.Do(req)
	if err != nil {
		return doc, err
	}
	defer func() { _ = resp.Body.Close() }()
	if resp.StatusCode != http.StatusOK {
		return doc, fmt.Errorf("npm registry returned %s", resp.Status)
	}
	dec := json.NewDecoder(io.LimitReader(resp.Body, 16<<20))
	if err := dec.Decode(&doc); err != nil {
		return doc, err
	}
	if len(doc.DistTags) == 0 || len(doc.Versions) == 0 || len(doc.Time) == 0 {
		return doc, errors.New("npm registry metadata is incomplete")
	}
	return doc, nil
}

func probe(client *http.Client, url string) error {
	req, err := http.NewRequest(http.MethodGet, url, nil)
	if err != nil {
		return err
	}
	req.Header.Set("Range", "bytes=0-0")
	resp, err := client.Do(req)
	if err != nil {
		return err
	}
	defer func() { _ = resp.Body.Close() }()
	_, _ = io.Copy(io.Discard, io.LimitReader(resp.Body, 1024))
	if resp.StatusCode != http.StatusOK &&
		resp.StatusCode != http.StatusPartialContent {
		return fmt.Errorf("jsDelivr probe returned %s", resp.Status)
	}
	return nil
}

func parseVersion(raw string) (version, error) {
	if strings.ContainsAny(raw, "+-") {
		return version{}, fmt.Errorf("%q is not a stable version", raw)
	}
	parts := strings.Split(raw, ".")
	if len(parts) != 3 {
		return version{}, fmt.Errorf("%q is not semantic version", raw)
	}
	values := [3]int{}
	for i, part := range parts {
		if part == "" || (len(part) > 1 && part[0] == '0') {
			return version{}, fmt.Errorf("%q is not canonical", raw)
		}
		n, err := strconv.Atoi(part)
		if err != nil || n < 0 {
			return version{}, fmt.Errorf("%q is not semantic version", raw)
		}
		values[i] = n
	}
	return version{values[0], values[1], values[2]}, nil
}

func compareVersion(a, b version) int {
	for _, pair := range [][2]int{
		{a.major, b.major},
		{a.minor, b.minor},
		{a.patch, b.patch},
	} {
		if pair[0] < pair[1] {
			return -1
		}
		if pair[0] > pair[1] {
			return 1
		}
	}
	return 0
}
