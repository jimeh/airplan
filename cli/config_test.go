package cli

import (
	"bytes"
	"encoding/json"
	"io"
	"os"
	"path/filepath"
	"reflect"
	"runtime"
	"strings"
	"testing"

	"github.com/jimeh/airplan/airplan"
)

func TestConfigSchemaCmd(t *testing.T) {
	want, err := airplan.ConfigSchema()
	if err != nil {
		t.Fatal(err)
	}

	var out bytes.Buffer
	cmd := newConfigCmd()
	cmd.SetArgs([]string{"schema"})
	cmd.SetOut(&out)
	cmd.SetErr(io.Discard)

	if err := cmd.Execute(); err != nil {
		t.Fatal(err)
	}
	if !bytes.Equal(out.Bytes(), want) {
		t.Fatalf("output differs from ConfigSchema()")
	}
}

func TestConfigSchemaCmdRejectsArguments(t *testing.T) {
	cmd := newConfigCmd()
	cmd.SetArgs([]string{"schema", "extra"})
	cmd.SetOut(io.Discard)
	cmd.SetErr(io.Discard)

	err := cmd.Execute()
	if err == nil || !strings.Contains(err.Error(), "unknown command") &&
		!strings.Contains(err.Error(), "accepts 0 arg") {
		t.Fatalf("error = %v, want argument rejection", err)
	}
}

func TestConfigShowTableReportsSourcesAndRedactsCredentials(t *testing.T) {
	isolateEnv(t)
	t.Setenv("AIRPLAN_ACCESS_KEY_ID", "access-sentinel")
	t.Setenv("AIRPLAN_SECRET_ACCESS_KEY", "secret-sentinel")
	path := writeConfigShowFixture(t)

	stdout, stderr, err := executeConfigCommand(t,
		"show", "--config", path, "--bucket", "flag-bucket",
		"--no-source=false")
	if err != nil {
		t.Fatalf("Execute returned error: %v\nstderr:\n%s", err, stderr)
	}
	if stderr != "" {
		t.Fatalf("stderr = %q, want empty", stderr)
	}
	for _, want := range []string{
		"CONFIG FILE", path, "--config",
		"PROFILE", "work", "default_profile",
		"CREDENTIALS", "explicit access keys",
		"bucket", "flag-bucket", "--bucket",
		"endpoint", "https://work.example.com", "profiles.work.endpoint",
		"no_source", "false", "--no-source",
		"access_key_id", "<set>", "AIRPLAN_ACCESS_KEY_ID",
		"secret_access_key", "AIRPLAN_SECRET_ACCESS_KEY",
	} {
		if !strings.Contains(stdout, want) {
			t.Fatalf("stdout missing %q:\n%s", want, stdout)
		}
	}
	for _, secret := range []string{
		"access-sentinel", "secret-sentinel", "file-access", "file-secret",
	} {
		if strings.Contains(stdout, secret) || strings.Contains(stderr, secret) {
			t.Fatalf("credential %q leaked: stdout=%q stderr=%q",
				secret, stdout, stderr)
		}
	}
}

func TestConfigShowJSONIsStructuredAndRedacted(t *testing.T) {
	isolateEnv(t)
	t.Setenv("AIRPLAN_ACCESS_KEY_ID", "json-access-sentinel")
	t.Setenv("AIRPLAN_SECRET_ACCESS_KEY", "json-secret-sentinel")
	path := writeConfigShowFixture(t)

	stdout, stderr, err := executeConfigCommand(t,
		"show", "--json", "--config", path)
	if err != nil {
		t.Fatalf("Execute returned error: %v\nstderr:\n%s", err, stderr)
	}
	if strings.Contains(stdout, "json-access-sentinel") ||
		strings.Contains(stdout, "json-secret-sentinel") {
		t.Fatalf("JSON leaked credentials: %s", stdout)
	}
	if strings.Contains(stdout, `"sources"`) {
		t.Fatalf("JSON unexpectedly exposed shadowed source chains: %s", stdout)
	}
	var output configShowJSON
	if err := json.Unmarshal([]byte(stdout), &output); err != nil {
		t.Fatalf("json.Unmarshal: %v\nstdout: %s", err, stdout)
	}
	if output.ConfigFile.Path != path || !output.ConfigFile.Exists ||
		output.ConfigFile.Source.Name != "--config" {
		t.Fatalf("config file = %+v", output.ConfigFile)
	}
	if output.Profile.Name == nil || *output.Profile.Name != "work" ||
		output.Profile.Root {
		t.Fatalf("profile = %+v", output.Profile)
	}
	secret := output.Fields["secret_access_key"]
	if secret.Value != nil || !secret.Set || !secret.Sensitive ||
		secret.Source == nil ||
		secret.Source.Name != "AIRPLAN_SECRET_ACCESS_KEY" {
		t.Fatalf("secret field = %+v", secret)
	}
	if _, ok := output.Fields["endpoint"]; !ok {
		t.Fatalf("endpoint missing: %+v", output.Fields)
	}
}

func TestConfigShowWorksWithIncompleteRootConfig(t *testing.T) {
	isolateEnv(t)
	t.Setenv("AIRPLAN_ACCESS_KEY_ID", "")
	t.Setenv("AIRPLAN_SECRET_ACCESS_KEY", "")
	t.Setenv("XDG_CONFIG_HOME", t.TempDir())

	stdout, stderr, err := executeConfigCommand(t, "show")
	if err != nil {
		t.Fatalf("Execute returned error: %v\nstderr:\n%s", err, stderr)
	}
	for _, want := range []string{
		"CONFIG FILE", "(not found)",
		"PROFILE", "<root>", "no named profiles",
		"CREDENTIALS", "standard AWS credential chain",
		"endpoint", "<unset>",
	} {
		if !strings.Contains(stdout, want) {
			t.Fatalf("stdout missing %q:\n%s", want, stdout)
		}
	}
	var endpointRow string
	for _, line := range strings.Split(stdout, "\n") {
		if strings.HasPrefix(line, "endpoint ") {
			endpointRow = line
			break
		}
	}
	if strings.Count(endpointRow, "<unset>") != 2 {
		t.Fatalf("unset endpoint row = %q, want unset value and source",
			endpointRow)
	}
}

func TestConfigShowReportsPartialCredentialsWithoutValidation(t *testing.T) {
	isolateEnv(t)
	t.Setenv("AIRPLAN_ACCESS_KEY_ID", "partial-access-sentinel")
	t.Setenv("AIRPLAN_SECRET_ACCESS_KEY", "")
	t.Setenv("XDG_CONFIG_HOME", t.TempDir())

	stdout, stderr, err := executeConfigCommand(t, "show")
	if err != nil {
		t.Fatalf("Execute returned error: %v\nstderr:\n%s", err, stderr)
	}
	if !strings.Contains(stdout, "partial explicit configuration") ||
		strings.Contains(stdout, "partial-access-sentinel") {
		t.Fatalf("stdout = %q", stdout)
	}
}

func TestConfigShowReportsLoadWarnings(t *testing.T) {
	if runtime.GOOS == "windows" {
		t.Skip("POSIX permission warning does not apply on Windows")
	}
	isolateEnv(t)
	path := writeConfigShowFixture(t)
	if err := os.Chmod(path, 0o644); err != nil {
		t.Fatal(err)
	}

	stdout, stderr, err := executeConfigCommand(t, "show", "--config", path)
	if err != nil {
		t.Fatal(err)
	}
	if stdout == "" || !strings.Contains(stderr,
		"contains credentials and is group- or world-readable") {
		t.Fatalf("stdout = %q, stderr = %q", stdout, stderr)
	}
}

func TestConfigShowThemeWarningsStayOnStderr(t *testing.T) {
	isolateEnv(t)
	path := filepath.Join(t.TempDir(), "config.toml")
	if err := os.WriteFile(path, []byte(`available_themes = ["tokyo-night"]`), 0o600); err != nil {
		t.Fatal(err)
	}
	stdout, stderr, err := executeConfigCommand(t, "show", "--json", "--config", path)
	if err != nil {
		t.Fatal(err)
	}
	if !json.Valid([]byte(stdout)) || strings.Contains(stdout, "not listed in available_themes") {
		t.Fatalf("stdout is contaminated: %q", stdout)
	}
	wantStderr := "airplan: warning: light_theme \"github-light\" is not listed in available_themes; adding it\n" +
		"airplan: warning: dark_theme \"github-dark\" is not listed in available_themes; adding it\n"
	if stderr != wantStderr {
		t.Fatalf("stderr = %q, want %q", stderr, wantStderr)
	}
	var output configShowJSON
	if err := json.Unmarshal([]byte(stdout), &output); err != nil {
		t.Fatal(err)
	}
	field := output.Fields["available_themes"]
	wantValue := []any{"tokyo-night", "github-light", "github-dark"}
	wantSource := &airplan.ConfigSource{
		Kind: airplan.ConfigSourceInferred,
		Name: "resolved available_themes catalog",
	}
	if !field.Set || !reflect.DeepEqual(field.Value, wantValue) ||
		!reflect.DeepEqual(field.Source, wantSource) {
		t.Fatalf("available_themes field = %+v", field)
	}

	table, tableStderr, err := executeConfigCommand(t, "show", "--config", path)
	if err != nil {
		t.Fatal(err)
	}
	if tableStderr != wantStderr {
		t.Fatalf("table stderr = %q, want %q", tableStderr, wantStderr)
	}
	assertConfigTableRow(t, table, "available_themes",
		"[tokyo-night github-light github-dark]",
		"resolved available_themes catalog")
}

func TestConfigShowForcedThemeUsesWinningThemeProvenance(t *testing.T) {
	isolateEnv(t)
	t.Setenv("AIRPLAN_THEME", "tokyo-night")
	path := filepath.Join(t.TempDir(), "config.toml")
	if err := os.WriteFile(path, []byte(`light_theme = "solarized-light"
dark_theme = "one-dark"
available_themes = ["github-light", "github-dark"]
`), 0o600); err != nil {
		t.Fatal(err)
	}

	stdout, stderr, err := executeConfigCommand(
		t, "show", "--json", "--config", path,
	)
	if err != nil {
		t.Fatal(err)
	}
	wantStderr := "airplan: warning: theme \"tokyo-night\" overrides light_theme, dark_theme, and available_themes\n"
	if stderr != wantStderr {
		t.Fatalf("stderr = %q, want %q", stderr, wantStderr)
	}
	var output configShowJSON
	if err := json.Unmarshal([]byte(stdout), &output); err != nil {
		t.Fatal(err)
	}
	wantSource := &airplan.ConfigSource{
		Kind: airplan.ConfigSourceEnv, Name: "AIRPLAN_THEME",
	}
	for _, name := range []string{
		"light_theme", "dark_theme", "theme", "available_themes",
	} {
		field := output.Fields[name]
		if !reflect.DeepEqual(field.Source, wantSource) {
			t.Fatalf("%s source = %#v, want %#v", name, field.Source, wantSource)
		}
	}
	if got := output.Fields["light_theme"].Value; got != "tokyo-night" {
		t.Fatalf("light_theme value = %v", got)
	}
	if got := output.Fields["dark_theme"].Value; got != "tokyo-night" {
		t.Fatalf("dark_theme value = %v", got)
	}
	if got := output.Fields["available_themes"].Value; !reflect.DeepEqual(got, []any{"tokyo-night"}) {
		t.Fatalf("available_themes value = %#v", got)
	}

	table, tableStderr, err := executeConfigCommand(t, "show", "--config", path)
	if err != nil {
		t.Fatal(err)
	}
	if tableStderr != wantStderr {
		t.Fatalf("table stderr = %q, want %q", tableStderr, wantStderr)
	}
	assertConfigTableRow(t, table, "light_theme", "tokyo-night", "AIRPLAN_THEME")
	assertConfigTableRow(t, table, "dark_theme", "tokyo-night", "AIRPLAN_THEME")
	assertConfigTableRow(t, table, "theme", "tokyo-night", "AIRPLAN_THEME")
	assertConfigTableRow(t, table, "available_themes", "[tokyo-night]", "AIRPLAN_THEME")
}

func assertConfigTableRow(
	t *testing.T, table, name, value, source string,
) {
	t.Helper()
	want := strings.Join([]string{name, value, source}, " ")
	for _, line := range strings.Split(table, "\n") {
		if strings.HasPrefix(strings.TrimSpace(line), name+" ") {
			if got := strings.Join(strings.Fields(line), " "); got != want {
				t.Fatalf("%s row = %q, want %q", name, got, want)
			}
			return
		}
	}
	t.Fatalf("table missing %s row:\n%s", name, table)
}

func TestConfigShowReturnsResolutionErrors(t *testing.T) {
	isolateEnv(t)
	path := filepath.Join(t.TempDir(), "config.toml")
	if err := os.WriteFile(path, []byte("bucet = \"plans\"\n"), 0o600); err != nil {
		t.Fatal(err)
	}

	stdout, _, err := executeConfigCommand(t, "show", "--config", path)
	if err == nil || !strings.Contains(err.Error(), "unknown config key") {
		t.Fatalf("error = %v, want unknown-key failure", err)
	}
	if stdout != "" {
		t.Fatalf("stdout = %q, want no partial report", stdout)
	}
}

func TestConfigShowReportsPublicBaseURLAliases(t *testing.T) {
	isolateEnv(t)
	path := filepath.Join(t.TempDir(), "config.toml")
	contents := `
public_base_url = "https://plans.example.com"
public_base_url_aliases = [" https://old.example.com "]

[profiles.inherited]
bucket = "inherited-plans"

[profiles.cleared]
public_base_url_aliases = []
`
	if err := os.WriteFile(path, []byte(contents), 0o600); err != nil {
		t.Fatal(err)
	}

	stdout, stderr, err := executeConfigCommand(
		t, "show", "--json", "--config", path, "--profile", "inherited",
	)
	if err != nil {
		t.Fatalf("Execute returned error: %v\nstderr:\n%s", err, stderr)
	}
	var inheritedOutput configShowJSON
	if err := json.Unmarshal([]byte(stdout), &inheritedOutput); err != nil {
		t.Fatal(err)
	}
	aliases := inheritedOutput.Fields["public_base_url_aliases"]
	if !aliases.Set || aliases.Sensitive ||
		!reflect.DeepEqual(aliases.Value, []any{"https://old.example.com"}) ||
		aliases.Source == nil ||
		aliases.Source.Name != "root.public_base_url_aliases" {
		t.Fatalf("inherited aliases field = %+v", aliases)
	}

	stdout, stderr, err = executeConfigCommand(
		t, "show", "--json", "--config", path, "--profile", "cleared",
	)
	if err != nil {
		t.Fatalf("Execute returned error: %v\nstderr:\n%s", err, stderr)
	}
	var clearedOutput configShowJSON
	if err := json.Unmarshal([]byte(stdout), &clearedOutput); err != nil {
		t.Fatal(err)
	}
	cleared := clearedOutput.Fields["public_base_url_aliases"]
	if !cleared.Set || cleared.Sensitive ||
		!reflect.DeepEqual(cleared.Value, []any{}) ||
		cleared.Source == nil ||
		cleared.Source.Name != "profiles.cleared.public_base_url_aliases" {
		t.Fatalf("cleared aliases field = %+v", cleared)
	}

	t.Setenv(
		"AIRPLAN_PUBLIC_BASE_URL_ALIASES",
		"https://env1.example.com, https://env2.example.com",
	)
	table, stderr, err := executeConfigCommand(
		t, "show", "--config", path, "--profile", "inherited",
	)
	if err != nil {
		t.Fatalf("Execute returned error: %v\nstderr:\n%s", err, stderr)
	}
	assertConfigTableRow(
		t, table, "public_base_url_aliases",
		"[https://env1.example.com https://env2.example.com]",
		"AIRPLAN_PUBLIC_BASE_URL_ALIASES",
	)
}

func TestConfigProfilesTable(t *testing.T) {
	isolateEnv(t)
	path := filepath.Join(t.TempDir(), "config.toml")
	contents := `
default_profile = "alpha"
[profiles.zulu]
[profiles.alpha]
`
	if err := os.WriteFile(path, []byte(contents), 0o600); err != nil {
		t.Fatal(err)
	}

	stdout, stderr, err := executeConfigCommand(
		t, "profiles", "--config", path,
	)
	if err != nil {
		t.Fatal(err)
	}
	if stderr != "" {
		t.Fatalf("stderr = %q, want empty", stderr)
	}
	want := "PROFILE  DEFAULT\nalpha    yes\nzulu     no\n"
	if stdout != want {
		t.Fatalf("stdout = %q, want %q", stdout, want)
	}
}

func TestConfigProfilesJSONAndEmptyOutput(t *testing.T) {
	isolateEnv(t)
	path := filepath.Join(t.TempDir(), "config.toml")
	contents := `default_profile = "personal"` + "\n" +
		"[profiles.work]\n[profiles.personal]\n"
	if err := os.WriteFile(path, []byte(contents), 0o600); err != nil {
		t.Fatal(err)
	}

	stdout, stderr, err := executeConfigCommand(
		t, "profiles", "-j", "--config", path,
	)
	if err != nil {
		t.Fatal(err)
	}
	if stderr != "" {
		t.Fatalf("stderr = %q, want empty", stderr)
	}
	wantJSON := "[{\"name\":\"personal\",\"default\":true}," +
		"{\"name\":\"work\",\"default\":false}]\n"
	if stdout != wantJSON {
		t.Fatalf("stdout = %q, want %q", stdout, wantJSON)
	}

	emptyPath := filepath.Join(t.TempDir(), "config.toml")
	if err := os.WriteFile(emptyPath, []byte("bucket = \"plans\"\n"),
		0o600); err != nil {
		t.Fatal(err)
	}
	stdout, stderr, err = executeConfigCommand(
		t, "profiles", "--config", emptyPath,
	)
	if err != nil {
		t.Fatal(err)
	}
	if stdout != "" || stderr != "" {
		t.Fatalf("stdout = %q, stderr = %q, want both empty", stdout, stderr)
	}
	stdout, stderr, err = executeConfigCommand(
		t, "profiles", "--json", "--config", emptyPath,
	)
	if err != nil {
		t.Fatal(err)
	}
	if stdout != "[]\n" || stderr != "" {
		t.Fatalf("stdout = %q, stderr = %q", stdout, stderr)
	}
}

func TestConfigProfileTableNameQuotesUnsafeNames(t *testing.T) {
	for _, tc := range []struct {
		name  string
		input string
		want  string
	}{
		{name: "empty", input: "", want: `""`},
		{name: "newline", input: "line\nbreak", want: `"line\nbreak"`},
		{name: "tab", input: "tab\tname", want: `"tab\tname"`},
		{name: "carriage return", input: "one\rtwo", want: `"one\rtwo"`},
		{name: "escape", input: "ansi\x1bname", want: `"ansi\x1bname"`},
		{name: "safe", input: "work profile", want: "work profile"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			if got := configProfileTableName(tc.input); got != tc.want {
				t.Fatalf("configProfileTableName(%q) = %q, want %q",
					tc.input, got, tc.want)
			}
		})
	}
}

func TestConfigProfilesIgnoresProfileResolutionAndFieldEnvironment(
	t *testing.T,
) {
	isolateEnv(t)
	t.Setenv("AIRPLAN_PROFILE", "missing")
	t.Setenv("AIRPLAN_NO_EXTERNAL_ASSETS", "not-a-boolean")
	t.Setenv("AIRPLAN_TIMEOUT", "not-a-duration")
	path := filepath.Join(t.TempDir(), "config.toml")
	contents := `
[profiles.home]
endpoint = "not a URL"
[profiles.work]
timeout = "not a duration"
`
	if err := os.WriteFile(path, []byte(contents), 0o600); err != nil {
		t.Fatal(err)
	}

	stdout, stderr, err := executeConfigCommand(
		t, "profiles", "--config", path,
	)
	if err != nil {
		t.Fatal(err)
	}
	if stdout != "PROFILE  DEFAULT\nhome     no\nwork     no\n" ||
		stderr != "" {
		t.Fatalf("stdout = %q, stderr = %q", stdout, stderr)
	}
}

func TestConfigProfilesConfigPathPrecedenceAndErrors(t *testing.T) {
	isolateEnv(t)
	envPath := filepath.Join(t.TempDir(), "env.toml")
	explicitPath := filepath.Join(t.TempDir(), "explicit.toml")
	if err := os.WriteFile(envPath, []byte("[profiles.environment]\n"),
		0o600); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(explicitPath,
		[]byte("[profiles.explicit]\n"), 0o600); err != nil {
		t.Fatal(err)
	}
	t.Setenv("AIRPLAN_CONFIG", envPath)

	stdout, _, err := executeConfigCommand(
		t, "profiles", "--config", explicitPath,
	)
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(stdout, "explicit") ||
		strings.Contains(stdout, "environment") {
		t.Fatalf("stdout = %q", stdout)
	}

	stdout, _, err = executeConfigCommand(t, "profiles")
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(stdout, "environment") {
		t.Fatalf("stdout = %q", stdout)
	}

	missing := filepath.Join(t.TempDir(), "missing.toml")
	stdout, _, err = executeConfigCommand(
		t, "profiles", "--config", missing,
	)
	if err == nil || !strings.Contains(err.Error(), "does not exist") {
		t.Fatalf("error = %v", err)
	}
	if stdout != "" {
		t.Fatalf("stdout = %q, want empty", stdout)
	}

	for _, tc := range []struct {
		name    string
		config  string
		wantErr string
	}{
		{"malformed", "[profiles.work\n", "parse config"},
		{"unknown", "bucet = \"plans\"\n", "unknown config key"},
		{
			"dangling", "default_profile = \"missing\"\n[profiles.work]\n",
			"default_profile \"missing\" does not exist",
		},
	} {
		t.Run(tc.name, func(t *testing.T) {
			path := filepath.Join(t.TempDir(), "config.toml")
			if err := os.WriteFile(path, []byte(tc.config), 0o600); err != nil {
				t.Fatal(err)
			}
			stdout, _, err := executeConfigCommand(
				t, "profiles", "--config", path,
			)
			if err == nil || !strings.Contains(err.Error(), tc.wantErr) {
				t.Fatalf("error = %v, want %q", err, tc.wantErr)
			}
			if stdout != "" {
				t.Fatalf("stdout = %q, want empty", stdout)
			}
		})
	}
}

func TestConfigProfilesReportsPermissionWarning(t *testing.T) {
	if runtime.GOOS == "windows" {
		t.Skip("POSIX permission warning does not apply on Windows")
	}
	isolateEnv(t)
	path := filepath.Join(t.TempDir(), "config.toml")
	contents := `
[profiles.work]
secret_access_key = "secret-sentinel"
`
	if err := os.WriteFile(path, []byte(contents), 0o644); err != nil {
		t.Fatal(err)
	}

	stdout, stderr, err := executeConfigCommand(
		t, "profiles", "--config", path,
	)
	if err != nil {
		t.Fatal(err)
	}
	if stdout == "" || !strings.Contains(stderr, "contains credentials") {
		t.Fatalf("stdout = %q, stderr = %q", stdout, stderr)
	}
	if strings.Contains(stderr, "secret-sentinel") {
		t.Fatalf("stderr leaked credential: %q", stderr)
	}
}

func TestConfigProfilesRejectsResolutionFlags(t *testing.T) {
	for _, flag := range []string{"--profile", "--bucket"} {
		t.Run(flag, func(t *testing.T) {
			stdout, _, err := executeConfigCommand(
				t, "profiles", flag, "value",
			)
			if err == nil || !strings.Contains(err.Error(), "unknown flag") {
				t.Fatalf("error = %v, want unknown flag", err)
			}
			if stdout != "" {
				t.Fatalf("stdout = %q, want empty", stdout)
			}
		})
	}
}

func writeConfigShowFixture(t *testing.T) string {
	t.Helper()
	path := filepath.Join(t.TempDir(), "config.toml")
	contents := `
bucket = "root-bucket"
default_profile = "work"
access_key_id = "file-access"
secret_access_key = "file-secret"
no_source = true

[profiles.work]
endpoint = "https://work.example.com"
`
	if err := os.WriteFile(path, []byte(contents), 0o600); err != nil {
		t.Fatal(err)
	}
	return path
}

func executeConfigCommand(
	t *testing.T, args ...string,
) (string, string, error) {
	t.Helper()
	cmd := newConfigCmd()
	var stdout, stderr bytes.Buffer
	cmd.SetOut(&stdout)
	cmd.SetErr(&stderr)
	cmd.SetArgs(args)
	err := cmd.Execute()
	return stdout.String(), stderr.String(), err
}
