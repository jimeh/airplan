import {
  iconBundle,
  iconClose,
  iconConnect,
  iconDelete,
  iconDownload,
  iconFile,
  iconInfo,
  iconKey,
  iconOpen,
  iconPlus,
  iconProtect,
  iconSearch,
  iconShield,
  iconSignOut,
  iconSync,
  iconTerminal,
  iconThemeDark,
  iconThemeLight,
  iconThemeSystem,
  iconUnprotect,
  iconUpload,
  iconWarning,
} from "../../airplan/assets/generated/icons.ts";
import {
  clearElement,
  createAlert,
  createBadge,
  createButton,
  createCopyButton,
  createEl,
  createExternalLink,
  createIcon,
  triggerBlobDownload,
} from "./ui-dom.ts";
import {
  AirplanAPIClient,
  AirplanAPIError,
  applyDownloadError,
  applyInspectionOpenError,
  applyInspectionOpenSuccess,
  applyProtectionUpdateError,
  applyProtectionUpdateSuccess,
  applyPurgeExecuteError,
  applyPurgeExecuteSuccess,
  applyPurgePreviewError,
  applyPurgePreviewSuccess,
  applyUploadsLoadError,
  applyUploadsLoadSuccess,
  beginInspectionOpen,
  beginPurgeExecute,
  beginPurgePreview,
  beginUploadsLoad,
  buildCLIConfigSnippet,
  buildMCPConfigSnippet,
  buildMCPURL,
  bumpSessionGeneration,
  clearInspectionViewState,
  clearPurgeCandidates,
  createInspectionViewState,
  createPurgeFlowState,
  createSessionInspectionGuard,
  createUploadsCacheState,
  filterUploads,
  finishDownload,
  finishInspectionOpen,
  finishProtectionUpdate,
  finishPurgeExecute,
  finishPurgePreview,
  finishUploadsLoad,
  formatAPIError,
  formatBytes,
  formatTimestamp,
  invalidatePurgeConfirmation,
  invalidatePurgePreview,
  invalidateUploadsCacheState,
  isInspectionCurrent,
  isSessionActive,
  manifestRecordToUploadItem,
  reduceManifestRecords,
  remoteUploadToUploadItem,
  resetPurgeFlowState,
  resetUploadsCacheState,
  safeExternalURL,
  sanitizeDownloadFilename,
  selectAllPurgeCandidates,
  shouldClearCollectionDraft,
  shouldClearDocumentDraft,
  shouldTriggerInspectionDownload,
  sortUploads,
  stagePurgeConfirmation,
  togglePurgeCandidate,
  uploadDirectoryKey,
  type AuthMode,
  type Capabilities,
  type DocumentDraftSnapshot,
  type DocumentFormat,
  type DocumentMetadata,
  type InspectedObject,
  type PurgeResult,
  type ReviewedPurgeSnapshot,
  type SyncResult,
  type UploadKindFilter,
  type UploadListItem,
  type UploadResult,
  type UploadSortOrder,
  type UploadSourceView,
} from "./ui-logic.ts";

type UIThemeMode = "system" | "light" | "dark";
type ActiveTab = "uploads" | "publish" | "maintenance" | "connect";

const THEME_STORAGE_KEY = "airplan-ui-mode";

function loadUIThemeMode(): UIThemeMode {
  try {
    const raw = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (raw === "light" || raw === "dark" || raw === "system") {
      return raw;
    }
  } catch {
    // Ignore storage access errors.
  }
  return "system";
}

function saveUIThemeMode(mode: UIThemeMode): void {
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, mode);
  } catch {
    // Ignore storage access errors.
  }
}

function applyUIThemeMode(mode: UIThemeMode): void {
  document.documentElement.dataset.uiTheme = mode;
}

function createApp(): void {
  const rootEl = document.getElementById("app");
  if (!rootEl) {
    return;
  }
  const appRoot: HTMLElement = rootEl;

  let themeMode: UIThemeMode = loadUIThemeMode();
  applyUIThemeMode(themeMode);

  let authMode: AuthMode = "booting";
  let signInError = "";
  let signInNotice = "";
  let signingIn = false;

  let capabilities: Capabilities | null = null;
  let activeTab: ActiveTab = "uploads";

  const sessionGuard = createSessionInspectionGuard();

  // Uploads tab state
  let uploadSource: UploadSourceView = "manifest";
  const uploadsCache = createUploadsCacheState();
  let filterQuery = "";
  let filterKind: UploadKindFilter = "all";
  let filterProtectedOnly = false;
  let sortOrder: UploadSortOrder = "newest";

  // Inspection drawer state
  const inspectionState = createInspectionViewState();

  // Delete dialog state
  let deleteTarget: {
    target: string;
    label: string;
    isProtected: boolean;
    protectReason?: string;
  } | null = null;
  let deleteForceChecked = false;
  let deleteBusy = false;
  let deleteError = "";

  // Publish tab state
  let publishKind: "document" | "collection" = "document";
  let documentInputMode: "write" | "file" = "write";
  let docFilename = "plan.md";
  let docFormat: "" | DocumentFormat = "";
  let docContent = "";
  let docFile: File | null = null;
  let docTitle = "";
  let docSlug = "";
  let docLang = "";
  let docRepoURL = "";
  let collectionFiles: File[] = [];
  let collectionTitle = "";
  let collectionRepoURL = "";
  let publishBusy = false;
  let publishError = "";
  let publishResult: UploadResult | null = null;

  // Maintenance tab state
  let syncDryRun = true;
  let syncPrune = false;
  let syncBusy = false;
  let syncError = "";
  let syncResult: SyncResult | null = null;

  const purgeState = createPurgeFlowState();

  const uploadsListContainer = createEl("div", "uploads-results");

  const api = new AirplanAPIClient({
    onUnauthorized: () => {
      resetSessionState();
      authMode = "signed-out";
      signInError = "";
      signInNotice = "Session unauthorized or token rejected. Enter a bearer token to continue.";
      render();
    },
  });

  function invalidateUploadsCache(
    sources: readonly UploadSourceView[] = ["manifest", "storage"],
  ): void {
    invalidateUploadsCacheState(uploadsCache, sources);
  }

  function resetSessionState(): void {
    bumpSessionGeneration(sessionGuard);
    api.clearToken();
    capabilities = null;
    resetUploadsCacheState(uploadsCache);
    clearInspectionViewState(inspectionState, sessionGuard);
    deleteTarget = null;
    deleteForceChecked = false;
    deleteBusy = false;
    deleteError = "";
    docContent = "";
    docFile = null;
    collectionFiles = [];
    publishBusy = false;
    publishError = "";
    publishResult = null;
    syncBusy = false;
    syncResult = null;
    syncError = "";
    resetPurgeFlowState(purgeState);
  }

  function setThemeMode(mode: UIThemeMode): void {
    themeMode = mode;
    applyUIThemeMode(mode);
    saveUIThemeMode(mode);
    render();
  }

  function buildThemeToggle(): HTMLElement {
    const group = createEl("div", "mode-toggle");
    group.setAttribute("role", "group");
    group.setAttribute("aria-label", "Theme mode");

    const options: { mode: UIThemeMode; label: string; icon: string }[] = [
      { mode: "system", label: "System", icon: iconThemeSystem },
      { mode: "light", label: "Light", icon: iconThemeLight },
      { mode: "dark", label: "Dark", icon: iconThemeDark },
    ];
    for (const option of options) {
      const active = themeMode === option.mode;
      const btn = createButton({
        className: active ? "active" : undefined,
        icon: option.icon,
        label: option.label,
        ariaLabel: `${option.label} theme`,
        onClick: () => setThemeMode(option.mode),
      });
      btn.setAttribute("aria-pressed", String(active));
      group.append(btn);
    }
    return group;
  }

  async function boot(): Promise<void> {
    const sess = bumpSessionGeneration(sessionGuard);
    authMode = "booting";
    render();
    try {
      const caps = await api.capabilities(false);
      if (sessionGuard.sessionGeneration !== sess) {
        return;
      }
      capabilities = caps;
      authMode = "ambient";
      render();
      await loadUploadsForSource(uploadSource);
    } catch (err) {
      if (sessionGuard.sessionGeneration !== sess) {
        return;
      }
      if (err instanceof AirplanAPIError && err.status === 401) {
        authMode = "signed-out";
        signInError = "";
        signInNotice = "";
        render();
        return;
      }
      authMode = "signed-out";
      signInError = formatAPIError(err);
      render();
    }
  }

  async function handleSignIn(tokenValue: string): Promise<void> {
    const trimmed = tokenValue.trim();
    if (!trimmed) {
      signInError = "Enter a bearer token to continue.";
      render();
      return;
    }
    const sess = bumpSessionGeneration(sessionGuard);
    signingIn = true;
    signInError = "";
    signInNotice = "";
    api.setToken(trimmed);
    render();
    try {
      const caps = await api.capabilities(false);
      if (sessionGuard.sessionGeneration !== sess) {
        return;
      }
      capabilities = caps;
      authMode = "token";
      signingIn = false;
      activeTab = "uploads";
      render();
      await loadUploadsForSource(uploadSource);
    } catch (err) {
      if (sessionGuard.sessionGeneration !== sess) {
        return;
      }
      api.clearToken();
      signingIn = false;
      authMode = "signed-out";
      if (err instanceof AirplanAPIError && err.status === 401) {
        signInError = "Bearer token was rejected by the server.";
      } else {
        signInError = formatAPIError(err);
      }
      render();
    }
  }

  function handleSignOut(): void {
    resetSessionState();
    authMode = "signed-out";
    signInNotice = "Signed out. In-memory token and cached state cleared.";
    signInError = "";
    render();
  }

  async function loadUploadsForSource(source: UploadSourceView): Promise<void> {
    const sess = sessionGuard.sessionGeneration;
    const { requestGen: gen } = beginUploadsLoad(uploadsCache, source);
    renderUploadsBodyOnly();
    try {
      if (source === "manifest") {
        const res = await api.listManifest();
        const reduced = reduceManifestRecords(res.records);
        applyUploadsLoadSuccess(
          uploadsCache,
          sessionGuard,
          source,
          gen,
          sess,
          authMode,
          reduced.map(manifestRecordToUploadItem),
          res.warnings,
        );
      } else {
        const res = await api.listStorage();
        applyUploadsLoadSuccess(
          uploadsCache,
          sessionGuard,
          source,
          gen,
          sess,
          authMode,
          res.uploads.map(remoteUploadToUploadItem),
          res.warnings,
        );
      }
    } catch (err) {
      applyUploadsLoadError(
        uploadsCache,
        sessionGuard,
        source,
        gen,
        sess,
        authMode,
        formatAPIError(err),
      );
    } finally {
      if (finishUploadsLoad(uploadsCache, sessionGuard, source, gen, sess, authMode)) {
        render();
      }
    }
  }

  async function openInspection(item: UploadListItem): Promise<void> {
    const { session: sess, inspection: gen } = beginInspectionOpen(
      inspectionState,
      sessionGuard,
      item,
    );
    render();
    try {
      const data = await api.inspect(item.target);
      applyInspectionOpenSuccess(inspectionState, sessionGuard, sess, gen, authMode, data);
    } catch (err) {
      applyInspectionOpenError(
        inspectionState,
        sessionGuard,
        sess,
        gen,
        authMode,
        formatAPIError(err),
      );
    } finally {
      if (finishInspectionOpen(inspectionState, sessionGuard, sess, gen, authMode)) {
        render();
      }
    }
  }

  function closeInspection(): void {
    clearInspectionViewState(inspectionState, sessionGuard);
    render();
  }

  async function runDownload(
    keyLabel: string,
    request: Parameters<AirplanAPIClient["getUpload"]>[0],
  ): Promise<void> {
    const sess = sessionGuard.sessionGeneration;
    const gen = sessionGuard.inspectionGeneration;
    inspectionState.downloadingKey = keyLabel;
    inspectionState.error = "";
    render();
    try {
      const result = await api.getUpload(request);
      if (!shouldTriggerInspectionDownload(sessionGuard, sess, gen, authMode)) {
        return;
      }
      triggerBlobDownload(result.blob, result.filename);
    } catch (err) {
      applyDownloadError(inspectionState, sessionGuard, sess, gen, authMode, formatAPIError(err));
    } finally {
      if (finishDownload(inspectionState, sessionGuard, sess, gen, authMode)) {
        render();
      }
    }
  }

  async function toggleProtection(protect: boolean, reason: string): Promise<void> {
    if (!inspectionState.data) {
      return;
    }
    const sess = sessionGuard.sessionGeneration;
    const gen = sessionGuard.inspectionGeneration;
    const dirKey = uploadDirectoryKey(inspectionState.data.marker_key, inspectionState.data.id);
    inspectionState.protectBusy = true;
    inspectionState.error = "";
    inspectionState.notice = "";
    render();
    try {
      if (protect) {
        await api.protect(dirKey, reason.trim() || undefined);
      } else {
        await api.unprotect(dirKey);
      }
      if (isSessionActive(sessionGuard, sess, authMode)) {
        invalidateUploadsCache();
      }
      if (isInspectionCurrent(sessionGuard, sess, gen, authMode)) {
        const refreshed = await api.inspect(dirKey);
        const notice = protect ? "Upload marked as purge-protected." : "Purge protection removed.";
        applyProtectionUpdateSuccess(
          inspectionState,
          sessionGuard,
          sess,
          gen,
          authMode,
          notice,
          refreshed,
        );
      }
      if (isSessionActive(sessionGuard, sess, authMode)) {
        await loadUploadsForSource(uploadSource);
      }
    } catch (err) {
      applyProtectionUpdateError(
        inspectionState,
        sessionGuard,
        sess,
        gen,
        authMode,
        formatAPIError(err),
      );
    } finally {
      if (finishProtectionUpdate(inspectionState, sessionGuard, sess, gen, authMode)) {
        render();
      }
    }
  }

  function openDeleteDialog(item: {
    target: string;
    label: string;
    isProtected: boolean;
    protectReason?: string;
  }): void {
    deleteTarget = item;
    deleteForceChecked = false;
    deleteBusy = false;
    deleteError = "";
    render();
  }

  async function confirmDelete(): Promise<void> {
    if (!deleteTarget) {
      return;
    }
    const sess = sessionGuard.sessionGeneration;
    const current = deleteTarget;
    const force = deleteForceChecked;
    deleteBusy = true;
    deleteError = "";
    render();
    try {
      await api.deleteUpload(current.target, force);
      if (!isSessionActive(sessionGuard, sess, authMode)) {
        return;
      }
      deleteTarget = null;
      deleteForceChecked = false;
      if (inspectionState.targetItem && inspectionState.targetItem.target === current.target) {
        clearInspectionViewState(inspectionState, sessionGuard);
      }
      uploadsCache.notice = `Deleted ${current.label}.`;
      invalidateUploadsCache();
      await loadUploadsForSource(uploadSource);
    } catch (err) {
      if (!isSessionActive(sessionGuard, sess, authMode)) {
        return;
      }
      if (err instanceof AirplanAPIError && err.problem?.code === "upload_protected") {
        deleteTarget = {
          ...current,
          isProtected: true,
          protectReason: err.problem.protect_reason ?? current.protectReason,
        };
        deleteError = formatAPIError(err);
      } else {
        deleteError = formatAPIError(err);
      }
    } finally {
      if (isSessionActive(sessionGuard, sess, authMode)) {
        deleteBusy = false;
        render();
      }
    }
  }

  async function submitDocumentUpload(): Promise<void> {
    if (publishBusy) {
      return;
    }
    publishError = "";
    publishResult = null;
    if (documentInputMode === "file" && !docFile) {
      publishError = "Select a document file to upload.";
      render();
      return;
    }
    if (documentInputMode === "write" && docContent.length === 0) {
      publishError = "Enter document content to publish.";
      render();
      return;
    }
    const metadata: DocumentMetadata = {};
    const name = documentInputMode === "file" ? docFile!.name : docFilename.trim() || "plan.md";
    if (name) {
      metadata.name = name;
    }
    if (documentInputMode === "write" && docFormat) {
      metadata.format = docFormat;
    }
    if (docTitle.trim()) {
      metadata.title = docTitle.trim();
    }
    if (docSlug.trim()) {
      metadata.slug = docSlug.trim();
    }
    if (docLang.trim()) {
      metadata.lang = docLang.trim();
    }
    if (docRepoURL.trim()) {
      metadata.repository_url = docRepoURL.trim();
    }

    const sess = sessionGuard.sessionGeneration;
    const draftSnapshot: DocumentDraftSnapshot = {
      inputMode: documentInputMode,
      content: docContent,
      file: docFile,
    };
    const payload =
      documentInputMode === "file"
        ? docFile!
        : {
            filename: name,
            content: docContent,
            contentType:
              docFormat === "html"
                ? "text/html; charset=utf-8"
                : docFormat === "md"
                  ? "text/markdown; charset=utf-8"
                  : "text/plain; charset=utf-8",
          };

    publishBusy = true;
    render();
    try {
      const res = await api.uploadDocument(metadata, payload);
      if (!isSessionActive(sessionGuard, sess, authMode)) {
        return;
      }
      publishResult = res;
      if (
        shouldClearDocumentDraft(draftSnapshot, {
          inputMode: documentInputMode,
          content: docContent,
          file: docFile,
        })
      ) {
        if (draftSnapshot.inputMode === "write") {
          docContent = "";
        } else {
          docFile = null;
        }
      }
      invalidateUploadsCache();
      await loadUploadsForSource(uploadSource);
    } catch (err) {
      if (!isSessionActive(sessionGuard, sess, authMode)) {
        return;
      }
      publishError = formatAPIError(err);
    } finally {
      if (isSessionActive(sessionGuard, sess, authMode)) {
        publishBusy = false;
        render();
      }
    }
  }

  async function submitCollectionUpload(): Promise<void> {
    if (publishBusy) {
      return;
    }
    publishError = "";
    publishResult = null;
    if (collectionFiles.length === 0) {
      publishError = "Select at least one file for the collection.";
      render();
      return;
    }
    const metadata: { title?: string; repository_url?: string } = {};
    if (collectionTitle.trim()) {
      metadata.title = collectionTitle.trim();
    }
    if (collectionRepoURL.trim()) {
      metadata.repository_url = collectionRepoURL.trim();
    }
    const sess = sessionGuard.sessionGeneration;
    const submittedFiles = [...collectionFiles];
    publishBusy = true;
    render();
    try {
      const res = await api.uploadCollection(metadata, submittedFiles);
      if (!isSessionActive(sessionGuard, sess, authMode)) {
        return;
      }
      publishResult = res;
      if (shouldClearCollectionDraft(submittedFiles, collectionFiles)) {
        collectionFiles = [];
      }
      invalidateUploadsCache();
      await loadUploadsForSource(uploadSource);
    } catch (err) {
      if (!isSessionActive(sessionGuard, sess, authMode)) {
        return;
      }
      publishError = formatAPIError(err);
    } finally {
      if (isSessionActive(sessionGuard, sess, authMode)) {
        publishBusy = false;
        render();
      }
    }
  }

  async function runSync(): Promise<void> {
    if (syncBusy) {
      return;
    }
    const sess = sessionGuard.sessionGeneration;
    const dryRun = syncDryRun;
    syncBusy = true;
    syncError = "";
    render();
    try {
      const res = await api.sync({
        dry_run: dryRun,
        prune: syncPrune,
      });
      if (!isSessionActive(sessionGuard, sess, authMode)) {
        return;
      }
      syncResult = res;
      if (!dryRun) {
        invalidateUploadsCache(["manifest"]);
        await loadUploadsForSource("manifest");
      }
    } catch (err) {
      if (!isSessionActive(sessionGuard, sess, authMode)) {
        return;
      }
      syncError = formatAPIError(err);
    } finally {
      if (isSessionActive(sessionGuard, sess, authMode)) {
        syncBusy = false;
        render();
      }
    }
  }

  async function runPurgePreview(): Promise<void> {
    if (purgeState.executeBusy) {
      return;
    }
    const gen = beginPurgePreview(purgeState);
    const sess = sessionGuard.sessionGeneration;

    let createdBeforeISO: string | undefined;
    if (purgeState.createdBefore.trim()) {
      const parsed = new Date(purgeState.createdBefore.trim());
      if (Number.isNaN(parsed.getTime())) {
        purgeState.error = "Invalid Created before date/time.";
        render();
        return;
      }
      createdBeforeISO = parsed.toISOString();
    }

    const reqSlug = purgeState.slug.trim() || undefined;
    const reqAll = purgeState.all;
    const reqSource = purgeState.source;
    const reqIncludeVersioned = purgeState.includeVersioned;

    if (!reqAll && !createdBeforeISO && !reqSlug) {
      purgeState.error = "Specify Created before, a Slug filter, or check All uploads.";
      render();
      return;
    }

    purgeState.previewBusy = true;
    render();
    try {
      const preview = await api.previewPurge({
        source: reqSource,
        created_before: createdBeforeISO,
        slug: reqSlug,
        all: reqAll,
        include_versioned: reqIncludeVersioned,
      });
      applyPurgePreviewSuccess(
        purgeState,
        sessionGuard,
        gen,
        sess,
        authMode,
        preview,
        reqIncludeVersioned,
      );
    } catch (err) {
      applyPurgePreviewError(purgeState, sessionGuard, gen, sess, authMode, formatAPIError(err));
    } finally {
      if (finishPurgePreview(purgeState, sessionGuard, gen, sess, authMode)) {
        render();
      }
    }
  }

  async function runPurgeExecute(): Promise<void> {
    const sess = sessionGuard.sessionGeneration;
    const started = beginPurgeExecute(purgeState);
    if (!started) {
      return;
    }
    const { generation: gen, plan } = started;
    render();
    try {
      const res = await api.executePurge({
        upload_ids: plan.uploadIDs,
        include_versioned: plan.includeVersioned,
      });
      if (applyPurgeExecuteSuccess(purgeState, sessionGuard, gen, sess, authMode, res)) {
        invalidateUploadsCache();
        await loadUploadsForSource(uploadSource);
      }
    } catch (err) {
      applyPurgeExecuteError(purgeState, sessionGuard, gen, sess, authMode, formatAPIError(err));
    } finally {
      if (finishPurgeExecute(purgeState, sessionGuard, gen, sess, authMode)) {
        render();
      }
    }
  }

  function render(): void {
    clearElement(appRoot);
    if (authMode === "booting") {
      appRoot.append(renderBootScreen());
      return;
    }
    if (authMode === "signed-out") {
      appRoot.append(renderSignInScreen());
      return;
    }

    const shell = createEl("div", "ui-shell");
    shell.append(renderHeader(), renderMainWorkspace());
    if (inspectionState.targetItem !== null) {
      shell.append(renderInspectDrawer());
    }
    if (deleteTarget !== null) {
      shell.append(renderDeleteDialog());
    }
    appRoot.append(shell);
  }

  function renderBootScreen(): HTMLElement {
    const wrap = createEl("main", "auth-screen");
    const card = createEl("section", "card auth-card");
    const top = createEl("div", "auth-card-top");
    top.append(createEl("h1", "brand-title", "Airplan"), buildThemeToggle());
    card.append(top, createEl("p", "muted-copy", "Checking server access…"));
    wrap.append(card);
    return wrap;
  }

  function renderSignInScreen(): HTMLElement {
    const wrap = createEl("main", "auth-screen");
    const card = createEl("section", "card auth-card");

    const top = createEl("div", "auth-card-top");
    const brand = createEl("div", "brand-block");
    brand.append(createEl("h1", "brand-title", "Airplan"));
    brand.append(createEl("p", "muted-copy", "Single-user management interface"));
    top.append(brand, buildThemeToggle());
    card.append(top);

    if (signInNotice) {
      card.append(createAlert("info", signInNotice, iconInfo));
    }
    if (signInError) {
      card.append(createAlert("danger", signInError, iconWarning));
    }

    const securityNote = createAlert(
      "info",
      "Your bearer token is held strictly in memory for this browser tab only. It is never saved in browser storage or cookies, and clears on refresh or sign-out.",
      iconKey,
    );
    card.append(securityNote);

    const form = createEl("form", "stack-form");
    const field = createEl("label", "field");
    field.append(createEl("span", "field-label", "Server bearer token"));
    const input = document.createElement("input");
    input.type = "password";
    input.className = "input";
    input.autocomplete = "current-password";
    input.placeholder = "Paste server bearer token";
    input.required = true;
    input.disabled = signingIn;
    field.append(input);
    form.append(field);

    const actions = createEl("div", "form-actions");
    const submitBtn = createButton({
      type: "submit",
      className: "btn btn-primary",
      icon: iconKey,
      label: signingIn ? "Signing in…" : "Sign in",
      disabled: signingIn,
    });
    actions.append(submitBtn);
    form.append(actions);

    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const value = input.value;
      input.value = "";
      void handleSignIn(value);
    });

    card.append(form);
    wrap.append(card);
    return wrap;
  }

  function renderHeader(): HTMLElement {
    const header = createEl("header", "top-bar");
    const inner = createEl("div", "top-bar-inner");

    const brandGroup = createEl("div", "top-bar-brand");
    brandGroup.append(createEl("span", "brand-name", "Airplan"));
    if (capabilities) {
      brandGroup.append(createBadge(`v${capabilities.server_version}`, "neutral"));
    }

    const nav = createEl("nav", "tab-nav");
    nav.setAttribute("aria-label", "Primary navigation");
    const tabs: { id: ActiveTab; label: string; icon: string }[] = [
      { id: "uploads", label: "Uploads", icon: iconBundle },
      { id: "publish", label: "Publish", icon: iconUpload },
      { id: "maintenance", label: "Maintenance", icon: iconSync },
      { id: "connect", label: "Connect", icon: iconConnect },
    ];
    for (const tab of tabs) {
      const active = activeTab === tab.id;
      const btn = createButton({
        className: active ? "tab-button active" : "tab-button",
        icon: tab.icon,
        label: tab.label,
        onClick: () => {
          activeTab = tab.id;
          render();
          if (
            tab.id === "uploads" &&
            !uploadsCache[uploadSource].loaded &&
            !uploadsCache[uploadSource].loading
          ) {
            void loadUploadsForSource(uploadSource);
          }
        },
      });
      if (active) {
        btn.setAttribute("aria-current", "page");
      }
      nav.append(btn);
    }

    const rightControls = createEl("div", "top-bar-controls");
    rightControls.append(buildThemeToggle());
    if (authMode === "token") {
      rightControls.append(
        createButton({
          className: "btn btn-ghost btn-sm",
          icon: iconSignOut,
          label: "Sign out",
          onClick: handleSignOut,
        }),
      );
    }

    inner.append(brandGroup, nav, rightControls);
    header.append(inner);
    return header;
  }

  function renderMainWorkspace(): HTMLElement {
    const main = createEl("main", "workspace");
    switch (activeTab) {
      case "uploads":
        main.append(renderUploadsTab());
        break;
      case "publish":
        main.append(renderPublishTab());
        break;
      case "maintenance":
        main.append(renderMaintenanceTab());
        break;
      case "connect":
        main.append(renderConnectTab());
        break;
    }
    return main;
  }

  function renderUploadsTab(): HTMLElement {
    const section = createEl("section", "view-section");

    const topRow = createEl("div", "section-header");
    const titleWrap = createEl("div", "section-heading-group");
    titleWrap.append(createEl("h1", "section-title", "Uploads"));

    const sourceToggle = createEl("div", "mode-toggle");
    sourceToggle.setAttribute("role", "group");
    sourceToggle.setAttribute("aria-label", "Upload listing source");

    for (const src of [
      { id: "manifest" as const, label: "Manifest" },
      { id: "storage" as const, label: "Storage" },
    ]) {
      const active = uploadSource === src.id;
      const btn = createButton({
        className: active ? "active" : undefined,
        label: src.label,
        onClick: () => {
          if (uploadSource === src.id) {
            return;
          }
          uploadSource = src.id;
          render();
          if (!uploadsCache[src.id].loaded && !uploadsCache[src.id].loading) {
            void loadUploadsForSource(src.id);
          }
        },
      });
      btn.setAttribute("aria-pressed", String(active));
      sourceToggle.append(btn);
    }

    const activeSourceState = uploadsCache[uploadSource];
    const headerActions = createEl("div", "section-actions");
    headerActions.append(
      sourceToggle,
      createButton({
        className: "btn btn-secondary btn-sm",
        icon: iconSync,
        label: activeSourceState.loading ? "Refreshing…" : "Refresh",
        disabled: activeSourceState.loading,
        onClick: () => {
          void loadUploadsForSource(uploadSource);
        },
      }),
    );
    topRow.append(titleWrap, headerActions);
    section.append(topRow);

    if (uploadsCache.notice) {
      section.append(createAlert("success", uploadsCache.notice, iconInfo));
    }
    if (activeSourceState.error) {
      section.append(createAlert("danger", activeSourceState.error, iconWarning));
    }

    const warnings = activeSourceState.warnings;
    if (warnings.length > 0) {
      section.append(
        createAlert(
          "warning",
          `Warnings (${warnings.length}): ${warnings.join(" | ")}`,
          iconWarning,
        ),
      );
    }

    // Filter bar (mutates list container in-place so search input keeps focus)
    const filterBar = createEl("div", "filter-bar card");

    const searchWrap = createEl("div", "search-box");
    searchWrap.append(createIcon(iconSearch));
    const searchInput = document.createElement("input");
    searchInput.type = "search";
    searchInput.className = "input input-search";
    searchInput.placeholder = "Search title, slug, key, ID, or URL…";
    searchInput.value = filterQuery;
    searchInput.setAttribute("aria-label", "Filter uploads");
    searchInput.addEventListener("input", () => {
      filterQuery = searchInput.value;
      renderUploadsBodyOnly();
    });
    searchWrap.append(searchInput);

    const kindSelect = document.createElement("select");
    kindSelect.className = "select";
    kindSelect.setAttribute("aria-label", "Kind filter");
    for (const opt of [
      { value: "all", label: "All kinds" },
      { value: "document", label: "Documents" },
      { value: "collection", label: "Collections" },
    ]) {
      const option = document.createElement("option");
      option.value = opt.value;
      option.textContent = opt.label;
      kindSelect.append(option);
    }
    kindSelect.value = filterKind;
    kindSelect.addEventListener("change", () => {
      filterKind = kindSelect.value as UploadKindFilter;
      renderUploadsBodyOnly();
    });

    const sortSelect = document.createElement("select");
    sortSelect.className = "select";
    sortSelect.setAttribute("aria-label", "Sort uploads");
    for (const opt of [
      { value: "newest", label: "Newest first" },
      { value: "oldest", label: "Oldest first" },
      { value: "size", label: "Largest first" },
      { value: "title", label: "Title (A–Z)" },
    ]) {
      const option = document.createElement("option");
      option.value = opt.value;
      option.textContent = opt.label;
      sortSelect.append(option);
    }
    sortSelect.value = sortOrder;
    sortSelect.addEventListener("change", () => {
      sortOrder = sortSelect.value as UploadSortOrder;
      renderUploadsBodyOnly();
    });

    const protectedLabel = createEl("label", "checkbox-label");
    const protectedCheck = document.createElement("input");
    protectedCheck.type = "checkbox";
    protectedCheck.checked = filterProtectedOnly;
    protectedCheck.addEventListener("change", () => {
      filterProtectedOnly = protectedCheck.checked;
      renderUploadsBodyOnly();
    });
    protectedLabel.append(protectedCheck, createEl("span", undefined, "Protected only"));

    filterBar.append(searchWrap, kindSelect, sortSelect, protectedLabel);
    section.append(filterBar);

    renderUploadsBodyOnly();
    section.append(uploadsListContainer);
    return section;
  }

  function renderUploadsBodyOnly(): void {
    clearElement(uploadsListContainer);

    const activeState = uploadsCache[uploadSource];
    const rawItems = activeState.items;
    const loaded = activeState.loaded;

    if (activeState.loading && !loaded) {
      uploadsListContainer.append(
        createEl("div", "card empty-state", `Loading ${uploadSource} uploads…`),
      );
      return;
    }

    const filtered = sortUploads(
      filterUploads(rawItems, {
        query: filterQuery,
        kind: filterKind,
        protectedOnly: filterProtectedOnly,
      }),
      sortOrder,
    );

    if (rawItems.length === 0) {
      const empty = createEl("div", "card empty-state");
      empty.append(
        createEl(
          "p",
          "muted-copy",
          uploadSource === "manifest"
            ? "No active uploads in the server manifest yet."
            : "No uploads found in remote storage.",
        ),
      );
      empty.append(
        createButton({
          className: "btn btn-primary btn-sm",
          icon: iconPlus,
          label: "Publish upload",
          onClick: () => {
            activeTab = "publish";
            render();
          },
        }),
      );
      uploadsListContainer.append(empty);
      return;
    }

    if (filtered.length === 0) {
      uploadsListContainer.append(
        createEl("div", "card empty-state", "No uploads match the current filter criteria."),
      );
      return;
    }

    const summaryBar = createEl(
      "p",
      "results-summary",
      `Showing ${filtered.length} of ${rawItems.length} ${uploadSource} upload${rawItems.length === 1 ? "" : "s"}`,
    );
    uploadsListContainer.append(summaryBar);

    const tableCard = createEl("div", "card table-card");
    const table = createEl("table", "uploads-table");
    const thead = document.createElement("thead");
    const headRow = document.createElement("tr");
    for (const heading of ["Upload", "Details", "Size", "Created", "Actions"]) {
      const th = document.createElement("th");
      th.textContent = heading;
      headRow.append(th);
    }
    thead.append(headRow);
    table.append(thead);

    const tbody = document.createElement("tbody");
    for (const item of filtered) {
      tbody.append(renderUploadRow(item));
    }
    table.append(tbody);
    tableCard.append(table);
    uploadsListContainer.append(tableCard);
  }

  function renderUploadRow(item: UploadListItem): HTMLTableRowElement {
    const tr = document.createElement("tr");

    // Upload identity cell
    const titleTd = createEl("td", "col-upload");
    const titleBtn = createButton({
      className: "row-title-link",
      label: item.title,
      onClick: () => {
        void openInspection(item);
      },
    });
    titleTd.append(titleBtn);
    const subtitleParts = [item.id];
    if (item.slug && item.slug !== item.title) {
      subtitleParts.unshift(item.slug);
    }
    titleTd.append(createEl("div", "row-subtext mono", subtitleParts.join(" · ")));

    // Badges cell
    const detailsTd = createEl("td", "col-details");
    const badges = createEl("div", "badge-row");
    if (item.kind === "collection") {
      badges.append(createBadge("Collection", "info", iconBundle));
    } else if (item.kind === "document") {
      badges.append(createBadge("Document", "neutral", iconFile));
    } else {
      badges.append(createBadge("Unknown", "neutral"));
    }
    if (item.format) {
      badges.append(createBadge(item.format, "neutral"));
    }
    if (item.revision !== undefined) {
      const revText =
        item.latestRevision !== undefined
          ? `Rev ${item.revision}/${item.latestRevision}`
          : `Rev ${item.revision}`;
      badges.append(createBadge(revText, "neutral"));
    }
    if (item.protected) {
      const protBadge = createBadge("Protected", "success", iconShield);
      if (item.protectReason) {
        protBadge.title = item.protectReason;
      }
      badges.append(protBadge);
    }
    if (item.conflict) {
      badges.append(createBadge("Conflict", "danger", iconWarning));
    }
    detailsTd.append(badges);

    // Size cell
    const sizeTd = createEl("td", "col-size");
    sizeTd.append(createEl("span", undefined, formatBytes(item.bytes)));
    if (item.objects !== undefined && item.objects > 0) {
      sizeTd.append(
        createEl("div", "row-subtext", `${item.objects} object${item.objects === 1 ? "" : "s"}`),
      );
    }

    // Time cell
    const timeTd = createEl("td", "col-time", formatTimestamp(item.time));

    // Actions cell
    const actionsTd = createEl("td", "col-actions");
    const actionsWrap = createEl("div", "row-actions");
    const openLink = createExternalLink(item.url, "Open", "btn btn-ghost btn-sm", iconOpen);
    if (openLink) {
      actionsWrap.append(openLink);
    }
    if (safeExternalURL(item.url)) {
      actionsWrap.append(
        createCopyButton(() => safeExternalURL(item.url) ?? item.url, "Copy link"),
      );
    }
    actionsWrap.append(
      createButton({
        className: "btn btn-ghost btn-sm",
        icon: iconInfo,
        label: "Inspect",
        onClick: () => {
          void openInspection(item);
        },
      }),
    );
    actionsWrap.append(
      createButton({
        className: "btn btn-ghost-danger btn-sm",
        icon: iconDelete,
        label: "Delete",
        onClick: () => {
          openDeleteDialog({
            target: item.target,
            label: item.title,
            isProtected: item.protected,
            protectReason: item.protectReason,
          });
        },
      }),
    );
    actionsTd.append(actionsWrap);

    tr.append(titleTd, detailsTd, sizeTd, timeTd, actionsTd);
    return tr;
  }

  function renderInspectDrawer(): HTMLElement {
    const overlay = createEl("div", "drawer-backdrop");
    overlay.addEventListener("click", (event) => {
      if (event.target === overlay) {
        closeInspection();
      }
    });

    const drawer = createEl("aside", "drawer");
    drawer.setAttribute("role", "dialog");
    drawer.setAttribute("aria-modal", "true");
    drawer.setAttribute("aria-label", "Upload inspection");

    const header = createEl("div", "drawer-header");
    const titleWrap = createEl("div", "drawer-title-wrap");
    titleWrap.append(
      createEl("h2", "drawer-title", inspectionState.targetItem?.title || "Inspect upload"),
    );
    if (inspectionState.targetItem) {
      titleWrap.append(createEl("div", "row-subtext mono", inspectionState.targetItem.id));
    }
    header.append(
      titleWrap,
      createButton({
        className: "btn btn-ghost btn-sm",
        icon: iconClose,
        ariaLabel: "Close inspection",
        onClick: closeInspection,
      }),
    );
    drawer.append(header);

    const body = createEl("div", "drawer-body");
    if (inspectionState.loading) {
      body.append(createEl("p", "muted-copy", "Inspecting upload marker and objects…"));
    } else if (inspectionState.error && !inspectionState.data) {
      body.append(createAlert("danger", inspectionState.error, iconWarning));
    } else if (inspectionState.data) {
      const ins = inspectionState.data;
      const dirKey = uploadDirectoryKey(ins.marker_key, ins.id);
      const primaryURL = inspectionState.targetItem?.url || ins.page?.url || "";

      if (inspectionState.notice) {
        body.append(createAlert("success", inspectionState.notice, iconInfo));
      }
      if (inspectionState.error) {
        body.append(createAlert("danger", inspectionState.error, iconWarning));
      }
      if (ins.error) {
        body.append(createAlert("danger", `Marker error: ${ins.error}`, iconWarning));
      }
      if (ins.revision_error) {
        body.append(createAlert("warning", `Revision error: ${ins.revision_error}`, iconWarning));
      }
      if (ins.warnings.length > 0) {
        body.append(createAlert("warning", ins.warnings.join(" | "), iconWarning));
      }

      // Quick actions
      const quickBar = createEl("div", "drawer-actions");
      const openLink = createExternalLink(
        primaryURL,
        "Open page",
        "btn btn-primary btn-sm",
        iconOpen,
      );
      if (openLink) {
        quickBar.append(openLink);
      }
      if (safeExternalURL(primaryURL)) {
        quickBar.append(
          createCopyButton(
            () => safeExternalURL(primaryURL) ?? primaryURL,
            "Copy URL",
            "Copied",
            "btn btn-secondary btn-sm",
          ),
        );
      }
      if (ins.page) {
        const keyId = `page:${dirKey}`;
        quickBar.append(
          createButton({
            className: "btn btn-secondary btn-sm",
            icon: iconDownload,
            label: inspectionState.downloadingKey === keyId ? "Downloading…" : "Download page",
            disabled: inspectionState.downloadingKey !== null,
            onClick: () => {
              void runDownload(keyId, { url_or_key: dirKey });
            },
          }),
        );
      }
      if (ins.source) {
        const keyId = `source:${dirKey}`;
        quickBar.append(
          createButton({
            className: "btn btn-secondary btn-sm",
            icon: iconDownload,
            label: inspectionState.downloadingKey === keyId ? "Downloading…" : "Download source",
            disabled: inspectionState.downloadingKey !== null,
            onClick: () => {
              void runDownload(keyId, { url_or_key: dirKey, source: true });
            },
          }),
        );
      }
      if (ins.diff) {
        const keyId = `diff:${dirKey}`;
        quickBar.append(
          createButton({
            className: "btn btn-secondary btn-sm",
            icon: iconDownload,
            label: inspectionState.downloadingKey === keyId ? "Downloading…" : "Download diff",
            disabled: inspectionState.downloadingKey !== null,
            onClick: () => {
              void runDownload(keyId, { url_or_key: dirKey, diff: true });
            },
          }),
        );
      }
      body.append(quickBar);

      // Summary metadata grid
      const metaCard = createEl("div", "subcard");
      const metaBadges = createEl("div", "badge-row");
      const stateVariant =
        ins.state === "complete" ? "success" : ins.state === "incomplete" ? "warning" : "danger";
      metaBadges.append(createBadge(ins.state, stateVariant));
      if (ins.kind) {
        metaBadges.append(createBadge(ins.kind, "neutral"));
      }
      if (ins.format) {
        metaBadges.append(createBadge(ins.format, "neutral"));
      }
      if (ins.protected) {
        metaBadges.append(createBadge("Protected", "success", iconShield));
      }
      metaCard.append(metaBadges);

      const dl = createEl("dl", "kv-grid");
      const pairs: [string, string][] = [
        ["Upload ID", ins.id],
        ["Marker key", ins.marker_key],
        ["Created", formatTimestamp(ins.created_at)],
        ["Objects", String(ins.objects)],
        ["Total bytes", formatBytes(ins.bytes)],
        ["Marker version", ins.marker_version !== undefined ? `v${ins.marker_version}` : "—"],
        ["Producer", ins.producer_version || "—"],
        ["Renderer", ins.renderer_version !== undefined ? `gen ${ins.renderer_version}` : "—"],
      ];
      if (ins.revision !== undefined) {
        pairs.push([
          "Revision",
          ins.latest_revision !== undefined
            ? `${ins.revision} of ${ins.latest_revision}`
            : String(ins.revision),
        ]);
      }
      for (const [k, v] of pairs) {
        dl.append(createEl("dt", undefined, k), createEl("dd", "mono", v));
      }
      if (ins.repository_url) {
        const repoLink = createExternalLink(ins.repository_url, ins.repository_url, "inline-link");
        dl.append(createEl("dt", undefined, "Repository"));
        const dd = createEl("dd");
        dd.append(repoLink ?? createEl("span", "mono", ins.repository_url));
        dl.append(dd);
      }
      if (ins.latest_url) {
        const latestLink = createExternalLink(
          ins.latest_url,
          "Open latest revision",
          "inline-link",
        );
        dl.append(createEl("dt", undefined, "Latest revision"));
        const dd = createEl("dd");
        dd.append(latestLink ?? createEl("span", "mono", ins.latest_url));
        dl.append(dd);
      }
      metaCard.append(dl);
      body.append(metaCard);

      if (ins.versions && ins.versions.revisions.length > 0) {
        const revCard = createEl("div", "subcard");
        revCard.append(createEl("h3", "subcard-title", "Revisions"));
        const revList = createEl("ul", "object-list");
        for (const rev of ins.versions.revisions) {
          const li = createEl("li", "object-item");
          const info = createEl("div", "object-info");
          const top = createEl("div", "object-name-row");
          top.append(createEl("strong", undefined, `Revision ${rev.number}`));
          if (rev.number === ins.versions.current_revision) {
            top.append(createBadge("Current", "info"));
          }
          if (rev.number === ins.versions.latest_revision) {
            top.append(createBadge("Latest", "success"));
          }
          if (rev.deleted) {
            top.append(createBadge("Deleted", "danger"));
          }
          info.append(
            top,
            createEl(
              "div",
              "row-subtext",
              rev.deleted
                ? `Deleted ${formatTimestamp(rev.deleted_at)}`
                : `Created ${formatTimestamp(rev.created_at)}`,
            ),
          );
          const actions = createEl("div", "object-actions");
          if (!rev.deleted && rev.url) {
            const openRev = createExternalLink(rev.url, "Open", "btn btn-ghost btn-sm", iconOpen);
            if (openRev) {
              actions.append(openRev);
            }
          }
          if (!rev.deleted && rev.diff_url) {
            const openDiff = createExternalLink(
              rev.diff_url,
              "Diff",
              "btn btn-ghost btn-sm",
              iconOpen,
            );
            if (openDiff) {
              actions.append(openDiff);
            }
          }
          li.append(info, actions);
          revList.append(li);
        }
        revCard.append(revList);
        body.append(revCard);
      }

      // Protection card
      const protCard = createEl("div", "subcard");
      protCard.append(createEl("h3", "subcard-title", "Purge protection"));
      if (ins.protected) {
        protCard.append(
          createEl(
            "p",
            "muted-copy",
            `Protected${ins.protected_at ? ` since ${formatTimestamp(ins.protected_at)}` : ""}.${ins.protect_reason ? ` Reason: ${ins.protect_reason}` : ""}`,
          ),
        );
        protCard.append(
          createButton({
            className: "btn btn-secondary btn-sm",
            icon: iconUnprotect,
            label: inspectionState.protectBusy ? "Updating…" : "Unprotect",
            disabled: inspectionState.protectBusy,
            onClick: () => {
              void toggleProtection(false, "");
            },
          }),
        );
      } else {
        const protForm = createEl("form", "inline-form");
        const reasonInput = document.createElement("input");
        reasonInput.type = "text";
        reasonInput.className = "input";
        reasonInput.maxLength = 256;
        reasonInput.placeholder = "Optional protection reason (<= 256 chars)";
        reasonInput.disabled = inspectionState.protectBusy;
        protForm.append(
          reasonInput,
          createButton({
            type: "submit",
            className: "btn btn-secondary btn-sm",
            icon: iconProtect,
            label: inspectionState.protectBusy ? "Protecting…" : "Protect",
            disabled: inspectionState.protectBusy,
          }),
        );
        protForm.addEventListener("submit", (event) => {
          event.preventDefault();
          void toggleProtection(true, reasonInput.value);
        });
        protCard.append(protForm);
      }
      body.append(protCard);

      // Objects list
      const objectsCard = createEl("div", "subcard");
      objectsCard.append(createEl("h3", "subcard-title", "Objects"));
      const objectsList = createEl("ul", "object-list");

      const entries: {
        obj: InspectedObject;
        downloadReq: Parameters<AirplanAPIClient["getUpload"]>[0];
      }[] = [];
      if (ins.page) {
        entries.push({ obj: ins.page, downloadReq: { url_or_key: dirKey } });
      }
      if (ins.source) {
        entries.push({ obj: ins.source, downloadReq: { url_or_key: dirKey, source: true } });
      }
      if (ins.diff) {
        entries.push({ obj: ins.diff, downloadReq: { url_or_key: dirKey, diff: true } });
      }
      for (const page of ins.pages ?? []) {
        entries.push({
          obj: page.page,
          downloadReq: { url_or_key: dirKey, page: page.path },
        });
        if (page.source) {
          entries.push({
            obj: page.source,
            downloadReq: { url_or_key: dirKey, page: page.path, source: true },
          });
        }
      }
      for (const asset of ins.assets ?? []) {
        entries.push({
          obj: asset,
          downloadReq: { url_or_key: dirKey, asset: asset.name },
        });
      }
      for (const file of ins.files) {
        entries.push({
          obj: file,
          downloadReq: { url_or_key: file.key },
        });
      }

      if (entries.length === 0) {
        objectsCard.append(createEl("p", "muted-copy", "No declared objects."));
      } else {
        for (const entry of entries) {
          objectsList.append(renderInspectedObjectItem(entry.obj, entry.downloadReq));
        }
        objectsCard.append(objectsList);
      }
      body.append(objectsCard);

      // Delete action in drawer
      const dangerCard = createEl("div", "subcard subcard--danger");
      dangerCard.append(
        createEl("h3", "subcard-title", "Delete upload"),
        createEl(
          "p",
          "muted-copy",
          "Permanently remove all objects and append a manifest tombstone.",
        ),
        createButton({
          className: "btn btn-danger btn-sm",
          icon: iconDelete,
          label: "Delete upload",
          onClick: () => {
            openDeleteDialog({
              target: dirKey,
              label: ins.title || inspectionState.targetItem?.title || ins.id,
              isProtected: Boolean(ins.protected),
              protectReason: ins.protect_reason,
            });
          },
        }),
      );
      body.append(dangerCard);
    }

    drawer.append(body);
    overlay.append(drawer);
    return overlay;
  }

  function renderInspectedObjectItem(
    obj: InspectedObject,
    downloadReq: Parameters<AirplanAPIClient["getUpload"]>[0],
  ): HTMLLIElement {
    const li = createEl("li", "object-item");
    const info = createEl("div", "object-info");
    const topLine = createEl("div", "object-name-row");
    topLine.append(
      createBadge(obj.role, "neutral"),
      createEl("span", "mono", obj.name),
      createBadge(obj.exists ? "Exists" : "Missing", obj.exists ? "success" : "danger"),
    );
    info.append(
      topLine,
      createEl(
        "div",
        "row-subtext mono",
        `${obj.key} · ${formatBytes(obj.bytes)}${obj.expected_known ? ` (expected ${formatBytes(obj.expected_bytes)})` : ""}`,
      ),
    );
    const actions = createEl("div", "object-actions");
    const ext = createExternalLink(obj.url, "Open", "btn btn-ghost btn-sm", iconOpen);
    if (ext) {
      actions.append(ext);
    }
    if (obj.exists) {
      const dlId = `obj:${obj.key}`;
      actions.append(
        createButton({
          className: "btn btn-ghost btn-sm",
          icon: iconDownload,
          label: inspectionState.downloadingKey === dlId ? "Saving…" : "Get",
          disabled: inspectionState.downloadingKey !== null,
          onClick: () => {
            void runDownload(dlId, downloadReq);
          },
        }),
      );
    }
    li.append(info, actions);
    return li;
  }

  function renderDeleteDialog(): HTMLElement {
    const target = deleteTarget!;
    const backdrop = createEl("div", "modal-backdrop");
    backdrop.addEventListener("click", (event) => {
      if (event.target === backdrop && !deleteBusy) {
        deleteTarget = null;
        render();
      }
    });

    const dialog = createEl("div", "card modal-dialog");
    dialog.setAttribute("role", "alertdialog");
    dialog.setAttribute("aria-modal", "true");
    dialog.setAttribute("aria-label", "Confirm upload deletion");

    dialog.append(
      createEl("h2", "modal-title", "Delete upload?"),
      createEl(
        "p",
        "muted-copy",
        `This permanently deletes "${target.label}" (${target.target}) from storage and records a manifest tombstone.`,
      ),
    );

    if (target.isProtected) {
      dialog.append(
        createAlert(
          "warning",
          `This upload is purge-protected.${target.protectReason ? ` Reason: ${target.protectReason}` : ""} Confirm force deletion below to remove it.`,
          iconShield,
        ),
      );
      const forceWrap = createEl("label", "checkbox-label");
      const forceBox = document.createElement("input");
      forceBox.type = "checkbox";
      forceBox.checked = deleteForceChecked;
      forceBox.disabled = deleteBusy;
      forceBox.addEventListener("change", () => {
        deleteForceChecked = forceBox.checked;
        render();
      });
      forceWrap.append(forceBox, createEl("span", undefined, "Force delete this protected upload"));
      dialog.append(forceWrap);
    }

    if (deleteError) {
      dialog.append(createAlert("danger", deleteError, iconWarning));
    }

    const actions = createEl("div", "modal-actions");
    actions.append(
      createButton({
        className: "btn btn-secondary",
        label: "Cancel",
        disabled: deleteBusy,
        onClick: () => {
          deleteTarget = null;
          render();
        },
      }),
      createButton({
        className: "btn btn-danger",
        icon: iconDelete,
        label: deleteBusy ? "Deleting…" : "Delete permanently",
        disabled: deleteBusy || (target.isProtected && !deleteForceChecked),
        onClick: () => {
          void confirmDelete();
        },
      }),
    );
    dialog.append(actions);
    backdrop.append(dialog);
    return backdrop;
  }

  function renderPublishTab(): HTMLElement {
    const section = createEl("section", "view-section");
    const header = createEl("div", "section-header");
    header.append(createEl("h1", "section-title", "Publish"));

    const kindToggle = createEl("div", "mode-toggle");
    kindToggle.setAttribute("role", "group");
    kindToggle.setAttribute("aria-label", "Publish kind");
    for (const kind of [
      { id: "document" as const, label: "Document" },
      { id: "collection" as const, label: "Collection" },
    ]) {
      const active = publishKind === kind.id;
      const btn = createButton({
        className: active ? "active" : undefined,
        label: kind.label,
        disabled: publishBusy,
        onClick: () => {
          if (publishBusy) {
            return;
          }
          publishKind = kind.id;
          publishError = "";
          render();
        },
      });
      btn.setAttribute("aria-pressed", String(active));
      kindToggle.append(btn);
    }
    header.append(kindToggle);
    section.append(header);

    if (publishError) {
      section.append(createAlert("danger", publishError, iconWarning));
    }
    if (publishResult) {
      section.append(renderPublishResultBanner(publishResult));
    }

    if (publishKind === "document") {
      section.append(renderDocumentPublishCard());
    } else {
      section.append(renderCollectionPublishCard());
    }
    return section;
  }

  function renderPublishResultBanner(res: UploadResult): HTMLElement {
    const box = createEl("div", "card result-banner");
    const top = createEl("div", "result-banner-top");
    top.append(
      createEl("strong", undefined, `Published ${res.kind}: ${res.title || res.slug || res.id}`),
      createBadge(formatBytes(res.bytes), "success"),
    );
    box.append(top);

    const urlLine = createEl("div", "result-url-row");
    const safeUrl = safeExternalURL(res.url);
    if (safeUrl) {
      const link = createExternalLink(safeUrl, safeUrl, "inline-link mono");
      if (link) {
        urlLine.append(link);
      }
      urlLine.append(createCopyButton(() => safeUrl, "Copy URL"));
    } else {
      urlLine.append(createEl("span", "mono", res.url));
    }
    box.append(urlLine);

    if (res.warnings.length > 0) {
      box.append(createAlert("warning", res.warnings.join(" | "), iconWarning));
    }
    return box;
  }

  function renderDocumentPublishCard(): HTMLElement {
    const card = createEl("div", "card form-card");
    const sourceToggle = createEl("div", "mode-toggle");
    sourceToggle.setAttribute("role", "group");
    sourceToggle.setAttribute("aria-label", "Document input method");
    for (const mode of [
      { id: "write" as const, label: "Write / Paste" },
      { id: "file" as const, label: "Upload File" },
    ]) {
      const active = documentInputMode === mode.id;
      const btn = createButton({
        className: active ? "active" : undefined,
        label: mode.label,
        disabled: publishBusy,
        onClick: () => {
          if (publishBusy) {
            return;
          }
          documentInputMode = mode.id;
          render();
        },
      });
      btn.setAttribute("aria-pressed", String(active));
      sourceToggle.append(btn);
    }

    const form = createEl("form", "stack-form");
    form.append(sourceToggle);

    if (documentInputMode === "write") {
      const row = createEl("div", "form-row-2");
      const nameField = createEl("label", "field");
      nameField.append(createEl("span", "field-label", "Filename"));
      const nameInput = document.createElement("input");
      nameInput.type = "text";
      nameInput.className = "input";
      nameInput.value = docFilename;
      nameInput.placeholder = "plan.md";
      nameInput.disabled = publishBusy;
      nameInput.addEventListener("input", () => {
        docFilename = nameInput.value;
      });
      nameField.append(nameInput);

      const fmtField = createEl("label", "field");
      fmtField.append(createEl("span", "field-label", "Format"));
      const fmtSelect = document.createElement("select");
      fmtSelect.className = "select";
      for (const opt of [
        { value: "", label: "Auto-detect from filename" },
        { value: "md", label: "Markdown (md)" },
        { value: "html", label: "HTML (html)" },
        { value: "txt", label: "Text / Code (txt)" },
      ]) {
        const option = document.createElement("option");
        option.value = opt.value;
        option.textContent = opt.label;
        fmtSelect.append(option);
      }
      fmtSelect.value = docFormat;
      fmtSelect.disabled = publishBusy;
      fmtSelect.addEventListener("change", () => {
        docFormat = fmtSelect.value as "" | DocumentFormat;
      });
      fmtField.append(fmtSelect);
      row.append(nameField, fmtField);
      form.append(row);

      const contentField = createEl("label", "field");
      contentField.append(createEl("span", "field-label", "Content"));
      const textarea = document.createElement("textarea");
      textarea.className = "textarea mono";
      textarea.rows = 12;
      textarea.placeholder = "# Plan\n\nWrite or paste Markdown, HTML, or source text…";
      textarea.value = docContent;
      textarea.disabled = publishBusy;
      textarea.addEventListener("input", () => {
        docContent = textarea.value;
      });
      contentField.append(textarea);
      form.append(contentField);
    } else {
      const dropzone = createEl("div", publishBusy ? "dropzone is-disabled" : "dropzone");
      const fileInput = document.createElement("input");
      fileInput.type = "file";
      fileInput.className = "dropzone-input";
      fileInput.disabled = publishBusy;
      fileInput.addEventListener("change", () => {
        if (publishBusy) {
          return;
        }
        docFile = fileInput.files?.[0] ?? null;
        render();
      });
      dropzone.addEventListener("dragover", (event) => {
        event.preventDefault();
        if (publishBusy) {
          return;
        }
        dropzone.classList.add("is-dragover");
      });
      dropzone.addEventListener("dragleave", () => {
        dropzone.classList.remove("is-dragover");
      });
      dropzone.addEventListener("drop", (event) => {
        event.preventDefault();
        dropzone.classList.remove("is-dragover");
        if (publishBusy) {
          return;
        }
        const dropped = event.dataTransfer?.files?.[0];
        if (dropped) {
          docFile = dropped;
          render();
        }
      });

      const promptLabel = createEl("div", "dropzone-copy");
      promptLabel.append(createIcon(iconUpload));
      if (docFile) {
        promptLabel.append(
          createEl("span", "mono", `${docFile.name} (${formatBytes(docFile.size)})`),
        );
      } else {
        promptLabel.append(
          createEl("span", undefined, "Drop a document file here or click to choose"),
        );
      }
      if (capabilities) {
        promptLabel.append(
          createEl(
            "span",
            "row-subtext",
            `Max document size: ${formatBytes(capabilities.limits.document_bytes)}`,
          ),
        );
      }
      dropzone.append(fileInput, promptLabel);
      form.append(dropzone);
    }

    const metaRow1 = createEl("div", "form-row-2");
    metaRow1.append(
      createTextField(
        "Title (optional)",
        docTitle,
        "Custom page title",
        (val) => {
          docTitle = val;
        },
        "text",
        publishBusy,
      ),
      createTextField(
        "Slug (optional)",
        docSlug,
        "e.g. migration-plan",
        (val) => {
          docSlug = val;
        },
        "text",
        publishBusy,
      ),
    );
    const metaRow2 = createEl("div", "form-row-2");
    metaRow2.append(
      createTextField(
        "Language (optional)",
        docLang,
        "e.g. go, ts, python",
        (val) => {
          docLang = val;
        },
        "text",
        publishBusy,
      ),
      createTextField(
        "Repository URL (optional)",
        docRepoURL,
        "https://github.com/owner/repo",
        (val) => {
          docRepoURL = val;
        },
        "url",
        publishBusy,
      ),
    );
    form.append(metaRow1, metaRow2);

    const actions = createEl("div", "form-actions");
    actions.append(
      createButton({
        type: "submit",
        className: "btn btn-primary",
        icon: iconUpload,
        label: publishBusy ? "Publishing…" : "Publish document",
        disabled: publishBusy,
      }),
    );
    form.append(actions);

    form.addEventListener("submit", (event) => {
      event.preventDefault();
      void submitDocumentUpload();
    });

    card.append(form);
    return card;
  }

  function renderCollectionPublishCard(): HTMLElement {
    const card = createEl("div", "card form-card");
    const form = createEl("form", "stack-form");

    const dropzone = createEl("div", publishBusy ? "dropzone is-disabled" : "dropzone");
    const fileInput = document.createElement("input");
    fileInput.type = "file";
    fileInput.multiple = true;
    fileInput.className = "dropzone-input";
    fileInput.disabled = publishBusy;

    const addFiles = (list: FileList | null | undefined) => {
      if (publishBusy || !list || list.length === 0) {
        return;
      }
      const existing = new Set(collectionFiles.map((f) => sanitizeDownloadFilename(f.name)));
      const next = [...collectionFiles];
      for (let i = 0; i < list.length; i += 1) {
        const f = list[i];
        const safe = sanitizeDownloadFilename(f.name);
        if (!existing.has(safe)) {
          existing.add(safe);
          next.push(f);
        }
      }
      collectionFiles = next;
      render();
    };

    fileInput.addEventListener("change", () => addFiles(fileInput.files));
    dropzone.addEventListener("dragover", (event) => {
      event.preventDefault();
      if (publishBusy) {
        return;
      }
      dropzone.classList.add("is-dragover");
    });
    dropzone.addEventListener("dragleave", () => {
      dropzone.classList.remove("is-dragover");
    });
    dropzone.addEventListener("drop", (event) => {
      event.preventDefault();
      dropzone.classList.remove("is-dragover");
      addFiles(event.dataTransfer?.files);
    });

    const promptLabel = createEl("div", "dropzone-copy");
    promptLabel.append(createIcon(iconUpload));
    promptLabel.append(
      createEl("span", undefined, "Drop collection files here or click to select multiple files"),
    );
    if (capabilities) {
      promptLabel.append(
        createEl(
          "span",
          "row-subtext",
          `Per file max ${formatBytes(capabilities.limits.collection_file_bytes)} · Total max ${formatBytes(capabilities.limits.collection_total_bytes)}`,
        ),
      );
    }
    dropzone.append(fileInput, promptLabel);
    form.append(dropzone);

    if (collectionFiles.length > 0) {
      const totalBytes = collectionFiles.reduce((sum, file) => sum + file.size, 0);
      const listCard = createEl("div", "subcard");
      const listTop = createEl("div", "section-header");
      listTop.append(
        createEl(
          "span",
          "muted-copy",
          `${collectionFiles.length} file${collectionFiles.length === 1 ? "" : "s"} · ${formatBytes(totalBytes)}`,
        ),
        createButton({
          className: "btn btn-ghost btn-sm",
          label: "Clear all",
          disabled: publishBusy,
          onClick: () => {
            if (publishBusy) {
              return;
            }
            collectionFiles = [];
            render();
          },
        }),
      );
      listCard.append(listTop);

      const ul = createEl("ul", "object-list");
      collectionFiles.forEach((file, idx) => {
        const li = createEl("li", "object-item");
        const exceedsFile =
          capabilities !== null && file.size > capabilities.limits.collection_file_bytes;
        const left = createEl("div", "object-info");
        left.append(
          createEl("span", "mono", sanitizeDownloadFilename(file.name)),
          createEl("span", "row-subtext", formatBytes(file.size)),
        );
        if (exceedsFile) {
          left.append(createBadge("Exceeds limit", "danger"));
        }
        li.append(
          left,
          createButton({
            className: "btn btn-ghost btn-sm",
            icon: iconClose,
            ariaLabel: `Remove ${file.name}`,
            disabled: publishBusy,
            onClick: () => {
              if (publishBusy) {
                return;
              }
              collectionFiles = collectionFiles.filter((_, i) => i !== idx);
              render();
            },
          }),
        );
        ul.append(li);
      });
      listCard.append(ul);
      form.append(listCard);
    }

    const metaRow = createEl("div", "form-row-2");
    metaRow.append(
      createTextField(
        "Title (optional)",
        collectionTitle,
        "Collection overview title",
        (val) => {
          collectionTitle = val;
        },
        "text",
        publishBusy,
      ),
      createTextField(
        "Repository URL (optional)",
        collectionRepoURL,
        "https://github.com/owner/repo",
        (val) => {
          collectionRepoURL = val;
        },
        "url",
        publishBusy,
      ),
    );
    form.append(metaRow);

    const actions = createEl("div", "form-actions");
    actions.append(
      createButton({
        type: "submit",
        className: "btn btn-primary",
        icon: iconUpload,
        label: publishBusy ? "Publishing…" : "Publish collection",
        disabled: publishBusy,
      }),
    );
    form.append(actions);

    form.addEventListener("submit", (event) => {
      event.preventDefault();
      void submitCollectionUpload();
    });

    card.append(form);
    return card;
  }

  function renderMaintenanceTab(): HTMLElement {
    const section = createEl("section", "view-section");
    section.append(createEl("h1", "section-title", "Maintenance"));
    section.append(renderSyncCard(), renderPurgeCard());
    return section;
  }

  function renderSyncCard(): HTMLElement {
    const card = createEl("div", "card");
    card.append(
      createEl("h2", "card-title", "Manifest sync"),
      createEl(
        "p",
        "muted-copy",
        "Reconcile remote storage ownership markers into the server manifest.",
      ),
    );

    const form = createEl("form", "stack-form");
    const checks = createEl("div", "checkbox-row");

    const dryLabel = createEl("label", "checkbox-label");
    const dryBox = document.createElement("input");
    dryBox.type = "checkbox";
    dryBox.checked = syncDryRun;
    dryBox.disabled = syncBusy;
    dryBox.addEventListener("change", () => {
      syncDryRun = dryBox.checked;
    });
    dryLabel.append(dryBox, createEl("span", undefined, "Dry run (no manifest writes)"));

    const pruneLabel = createEl("label", "checkbox-label");
    const pruneBox = document.createElement("input");
    pruneBox.type = "checkbox";
    pruneBox.checked = syncPrune;
    pruneBox.disabled = syncBusy;
    pruneBox.addEventListener("change", () => {
      syncPrune = pruneBox.checked;
    });
    pruneLabel.append(
      pruneBox,
      createEl("span", undefined, "Prune missing (tombstone absent uploads)"),
    );

    checks.append(dryLabel, pruneLabel);
    form.append(checks);
    form.append(createEl("div", "form-actions"));
    const actionsRow = form.lastElementChild as HTMLElement;
    actionsRow.append(
      createButton({
        type: "submit",
        className: "btn btn-primary",
        icon: iconSync,
        label: syncBusy ? "Running sync…" : "Run sync",
        disabled: syncBusy,
      }),
    );

    form.addEventListener("submit", (event) => {
      event.preventDefault();
      void runSync();
    });
    card.append(form);

    if (syncError) {
      card.append(createAlert("danger", syncError, iconWarning));
    }
    if (syncResult) {
      const summary = createEl("div", "subcard");
      const stats = createEl("dl", "kv-grid");
      const pairs: [string, string][] = [
        ["Added", String(syncResult.added_records.length)],
        ["Enriched", String(syncResult.enriched_records.length)],
        ["Tombstones", String(syncResult.tombstone_records.length)],
        ["Protection updates", String(syncResult.protection_records.length)],
        ["Unchanged", String(syncResult.unchanged)],
        ["Deferred", String(syncResult.deferred)],
        ["Incomplete", String(syncResult.incomplete)],
        ["Invalid", String(syncResult.invalid)],
        ["Retained", String(syncResult.retained)],
        ["Failures", String(syncResult.failures.length)],
      ];
      for (const [label, value] of pairs) {
        stats.append(createEl("dt", undefined, label), createEl("dd", "mono", value));
      }
      summary.append(stats);
      if (syncResult.warnings.length > 0) {
        summary.append(createAlert("warning", syncResult.warnings.join(" | "), iconWarning));
      }
      if (syncResult.failures.length > 0) {
        const failList = createEl("ul", "object-list");
        for (const failure of syncResult.failures) {
          const li = createEl("li", "object-item");
          li.append(
            createEl("span", "mono", `${failure.operation}: ${failure.marker_key}`),
            createEl("span", "muted-copy", failure.error),
          );
          failList.append(li);
        }
        summary.append(failList);
      }
      card.append(summary);
    }
    return card;
  }

  function renderPurgeCard(): HTMLElement {
    const card = createEl("div", "card");
    card.append(
      createEl("h2", "card-title", "Two-phase purge"),
      createEl(
        "p",
        "muted-copy",
        "Preview eligible uploads before confirming deletion by explicit upload ID.",
      ),
    );

    const form = createEl("form", "stack-form");
    const row = createEl("div", "form-row-3");

    const srcField = createEl("label", "field");
    srcField.append(createEl("span", "field-label", "Source"));
    const srcSelect = document.createElement("select");
    srcSelect.id = "purge-source";
    srcSelect.className = "select";
    srcSelect.disabled = purgeState.executeBusy;
    for (const opt of [
      { value: "manifest", label: "Manifest" },
      { value: "storage", label: "Storage" },
    ]) {
      const option = document.createElement("option");
      option.value = opt.value;
      option.textContent = opt.label;
      srcSelect.append(option);
    }
    srcSelect.value = purgeState.source;
    srcSelect.addEventListener("change", () => {
      purgeState.source = srcSelect.value as "manifest" | "storage";
      if (invalidatePurgePreview(purgeState)) {
        renderPreservingFocus(srcSelect);
      }
    });
    srcField.append(srcSelect);

    const beforeField = createEl("label", "field");
    beforeField.append(createEl("span", "field-label", "Created before (local time / RFC 3339)"));
    const beforeInput = document.createElement("input");
    beforeInput.id = "purge-created-before";
    beforeInput.type = "datetime-local";
    beforeInput.className = "input";
    beforeInput.value = purgeState.createdBefore;
    beforeInput.disabled = purgeState.executeBusy;
    beforeInput.addEventListener("input", () => {
      purgeState.createdBefore = beforeInput.value;
      if (invalidatePurgePreview(purgeState)) {
        renderPreservingFocus(beforeInput);
      }
    });
    beforeField.append(beforeInput);

    const slugField = createTextField(
      "Slug glob filter (optional)",
      purgeState.slug,
      "e.g. draft-*",
      (val, inputEl) => {
        purgeState.slug = val;
        if (invalidatePurgePreview(purgeState)) {
          renderPreservingFocus(inputEl);
        }
      },
      "text",
      purgeState.executeBusy,
      "purge-slug",
    );

    row.append(srcField, beforeField, slugField);
    form.append(row);

    const checks = createEl("div", "checkbox-row");
    const allLabel = createEl("label", "checkbox-label");
    const allBox = document.createElement("input");
    allBox.id = "purge-all";
    allBox.type = "checkbox";
    allBox.checked = purgeState.all;
    allBox.disabled = purgeState.executeBusy;
    allBox.addEventListener("change", () => {
      purgeState.all = allBox.checked;
      if (invalidatePurgePreview(purgeState)) {
        renderPreservingFocus(allBox);
      }
    });
    allLabel.append(allBox, createEl("span", undefined, "All uploads"));

    const versionedLabel = createEl("label", "checkbox-label");
    const versionedBox = document.createElement("input");
    versionedBox.id = "purge-include-versioned";
    versionedBox.type = "checkbox";
    versionedBox.checked = purgeState.includeVersioned;
    versionedBox.disabled = purgeState.executeBusy;
    versionedBox.addEventListener("change", () => {
      purgeState.includeVersioned = versionedBox.checked;
      if (invalidatePurgePreview(purgeState)) {
        renderPreservingFocus(versionedBox);
      }
    });
    versionedLabel.append(versionedBox, createEl("span", undefined, "Include versioned"));

    checks.append(allLabel, versionedLabel);
    form.append(checks);

    const actions = createEl("div", "form-actions");
    actions.append(
      createButton({
        type: "submit",
        className: "btn btn-secondary",
        icon: iconSearch,
        label: purgeState.previewBusy ? "Previewing…" : "Preview purge",
        disabled: purgeState.previewBusy || purgeState.executeBusy,
      }),
    );
    form.append(actions);

    form.addEventListener("submit", (event) => {
      event.preventDefault();
      void runPurgePreview();
    });
    card.append(form);

    if (purgeState.error) {
      card.append(createAlert("danger", purgeState.error, iconWarning));
    }

    if (purgeState.reviewed) {
      card.append(renderPurgePreviewResults(purgeState.reviewed));
    }
    if (purgeState.result) {
      card.append(renderPurgeExecutionResults(purgeState.result));
    }
    return card;
  }

  function renderPurgePreviewResults(reviewed: ReviewedPurgeSnapshot): HTMLElement {
    const preview = reviewed.preview;
    const controlsBusy = purgeState.previewBusy || purgeState.executeBusy;
    const box = createEl("div", "subcard");
    const countsRow = createEl("div", "badge-row");
    countsRow.append(
      createBadge(`${preview.candidates.length} eligible`, "info"),
      createBadge(`${preview.protected.length} protected skipped`, "success"),
      createBadge(`${preview.versioned.length} versioned skipped`, "neutral"),
      createBadge(`${preview.invalid} invalid`, preview.invalid > 0 ? "warning" : "neutral"),
    );
    box.append(countsRow);

    if (preview.warnings.length > 0) {
      box.append(createAlert("warning", preview.warnings.join(" | "), iconWarning));
    }

    if (preview.candidates.length === 0) {
      box.append(createEl("p", "muted-copy", "No eligible purge candidates matched."));
      return box;
    }

    const selectActions = createEl("div", "section-actions");
    selectActions.append(
      createButton({
        className: "btn btn-ghost btn-sm",
        label: "Select all",
        disabled: controlsBusy,
        onClick: () => {
          selectAllPurgeCandidates(purgeState);
          render();
        },
      }),
      createButton({
        className: "btn btn-ghost btn-sm",
        label: "Clear selection",
        disabled: controlsBusy,
        onClick: () => {
          clearPurgeCandidates(purgeState);
          render();
        },
      }),
    );
    box.append(selectActions);

    const list = createEl("ul", "object-list");
    for (const candidate of preview.candidates) {
      const li = createEl("li", "object-item");
      const label = createEl("label", "checkbox-label");
      const cb = document.createElement("input");
      cb.type = "checkbox";
      cb.checked = reviewed.selectedIDs.has(candidate.upload_id);
      cb.disabled = controlsBusy;
      cb.addEventListener("change", () => {
        togglePurgeCandidate(purgeState, candidate.upload_id, cb.checked);
        render();
      });

      const title =
        candidate.record.title ||
        candidate.record.slug ||
        candidate.record.key ||
        candidate.upload_id;
      const meta = `${candidate.upload_id} · ${formatTimestamp(candidate.record.time)} · ${formatBytes(candidate.record.total_bytes ?? candidate.record.bytes)}`;
      const copy = createEl("div", "object-info");
      copy.append(createEl("span", undefined, title), createEl("span", "row-subtext mono", meta));
      label.append(cb, copy);
      li.append(label);
      list.append(li);
    }
    box.append(list);

    const pending = purgeState.pendingConfirm;
    const selectedCount = reviewed.selectedIDs.size;
    if (!pending) {
      box.append(
        createButton({
          className: "btn btn-danger",
          icon: iconDelete,
          label: `Purge selected (${selectedCount})`,
          disabled: selectedCount === 0 || controlsBusy,
          onClick: () => {
            if (stagePurgeConfirmation(purgeState)) {
              render();
            }
          },
        }),
      );
    } else {
      const confirmCount = pending.uploadIDs.length;
      const confirmBox = createEl("div", "subcard subcard--danger");
      confirmBox.append(
        createEl(
          "p",
          undefined,
          `Permanently delete ${confirmCount} selected upload${confirmCount === 1 ? "" : "s"}${pending.includeVersioned ? " (including versioned uploads)" : ""}? This cannot be undone.`,
        ),
      );
      const btns = createEl("div", "modal-actions");
      btns.append(
        createButton({
          className: "btn btn-secondary btn-sm",
          label: "Cancel",
          disabled: purgeState.executeBusy,
          onClick: () => {
            invalidatePurgeConfirmation(purgeState);
            render();
          },
        }),
        createButton({
          className: "btn btn-danger btn-sm",
          icon: iconDelete,
          label: purgeState.executeBusy ? "Purging…" : `Confirm purge (${confirmCount})`,
          disabled: controlsBusy || confirmCount === 0,
          onClick: () => {
            void runPurgeExecute();
          },
        }),
      );
      confirmBox.append(btns);
      box.append(confirmBox);
    }

    return box;
  }

  function renderPurgeExecutionResults(res: PurgeResult): HTMLElement {
    const box = createEl("div", "subcard");
    box.append(createEl("h3", "subcard-title", "Purge results"));
    const ul = createEl("ul", "object-list");
    for (const item of res.items) {
      const li = createEl("li", "object-item");
      const statusBadge = item.deleted
        ? createBadge("Deleted", "success")
        : item.protected
          ? createBadge("Protected skipped", "warning")
          : item.versioned
            ? createBadge("Versioned skipped", "neutral")
            : createBadge("Failed", "danger");
      li.append(createEl("span", "mono", item.upload_id), statusBadge);
      if (item.error) {
        li.append(createEl("span", "muted-copy", item.error));
      }
      ul.append(li);
    }
    box.append(ul);
    return box;
  }

  function renderConnectTab(): HTMLElement {
    const section = createEl("section", "view-section");
    section.append(createEl("h1", "section-title", "Connect"));

    const origin = window.location.origin;

    if (capabilities) {
      const capsCard = createEl("div", "card");
      capsCard.append(createEl("h2", "card-title", "Server capabilities & limits"));
      const dl = createEl("dl", "kv-grid");
      const pairs: [string, string][] = [
        ["Server version", capabilities.server_version],
        ["API version", capabilities.api_version],
        ["Upload formats", capabilities.upload_formats.join(", ")],
        ["Marker versions", capabilities.marker_versions.join(", ")],
        ["Document limit", formatBytes(capabilities.limits.document_bytes)],
        ["Collection file limit", formatBytes(capabilities.limits.collection_file_bytes)],
        ["Collection total limit", formatBytes(capabilities.limits.collection_total_bytes)],
      ];
      if (capabilities.document_bundle) {
        const b = capabilities.document_bundle;
        pairs.push(
          ["Max items per upload", String(b.max_items)],
          ["Max total page bytes", formatBytes(b.max_total_page_bytes)],
          ["Max generated page bytes", formatBytes(b.max_generated_page_bytes)],
          ["Max asset bytes", formatBytes(b.max_asset_bytes)],
          ["Max total asset bytes", formatBytes(b.max_total_asset_bytes)],
          ["Max metadata bytes", formatBytes(b.max_metadata_bytes)],
          ["Max request bytes", formatBytes(b.max_request_bytes)],
        );
      }
      for (const [k, v] of pairs) {
        dl.append(createEl("dt", undefined, k), createEl("dd", "mono", v));
      }
      capsCard.append(dl);
      section.append(capsCard);
    }

    // CLI Config card
    const cliSnippet = buildCLIConfigSnippet(origin);
    const cliCard = createEl("div", "card");
    const cliTop = createEl("div", "section-header");
    cliTop.append(
      createEl("h2", "card-title", "CLI configuration"),
      createCopyButton(() => cliSnippet, "Copy TOML", "Copied", "btn btn-secondary btn-sm"),
    );
    cliCard.append(
      cliTop,
      createEl("p", "muted-copy", "Add this profile to ~/.config/airplan/config.toml:"),
    );
    const cliPre = createEl("pre", "code-block");
    cliPre.append(createEl("code", undefined, cliSnippet));
    cliCard.append(cliPre);
    section.append(cliCard);

    // MCP card
    const mcpUrl = buildMCPURL(origin);
    const mcpSnippet = buildMCPConfigSnippet(origin);
    const mcpCard = createEl("div", "card");
    const mcpTop = createEl("div", "section-header");
    mcpTop.append(
      createEl("h2", "card-title", "MCP Streamable HTTP"),
      createCopyButton(() => mcpUrl, "Copy MCP URL", "Copied", "btn btn-secondary btn-sm"),
    );
    mcpCard.append(
      mcpTop,
      createEl(
        "p",
        "muted-copy",
        "Connect remote agents using Streamable HTTP with an Authorization: Bearer <YOUR_API_TOKEN> header.",
      ),
    );
    const mcpUrlRow = createEl("div", "code-inline-row");
    mcpUrlRow.append(createIcon(iconTerminal), createEl("code", "mono", mcpUrl));
    mcpCard.append(mcpUrlRow);

    const mcpPreWrap = createEl("div", "code-header-row");
    mcpPreWrap.append(
      createEl("span", "field-label", "Example client configuration"),
      createCopyButton(() => mcpSnippet, "Copy JSON", "Copied", "btn btn-ghost btn-sm"),
    );
    const mcpPre = createEl("pre", "code-block");
    mcpPre.append(createEl("code", undefined, mcpSnippet));
    mcpCard.append(mcpPreWrap, mcpPre);
    section.append(mcpCard);

    // OpenAPI card
    const apiCard = createEl("div", "card");
    apiCard.append(
      createEl("h2", "card-title", "OpenAPI specification"),
      createEl(
        "p",
        "muted-copy",
        "Inspect the embedded OpenAPI 3.0.3 schema served by this instance.",
      ),
    );
    const schemaUrl = `${origin.replace(/\/+$/, "")}/openapi.yaml`;
    const schemaLink = createExternalLink(
      schemaUrl,
      "Open /openapi.yaml",
      "btn btn-secondary btn-sm",
      iconOpen,
    );
    if (schemaLink) {
      apiCard.append(schemaLink);
    }
    section.append(apiCard);

    return section;
  }

  function renderPreservingFocus(control: HTMLInputElement | HTMLSelectElement): void {
    const focusId = control.id;
    const isTextInput =
      control instanceof HTMLInputElement && (control.type === "text" || control.type === "url");
    const selStart = isTextInput ? control.selectionStart : null;
    const selEnd = isTextInput ? control.selectionEnd : null;
    render();
    if (!focusId) {
      return;
    }
    const restored = document.getElementById(focusId);
    if (
      (restored instanceof HTMLInputElement || restored instanceof HTMLSelectElement) &&
      !restored.disabled
    ) {
      restored.focus();
      if (
        restored instanceof HTMLInputElement &&
        isTextInput &&
        selStart !== null &&
        selEnd !== null
      ) {
        try {
          restored.setSelectionRange(selStart, selEnd);
        } catch {
          // Ignore selection errors on non-text input transitions.
        }
      }
    }
  }

  function createTextField(
    label: string,
    value: string,
    placeholder: string,
    onChange: (next: string, input: HTMLInputElement) => void,
    type: "text" | "url" = "text",
    disabled = false,
    id?: string,
  ): HTMLLabelElement {
    const field = createEl("label", "field");
    field.append(createEl("span", "field-label", label));
    const input = document.createElement("input");
    if (id) {
      input.id = id;
    }
    input.type = type;
    input.className = "input";
    input.value = value;
    input.placeholder = placeholder;
    input.disabled = disabled;
    input.addEventListener("input", () => onChange(input.value, input));
    field.append(input);
    return field;
  }

  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") {
      return;
    }
    if (deleteTarget !== null && !deleteBusy) {
      deleteTarget = null;
      render();
      return;
    }
    if (inspectionState.targetItem !== null) {
      closeInspection();
    }
  });

  void boot();
}

createApp();
