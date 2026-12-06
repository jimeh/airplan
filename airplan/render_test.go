package airplan

import (
	"bytes"
	"context"
	"html/template"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/jimeh/go-golden"
)

var htmlGoldens = golden.New(golden.WithSuffix(".html"))

func TestRenderMarkdownGolden(t *testing.T) {
	tests := []struct {
		name       string
		path       string
		input      Input
		repository string
	}{
		{
			name: "basic",
			path: filepath.Join("testdata", "basic.md"),
			input: Input{
				Name:  "basic.md",
				Slug:  "refactor-auth",
				Title: "Refactor auth",
			},
		},
		{
			name:       "implementation_plan",
			path:       filepath.Join("testdata", "implementation-plan.md"),
			input:      Input{Name: "implementation-plan.md"},
			repository: "https://github.com/octo-org/identity-platform",
		},
		{
			name:       "how_airplan_works",
			path:       filepath.Join("testdata", "how-airplan-works.md"),
			input:      Input{Name: "how-airplan-works.md"},
			repository: "https://github.com/jimeh/airplan",
		},
		{
			name: "upload_example_go",
			path: filepath.Join("testdata", "upload-example.go"),
			input: Input{
				Name:  "upload-example.go",
				Title: "Upload with airplan's Go API",
			},
		},
	}

	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			src, err := os.ReadFile(test.path)
			if err != nil {
				t.Fatal(err)
			}
			test.input.Reader = bytes.NewReader(src)
			doc, err := RenderInput(
				context.Background(),
				test.input,
				RenderInputOptions{
					IncludeSource: true,
					Repository:    test.repository,
				},
			)
			if err != nil {
				t.Fatal(err)
			}

			want := htmlGoldens.Do(t, doc.HTML)
			if !bytes.Equal(doc.HTML, want) {
				t.Errorf(
					"rendered output differs from %s "+
						"(set GOLDEN_UPDATE=1 to refresh)",
					htmlGoldens.File(t),
				)
			}
		})
	}
}

func TestPageRevisionNavigationUsesValidatedInMemoryURL(t *testing.T) {
	if strings.Contains(readablePageJS, "window.location.assign(select.value)") {
		t.Fatal("revision navigation rereads an attacker-mutable URL from the DOM")
	}
	if !strings.Contains(readablePageJS, "target.safeURL") {
		t.Fatal("revision navigation does not use the validated in-memory URL")
	}
}

func TestGeneratedAssetsAreTemplateSafe(t *testing.T) {
	assets := map[string]string{
		"readable theme init": readableThemeInitJS,
		"readable page JS":    readablePageJS,
		"readable page CSS":   readablePageCSS,
		"readable collection": readableCollectionJS + readableCollectionCSS,
		"minified theme init": minifiedThemeInitJS,
		"minified page JS":    minifiedPageJS,
		"minified page CSS":   minifiedPageCSS,
		"minified collection": minifiedCollectionJS + minifiedCollectionCSS,
	}
	for name, asset := range assets {
		t.Run(name, func(t *testing.T) {
			for _, delimiter := range []string{"{{", "}}"} {
				if strings.Contains(asset, delimiter) {
					t.Fatalf("generated asset contains template delimiter %q", delimiter)
				}
			}
		})
	}

	for name, asset := range map[string]string{
		"readable Mermaid": readableMermaidJS,
		"minified Mermaid": minifiedMermaidJS,
	} {
		t.Run(name, func(t *testing.T) {
			const action = "{{.MermaidURL}}"
			if strings.Count(asset, action) != 1 {
				t.Fatalf("Mermaid asset has %d URL actions, want 1", strings.Count(asset, action))
			}
			withoutAction := strings.Replace(asset, action, "", 1)
			for _, delimiter := range []string{"{{", "}}"} {
				if strings.Contains(withoutAction, delimiter) {
					t.Fatalf("generated Mermaid asset contains extra template delimiter %q", delimiter)
				}
			}
		})
	}
}

func TestMinifiedAssetsSurviveTemplateExecution(t *testing.T) {
	assertAsset := func(t *testing.T, output, name, asset string) {
		t.Helper()
		if !strings.Contains(output, asset) {
			t.Fatalf("rendered output does not contain the exact %s asset", name)
		}
	}

	page := render(t, []byte("```mermaid\ngraph TD\n  A --> B\n```\n"), RenderOptions{})
	assertAsset(t, page, "theme init", minifiedThemeInitJS)
	assertAsset(t, page, "page CSS", minifiedPageCSS)
	assertAsset(t, page, "page JS", minifiedPageJS)
	expectedMermaid := strings.Replace(
		minifiedMermaidJS,
		"{{.MermaidURL}}",
		`"`+DefaultMermaidURL+`"`,
		1,
	)
	assertAsset(t, page, "Mermaid JS", expectedMermaid)

	collection, _, err := RenderCollection(context.Background(), FilesInput{
		Files: []FileInput{{Name: "plan.md", Reader: bytes.NewReader(nil)}},
	}, CollectionRenderOptions{})
	if err != nil {
		t.Fatal(err)
	}
	collectionPage := string(collection)
	assertAsset(t, collectionPage, "collection theme init", minifiedThemeInitJS)
	assertAsset(t, collectionPage, "collection CSS", minifiedCollectionCSS)
	assertAsset(t, collectionPage, "collection JS", minifiedCollectionJS)
}

func TestRenderMarkdownPageFeatures(t *testing.T) {
	src := []byte("# Hi\n\nsome *text*\n")

	t.Run("noindex default", func(t *testing.T) {
		out := render(t, src, RenderOptions{Title: "Hi"})
		if !strings.Contains(out,
			`<meta name="robots" content="noindex, nofollow">`) {
			t.Error("missing noindex meta tag")
		}
	})

	t.Run("color scheme advertised", func(t *testing.T) {
		out := render(t, src, RenderOptions{Title: "Hi"})
		if !strings.Contains(out,
			`<meta name="color-scheme" content="light dark">`) {
			t.Error("missing color-scheme meta tag")
		}
	})

	t.Run("theme control is available without source actions", func(t *testing.T) {
		out := render(t, src, RenderOptions{Title: "Hi"})
		for _, fragment := range []string{
			`data-airplan-appearance-trigger`,
			`aria-label="Appearance settings"`,
			`data-airplan-color-mode="system"`,
			`data-airplan-theme-slot="light"`,
			`data-airplan-theme-slot="dark"`,
			`data-airplan-fixed-navbar`,
			`"airplan-theme"`,
		} {
			if !strings.Contains(out, fragment) {
				t.Errorf("theme control missing %q", fragment)
			}
		}
	})

	t.Run("single theme keeps navbar control and omits theme controls", func(t *testing.T) {
		bundle, err := ResolveThemeBundleWithOptions(ThemeBundleOptions{Theme: "one-dark"})
		if err != nil {
			t.Fatal(err)
		}
		out := render(t, src, RenderOptions{Title: "Hi", Themes: bundle})
		if !strings.Contains(out, `aria-controls="airplan-appearance-panel"`) || !strings.Contains(out, `data-airplan-fixed-navbar`) {
			t.Fatal("single-theme page omits navbar appearance control")
		}
		if strings.Contains(out, `data-airplan-color-mode="system"`) ||
			strings.Contains(out, `<select id="airplan-light-theme"`) ||
			strings.Contains(out, `<select id="airplan-dark-theme"`) {
			t.Fatal("single-theme page contains theme controls")
		}
		if !strings.Contains(out, `data-airplan-theme="one-dark"`) && !strings.Contains(out, `"defaultLight":"one-dark"`) {
			t.Fatal("single-theme page does not embed its fixed theme")
		}
	})

	t.Run("Mermaid palette metadata is conditional", func(t *testing.T) {
		plain := render(t, src, RenderOptions{Title: "Hi"})
		if strings.Contains(plain, "__AIRPLAN_MERMAID_THEMES__") || strings.Contains(plain, `"airplanTheme"`) {
			t.Fatal("page without Mermaid contains Mermaid palette metadata")
		}
		mermaid := render(t, []byte("```mermaid\ngraph TD\n A-->B\n```\n"), RenderOptions{Title: "Diagram"})
		if !strings.Contains(mermaid, "__AIRPLAN_MERMAID_THEMES__") || !strings.Contains(mermaid, `"airplanTheme":"github-light"`) {
			t.Fatal("Mermaid page is missing palette metadata")
		}
	})

	t.Run("indexable omits robots meta", func(t *testing.T) {
		out := render(t, src, RenderOptions{Title: "Hi", Indexable: true})
		if strings.Contains(out, `name="robots"`) {
			t.Error("robots meta present despite Indexable")
		}
	})

	t.Run("download link from SourcePath", func(t *testing.T) {
		out := render(t, src, RenderOptions{
			Title: "Hi", SourcePath: "./plan.md",
		})
		if !strings.Contains(out, `href="./plan.md" download`) {
			t.Error("missing download anchor")
		}
		if !strings.Contains(out, `class="raw" href="./plan.md"`) {
			t.Error("missing raw source anchor")
		}

		last := -1
		for _, fragment := range []string{
			`class="copy-source`,
			`class="download`,
			`class="raw`,
			`class="appearance`,
			`class="viewtoggle`,
		} {
			position := strings.Index(out, fragment)
			if position <= last {
				t.Fatalf("toolbar control %q is out of order", fragment)
			}
			last = position
		}
	})

	t.Run("no download link without SourcePath", func(t *testing.T) {
		out := render(t, src, RenderOptions{Title: "Hi"})
		if strings.Contains(out, `<a class="download"`) {
			t.Error("unexpected download anchor")
		}
	})

	t.Run("linked revision includes picker context and highlighted changes", func(t *testing.T) {
		out := render(t, src, RenderOptions{
			Title: "Hi", SourceName: "plan.md", SourcePath: "./plan.md",
			Revision: 2, RevisionCount: 3, PreviousRevision: 1,
			VersionsPath: VersionsFilename, DiffPath: "./" + DiffFilename,
			DiffText:       "--- revision-1/plan.md\n+++ revision-2/plan.md\n@@ -1 +1 @@\n-old\n+new\n",
			AllChangesPath: "./plan.html#airplan-all-changes",
		})
		for _, fragment := range []string{
			`<meta name="airplan-revision" content="2">`,
			`data-revision-heading`,
			`Revision 2 of 3`,
			`data-view="changes"`,
			`title="Changes from revision 1"><svg class="icon"`,
			`class="content changes-view"`,
			`href="./.airplan-changes.diff"`,
			`Changes from revision 1`,
		} {
			if !strings.Contains(out, fragment) {
				t.Errorf("revision page missing %q", fragment)
			}
		}
		if strings.Contains(out, `class="all-changes-link"`) {
			t.Error("single-page revision exposes redundant All changes action")
		}
	})

	t.Run("large revision diff keeps raw changes view", func(t *testing.T) {
		out := render(t, src, RenderOptions{
			Revision: 2, RevisionCount: 2, PreviousRevision: 1,
			VersionsPath: VersionsFilename, DiffPath: "./" + DiffFilename,
		})
		for _, fragment := range []string{
			`data-view="changes"`, `class="content changes-view"`,
			`This diff is too large to display inline.`,
			`href="./.airplan-changes.diff"`,
		} {
			if !strings.Contains(out, fragment) {
				t.Errorf("large-diff fallback missing %q", fragment)
			}
		}
	})

	t.Run("title is escaped", func(t *testing.T) {
		out := render(t, src, RenderOptions{Title: "a <b> & c"})
		if !strings.Contains(out, "<title>a &lt;b&gt; &amp; c</title>") {
			t.Error("title not escaped")
		}
	})

	t.Run("document without Mermaid has no external refs", func(t *testing.T) {
		out := render(t, src, RenderOptions{Title: "Hi"})
		for _, frag := range []string{"<link", "<script src", "@import"} {
			if strings.Contains(out, frag) {
				t.Errorf("page references external asset: %s", frag)
			}
		}
	})

	t.Run("system and explicit palettes present", func(t *testing.T) {
		out := render(t, src, RenderOptions{Title: "Hi"})
		for _, fragment := range []string{
			"prefers-color-scheme: dark",
			`--bg:#ffffff`,
			`--bg:#0d1117`,
			`:root:not([data-airplan-theme]) .chroma .k`,
			`:root[data-airplan-theme="github-light"] .chroma .k`,
			`:root[data-airplan-theme="github-dark"] .chroma .k`,
		} {
			if !strings.Contains(out, fragment) {
				t.Errorf("theme palettes missing %q", fragment)
			}
		}
	})
}

func TestRenderMarkdownMermaid(t *testing.T) {
	src := []byte("```mermaid\ngraph TD\n  A[<unsafe>] --> B\n```\n")
	out := render(t, src, RenderOptions{Title: "Diagram"})
	if !strings.Contains(out,
		`<pre class="mermaid">graph TD`) {
		t.Fatal("Mermaid fence was not rendered as a diagram container")
	}
	if strings.Contains(out, `<pre class="mermaid"><code>`) {
		t.Fatal("Mermaid source must not be nested in a code element")
	}
	if !strings.Contains(out, `A[&lt;unsafe&gt;]`) {
		t.Fatal("Mermaid source was not HTML escaped")
	}
	if !strings.Contains(out, DefaultMermaidURL) ||
		!strings.Contains(readableMermaidJS, "await import(mermaidModuleURL)") {
		t.Fatal("pinned Mermaid module import missing")
	}
	mermaidSource := readableMermaidJS + "\n" + readablePageCSS
	if !strings.Contains(mermaidSource, "await mermaid.render(") ||
		!strings.Contains(mermaidSource, "airplan-mermaid-${key.replace") {
		t.Fatal("Mermaid theme variants are not rendered independently")
	}
	if !strings.Contains(mermaidSource,
		`diagram.classList.add("mermaid-rendered")`) {
		t.Fatal("successful Mermaid diagrams are not marked as rendered")
	}
	for _, fragment := range []string{
		"data-airplan-mermaid-dialog",
		"data-airplan-mermaid-open",
		"cloneMermaidSVG",
	} {
		if !strings.Contains(mermaidSource, fragment) {
			t.Errorf("Mermaid viewer asset missing %q", fragment)
		}
	}
	for _, fragment := range []string{
		`theme: "base"`,
		`themeVariables: variables`,
		`secure: ["theme", "themeVariables", "themeCSS", "darkMode"]`,
		`look: "classic"`,
		`suppressErrorRendering: true`,
		`window.addEventListener("beforeprint", () => {`,
		`showTheme(printThemeKey);`,
		`window.addEventListener("airplan:themechange"`,
	} {
		if !strings.Contains(mermaidSource, fragment) {
			t.Errorf("Mermaid theme handling missing %q", fragment)
		}
	}
	if !strings.Contains(mermaidSource, "pre.mermaid.mermaid-rendered {") {
		t.Fatal("rendered Mermaid layout is not state-scoped")
	}
	if strings.Contains(out, `class="codewrap"><pre class="mermaid"`) {
		t.Fatal("Mermaid block received code-copy wrapper")
	}

	disabled := render(t, src, RenderOptions{
		Title: "Diagram", NoExternalAssets: true,
	})
	if strings.Contains(disabled, DefaultMermaidURL) {
		t.Fatal("Mermaid module loaded with external assets disabled")
	}
	if strings.Contains(disabled, "data-airplan-mermaid-dialog") {
		t.Fatal("Mermaid viewer loaded with external assets disabled")
	}
	if !strings.Contains(disabled, `<pre class="mermaid">`) {
		t.Fatal("readable Mermaid source fallback missing")
	}
}

func TestRenderMarkdownMermaidRequiresExactFenceLanguage(t *testing.T) {
	for _, language := range []string{"Mermaid", "mermaid-js", "mermaid extra"} {
		out := render(t, []byte("```"+language+"\ngraph TD\n```\n"),
			RenderOptions{Title: "Diagram"})
		if strings.Contains(out, `<pre class="mermaid">`) {
			t.Fatalf("language %q unexpectedly treated as Mermaid", language)
		}
		if strings.Contains(out, DefaultMermaidURL) {
			t.Fatalf("language %q unexpectedly loaded Mermaid", language)
		}
		if strings.Contains(out, "data-airplan-mermaid-dialog") {
			t.Fatalf("language %q unexpectedly loaded Mermaid viewer", language)
		}
	}
}

func TestRenderMarkdownPreservesTrustedContent(t *testing.T) {
	src := []byte(strings.Join([]string{
		"# Trusted content",
		"",
		`<script>window.airplanPwned = true</script>`,
		"",
		`<img src=x onerror="window.airplanPwned = true">`,
		"",
		`inline <span onclick="window.airplanPwned = true">HTML</span>`,
		"",
		`[unsafe](javascript:alert(1))`,
		"",
		`![unsafe image](javascript:alert(2))`,
		"",
		`[safe](https://example.com/path)`,
	}, "\n"))
	out := render(t, src, RenderOptions{Title: "Trusted content"})
	rendered := renderedSection(t, out)

	for _, authored := range []string{
		"<script>window.airplanPwned", "onerror=", "onclick=",
		`href="javascript:alert(1)"`, `src="javascript:alert(2)"`,
		`href="https://example.com/path"`,
	} {
		if !strings.Contains(rendered, authored) {
			t.Errorf("rendered view omitted authored content %q: %s",
				authored, rendered)
		}
	}
}

func renderedSection(t *testing.T, page string) string {
	t.Helper()
	start := strings.Index(page, `id="rendered">`)
	if start < 0 {
		t.Fatal("rendered main section not found")
	}
	start = strings.LastIndex(page[:start], "<main")
	end := strings.Index(page[start:], "</main>")
	if end < 0 {
		t.Fatal("rendered main closing tag not found")
	}
	return page[start : start+end]
}

func render(t *testing.T, src []byte, opts RenderOptions) string {
	t.Helper()
	out, err := RenderMarkdown(src, opts)
	if err != nil {
		t.Fatal(err)
	}
	return string(out)
}

func TestExtractTitle(t *testing.T) {
	tests := []struct {
		name string
		src  string
		want string
	}{
		{"simple", "# Hello World\n\nbody\n", "Hello World"},
		{"not first line", "intro\n\n# Later Title\n", "Later Title"},
		{"h2 only", "## Not a title\n", ""},
		{"empty", "", ""},
		{"inline markup", "# Fix `auth` *now*\n", "Fix auth now"},
		{"setext", "Big Title\n=========\n", "Big Title"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if got := ExtractTitle([]byte(tt.src)); got != tt.want {
				t.Errorf("ExtractTitle(%q) = %q, want %q",
					tt.src, got, tt.want)
			}
		})
	}
}

func TestResolveTitle(t *testing.T) {
	withH1 := []byte("# From H1\n")
	noH1 := []byte("plain text\n")

	tests := []struct {
		name     string
		explicit string
		src      []byte
		filename string
		slug     string
		want     string
	}{
		{"explicit wins", "Given", withH1, "plan.md", "slug", "Given"},
		{"h1 next", "", withH1, "plan.md", "slug", "From H1"},
		{"filename next", "", noH1, "auth-plan.md", "slug", "auth-plan"},
		{"slug last", "", noH1, "", "my-slug", "my-slug"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			got := ResolveTitle(tt.explicit, tt.src, tt.filename, tt.slug)
			if got != tt.want {
				t.Errorf("got %q, want %q", got, tt.want)
			}
		})
	}
}

func TestRenderMarkdownInteractivity(t *testing.T) {
	src := []byte("# Hi\n\n```go\npackage main\n```\n")
	out := render(t, src, RenderOptions{Title: "Hi"})
	assets := out + "\n" + readablePageJS + "\n" + readablePageCSS

	for name, frag := range map[string]string{
		"view toggle":           `class="viewtoggle mode-toggle js-only" hidden`,
		"read label":            `<span>Read</span>`,
		"source label":          `<span>Source</span>`,
		"pressed state":         `aria-pressed="true"`,
		"copy source":           `class="copy-source js-only" hidden`,
		"source heading":        `<span>Markdown source</span>`,
		"source block":          `id="source" hidden`,
		"mobile toc trigger":    `Open table of contents`,
		"native toc dialog":     `tocDialog.showModal()`,
		"coalesced toc scroll":  `requestAnimationFrame`,
		"smooth navigation":     `scroll-behavior: smooth`,
		"reduced motion scroll": `scroll-behavior: auto`,
		"embedded script":       "<script>",
		"highlighted fence":     `<span class="kn">package</span>`,
	} {
		if !strings.Contains(assets, frag) {
			t.Errorf("page missing %s (%q)", name, frag)
		}
	}

	// The embedded source view must preserve the raw markdown text.
	if !strings.Contains(out, "# Hi") {
		t.Error("source view missing raw markdown")
	}
}

func TestRenderMarkdownTableOfContents(t *testing.T) {
	src := []byte(strings.Join([]string{
		"# Document title",
		"",
		"## Context",
		"",
		"### Detail",
		"",
		"# Appendix",
		"",
		"## Reference",
		"",
	}, "\n"))
	out := render(t, src, RenderOptions{Title: "Document title"})

	if strings.Contains(out, `href="#document-title"`) {
		t.Error("leading title H1 should be omitted from the ToC")
	}
	for _, fragment := range []string{
		`class="toc"`,
		`class="toc-list"`,
		`class="toc-level-2"><a href="#context">Context</a>`,
		`class="toc-level-3"><a href="#detail">Detail</a>`,
		`class="toc-level-1"><a href="#appendix">Appendix</a>`,
		`class="toc-level-2"><a href="#reference">Reference</a>`,
	} {
		if !strings.Contains(out, fragment) {
			t.Errorf("ToC missing %q", fragment)
		}
	}
}

func TestRenderMarkdownTitleLedHeader(t *testing.T) {
	t.Run("matching leading heading is suppressed in the body", func(t *testing.T) {
		out := render(t, []byte("# Document title\n\nBody.\n"),
			RenderOptions{Title: "Document title"})
		for _, fragment := range []string{
			`<header class="document-header">`,
			`<h1>Document title</h1>`,
			`<main class="content has-leading-title" id="rendered">`,
		} {
			if !strings.Contains(out, fragment) {
				t.Errorf("title-led page missing %q", fragment)
			}
		}
	})

	t.Run("explicit title preserves a different authored heading", func(t *testing.T) {
		out := render(t, []byte("# Authored heading\n\nBody.\n"),
			RenderOptions{Title: "Explicit title"})
		if strings.Contains(out, `class="content has-leading-title"`) {
			t.Error("explicit title unexpectedly suppressed the authored heading")
		}
		for _, fragment := range []string{
			`<h1>Explicit title</h1>`,
			`<h1 id="authored-heading">Authored heading</h1>`,
		} {
			if !strings.Contains(out, fragment) {
				t.Errorf("explicit-title page missing %q", fragment)
			}
		}
	})
}

func TestRenderMarkdownIncludesNonLeadingH1InTableOfContents(t *testing.T) {
	src := []byte("Intro first.\n\n# First section\n\n## Child\n")
	out := render(t, src, RenderOptions{Title: "First section"})
	if !strings.Contains(out, `href="#first-section">First section</a>`) {
		t.Error("non-leading first H1 should remain in the ToC")
	}
}

func TestRenderMarkdownCommentBeforeTitleDoesNotEnterTableOfContents(
	t *testing.T,
) {
	src := []byte("<!-- context -->\n\n# Title\n\n## One\n\n## Two\n")
	out := render(t, src, RenderOptions{Title: "Title"})
	if strings.Contains(out, `href="#title"`) {
		t.Error("an invisible comment should not stop a leading H1 being title")
	}
}

func TestRenderMarkdownOmitsSingleEntryTableOfContents(t *testing.T) {
	out := render(t, []byte("# Title\n\n## Only section\n"),
		RenderOptions{Title: "Title"})
	if strings.Contains(out, `class="toc"`) {
		t.Error("a single-entry ToC should be omitted")
	}
}

func TestRenderTextNoSourceToggle(t *testing.T) {
	out, err := RenderText([]byte("hello\n"), "notes.txt", RenderOptions{
		Title: "notes.txt",
	})
	if err != nil {
		t.Fatal(err)
	}
	if strings.Contains(string(out), `<div class="viewtoggle`) {
		t.Error("text pages should not render a source toggle")
	}
	if !strings.Contains(string(out), "<script>") {
		t.Error("text pages still need JS for code-block copy")
	}
}

func TestRenderCustomTemplate(t *testing.T) {
	tmpl := template.Must(template.New("t").Parse(
		"<title>{{.Title}}</title><b>{{.Slug}}</b>{{.RenderedHTML}}" +
			"{{if .HighlightedSourceHTML}}src{{end}}"))

	out, err := RenderMarkdown([]byte("# X\n"), RenderOptions{
		Title:    "Custom",
		Slug:     "x",
		Template: tmpl,
	})
	if err != nil {
		t.Fatal(err)
	}
	got := string(out)
	if !strings.Contains(got, "<title>Custom</title>") ||
		!strings.Contains(got, "<b>x</b>") ||
		!strings.Contains(got, "src") {
		t.Errorf("custom template output wrong: %s", got)
	}
	if strings.Contains(got, `<div class="viewtoggle`) {
		t.Error("custom template output contains built-in markup")
	}
}

func TestRenderCustomTemplateReceivesPageAwareRevisionData(t *testing.T) {
	tmpl := template.Must(template.New("revision").Parse(
		`{{.RevisionChainID}}|{{.CurrentPage.Path}}|{{.PageChanged}}|` +
			`{{.PageDiffText}}|{{if .HighlightedPageDiffHTML}}page-html{{end}}|` +
			`{{.CompleteDiffText}}|{{if .HighlightedCompleteDiffHTML}}all-html{{end}}|` +
			`{{.HasCompleteDiff}}|{{.AllChangesPath}}`,
	))
	out, err := RenderMarkdown([]byte("# X\n"), RenderOptions{
		Title: "X", Slug: "x", Template: tmpl,
		Revision: 2, PreviousRevision: 1, RevisionChainID: strings.Repeat("a", 26),
		CurrentLogicalPath: "README.md", CurrentRenderedPath: "x.html",
		Entrypoint: "x.html", DiffPath: "./" + DiffFilename,
		PageChanged: true, PageDiffText: "page diff", CompleteDiffText: "all diff",
		HasCompleteDiff: true, AllChangesPath: "x.html#airplan-all-changes",
		structuredDiff: true,
	})
	if err != nil {
		t.Fatal(err)
	}
	for _, want := range []string{
		strings.Repeat("a", 26), "README.md|true|page diff|page-html",
		"all diff|all-html|true|x.html#airplan-all-changes",
	} {
		if !strings.Contains(string(out), want) {
			t.Fatalf("custom revision output lacks %q: %s", want, out)
		}
	}
}

func TestRenderCustomTemplateReceivesHighlightedLegacyDiff(t *testing.T) {
	tmpl := template.Must(template.New("legacy-diff").Parse(
		`{{.DiffText}}|{{if .HighlightedDiffHTML}}legacy-html{{end}}|` +
			`{{if .HighlightedPageDiffHTML}}page-html{{end}}|` +
			`{{if .HighlightedCompleteDiffHTML}}all-html{{end}}`,
	))
	diff := "--- revision-1/plan.md\n+++ revision-2/plan.md\n@@ -1 +1 @@\n-old\n+new\n"
	out, err := RenderMarkdown([]byte("# X\n"), RenderOptions{
		Title: "X", Slug: "x", Template: tmpl, DiffText: diff,
	})
	if err != nil {
		t.Fatal(err)
	}
	for _, want := range []string{"revision-1/plan.md", "legacy-html|page-html|all-html"} {
		if !strings.Contains(string(out), want) {
			t.Fatalf("custom legacy diff output lacks %q: %s", want, out)
		}
	}
}
