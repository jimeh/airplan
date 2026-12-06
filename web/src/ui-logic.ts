export type UploadKind = "document" | "collection";
export type DocumentFormat = "md" | "html" | "txt";
export type ManifestRecordType = "upload" | "upgrade" | "link" | "delete" | "protect" | "unprotect";
export type AuthMode = "booting" | "signed-out" | "ambient" | "token";

export interface Problem {
  type: string;
  title: string;
  status: number;
  detail?: string;
  instance?: string;
  code: string;
  request_id: string;
  protect_reason?: string;
}

export interface UploadLimits {
  document_bytes: number;
  collection_file_bytes: number;
  collection_total_bytes: number;
}

export interface DocumentBundleCapabilities {
  managed_pages: boolean;
  assets: boolean;
  canonical_revision_route: boolean;
  max_items: number;
  max_page_bytes: number;
  max_total_page_bytes: number;
  max_generated_page_bytes: number;
  max_asset_bytes: number;
  max_total_asset_bytes: number;
  max_metadata_bytes: number;
  max_request_bytes: number;
}

export interface Capabilities {
  api_version: "v1";
  server_version: string;
  operations: string[];
  upload_formats: DocumentFormat[];
  limits: UploadLimits;
  marker_versions: number[];
  document_bundle?: DocumentBundleCapabilities | null;
}

export interface ManifestRecord {
  type: ManifestRecordType;
  time: string;
  created_at?: string | null;
  key: string;
  source_key?: string;
  marker_key?: string;
  url?: string;
  bucket?: string;
  profile?: string;
  format?: string;
  kind?: UploadKind;
  slug?: string;
  title?: string;
  repository_url?: string;
  bytes?: number;
  objects?: number;
  total_bytes?: number;
  reason?: string;
  marker_version?: number;
  producer_version?: string;
  renderer_version?: number;
  revision_chain_id?: string;
  revision?: number;
  latest_revision?: number;
  protect_reason?: string;
  protected?: boolean;
  protected_at?: string | null;
}

export interface ManifestList {
  records: ManifestRecord[];
  warnings: string[];
}

export interface RemoteUpload {
  id: string;
  marker_key: string;
  kind: UploadKind;
  conflict: boolean;
  protected: boolean;
  slug?: string;
  key?: string;
  url?: string;
  keys: string[];
  objects: number;
  bytes: number;
  last_modified: string;
}

export interface StorageList {
  uploads: RemoteUpload[];
  warnings: string[];
}

export interface InspectedObject {
  name: string;
  role: "page" | "source" | "file" | "diff" | "asset";
  key: string;
  url?: string;
  exists: boolean;
  bytes: number;
  expected_bytes: number;
  expected_known: boolean;
  sha256: string;
  expected_sha256: string;
}

export interface InspectedPage {
  path: string;
  format: string;
  title?: string;
  lang: string;
  page: InspectedObject;
  source?: InspectedObject | null;
}

export interface VersionsRevision {
  number: number;
  url?: string;
  created_at?: string | null;
  diff_url?: string;
  deleted?: boolean;
  deleted_at?: string | null;
}

export interface VersionsMetadata {
  schema: "airplan-versions";
  version: 1;
  chain_id: string;
  current_revision: number;
  latest_revision: number;
  last_assigned_revision: number;
  revisions: VersionsRevision[];
}

export interface UploadInspection {
  state: "complete" | "incomplete" | "invalid";
  id: string;
  marker_key: string;
  objects: number;
  bytes: number;
  created_at?: string | null;
  format?: string;
  kind?: UploadKind;
  title?: string;
  repository_url?: string;
  marker_version?: number;
  producer_version?: string;
  renderer_version?: number;
  revision_chain_id?: string;
  revision?: number;
  latest_revision?: number;
  latest_url?: string;
  versions?: VersionsMetadata | null;
  revision_error?: string;
  page?: InspectedObject | null;
  source?: InspectedObject | null;
  diff?: InspectedObject | null;
  files: InspectedObject[];
  pages?: InspectedPage[];
  assets?: InspectedObject[];
  protected?: boolean;
  protected_at?: string | null;
  protect_reason?: string;
  warnings: string[];
  error?: string;
}

export interface FileResult {
  name: string;
  url: string;
  key: string;
  bytes: number;
  content_type: string;
}

export interface PageResult {
  path: string;
  format: string;
  title?: string;
  url: string;
  key: string;
  source_url?: string;
  source_key?: string;
  bytes: number;
  source_bytes?: number;
}

export interface AssetResult {
  path: string;
  url: string;
  key: string;
  bytes: number;
  content_type: string;
}

export interface UploadResult {
  id: string;
  kind: UploadKind;
  url: string;
  key: string;
  source_url?: string;
  source_key?: string;
  bucket: string;
  bytes: number;
  content_type: string;
  title?: string;
  created_at: string;
  marker_version: number;
  marker_key: string;
  format?: string;
  slug?: string;
  repository_url?: string;
  revision_chain_id?: string;
  revision?: number;
  latest_revision?: number;
  warnings: string[];
  files?: FileResult[];
  pages?: PageResult[];
  assets?: AssetResult[];
}

export interface TargetRequest {
  url_or_key: string;
}

export interface GetUploadRequest {
  url_or_key: string;
  source?: boolean;
  diff?: boolean;
  page?: string;
  asset?: string;
}

export interface DeleteRequest {
  url_or_key: string;
  force?: boolean;
}

export interface DeleteResult {
  id: string;
  keys: string[];
  page_key: string;
  marker_key: string;
  kind: UploadKind;
  warnings: string[];
}

export interface ProtectRequest {
  url_or_key: string;
  reason?: string;
}

export interface ProtectionResult {
  id: string;
  marker_key: string;
  sentinel_key: string;
  page_key: string;
  kind: UploadKind;
  protected: boolean;
  protected_at?: string | null;
  reason?: string;
  warnings: string[];
}

export interface SyncRequest {
  prune?: boolean;
  dry_run?: boolean;
  concurrency?: number;
}

export interface SyncFailure {
  marker_key: string;
  operation: "fetch" | "confirm_absence";
  error: string;
}

export interface SyncResult {
  added_records: ManifestRecord[];
  enriched_records: ManifestRecord[];
  tombstone_records: ManifestRecord[];
  protection_records: ManifestRecord[];
  unchanged: number;
  deferred: number;
  incomplete: number;
  invalid: number;
  retained: number;
  failures: SyncFailure[];
  warnings: string[];
  complete: boolean;
}

export interface PurgePreviewRequest {
  source: "manifest" | "storage";
  created_before?: string | null;
  slug?: string;
  all?: boolean;
  concurrency?: number;
  include_versioned?: boolean;
}

export interface PurgeCandidate {
  upload_id: string;
  record: ManifestRecord;
  inspection?: UploadInspection | null;
  warnings: string[];
}

export interface PurgePreview {
  candidates: PurgeCandidate[];
  protected: PurgeCandidate[];
  versioned: PurgeCandidate[];
  invalid: number;
  warnings: string[];
}

export interface PurgeRequest {
  upload_ids: string[];
  include_versioned?: boolean;
}

export interface PurgeItemResult {
  upload_id: string;
  deleted?: DeleteResult | null;
  protected?: boolean;
  versioned?: boolean;
  error?: string;
}

export interface PurgeResult {
  items: PurgeItemResult[];
}

export interface DocumentMetadata {
  name?: string;
  format?: DocumentFormat;
  title?: string;
  slug?: string;
  lang?: string;
  repository_url?: string;
}

export interface CollectionMetadata {
  title?: string;
  repository_url?: string;
}

export type DocumentUploadSource =
  | File
  | {
      filename: string;
      content: string;
      contentType?: string;
    };

export interface DownloadResult {
  blob: Blob;
  filename: string;
  contentType: string;
  objectKey: string;
}

export type UploadSourceView = "manifest" | "storage";
export type UploadKindFilter = "all" | "document" | "collection";
export type UploadSortOrder = "newest" | "oldest" | "size" | "title";

export interface UploadListItem {
  source: UploadSourceView;
  id: string;
  kind?: UploadKind;
  title: string;
  slug: string;
  key: string;
  markerKey: string;
  url: string;
  target: string;
  bytes: number;
  objects?: number;
  time: string;
  protected: boolean;
  protectReason?: string;
  conflict: boolean;
  format?: string;
  revisionChainID?: string;
  revision?: number;
  latestRevision?: number;
  manifestRecord?: ManifestRecord;
  remoteUpload?: RemoteUpload;
}

export interface UploadFilterOptions {
  query?: string;
  kind?: UploadKindFilter;
  protectedOnly?: boolean;
}

const MAX_SUPPORTED_MARKER_VERSION = 7;
const RANDOM_DIR_PATTERN = /^[a-z2-7]{26}$/;
const MARKER_FILENAME = ".airplan.json";
const COLLECTION_MARKER_FILENAME = ".airplan-collection.json";

function isSupportedMarkerVersion(version: number | undefined): boolean {
  return (
    version !== undefined &&
    Number.isInteger(version) &&
    version >= 1 &&
    version <= MAX_SUPPORTED_MARKER_VERSION
  );
}

function uploadDirPrefix(key: string): string {
  const segs = key.split("/");
  for (let index = segs.length - 1; index >= 0; index -= 1) {
    if (RANDOM_DIR_PATTERN.test(segs[index])) {
      return `${segs.slice(0, index + 1).join("/")}/`;
    }
  }
  return "";
}

export function uploadIDFromKey(key: string): string {
  const dirPrefix = uploadDirPrefix(key);
  if (!dirPrefix) return "";
  const trimmed = dirPrefix.slice(0, -1);
  const slash = trimmed.lastIndexOf("/");
  return slash >= 0 ? trimmed.slice(slash + 1) : trimmed;
}

export function manifestMarkerKey(rec: ManifestRecord): string {
  if (rec.marker_key) {
    return rec.marker_key;
  }
  const dirPrefix = uploadDirPrefix(rec.key);
  if (!dirPrefix) {
    return "";
  }
  if (rec.kind === "collection") {
    return `${dirPrefix}${COLLECTION_MARKER_FILENAME}`;
  }
  return `${dirPrefix}${MARKER_FILENAME}`;
}

function manifestRecordIdentity(rec: ManifestRecord): string {
  const markerKey = manifestMarkerKey(rec);
  if (
    rec.bucket &&
    markerKey &&
    (rec.type !== "upload" || isSupportedMarkerVersion(rec.marker_version))
  ) {
    return `managed\0${rec.bucket}\0${markerKey}`;
  }
  return `legacy\0${rec.key}`;
}

function manifestRevisionChainIdentity(rec: ManifestRecord): string {
  return JSON.stringify([rec.profile ?? "", rec.bucket ?? "", rec.revision_chain_id ?? ""]);
}

function manifestRecordHasAnnouncedRevision(rec: ManifestRecord): boolean {
  return (
    Boolean(rec.revision_chain_id) &&
    (rec.revision ?? 0) > 0 &&
    (rec.latest_revision ?? 0) >= (rec.revision ?? 0)
  );
}

function isNonZeroTimestamp(value: string | null | undefined): value is string {
  return Boolean(value) && value !== "0001-01-01T00:00:00Z";
}

function clearDerivedProtection(rec: ManifestRecord): void {
  delete rec.protected;
  delete rec.protected_at;
  delete rec.protect_reason;
}

/**
 * Mirrors airplan.ManifestUploads in airplan/manifest.go: chronologically
 * reduces upload, upgrade, link, delete, protect, and unprotect records.
 */
export function reduceManifestRecords(records: readonly ManifestRecord[]): ManifestRecord[] {
  interface ActiveRecord {
    record: ManifestRecord;
    order: number;
  }
  interface ProtectionState {
    at: string;
    reason: string;
  }

  const active = new Map<string, ActiveRecord>();
  const protection = new Map<string, ProtectionState>();
  const deletedRevisions = new Map<string, Set<number>>();

  for (let index = 0; index < records.length; index += 1) {
    const raw = records[index];
    switch (raw.type) {
      case "upload":
      case "upgrade":
      case "link": {
        const chainKey = manifestRevisionChainIdentity(raw);
        if ((raw.revision ?? 0) > 0 && deletedRevisions.get(chainKey)?.has(raw.revision!)) {
          continue;
        }
        const rec: ManifestRecord = { ...raw };
        clearDerivedProtection(rec);
        if ((rec.type === "upgrade" || rec.type === "link") && isNonZeroTimestamp(rec.created_at)) {
          rec.time = rec.created_at;
        }
        const identity = manifestRecordIdentity(rec);
        let order = index;
        if (rec.type === "upgrade" || rec.type === "link") {
          const previous = active.get(identity);
          if (previous) {
            order = previous.order;
          }
        }
        active.set(identity, { record: rec, order });
        break;
      }
      case "delete": {
        if (raw.revision_chain_id && (raw.revision ?? 0) > 0) {
          const chainKey = manifestRevisionChainIdentity(raw);
          let deleted = deletedRevisions.get(chainKey);
          if (!deleted) {
            deleted = new Set<number>();
            deletedRevisions.set(chainKey, deleted);
          }
          deleted.add(raw.revision!);
        }
        if (raw.marker_key && raw.bucket) {
          const identity = manifestRecordIdentity(raw);
          active.delete(identity);
          protection.delete(identity);
          break;
        }
        for (const [identity, candidate] of active.entries()) {
          if (candidate.record.key === raw.key) {
            active.delete(identity);
            protection.delete(identity);
          }
        }
        break;
      }
      case "protect": {
        protection.set(manifestRecordIdentity(raw), {
          at: raw.time,
          reason: raw.protect_reason ?? "",
        });
        break;
      }
      case "unprotect": {
        protection.delete(manifestRecordIdentity(raw));
        break;
      }
    }
  }

  const ordered = Array.from(active.values()).sort((left, right) => left.order - right.order);
  const chainLatest = new Map<string, number>();

  for (const item of ordered) {
    if (manifestRecordHasAnnouncedRevision(item.record)) {
      const chainKey = manifestRevisionChainIdentity(item.record);
      const latest = item.record.latest_revision ?? 0;
      if (latest > (chainLatest.get(chainKey) ?? 0)) {
        chainLatest.set(chainKey, latest);
      }
    }
  }

  for (const [chainKey, latestValue] of chainLatest.entries()) {
    let latest = latestValue;
    const deleted = deletedRevisions.get(chainKey);
    while (latest > 0 && deleted?.has(latest)) {
      latest -= 1;
    }
    chainLatest.set(chainKey, latest);
  }

  const uploads: ManifestRecord[] = [];
  for (const item of ordered) {
    const rec: ManifestRecord = { ...item.record };
    if (manifestRecordHasAnnouncedRevision(rec)) {
      const computedLatest = chainLatest.get(manifestRevisionChainIdentity(rec)) ?? 0;
      if (computedLatest > 0) {
        rec.latest_revision = computedLatest;
      } else {
        delete rec.latest_revision;
      }
    }
    const state = protection.get(manifestRecordIdentity(rec));
    if (state) {
      rec.protected = true;
      if (isNonZeroTimestamp(state.at)) {
        rec.protected_at = state.at;
      }
      if (state.reason) {
        rec.protect_reason = state.reason;
      }
    }
    uploads.push(rec);
  }
  return uploads;
}

export function uploadDirectoryKey(markerKey: string | undefined, fallbackTarget: string): string {
  if (markerKey) {
    const slash = markerKey.lastIndexOf("/");
    if (slash > 0) {
      return markerKey.slice(0, slash);
    }
  }
  return fallbackTarget;
}

export function keyBasename(key: string): string {
  const trimmed = key.replace(/\/+$/, "");
  const slash = trimmed.lastIndexOf("/");
  return slash >= 0 ? trimmed.slice(slash + 1) : trimmed;
}

export function manifestRecordToUploadItem(rec: ManifestRecord): UploadListItem {
  const markerKey = manifestMarkerKey(rec);
  const id = uploadIDFromKey(markerKey || rec.key) || rec.key;
  const dirKey = uploadDirectoryKey(markerKey, rec.url || rec.key);
  const kind: UploadKind | undefined =
    rec.kind ??
    (rec.marker_version === undefined || rec.marker_version === 0 ? "document" : undefined);
  const slug = kind === "collection" ? "" : (rec.slug ?? "");
  const title = rec.title || slug || keyBasename(rec.key) || id;
  return {
    source: "manifest",
    id,
    kind,
    title,
    slug,
    key: rec.key,
    markerKey,
    url: rec.url ?? "",
    target: dirKey || rec.url || rec.key,
    bytes: rec.total_bytes ?? rec.bytes ?? 0,
    objects: rec.objects,
    time: rec.time,
    protected: Boolean(rec.protected),
    protectReason: rec.protect_reason,
    conflict: false,
    format: rec.format,
    revisionChainID: rec.revision_chain_id,
    revision: rec.revision,
    latestRevision: rec.latest_revision,
    manifestRecord: rec,
  };
}

export function remoteUploadToUploadItem(upload: RemoteUpload): UploadListItem {
  const key = upload.key ?? "";
  const slug = upload.slug ?? "";
  const title = slug || (key ? keyBasename(key) : "") || upload.id;
  const dirKey = uploadDirectoryKey(upload.marker_key, upload.url || key || upload.id);
  return {
    source: "storage",
    id: upload.id,
    kind: upload.kind,
    title,
    slug,
    key,
    markerKey: upload.marker_key,
    url: upload.url ?? "",
    target: dirKey,
    bytes: upload.bytes,
    objects: upload.objects,
    time: upload.last_modified,
    protected: upload.protected,
    conflict: upload.conflict,
    remoteUpload: upload,
  };
}

export function filterUploads(
  items: readonly UploadListItem[],
  options: UploadFilterOptions,
): UploadListItem[] {
  const query = (options.query ?? "").trim().toLowerCase();
  const kind = options.kind ?? "all";
  const protectedOnly = Boolean(options.protectedOnly);

  return items.filter((item) => {
    if (kind !== "all" && item.kind !== kind) {
      return false;
    }
    if (protectedOnly && !item.protected) {
      return false;
    }
    if (!query) {
      return true;
    }
    const haystack = [item.title, item.slug, item.key, item.url, item.id, item.markerKey]
      .join("\n")
      .toLowerCase();
    return haystack.includes(query);
  });
}

function compareTimestampDesc(left: string, right: string): number {
  const leftMs = Date.parse(left);
  const rightMs = Date.parse(right);
  const validLeft = Number.isFinite(leftMs);
  const validRight = Number.isFinite(rightMs);
  if (validLeft && validRight && leftMs !== rightMs) {
    return rightMs - leftMs;
  }
  if (validLeft !== validRight) {
    return validLeft ? -1 : 1;
  }
  return right.localeCompare(left);
}

export function sortUploads(
  items: readonly UploadListItem[],
  order: UploadSortOrder,
): UploadListItem[] {
  const sorted = [...items];
  sorted.sort((left, right) => {
    switch (order) {
      case "newest": {
        const timeCmp = compareTimestampDesc(left.time, right.time);
        return timeCmp !== 0 ? timeCmp : left.markerKey.localeCompare(right.markerKey);
      }
      case "oldest": {
        const timeCmp = compareTimestampDesc(right.time, left.time);
        return timeCmp !== 0 ? timeCmp : left.markerKey.localeCompare(right.markerKey);
      }
      case "size": {
        if (right.bytes !== left.bytes) {
          return right.bytes - left.bytes;
        }
        return compareTimestampDesc(left.time, right.time);
      }
      case "title": {
        const titleCmp = left.title.localeCompare(right.title, undefined, { sensitivity: "base" });
        return titleCmp !== 0 ? titleCmp : compareTimestampDesc(left.time, right.time);
      }
    }
  });
  return sorted;
}

export function formatBytes(bytes: number | undefined | null): string {
  if (bytes === undefined || bytes === null || !Number.isFinite(bytes) || bytes < 0) {
    return "—";
  }
  if (bytes === 0) {
    return "0 B";
  }
  const units = ["B", "KiB", "MiB", "GiB", "TiB"];
  let value = bytes;
  let unitIndex = 0;
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }
  if (unitIndex === 0) {
    return `${Math.round(value)} B`;
  }
  return `${value >= 100 ? value.toFixed(0) : value >= 10 ? value.toFixed(1) : value.toFixed(2)} ${units[unitIndex]}`;
}

export function formatTimestamp(iso: string | undefined | null): string {
  if (!isNonZeroTimestamp(iso)) {
    return "—";
  }
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) {
    return iso;
  }
  const date = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())} ${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())} UTC`;
}

export function safeExternalURL(raw: string | undefined | null): string | null {
  if (!raw) {
    return null;
  }
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    return parsed.href;
  } catch {
    return null;
  }
}

export function sanitizeDownloadFilename(
  raw: string | undefined | null,
  fallback = "airplan-download",
): string {
  if (!raw) {
    return fallback;
  }
  const cleaned = Array.from(raw)
    .filter((character) => {
      const code = character.codePointAt(0) ?? 0;
      return code >= 32 && code !== 127;
    })
    .join("");
  const parts = cleaned.split(/[/\\]+/).filter(Boolean);
  const base = parts[parts.length - 1] ?? "";
  if (!base || base === "." || base === "..") {
    return fallback;
  }
  return base;
}

export function parseContentDispositionFilename(header: string | null | undefined): string | null {
  if (!header) {
    return null;
  }
  const extendedMatch = header.match(/;\s*filename\*\s*=\s*(?:UTF-8|utf-8)''([^;\r\n]+)/);
  if (extendedMatch) {
    try {
      return decodeURIComponent(extendedMatch[1].trim().replace(/^"(.*)"$/, "$1"));
    } catch {
      // Fall through to plain filename parameter.
    }
  }
  const quotedMatch = header.match(/;\s*filename\s*=\s*"((?:\\.|[^"\\])*)"/);
  if (quotedMatch) {
    return quotedMatch[1].replace(/\\(.)/g, "$1");
  }
  const bareMatch = header.match(/;\s*filename\s*=\s*([^;\r\n]+)/);
  if (bareMatch) {
    return bareMatch[1].trim();
  }
  return null;
}

export function buildCLIConfigSnippet(origin: string): string {
  const cleanOrigin = origin.replace(/\/+$/, "");
  return [
    "[profiles.server]",
    'backend = "airplan"',
    `api_url = ${JSON.stringify(cleanOrigin)}`,
    'api_token = "<YOUR_API_TOKEN>"',
  ].join("\n");
}

export function buildMCPURL(origin: string): string {
  const cleanOrigin = origin.replace(/\/+$/, "");
  return `${cleanOrigin}/mcp`;
}

export function buildMCPConfigSnippet(origin: string): string {
  return JSON.stringify(
    {
      mcpServers: {
        airplan: {
          type: "http",
          url: buildMCPURL(origin),
          headers: {
            Authorization: "Bearer <YOUR_API_TOKEN>",
          },
        },
      },
    },
    null,
    2,
  );
}

export class AirplanAPIError extends Error {
  readonly status: number;
  readonly problem?: Problem;

  constructor(message: string, status: number, problem?: Problem) {
    super(message);
    this.name = "AirplanAPIError";
    this.status = status;
    this.problem = problem;
  }
}

export function formatAPIError(error: unknown): string {
  if (error instanceof AirplanAPIError) {
    if (error.problem) {
      const parts: string[] = [];
      if (error.problem.title) {
        parts.push(error.problem.title);
      }
      if (error.problem.detail) {
        parts.push(error.problem.detail);
      }
      if (error.problem.protect_reason) {
        parts.push(`Reason: ${error.problem.protect_reason}`);
      }
      if (parts.length > 0) {
        return parts.join(" — ");
      }
      return `${error.problem.code} (HTTP ${error.status})`;
    }
    return error.message;
  }
  if (error instanceof Error) {
    return error.message;
  }
  return "Request failed";
}

function isProblem(value: unknown): value is Problem {
  if (!value || typeof value !== "object") {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.code === "string" &&
    typeof candidate.title === "string" &&
    typeof candidate.status === "number"
  );
}

export type FetchLike = (input: string | URL | Request, init?: RequestInit) => Promise<Response>;

export interface AirplanAPIClientOptions {
  baseUrl?: string;
  fetchImpl?: FetchLike;
  onUnauthorized?: () => void;
}

export class AirplanAPIClient {
  private token: string | null = null;
  private authGeneration = 0;
  private readonly baseUrl: string;
  private readonly fetchImpl: FetchLike;
  private readonly onUnauthorized?: () => void;

  constructor(options: AirplanAPIClientOptions = {}) {
    this.baseUrl = (options.baseUrl ?? "").replace(/\/+$/, "");
    this.fetchImpl = options.fetchImpl ?? ((input, init) => globalThis.fetch(input, init));
    this.onUnauthorized = options.onUnauthorized;
  }

  setToken(token: string | null): void {
    this.authGeneration += 1;
    const trimmed = token?.trim() ?? "";
    this.token = trimmed.length > 0 ? trimmed : null;
  }

  clearToken(): void {
    this.authGeneration += 1;
    this.token = null;
  }

  hasToken(): boolean {
    return this.token !== null;
  }

  private async request(
    path: string,
    init: RequestInit = {},
    accept = "application/json, application/problem+json",
    notifyUnauthorized = true,
  ): Promise<Response> {
    const requestAuthGen = this.authGeneration;
    const headers = new Headers(init.headers);
    if (!headers.has("Accept")) {
      headers.set("Accept", accept);
    }
    if (this.token !== null) {
      headers.set("Authorization", `Bearer ${this.token}`);
    }
    const response = await this.fetchImpl(`${this.baseUrl}${path}`, {
      ...init,
      headers,
      credentials: "same-origin",
    });
    if (!response.ok) {
      let problem: Problem | undefined;
      let fallbackMessage = `HTTP ${response.status}${response.statusText ? ` ${response.statusText}` : ""}`;
      const contentType = response.headers.get("Content-Type") ?? "";
      if (contentType.includes("json")) {
        try {
          const parsed: unknown = await response.json();
          if (isProblem(parsed)) {
            problem = parsed;
            fallbackMessage = parsed.detail || parsed.title || fallbackMessage;
          }
        } catch {
          // Ignore malformed error JSON and keep HTTP fallback message.
        }
      } else {
        try {
          const text = (await response.text()).trim();
          if (text) {
            fallbackMessage = text.slice(0, 200);
          }
        } catch {
          // Ignore unreadable body.
        }
      }
      if (response.status === 401 && requestAuthGen === this.authGeneration) {
        this.clearToken();
        if (notifyUnauthorized) {
          this.onUnauthorized?.();
        }
      }
      throw new AirplanAPIError(fallbackMessage, response.status, problem);
    }
    return response;
  }

  private async requestJSON<T>(
    path: string,
    init: RequestInit = {},
    notifyUnauthorized = true,
  ): Promise<T> {
    const response = await this.request(
      path,
      init,
      "application/json, application/problem+json",
      notifyUnauthorized,
    );
    return (await response.json()) as T;
  }

  private postJSON<T>(path: string, body: unknown): Promise<T> {
    return this.requestJSON<T>(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  }

  capabilities(notifyUnauthorized = true): Promise<Capabilities> {
    return this.requestJSON<Capabilities>(
      "/api/v1/capabilities",
      { method: "GET" },
      notifyUnauthorized,
    );
  }

  listManifest(): Promise<ManifestList> {
    return this.requestJSON<ManifestList>("/api/v1/uploads", { method: "GET" });
  }

  listStorage(): Promise<StorageList> {
    return this.requestJSON<StorageList>("/api/v1/storage/uploads", { method: "GET" });
  }

  inspect(urlOrKey: string): Promise<UploadInspection> {
    const payload: TargetRequest = { url_or_key: urlOrKey };
    return this.postJSON<UploadInspection>("/api/v1/uploads/inspect", payload);
  }

  async getUpload(req: GetUploadRequest): Promise<DownloadResult> {
    const response = await this.request(
      "/api/v1/uploads/get",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(req),
      },
      "application/octet-stream, application/problem+json, */*",
    );
    const blob = await response.blob();
    const contentType = response.headers.get("Content-Type") ?? "application/octet-stream";
    const objectKey = response.headers.get("X-Airplan-Object-Key") ?? "";
    const dispositionName = parseContentDispositionFilename(
      response.headers.get("Content-Disposition"),
    );
    const filename = sanitizeDownloadFilename(
      dispositionName ?? (objectKey ? keyBasename(objectKey) : undefined),
    );
    return { blob, filename, contentType, objectKey };
  }

  protect(urlOrKey: string, reason?: string): Promise<ProtectionResult> {
    const payload: ProtectRequest = { url_or_key: urlOrKey };
    if (reason && reason.length > 0) {
      payload.reason = reason;
    }
    return this.postJSON<ProtectionResult>("/api/v1/uploads/protect", payload);
  }

  unprotect(urlOrKey: string): Promise<ProtectionResult> {
    const payload: TargetRequest = { url_or_key: urlOrKey };
    return this.postJSON<ProtectionResult>("/api/v1/uploads/unprotect", payload);
  }

  deleteUpload(urlOrKey: string, force = false): Promise<DeleteResult> {
    const payload: DeleteRequest = { url_or_key: urlOrKey, force };
    return this.postJSON<DeleteResult>("/api/v1/uploads/delete", payload);
  }

  uploadDocument(
    metadata: DocumentMetadata,
    fileOrContent: DocumentUploadSource,
  ): Promise<UploadResult> {
    const parts: MultipartPart[] = [
      {
        name: "metadata",
        contentType: "application/json",
        body: JSON.stringify(metadata),
      },
    ];
    if (typeof Blob !== "undefined" && fileOrContent instanceof Blob) {
      const rawName =
        fileOrContent instanceof File ? fileOrContent.name || metadata.name : metadata.name;
      const filename = sanitizeDownloadFilename(rawName, "document.md");
      parts.push({
        name: "document",
        filename,
        contentType: fileOrContent.type || "application/octet-stream",
        body: fileOrContent,
      });
    } else {
      const docSource = fileOrContent as {
        filename: string;
        content: string;
        contentType?: string;
      };
      parts.push({
        name: "document",
        filename: sanitizeDownloadFilename(docSource.filename, "document.md"),
        contentType: docSource.contentType ?? "text/plain; charset=utf-8",
        body: docSource.content,
      });
    }
    const multipart = buildMultipartBody(parts);
    return this.requestJSON<UploadResult>("/api/v1/uploads/documents", {
      method: "POST",
      headers: { "Content-Type": multipart.contentType },
      body: multipart.body,
    });
  }

  uploadCollection(metadata: CollectionMetadata, files: readonly File[]): Promise<UploadResult> {
    const parts: MultipartPart[] = [
      {
        name: "metadata",
        contentType: "application/json",
        body: JSON.stringify(metadata),
      },
    ];
    for (const file of files) {
      parts.push({
        name: "files",
        filename: sanitizeDownloadFilename(file.name, "file"),
        contentType: file.type || "application/octet-stream",
        body: file,
      });
    }
    const multipart = buildMultipartBody(parts);
    return this.requestJSON<UploadResult>("/api/v1/uploads/collections", {
      method: "POST",
      headers: { "Content-Type": multipart.contentType },
      body: multipart.body,
    });
  }

  sync(req: SyncRequest): Promise<SyncResult> {
    return this.postJSON<SyncResult>("/api/v1/sync", req);
  }

  previewPurge(req: PurgePreviewRequest): Promise<PurgePreview> {
    return this.postJSON<PurgePreview>("/api/v1/purge/preview", req);
  }

  executePurge(req: PurgeRequest): Promise<PurgeResult> {
    return this.postJSON<PurgeResult>("/api/v1/purge", req);
  }
}

export type MultipartPart =
  | {
      name: string;
      filename?: undefined;
      contentType: string;
      body: string | Uint8Array | Blob;
    }
  | {
      name: string;
      filename: string;
      contentType?: string;
      body: string | Uint8Array | Blob;
    };

export interface BuiltMultipartBody {
  body: Blob;
  contentType: string;
  boundary: string;
}

function createMultipartBoundary(): string {
  const bytes = new Uint8Array(16);
  if (typeof globalThis.crypto?.getRandomValues === "function") {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let hex = "";
  for (const byte of bytes) {
    hex += byte.toString(16).padStart(2, "0");
  }
  return `----airplan-${hex}`;
}

function sanitizeHeaderValue(value: string, fallback: string): string {
  let out = "";
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code >= 0x20 && code !== 0x7f) {
      out += value[i];
    }
  }
  const trimmed = out.trim();
  return trimmed.length > 0 ? trimmed : fallback;
}

function escapeQuotedHeaderParam(value: string): string {
  return sanitizeHeaderValue(value, "").replaceAll("\\", "\\\\").replaceAll('"', '\\"');
}

export function buildMultipartBody(parts: readonly MultipartPart[]): BuiltMultipartBody {
  const boundary = createMultipartBoundary();
  const chunks: BlobPart[] = [];

  for (const part of parts) {
    const safeName = escapeQuotedHeaderParam(part.name) || "part";
    let disposition = `Content-Disposition: form-data; name="${safeName}"`;
    if (part.filename !== undefined) {
      const safeFile = escapeQuotedHeaderParam(sanitizeDownloadFilename(part.filename, "file"));
      disposition += `; filename="${safeFile}"`;
    }
    const inferredType =
      part.contentType ??
      (typeof Blob !== "undefined" && part.body instanceof Blob && part.body.type
        ? part.body.type
        : "application/octet-stream");
    const safeType = sanitizeHeaderValue(inferredType, "application/octet-stream");

    chunks.push(`--${boundary}\r\n${disposition}\r\nContent-Type: ${safeType}\r\n\r\n`);
    if (part.body instanceof Uint8Array) {
      chunks.push(new Uint8Array(part.body));
    } else {
      chunks.push(part.body);
    }
    chunks.push("\r\n");
  }
  chunks.push(`--${boundary}--\r\n`);

  const contentType = `multipart/form-data; boundary=${boundary}`;
  return {
    body: new Blob(chunks, { type: contentType }),
    contentType,
    boundary,
  };
}

export interface SessionInspectionGuard {
  sessionGeneration: number;
  inspectionGeneration: number;
}

export function createSessionInspectionGuard(): SessionInspectionGuard {
  return { sessionGeneration: 0, inspectionGeneration: 0 };
}

export function bumpSessionGeneration(guard: SessionInspectionGuard): number {
  guard.sessionGeneration += 1;
  guard.inspectionGeneration += 1;
  return guard.sessionGeneration;
}

export function bumpInspectionGeneration(guard: SessionInspectionGuard): {
  session: number;
  inspection: number;
} {
  guard.inspectionGeneration += 1;
  return {
    session: guard.sessionGeneration,
    inspection: guard.inspectionGeneration,
  };
}

export function isSessionActive(
  guard: SessionInspectionGuard,
  capturedSession: number,
  authMode: AuthMode,
): boolean {
  return authMode !== "signed-out" && guard.sessionGeneration === capturedSession;
}

export function isInspectionCurrent(
  guard: SessionInspectionGuard,
  capturedSession: number,
  capturedInspection: number,
  authMode: AuthMode,
): boolean {
  return (
    isSessionActive(guard, capturedSession, authMode) &&
    guard.inspectionGeneration === capturedInspection
  );
}

export interface InspectionViewState {
  targetItem: UploadListItem | null;
  loading: boolean;
  error: string;
  data: UploadInspection | null;
  notice: string;
  protectBusy: boolean;
  downloadingKey: string | null;
}

export function createInspectionViewState(): InspectionViewState {
  return {
    targetItem: null,
    loading: false,
    error: "",
    data: null,
    notice: "",
    protectBusy: false,
    downloadingKey: null,
  };
}

export function beginInspectionOpen(
  state: InspectionViewState,
  guard: SessionInspectionGuard,
  item: UploadListItem,
): { session: number; inspection: number } {
  const token = bumpInspectionGeneration(guard);
  state.targetItem = item;
  state.loading = true;
  state.error = "";
  state.data = null;
  state.notice = "";
  state.protectBusy = false;
  state.downloadingKey = null;
  return token;
}

export function clearInspectionViewState(
  state: InspectionViewState,
  guard: SessionInspectionGuard,
): void {
  bumpInspectionGeneration(guard);
  state.targetItem = null;
  state.loading = false;
  state.error = "";
  state.data = null;
  state.notice = "";
  state.protectBusy = false;
  state.downloadingKey = null;
}

export function applyInspectionOpenSuccess(
  state: InspectionViewState,
  guard: SessionInspectionGuard,
  capturedSession: number,
  capturedInspection: number,
  authMode: AuthMode,
  data: UploadInspection,
): boolean {
  if (!isInspectionCurrent(guard, capturedSession, capturedInspection, authMode)) {
    return false;
  }
  state.data = data;
  return true;
}

export function applyInspectionOpenError(
  state: InspectionViewState,
  guard: SessionInspectionGuard,
  capturedSession: number,
  capturedInspection: number,
  authMode: AuthMode,
  errorMessage: string,
): boolean {
  if (!isInspectionCurrent(guard, capturedSession, capturedInspection, authMode)) {
    return false;
  }
  state.error = errorMessage;
  return true;
}

export function finishInspectionOpen(
  state: InspectionViewState,
  guard: SessionInspectionGuard,
  capturedSession: number,
  capturedInspection: number,
  authMode: AuthMode,
): boolean {
  if (!isInspectionCurrent(guard, capturedSession, capturedInspection, authMode)) {
    return false;
  }
  state.loading = false;
  return true;
}

export function applyProtectionUpdateSuccess(
  state: InspectionViewState,
  guard: SessionInspectionGuard,
  capturedSession: number,
  capturedInspection: number,
  authMode: AuthMode,
  notice: string,
  refreshed: UploadInspection,
): boolean {
  if (!isInspectionCurrent(guard, capturedSession, capturedInspection, authMode)) {
    return false;
  }
  state.notice = notice;
  state.data = refreshed;
  return true;
}

export function applyProtectionUpdateError(
  state: InspectionViewState,
  guard: SessionInspectionGuard,
  capturedSession: number,
  capturedInspection: number,
  authMode: AuthMode,
  errorMessage: string,
): boolean {
  if (!isInspectionCurrent(guard, capturedSession, capturedInspection, authMode)) {
    return false;
  }
  state.error = errorMessage;
  return true;
}

export function finishProtectionUpdate(
  state: InspectionViewState,
  guard: SessionInspectionGuard,
  capturedSession: number,
  capturedInspection: number,
  authMode: AuthMode,
): boolean {
  if (!isInspectionCurrent(guard, capturedSession, capturedInspection, authMode)) {
    return false;
  }
  state.protectBusy = false;
  return true;
}

export function applyDownloadError(
  state: InspectionViewState,
  guard: SessionInspectionGuard,
  capturedSession: number,
  capturedInspection: number,
  authMode: AuthMode,
  errorMessage: string,
): boolean {
  if (!isInspectionCurrent(guard, capturedSession, capturedInspection, authMode)) {
    return false;
  }
  state.error = errorMessage;
  return true;
}

export function finishDownload(
  state: InspectionViewState,
  guard: SessionInspectionGuard,
  capturedSession: number,
  capturedInspection: number,
  authMode: AuthMode,
): boolean {
  if (!isInspectionCurrent(guard, capturedSession, capturedInspection, authMode)) {
    return false;
  }
  state.downloadingKey = null;
  return true;
}

export function shouldTriggerInspectionDownload(
  guard: SessionInspectionGuard,
  capturedSession: number,
  capturedInspection: number,
  authMode: AuthMode,
): boolean {
  return isInspectionCurrent(guard, capturedSession, capturedInspection, authMode);
}

export interface SourceUploadsState {
  items: UploadListItem[];
  warnings: string[];
  loaded: boolean;
  loading: boolean;
  error: string;
  requestGen: number;
}

export interface UploadsCacheState {
  manifest: SourceUploadsState;
  storage: SourceUploadsState;
  notice: string;
}

function createSourceUploadsState(): SourceUploadsState {
  return {
    items: [],
    warnings: [],
    loaded: false,
    loading: false,
    error: "",
    requestGen: 0,
  };
}

export function createUploadsCacheState(): UploadsCacheState {
  return {
    manifest: createSourceUploadsState(),
    storage: createSourceUploadsState(),
    notice: "",
  };
}

export function invalidateUploadsCacheState(
  cache: UploadsCacheState,
  sources: readonly UploadSourceView[] = ["manifest", "storage"],
): void {
  for (const source of sources) {
    const entry = cache[source];
    entry.loaded = false;
    entry.loading = false;
    entry.requestGen += 1;
  }
}

export function resetUploadsCacheState(cache: UploadsCacheState): void {
  for (const source of ["manifest", "storage"] as const) {
    const entry = cache[source];
    entry.items = [];
    entry.warnings = [];
    entry.loaded = false;
    entry.loading = false;
    entry.error = "";
    entry.requestGen += 1;
  }
  cache.notice = "";
}

export function beginUploadsLoad(
  cache: UploadsCacheState,
  source: UploadSourceView,
): { requestGen: number } {
  const entry = cache[source];
  entry.requestGen += 1;
  entry.loading = true;
  entry.error = "";
  return { requestGen: entry.requestGen };
}

export function applyUploadsLoadSuccess(
  cache: UploadsCacheState,
  guard: SessionInspectionGuard,
  source: UploadSourceView,
  capturedGen: number,
  capturedSession: number,
  authMode: AuthMode,
  items: UploadListItem[],
  warnings: string[],
): boolean {
  const entry = cache[source];
  if (!isSessionActive(guard, capturedSession, authMode) || entry.requestGen !== capturedGen) {
    return false;
  }
  entry.items = items;
  entry.warnings = warnings;
  entry.loaded = true;
  return true;
}

export function applyUploadsLoadError(
  cache: UploadsCacheState,
  guard: SessionInspectionGuard,
  source: UploadSourceView,
  capturedGen: number,
  capturedSession: number,
  authMode: AuthMode,
  errorMessage: string,
): boolean {
  const entry = cache[source];
  if (!isSessionActive(guard, capturedSession, authMode) || entry.requestGen !== capturedGen) {
    return false;
  }
  entry.error = errorMessage;
  return true;
}

export function finishUploadsLoad(
  cache: UploadsCacheState,
  guard: SessionInspectionGuard,
  source: UploadSourceView,
  capturedGen: number,
  capturedSession: number,
  authMode: AuthMode,
): boolean {
  const entry = cache[source];
  if (!isSessionActive(guard, capturedSession, authMode) || entry.requestGen !== capturedGen) {
    return false;
  }
  entry.loading = false;
  return true;
}

export interface ReviewedPurgeSnapshot {
  preview: PurgePreview;
  includeVersioned: boolean;
  selectedIDs: Set<string>;
}

export interface PurgeExecutionSnapshot {
  uploadIDs: string[];
  includeVersioned: boolean;
}

export interface PurgeFlowState {
  source: "manifest" | "storage";
  createdBefore: string;
  slug: string;
  all: boolean;
  includeVersioned: boolean;
  previewBusy: boolean;
  executeBusy: boolean;
  error: string;
  generation: number;
  reviewed: ReviewedPurgeSnapshot | null;
  pendingConfirm: PurgeExecutionSnapshot | null;
  result: PurgeResult | null;
}

export function createPurgeFlowState(): PurgeFlowState {
  return {
    source: "manifest",
    createdBefore: "",
    slug: "",
    all: false,
    includeVersioned: false,
    previewBusy: false,
    executeBusy: false,
    error: "",
    generation: 0,
    reviewed: null,
    pendingConfirm: null,
    result: null,
  };
}

export function resetPurgeFlowState(state: PurgeFlowState): void {
  state.generation += 1;
  state.previewBusy = false;
  state.executeBusy = false;
  state.error = "";
  state.reviewed = null;
  state.pendingConfirm = null;
  state.result = null;
}

export function invalidatePurgeConfirmation(state: PurgeFlowState): boolean {
  if (state.pendingConfirm === null) {
    return false;
  }
  state.pendingConfirm = null;
  return true;
}

export function invalidatePurgePreview(state: PurgeFlowState): boolean {
  const changed =
    state.reviewed !== null ||
    state.pendingConfirm !== null ||
    state.previewBusy ||
    state.error !== "";
  state.generation += 1;
  state.previewBusy = false;
  state.reviewed = null;
  state.pendingConfirm = null;
  state.error = "";
  return changed;
}

export function beginPurgePreview(state: PurgeFlowState): number {
  state.generation += 1;
  state.reviewed = null;
  state.pendingConfirm = null;
  state.result = null;
  state.error = "";
  return state.generation;
}

export function applyPurgePreviewSuccess(
  state: PurgeFlowState,
  guard: SessionInspectionGuard,
  capturedGen: number,
  capturedSession: number,
  authMode: AuthMode,
  preview: PurgePreview,
  reqIncludeVersioned: boolean,
): boolean {
  if (!isSessionActive(guard, capturedSession, authMode) || state.generation !== capturedGen) {
    return false;
  }
  state.reviewed = {
    preview,
    includeVersioned: reqIncludeVersioned,
    selectedIDs: new Set(preview.candidates.map((c) => c.upload_id)),
  };
  state.pendingConfirm = null;
  return true;
}

export function applyPurgePreviewError(
  state: PurgeFlowState,
  guard: SessionInspectionGuard,
  capturedGen: number,
  capturedSession: number,
  authMode: AuthMode,
  errorMessage: string,
): boolean {
  if (!isSessionActive(guard, capturedSession, authMode) || state.generation !== capturedGen) {
    return false;
  }
  state.error = errorMessage;
  return true;
}

export function finishPurgePreview(
  state: PurgeFlowState,
  guard: SessionInspectionGuard,
  capturedGen: number,
  capturedSession: number,
  authMode: AuthMode,
): boolean {
  if (!isSessionActive(guard, capturedSession, authMode) || state.generation !== capturedGen) {
    return false;
  }
  state.previewBusy = false;
  return true;
}

export function togglePurgeCandidate(
  state: PurgeFlowState,
  uploadID: string,
  checked: boolean,
): void {
  if (!state.reviewed || state.previewBusy || state.executeBusy) {
    return;
  }
  if (checked) {
    state.reviewed.selectedIDs.add(uploadID);
  } else {
    state.reviewed.selectedIDs.delete(uploadID);
  }
  state.pendingConfirm = null;
}

export function selectAllPurgeCandidates(state: PurgeFlowState): void {
  if (!state.reviewed || state.previewBusy || state.executeBusy) {
    return;
  }
  state.reviewed.selectedIDs = new Set(state.reviewed.preview.candidates.map((c) => c.upload_id));
  state.pendingConfirm = null;
}

export function clearPurgeCandidates(state: PurgeFlowState): void {
  if (!state.reviewed || state.previewBusy || state.executeBusy) {
    return;
  }
  state.reviewed.selectedIDs = new Set<string>();
  state.pendingConfirm = null;
}

export function stagePurgeConfirmation(state: PurgeFlowState): boolean {
  if (
    !state.reviewed ||
    state.previewBusy ||
    state.executeBusy ||
    state.reviewed.selectedIDs.size === 0
  ) {
    return false;
  }
  state.pendingConfirm = {
    uploadIDs: Array.from(state.reviewed.selectedIDs),
    includeVersioned: state.reviewed.includeVersioned,
  };
  return true;
}

export function beginPurgeExecute(
  state: PurgeFlowState,
): { generation: number; plan: PurgeExecutionSnapshot } | null {
  const plan = state.pendingConfirm;
  if (!plan || plan.uploadIDs.length === 0 || state.previewBusy || state.executeBusy) {
    return null;
  }
  state.generation += 1;
  state.executeBusy = true;
  state.error = "";
  return {
    generation: state.generation,
    plan: {
      uploadIDs: [...plan.uploadIDs],
      includeVersioned: plan.includeVersioned,
    },
  };
}

export function applyPurgeExecuteSuccess(
  state: PurgeFlowState,
  guard: SessionInspectionGuard,
  capturedGen: number,
  capturedSession: number,
  authMode: AuthMode,
  res: PurgeResult,
): boolean {
  if (!isSessionActive(guard, capturedSession, authMode) || state.generation !== capturedGen) {
    return false;
  }
  state.reviewed = null;
  state.pendingConfirm = null;
  state.result = res;
  return true;
}

export function applyPurgeExecuteError(
  state: PurgeFlowState,
  guard: SessionInspectionGuard,
  capturedGen: number,
  capturedSession: number,
  authMode: AuthMode,
  errorMessage: string,
): boolean {
  if (!isSessionActive(guard, capturedSession, authMode) || state.generation !== capturedGen) {
    return false;
  }
  state.error = errorMessage;
  return true;
}

export function finishPurgeExecute(
  state: PurgeFlowState,
  guard: SessionInspectionGuard,
  capturedGen: number,
  capturedSession: number,
  authMode: AuthMode,
): boolean {
  if (!isSessionActive(guard, capturedSession, authMode) || state.generation !== capturedGen) {
    return false;
  }
  state.executeBusy = false;
  return true;
}

export interface DocumentDraftSnapshot {
  inputMode: "write" | "file";
  content: string;
  file: File | null;
}

export function shouldClearDocumentDraft(
  snapshot: DocumentDraftSnapshot,
  current: DocumentDraftSnapshot,
): boolean {
  if (snapshot.inputMode === "write") {
    return current.inputMode === "write" && current.content === snapshot.content;
  }
  return current.inputMode === "file" && current.file === snapshot.file;
}

export function shouldClearCollectionDraft(
  submittedFiles: readonly File[],
  currentFiles: readonly File[],
): boolean {
  if (submittedFiles.length !== currentFiles.length) {
    return false;
  }
  for (let i = 0; i < submittedFiles.length; i += 1) {
    if (submittedFiles[i] !== currentFiles[i]) {
      return false;
    }
  }
  return true;
}
