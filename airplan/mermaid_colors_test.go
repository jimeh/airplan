package airplan

import (
	"encoding/json"
	"fmt"
	"strings"
	"testing"
)

func TestMermaidSectionColorsInDarkThemes(t *testing.T) {
	type testCase struct {
		name   string
		theme  Theme
		edge   float64 // minimum fill contrast against the page
		onPage float64 // minimum label contrast against the page
	}
	var tests []testCase
	for _, theme := range builtinThemes() {
		if theme.Variant != ThemeVariantDark {
			continue
		}
		edge := 3.0
		if theme.ID == "solarized-dark" {
			edge = 2.8 // Label contrast wins on its lighter surface.
		}
		tests = append(tests, testCase{theme.ID, theme, edge, 7})
	}
	custom := func(name string, edge, onPage float64, change func(*ThemeTokens)) {
		config := validCustomTheme()
		change(&config.ThemeTokens)
		theme, err := normalizeTheme("custom", config)
		if err != nil {
			t.Fatal(err)
		}
		tests = append(tests, testCase{name, theme, edge, onPage})
	}
	custom("gray tokens", 3, 7, func(c *ThemeTokens) {
		c.Accent, c.Success, c.Important = "#999999", "#888888", "#777777"
		c.Warning, c.Danger, c.Info = "#aaaaaa", "#666666", "#bbbbbb"
	})
	custom("alpha tokens", 3, 7, func(c *ThemeTokens) {
		c.Background, c.Surface, c.Foreground = "#101010f0", "#ffffff18", "#ffffffcc"
		c.Accent, c.Success, c.Danger = "#6699ff80", "#66bb7740", "#ee667700"
	})
	custom("translucent background", 3, 7, func(c *ThemeTokens) {
		c.Background, c.Surface = "#101010c0", "#101010"
	})
	custom("dark gray page", 1.8, 7, func(c *ThemeTokens) {
		c.Background, c.Surface = "#3b3b3b", "#4a4a4a"
	})
	custom("gray page", 1.6, 5, func(c *ThemeTokens) {
		c.Background, c.Surface = "#606060", "#606060"
	})
	custom("mid-gray page and black foreground", 2.2, 3, func(c *ThemeTokens) {
		c.Background, c.Surface, c.Foreground = "#757575", "#757575", "#000000"
	})
	custom("mid-gray background and dark surface", 1.8, 3.9, func(c *ThemeTokens) {
		c.Background, c.Surface = "#757575", "#202020"
	})
	custom("dark gray surface and black foreground", 3, 7, func(c *ThemeTokens) {
		c.Background, c.Surface, c.Foreground = "#101010", "#2a2b2b", "#000000"
	})
	custom("black page and dark foreground", 3, 7, func(c *ThemeTokens) {
		c.Background, c.Surface, c.Foreground = "#000000", "#000000", "#333333"
	})

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			variables := mermaidVariables(tt.theme)
			color := func(key string) string {
				value, _ := variables[key].(string)
				if _, err := normalizeHex(value); err != nil || len(value) != 7 {
					t.Fatalf("%s = %q, want an opaque hex color", key, value)
				}
				return value
			}
			radar, _ := variables["radar"].(map[string]any)
			if got, want := radar["graticuleColor"], color("primaryBorderColor"); got != want {
				t.Errorf("radar ring color = %v, want %s", got, want)
			}
			if got, want := radar["axisColor"], color("lineColor"); got != want {
				t.Errorf("radar axis color = %v, want %s", got, want)
			}
			pageColors := []string{color("background"), color("edgeLabelBackground")}
			fills := make([]string, mermaidSectionCount)
			for i := range fills {
				fills[i] = color(fmt.Sprintf("cScale%d", i))
				label := color(fmt.Sprintf("cScaleLabel%d", i))
				color(fmt.Sprintf("cScaleInv%d", i))
				if ratio := contrastRatio(label, fills[i]); ratio < 4.5 {
					t.Errorf("label %d contrast = %.2f on %s, want >= 4.5", i, ratio, fills[i])
				}
				// Mermaid darkens kanban columns by 10 points.
				if lightness := hexLightness(t, fills[i]); lightness < 12 {
					t.Errorf("fill %d %s has lightness %.1f%%, want >= 12%%", i, fills[i], lightness)
				}
				for _, page := range pageColors {
					if ratio := contrastRatio(fills[i], page); ratio < tt.edge {
						t.Errorf("fill %d contrast = %.2f on page %s, want >= %.1f", i, ratio, page, tt.edge)
					}
					if ratio := contrastRatio(label, page); ratio < tt.onPage {
						t.Errorf("label %d contrast = %.2f on page %s, want >= %.1f", i, ratio, page, tt.onPage)
					}
				}
				for j, other := range fills[:i] {
					if distance := parseLinearRGB(fills[i]).distance(parseLinearRGB(other)); distance < 3 {
						t.Errorf("fills %d %s and %d %s are %.1f apart, want >= 3", j, other, i, fills[i], distance)
					}
				}
				if i < mermaidVennCount && color(fmt.Sprintf("venn%d", i+1)) != fills[i] {
					t.Errorf("venn%d does not match cScale%d", i+1, i)
				}
			}
		})
	}
}

func hexLightness(t *testing.T, value string) float64 {
	t.Helper()
	var r, g, b int
	if _, err := fmt.Sscanf(value, "#%02x%02x%02x", &r, &g, &b); err != nil {
		t.Fatal(err)
	}
	return float64(max(r, g, b)+min(r, g, b)) / 2 / 255 * 100
}

func TestMermaidSectionColorsOmittedFromLightPalettes(t *testing.T) {
	config := validCustomTheme()
	config.Variant = ThemeVariantLight
	bundle, err := ResolveThemeBundle("", "", map[string]ThemeConfig{"custom-light": config})
	if err != nil {
		t.Fatal(err)
	}
	var mermaid browserMermaidCatalog
	if err := json.Unmarshal([]byte(bundle.MermaidJSON), &mermaid); err != nil {
		t.Fatal(err)
	}
	palettes := map[string]map[string]any{"print": mermaid.Print}
	for _, theme := range bundle.Catalog {
		if theme.Variant == ThemeVariantLight {
			palettes[theme.ID] = mermaid.Themes[theme.ID]
		}
	}
	if len(palettes) != 7 {
		t.Fatalf("found %d light palettes, want 7", len(palettes))
	}
	for id, palette := range palettes {
		if palette["primaryColor"] == nil {
			t.Errorf("%s palette is missing", id)
		}
		for key := range palette {
			if strings.HasPrefix(key, "cScale") || strings.HasPrefix(key, "venn") || key == "radar" {
				t.Errorf("%s palette sets %s", id, key)
			}
		}
	}
}
