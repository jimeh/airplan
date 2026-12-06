package airplan

import (
	"bytes"
	"context"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"net/url"
	"path/filepath"
	"strings"
	"time"

	"github.com/jimeh/airplan/internal/serverlog"
	"github.com/modelcontextprotocol/go-sdk/mcp"
)

type mcpUploadDocumentInput struct {
	Content          string                  `json:"content" jsonschema:"The UTF-8 document text to upload."`
	Name             string                  `json:"name,omitempty" jsonschema:"Source filename used for format detection."`
	Format           string                  `json:"format,omitempty" jsonschema:"Input format: md, html, or txt."`
	Title            string                  `json:"title,omitempty"`
	Slug             string                  `json:"slug,omitempty"`
	Lang             string                  `json:"lang,omitempty"`
	RepositoryURL    string                  `json:"repository_url,omitempty"`
	MaxSize          int64                   `json:"max_size,omitempty"`
	Pages            []mcpDocumentPageInput  `json:"pages,omitempty"`
	Assets           []mcpDocumentAssetInput `json:"assets,omitempty"`
	MaxTotalPageSize int64                   `json:"max_total_page_size,omitempty"`
	MaxAssetSize     int64                   `json:"max_asset_size,omitempty"`
	MaxTotalSize     int64                   `json:"max_total_size,omitempty"`
	MaxFiles         int                     `json:"max_files,omitempty" jsonschema:"Maximum entry, page, and asset count; 0 uses the default of 1000."`
}

type mcpDocumentPageInput struct {
	Path    string `json:"path"`
	Content string `json:"content"`
	Format  string `json:"format,omitempty"`
	Title   string `json:"title,omitempty"`
	Lang    string `json:"lang,omitempty"`
}

type mcpDocumentAssetInput struct {
	Path          string `json:"path"`
	ContentBase64 string `json:"content_base64" jsonschema:"Strict standard base64 asset bytes. The decoded aggregate limit is 32 MiB."`
	ContentType   string `json:"content_type,omitempty"`
}

type mcpUpdateDocumentInput struct {
	URLOrKey         string                  `json:"url_or_key" jsonschema:"Any known capability URL or key in the document revision chain."`
	Content          string                  `json:"content" jsonschema:"The complete UTF-8 Markdown source for the proposed revision."`
	Name             string                  `json:"name,omitempty"`
	Title            string                  `json:"title,omitempty"`
	MaxSize          int64                   `json:"max_size,omitempty"`
	Pages            []mcpDocumentPageInput  `json:"pages,omitempty"`
	Assets           []mcpDocumentAssetInput `json:"assets,omitempty"`
	MaxTotalPageSize int64                   `json:"max_total_page_size,omitempty"`
	MaxAssetSize     int64                   `json:"max_asset_size,omitempty"`
	MaxTotalSize     int64                   `json:"max_total_size,omitempty"`
	MaxFiles         int                     `json:"max_files,omitempty" jsonschema:"Maximum entry, page, and asset count; 0 uses the default of 1000."`
}

type mcpUploadDocumentFilesInput struct {
	Paths            []string `json:"paths,omitempty" jsonschema:"Local file paths to infer as one document. Markdown entry selection and supporting roles follow the Airplan local path rules."`
	EntryPath        string   `json:"entry_path,omitempty" jsonschema:"Explicit local document entry path. It may also appear in paths."`
	PagePaths        []string `json:"page_paths,omitempty"`
	AssetPaths       []string `json:"asset_paths,omitempty"`
	Title            string   `json:"title,omitempty"`
	Slug             string   `json:"slug,omitempty"`
	MaxSize          int64    `json:"max_size,omitempty"`
	MaxTotalPageSize int64    `json:"max_total_page_size,omitempty"`
	MaxAssetSize     int64    `json:"max_asset_size,omitempty"`
	MaxTotalSize     int64    `json:"max_total_size,omitempty"`
	MaxFiles         int      `json:"max_files,omitempty" jsonschema:"Maximum document item or collection file count; 0 uses the default of 1000 and a negative value disables the check."`
}

type mcpUploadPathsInput struct {
	Paths            []string `json:"paths" jsonschema:"Local file paths to classify and upload together."`
	Entrypoint       string   `json:"entrypoint,omitempty"`
	PagePaths        []string `json:"page_paths,omitempty"`
	AssetPaths       []string `json:"asset_paths,omitempty"`
	Collection       bool     `json:"collection,omitempty" jsonschema:"Force collection mode instead of inferring from the paths."`
	Title            string   `json:"title,omitempty"`
	Slug             string   `json:"slug,omitempty"`
	MaxSize          int64    `json:"max_size,omitempty"`
	MaxTotalPageSize int64    `json:"max_total_page_size,omitempty"`
	MaxAssetSize     int64    `json:"max_asset_size,omitempty"`
	MaxTotalSize     int64    `json:"max_total_size,omitempty"`
	MaxFiles         int      `json:"max_files,omitempty" jsonschema:"Maximum document item or collection file count; 0 uses the default of 1000 and a negative value disables the check."`
}

type mcpUploadPathsOutput struct {
	Kind       UploadKind      `json:"kind"`
	Document   *DocumentResult `json:"document,omitempty"`
	Collection *FilesResult    `json:"collection,omitempty"`
}

type mcpRevisionDocumentFilesInput struct {
	URLOrKey string `json:"url_or_key"`
	mcpUploadDocumentFilesInput
}

const maxMCPInlineAssetBytes = int64(32 << 20)

type mcpCollectionFileInput struct {
	Name          string  `json:"name" jsonschema:"Filename stored in the collection."`
	Content       *string `json:"content,omitempty" jsonschema:"UTF-8 text file content. Specify exactly one of content or content_base64."`
	ContentBase64 *string `json:"content_base64,omitempty" jsonschema:"Strict standard base64 file bytes without line breaks. The decoded aggregate limit across all files is 32 MiB."`
	ContentType   string  `json:"content_type,omitempty"`
}

func (f *mcpCollectionFileInput) UnmarshalJSON(data []byte) error {
	type alias mcpCollectionFileInput
	var raw struct {
		Name          string          `json:"name"`
		Content       json.RawMessage `json:"content"`
		ContentBase64 json.RawMessage `json:"content_base64"`
	}
	if err := json.Unmarshal(data, &raw); err != nil {
		return err
	}
	if bytes.Equal(bytes.TrimSpace(raw.Content), []byte("null")) {
		return fmt.Errorf("airplan: collection file %q content cannot be null", raw.Name)
	}
	if bytes.Equal(bytes.TrimSpace(raw.ContentBase64), []byte("null")) {
		return fmt.Errorf("airplan: collection file %q content_base64 cannot be null", raw.Name)
	}
	var decoded alias
	if err := json.Unmarshal(data, &decoded); err != nil {
		return err
	}
	*f = mcpCollectionFileInput(decoded)
	return nil
}

func mcpUploadCollectionInputSchema() json.RawMessage {
	return json.RawMessage(`{
		"type": "object",
		"additionalProperties": false,
		"required": ["files"],
		"properties": {
			"files": {
				"type": "array",
				"description": "Files to upload together as one Airplan collection.",
				"items": {
					"type": "object",
					"additionalProperties": false,
					"required": ["name"],
					"properties": {
						"name": {
							"type": "string",
							"description": "Filename stored in the collection."
						},
						"content": {
							"type": "string",
							"description": "UTF-8 text file content. Specify exactly one of content or content_base64."
						},
						"content_base64": {
							"type": "string",
							"description": "Strict standard base64 file bytes without line breaks. The decoded aggregate limit across all files is 32 MiB."
						},
						"content_type": {
							"type": "string"
						}
					},
					"oneOf": [
						{
							"required": ["content"],
							"not": {"required": ["content_base64"]}
						},
						{
							"required": ["content_base64"],
							"not": {"required": ["content"]}
						}
					]
				}
			},
			"title": {"type": "string"},
			"repository_url": {"type": "string"},
			"max_size": {"type": "integer"},
			"max_total_size": {"type": "integer"},
			"max_files": {
				"type": "integer",
				"description": "Maximum collection file count; 0 uses the default of 1000."
			}
		}
	}`)
}

type mcpUploadCollectionInput struct {
	Files         []mcpCollectionFileInput `json:"files" jsonschema:"Files to upload together as one Airplan collection."`
	Title         string                   `json:"title,omitempty"`
	RepositoryURL string                   `json:"repository_url,omitempty"`
	MaxSize       int64                    `json:"max_size,omitempty"`
	MaxTotalSize  int64                    `json:"max_total_size,omitempty"`
	MaxFiles      int                      `json:"max_files,omitempty" jsonschema:"Maximum collection file count; 0 uses the default of 1000."`
}

type mcpUploadFilesInput struct {
	Paths        []string `json:"paths" jsonschema:"Local file paths to upload as one collection."`
	Title        string   `json:"title,omitempty"`
	MaxSize      int64    `json:"max_size,omitempty"`
	MaxTotalSize int64    `json:"max_total_size,omitempty"`
	MaxFiles     int      `json:"max_files,omitempty" jsonschema:"Maximum collection file count; 0 uses the default of 1000 and a negative value disables the check."`
}

type mcpListInput struct {
	Source    string  `json:"source,omitempty" jsonschema:"Inventory source: manifest or storage."`
	NewerThan *string `json:"newer_than,omitempty" jsonschema:"Keep uploads at or after an age or date, such as 7d or 2026-07-01."`
	OlderThan *string `json:"older_than,omitempty" jsonschema:"Keep uploads before an age or date, such as 30d or 2026-07-01."`
	Limit     *int    `json:"limit,omitempty" jsonschema:"Keep only the N most recent matches, still ordered oldest first."`
	Kind      *string `json:"kind,omitempty" jsonschema:"Keep only document or collection uploads."`
	Slug      *string `json:"slug,omitempty" jsonschema:"Glob matched against document slugs; collections never match."`
	Protected *bool   `json:"protected,omitempty" jsonschema:"Keep only uploads whose purge-protection state matches this value."`
}

var errInvalidMCPListFilter = errors.New(
	"airplan: invalid list filter arguments",
)

type mcpListFilterError struct {
	cause error
}

func (e *mcpListFilterError) Error() string { return e.cause.Error() }
func (e *mcpListFilterError) Unwrap() []error {
	return []error{errInvalidMCPListFilter, e.cause}
}

func invalidMCPListFilter(err error) error {
	if err == nil {
		return nil
	}
	return &mcpListFilterError{cause: err}
}

// listFilter resolves the tool's selection arguments (SPEC.md §9). It shares
// the parser and the filter the CLI uses, so a listing selects the same
// uploads through either surface.
func (in mcpListInput) listFilter(now time.Time) (ListFilter, error) {
	filter := ListFilter{Limit: in.Limit, Protected: in.Protected}
	if in.NewerThan != nil {
		when, err := ParseTimeFilter(*in.NewerThan, now)
		if err != nil {
			return filter, invalidMCPListFilter(err)
		}
		filter.NewerThan = &when
	}
	if in.OlderThan != nil {
		when, err := ParseTimeFilter(*in.OlderThan, now)
		if err != nil {
			return filter, invalidMCPListFilter(err)
		}
		filter.OlderThan = &when
	}
	if in.Kind != nil {
		if strings.TrimSpace(*in.Kind) == "" {
			return filter, invalidMCPListFilter(
				errors.New("airplan: kind must not be empty"),
			)
		}
		filter.Kind = UploadKind(*in.Kind)
	}
	if in.Slug != nil {
		if *in.Slug == "" {
			return filter, invalidMCPListFilter(
				errors.New("airplan: slug must not be empty"),
			)
		}
		filter.Slug = *in.Slug
	}
	return filter, invalidMCPListFilter(filter.Validate())
}

type mcpListOutput struct {
	Source   string          `json:"source"`
	Manifest *ManifestList   `json:"manifest,omitempty"`
	Storage  *[]RemoteUpload `json:"storage,omitempty"`
}

type mcpTargetInput struct {
	URLOrKey string `json:"url_or_key" jsonschema:"Airplan public URL, upload directory, marker key, or declared object key."`
}

type mcpDeleteInput struct {
	URLOrKey string `json:"url_or_key" jsonschema:"Airplan public URL, upload directory, marker key, or declared object key."`
	Force    bool   `json:"force,omitempty" jsonschema:"Delete the upload even when it is purge-protected."`
}

type mcpProtectInput struct {
	URLOrKey string `json:"url_or_key" jsonschema:"Airplan public URL, upload directory, marker key, or declared object key."`
	Reason   string `json:"reason,omitempty" jsonschema:"Optional short note stored with the protection sentinel (at most 256 characters)."`
}

type mcpSyncInput struct {
	Apply       bool `json:"apply,omitempty" jsonschema:"Write manifest changes. Defaults to false (preview only)."`
	Prune       bool `json:"prune,omitempty"`
	Concurrency int  `json:"concurrency,omitempty"`
}

type mcpPurgePreviewInput struct {
	Source           string     `json:"source,omitempty"`
	CreatedBefore    *time.Time `json:"created_before,omitempty"`
	Slug             string     `json:"slug,omitempty"`
	All              bool       `json:"all,omitempty"`
	Concurrency      int        `json:"concurrency,omitempty"`
	IncludeVersioned bool       `json:"include_versioned,omitempty" jsonschema:"Include linked revision history; defaults to false."`
}

type mcpPurgeExecuteInput struct {
	UploadIDs        []string `json:"upload_ids" jsonschema:"Exact upload_id values returned by preview_purge."`
	IncludeVersioned bool     `json:"include_versioned,omitempty" jsonschema:"Acknowledge deletion of linked revision history; defaults to false."`
}

type mcpUpgradeDocumentInput struct {
	URLOrKey string `json:"url_or_key" jsonschema:"Airplan public URL or object key."`
	Apply    bool   `json:"apply,omitempty" jsonschema:"Apply the planned upgrade. Defaults to preview only."`
	Force    bool   `json:"force,omitempty"`
}

type mcpUpgradeDocumentsInput struct {
	Apply       bool                  `json:"apply,omitempty" jsonschema:"Apply exact preview items. Defaults to preview only."`
	Items       []UpgradeDocumentPlan `json:"items,omitempty" jsonschema:"Exact upgradeable items returned by a prior preview."`
	Concurrency int                   `json:"concurrency,omitempty"`
}

// MCPServerOptions configures an MCP server without changing its tool surface.
type MCPServerOptions struct {
	LocalFiles bool
	Logger     *slog.Logger
	// MaxFiles caps the max_files argument of hosted tools; zero uses
	// DefaultMaxFiles. Local stdio tools apply max_files as requested.
	MaxFiles int
}

// NewMCPServer builds the shared MCP tool server. LocalFiles controls whether
// local-path upload tools are registered; hosted HTTP MCP never accepts server-local paths.
func NewMCPServer(
	client *Client, version string, localFiles bool,
) *mcp.Server {
	return NewMCPServerWithOptions(client, version, MCPServerOptions{
		LocalFiles: localFiles,
	})
}

// NewMCPServerWithOptions builds the shared MCP server with optional
// observability. Logging is disabled when Logger is nil.
func NewMCPServerWithOptions(
	client *Client, version string, options MCPServerOptions,
) *mcp.Server {
	localFiles := options.LocalFiles
	if version == "" {
		version = "dev"
	}
	sdkLogger := serverlog.SafeMCPLogger(options.Logger)
	server := mcp.NewServer(&mcp.Implementation{
		Name: "airplan", Version: version,
	}, &mcp.ServerOptions{Logger: sdkLogger})
	if options.Logger != nil {
		server.AddReceivingMiddleware(mcpLoggingMiddleware(options.Logger))
	}

	mcp.AddTool(server, &mcp.Tool{
		Name: "upload_document",
		Description: "Render and persist a UTF-8 Markdown, HTML, or text " +
			"document, then return its durable capability URL. Markdown " +
			"supports GFM, highlighted code, Mermaid fences, GitHub alerts, " +
			"frontmatter, footnotes, and responsive columns; use them when " +
			"they improve clarity.",
	}, func(ctx context.Context, _ *mcp.CallToolRequest,
		input mcpUploadDocumentInput,
	) (*mcp.CallToolResult, DocumentResult, error) {
		ctx, cancel := mcpOperationContext(ctx, client)
		defer cancel()
		repository := input.RepositoryURL
		if !localFiles {
			var err error
			repository, err = hostedRepositoryURL(repository)
			if err != nil {
				return nil, DocumentResult{}, errors.New(
					"airplan: repository_url must be none or an explicit repository URL",
				)
			}
		}
		document, err := mcpInlineDocument(input, repository, !localFiles)
		if err != nil {
			return nil, DocumentResult{}, err
		}
		document.MaxFiles = mcpFileLimit(input.MaxFiles, !localFiles, options.MaxFiles)
		result, err := client.UploadDocument(ctx, document)
		if err != nil {
			return nil, DocumentResult{}, mcpOperationError(
				ctx, err, !localFiles, options.Logger,
			)
		}
		if result == nil {
			return nil, DocumentResult{}, errors.New(
				"airplan: document upload returned no result",
			)
		}
		if !localFiles {
			result.Warnings = serverSafeWarnings(result.Warnings)
			result.Bucket = serverSafeBucket(client.cfg, result.Bucket)
		}
		return uploadDocumentToolContent(result), *result, nil
	})

	revisionHandler := func(ctx context.Context, _ *mcp.CallToolRequest,
		input mcpUpdateDocumentInput,
	) (*mcp.CallToolResult, DocumentRevisionResult, error) {
		ctx, cancel := mcpOperationContext(ctx, client)
		defer cancel()
		document, err := mcpRevisionInlineDocument(input, !localFiles)
		if err != nil {
			return nil, DocumentRevisionResult{}, err
		}
		document.MaxFiles = mcpFileLimit(input.MaxFiles, !localFiles, options.MaxFiles)
		result, err := client.CreateDocumentRevision(ctx, CreateDocumentRevisionInput{Target: input.URLOrKey, Document: document})
		if err != nil {
			return nil, DocumentRevisionResult{}, mcpOperationError(
				ctx, err, !localFiles, options.Logger,
			)
		}
		if result == nil {
			return nil, DocumentRevisionResult{}, errors.New(
				"airplan: document revision returned no result",
			)
		}
		if !localFiles {
			result.Warnings = serverSafeWarnings(result.Warnings)
			result.Bucket = serverSafeBucket(client.cfg, result.Bucket)
		}
		return uploadDocumentToolContent(&result.DocumentResult), *result, nil
	}
	mcp.AddTool(server, &mcp.Tool{
		Name:        "new_document_revision",
		Description: "Create a complete new linked Markdown document revision from any known chain URL. Byte-identical content is a successful no-op.",
	}, revisionHandler)
	mcp.AddTool(server, &mcp.Tool{
		Name:        "update_document",
		Description: "Compatibility name for new_document_revision. Creates the same complete linked document revision.",
	}, revisionHandler)

	mcp.AddTool(server, &mcp.Tool{
		Name: "upload_collection",
		Description: "Upload inline UTF-8 or base64-encoded files as one " +
			"Airplan collection and return its overview and direct member URLs.",
		InputSchema: mcpUploadCollectionInputSchema(),
	}, func(ctx context.Context, _ *mcp.CallToolRequest,
		input mcpUploadCollectionInput,
	) (*mcp.CallToolResult, FilesResult, error) {
		ctx, cancel := mcpOperationContext(ctx, client)
		defer cancel()
		filesInput, err := mcpInlineCollection(input, !localFiles, options.MaxFiles)
		if err != nil {
			return nil, FilesResult{}, err
		}
		result, err := client.UploadFiles(ctx, filesInput)
		if err != nil {
			return nil, FilesResult{}, mcpOperationError(
				ctx, err, !localFiles, options.Logger,
			)
		}
		if result == nil {
			return nil, FilesResult{}, errors.New(
				"airplan: collection upload returned no result",
			)
		}
		if !localFiles {
			result.Warnings = serverSafeWarnings(result.Warnings)
			result.Bucket = serverSafeBucket(client.cfg, result.Bucket)
		}
		return uploadToolContent(&result.Result), *result, nil
	})

	if localFiles {
		mcp.AddTool(server, &mcp.Tool{
			Name: "upload_paths",
			Description: "Classify and upload local paths as a document or " +
				"collection. Markdown or HTML selects document mode; other " +
				"multi-file sets default to a collection. Available only over local stdio.",
		}, func(ctx context.Context, _ *mcp.CallToolRequest,
			input mcpUploadPathsInput,
		) (*mcp.CallToolResult, mcpUploadPathsOutput, error) {
			ctx, cancel := mcpOperationContext(ctx, client)
			defer cancel()
			plan, err := PlanLocalPaths(LocalPathPlanOptions{
				Paths: input.Paths, Entrypoint: input.Entrypoint,
				PagePaths: input.PagePaths, AssetPaths: input.AssetPaths,
				ForceCollection: input.Collection,
			})
			if err != nil {
				return nil, mcpUploadPathsOutput{}, err
			}
			if plan.Kind == UploadKindCollection {
				files, err := statMCPCollectionFiles(plan.CollectionPaths)
				if err != nil {
					return nil, mcpUploadPathsOutput{}, err
				}
				result, err := client.UploadFiles(ctx, FilesInput{
					Files: files, Title: input.Title,
					MaxSize: input.MaxSize, MaxTotalSize: input.MaxTotalSize,
					MaxFiles: input.MaxFiles,
				})
				if err != nil {
					return nil, mcpUploadPathsOutput{}, mcpOperationError(ctx, err, false, options.Logger)
				}
				if result == nil {
					return nil, mcpUploadPathsOutput{}, errors.New(
						"airplan: collection upload returned no result",
					)
				}
				return uploadToolContent(&result.Result), mcpUploadPathsOutput{
					Kind: UploadKindCollection, Collection: result,
				}, nil
			}
			opened, err := openMCPPlannedDocument(plan, mcpUploadDocumentFilesInput{
				Title: input.Title, Slug: input.Slug, MaxSize: input.MaxSize,
				MaxTotalPageSize: input.MaxTotalPageSize,
				MaxAssetSize:     input.MaxAssetSize, MaxTotalSize: input.MaxTotalSize,
				MaxFiles: input.MaxFiles,
			})
			if err != nil {
				return nil, mcpUploadPathsOutput{}, err
			}
			defer opened.close()
			result, err := client.UploadDocument(ctx, opened.input)
			if err != nil {
				return nil, mcpUploadPathsOutput{}, mcpOperationError(ctx, err, false, options.Logger)
			}
			if result == nil {
				return nil, mcpUploadPathsOutput{}, errors.New(
					"airplan: document upload returned no result",
				)
			}
			return uploadDocumentToolContent(result), mcpUploadPathsOutput{
				Kind: UploadKindDocument, Document: result,
			}, nil
		})
		mcp.AddTool(server, &mcp.Tool{
			Name:        "upload_document_files",
			Description: "Upload local document paths using either inferred paths or an explicit entry with page and asset roles. Available only over local stdio.",
		}, func(ctx context.Context, _ *mcp.CallToolRequest,
			input mcpUploadDocumentFilesInput,
		) (*mcp.CallToolResult, DocumentResult, error) {
			ctx, cancel := mcpOperationContext(ctx, client)
			defer cancel()
			opened, err := openMCPDocumentFiles(input)
			if err != nil {
				return nil, DocumentResult{}, err
			}
			defer opened.close()
			result, err := client.UploadDocument(ctx, opened.input)
			if err != nil {
				return nil, DocumentResult{}, mcpOperationError(ctx, err, false, options.Logger)
			}
			if result == nil {
				return nil, DocumentResult{}, errors.New(
					"airplan: document upload returned no result",
				)
			}
			return uploadDocumentToolContent(result), *result, nil
		})
		mcp.AddTool(server, &mcp.Tool{
			Name:        "new_document_revision_files",
			Description: "Create a complete document revision from inferred local paths or an explicit entry with page and asset roles. Available only over local stdio.",
		}, func(ctx context.Context, _ *mcp.CallToolRequest,
			input mcpRevisionDocumentFilesInput,
		) (*mcp.CallToolResult, DocumentRevisionResult, error) {
			ctx, cancel := mcpOperationContext(ctx, client)
			defer cancel()
			opened, err := openMCPRevisionDocumentFiles(input.mcpUploadDocumentFilesInput)
			if err != nil {
				return nil, DocumentRevisionResult{}, err
			}
			defer opened.close()
			result, err := client.CreateDocumentRevision(ctx, CreateDocumentRevisionInput{Target: input.URLOrKey, Document: opened.input})
			if err != nil {
				return nil, DocumentRevisionResult{}, mcpOperationError(ctx, err, false, options.Logger)
			}
			if result == nil {
				return nil, DocumentRevisionResult{}, errors.New(
					"airplan: document revision returned no result",
				)
			}
			return uploadDocumentToolContent(&result.DocumentResult), *result, nil
		})
		mcp.AddTool(server, &mcp.Tool{
			Name: "upload_files",
			Description: "Read the named local paths and persist them as one " +
				"Airplan collection. This is available only over local stdio.",
		}, func(ctx context.Context, _ *mcp.CallToolRequest,
			input mcpUploadFilesInput,
		) (*mcp.CallToolResult, FilesResult, error) {
			ctx, cancel := mcpOperationContext(ctx, client)
			defer cancel()
			files, err := statMCPCollectionFiles(input.Paths)
			if err != nil {
				return nil, FilesResult{}, err
			}
			result, err := client.UploadFiles(ctx, FilesInput{
				Files: files, Title: input.Title,
				MaxSize: input.MaxSize, MaxTotalSize: input.MaxTotalSize,
				MaxFiles: input.MaxFiles,
			})
			if err != nil {
				return nil, FilesResult{}, mcpOperationError(
					ctx, err, false, options.Logger,
				)
			}
			return uploadToolContent(&result.Result), *result, nil
		})
	}

	mcp.AddTool(server, &mcp.Tool{
		Name: "list_uploads",
		Description: "List Airplan uploads from manifest history or directly " +
			"from marker-managed storage.",
	}, func(ctx context.Context, _ *mcp.CallToolRequest,
		input mcpListInput,
	) (*mcp.CallToolResult, mcpListOutput, error) {
		ctx, cancel := mcpOperationContext(ctx, client)
		defer cancel()
		source := input.Source
		if source == "" {
			source = string(UploadSourceManifest)
		}
		output := mcpListOutput{Source: source}
		filter, err := input.listFilter(time.Now())
		if err != nil {
			return nil, output, mcpOperationError(
				ctx, err, !localFiles, options.Logger,
			)
		}
		switch UploadSource(source) {
		case UploadSourceManifest:
			listed, err := client.ListManifest(ctx, ListManifestOptions{
				Scope: ManifestScopeService,
			})
			if err != nil {
				return nil, output, mcpOperationError(
					ctx, err, !localFiles, options.Logger,
				)
			}
			if !localFiles {
				listed.Warnings = serverSafeWarnings(listed.Warnings)
				listed.Records = serverSafeManifestRecords(client.cfg, listed.Records)
			}
			listed.Records = filter.FilterManifestRecords(listed.Records)
			output.Manifest = listed
		case UploadSourceStorage:
			uploads, err := client.ListRemote(ctx)
			if err != nil {
				return nil, output, mcpOperationError(
					ctx, err, !localFiles, options.Logger,
				)
			}
			uploads = filter.FilterRemoteUploads(uploads)
			if uploads == nil {
				uploads = []RemoteUpload{}
			}
			output.Storage = &uploads
		default:
			return nil, output, fmt.Errorf(
				"airplan: source must be manifest or storage",
			)
		}
		return nil, output, nil
	})

	mcp.AddTool(server, &mcp.Tool{
		Name:        "inspect_upload",
		Description: "Validate and describe one marker-managed Airplan upload.",
	}, func(ctx context.Context, _ *mcp.CallToolRequest,
		input mcpTargetInput,
	) (*mcp.CallToolResult, UploadInspection, error) {
		ctx, cancel := mcpOperationContext(ctx, client)
		defer cancel()
		result, err := client.InspectUpload(ctx, input.URLOrKey)
		if err != nil {
			return nil, UploadInspection{}, mcpOperationError(
				ctx, err, !localFiles, options.Logger,
			)
		}
		if !localFiles {
			result.Warnings = serverSafeWarnings(result.Warnings)
		}
		return nil, *result, nil
	})

	mcp.AddTool(server, &mcp.Tool{
		Name: "upgrade_document",
		Description: "Preview or apply an in-place renderer upgrade for one " +
			"source-backed Markdown upload. Defaults to preview; set apply=true " +
			"to preserve its URL and source while updating its page and marker.",
	}, func(ctx context.Context, _ *mcp.CallToolRequest,
		input mcpUpgradeDocumentInput,
	) (*mcp.CallToolResult, any, error) {
		ctx, cancel := mcpOperationContext(ctx, client)
		defer cancel()
		plan, err := client.PlanUpgradeDocument(ctx, input.URLOrKey,
			UpgradeDocumentOptions{Force: input.Force})
		if err != nil {
			return nil, nil, mcpOperationError(ctx, err, !localFiles, options.Logger)
		}
		if !input.Apply || plan.State != UpgradeStateUpgradeable {
			if !localFiles {
				serverSafeUpgradePlan(client.cfg, plan)
			}
			return nil, *plan, nil
		}
		result, err := client.UpgradeDocument(ctx, *plan)
		if err != nil {
			return nil, nil, mcpOperationError(ctx, err, !localFiles, options.Logger)
		}
		if !localFiles {
			result.Result.Warnings = serverSafeWarnings(result.Result.Warnings)
			result.Result.Bucket = serverSafeBucket(client.cfg, result.Result.Bucket)
		}
		return uploadToolContent(&result.Result), *result, nil
	})

	mcp.AddTool(server, &mcp.Tool{
		Name: "upgrade_documents",
		Description: "Preview manifest-backed document upgrades, or apply only " +
			"the exact preview items supplied with apply=true.",
	}, func(ctx context.Context, _ *mcp.CallToolRequest,
		input mcpUpgradeDocumentsInput,
	) (*mcp.CallToolResult, any, error) {
		ctx, cancel := mcpOperationContext(ctx, client)
		defer cancel()
		if !input.Apply {
			result, err := client.PlanBulkUpgrade(ctx,
				BulkUpgradeOptions{Concurrency: input.Concurrency})
			if err != nil {
				return nil, nil, mcpOperationError(ctx, err, !localFiles, options.Logger)
			}
			if !localFiles {
				result.Warnings = serverSafeWarnings(result.Warnings)
				for index := range result.Items {
					serverSafeUpgradePlan(client.cfg, &result.Items[index])
				}
			}
			return nil, *result, nil
		}
		if len(input.Items) == 0 {
			return nil, nil, errors.New("airplan: apply requires exact preview items")
		}
		result, err := client.ExecuteBulkUpgrade(ctx, BulkUpgradeRequest{
			Items: input.Items, Concurrency: input.Concurrency,
		})
		if result == nil {
			return nil, nil, mcpOperationError(ctx, err, !localFiles, options.Logger)
		}
		if !localFiles {
			for index := range result.Items {
				serverSafeUpgradePlan(client.cfg, &result.Items[index].Plan)
				result.Items[index].Error = serverSafeItemError(result.Items[index].Error)
				if upgraded := result.Items[index].Result; upgraded != nil {
					upgraded.Result.Warnings = serverSafeWarnings(upgraded.Result.Warnings)
					upgraded.Result.Bucket = serverSafeBucket(
						client.cfg, upgraded.Result.Bucket,
					)
				}
			}
		}
		return partialToolResult(
			mcpOperationError(ctx, err, !localFiles, options.Logger), *result,
		), *result, nil
	})

	mcp.AddTool(server, &mcp.Tool{
		Name: "delete_upload",
		Description: "Permanently delete one explicit marker-managed upload. " +
			"Payload objects are removed first and the ownership marker last. " +
			"Purge-protected uploads are refused unless force is true.",
	}, func(ctx context.Context, _ *mcp.CallToolRequest,
		input mcpDeleteInput,
	) (*mcp.CallToolResult, DeleteResult, error) {
		ctx, cancel := mcpOperationContext(ctx, client)
		defer cancel()
		result, err := client.DeleteUploadWithOptions(
			ctx, input.URLOrKey, DeleteOptions{Force: input.Force},
		)
		if err != nil {
			return nil, DeleteResult{}, mcpOperationError(
				ctx, err, !localFiles, options.Logger,
			)
		}
		if !localFiles {
			result.Warnings = serverSafeWarnings(result.Warnings)
		}
		return nil, *result, nil
	})

	mcp.AddTool(server, &mcp.Tool{
		Name: "protect_upload",
		Description: "Mark one marker-managed upload as purge-protected so " +
			"bulk purge skips it and delete_upload requires force.",
	}, func(ctx context.Context, _ *mcp.CallToolRequest,
		input mcpProtectInput,
	) (*mcp.CallToolResult, ProtectionResult, error) {
		ctx, cancel := mcpOperationContext(ctx, client)
		defer cancel()
		result, err := client.ProtectUpload(ctx, input.URLOrKey, input.Reason)
		if err != nil {
			return nil, ProtectionResult{}, mcpOperationError(
				ctx, err, !localFiles, options.Logger,
			)
		}
		if !localFiles {
			result.Warnings = serverSafeWarnings(result.Warnings)
		}
		return nil, *result, nil
	})

	mcp.AddTool(server, &mcp.Tool{
		Name: "unprotect_upload",
		Description: "Remove purge protection from one marker-managed " +
			"upload so purge and delete_upload can remove it again.",
	}, func(ctx context.Context, _ *mcp.CallToolRequest,
		input mcpTargetInput,
	) (*mcp.CallToolResult, ProtectionResult, error) {
		ctx, cancel := mcpOperationContext(ctx, client)
		defer cancel()
		result, err := client.UnprotectUpload(ctx, input.URLOrKey)
		if err != nil {
			return nil, ProtectionResult{}, mcpOperationError(
				ctx, err, !localFiles, options.Logger,
			)
		}
		if !localFiles {
			result.Warnings = serverSafeWarnings(result.Warnings)
		}
		return nil, *result, nil
	})

	mcp.AddTool(server, &mcp.Tool{
		Name: "sync_manifest",
		Description: "Preview or apply storage-to-manifest reconciliation. " +
			"The default is a dry run; set apply=true to persist changes.",
	}, func(ctx context.Context, _ *mcp.CallToolRequest,
		input mcpSyncInput,
	) (*mcp.CallToolResult, SyncManifestResult, error) {
		ctx, cancel := mcpOperationContext(ctx, client)
		defer cancel()
		result, err := client.SyncManifest(ctx, SyncManifestOptions{
			DryRun: !input.Apply, Prune: input.Prune,
			Concurrency: input.Concurrency,
		})
		if result == nil {
			return nil, SyncManifestResult{}, mcpOperationError(
				ctx, err, !localFiles, options.Logger,
			)
		}
		if !localFiles {
			result.Warnings = serverSafeWarnings(result.Warnings)
			result.Added = serverSafeManifestRecords(client.cfg, result.Added)
			result.Enriched = serverSafeManifestRecords(client.cfg, result.Enriched)
			result.Tombstoned = serverSafeManifestRecords(client.cfg, result.Tombstoned)
			result.Protection = serverSafeManifestRecords(client.cfg, result.Protection)
			for index := range result.Failures {
				result.Failures[index].Error = serverSafeItemError(
					result.Failures[index].Error,
				)
			}
		}
		return partialToolResult(
			mcpOperationError(ctx, err, !localFiles, options.Logger), *result,
		), *result, nil
	})

	mcp.AddTool(server, &mcp.Tool{
		Name: "preview_purge",
		Description: "Return explicit purge candidates without deleting " +
			"anything. Review upload_id values before execution.",
	}, func(ctx context.Context, _ *mcp.CallToolRequest,
		input mcpPurgePreviewInput,
	) (*mcp.CallToolResult, PurgePlan, error) {
		ctx, cancel := mcpOperationContext(ctx, client)
		defer cancel()
		source := UploadSource(input.Source)
		if source == "" {
			source = UploadSourceManifest
		}
		var createdBefore time.Time
		if input.CreatedBefore != nil {
			createdBefore = *input.CreatedBefore
		}
		result, err := client.PlanPurge(ctx, PurgePlanOptions{
			Source: source, CreatedBefore: createdBefore,
			Slug: input.Slug, All: input.All,
			Concurrency: input.Concurrency, IncludeVersioned: input.IncludeVersioned,
		})
		if err != nil {
			return nil, PurgePlan{}, mcpOperationError(
				ctx, err, !localFiles, options.Logger,
			)
		}
		if !localFiles {
			result.Warnings = serverSafeWarnings(result.Warnings)
			serverSafePurgeCandidates(client.cfg, result.Candidates)
			serverSafePurgeCandidates(client.cfg, result.Protected)
			serverSafePurgeCandidates(client.cfg, result.Versioned)
		}
		return nil, *result, nil
	})

	mcp.AddTool(server, &mcp.Tool{
		Name: "execute_purge",
		Description: "Permanently delete only the explicit upload_id values " +
			"reviewed from preview_purge. Each marker is revalidated.",
	}, func(ctx context.Context, _ *mcp.CallToolRequest,
		input mcpPurgeExecuteInput,
	) (*mcp.CallToolResult, PurgeResult, error) {
		ctx, cancel := mcpOperationContext(ctx, client)
		defer cancel()
		result, err := client.Purge(ctx, PurgeRequest(input))
		if result == nil {
			return nil, PurgeResult{}, mcpOperationError(
				ctx, err, !localFiles, options.Logger,
			)
		}
		if !localFiles {
			for index := range result.Items {
				result.Items[index].Error = serverSafeItemError(
					result.Items[index].Error,
				)
				if result.Items[index].Deleted != nil {
					result.Items[index].Deleted.Warnings = serverSafeWarnings(
						result.Items[index].Deleted.Warnings,
					)
				}
			}
		}
		return partialToolResult(
			mcpOperationError(ctx, err, !localFiles, options.Logger), *result,
		), *result, nil
	})

	return server
}

// serverSafeManifestRecords returns a copy of records without the server's
// profile name or storage location. A nil input stays nil so the JSON shape
// is unchanged.
func serverSafeManifestRecords(
	cfg *Config, records []ManifestRecord,
) []ManifestRecord {
	if records == nil {
		return nil
	}
	safe := make([]ManifestRecord, len(records))
	copy(safe, records)
	for index := range safe {
		safe[index].Profile = ""
		safe[index].Bucket = serverSafeBucket(cfg, safe[index].Bucket)
	}
	return safe
}

// serverSafePurgeCandidates redacts hosted purge candidates in place, matching
// the REST purge preview (SPEC.md §11).
func serverSafePurgeCandidates(cfg *Config, candidates []PurgeCandidate) {
	for index := range candidates {
		candidate := &candidates[index]
		candidate.Record.Profile = ""
		candidate.Record.Bucket = serverSafeBucket(cfg, candidate.Record.Bucket)
		candidate.Warnings = serverSafeWarnings(candidate.Warnings)
		if candidate.Inspection != nil {
			inspection := *candidate.Inspection
			inspection.Warnings = serverSafeWarnings(inspection.Warnings)
			candidate.Inspection = &inspection
		}
	}
}

func mcpInlineDocument(input mcpUploadDocumentInput, repository string, hosted bool) (DocumentInput, error) {
	name := input.Name
	if name == "" {
		name = "document.md"
	}
	document := DocumentInput{
		Entry: PageInput{Reader: strings.NewReader(input.Content), Path: name, Format: input.Format, Title: input.Title, Lang: input.Lang},
		Slug:  input.Slug, Title: input.Title,
		MaxPageSize: mcpDocumentLimit(input.MaxSize, hosted),
		MaxTotalPageSize: mcpHostedLimit(
			input.MaxTotalPageSize, hosted, DefaultMaxTotalPageSize,
		),
		MaxAssetSize: mcpHostedLimit(
			input.MaxAssetSize, hosted, DefaultMaxAssetSize,
		),
		MaxTotalSize: mcpHostedLimit(
			input.MaxTotalSize, hosted, DefaultMaxDocumentAssetTotalSize,
		),
		MaxFiles:      input.MaxFiles,
		RepositoryURL: repository,
	}
	for _, page := range input.Pages {
		document.Pages = append(document.Pages, PageInput{Reader: strings.NewReader(page.Content), Path: page.Path, Format: page.Format, Title: page.Title, Lang: page.Lang})
	}
	var decodedTotal int64
	for _, asset := range input.Assets {
		decodedLen := int64(base64.StdEncoding.DecodedLen(len(asset.ContentBase64)))
		if strings.HasSuffix(asset.ContentBase64, "==") {
			decodedLen -= 2
		} else if strings.HasSuffix(asset.ContentBase64, "=") {
			decodedLen--
		}
		if decodedLen < 0 || decodedLen > maxMCPInlineAssetBytes-decodedTotal {
			return DocumentInput{}, fmt.Errorf(
				"airplan: inline assets exceed the decoded aggregate limit of %s",
				formatSize(maxMCPInlineAssetBytes),
			)
		}
		decoded, err := base64.StdEncoding.Strict().DecodeString(asset.ContentBase64)
		if err != nil {
			return DocumentInput{}, fmt.Errorf("airplan: asset %q content_base64 is invalid: %w", asset.Path, err)
		}
		decodedTotal += int64(len(decoded))
		if decodedTotal > maxMCPInlineAssetBytes {
			return DocumentInput{}, fmt.Errorf("airplan: inline assets exceed the decoded aggregate limit of %s", formatSize(maxMCPInlineAssetBytes))
		}
		document.Assets = append(document.Assets, AssetInput{Reader: bytes.NewReader(decoded), Path: asset.Path, Size: int64(len(decoded)), ContentType: asset.ContentType})
	}
	return document, nil
}

func mcpRevisionInlineDocument(input mcpUpdateDocumentInput, hosted bool) (DocumentInput, error) {
	upload := mcpUploadDocumentInput{Content: input.Content, Name: input.Name, Format: "md", Title: input.Title, MaxSize: input.MaxSize, Pages: input.Pages, Assets: input.Assets, MaxTotalPageSize: input.MaxTotalPageSize, MaxAssetSize: input.MaxAssetSize, MaxTotalSize: input.MaxTotalSize, MaxFiles: input.MaxFiles}
	document, err := mcpInlineDocument(upload, "", hosted)
	if input.Name == "" {
		document.Entry.Path = ""
	}
	return document, err
}

func mcpInlineCollection(
	input mcpUploadCollectionInput, hosted bool, maxFilesCeiling int,
) (FilesInput, error) {
	if len(input.Files) == 0 {
		return FilesInput{}, errors.New("airplan: collection requires at least one file")
	}
	maxFiles := mcpFileLimit(input.MaxFiles, hosted, maxFilesCeiling)
	if effectiveMax := maxFilesLimit(maxFiles); effectiveMax > 0 && len(input.Files) > effectiveMax {
		return FilesInput{}, fmt.Errorf(
			"airplan: collection has %d files; maximum is %d",
			len(input.Files), effectiveMax,
		)
	}
	repository := input.RepositoryURL
	if hosted {
		var err error
		repository, err = hostedRepositoryURL(repository)
		if err != nil {
			return FilesInput{}, errors.New(
				"airplan: repository_url must be none or an explicit repository URL",
			)
		}
	}
	if err := validateMCPCollectionFiles(input.Files); err != nil {
		return FilesInput{}, err
	}
	files := make([]FileInput, 0, len(input.Files))
	var actualTotal int64
	for _, file := range input.Files {
		decoded, err := decodeMCPCollectionFile(file)
		if err != nil {
			return FilesInput{}, err
		}
		if decoded.Size > maxMCPInlineAssetBytes-actualTotal {
			return FilesInput{}, fmt.Errorf(
				"airplan: inline collection files exceed the decoded aggregate limit of %s",
				formatSize(maxMCPInlineAssetBytes),
			)
		}
		actualTotal += decoded.Size
		files = append(files, decoded)
	}
	return FilesInput{
		Files:         files,
		Title:         input.Title,
		MaxSize:       mcpHostedLimit(input.MaxSize, hosted, DefaultMaxCollectionFileSize),
		MaxTotalSize:  mcpHostedLimit(input.MaxTotalSize, hosted, DefaultMaxCollectionTotalSize),
		MaxFiles:      maxFiles,
		RepositoryURL: repository,
	}, nil
}

func validateMCPCollectionFiles(files []mcpCollectionFileInput) error {
	seen := make(map[string]bool, len(files))
	var inlineTotal int64
	for _, file := range files {
		if strings.TrimSpace(file.Name) == "" ||
			filepath.Base(file.Name) != file.Name {
			return fmt.Errorf("airplan: invalid collection filename %q", file.Name)
		}
		if err := validateCollectionName(file.Name); err != nil {
			return err
		}
		if seen[file.Name] {
			return fmt.Errorf("airplan: duplicate collection filename %q", file.Name)
		}
		seen[file.Name] = true
		hasContent := file.Content != nil
		hasBase64 := file.ContentBase64 != nil
		if hasContent == hasBase64 {
			if hasContent {
				return fmt.Errorf(
					"airplan: collection file %q must specify content or content_base64, not both",
					file.Name,
				)
			}
			return fmt.Errorf(
				"airplan: collection file %q must specify content or content_base64",
				file.Name,
			)
		}
		var estimatedBytes int64
		if hasContent {
			estimatedBytes = int64(len(*file.Content))
		} else {
			var valid bool
			estimatedBytes, valid = mcpBase64DecodedLen(*file.ContentBase64)
			if !valid {
				return fmt.Errorf(
					"airplan: collection file %q content_base64 is invalid",
					file.Name,
				)
			}
		}
		if estimatedBytes > maxMCPInlineAssetBytes-inlineTotal {
			return fmt.Errorf(
				"airplan: inline collection files exceed the decoded aggregate limit of %s",
				formatSize(maxMCPInlineAssetBytes),
			)
		}
		inlineTotal += estimatedBytes
	}
	return nil
}

func mcpBase64DecodedLen(encoded string) (int64, bool) {
	if strings.ContainsAny(encoded, "\r\n") || len(encoded)%4 != 0 {
		return 0, false
	}
	decodedLen := int64(base64.StdEncoding.DecodedLen(len(encoded)))
	if strings.HasSuffix(encoded, "==") {
		decodedLen -= 2
	} else if strings.HasSuffix(encoded, "=") {
		decodedLen--
	}
	if decodedLen < 0 {
		return 0, false
	}
	return decodedLen, true
}

func decodeMCPCollectionFile(file mcpCollectionFileInput) (FileInput, error) {
	var (
		reader io.ReadSeeker
		size   int64
	)
	if file.Content != nil {
		size = int64(len(*file.Content))
		reader = strings.NewReader(*file.Content)
	} else {
		if strings.ContainsAny(*file.ContentBase64, "\r\n") {
			return FileInput{}, fmt.Errorf(
				"airplan: collection file %q content_base64 is invalid: line breaks are not allowed",
				file.Name,
			)
		}
		decoded, err := base64.StdEncoding.Strict().DecodeString(*file.ContentBase64)
		if err != nil {
			return FileInput{}, fmt.Errorf(
				"airplan: collection file %q content_base64 is invalid: %w",
				file.Name, err,
			)
		}
		size = int64(len(decoded))
		reader = bytes.NewReader(decoded)
	}
	return FileInput{
		Name:        file.Name,
		Reader:      reader,
		Size:        size,
		ContentType: file.ContentType,
	}, nil
}

type mcpOpenedDocument struct {
	input   DocumentInput
	readers []io.Closer
}

func (o *mcpOpenedDocument) close() {
	for _, reader := range o.readers {
		_ = reader.Close()
	}
}

func openMCPDocumentFiles(input mcpUploadDocumentFilesInput) (*mcpOpenedDocument, error) {
	plan, err := PlanLocalPaths(LocalPathPlanOptions{
		Paths: input.Paths, Entrypoint: input.EntryPath,
		PagePaths: input.PagePaths, AssetPaths: input.AssetPaths,
		ForceDocument: true,
	})
	if err != nil {
		return nil, err
	}
	return openMCPPlannedDocument(plan, input)
}

func openMCPRevisionDocumentFiles(input mcpUploadDocumentFilesInput) (*mcpOpenedDocument, error) {
	plan, err := PlanLocalPaths(LocalPathPlanOptions{
		Paths: input.Paths, Entrypoint: input.EntryPath,
		PagePaths: input.PagePaths, AssetPaths: input.AssetPaths,
		ForceDocument: true, EntryFormat: "md",
	})
	if err != nil {
		return nil, err
	}
	return openMCPPlannedDocument(plan, input)
}

func openMCPPlannedDocument(
	plan *LocalPathPlan,
	input mcpUploadDocumentFilesInput,
) (*mcpOpenedDocument, error) {
	if plan == nil || plan.Kind != UploadKindDocument || plan.Entrypoint == "" {
		return nil, errors.New("airplan: local document plan is invalid")
	}
	entryAbs, err := filepath.Abs(plan.Entrypoint)
	if err != nil {
		return nil, fmt.Errorf("airplan: resolve entry_path: %w", err)
	}
	entryReal, err := filepath.EvalSymlinks(entryAbs)
	if err != nil {
		return nil, fmt.Errorf("airplan: resolve entry_path: %w", err)
	}
	rootDeclared := filepath.Dir(entryAbs)
	root, err := filepath.EvalSymlinks(rootDeclared)
	if err != nil {
		return nil, err
	}
	if !mcpPathWithinRoot(root, entryReal) {
		return nil, fmt.Errorf(
			"airplan: entry_path resolves outside its declared directory",
		)
	}
	opened := &mcpOpenedDocument{input: DocumentInput{Slug: input.Slug, Title: input.Title, MaxPageSize: input.MaxSize, MaxTotalPageSize: input.MaxTotalPageSize, MaxAssetSize: input.MaxAssetSize, MaxTotalSize: input.MaxTotalSize, MaxFiles: input.MaxFiles}}
	// Files are validated now and reopened on demand: pages open one at a
	// time while rendering, and assets open only on upload workers.
	entry, err := StatLocalFile(entryReal, "local document path")
	if err != nil {
		return nil, err
	}
	entryReader := entry.LazyReader()
	opened.readers = append(opened.readers, entryReader)
	opened.input.Entry = PageInput{Reader: entryReader, Path: filepath.Base(entryAbs), Title: input.Title}
	for _, value := range plan.PagePaths {
		file, logical, err := statMCPBundleMember(rootDeclared, root, value)
		if err != nil {
			opened.close()
			return nil, err
		}
		reader := file.LazyReader()
		opened.readers = append(opened.readers, reader)
		opened.input.Pages = append(opened.input.Pages, PageInput{Reader: reader, Path: logical})
	}
	for _, value := range plan.AssetPaths {
		file, logical, err := statMCPBundleMember(rootDeclared, root, value)
		if err != nil {
			opened.close()
			return nil, err
		}
		opened.input.Assets = append(opened.input.Assets, AssetInput{Open: file.Open, Path: logical, Size: file.Size()})
	}
	return opened, nil
}

func statMCPCollectionFiles(paths []string) ([]FileInput, error) {
	if len(paths) == 0 {
		return nil, errors.New("airplan: collection requires one or more named files")
	}
	inputs := make([]FileInput, 0, len(paths))
	for _, path := range paths {
		file, err := StatLocalFile(path, "collection file")
		if err != nil {
			return nil, err
		}
		inputs = append(inputs, FileInput{
			Name: filepath.Base(path), Open: file.Open, Size: file.Size(),
		})
	}
	return inputs, nil
}

func statMCPBundleMember(rootDeclared, root, value string) (*LocalFile, string, error) {
	abs, err := filepath.Abs(value)
	if err != nil {
		return nil, "", err
	}
	relative, err := filepath.Rel(rootDeclared, abs)
	if err != nil || relative == ".." || strings.HasPrefix(relative, ".."+string(filepath.Separator)) || filepath.IsAbs(relative) {
		return nil, "", fmt.Errorf("airplan: local document path %q is declared outside the entry directory", value)
	}
	logical := filepath.ToSlash(relative)
	if err := ValidateBundlePath(logical); err != nil {
		return nil, "", err
	}
	real, err := filepath.EvalSymlinks(abs)
	if err != nil {
		return nil, "", err
	}
	if !mcpPathWithinRoot(root, real) {
		return nil, "", fmt.Errorf("airplan: local document path %q resolves outside the entry directory", value)
	}
	file, err := StatLocalFile(real, "local document path")
	return file, logical, err
}

func mcpPathWithinRoot(root, target string) bool {
	relative, err := filepath.Rel(root, target)
	return err == nil && relative != ".." &&
		!strings.HasPrefix(relative, ".."+string(filepath.Separator)) &&
		!filepath.IsAbs(relative)
}

func uploadToolContent(result *Result) *mcp.CallToolResult {
	return &mcp.CallToolResult{Content: []mcp.Content{
		&mcp.TextContent{Text: result.URL},
		&mcp.ResourceLink{
			URI: result.URL, Name: result.Title,
			Description: "Uploaded Airplan page",
			MIMEType:    result.ContentType,
		},
	}}
}

func uploadDocumentToolContent(result *DocumentResult) *mcp.CallToolResult {
	text := result.URL
	if len(result.Pages) > 1 || len(result.Assets) > 0 {
		text = fmt.Sprintf("%s\n%d pages, %d assets", result.URL, len(result.Pages), len(result.Assets))
	}
	return &mcp.CallToolResult{Content: []mcp.Content{
		&mcp.TextContent{Text: text},
		&mcp.ResourceLink{URI: result.URL, Name: result.Title, Description: "Uploaded Airplan document", MIMEType: result.ContentType},
	}}
}

// partialToolResult reports a partial failure while retaining the progress
// result (SPEC.md §11). The SDK omits the typed output from error results, so
// the structured content is attached here instead. A nil error returns nil and
// lets the SDK populate a successful result from the typed output.
func partialToolResult(err error, progress any) *mcp.CallToolResult {
	if err == nil {
		return nil
	}
	return &mcp.CallToolResult{
		IsError:           true,
		Content:           []mcp.Content{&mcp.TextContent{Text: err.Error()}},
		StructuredContent: progress,
	}
}

func mcpLoggingMiddleware(logger *slog.Logger) mcp.Middleware {
	return func(next mcp.MethodHandler) mcp.MethodHandler {
		return func(
			ctx context.Context, method string, request mcp.Request,
		) (mcp.Result, error) {
			requestID := serverlog.RequestID(ctx)
			logger.Log(ctx, serverlog.LevelTrace, "mcp method started",
				"method", safeMCPMethod(method),
				"request_id", requestID,
			)
			started := time.Now()
			result, err := next(ctx, method, request)
			duration := time.Since(started)
			outcome := "success"
			errorClass := "none"
			if err != nil {
				outcome = "error"
				errorClass = "protocol"
			} else if toolResult, ok := result.(*mcp.CallToolResult); ok &&
				toolResult.IsError {
				outcome = "error"
				errorClass = "tool"
			}
			logger.Log(ctx, serverlog.LevelTrace, "mcp method completed",
				"method", safeMCPMethod(method),
				"outcome", outcome,
				"duration", duration,
				"request_id", requestID,
			)
			if method == "tools/call" {
				logger.DebugContext(ctx, "mcp tool completed",
					"tool", safeMCPToolName(request),
					"outcome", outcome,
					"error_class", errorClass,
					"duration", duration,
					"request_id", requestID,
				)
			}
			return result, err
		}
	}
}

func safeMCPMethod(method string) string {
	switch method {
	case "initialize", "notifications/initialized", "ping", "tools/list",
		"tools/call":
		return method
	default:
		return "unknown"
	}
}

func safeMCPToolName(request mcp.Request) string {
	call, ok := request.(*mcp.CallToolRequest)
	if !ok || call.Params == nil {
		return "unknown"
	}
	switch call.Params.Name {
	case "upload_document", "upload_collection", "new_document_revision", "update_document",
		"upload_paths", "upload_document_files", "new_document_revision_files", "upload_files",
		"list_uploads", "inspect_upload",
		"delete_upload", "protect_upload", "unprotect_upload",
		"sync_manifest", "preview_purge", "execute_purge",
		"upgrade_document", "upgrade_documents":
		return call.Params.Name
	default:
		return "unknown"
	}
}

func mcpErrorClass(err error) string {
	switch {
	case err == nil:
		return "none"
	case errors.Is(err, context.Canceled):
		return "canceled"
	case errors.Is(err, context.DeadlineExceeded):
		return "timeout"
	case errors.Is(err, ErrInputTooLarge):
		return "input_too_large"
	case errors.Is(err, ErrRevisionHistoryFull):
		return "revision_history_full"
	case errors.Is(err, errInvalidMCPListFilter):
		return "invalid_list_filter"
	case errors.Is(err, ErrBinaryInput), errors.Is(err, ErrInvalidUTF8),
		errors.Is(err, ErrEmptyInput):
		return "invalid_input"
	default:
		return "operation"
	}
}

type hostedMCPError struct {
	public string
	cause  error
}

func (e *hostedMCPError) Error() string { return e.public }
func (e *hostedMCPError) Unwrap() error { return e.cause }

func mcpOperationError(
	ctx context.Context, err error, hosted bool, logger *slog.Logger,
) error {
	if err == nil || !hosted {
		return err
	}
	if logger != nil {
		logger.DebugContext(ctx, "mcp operation failed",
			"error_class", mcpErrorClass(err),
			"request_id", serverlog.RequestID(ctx),
		)
	}
	var protectedErr *UploadProtectedError
	var updateRefusal *updateRefusalError
	public := "airplan: the server could not complete the operation"
	switch {
	case errors.Is(err, context.Canceled),
		errors.Is(err, context.DeadlineExceeded):
		public = "airplan: the server operation timed out"
	case errors.Is(err, ErrInputTooLarge):
		public = "airplan: the upload exceeds the effective size limit"
	case errors.Is(err, ErrRevisionHistoryFull):
		public = "airplan: the revision chain cannot accept another revision"
	case errors.Is(err, errInvalidMCPListFilter):
		public = errInvalidMCPListFilter.Error()
	case errors.Is(err, ErrBinaryInput), errors.Is(err, ErrInvalidUTF8),
		errors.Is(err, ErrEmptyInput):
		public = "airplan: the request is not a valid document upload"
	case errors.As(err, &updateRefusal):
		switch updateRefusal.kind {
		case updateRefusalMissing:
			public = "airplan: the marker-managed upload could not be found"
		case updateRefusalInvalidUpload:
			public = "airplan: the revision chain cannot be safely reconciled"
		default:
			public = "airplan: the document is not eligible for a linked revision update"
		}
	case errors.As(err, &protectedErr):
		public = "airplan: the upload is purge-protected; " +
			"unprotect it or delete with force"
	}
	return &hostedMCPError{public: public, cause: err}
}

func mcpDocumentLimit(requested int64, hosted bool) int64 {
	return mcpHostedLimit(requested, hosted, DefaultMaxInputSize)
}

// mcpFileLimit resolves a tool's max_files argument. Zero selects
// DefaultMaxFiles everywhere. Hosted tools cannot exceed or disable the
// server's file-count ceiling; a negative request there selects the ceiling.
func mcpFileLimit(requested int, hosted bool, ceiling int) int {
	if !hosted {
		return requested
	}
	ceiling = maxFilesLimit(ceiling)
	switch {
	case requested == 0:
		return min(DefaultMaxFiles, ceiling)
	case requested > 0 && requested < ceiling:
		return requested
	default:
		return ceiling
	}
}

func mcpHostedLimit(requested int64, hosted bool, ceiling int64) int64 {
	if !hosted || ceiling <= 0 {
		return requested
	}
	if requested > 0 && requested < ceiling {
		return requested
	}
	return ceiling
}

func mcpOperationContext(
	ctx context.Context, client *Client,
) (context.Context, context.CancelFunc) {
	if client != nil && client.cfg != nil && client.cfg.Timeout > 0 {
		return context.WithTimeout(ctx, client.cfg.Timeout)
	}
	return ctx, func() {}
}

// RunMCPStdio serves MCP frames over stdin/stdout until context cancellation.
func RunMCPStdio(ctx context.Context, client *Client, version string) error {
	return NewMCPServer(client, version, true).Run(ctx, &mcp.StdioTransport{})
}

// NewMCPHTTPHandler returns the current stateless Streamable HTTP MCP
// transport. Present Origin values must match the explicit allowlist.
func NewMCPHTTPHandler(
	client *Client, version string, allowedOrigins []string,
) (http.Handler, error) {
	return NewMCPHTTPHandlerWithOptions(client, version, MCPHTTPOptions{
		AllowedOrigins: allowedOrigins,
	})
}

// MCPHTTPOptions configures the hosted Streamable HTTP MCP transport.
type MCPHTTPOptions struct {
	AllowedOrigins []string
	Logger         *slog.Logger
	// MaxFiles is the server's file-count limit for hosted tools; zero uses
	// DefaultMaxFiles.
	MaxFiles int
}

// NewMCPHTTPHandlerWithOptions returns the current stateless Streamable HTTP
// MCP transport with optional serve-only logging.
func NewMCPHTTPHandlerWithOptions(
	client *Client, version string, options MCPHTTPOptions,
) (http.Handler, error) {
	allowed := make(map[string]struct{}, len(options.AllowedOrigins))
	for _, origin := range options.AllowedOrigins {
		u, err := url.Parse(origin)
		if err != nil || u.Scheme == "" || u.Host == "" ||
			u.User != nil || u.Path != "" || u.RawQuery != "" ||
			u.Fragment != "" {
			return nil, fmt.Errorf(
				"airplan: invalid allowed origin %q", origin,
			)
		}
		allowed[origin] = struct{}{}
	}
	server := NewMCPServerWithOptions(client, version, MCPServerOptions{
		Logger: options.Logger, MaxFiles: options.MaxFiles,
	})
	handler := mcp.NewStreamableHTTPHandler(
		func(*http.Request) *mcp.Server { return server },
		&mcp.StreamableHTTPOptions{
			Stateless: true,
			Logger:    serverlog.SafeMCPLogger(options.Logger),
		},
	)
	originHandler := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		origins := r.Header.Values("Origin")
		if len(origins) > 1 {
			logMCPRejection(r, options.Logger, "origin_duplicate")
			http.Error(w, "forbidden origin", http.StatusForbidden)
			return
		}
		if len(origins) == 1 {
			if _, ok := allowed[origins[0]]; !ok {
				logMCPRejection(r, options.Logger, "origin_not_allowed")
				http.Error(w, "forbidden origin", http.StatusForbidden)
				return
			}
		}
		handler.ServeHTTP(w, r)
	})
	limited := limitMCPRequestBodyWithLogger(
		originHandler, mcpHTTPMaxRequestBytes, options.Logger,
	)
	return serverlog.RequestIDMiddleware(limited), nil
}

const mcpHTTPMaxRequestBytes = 6*DefaultMaxInputSize + (1 << 20)

func limitMCPRequestBody(next http.Handler, limit int64) http.Handler {
	return limitMCPRequestBodyWithLogger(next, limit, nil)
}

func limitMCPRequestBodyWithLogger(
	next http.Handler, limit int64, logger *slog.Logger,
) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			next.ServeHTTP(w, r)
			return
		}
		if r.ContentLength > limit {
			logMCPRejection(r, logger, "body_limit")
			http.Error(w, "request body too large", http.StatusRequestEntityTooLarge)
			return
		}
		body := &mcpLimitedBody{
			body: r.Body, remaining: limit, limit: limit,
		}
		r.Body = body
		writer := &mcpLimitResponseWriter{
			ResponseWriter: w, body: body,
		}
		next.ServeHTTP(writer, r)
		if body.exceeded {
			logMCPRejection(r, logger, "body_limit")
		}
	})
}

func logMCPRejection(r *http.Request, logger *slog.Logger, reason string) {
	if logger == nil {
		return
	}
	logger.DebugContext(r.Context(), "request rejected",
		"transport", "mcp",
		"reason", reason,
		"request_id", serverlog.RequestID(r.Context()),
	)
}

type mcpLimitedBody struct {
	body      io.ReadCloser
	remaining int64
	limit     int64
	exceeded  bool
}

func (b *mcpLimitedBody) Read(p []byte) (int, error) {
	if b.remaining == 0 {
		var extra [1]byte
		n, err := b.body.Read(extra[:])
		if n > 0 {
			b.exceeded = true
			return 0, &http.MaxBytesError{Limit: b.limit}
		}
		return 0, err
	}
	if int64(len(p)) > b.remaining {
		p = p[:b.remaining]
	}
	n, err := b.body.Read(p)
	b.remaining -= int64(n)
	return n, err
}

func (b *mcpLimitedBody) Close() error { return b.body.Close() }

type mcpLimitResponseWriter struct {
	http.ResponseWriter
	body        *mcpLimitedBody
	wroteHeader bool
}

func (w *mcpLimitResponseWriter) Unwrap() http.ResponseWriter {
	return w.ResponseWriter
}

func (w *mcpLimitResponseWriter) WriteHeader(status int) {
	if w.wroteHeader {
		return
	}
	w.wroteHeader = true
	if w.body.exceeded {
		status = http.StatusRequestEntityTooLarge
	}
	w.ResponseWriter.WriteHeader(status)
}

func (w *mcpLimitResponseWriter) Write(p []byte) (int, error) {
	if !w.wroteHeader {
		w.WriteHeader(http.StatusOK)
	}
	return w.ResponseWriter.Write(p)
}
