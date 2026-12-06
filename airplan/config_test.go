package airplan

import (
	"context"
	"os"
	"path/filepath"
	"reflect"
	"runtime"
	"strconv"
	"strings"
	"testing"
	"time"
)

func TestLoadConfigPrecedence(t *testing.T) {
	path := writeConfig(t, `
endpoint = "root-endpoint"
bucket = "root-bucket"
region = "root-region"
access_key_id = "root-access"
secret_access_key = "root-secret"
public_base_url = "root-public"
key_prefix = "root-prefix"
template = "root-template"
mermaid_url = "https://root.example/mermaid.mjs"
repo = "https://github.com/root/project"
no_external_assets = false
no_source = false
indexable = true

[profiles.work]
endpoint = "profile-endpoint"
bucket = "profile-bucket"
region = "profile-region"
access_key_id = "profile-access"
secret_access_key = "profile-secret"
public_base_url = "profile-public"
template = "profile-template"
collection_template = "profile-collection-template"
no_source = true
indexable = false
mermaid_url = "https://profile.example/mermaid.mjs"
repo = "https://github.com/profile/project"
no_external_assets = true
`, 0o600)

	cfg, err := LoadConfig(ConfigOptions{
		Path:    path,
		Profile: "work",
		Getenv: envMap(map[string]string{
			"AIRPLAN_BUCKET":              "env-bucket",
			"AIRPLAN_REGION":              "env-region",
			"AIRPLAN_SECRET_ACCESS_KEY":   "env-secret",
			"AIRPLAN_PUBLIC_BASE_URL":     "env-public",
			"AIRPLAN_KEY_PREFIX":          "env-prefix",
			"AIRPLAN_TEMPLATE":            "env-template",
			"AIRPLAN_COLLECTION_TEMPLATE": "env-collection-template",
			"AIRPLAN_MERMAID_URL":         "https://env.example/mermaid.mjs",
			"AIRPLAN_REPO":                "https://github.com/env/project.git",
			"AIRPLAN_NO_EXTERNAL_ASSETS":  "false",
		}),
	})
	if err != nil {
		t.Fatalf("LoadConfig() error = %v", err)
	}

	assertEqual(t, cfg.Profile, "work")
	assertEqual(t, cfg.Endpoint, "profile-endpoint")
	assertEqual(t, cfg.Bucket, "env-bucket")
	assertEqual(t, cfg.Region, "env-region")
	assertEqual(t, cfg.AccessKeyID, "profile-access")
	assertEqual(t, cfg.SecretAccessKey, "env-secret")
	assertEqual(t, cfg.PublicBaseURL, "env-public")
	assertEqual(t, cfg.KeyPrefix, "env-prefix")
	assertEqual(t, cfg.Template, "env-template")
	assertEqual(t, cfg.CollectionTemplate, "env-collection-template")
	assertEqual(t, cfg.NoSource, true)
	assertEqual(t, cfg.Indexable, false)
	assertEqual(t, cfg.MermaidURL, "https://env.example/mermaid.mjs")
	assertEqual(t, cfg.Repository, "https://github.com/env/project.git")
	assertEqual(t, cfg.NoExternalAssets, false)
}

func TestLoadConfigThemeSelection(t *testing.T) {
	t.Run("omitted catalog keeps every builtin", func(t *testing.T) {
		cfg, err := LoadConfig(ConfigOptions{Path: writeConfig(t, "", 0o600), Getenv: envMap(nil)})
		if err != nil {
			t.Fatal(err)
		}
		if len(cfg.ThemeBundle.Catalog) != len(builtinThemes()) || len(cfg.Warnings) != 0 {
			t.Fatalf("catalog count = %d, warnings = %v", len(cfg.ThemeBundle.Catalog), cfg.Warnings)
		}
	})

	t.Run("profile replaces root catalog", func(t *testing.T) {
		path := writeConfig(t, `
available_themes = ["github-light", "github-dark"]
light_theme = "github-light"
dark_theme = "github-dark"

[profiles.work]
available_themes = ["solarized-light", "one-dark"]
light_theme = "solarized-light"
dark_theme = "one-dark"
`, 0o600)
		resolution, err := ResolveConfig(ConfigOptions{Path: path, Profile: "work", Getenv: envMap(nil)})
		if err != nil {
			t.Fatal(err)
		}
		var ids []string
		for _, theme := range resolution.Config.ThemeBundle.Catalog {
			ids = append(ids, theme.ID)
		}
		if !reflect.DeepEqual(ids, []string{"solarized-light", "one-dark"}) {
			t.Fatalf("profile catalog = %v", ids)
		}
		if got := resolution.Fields["available_themes"].Source; got == nil || got.Kind != ConfigSourceProfile {
			t.Fatalf("available_themes source = %#v", got)
		}
	})

	t.Run("profile omission inherits root catalog", func(t *testing.T) {
		path := writeConfig(t, `
available_themes = ["solarized-light", "one-dark"]
light_theme = "solarized-light"
dark_theme = "one-dark"

[profiles.work]
bucket = "work-plans"
`, 0o600)
		resolution, err := ResolveConfig(ConfigOptions{Path: path, Profile: "work", Getenv: envMap(nil)})
		if err != nil {
			t.Fatal(err)
		}
		var ids []string
		for _, theme := range resolution.Config.ThemeBundle.Catalog {
			ids = append(ids, theme.ID)
		}
		if !reflect.DeepEqual(ids, []string{"solarized-light", "one-dark"}) {
			t.Fatalf("inherited catalog = %v", ids)
		}
		if got := resolution.Fields["available_themes"].Source; got == nil || got.Kind != ConfigSourceRoot {
			t.Fatalf("available_themes source = %#v", got)
		}
	})

	t.Run("missing defaults are appended and warned", func(t *testing.T) {
		path := writeConfig(t, `available_themes = ["tokyo-night"]`, 0o600)
		cfg, err := LoadConfig(ConfigOptions{Path: path, Getenv: envMap(nil)})
		if err != nil {
			t.Fatal(err)
		}
		if len(cfg.ThemeBundle.Catalog) != 3 || len(cfg.Warnings) != 2 {
			t.Fatalf("catalog = %v, warnings = %v", cfg.ThemeBundle.Catalog, cfg.Warnings)
		}
	})

	t.Run("forced theme env wins and warns only for explicit conflicts", func(t *testing.T) {
		path := writeConfig(t, `
light_theme = "solarized-light"
available_themes = []
`, 0o600)
		resolution, err := ResolveConfig(ConfigOptions{Path: path, Getenv: envMap(map[string]string{"AIRPLAN_THEME": "tokyo-night"})})
		if err != nil {
			t.Fatal(err)
		}
		cfg := resolution.Config
		if cfg.Theme != "tokyo-night" || cfg.LightTheme != "tokyo-night" || cfg.DarkTheme != "tokyo-night" || len(cfg.ThemeBundle.Catalog) != 1 {
			t.Fatalf("resolved forced theme = %+v", cfg)
		}
		want := `theme "tokyo-night" overrides light_theme and available_themes`
		if !reflect.DeepEqual(cfg.Warnings, []string{want}) {
			t.Fatalf("warnings = %v, want %q", cfg.Warnings, want)
		}
		if got := resolution.Fields["theme"].Source; got == nil || got.Name != "AIRPLAN_THEME" {
			t.Fatalf("theme source = %#v", got)
		}
	})

	t.Run("forced theme without conflicts does not warn for defaults", func(t *testing.T) {
		cfg, err := LoadConfig(ConfigOptions{Path: writeConfig(t, `theme = "one-dark"`, 0o600), Getenv: envMap(nil)})
		if err != nil {
			t.Fatal(err)
		}
		if len(cfg.Warnings) != 0 {
			t.Fatalf("warnings = %v", cfg.Warnings)
		}
	})

	t.Run("excluded invalid custom theme is still rejected", func(t *testing.T) {
		path := writeConfig(t, `
available_themes = ["github-light", "github-dark"]
[themes.invalid]
name = "Invalid"
variant = "dark"
`, 0o600)
		if _, err := LoadConfig(ConfigOptions{Path: path, Getenv: envMap(nil)}); err == nil || !strings.Contains(err.Error(), `theme "invalid" background`) {
			t.Fatalf("error = %v", err)
		}
	})
}

func TestLoadConfigBackendDefaultsAndPrecedence(t *testing.T) {
	t.Run("existing config defaults to s3", func(t *testing.T) {
		path := writeConfig(t, `
endpoint = "https://s3.example.com"
bucket = "plans"
`, 0o600)
		cfg, err := LoadConfig(ConfigOptions{
			Path: path, Getenv: envMap(nil),
		})
		if err != nil {
			t.Fatal(err)
		}
		assertEqual(t, cfg.Backend, BackendS3)
		if err := cfg.Validate(); err != nil {
			t.Fatalf("Validate() error = %v", err)
		}
	})

	t.Run("profile environment and override precedence", func(t *testing.T) {
		path := writeConfig(t, `
backend = "s3"
api_url = "https://root.example.com"
api_token = "root-token"

[profiles.remote]
backend = "airplan"
api_url = "https://profile.example.com"
api_token = "profile-token"
`, 0o600)
		cfg, err := LoadConfig(ConfigOptions{
			Path: path, Profile: "remote",
			Getenv: envMap(map[string]string{
				"AIRPLAN_API_URL":   "https://env.example.com",
				"AIRPLAN_API_TOKEN": "env-token",
			}),
			Overrides: Settings{
				Backend:  "airplan",
				APIURL:   "https://override.example.com",
				APIToken: "override-token",
			},
		})
		if err != nil {
			t.Fatal(err)
		}
		assertEqual(t, cfg.Backend, BackendAirplan)
		assertEqual(t, cfg.APIURL, "https://override.example.com")
		assertEqual(t, cfg.APIToken, "override-token")
	})
}

func TestValidateAirplanBackend(t *testing.T) {
	t.Run("requires api settings", func(t *testing.T) {
		cfg := &Config{Backend: BackendAirplan, Profile: "remote"}
		err := cfg.Validate()
		assertErrorContains(t, err, "api_url", "api_token",
			"profile \"remote\" was resolved", "AIRPLAN_API_URL",
			"AIRPLAN_API_TOKEN")
		if strings.Contains(err.Error(), "--api-url") ||
			strings.Contains(err.Error(), "--api-token") {
			t.Fatalf("error advertises unsupported API flags: %v", err)
		}
	})

	t.Run("accepts HTTPS and ignores inactive S3 settings", func(t *testing.T) {
		cfg := &Config{
			Backend: BackendAirplan, APIURL: "https://airplan.example.com/api",
			APIToken: "token", Endpoint: "://invalid", AccessKeyID: "orphan",
			KeyPrefix: "../invalid", MermaidURL: "http://invalid.example.com",
		}
		if err := cfg.Validate(); err != nil {
			t.Fatalf("Validate() error = %v", err)
		}
	})

	for _, raw := range []string{
		"http://localhost:8080",
		"http://127.0.0.1:8080/api",
		"http://[::1]:8080",
	} {
		t.Run("accepts loopback "+raw, func(t *testing.T) {
			cfg := &Config{
				Backend: BackendAirplan, APIURL: raw, APIToken: "token",
			}
			if err := cfg.Validate(); err != nil {
				t.Fatalf("Validate() error = %v", err)
			}
		})
	}

	t.Run("rejects plaintext remote URL", func(t *testing.T) {
		cfg := &Config{
			Backend: BackendAirplan,
			APIURL:  "http://airplan.example.com", APIToken: "token",
		}
		assertErrorContains(t, cfg.Validate(), "HTTPS", "non-loopback")
	})

	t.Run("rejects invalid backend", func(t *testing.T) {
		cfg := &Config{Backend: "direct"}
		assertErrorContains(t, cfg.Validate(), "invalid backend", "direct",
			"s3", "airplan")
	})

	t.Run("zero-value backend remains s3 for library callers", func(t *testing.T) {
		cfg := &Config{Endpoint: "https://s3.example.com", Bucket: "plans"}
		assertEqual(t, cfg.EffectiveBackend(), BackendS3)
		if err := cfg.Validate(); err != nil {
			t.Fatal(err)
		}
	})
}

func TestLoadConfigInactiveBackendWarnings(t *testing.T) {
	t.Run("does not warn for inherited inactive S3 fields", func(t *testing.T) {
		path := writeConfig(t, `
endpoint = "https://s3.example.com"
access_key_id = "root-access"
secret_access_key = "root-secret"

[profiles.remote]
backend = "airplan"
api_url = "https://airplan.example.com"
api_token = "remote-token"
`, 0o600)
		cfg, err := LoadConfig(ConfigOptions{
			Path: path, Profile: "remote", Getenv: envMap(nil),
		})
		if err != nil {
			t.Fatal(err)
		}
		if len(cfg.Warnings) != 0 {
			t.Fatalf("Warnings = %v, want none", cfg.Warnings)
		}
	})

	t.Run("warns for explicitly inactive profile fields without values", func(t *testing.T) {
		const token = "api-token-sentinel"
		path := writeConfig(t, `
[profiles.local]
backend = "s3"
endpoint = "https://s3.example.com"
bucket = "plans"
api_url = "https://unused.example.com"
api_token = "`+token+`"
`, 0o600)
		cfg, err := LoadConfig(ConfigOptions{
			Path: path, Profile: "local", Getenv: envMap(nil),
		})
		if err != nil {
			t.Fatal(err)
		}
		joined := strings.Join(cfg.Warnings, "\n")
		for _, field := range []string{"api_url", "api_token"} {
			assertContains(t, joined, field)
		}
		if strings.Contains(joined, token) {
			t.Fatalf("warning leaked API token: %q", joined)
		}
	})

	t.Run("warns for explicit environment field", func(t *testing.T) {
		cfg, err := LoadConfig(ConfigOptions{
			Path: missingPath(t),
			Getenv: envMap(map[string]string{
				"AIRPLAN_ENDPOINT":  "https://s3.example.com",
				"AIRPLAN_BUCKET":    "plans",
				"AIRPLAN_API_TOKEN": "unused-token",
			}),
		})
		if err != nil {
			t.Fatal(err)
		}
		assertContains(t, strings.Join(cfg.Warnings, "\n"), "api_token")
	})

	t.Run("warns for explicit client-side theme configuration in hosted mode", func(t *testing.T) {
		path := writeConfig(t, `
backend = "airplan"
api_url = "https://airplan.example.com"
api_token = "token"
light_theme = "solarized-light"
dark_theme = "one-dark"
theme = "tokyo-night"
available_themes = ["github-light"]

[themes.docs]
name = "Docs"
variant = "dark"
background = "#10131a"
foreground = "#e7eaf0"
muted = "#9aa3b2"
accent = "#7aa2f7"
accent_foreground = "#10131a"
border = "#3b4261"
surface = "#181c27"
surface_emphasis = "#242a3a"
info = "#7dcfff"
success = "#9ece6a"
important = "#bb9af7"
warning = "#e0af68"
danger = "#f7768e"
`, 0o600)
		cfg, err := LoadConfig(ConfigOptions{Path: path, Getenv: envMap(nil)})
		if err != nil {
			t.Fatal(err)
		}
		want := []string{
			`theme "tokyo-night" overrides light_theme, dark_theme, and available_themes`,
			`config field light_theme is inactive when backend is "airplan"`,
			`config field dark_theme is inactive when backend is "airplan"`,
			`config field theme is inactive when backend is "airplan"`,
			`config field available_themes is inactive when backend is "airplan"`,
			`config field themes is inactive when backend is "airplan"`,
		}
		if !reflect.DeepEqual(cfg.Warnings, want) {
			t.Fatalf("Warnings = %#v, want %#v", cfg.Warnings, want)
		}
	})

	t.Run("does not warn for built-in hosted theme defaults", func(t *testing.T) {
		path := writeConfig(t, `
backend = "airplan"
api_url = "https://airplan.example.com"
api_token = "token"
`, 0o600)
		cfg, err := LoadConfig(ConfigOptions{Path: path, Getenv: envMap(nil)})
		if err != nil {
			t.Fatal(err)
		}
		if len(cfg.Warnings) != 0 {
			t.Fatalf("Warnings = %v, want none", cfg.Warnings)
		}
	})
}

func TestLoadConfigRepositoryPrecedenceAndDefault(t *testing.T) {
	cfg, err := LoadConfig(ConfigOptions{
		Path: missingPath(t), Getenv: envMap(nil),
	})
	if err != nil {
		t.Fatal(err)
	}
	assertEqual(t, cfg.Repository, "auto")

	path := writeConfig(t, `
repo = "none"

[profiles.work]
repo = "https://github.com/profile/project"
`, 0o600)
	cfg, err = LoadConfig(ConfigOptions{
		Path: path, Profile: "work",
		Getenv: envMap(map[string]string{
			"AIRPLAN_REPO": "https://github.com/env/project",
		}),
		Overrides: Settings{Repository: "https://github.com/flag/project"},
	})
	if err != nil {
		t.Fatal(err)
	}
	assertEqual(t, cfg.Repository, "https://github.com/flag/project")
}

func TestLoadConfigMermaidDefaultsAndValidation(t *testing.T) {
	cfg, err := LoadConfig(ConfigOptions{
		Path:   missingPath(t),
		Getenv: envMap(nil),
	})
	if err != nil {
		t.Fatal(err)
	}
	assertEqual(t, cfg.MermaidURL, DefaultMermaidURL)

	_, err = LoadConfig(ConfigOptions{
		Path: missingPath(t),
		Getenv: envMap(map[string]string{
			"AIRPLAN_NO_EXTERNAL_ASSETS": "sometimes",
		}),
	})
	if err == nil {
		t.Fatal("invalid external-assets environment boolean accepted")
	}

	for _, raw := range []string{
		"http://example.com/mermaid.mjs",
		"https://user@example.com/mermaid.mjs",
		"https://example.com/mermaid.mjs#fragment",
	} {
		cfg := &Config{
			Endpoint: "https://s3.example.com", Bucket: "b",
			MermaidURL: raw,
		}
		if err := cfg.Validate(); err == nil {
			t.Fatalf("invalid Mermaid URL %q accepted", raw)
		}
	}
}

func TestLoadConfigEmptyMermaidURLResetsInheritedValue(t *testing.T) {
	for _, tc := range []struct {
		name    string
		config  string
		profile string
	}{
		{
			name: "empty root value",
			config: `
mermaid_url = ""
`,
		},
		{
			name: "empty profile value",
			config: `
mermaid_url = "https://assets.example.test/mermaid.mjs"

[profiles.work]
mermaid_url = ""
`,
			profile: "work",
		},
	} {
		t.Run(tc.name, func(t *testing.T) {
			cfg, err := LoadConfig(ConfigOptions{
				Path: writeConfig(t, tc.config, 0o600), Profile: tc.profile,
				Getenv: envMap(nil),
			})
			if err != nil {
				t.Fatal(err)
			}
			assertEqual(t, cfg.MermaidURL, DefaultMermaidURL)
		})
	}
}

func TestResolveMermaidURLOverride(t *testing.T) {
	for _, tc := range []struct {
		name     string
		value    string
		explicit bool
		want     string
	}{
		{"unset empty", "", false, ""},
		{"explicit empty", "", true, DefaultMermaidURL},
		{
			"explicit custom",
			"https://assets.example.test/mermaid.mjs",
			true,
			"https://assets.example.test/mermaid.mjs",
		},
	} {
		t.Run(tc.name, func(t *testing.T) {
			got := ResolveMermaidURLOverride(tc.value, tc.explicit)
			assertEqual(t, got, tc.want)
		})
	}
}

func TestLoadConfigDefaultRegion(t *testing.T) {
	cfg, err := LoadConfig(ConfigOptions{
		Path: missingPath(t),
		Getenv: envMap(map[string]string{
			"AIRPLAN_ENDPOINT": "https://s3.example.com",
			"AIRPLAN_BUCKET":   "env-bucket",
		}),
	})
	if err != nil {
		t.Fatalf("LoadConfig() error = %v", err)
	}

	assertEqual(t, cfg.Profile, "")
	assertEqual(t, cfg.Endpoint, "https://s3.example.com")
	assertEqual(t, cfg.Bucket, "env-bucket")
	assertEqual(t, cfg.Region, "auto")
	if err := cfg.Validate(); err != nil {
		t.Fatalf("Validate() error = %v", err)
	}
}

func TestLoadConfigPathResolution(t *testing.T) {
	explicit := writeConfig(t, `
endpoint = "explicit-endpoint"
bucket = "explicit-bucket"
`, 0o600)
	envPath := writeConfig(t, `
endpoint = "env-endpoint"
bucket = "env-bucket"
`, 0o600)

	t.Run("explicit path wins over AIRPLAN_CONFIG", func(t *testing.T) {
		cfg, err := LoadConfig(ConfigOptions{
			Path: explicit,
			Getenv: envMap(map[string]string{
				"AIRPLAN_CONFIG": envPath,
			}),
		})
		if err != nil {
			t.Fatalf("LoadConfig() error = %v", err)
		}
		assertEqual(t, cfg.Endpoint, "explicit-endpoint")
		assertEqual(t, cfg.Bucket, "explicit-bucket")
	})

	t.Run("AIRPLAN_CONFIG overrides default path", func(t *testing.T) {
		cfg, err := LoadConfig(ConfigOptions{
			Getenv: envMap(map[string]string{
				"AIRPLAN_CONFIG": envPath,
			}),
		})
		if err != nil {
			t.Fatalf("LoadConfig() error = %v", err)
		}
		assertEqual(t, cfg.Endpoint, "env-endpoint")
		assertEqual(t, cfg.Bucket, "env-bucket")
	})

	t.Run("explicit missing option path errors", func(t *testing.T) {
		path := filepath.Join(t.TempDir(), "missing.toml")
		_, err := LoadConfig(ConfigOptions{
			Path: path, Getenv: envMap(nil),
		})
		assertErrorContains(t, err, "config file", strconv.Quote(path),
			"does not exist")
	})

	t.Run("explicit missing environment path errors", func(t *testing.T) {
		path := filepath.Join(t.TempDir(), "missing.toml")
		_, err := LoadConfig(ConfigOptions{Getenv: envMap(map[string]string{
			"AIRPLAN_CONFIG": path,
		})})
		assertErrorContains(t, err, "config file", strconv.Quote(path),
			"does not exist")
	})
}

func TestProfileResolution(t *testing.T) {
	t.Run("options profile wins over environment profile", func(t *testing.T) {
		path := writeConfig(t, `
[profiles.cli]
endpoint = "cli-endpoint"
bucket = "cli-bucket"

[profiles.env]
endpoint = "env-endpoint"
bucket = "env-bucket"
`, 0o600)

		cfg, err := LoadConfig(ConfigOptions{
			Path:    path,
			Profile: "cli",
			Getenv: envMap(map[string]string{
				"AIRPLAN_PROFILE": "env",
			}),
		})
		if err != nil {
			t.Fatalf("LoadConfig() error = %v", err)
		}
		assertEqual(t, cfg.Profile, "cli")
		assertEqual(t, cfg.Endpoint, "cli-endpoint")
	})

	t.Run("environment profile is selected", func(t *testing.T) {
		path := writeConfig(t, `
[profiles.env]
endpoint = "env-endpoint"
bucket = "env-bucket"
`, 0o600)

		cfg, err := LoadConfig(ConfigOptions{
			Path: path,
			Getenv: envMap(map[string]string{
				"AIRPLAN_PROFILE": "env",
			}),
		})
		if err != nil {
			t.Fatalf("LoadConfig() error = %v", err)
		}
		assertEqual(t, cfg.Profile, "env")
	})

	t.Run("forced missing profile errors", func(t *testing.T) {
		path := writeConfig(t, `
[profiles.work]
bucket = "work"

[profiles.home]
bucket = "home"
`, 0o600)

		_, err := LoadConfig(ConfigOptions{
			Path:    path,
			Profile: "missing",
			Getenv:  envMap(nil),
		})
		assertErrorContains(
			t,
			err,
			"profile \"missing\" does not exist",
			"home, work",
		)
	})

	t.Run("default profile is selected", func(t *testing.T) {
		path := writeConfig(t, `
default_profile = "work"

[profiles.work]
endpoint = "work-endpoint"
bucket = "work-bucket"

[profiles.home]
endpoint = "home-endpoint"
bucket = "home-bucket"
`, 0o600)

		cfg, err := LoadConfig(ConfigOptions{
			Path:   path,
			Getenv: envMap(nil),
		})
		if err != nil {
			t.Fatalf("LoadConfig() error = %v", err)
		}
		assertEqual(t, cfg.Profile, "work")
		assertEqual(t, cfg.Endpoint, "work-endpoint")
	})

	t.Run("dangling default profile errors", func(t *testing.T) {
		path := writeConfig(t, `
default_profile = "missing"

[profiles.work]
bucket = "work"
`, 0o600)

		_, err := LoadConfig(ConfigOptions{
			Path:   path,
			Getenv: envMap(nil),
		})
		assertErrorContains(
			t,
			err,
			"default_profile \"missing\" does not exist",
			"work",
		)
	})

	t.Run("exactly one profile is selected", func(t *testing.T) {
		path := writeConfig(t, `
[profiles.only]
endpoint = "only-endpoint"
bucket = "only-bucket"
`, 0o600)

		cfg, err := LoadConfig(ConfigOptions{
			Path:   path,
			Getenv: envMap(nil),
		})
		if err != nil {
			t.Fatalf("LoadConfig() error = %v", err)
		}
		assertEqual(t, cfg.Profile, "only")
	})

	t.Run("root complete after env overlay uses root values", func(t *testing.T) {
		path := writeConfig(t, `
endpoint = "root-endpoint"

[profiles.home]
bucket = "home"

[profiles.work]
bucket = "work"
`, 0o600)

		cfg, err := LoadConfig(ConfigOptions{
			Path: path,
			Getenv: envMap(map[string]string{
				"AIRPLAN_BUCKET": "env-bucket",
			}),
		})
		if err != nil {
			t.Fatalf("LoadConfig() error = %v", err)
		}
		assertEqual(t, cfg.Profile, "")
		assertEqual(t, cfg.Endpoint, "root-endpoint")
		assertEqual(t, cfg.Bucket, "env-bucket")
	})

	t.Run("incomplete root errors and lists profiles", func(t *testing.T) {
		path := writeConfig(t, `
[profiles.home]
bucket = "home"

[profiles.work]
bucket = "work"
`, 0o600)

		_, err := LoadConfig(ConfigOptions{
			Path:   path,
			Getenv: envMap(nil),
		})
		assertErrorContains(
			t,
			err,
			"root-level values are incomplete",
			"home, work",
		)
	})

	t.Run("no profiles uses root values without profile errors", func(t *testing.T) {
		path := writeConfig(t, `
endpoint = "root-endpoint"
`, 0o600)

		cfg, err := LoadConfig(ConfigOptions{
			Path:   path,
			Getenv: envMap(nil),
		})
		if err != nil {
			t.Fatalf("LoadConfig() error = %v", err)
		}
		assertEqual(t, cfg.Profile, "")
		assertEqual(t, cfg.Endpoint, "root-endpoint")
	})

	t.Run("dangling default_profile errors with no profiles", func(t *testing.T) {
		path := writeConfig(t, `
default_profile = "missing"
endpoint = "root-endpoint"
`, 0o600)

		_, err := LoadConfig(ConfigOptions{
			Path:   path,
			Getenv: envMap(nil),
		})
		assertErrorContains(
			t,
			err,
			"default_profile \"missing\" does not exist",
			"none defined",
		)
	})
}

func TestLoadConfigNoFile(t *testing.T) {
	cfg, err := LoadConfig(ConfigOptions{
		Path: missingPath(t),
		Getenv: envMap(map[string]string{
			"AIRPLAN_ENDPOINT": "env-endpoint",
			"AIRPLAN_BUCKET":   "env-bucket",
		}),
	})
	if err != nil {
		t.Fatalf("LoadConfig() error = %v", err)
	}

	assertEqual(t, cfg.Profile, "")
	assertEqual(t, cfg.Endpoint, "env-endpoint")
	assertEqual(t, cfg.Bucket, "env-bucket")
	assertEqual(t, cfg.Region, "auto")
}

func TestLoadConfigMalformedFile(t *testing.T) {
	path := writeConfig(t, `bucket = [`, 0o600)

	_, err := LoadConfig(ConfigOptions{
		Path:   path,
		Getenv: envMap(nil),
	})
	assertErrorContains(t, err, "parse config", path)
}

func TestLoadConfigBoolPointerMerging(t *testing.T) {
	path := writeConfig(t, `
endpoint = "root-endpoint"
bucket = "root-bucket"
no_source = true

[profiles.work]
no_source = false
`, 0o600)

	cfg, err := LoadConfig(ConfigOptions{
		Path:    path,
		Profile: "work",
		Getenv:  envMap(nil),
	})
	if err != nil {
		t.Fatalf("LoadConfig() error = %v", err)
	}
	assertEqual(t, cfg.NoSource, false)
}

func TestLoadConfigCredentialsPermissionWarning(t *testing.T) {
	if runtime.GOOS == "windows" {
		t.Skip("file permission bits are not meaningful on Windows")
	}

	t.Run("warns when credentials file is broadly readable", func(t *testing.T) {
		path := writeConfig(t, `
endpoint = "root-endpoint"
bucket = "root-bucket"

[profiles.work]
access_key_id = "profile-access"
`, 0o644)

		cfg, err := LoadConfig(ConfigOptions{
			Path:   path,
			Getenv: envMap(nil),
		})
		if err != nil {
			t.Fatalf("LoadConfig() error = %v", err)
		}
		if len(cfg.Warnings) != 1 {
			t.Fatalf("Warnings length = %d, want 1", len(cfg.Warnings))
		}
		assertContains(t, cfg.Warnings[0], path)
		assertContains(t, cfg.Warnings[0], "credentials")
	})

	t.Run("does not warn when credentials file is private", func(t *testing.T) {
		path := writeConfig(t, `
endpoint = "root-endpoint"
bucket = "root-bucket"
access_key_id = "root-access"
`, 0o600)

		cfg, err := LoadConfig(ConfigOptions{
			Path:   path,
			Getenv: envMap(nil),
		})
		if err != nil {
			t.Fatalf("LoadConfig() error = %v", err)
		}
		assertEqual(t, len(cfg.Warnings), 0)
	})

	t.Run("does not warn without credentials", func(t *testing.T) {
		path := writeConfig(t, `
endpoint = "root-endpoint"
bucket = "root-bucket"
`, 0o644)

		cfg, err := LoadConfig(ConfigOptions{
			Path:   path,
			Getenv: envMap(nil),
		})
		if err != nil {
			t.Fatalf("LoadConfig() error = %v", err)
		}
		assertEqual(t, len(cfg.Warnings), 0)
	})

	t.Run("warns for API token without exposing it", func(t *testing.T) {
		const token = "api-token-sentinel"
		path := writeConfig(t, `
backend = "airplan"
api_url = "https://airplan.example.com"
api_token = "`+token+`"
`, 0o644)

		cfg, err := LoadConfig(ConfigOptions{
			Path: path, Getenv: envMap(nil),
		})
		if err != nil {
			t.Fatal(err)
		}
		if len(cfg.Warnings) != 1 {
			t.Fatalf("Warnings = %v, want one", cfg.Warnings)
		}
		if !strings.Contains(cfg.Warnings[0], "credentials") ||
			strings.Contains(cfg.Warnings[0], token) {
			t.Fatalf("warning = %q", cfg.Warnings[0])
		}
	})
}

func TestValidateErrorContent(t *testing.T) {
	t.Run("resolved profile", func(t *testing.T) {
		err := (&Config{Profile: "work"}).Validate()
		assertErrorContains(
			t,
			err,
			"endpoint",
			"bucket",
			"profile \"work\" was resolved",
			"--endpoint",
			"--bucket",
			"AIRPLAN_ENDPOINT",
			"AIRPLAN_BUCKET",
			"config file key",
		)
	})

	t.Run("root values", func(t *testing.T) {
		err := (&Config{Endpoint: "set"}).Validate()
		assertErrorContains(
			t,
			err,
			"bucket",
			"root-level values were used",
			"--bucket",
			"AIRPLAN_BUCKET",
		)
	})
}

func TestValidateCredentials(t *testing.T) {
	base := Config{
		Endpoint: "https://s3.example.com",
		Bucket:   "plans",
	}

	t.Run("ambient chain", func(t *testing.T) {
		if err := base.Validate(); err != nil {
			t.Fatal(err)
		}
	})

	t.Run("complete explicit pair", func(t *testing.T) {
		cfg := base
		cfg.AccessKeyID = "id"
		cfg.SecretAccessKey = "secret"
		if err := cfg.Validate(); err != nil {
			t.Fatal(err)
		}
	})

	for _, tt := range []struct {
		name   string
		access string
		secret string
	}{
		{"access key only", "id", ""},
		{"secret key only", "", "secret"},
	} {
		t.Run(tt.name, func(t *testing.T) {
			cfg := base
			cfg.AccessKeyID = tt.access
			cfg.SecretAccessKey = tt.secret
			err := cfg.Validate()
			assertErrorContains(t, err,
				"access_key_id and secret_access_key",
				"configured together")
		})
	}

	t.Run("mixed precedence may complete pair", func(t *testing.T) {
		path := writeConfig(t, `
endpoint = "https://s3.example.com"
bucket = "plans"
access_key_id = "from-file"
`, 0o600)
		cfg, err := LoadConfig(ConfigOptions{
			Path: path,
			Getenv: envMap(map[string]string{
				"AIRPLAN_SECRET_ACCESS_KEY": "from-env",
			}),
		})
		if err != nil {
			t.Fatal(err)
		}
		if err := cfg.Validate(); err != nil {
			t.Fatal(err)
		}
	})

	t.Run("profile partial remains invalid", func(t *testing.T) {
		path := writeConfig(t, `
[profiles.work]
endpoint = "https://s3.example.com"
bucket = "plans"
secret_access_key = "secret-only"
`, 0o600)
		cfg, err := LoadConfig(ConfigOptions{
			Path: path, Profile: "work", Getenv: envMap(nil),
		})
		if err != nil {
			t.Fatal(err)
		}
		assertErrorContains(t, cfg.Validate(),
			"access_key_id and secret_access_key")
	})

	t.Run("environment partial remains invalid", func(t *testing.T) {
		cfg, err := LoadConfig(ConfigOptions{
			Path: missingPath(t),
			Getenv: envMap(map[string]string{
				"AIRPLAN_ENDPOINT":      "https://s3.example.com",
				"AIRPLAN_BUCKET":        "plans",
				"AIRPLAN_ACCESS_KEY_ID": "id-only",
			}),
		})
		if err != nil {
			t.Fatal(err)
		}
		assertErrorContains(t, cfg.Validate(),
			"access_key_id and secret_access_key")
	})

	t.Run("root file partial remains invalid", func(t *testing.T) {
		path := writeConfig(t, `
endpoint = "https://s3.example.com"
bucket = "plans"
access_key_id = "id-only"
`, 0o600)
		cfg, err := LoadConfig(ConfigOptions{
			Path: path, Getenv: envMap(nil),
		})
		if err != nil {
			t.Fatal(err)
		}
		assertErrorContains(t, cfg.Validate(),
			"access_key_id and secret_access_key")
	})
}

func TestValidateURLsAndKeyPrefix(t *testing.T) {
	valid := Config{
		Endpoint:      "https://s3.example.com/api/",
		Bucket:        "plans",
		PublicBaseURL: "https://cdn.example.com/shared/plans/",
		KeyPrefix:     "team/Jiméh plans",
	}
	if err := valid.Validate(); err != nil {
		t.Fatalf("valid config rejected: %v", err)
	}

	for _, tt := range []struct {
		name   string
		mutate func(*Config)
		want   string
	}{
		{
			"endpoint scheme", func(c *Config) { c.Endpoint = "s3.example.com" },
			"scheme must be http or https",
		},
		{
			"endpoint host", func(c *Config) { c.Endpoint = "https:///api" },
			"host is required",
		},
		{
			"endpoint query", func(c *Config) { c.Endpoint += "?x=1" },
			"query",
		},
		{"public user info", func(c *Config) {
			c.PublicBaseURL = "https://user@cdn.example.com"
		}, "user info"},
		{"empty prefix segment", func(c *Config) {
			c.KeyPrefix = "team//plans"
		}, "path segments"},
		{"dot prefix segment", func(c *Config) {
			c.KeyPrefix = "team/../plans"
		}, "path segments"},
	} {
		t.Run(tt.name, func(t *testing.T) {
			cfg := valid
			tt.mutate(&cfg)
			assertErrorContains(t, cfg.Validate(), tt.want)
		})
	}
}

func TestDefaultConfigPath(t *testing.T) {
	t.Run("prefers XDG_CONFIG_HOME", func(t *testing.T) {
		dir := t.TempDir()
		t.Setenv("XDG_CONFIG_HOME", dir)

		path, err := DefaultConfigPath()
		if err != nil {
			t.Fatalf("DefaultConfigPath() error = %v", err)
		}
		assertEqual(t, path, filepath.Join(dir, "airplan", "config.toml"))
	})

	t.Run("falls back to the platform config directory", func(t *testing.T) {
		dir := t.TempDir()
		t.Setenv("XDG_CONFIG_HOME", "")
		setUserConfigDirEnv(t, dir)

		configDir := filepath.Join(dir, ".config")
		if runtime.GOOS == "windows" {
			var err error
			configDir, err = os.UserConfigDir()
			if err != nil {
				t.Fatalf("os.UserConfigDir() error = %v", err)
			}
		}

		path, err := DefaultConfigPath()
		if err != nil {
			t.Fatalf("DefaultConfigPath() error = %v", err)
		}
		assertEqual(
			t,
			path,
			filepath.Join(configDir, "airplan", "config.toml"),
		)
	})
}

func TestResolveManifestPathPrecedence(t *testing.T) {
	t.Run("explicit path wins and remains relative", func(t *testing.T) {
		got, err := ResolveManifestPath("relative/manifest.jsonl", envMap(
			map[string]string{"AIRPLAN_MANIFEST": "/env/manifest.jsonl"},
		))
		if err != nil {
			t.Fatal(err)
		}
		assertEqual(t, got, "relative/manifest.jsonl")
	})

	t.Run("environment path wins over default", func(t *testing.T) {
		got, err := ResolveManifestPath("", envMap(map[string]string{
			"AIRPLAN_MANIFEST": "/env/manifest.jsonl",
		}))
		if err != nil {
			t.Fatal(err)
		}
		assertEqual(t, got, "/env/manifest.jsonl")
	})

	t.Run("falls back to platform default", func(t *testing.T) {
		stateDir := t.TempDir()
		t.Setenv("XDG_STATE_HOME", stateDir)
		got, err := ResolveManifestPath("", envMap(nil))
		if err != nil {
			t.Fatal(err)
		}
		assertEqual(t, got, filepath.Join(stateDir, "airplan", "manifest.jsonl"))
	})
}

func writeConfig(t *testing.T, body string, mode os.FileMode) string {
	t.Helper()

	path := filepath.Join(t.TempDir(), "config.toml")
	contents := []byte(strings.TrimSpace(body) + "\n")
	if err := os.WriteFile(path, contents, mode); err != nil {
		t.Fatalf("WriteFile() error = %v", err)
	}
	if err := os.Chmod(path, mode); err != nil {
		t.Fatalf("Chmod() error = %v", err)
	}
	return path
}

func missingPath(t *testing.T) string {
	t.Helper()
	t.Setenv("XDG_CONFIG_HOME", t.TempDir())
	return ""
}

func envMap(values map[string]string) func(string) string {
	return func(name string) string {
		return values[name]
	}
}

func setUserConfigDirEnv(t *testing.T, dir string) {
	t.Helper()

	switch runtime.GOOS {
	case "windows":
		t.Setenv("AppData", dir)
	case "darwin":
		t.Setenv("HOME", dir)
	default:
		t.Setenv("HOME", dir)
	}
}

func assertEqual[T comparable](t *testing.T, got, want T) {
	t.Helper()
	if got != want {
		t.Fatalf("got %v, want %v", got, want)
	}
}

func assertErrorContains(t *testing.T, err error, substrings ...string) {
	t.Helper()
	if err == nil {
		t.Fatalf("error = nil, want one containing %q", substrings)
	}
	message := err.Error()
	for _, substring := range substrings {
		assertContains(t, message, substring)
	}
}

func assertContains(t *testing.T, text, substring string) {
	t.Helper()
	if !strings.Contains(text, substring) {
		t.Fatalf("%q does not contain %q", text, substring)
	}
}

func TestLoadConfigForcedProfileWithoutProfiles(t *testing.T) {
	path := writeConfig(t, `
endpoint = "https://example.com"
bucket   = "plans"
`, 0o600)

	_, err := LoadConfig(ConfigOptions{
		Path:    path,
		Profile: "work",
		Getenv:  func(string) string { return "" },
	})
	if err == nil {
		t.Fatal("expected error for profile with no profiles defined")
	}
	if !strings.Contains(err.Error(), `profile "work" does not exist`) {
		t.Errorf("error = %v", err)
	}
}

func TestLoadConfigEnvProfileWithoutConfigFile(t *testing.T) {
	env := map[string]string{"AIRPLAN_PROFILE": "work"}

	_, err := LoadConfig(ConfigOptions{
		Path:   missingPath(t),
		Getenv: func(k string) string { return env[k] },
	})
	if err == nil {
		t.Fatal("expected error for AIRPLAN_PROFILE with no config file")
	}
	if !strings.Contains(err.Error(), `profile "work" does not exist`) {
		t.Errorf("error = %v", err)
	}
}

func TestLoadConfigOverrides(t *testing.T) {
	t.Run("overrides beat env and profile", func(t *testing.T) {
		path := writeConfig(t, `
endpoint = "root-endpoint"
bucket   = "root-bucket"
`, 0o600)

		on := true
		cfg, err := LoadConfig(ConfigOptions{
			Path: path,
			Getenv: envMap(map[string]string{
				"AIRPLAN_BUCKET": "env-bucket",
			}),
			Overrides: Settings{
				Bucket:   "flag-bucket",
				NoSource: &on,
			},
		})
		if err != nil {
			t.Fatalf("LoadConfig() error = %v", err)
		}
		assertEqual(t, cfg.Bucket, "flag-bucket")
		assertEqual(t, cfg.Endpoint, "root-endpoint")
		if !cfg.NoSource {
			t.Error("NoSource override not applied")
		}
	})

	t.Run("explicit false overrides config true", func(t *testing.T) {
		path := writeConfig(t, `
endpoint  = "root-endpoint"
bucket    = "root-bucket"
no_source = true
`, 0o600)

		off := false
		cfg, err := LoadConfig(ConfigOptions{
			Path:      path,
			Getenv:    envMap(nil),
			Overrides: Settings{NoSource: &off},
		})
		if err != nil {
			t.Fatalf("LoadConfig() error = %v", err)
		}
		if cfg.NoSource {
			t.Error("explicit false override lost to config true")
		}
	})

	t.Run("overrides complete a multi-profile config", func(t *testing.T) {
		// SPEC §7 step 4: connection flags count toward completeness,
		// so a one-off --endpoint/--bucket run works against a config
		// file that defines several profiles and no default.
		path := writeConfig(t, `
[profiles.home]
endpoint = "home-endpoint"
bucket   = "home-bucket"

[profiles.work]
endpoint = "work-endpoint"
bucket   = "work-bucket"
`, 0o600)

		cfg, err := LoadConfig(ConfigOptions{
			Path:   path,
			Getenv: envMap(nil),
			Overrides: Settings{
				Endpoint: "flag-endpoint",
				Bucket:   "flag-bucket",
			},
		})
		if err != nil {
			t.Fatalf("LoadConfig() error = %v", err)
		}
		assertEqual(t, cfg.Profile, "")
		assertEqual(t, cfg.Endpoint, "flag-endpoint")
		assertEqual(t, cfg.Bucket, "flag-bucket")
	})
}

func TestResolveConfigTracksWinningSourcesAndChains(t *testing.T) {
	path := writeConfig(t, `
endpoint       = "https://root.example.com"
bucket         = "same-bucket"
default_profile = "work"

[profiles.work]
bucket = "same-bucket"
`, 0o600)
	env := map[string]string{
		"AIRPLAN_PROFILE": "work",
		"AIRPLAN_BUCKET":  "same-bucket",
	}
	resolution, err := ResolveConfig(ConfigOptions{
		Path:   path,
		Getenv: envMap(env),
		Overrides: Settings{
			Bucket:           "same-bucket",
			NoSource:         boolPointer(false),
			Indexable:        boolPointer(true),
			NoExternalAssets: boolPointer(true),
		},
	})
	if err != nil {
		t.Fatal(err)
	}
	if resolution.ConfigPath.Path != path || !resolution.ConfigPath.Exists ||
		resolution.ConfigPath.Source.Name != "--config" {
		t.Fatalf("config path resolution = %+v", resolution.ConfigPath)
	}
	if resolution.Profile.Name != "work" ||
		resolution.Profile.Source.Name != "AIRPLAN_PROFILE" {
		t.Fatalf("profile resolution = %+v", resolution.Profile)
	}
	bucket := resolution.Fields["bucket"]
	if bucket.Source == nil || bucket.Source.Name != "--bucket" {
		t.Fatalf("bucket source = %+v", bucket.Source)
	}
	wantSources := []string{
		"root.bucket", "profiles.work.bucket", "AIRPLAN_BUCKET", "--bucket",
	}
	if len(bucket.Sources) != len(wantSources) {
		t.Fatalf("bucket sources = %+v", bucket.Sources)
	}
	for i, want := range wantSources {
		if bucket.Sources[i].Name != want {
			t.Fatalf("bucket source %d = %+v, want %q",
				i, bucket.Sources[i], want)
		}
	}
	noSource := resolution.Fields["no_source"]
	if noSource.Source == nil || noSource.Source.Name != "--no-source" ||
		resolution.Config.NoSource {
		t.Fatalf("no_source resolution = %+v, value %v",
			noSource, resolution.Config.NoSource)
	}
	for field, wantValue := range map[string]bool{
		"indexable": true, "no_external_assets": true,
	} {
		resolved := resolution.Fields[field]
		if resolved.Source == nil ||
			resolved.Source.Kind != ConfigSourceOverride {
			t.Fatalf("%s resolution = %+v", field, resolved)
		}
		var value bool
		switch field {
		case "indexable":
			value = resolution.Config.Indexable
		case "no_external_assets":
			value = resolution.Config.NoExternalAssets
		}
		if value != wantValue {
			t.Fatalf("%s value = %v, want %v", field, value, wantValue)
		}
	}
	region := resolution.Fields["region"]
	if region.Source == nil || region.Source.Kind != ConfigSourceBuiltin {
		t.Fatalf("region source = %+v", region.Source)
	}
}

func TestResolveConfigTracksBackendAndAPIFieldSources(t *testing.T) {
	path := writeConfig(t, `
backend = "s3"
api_url = "https://root.example.com"

[profiles.remote]
backend = "airplan"
api_url = "https://profile.example.com"
api_token = "profile-token"
`, 0o600)
	resolution, err := ResolveConfig(ConfigOptions{
		Path: path, Profile: "remote",
		Getenv: envMap(map[string]string{
			"AIRPLAN_API_URL": "https://env.example.com",
		}),
		Overrides: Settings{APIToken: "override-token"},
	})
	if err != nil {
		t.Fatal(err)
	}

	backend := resolution.Fields["backend"]
	if backend.Source == nil ||
		backend.Source.Name != "profiles.remote.backend" {
		t.Fatalf("backend source = %+v", backend.Source)
	}
	if len(backend.Sources) != 3 ||
		backend.Sources[0].Kind != ConfigSourceBuiltin ||
		backend.Sources[1].Name != "root.backend" ||
		backend.Sources[2].Name != "profiles.remote.backend" {
		t.Fatalf("backend sources = %+v", backend.Sources)
	}
	if source := resolution.Fields["api_url"].Source; source == nil || source.Name != "AIRPLAN_API_URL" {
		t.Fatalf("api_url source = %+v", source)
	}
	if source := resolution.Fields["api_token"].Source; source == nil ||
		source.Name != "ConfigOptions.Overrides.api_token" {
		t.Fatalf("api_token source = %+v", source)
	}
}

func TestProfileResolutionAcceptsCompleteRootAirplanBackend(t *testing.T) {
	path := writeConfig(t, `
backend = "airplan"
api_url = "https://airplan.example.com"
api_token = "root-token"

[profiles.home]
backend = "s3"

[profiles.work]
backend = "s3"
`, 0o600)
	resolution, err := ResolveConfig(ConfigOptions{
		Path: path, Getenv: envMap(nil),
	})
	if err != nil {
		t.Fatal(err)
	}
	if resolution.Profile.Name != "" ||
		resolution.Profile.Source.Name != "complete root-level resolution" {
		t.Fatalf("profile resolution = %+v", resolution.Profile)
	}
	if err := resolution.Config.Validate(); err != nil {
		t.Fatal(err)
	}
}

func TestResolveConfigTracksDefaultAndRootProfileSelection(t *testing.T) {
	t.Run("default profile", func(t *testing.T) {
		path := writeConfig(t, `
default_profile = "work"
[profiles.work]
`, 0o600)
		resolution, err := ResolveConfig(ConfigOptions{
			Path: path, Getenv: envMap(nil),
		})
		if err != nil {
			t.Fatal(err)
		}
		if resolution.Profile.Name != "work" ||
			resolution.Profile.Source.Name != "default_profile" ||
			resolution.Profile.Source.Path != path {
			t.Fatalf("profile resolution = %+v", resolution.Profile)
		}
	})

	t.Run("explicit profile", func(t *testing.T) {
		path := writeConfig(t, `
[profiles.home]
[profiles.work]
`, 0o600)
		resolution, err := ResolveConfig(ConfigOptions{
			Path: path, Profile: "home", Getenv: envMap(nil),
		})
		if err != nil {
			t.Fatal(err)
		}
		if resolution.Profile.Name != "home" ||
			resolution.Profile.Source.Name != "--profile" {
			t.Fatalf("profile resolution = %+v", resolution.Profile)
		}
	})

	t.Run("single profile", func(t *testing.T) {
		path := writeConfig(t, "[profiles.only]\n", 0o600)
		resolution, err := ResolveConfig(ConfigOptions{
			Path: path, Getenv: envMap(nil),
		})
		if err != nil {
			t.Fatal(err)
		}
		if resolution.Profile.Name != "only" ||
			resolution.Profile.Source.Name != "single named profile" {
			t.Fatalf("profile resolution = %+v", resolution.Profile)
		}
	})

	t.Run("no profiles", func(t *testing.T) {
		resolution, err := ResolveConfig(ConfigOptions{
			Path: missingPath(t), Getenv: envMap(nil),
		})
		if err != nil {
			t.Fatal(err)
		}
		if resolution.Profile.Name != "" ||
			resolution.Profile.Source.Name != "no named profiles" {
			t.Fatalf("profile resolution = %+v", resolution.Profile)
		}
		if resolution.ConfigPath.Exists ||
			resolution.ConfigPath.Source.Kind != ConfigSourceBuiltin {
			t.Fatalf("config path resolution = %+v", resolution.ConfigPath)
		}
	})

	t.Run("environment config path", func(t *testing.T) {
		path := writeConfig(t, "bucket = \"plans\"\n", 0o600)
		resolution, err := ResolveConfig(ConfigOptions{
			Getenv: envMap(map[string]string{"AIRPLAN_CONFIG": path}),
		})
		if err != nil {
			t.Fatal(err)
		}
		if resolution.ConfigPath.Path != path ||
			resolution.ConfigPath.Source.Name != "AIRPLAN_CONFIG" {
			t.Fatalf("config path resolution = %+v", resolution.ConfigPath)
		}
	})

	t.Run("complete root-level resolution", func(t *testing.T) {
		path := writeConfig(t, `
[profiles.home]
[profiles.work]
`, 0o600)
		resolution, err := ResolveConfig(ConfigOptions{
			Path: path, Getenv: envMap(nil),
			Overrides: Settings{
				Endpoint: "https://flag.example.com", Bucket: "plans",
			},
		})
		if err != nil {
			t.Fatal(err)
		}
		if resolution.Profile.Name != "" ||
			resolution.Profile.Source.Name != "complete root-level resolution" {
			t.Fatalf("profile resolution = %+v", resolution.Profile)
		}
	})
}

func TestConfigFieldDefinitionsCoverSettings(t *testing.T) {
	want := make(map[string]bool)
	typeOfSettings := reflect.TypeOf(Settings{})
	for i := range typeOfSettings.NumField() {
		name := strings.Split(typeOfSettings.Field(i).Tag.Get("toml"), ",")[0]
		want[name] = true
	}

	got := make(map[string]bool)
	envNames := make(map[string]bool)
	for _, field := range configFieldDefinitions {
		if got[field.name] {
			t.Fatalf("duplicate config field definition %q", field.name)
		}
		got[field.name] = true
		if field.overrideSource == "" {
			t.Fatalf("field %q has no override source", field.name)
		}
		if field.envName != "" {
			if envNames[field.envName] {
				t.Fatalf("duplicate config env name %q", field.envName)
			}
			envNames[field.envName] = true
		}
	}
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("config field definitions = %v, want Settings fields %v",
			got, want)
	}
}

func TestResolveConfigLabelsLibraryCredentialOverridesAccurately(t *testing.T) {
	resolution, err := ResolveConfig(ConfigOptions{
		Getenv: envMap(nil),
		Overrides: Settings{
			AccessKeyID: "access", SecretAccessKey: "secret",
		},
	})
	if err != nil {
		t.Fatal(err)
	}
	for field, want := range map[string]string{
		"access_key_id":     "ConfigOptions.Overrides.access_key_id",
		"secret_access_key": "ConfigOptions.Overrides.secret_access_key",
	} {
		source := resolution.Fields[field].Source
		if source == nil || source.Name != want {
			t.Fatalf("%s source = %+v, want %q", field, source, want)
		}
	}
}

func boolPointer(value bool) *bool { return &value }

func TestParseTimeout(t *testing.T) {
	tests := []struct {
		in      string
		want    time.Duration
		wantErr bool
	}{
		{"20s", 20 * time.Second, false},
		{"1m30s", 90 * time.Second, false},
		{"500ms", 500 * time.Millisecond, false},
		{"30", 30 * time.Second, false},
		{"0", 0, false},
		{" 5s ", 5 * time.Second, false},
		{"-1", 0, true},
		{"-5s", 0, true},
		{"bogus", 0, true},
		{"", 0, true},
		{"18446744074", 0, true},
		{"9223372036854775807", 0, true},
	}
	for _, tt := range tests {
		got, err := parseTimeout(tt.in)
		if (err != nil) != tt.wantErr {
			t.Errorf("parseTimeout(%q) error = %v, wantErr %v",
				tt.in, err, tt.wantErr)
			continue
		}
		if !tt.wantErr && got != tt.want {
			t.Errorf("parseTimeout(%q) = %v, want %v", tt.in, got, tt.want)
		}
	}
}

func TestLoadConfigTimeout(t *testing.T) {
	base := `
endpoint = "e"
bucket   = "b"
`

	t.Run("default", func(t *testing.T) {
		if DefaultTimeout != 30*time.Second {
			t.Fatalf("DefaultTimeout = %v, want 30s", DefaultTimeout)
		}
		cfg, err := LoadConfig(ConfigOptions{
			Path:   writeConfig(t, base, 0o600),
			Getenv: envMap(nil),
		})
		if err != nil {
			t.Fatal(err)
		}
		if cfg.Timeout != DefaultTimeout {
			t.Errorf("Timeout = %v, want %v", cfg.Timeout, DefaultTimeout)
		}
	})

	t.Run("root value", func(t *testing.T) {
		cfg, err := LoadConfig(ConfigOptions{
			Path:   writeConfig(t, base+"timeout = \"45s\"\n", 0o600),
			Getenv: envMap(nil),
		})
		if err != nil {
			t.Fatal(err)
		}
		if cfg.Timeout != 45*time.Second {
			t.Errorf("Timeout = %v, want 45s", cfg.Timeout)
		}
	})

	t.Run("profile overrides root", func(t *testing.T) {
		cfg, err := LoadConfig(ConfigOptions{
			Path: writeConfig(t, base+`
timeout = "45s"

[profiles.work]
timeout = "90s"
`, 0o600),
			Getenv: envMap(nil),
		})
		if err != nil {
			t.Fatal(err)
		}
		if cfg.Timeout != 90*time.Second {
			t.Errorf("Timeout = %v, want 90s", cfg.Timeout)
		}
	})

	t.Run("env overrides file, flag overrides env", func(t *testing.T) {
		env := map[string]string{"AIRPLAN_TIMEOUT": "10s"}

		cfg, err := LoadConfig(ConfigOptions{
			Path:   writeConfig(t, base+"timeout = \"45s\"\n", 0o600),
			Getenv: envMap(env),
		})
		if err != nil {
			t.Fatal(err)
		}
		if cfg.Timeout != 10*time.Second {
			t.Errorf("env: Timeout = %v, want 10s", cfg.Timeout)
		}

		cfg, err = LoadConfig(ConfigOptions{
			Path:      writeConfig(t, base+"timeout = \"45s\"\n", 0o600),
			Getenv:    envMap(env),
			Overrides: Settings{Timeout: "3s"},
		})
		if err != nil {
			t.Fatal(err)
		}
		if cfg.Timeout != 3*time.Second {
			t.Errorf("flag: Timeout = %v, want 3s", cfg.Timeout)
		}
	})

	t.Run("zero disables", func(t *testing.T) {
		cfg, err := LoadConfig(ConfigOptions{
			Path:      writeConfig(t, base, 0o600),
			Getenv:    envMap(nil),
			Overrides: Settings{Timeout: "0"},
		})
		if err != nil {
			t.Fatal(err)
		}
		if cfg.Timeout != 0 {
			t.Errorf("Timeout = %v, want 0", cfg.Timeout)
		}
	})

	t.Run("invalid value errors", func(t *testing.T) {
		_, err := LoadConfig(ConfigOptions{
			Path:   writeConfig(t, base+"timeout = \"bogus\"\n", 0o600),
			Getenv: envMap(nil),
		})
		assertErrorContains(t, err, "invalid timeout \"bogus\"")
	})
}

func TestLoadConfigRejectsUnknownKeys(t *testing.T) {
	path := writeConfig(t, `
endpoint = "e"
bucet    = "typo"
`, 0o600)

	_, err := LoadConfig(ConfigOptions{Path: path, Getenv: envMap(nil)})
	assertErrorContains(t, err, "unknown config key", "bucet")
}

func TestListConfigProfilesReturnsSortedInventory(t *testing.T) {
	path := writeConfig(t, `
endpoint = "not a URL"
default_profile = "alpha"

[profiles.zulu]
timeout = "not a duration"

[profiles.alpha]
access_key_id = "access"
`, 0o600)

	result, err := ListConfigProfiles(ConfigProfilesOptions{
		Path: path,
		Getenv: envMap(map[string]string{
			"AIRPLAN_PROFILE":            "missing",
			"AIRPLAN_NO_EXTERNAL_ASSETS": "not-a-boolean",
			"AIRPLAN_TIMEOUT":            "not-a-duration",
		}),
	})
	if err != nil {
		t.Fatal(err)
	}
	want := []ConfigProfile{
		{Name: "alpha", Default: true},
		{Name: "zulu", Default: false},
	}
	if !reflect.DeepEqual(result.Profiles, want) {
		t.Fatalf("Profiles = %#v, want %#v", result.Profiles, want)
	}
	if result.Profiles == nil {
		t.Fatal("Profiles is nil")
	}
}

func TestListConfigProfilesDoesNotDefaultEmptyProfileName(t *testing.T) {
	path := writeConfig(t, `[profiles.""]`+"\n", 0o600)

	result, err := ListConfigProfiles(ConfigProfilesOptions{
		Path: path, Getenv: envMap(nil),
	})
	if err != nil {
		t.Fatal(err)
	}
	want := []ConfigProfile{{Name: "", Default: false}}
	if !reflect.DeepEqual(result.Profiles, want) {
		t.Fatalf("Profiles = %#v, want %#v", result.Profiles, want)
	}
}

func TestListConfigProfilesPathPrecedenceAndMissingFiles(t *testing.T) {
	envPath := writeConfig(t, "[profiles.environment]\n", 0o600)
	explicitPath := writeConfig(t, "[profiles.explicit]\n", 0o600)

	result, err := ListConfigProfiles(ConfigProfilesOptions{
		Path: explicitPath,
		Getenv: envMap(map[string]string{
			"AIRPLAN_CONFIG": envPath,
		}),
	})
	if err != nil {
		t.Fatal(err)
	}
	if len(result.Profiles) != 1 ||
		result.Profiles[0].Name != "explicit" {
		t.Fatalf("Profiles = %#v", result.Profiles)
	}

	result, err = ListConfigProfiles(ConfigProfilesOptions{
		Getenv: envMap(map[string]string{
			"AIRPLAN_CONFIG": envPath,
		}),
	})
	if err != nil {
		t.Fatal(err)
	}
	if len(result.Profiles) != 1 ||
		result.Profiles[0].Name != "environment" {
		t.Fatalf("Profiles = %#v", result.Profiles)
	}

	missing := filepath.Join(t.TempDir(), "missing.toml")
	_, err = ListConfigProfiles(ConfigProfilesOptions{
		Path: missing, Getenv: envMap(nil),
	})
	assertErrorContains(t, err, "does not exist", strconv.Quote(missing))

	_, err = ListConfigProfiles(ConfigProfilesOptions{
		Getenv: envMap(map[string]string{"AIRPLAN_CONFIG": missing}),
	})
	assertErrorContains(t, err, "does not exist", strconv.Quote(missing))
}

func TestListConfigProfilesEmptyDefaultAndRootOnlyConfig(t *testing.T) {
	t.Setenv("XDG_CONFIG_HOME", t.TempDir())

	result, err := ListConfigProfiles(ConfigProfilesOptions{
		Getenv: envMap(nil),
	})
	if err != nil {
		t.Fatal(err)
	}
	if result.Profiles == nil || len(result.Profiles) != 0 {
		t.Fatalf("Profiles = %#v, want non-nil empty slice", result.Profiles)
	}

	result, err = ListConfigProfiles(ConfigProfilesOptions{
		Path:   writeConfig(t, "bucket = \"plans\"\n", 0o600),
		Getenv: envMap(nil),
	})
	if err != nil {
		t.Fatal(err)
	}
	if result.Profiles == nil || len(result.Profiles) != 0 {
		t.Fatalf("Profiles = %#v, want non-nil empty slice", result.Profiles)
	}
}

func TestListConfigProfilesReturnsConfigFileErrors(t *testing.T) {
	for _, tc := range []struct {
		name    string
		config  string
		wantErr string
	}{
		{
			name: "malformed TOML", config: "[profiles.work\n",
			wantErr: "parse config",
		},
		{
			name: "unknown key", config: "bucet = \"plans\"\n",
			wantErr: "unknown config key",
		},
		{
			name: "dangling default",
			config: `
default_profile = "missing"
[profiles.work]
`,
			wantErr: "default_profile \"missing\" does not exist",
		},
	} {
		t.Run(tc.name, func(t *testing.T) {
			_, err := ListConfigProfiles(ConfigProfilesOptions{
				Path:   writeConfig(t, tc.config, 0o600),
				Getenv: envMap(nil),
			})
			assertErrorContains(t, err, tc.wantErr)
		})
	}
}

func TestListConfigProfilesWarnsForReadableCredentials(t *testing.T) {
	if runtime.GOOS == "windows" {
		t.Skip("POSIX permission warning does not apply on Windows")
	}
	path := writeConfig(t, `
[profiles.work]
secret_access_key = "secret-sentinel"
`, 0o644)

	result, err := ListConfigProfiles(ConfigProfilesOptions{
		Path: path, Getenv: envMap(nil),
	})
	if err != nil {
		t.Fatal(err)
	}
	if len(result.Warnings) != 1 ||
		!strings.Contains(result.Warnings[0], "contains credentials") {
		t.Fatalf("Warnings = %#v", result.Warnings)
	}
	if strings.Contains(result.Warnings[0], "secret-sentinel") {
		t.Fatalf("warning leaked credential: %q", result.Warnings[0])
	}
}

func TestLocalBackendConfig(t *testing.T) {
	t.Run("requires storage_dir and public_base_url", func(t *testing.T) {
		cfg := &Config{Backend: BackendLocal}
		assertErrorContains(t, cfg.Validate(),
			"storage_dir", "public_base_url", "AIRPLAN_STORAGE_DIR",
			"AIRPLAN_PUBLIC_BASE_URL")
		cfg.StorageDir, cfg.PublicBaseURL = "/plans", "not a url"
		assertErrorContains(t, cfg.Validate(), "public_base_url")
		cfg.PublicBaseURL = "https://plans.example.com"
		if err := cfg.Validate(); err != nil {
			t.Fatalf("Validate() = %v", err)
		}
	})

	t.Run("refuses a served prefix serve cannot answer", func(t *testing.T) {
		for _, test := range []struct {
			base, prefix, wantErr string
		}{
			{base: "https://plans.example.com", prefix: ""},
			{base: "https://plans.example.com/", prefix: "team"},
			{base: "https://plans.example.com", prefix: "/team/plans/"},
			{base: "https://plans.example.com", prefix: "apix"},
			// The reserved check applies to the first segment of the whole
			// served prefix, so a key_prefix beneath a base path is free.
			{base: "https://plans.example.com/plans", prefix: "api"},
			{base: "https://plans.example.com/team%20plans/", prefix: "mcp"},
			{base: "https://plans.example.com/apix", prefix: ""},
			{
				base: "https://plans.example.com", prefix: "api/uploads",
				wantErr: `key_prefix "api/uploads" starts with the reserved route segment "api"`,
			},
			{
				base: "https://plans.example.com/", prefix: "/mcp",
				wantErr: `reserved route segment "mcp"`,
			},
			{
				base: "https://plans.example.com", prefix: "healthz",
				wantErr: `reserved route segment "healthz"`,
			},
			{
				base: "https://plans.example.com", prefix: "openapi.yaml",
				wantErr: `reserved route segment "openapi.yaml"`,
			},
			{
				base: "https://plans.example.com/api", prefix: "",
				wantErr: `public_base_url "https://plans.example.com/api" path starts with the reserved route segment "api"`,
			},
			{
				base: "https://plans.example.com/mcp/plans/", prefix: "team",
				wantErr: `reserved route segment "mcp"`,
			},
			{
				base: "https://plans.example.com/a//b", prefix: "",
				wantErr: "empty, dot, or dot-dot segments",
			},
			{
				base: "https://plans.example.com/a/./b", prefix: "",
				wantErr: "empty, dot, or dot-dot segments",
			},
			{
				// The path is checked decoded, as serve sees it.
				base: "https://plans.example.com/a/%2E%2E/b", prefix: "",
				wantErr: "empty, dot, or dot-dot segments",
			},
		} {
			cfg := &Config{
				Backend: BackendLocal, StorageDir: "/plans",
				PublicBaseURL: test.base, KeyPrefix: test.prefix,
			}
			err := cfg.Validate()
			switch {
			case test.wantErr == "" && err != nil:
				t.Errorf("base %q prefix %q = %v, want no error",
					test.base, test.prefix, err)
			case test.wantErr != "" &&
				(err == nil || !strings.Contains(err.Error(), test.wantErr)):
				t.Errorf("base %q prefix %q = %v, want it to contain %q",
					test.base, test.prefix, err, test.wantErr)
			}
		}

		// An S3 profile is served by its storage provider, so neither rule
		// applies to it.
		s3 := &Config{
			Endpoint: "https://s3.example.com", Bucket: "plans",
			PublicBaseURL: "https://plans.example.com/api//x", KeyPrefix: "api",
		}
		if err := s3.Validate(); err != nil {
			t.Fatalf("S3 Validate() = %v", err)
		}

		// Client construction validates, so every storage-backed operation
		// refuses the prefix, not only serve.
		_, err := New(context.Background(), &Config{
			Backend: BackendLocal, StorageDir: t.TempDir(),
			PublicBaseURL: "https://plans.example.com", KeyPrefix: "api",
			Repository: "none",
		})
		assertErrorContains(t, err, `reserved route segment "api"`)
	})

	t.Run("resolves the storage directory and uses it as the bucket identity",
		func(t *testing.T) {
			working, err := os.Getwd()
			if err != nil {
				t.Fatal(err)
			}
			path := writeConfig(t, `
backend = "local"
storage_dir = "plans"
public_base_url = "https://plans.example.com"
bucket = "ignored-bucket"
`, 0o600)
			cfg, err := LoadConfig(ConfigOptions{
				Path: path, Getenv: envMap(nil),
			})
			if err != nil {
				t.Fatal(err)
			}
			// The path is relative to the working directory, as template
			// paths are, and not to the config file's directory.
			want := filepath.Join(working, "plans")
			assertEqual(t, cfg.StorageDir, want)
			assertEqual(t, cfg.Bucket, want)

			// The environment and an override each replace the file value.
			// The paths are real temporary directories so that they are
			// absolute in the platform's own form.
			fromEnvironment := filepath.Join(t.TempDir(), "from-env")
			cfg, err = LoadConfig(ConfigOptions{
				Path:   path,
				Getenv: envMap(map[string]string{"AIRPLAN_STORAGE_DIR": fromEnvironment}),
			})
			if err != nil {
				t.Fatal(err)
			}
			assertEqual(t, cfg.Bucket, fromEnvironment)

			fromOverride := filepath.Join(t.TempDir(), "from-override")
			cfg, err = LoadConfig(ConfigOptions{
				Path: path,
				Getenv: envMap(map[string]string{
					"AIRPLAN_STORAGE_DIR": fromEnvironment,
				}),
				Overrides: Settings{StorageDir: fromOverride},
			})
			if err != nil {
				t.Fatal(err)
			}
			assertEqual(t, cfg.Bucket, fromOverride)
		})

	t.Run("completes root-level resolution without a profile", func(t *testing.T) {
		// Two named profiles keep rule 3 (the single-profile shortcut) from
		// applying, so rule 4 runs on the complete root-level values.
		path := writeConfig(t, `
backend = "local"
storage_dir = "/plans"
public_base_url = "https://plans.example.com"

[profiles.other]
backend = "s3"
endpoint = "https://s3.example.com"
bucket = "plans"

[profiles.another]
backend = "s3"
endpoint = "https://s3.example.com"
bucket = "other"
`, 0o600)
		cfg, err := LoadConfig(ConfigOptions{
			Path: path, Getenv: envMap(nil),
		})
		if err != nil {
			t.Fatal(err)
		}
		assertEqual(t, cfg.Profile, "")
		assertEqual(t, cfg.EffectiveBackend(), BackendLocal)
	})

	t.Run("root-level storage_dir alone does not complete resolution",
		func(t *testing.T) {
			// A storage directory without public_base_url cannot print a
			// usable URL, so it must not stand in for a profile choice.
			path := writeConfig(t, `
backend = "local"
storage_dir = "/plans"

[profiles.other]
backend = "s3"
endpoint = "https://s3.example.com"
bucket = "plans"

[profiles.another]
backend = "s3"
endpoint = "https://s3.example.com"
bucket = "other"
`, 0o600)
			_, err := LoadConfig(ConfigOptions{
				Path: path, Getenv: envMap(nil),
			})
			assertErrorContains(t, err,
				"no profile selected and root-level values are incomplete",
				"available profiles: another, other")
		})

	t.Run("warns about the settings each backend leaves inactive",
		func(t *testing.T) {
			for _, test := range []struct {
				name    string
				body    string
				env     map[string]string
				want    []string
				notWant []string
			}{
				{
					name: "local ignores S3 and API settings",
					body: `
backend = "local"
storage_dir = "/plans"
public_base_url = "https://plans.example.com"
endpoint = "https://s3.example.com"
bucket = "plans"
region = "us-east-1"
access_key_id = "id"
`,
					want: []string{
						`config field endpoint is inactive when backend is "local"`,
						`config field bucket is inactive when backend is "local"`,
						`config field region is inactive when backend is "local"`,
						`config field access_key_id is inactive when backend is "local"`,
					},
					notWant: []string{"storage_dir"},
				},
				{
					name: "s3 ignores storage_dir and API settings",
					body: `
endpoint = "https://s3.example.com"
bucket = "plans"
storage_dir = "/plans"
`,
					want: []string{
						`config field storage_dir is inactive when backend is "s3"`,
					},
				},
				{
					name:    "airplan ignores storage_dir",
					body:    "backend = \"airplan\"\nstorage_dir = \"/plans\"\n",
					want:    []string{`config field storage_dir is inactive when backend is "airplan"`},
					notWant: []string{"endpoint"},
				},
			} {
				t.Run(test.name, func(t *testing.T) {
					path := writeConfig(t, test.body, 0o600)
					cfg, err := LoadConfig(ConfigOptions{
						Path: path, Getenv: envMap(test.env),
					})
					if err != nil {
						t.Fatal(err)
					}
					joined := strings.Join(cfg.Warnings, "\n")
					for _, want := range test.want {
						assertContains(t, joined, want)
					}
					for _, notWant := range test.notWant {
						if strings.Contains(joined, notWant) {
							t.Fatalf("Warnings mention %q: %v", notWant, cfg.Warnings)
						}
					}
				})
			}
		})
}

func TestLoadConfigPublicBaseURLAliases(t *testing.T) {
	t.Run("root TOML and profile inheritance", func(t *testing.T) {
		path := writeConfig(t, `
endpoint = "https://s3.example.com"
bucket = "plans"
public_base_url = "https://plans.example.com"
public_base_url_aliases = [
  "https://old.example.com",
  "https://legacy.example.com/plans",
]

[profiles.inherited]
bucket = "inherited-plans"

[profiles.replaced]
bucket = "replaced-plans"
public_base_url_aliases = ["https://work-old.example.com/docs"]

[profiles.cleared]
bucket = "cleared-plans"
public_base_url_aliases = []
`, 0o600)

		inherited, err := ResolveConfig(ConfigOptions{
			Path: path, Profile: "inherited", Getenv: envMap(nil),
		})
		if err != nil {
			t.Fatal(err)
		}
		wantRoot := []string{
			"https://old.example.com",
			"https://legacy.example.com/plans",
		}
		if !reflect.DeepEqual(inherited.Config.PublicBaseURLAliases, wantRoot) {
			t.Fatalf("inherited aliases = %#v, want %#v",
				inherited.Config.PublicBaseURLAliases, wantRoot)
		}
		if got := inherited.Fields["public_base_url_aliases"].Source; got == nil ||
			got.Kind != ConfigSourceRoot ||
			got.Name != "root.public_base_url_aliases" {
			t.Fatalf("inherited source = %#v", got)
		}
		if err := inherited.Config.Validate(); err != nil {
			t.Fatalf("inherited Validate() = %v", err)
		}

		replaced, err := ResolveConfig(ConfigOptions{
			Path: path, Profile: "replaced", Getenv: envMap(nil),
		})
		if err != nil {
			t.Fatal(err)
		}
		wantReplaced := []string{"https://work-old.example.com/docs"}
		if !reflect.DeepEqual(replaced.Config.PublicBaseURLAliases, wantReplaced) {
			t.Fatalf("replaced aliases = %#v, want %#v",
				replaced.Config.PublicBaseURLAliases, wantReplaced)
		}
		replacedField := replaced.Fields["public_base_url_aliases"]
		if replacedField.Source == nil ||
			replacedField.Source.Kind != ConfigSourceProfile ||
			replacedField.Source.Name != "profiles.replaced.public_base_url_aliases" ||
			len(replacedField.Sources) != 2 {
			t.Fatalf("replaced field resolution = %#v", replacedField)
		}

		cleared, err := ResolveConfig(ConfigOptions{
			Path: path, Profile: "cleared", Getenv: envMap(nil),
		})
		if err != nil {
			t.Fatal(err)
		}
		if cleared.Config.PublicBaseURLAliases == nil ||
			len(cleared.Config.PublicBaseURLAliases) != 0 {
			t.Fatalf("cleared aliases = %#v, want non-nil empty slice",
				cleared.Config.PublicBaseURLAliases)
		}
		if got := cleared.Fields["public_base_url_aliases"].Source; got == nil ||
			got.Kind != ConfigSourceProfile ||
			got.Name != "profiles.cleared.public_base_url_aliases" {
			t.Fatalf("cleared source = %#v", got)
		}
		if err := cleared.Config.Validate(); err != nil {
			t.Fatalf("cleared Validate() = %v", err)
		}
	})

	t.Run("env var parsing precedence and overrides", func(t *testing.T) {
		path := writeConfig(t, `
endpoint = "https://s3.example.com"
bucket = "plans"
public_base_url_aliases = ["https://root.example.com"]

[profiles.work]
public_base_url_aliases = ["https://profile.example.com"]
`, 0o600)

		env := envMap(map[string]string{
			"AIRPLAN_PUBLIC_BASE_URL_ALIASES": " https://env1.example.com , https://env2.example.com/plans ",
		})
		res, err := ResolveConfig(ConfigOptions{
			Path: path, Profile: "work", Getenv: env,
		})
		if err != nil {
			t.Fatal(err)
		}
		wantEnv := []string{
			"https://env1.example.com",
			"https://env2.example.com/plans",
		}
		if !reflect.DeepEqual(res.Config.PublicBaseURLAliases, wantEnv) {
			t.Fatalf("env aliases = %#v, want %#v",
				res.Config.PublicBaseURLAliases, wantEnv)
		}
		if got := res.Fields["public_base_url_aliases"].Source; got == nil ||
			got.Kind != ConfigSourceEnv ||
			got.Name != "AIRPLAN_PUBLIC_BASE_URL_ALIASES" {
			t.Fatalf("env source = %#v", got)
		}

		overridden, err := ResolveConfig(ConfigOptions{
			Path: path, Profile: "work", Getenv: env,
			Overrides: Settings{
				PublicBaseURLAliases: []string{" https://override.example.com/plans "},
			},
		})
		if err != nil {
			t.Fatal(err)
		}
		wantOverride := []string{"https://override.example.com/plans"}
		if !reflect.DeepEqual(overridden.Config.PublicBaseURLAliases, wantOverride) {
			t.Fatalf("override aliases = %#v, want %#v",
				overridden.Config.PublicBaseURLAliases, wantOverride)
		}
		if got := overridden.Fields["public_base_url_aliases"].Source; got == nil ||
			got.Kind != ConfigSourceOverride ||
			got.Name != "ConfigOptions.Overrides.public_base_url_aliases" {
			t.Fatalf("override source = %#v", got)
		}

		// TOML values with surrounding whitespace are normalized in Config while
		// unset stays nil.
		paddedCfg, err := LoadConfig(ConfigOptions{
			Path: writeConfig(t, `
endpoint = "https://s3.example.com"
bucket = "plans"
public_base_url_aliases = [" https://legacy.example/plans "]
`, 0o600),
			Getenv: envMap(nil),
		})
		if err != nil {
			t.Fatal(err)
		}
		if !reflect.DeepEqual(paddedCfg.PublicBaseURLAliases, []string{"https://legacy.example/plans"}) {
			t.Fatalf("padded TOML aliases = %#v", paddedCfg.PublicBaseURLAliases)
		}
		unsetCfg, err := LoadConfig(ConfigOptions{
			Path:   missingPath(t),
			Getenv: envMap(nil),
		})
		if err != nil {
			t.Fatal(err)
		}
		if unsetCfg.PublicBaseURLAliases != nil {
			t.Fatalf("unset aliases = %#v, want nil", unsetCfg.PublicBaseURLAliases)
		}

		clearedOverride, err := ResolveConfig(ConfigOptions{
			Path: path, Profile: "work", Getenv: env,
			Overrides: Settings{
				PublicBaseURLAliases: []string{},
			},
		})
		if err != nil {
			t.Fatal(err)
		}
		if clearedOverride.Config.PublicBaseURLAliases == nil ||
			len(clearedOverride.Config.PublicBaseURLAliases) != 0 {
			t.Fatalf("cleared override aliases = %#v, want empty slice",
				clearedOverride.Config.PublicBaseURLAliases)
		}
		if got := clearedOverride.Fields["public_base_url_aliases"].Source; got == nil ||
			got.Kind != ConfigSourceOverride {
			t.Fatalf("cleared override source = %#v", got)
		}

		emptyEnv, err := LoadConfig(ConfigOptions{
			Path: path, Profile: "work",
			Getenv: envMap(map[string]string{
				"AIRPLAN_PUBLIC_BASE_URL_ALIASES": "",
			}),
		})
		if err != nil {
			t.Fatal(err)
		}
		if !reflect.DeepEqual(emptyEnv.PublicBaseURLAliases, []string{"https://profile.example.com"}) {
			t.Fatalf("empty env aliases = %#v, want profile aliases",
				emptyEnv.PublicBaseURLAliases)
		}
	})

	t.Run("rejects malformed comma-separated env values", func(t *testing.T) {
		for _, tc := range []struct {
			name  string
			value string
		}{
			{name: "whitespace only", value: "   "},
			{name: "single comma", value: ","},
			{name: "trailing comma", value: "https://a.example.com,"},
			{name: "leading comma", value: ",https://a.example.com"},
			{name: "double comma", value: "https://a.example.com,,https://b.example.com"},
			{name: "whitespace element", value: "https://a.example.com,   ,https://b.example.com"},
		} {
			t.Run(tc.name, func(t *testing.T) {
				_, err := LoadConfig(ConfigOptions{
					Path: missingPath(t),
					Getenv: envMap(map[string]string{
						"AIRPLAN_PUBLIC_BASE_URL_ALIASES": tc.value,
					}),
				})
				assertErrorContains(t, err,
					"AIRPLAN_PUBLIC_BASE_URL_ALIASES", "empty alias")
			})
		}
	})

	t.Run("validates aliases across backends consistently with public_base_url", func(t *testing.T) {
		for _, tc := range []struct {
			name    string
			aliases []string
			wantErr string
		}{
			{name: "empty element", aliases: []string{""}, wantErr: "empty alias"},
			{name: "whitespace element", aliases: []string{"   "}, wantErr: "empty alias"},
			{
				name:    "second element empty",
				aliases: []string{"https://a.example.com", " "},
				wantErr: "empty alias",
			},
			{
				name:    "missing scheme",
				aliases: []string{"old.example.com"},
				wantErr: "scheme must be http or https",
			},
			{
				name:    "unsupported scheme",
				aliases: []string{"ftp://old.example.com"},
				wantErr: "scheme must be http or https",
			},
			{
				name:    "missing host",
				aliases: []string{"https:///plans"},
				wantErr: "host is required",
			},
			{
				name:    "userinfo",
				aliases: []string{"https://user@old.example.com"},
				wantErr: "user info",
			},
			{
				name:    "query",
				aliases: []string{"https://old.example.com?x=1"},
				wantErr: "query",
			},
			{
				name:    "fragment",
				aliases: []string{"https://old.example.com#section"},
				wantErr: "fragment",
			},
			{
				name:    "invalid utf8",
				aliases: []string{"https://\xff.example.com"},
				wantErr: "UTF-8",
			},
		} {
			t.Run("s3/"+tc.name, func(t *testing.T) {
				cfg := &Config{
					Endpoint:             "https://s3.example.com",
					Bucket:               "plans",
					PublicBaseURLAliases: tc.aliases,
				}
				assertErrorContains(t, cfg.Validate(),
					"public_base_url_aliases", tc.wantErr)
			})
			t.Run("local/"+tc.name, func(t *testing.T) {
				cfg := &Config{
					Backend:              BackendLocal,
					StorageDir:           "/plans",
					PublicBaseURL:        "https://plans.example.com",
					PublicBaseURLAliases: tc.aliases,
				}
				assertErrorContains(t, cfg.Validate(),
					"public_base_url_aliases", tc.wantErr)
			})
		}

		// Trimmed valid aliases pass on S3 and local, and local does not apply
		// served-prefix path restrictions to aliases.
		s3Valid := &Config{
			Endpoint:      "https://s3.example.com",
			Bucket:        "plans",
			PublicBaseURL: "https://plans.example.com",
			PublicBaseURLAliases: []string{
				" https://old.example.com/plans/ ",
				"http://localhost:8080/legacy",
			},
		}
		if err := s3Valid.Validate(); err != nil {
			t.Fatalf("s3 valid aliases rejected: %v", err)
		}

		localValid := &Config{
			Backend:       BackendLocal,
			StorageDir:    "/plans",
			PublicBaseURL: "https://plans.example.com/plans",
			PublicBaseURLAliases: []string{
				"https://old.example.com/api",
				"https://legacy.example.com/a//b",
			},
		}
		if err := localValid.Validate(); err != nil {
			t.Fatalf("local valid aliases rejected: %v", err)
		}

		// Local still requires public_base_url even when aliases are set.
		localMissingPublic := &Config{
			Backend:              BackendLocal,
			StorageDir:           "/plans",
			PublicBaseURLAliases: []string{"https://old.example.com"},
		}
		assertErrorContains(t, localMissingPublic.Validate(), "public_base_url")

		// Airplan backend ignores inactive storage URLs and does not emit an
		// inactive-field warning for public_base_url_aliases (matching
		// public_base_url).
		airplanCfg, err := LoadConfig(ConfigOptions{
			Path: writeConfig(t, `
backend = "airplan"
api_url = "https://airplan.example.com"
api_token = "token"
public_base_url = "://invalid"
public_base_url_aliases = ["://invalid", ""]
`, 0o600),
			Getenv: envMap(nil),
		})
		if err != nil {
			t.Fatal(err)
		}
		if len(airplanCfg.Warnings) != 0 {
			t.Fatalf("airplan warnings = %#v, want none", airplanCfg.Warnings)
		}
		if err := airplanCfg.Validate(); err != nil {
			t.Fatalf("airplan Validate() = %v", err)
		}
	})
}
