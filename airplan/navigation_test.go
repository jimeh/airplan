package airplan

import (
	"html/template"
	"reflect"
	"regexp"
	"strings"
	"testing"
)

func TestBuildDocumentPageNavigation(t *testing.T) {
	t.Parallel()

	pages := []DocumentTemplatePage{
		{Path: "README.md", Title: "Bundle overview", URL: "../../README.html"},
		{Path: "guides/getting-started.md", Title: "Getting started", URL: "../../guides/getting-started.html"},
		{Path: "notes.md", Title: "Release notes", URL: "../../notes.html"},
		{Path: "guides/reference/api.md", Title: "API", URL: "../../guides/reference/api.html"},
		{Path: "guides/architecture.md", Title: "Architecture", URL: "../../guides/architecture.html"},
		{Path: "examples/server.go", Title: "server.go", URL: "server.go.html", Current: true},
	}

	want := []DocumentTemplateNavigationItem{
		{Name: "README.md", Path: "README.md", Title: "Bundle overview", URL: "../../README.html"},
		{
			Name: "guides", Path: "guides", IsDirectory: true,
			Children: []DocumentTemplateNavigationItem{
				{Name: "getting-started.md", Path: "guides/getting-started.md", Title: "Getting started", URL: "../../guides/getting-started.html"},
				{
					Name: "reference", Path: "guides/reference", IsDirectory: true,
					Children: []DocumentTemplateNavigationItem{
						{Name: "api.md", Path: "guides/reference/api.md", Title: "API", URL: "../../guides/reference/api.html"},
					},
				},
				{Name: "architecture.md", Path: "guides/architecture.md", Title: "Architecture", URL: "../../guides/architecture.html"},
			},
		},
		{Name: "notes.md", Path: "notes.md", Title: "Release notes", URL: "../../notes.html"},
		{
			Name: "examples", Path: "examples", Current: true, IsDirectory: true,
			Children: []DocumentTemplateNavigationItem{
				{Name: "server.go", Path: "examples/server.go", Title: "server.go", URL: "server.go.html", Current: true},
			},
		},
	}

	if got := buildDocumentPageNavigation(pages); !reflect.DeepEqual(got, want) {
		t.Fatalf("navigation = %#v\nwant %#v", got, want)
	}
}

func TestCustomTemplateReceivesFlatPagesAndGroupedNavigation(t *testing.T) {
	t.Parallel()

	tmpl := template.Must(template.New("navigation").Parse(
		`{{range .Pages}}{{.Path}};{{end}}|` +
			`{{range .PageNavigation}}` +
			`{{if .IsDirectory}}dir={{.Name}}/{{range .Children}}{{.Name}},{{end}};` +
			`{{else}}page={{.Name}};{{end}}{{end}}|` +
			`{{range .CurrentPageBreadcrumbs}}{{.}};{{end}}`,
	))
	pages := []DocumentTemplatePage{
		{Path: "README.md", Title: "Bundle overview", URL: "README.html"},
		{Path: "guides/getting-started.md", Title: "Getting started", URL: "guides/getting-started.html", Current: true},
		{Path: "guides/architecture.md", Title: "Architecture", URL: "guides/architecture.html"},
	}
	out, err := RenderMarkdown([]byte("# Bundle overview\n"), RenderOptions{
		Title: "Bundle overview", Template: tmpl, Pages: pages,
		CurrentPage: pages[1], Entrypoint: "README.html",
	})
	if err != nil {
		t.Fatal(err)
	}
	want := "README.md;guides/getting-started.md;guides/architecture.md;|" +
		"page=README.md;dir=guides/getting-started.md,architecture.md,;|" +
		"guides;getting-started.md;"
	if got := strings.TrimSpace(string(out)); got != want {
		t.Fatalf("custom navigation data = %q, want %q", got, want)
	}
}

func TestBuiltInPageSequenceFollowsNavigationOrder(t *testing.T) {
	t.Parallel()

	declared := []DocumentTemplatePage{
		{Path: "README.md", Title: "Bundle overview", URL: "README.html"},
		{Path: "guides/getting-started.md", Title: "Getting started", URL: "guides/getting-started.html"},
		{Path: "notes.md", Title: "Release notes", URL: "notes.html"},
		{Path: "guides/reference/api.md", Title: "API", URL: "guides/reference/api.html"},
		{Path: "guides/architecture.md", Title: "Architecture", URL: "guides/architecture.html"},
		{Path: "examples/server.go", Title: "server.go", URL: "examples/server.go.html"},
	}
	railOrder := []string{
		"README.html",
		"guides/getting-started.html",
		"guides/reference/api.html",
		"guides/architecture.html",
		"notes.html",
		"examples/server.go.html",
	}
	previousLink := regexp.MustCompile(
		`<a class="[^"]*\bpage-sequence-previous\b[^"]*" href="([^"]*)"`,
	)
	nextLink := regexp.MustCompile(
		`<a class="[^"]*\bpage-sequence-next\b[^"]*" href="([^"]*)"`,
	)
	// footerHref reports each matching link's href, so an absent link reads as
	// an empty list rather than as a link with an empty href.
	footerHref := func(footer string, link *regexp.Regexp) []string {
		var hrefs []string
		for _, match := range link.FindAllStringSubmatch(footer, -1) {
			hrefs = append(hrefs, match[1])
		}
		return hrefs
	}

	for railIndex, currentURL := range railOrder {
		pages := append([]DocumentTemplatePage(nil), declared...)
		var current DocumentTemplatePage
		for index := range pages {
			if pages[index].URL == currentURL {
				pages[index].Current = true
				current = pages[index]
			}
		}
		out, err := RenderMarkdown([]byte("# "+current.Title+"\n"), RenderOptions{
			Title: current.Title, Pages: pages, CurrentPage: current,
			Entrypoint: "README.html",
		})
		if err != nil {
			t.Fatalf("render %s: %v", current.Path, err)
		}
		html := string(out)
		start := strings.LastIndex(html, `<nav class="page-sequence"`)
		if start < 0 {
			t.Fatalf("%s: footer page sequence missing", current.Path)
		}
		footer := html[start:]
		footer = footer[:strings.Index(footer, "</nav>")]

		var wantPrevious, wantNext []string
		if railIndex > 0 {
			wantPrevious = []string{railOrder[railIndex-1]}
		}
		if railIndex < len(railOrder)-1 {
			wantNext = []string{railOrder[railIndex+1]}
		}
		if got := footerHref(footer, previousLink); !reflect.DeepEqual(got, wantPrevious) {
			t.Errorf("%s: previous = %q, want %q", current.Path, got, wantPrevious)
		}
		if got := footerHref(footer, nextLink); !reflect.DeepEqual(got, wantNext) {
			t.Errorf("%s: next = %q, want %q", current.Path, got, wantNext)
		}
	}
}

func TestCustomTemplateReceivesNavigationPageNeighbors(t *testing.T) {
	t.Parallel()

	tmpl := template.Must(template.New("neighbors").Parse(
		`{{with .PreviousPage}}{{.Path}}{{else}}none{{end}}|` +
			`{{with .NextPage}}{{.Path}}{{else}}none{{end}}`,
	))
	declared := []DocumentTemplatePage{
		{Path: "README.md", Title: "Bundle overview", URL: "README.html"},
		{Path: "guides/getting-started.md", Title: "Getting started", URL: "guides/getting-started.html"},
		{Path: "notes.md", Title: "Release notes", URL: "notes.html"},
		{Path: "guides/architecture.md", Title: "Architecture", URL: "guides/architecture.html"},
	}
	tests := []struct {
		current string
		want    string
	}{
		{current: "README.md", want: "none|guides/getting-started.md"},
		{current: "notes.md", want: "guides/architecture.md|none"},
		{current: "guides/architecture.md", want: "guides/getting-started.md|notes.md"},
		{current: "", want: "none|none"},
	}
	for _, tt := range tests {
		pages := append([]DocumentTemplatePage(nil), declared...)
		current := pages[0]
		for index := range pages {
			if pages[index].Path == tt.current {
				pages[index].Current = true
				current = pages[index]
			}
		}
		out, err := RenderMarkdown([]byte("# Page\n"), RenderOptions{
			Title: current.Title, Template: tmpl, Pages: pages,
			CurrentPage: current, Entrypoint: "README.html",
		})
		if err != nil {
			t.Fatalf("render current %q: %v", tt.current, err)
		}
		if got := strings.TrimSpace(string(out)); got != tt.want {
			t.Errorf("current %q neighbors = %q, want %q", tt.current, got, tt.want)
		}
	}
}
