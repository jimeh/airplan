package cli

import (
	"container/list"
	"context"
	"encoding/hex"
	"errors"
	"fmt"
	"maps"
	"net/http"
	"net/url"
	"path/filepath"
	"regexp"
	"slices"
	"strings"
	"sync"

	"github.com/jimeh/airplan/airplan"
	"github.com/jimeh/airplan/internal/httpapi"
	"github.com/jimeh/airplan/internal/serverlog"
)

const defaultServeUserCacheCapacity = 256

var (
	multiUserNamePattern    = regexp.MustCompile(`^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$`)
	errInvalidMultiUserName = errors.New("airplan: authenticated username is not allowed")
)

type serveUserRuntime struct {
	user       string
	client     *airplan.Client
	operations *airplan.HTTPOperations
	mcpHandler http.Handler
}

type serveUserCacheEntry struct {
	user    string
	runtime *serveUserRuntime
}

type serveUserBuildCall struct {
	done    chan struct{}
	runtime *serveUserRuntime
	err     error
}

type serveUserManager struct {
	baseCfg           *airplan.Config
	baseManifest      string
	serverVersion     string
	mcpOptions        airplan.MCPHTTPOptions
	requireUnreserved bool
	capacity          int
	buildRuntime      func(context.Context, string) (*serveUserRuntime, error)

	mu       sync.Mutex
	entries  map[string]*list.Element
	order    *list.List
	inflight map[string]*serveUserBuildCall
}

func newServeUserManager(
	baseCfg *airplan.Config,
	serverVersion string,
	mcpOptions airplan.MCPHTTPOptions,
	capacity int,
) (*serveUserManager, error) {
	if baseCfg == nil {
		return nil, errors.New("airplan: base config is nil")
	}
	if capacity <= 0 {
		capacity = defaultServeUserCacheCapacity
	}
	clonedCfg := cloneServeConfig(baseCfg)
	baseManifest := ""
	if !clonedCfg.DisableManifest {
		baseManifest = clonedCfg.ManifestPath
		if baseManifest == "" {
			var err error
			baseManifest, err = airplan.DefaultManifestPath()
			if err != nil {
				return nil, fmt.Errorf("airplan: resolve base manifest path: %w", err)
			}
		}
		baseManifest = filepath.Clean(baseManifest)
	}
	mcpOpts := mcpOptions
	mcpOpts.AllowedOrigins = slices.Clone(mcpOptions.AllowedOrigins)

	m := &serveUserManager{
		baseCfg:           clonedCfg,
		baseManifest:      baseManifest,
		serverVersion:     serverVersion,
		mcpOptions:        mcpOpts,
		requireUnreserved: localRequiresUnreservedUsername(clonedCfg),
		capacity:          capacity,
		entries:           make(map[string]*list.Element),
		order:             list.New(),
		inflight:          make(map[string]*serveUserBuildCall),
	}
	m.buildRuntime = m.buildUserRuntime
	return m, nil
}

func cloneServeConfig(cfg *airplan.Config) *airplan.Config {
	cloned := *cfg
	cloned.AvailableThemes = slices.Clone(cfg.AvailableThemes)
	cloned.Themes = maps.Clone(cfg.Themes)
	cloned.Warnings = slices.Clone(cfg.Warnings)
	return &cloned
}

func localRequiresUnreservedUsername(cfg *airplan.Config) bool {
	if cfg == nil || cfg.EffectiveBackend() != airplan.BackendLocal {
		return false
	}
	basePath := ""
	if u, err := url.Parse(cfg.PublicBaseURL); err == nil {
		basePath = strings.Trim(u.Path, "/")
	}
	basePrefix := strings.Trim(cfg.KeyPrefix, "/")
	return basePath == "" && basePrefix == ""
}

func userKeyPrefix(basePrefix, user string) string {
	trimmed := strings.Trim(basePrefix, "/")
	if trimmed == "" {
		return user
	}
	return trimmed + "/" + user
}

func userManifestPath(baseManifest, user string) string {
	return filepath.Join(
		filepath.Dir(baseManifest),
		"users",
		hex.EncodeToString([]byte(user)),
		filepath.Base(baseManifest),
	)
}

func (m *serveUserManager) validateUser(user string) error {
	if !multiUserNamePattern.MatchString(user) {
		return errInvalidMultiUserName
	}
	prefix := userKeyPrefix(m.baseCfg.KeyPrefix, user)
	if err := airplan.ValidateKeyPrefix(prefix); err != nil {
		return fmt.Errorf("%w: %w", errInvalidMultiUserName, err)
	}
	if m.requireUnreserved && airplan.IsReservedServeSegment(user) {
		return errInvalidMultiUserName
	}
	return nil
}

func (m *serveUserManager) runtimeForUser(
	ctx context.Context, user string,
) (*serveUserRuntime, error) {
	if ctx == nil {
		return nil, errors.New("airplan: nil context")
	}
	if err := ctx.Err(); err != nil {
		return nil, err
	}
	if err := m.validateUser(user); err != nil {
		return nil, err
	}

	m.mu.Lock()
	if elem, ok := m.entries[user]; ok {
		m.order.MoveToFront(elem)
		rt := elem.Value.(*serveUserCacheEntry).runtime
		m.mu.Unlock()
		return rt, nil
	}
	if call, ok := m.inflight[user]; ok {
		m.mu.Unlock()
		select {
		case <-call.done:
			if call.err != nil {
				return nil, call.err
			}
			if err := ctx.Err(); err != nil {
				return nil, err
			}
			return call.runtime, nil
		case <-ctx.Done():
			return nil, ctx.Err()
		}
	}
	call := &serveUserBuildCall{done: make(chan struct{})}
	m.inflight[user] = call
	builder := m.buildRuntime
	if builder == nil {
		builder = m.buildUserRuntime
	}
	m.mu.Unlock()

	rt, err := builder(context.WithoutCancel(ctx), user)

	m.mu.Lock()
	delete(m.inflight, user)
	call.runtime = rt
	call.err = err
	if err == nil {
		if elem, ok := m.entries[user]; ok {
			m.order.MoveToFront(elem)
			call.runtime = elem.Value.(*serveUserCacheEntry).runtime
		} else {
			elem := m.order.PushFront(&serveUserCacheEntry{
				user:    user,
				runtime: rt,
			})
			m.entries[user] = elem
			for m.order.Len() > m.capacity {
				oldest := m.order.Back()
				if oldest == nil {
					break
				}
				m.order.Remove(oldest)
				evicted := oldest.Value.(*serveUserCacheEntry)
				delete(m.entries, evicted.user)
			}
		}
	}
	close(call.done)
	m.mu.Unlock()

	if err != nil {
		return nil, err
	}
	if err := ctx.Err(); err != nil {
		return nil, err
	}
	return call.runtime, nil
}

func (m *serveUserManager) buildUserRuntime(
	ctx context.Context, user string,
) (*serveUserRuntime, error) {
	userCfg := cloneServeConfig(m.baseCfg)
	userCfg.KeyPrefix = userKeyPrefix(m.baseCfg.KeyPrefix, user)
	if !userCfg.DisableManifest {
		userCfg.ManifestPath = userManifestPath(m.baseManifest, user)
	} else {
		userCfg.ManifestPath = ""
	}
	client, err := airplan.New(ctx, userCfg)
	if err != nil {
		return nil, err
	}
	ops := &airplan.HTTPOperations{
		Client:        client,
		ServerVersion: m.serverVersion,
	}
	mcpHandler, err := airplan.NewMCPHTTPHandlerWithOptions(
		client, m.serverVersion, m.mcpOptions,
	)
	if err != nil {
		return nil, err
	}
	return &serveUserRuntime{
		user:       user,
		client:     client,
		operations: ops,
		mcpHandler: mcpHandler,
	}, nil
}

func (m *serveUserManager) cachedLen() int {
	m.mu.Lock()
	defer m.mu.Unlock()
	return len(m.entries)
}

func (m *serveUserManager) operations() httpapi.Operations {
	return &multiUserOperations{manager: m}
}

func (m *serveUserManager) mcpHandler() http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		user, ok := httpapi.AuthenticatedUser(r.Context())
		if !ok {
			w.Header().Set("Cache-Control", "no-store")
			httpapi.WriteError(w, r, httpapi.NewProblemError(
				http.StatusUnauthorized,
				"unauthorized",
				"Unauthorized",
				"A valid authenticated user header is required.",
			))
			return
		}
		rt, err := m.runtimeForUser(r.Context(), user)
		if err != nil {
			w.Header().Set("Cache-Control", "no-store")
			if errors.Is(err, errInvalidMultiUserName) {
				httpapi.WriteError(w, r, httpapi.NewProblemError(
					http.StatusForbidden,
					"forbidden",
					"Forbidden",
					"The authenticated user is not permitted.",
				))
				return
			}
			if m.mcpOptions.Logger != nil {
				m.mcpOptions.Logger.ErrorContext(r.Context(),
					"failed to initialize user MCP runtime",
					"transport", "mcp",
					"request_id", serverlog.RequestID(r.Context()),
				)
			}
			httpapi.WriteError(w, r, errors.New("failed to initialize user MCP runtime"))
			return
		}
		rt.mcpHandler.ServeHTTP(w, r)
	})
}

type multiUserOperations struct {
	manager *serveUserManager
}

var _ httpapi.Operations = (*multiUserOperations)(nil)

func (o *multiUserOperations) opsForContext(
	ctx context.Context,
) (*airplan.HTTPOperations, error) {
	if o == nil || o.manager == nil {
		return nil, errors.New("airplan: multi-user operations manager is nil")
	}
	user, ok := httpapi.AuthenticatedUser(ctx)
	if !ok {
		return nil, httpapi.NewProblemError(
			http.StatusUnauthorized,
			"unauthorized",
			"Unauthorized",
			"A valid authenticated user header is required.",
		)
	}
	rt, err := o.manager.runtimeForUser(ctx, user)
	if err != nil {
		if errors.Is(err, errInvalidMultiUserName) {
			return nil, httpapi.NewProblemError(
				http.StatusForbidden,
				"forbidden",
				"Forbidden",
				"The authenticated user is not permitted.",
			)
		}
		return nil, err
	}
	return rt.operations, nil
}

func (o *multiUserOperations) Capabilities(
	ctx context.Context,
) (httpapi.Capabilities, error) {
	ops, err := o.opsForContext(ctx)
	if err != nil {
		return httpapi.Capabilities{}, err
	}
	return ops.Capabilities(ctx)
}

func (o *multiUserOperations) UploadDocument(
	ctx context.Context, upload httpapi.DocumentUpload,
) (httpapi.UploadResult, error) {
	ops, err := o.opsForContext(ctx)
	if err != nil {
		return httpapi.UploadResult{}, err
	}
	return ops.UploadDocument(ctx, upload)
}

func (o *multiUserOperations) UpdateDocument(
	ctx context.Context, upload httpapi.UpdateDocumentUpload,
) (httpapi.UpdateDocumentResult, error) {
	return o.CreateDocumentRevision(ctx, upload)
}

func (o *multiUserOperations) CreateDocumentRevision(
	ctx context.Context, upload httpapi.CreateDocumentRevisionUpload,
) (httpapi.DocumentRevisionResult, error) {
	ops, err := o.opsForContext(ctx)
	if err != nil {
		return httpapi.DocumentRevisionResult{}, err
	}
	return ops.CreateDocumentRevision(ctx, upload)
}

func (o *multiUserOperations) UploadCollection(
	ctx context.Context, upload httpapi.CollectionUpload,
) (httpapi.UploadResult, error) {
	ops, err := o.opsForContext(ctx)
	if err != nil {
		return httpapi.UploadResult{}, err
	}
	return ops.UploadCollection(ctx, upload)
}

func (o *multiUserOperations) PlanDocumentUpgrade(
	ctx context.Context, request httpapi.UpgradePlanRequest,
) (httpapi.UpgradeDocumentPlan, error) {
	ops, err := o.opsForContext(ctx)
	if err != nil {
		return httpapi.UpgradeDocumentPlan{}, err
	}
	return ops.PlanDocumentUpgrade(ctx, request)
}

func (o *multiUserOperations) ExecuteDocumentUpgrade(
	ctx context.Context, request httpapi.UpgradeDocumentPlan,
) (httpapi.UpgradeDocumentResult, error) {
	ops, err := o.opsForContext(ctx)
	if err != nil {
		return httpapi.UpgradeDocumentResult{}, err
	}
	return ops.ExecuteDocumentUpgrade(ctx, request)
}

func (o *multiUserOperations) PlanBulkUpgrade(
	ctx context.Context, request httpapi.BulkUpgradeOptions,
) (httpapi.BulkUpgradePlan, error) {
	ops, err := o.opsForContext(ctx)
	if err != nil {
		return httpapi.BulkUpgradePlan{}, err
	}
	return ops.PlanBulkUpgrade(ctx, request)
}

func (o *multiUserOperations) ExecuteBulkUpgrade(
	ctx context.Context, request httpapi.BulkUpgradeRequest,
) (httpapi.BulkUpgradeResult, error) {
	ops, err := o.opsForContext(ctx)
	if err != nil {
		return httpapi.BulkUpgradeResult{}, err
	}
	return ops.ExecuteBulkUpgrade(ctx, request)
}

func (o *multiUserOperations) InspectUpload(
	ctx context.Context, request httpapi.TargetRequest,
) (httpapi.UploadInspection, error) {
	ops, err := o.opsForContext(ctx)
	if err != nil {
		return httpapi.UploadInspection{}, err
	}
	return ops.InspectUpload(ctx, request)
}

func (o *multiUserOperations) GetUpload(
	ctx context.Context, request httpapi.GetUploadRequest,
) (httpapi.Download, error) {
	ops, err := o.opsForContext(ctx)
	if err != nil {
		return httpapi.Download{}, err
	}
	return ops.GetUpload(ctx, request)
}

func (o *multiUserOperations) DeleteUpload(
	ctx context.Context, request httpapi.DeleteRequest,
) (httpapi.DeleteResult, error) {
	ops, err := o.opsForContext(ctx)
	if err != nil {
		return httpapi.DeleteResult{}, err
	}
	return ops.DeleteUpload(ctx, request)
}

func (o *multiUserOperations) ProtectUpload(
	ctx context.Context, request httpapi.ProtectRequest,
) (httpapi.ProtectionResult, error) {
	ops, err := o.opsForContext(ctx)
	if err != nil {
		return httpapi.ProtectionResult{}, err
	}
	return ops.ProtectUpload(ctx, request)
}

func (o *multiUserOperations) UnprotectUpload(
	ctx context.Context, request httpapi.TargetRequest,
) (httpapi.ProtectionResult, error) {
	ops, err := o.opsForContext(ctx)
	if err != nil {
		return httpapi.ProtectionResult{}, err
	}
	return ops.UnprotectUpload(ctx, request)
}

func (o *multiUserOperations) ListManifestUploads(
	ctx context.Context,
) (httpapi.ManifestList, error) {
	ops, err := o.opsForContext(ctx)
	if err != nil {
		return httpapi.ManifestList{}, err
	}
	return ops.ListManifestUploads(ctx)
}

func (o *multiUserOperations) ListStorageUploads(
	ctx context.Context,
) (httpapi.StorageList, error) {
	ops, err := o.opsForContext(ctx)
	if err != nil {
		return httpapi.StorageList{}, err
	}
	return ops.ListStorageUploads(ctx)
}

func (o *multiUserOperations) SyncManifest(
	ctx context.Context, request httpapi.SyncRequest,
) (httpapi.SyncResult, error) {
	ops, err := o.opsForContext(ctx)
	if err != nil {
		return httpapi.SyncResult{}, err
	}
	return ops.SyncManifest(ctx, request)
}

func (o *multiUserOperations) PreviewPurge(
	ctx context.Context, request httpapi.PurgePreviewRequest,
) (httpapi.PurgePreview, error) {
	ops, err := o.opsForContext(ctx)
	if err != nil {
		return httpapi.PurgePreview{}, err
	}
	return ops.PreviewPurge(ctx, request)
}

func (o *multiUserOperations) ExecutePurge(
	ctx context.Context, request httpapi.PurgeRequest,
) (httpapi.PurgeResult, error) {
	ops, err := o.opsForContext(ctx)
	if err != nil {
		return httpapi.PurgeResult{}, err
	}
	return ops.ExecutePurge(ctx, request)
}
