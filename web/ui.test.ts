import { describe, expect, test } from "bun:test";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

import {
  AirplanAPIClient,
  AirplanAPIError,
  applyDownloadError,
  applyInspectionOpenError,
  applyInspectionOpenSuccess,
  applyProtectionUpdateError,
  applyProtectionUpdateSuccess,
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
  buildMultipartBody,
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
  manifestRecordToUploadItem,
  parseContentDispositionFilename,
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
  type FetchLike,
  type ManifestRecord,
  type Problem,
  type PurgePreview,
  type PurgeResult,
  type RemoteUpload,
  type UploadInspection,
  type UploadListItem,
} from "./src/ui-logic.ts";

describe("UI security invariants", () => {
  test("UI browser sources avoid innerHTML, inline style mutations, and token storage", async () => {
    const root = resolve(import.meta.dir, "..");
    for (const relPath of ["web/src/ui.ts", "web/src/ui-dom.ts", "web/src/ui-logic.ts"]) {
      const content = await readFile(resolve(root, relPath), "utf8");
      expect(content).not.toContain("innerHTML");
      expect(content).not.toContain("outerHTML");
      expect(content).not.toContain("insertAdjacentHTML");
      expect(content).not.toContain(".style.");
      expect(content).not.toContain("sessionStorage");
      expect(content).not.toContain("document.cookie");
    }
    const uiSource = await readFile(resolve(root, "web/src/ui.ts"), "utf8");
    expect(uiSource).toContain("airplan-ui-mode");
  });
});

describe("reduceManifestRecords", () => {
  const dirA = "aaaaaaaaaaaaaaaaaaaaaaaaaa";
  const dirB = "bbbbbbbbbbbbbbbbbbbbbbbbbb";
  const dirC = "cccccccccccccccccccccccccc";
  const chainA = "dddddddddddddddddddddddddd";

  test("handles upload, delete tombstones, and chronological restoration", () => {
    const base: ManifestRecord = {
      type: "upload",
      time: "2026-07-21T01:00:00Z",
      key: `${dirA}/plan.html`,
      marker_key: `${dirA}/.airplan.json`,
      url: `https://example.com/${dirA}/plan.html`,
      bucket: "plans",
      format: "md",
      bytes: 100,
      marker_version: 1,
    };
    const tombstone: ManifestRecord = {
      type: "delete",
      time: "2026-07-21T01:01:00Z",
      key: base.key,
      marker_key: base.marker_key,
      bucket: "plans",
      reason: "remote_missing",
    };
    const restored: ManifestRecord = {
      ...base,
      time: "2026-07-21T01:02:00Z",
      marker_version: 7,
      title: "Restored",
    };

    expect(reduceManifestRecords([base, tombstone])).toEqual([]);
    const active = reduceManifestRecords([base, tombstone, restored]);
    expect(active).toHaveLength(1);
    expect(active[0].title).toBe("Restored");
  });

  test("preserves creation time, order, and protection across upgrade and link events", () => {
    const created = "2026-06-01T12:00:00Z";
    const first: ManifestRecord = {
      type: "upload",
      time: created,
      created_at: created,
      key: `${dirA}/plan.html`,
      marker_key: `${dirA}/.airplan.json`,
      url: `https://example.com/${dirA}/plan.html`,
      bucket: "plans",
      kind: "document",
      slug: "plan",
      format: "md",
      bytes: 10,
      marker_version: 3,
    };
    const second: ManifestRecord = {
      type: "upload",
      time: "2026-06-01T12:05:00Z",
      created_at: "2026-06-01T12:05:00Z",
      key: `${dirB}/other.html`,
      marker_key: `${dirB}/.airplan.json`,
      url: `https://example.com/${dirB}/other.html`,
      bucket: "plans",
      kind: "document",
      slug: "other",
      format: "md",
      bytes: 20,
      marker_version: 6,
    };
    const protect: ManifestRecord = {
      type: "protect",
      time: "2026-06-01T13:00:00Z",
      key: first.key,
      marker_key: first.marker_key,
      bucket: "plans",
      protect_reason: "keep-forever",
    };
    const upgrade: ManifestRecord = {
      ...first,
      type: "upgrade",
      time: "2026-07-01T12:00:00Z",
      marker_version: 7,
      renderer_version: 2,
    };

    const active = reduceManifestRecords([first, second, protect, upgrade]);
    expect(active).toHaveLength(2);
    expect(active[0].marker_key).toBe(first.marker_key);
    expect(active[1].marker_key).toBe(second.marker_key);
    expect(active[0].time).toBe(created);
    expect(active[0].protected).toBe(true);
    expect(active[0].protected_at).toBe("2026-06-01T13:00:00Z");
    expect(active[0].protect_reason).toBe("keep-forever");
    expect(active[1].protected).toBeUndefined();
  });

  test("derives latest_revision across chain and ignores stale events after revision delete", () => {
    const r1: ManifestRecord = {
      type: "upload",
      time: "2026-08-01T00:00:00Z",
      created_at: "2026-08-01T00:00:00Z",
      key: `${dirA}/plan.html`,
      marker_key: `${dirA}/.airplan.json`,
      bucket: "plans",
      bytes: 10,
      marker_version: 7,
      revision_chain_id: chainA,
      revision: 1,
      latest_revision: 3,
    };
    const r2: ManifestRecord = {
      ...r1,
      time: "2026-08-01T00:01:00Z",
      created_at: "2026-08-01T00:01:00Z",
      key: `${dirB}/plan.html`,
      marker_key: `${dirB}/.airplan.json`,
      revision: 2,
      latest_revision: 3,
    };
    const r3: ManifestRecord = {
      ...r1,
      time: "2026-08-01T00:02:00Z",
      created_at: "2026-08-01T00:02:00Z",
      key: `${dirC}/plan.html`,
      marker_key: `${dirC}/.airplan.json`,
      revision: 3,
      latest_revision: 3,
    };
    const delR3: ManifestRecord = {
      type: "delete",
      time: "2026-08-01T00:03:00Z",
      key: r3.key,
      marker_key: r3.marker_key,
      bucket: "plans",
      revision_chain_id: chainA,
      revision: 3,
      latest_revision: 2,
    };
    const staleR3: ManifestRecord = {
      ...r3,
      time: "2026-08-01T00:04:00Z",
    };
    const staleLinkR1: ManifestRecord = {
      ...r1,
      type: "link",
      time: "2026-08-01T00:05:00Z",
      latest_revision: 3,
    };

    const reduced = reduceManifestRecords([r1, r2, r3, delR3, staleR3, staleLinkR1]);
    expect(reduced).toHaveLength(2);
    expect(reduced.map((r) => r.revision)).toEqual([1, 2]);
    expect(reduced.every((r) => r.latest_revision === 2)).toBe(true);
  });

  test("handles legacy markerless uploads and unprotect events", () => {
    const legacyUpload: ManifestRecord = {
      type: "upload",
      time: "2026-05-01T00:00:00Z",
      key: "legacy-plan.html",
      url: "https://example.com/legacy-plan.html",
      bucket: "plans",
      bytes: 42,
      marker_version: 0,
    };
    const managedUpload: ManifestRecord = {
      type: "upload",
      time: "2026-05-02T00:00:00Z",
      key: `${dirA}/plan.html`,
      marker_key: `${dirA}/.airplan.json`,
      bucket: "plans",
      bytes: 55,
      marker_version: 6,
    };
    const protect: ManifestRecord = {
      type: "protect",
      time: "2026-05-02T01:00:00Z",
      key: managedUpload.key,
      marker_key: managedUpload.marker_key,
      bucket: "plans",
      protect_reason: "temp",
    };
    const unprotect: ManifestRecord = {
      type: "unprotect",
      time: "2026-05-02T02:00:00Z",
      key: managedUpload.key,
      marker_key: managedUpload.marker_key,
      bucket: "plans",
    };
    const legacyDelete: ManifestRecord = {
      type: "delete",
      time: "2026-05-03T00:00:00Z",
      key: "legacy-plan.html",
    };

    const active = reduceManifestRecords([
      legacyUpload,
      managedUpload,
      protect,
      unprotect,
      legacyDelete,
    ]);
    expect(active).toHaveLength(1);
    expect(active[0].key).toBe(managedUpload.key);
    expect(active[0].protected).toBeUndefined();
    expect(active[0].protect_reason).toBeUndefined();
  });
});

describe("URL, filename, formatting, filter, sort, and snippet helpers", () => {
  test("safeExternalURL allows only http and https", () => {
    expect(safeExternalURL("https://plans.example.com/abc/plan.html")).toBe(
      "https://plans.example.com/abc/plan.html",
    );
    expect(safeExternalURL("http://127.0.0.1:8080/abc/plan.html")).toBe(
      "http://127.0.0.1:8080/abc/plan.html",
    );
    expect(safeExternalURL("javascript:alert(1)")).toBeNull();
    expect(safeExternalURL("data:text/html,<script>alert(1)</script>")).toBeNull();
    expect(safeExternalURL("file:///etc/passwd")).toBeNull();
    expect(safeExternalURL("/relative/path")).toBeNull();
    expect(safeExternalURL("")).toBeNull();
  });

  test("sanitizeDownloadFilename and parseContentDispositionFilename strip unsafe characters", () => {
    expect(sanitizeDownloadFilename("../../etc/passwd")).toBe("passwd");
    expect(sanitizeDownloadFilename("dir\\nested\\plan.md")).toBe("plan.md");
    expect(sanitizeDownloadFilename("bad\x00name\n.txt")).toBe("badname.txt");
    expect(sanitizeDownloadFilename("..")).toBe("airplan-download");
    expect(sanitizeDownloadFilename(".")).toBe("airplan-download");
    expect(sanitizeDownloadFilename("")).toBe("airplan-download");
    expect(parseContentDispositionFilename('attachment; filename="plan-v2.html"')).toBe(
      "plan-v2.html",
    );
    expect(parseContentDispositionFilename("attachment; filename*=UTF-8''my%20plan.md")).toBe(
      "my plan.md",
    );
  });

  test("uploadDirectoryKey strips marker basename while preserving key_prefix", () => {
    expect(uploadDirectoryKey("team/aaaaaaaaaaaaaaaaaaaaaaaaaa/.airplan.json", "fallback")).toBe(
      "team/aaaaaaaaaaaaaaaaaaaaaaaaaa",
    );
    expect(uploadDirectoryKey(undefined, "https://plans.example.com/doc.html")).toBe(
      "https://plans.example.com/doc.html",
    );
  });

  test("formatBytes and formatTimestamp format values deterministically", () => {
    expect(formatBytes(0)).toBe("0 B");
    expect(formatBytes(512)).toBe("512 B");
    expect(formatBytes(1536)).toBe("1.50 KiB");
    expect(formatBytes(10 * 1024 * 1024)).toBe("10.0 MiB");
    expect(formatBytes(-1)).toBe("—");
    expect(formatTimestamp("2026-08-01T09:05:00Z")).toBe("2026-08-01 09:05 UTC");
    expect(formatTimestamp("")).toBe("—");
    expect(formatTimestamp("0001-01-01T00:00:00Z")).toBe("—");
  });

  test("filterUploads and sortUploads support search, kind, protected, and sort modes", () => {
    const items: UploadListItem[] = [
      manifestRecordToUploadItem({
        type: "upload",
        time: "2026-08-01T10:00:00Z",
        key: "aaaaaaaaaaaaaaaaaaaaaaaaaa/alpha.html",
        marker_key: "aaaaaaaaaaaaaaaaaaaaaaaaaa/.airplan.json",
        url: "https://plans.example.com/aaaaaaaaaaaaaaaaaaaaaaaaaa/alpha.html",
        kind: "document",
        slug: "alpha",
        title: "Alpha Plan",
        bytes: 500,
        total_bytes: 1200,
        objects: 3,
        marker_version: 7,
        protected: true,
        protect_reason: "keep",
      }),
      remoteUploadToUploadItem({
        id: "bbbbbbbbbbbbbbbbbbbbbbbbbb",
        marker_key: "bbbbbbbbbbbbbbbbbbbbbbbbbb/.airplan-collection.json",
        kind: "collection",
        conflict: false,
        protected: false,
        key: "bbbbbbbbbbbbbbbbbbbbbbbbbb/index.html",
        url: "https://plans.example.com/bbbbbbbbbbbbbbbbbbbbbbbbbb/index.html",
        keys: ["bbbbbbbbbbbbbbbbbbbbbbbbbb/shot.png"],
        objects: 2,
        bytes: 4000,
        last_modified: "2026-08-02T10:00:00Z",
      } satisfies RemoteUpload),
    ];

    expect(filterUploads(items, { query: "alpha" })).toHaveLength(1);
    expect(filterUploads(items, { kind: "collection" })).toHaveLength(1);
    expect(filterUploads(items, { protectedOnly: true })).toHaveLength(1);

    expect(sortUploads(items, "newest").map((i) => i.id)).toEqual([
      "bbbbbbbbbbbbbbbbbbbbbbbbbb",
      "aaaaaaaaaaaaaaaaaaaaaaaaaa",
    ]);
    expect(sortUploads(items, "oldest").map((i) => i.id)).toEqual([
      "aaaaaaaaaaaaaaaaaaaaaaaaaa",
      "bbbbbbbbbbbbbbbbbbbbbbbbbb",
    ]);
    expect(sortUploads(items, "size").map((i) => i.id)).toEqual([
      "bbbbbbbbbbbbbbbbbbbbbbbbbb",
      "aaaaaaaaaaaaaaaaaaaaaaaaaa",
    ]);
    expect(sortUploads(items, "title").map((i) => i.id)).toEqual([
      "aaaaaaaaaaaaaaaaaaaaaaaaaa",
      "bbbbbbbbbbbbbbbbbbbbbbbbbb",
    ]);
  });

  test("formatAPIError formats Problem responses including protect_reason", () => {
    const problem: Problem = {
      type: "https://airplan.invalid/problems/upload_protected",
      title: "Upload protected",
      status: 409,
      detail: "The upload is purge-protected; unprotect it or force deletion.",
      code: "upload_protected",
      request_id: "req-1",
      protect_reason: "linked in README",
    };
    const message = formatAPIError(new AirplanAPIError("Upload protected", 409, problem));
    expect(message).toContain("Upload protected");
    expect(message).toContain("purge-protected");
    expect(message).toContain("linked in README");
    expect(formatAPIError(new Error("network down"))).toBe("network down");
  });

  test("Connect snippets use origin and placeholder token only", () => {
    const cli = buildCLIConfigSnippet("https://airplan.example.com/");
    expect(cli).toContain('api_url = "https://airplan.example.com"');
    expect(cli).toContain('api_token = "<YOUR_API_TOKEN>"');

    expect(buildMCPURL("https://airplan.example.com/")).toBe("https://airplan.example.com/mcp");
    const mcp = buildMCPConfigSnippet("https://airplan.example.com");
    expect(mcp).toContain("https://airplan.example.com/mcp");
    expect(mcp).toContain("Bearer <YOUR_API_TOKEN>");
  });
});

describe("AirplanAPIClient", () => {
  test("sends bearer token only when set and handles 401 by clearing token", async () => {
    const seenHeaders: (string | null)[] = [];
    let unauthorizedCalls = 0;

    const fakeFetch: FetchLike = async (_input, init) => {
      const headers = new Headers(init?.headers);
      seenHeaders.push(headers.get("Authorization"));
      if (headers.get("Authorization") === "Bearer valid-secret-token") {
        return new Response(
          JSON.stringify({
            api_version: "v1",
            server_version: "0.66.0",
            operations: [],
            upload_formats: ["md", "html", "txt"],
            limits: {
              document_bytes: 1024,
              collection_file_bytes: 2048,
              collection_total_bytes: 4096,
            },
            marker_versions: [1, 7],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      return new Response(
        JSON.stringify({
          type: "about:blank",
          title: "Unauthorized",
          status: 401,
          code: "unauthorized",
          request_id: "req-401",
        }),
        { status: 401, headers: { "Content-Type": "application/problem+json" } },
      );
    };

    const client = new AirplanAPIClient({
      fetchImpl: fakeFetch,
      onUnauthorized: () => {
        unauthorizedCalls += 1;
      },
    });

    await expect(client.capabilities(false)).rejects.toThrow(AirplanAPIError);
    expect(seenHeaders[0]).toBeNull();
    expect(unauthorizedCalls).toBe(0);

    client.setToken("valid-secret-token");
    expect(client.hasToken()).toBe(true);
    const caps = await client.capabilities();
    expect(caps.server_version).toBe("0.66.0");
    expect(seenHeaders[1]).toBe("Bearer valid-secret-token");

    client.setToken("expired-token");
    await expect(client.listManifest()).rejects.toThrow(AirplanAPIError);
    expect(client.hasToken()).toBe(false);
    expect(unauthorizedCalls).toBe(1);
  });

  test("ignores stale 401 responses across token switches and concurrent 401s", async () => {
    const make401 = () =>
      new Response(
        JSON.stringify({
          type: "about:blank",
          title: "Unauthorized",
          status: 401,
          code: "unauthorized",
          request_id: "req-401",
        }),
        { status: 401, headers: { "Content-Type": "application/problem+json" } },
      );

    let callIdx = 0;
    const queuedDeferred = new Map<number, (resp: Response) => void>();
    const raceHeaders: (string | null)[] = [];
    let raceUnauthorized = 0;
    const raceClient = new AirplanAPIClient({
      fetchImpl: (_input, init) => {
        const idx = callIdx++;
        raceHeaders.push(new Headers(init?.headers).get("Authorization"));
        if (idx < 4) {
          return new Promise<Response>((resolve) => {
            queuedDeferred.set(idx, resolve);
          });
        }
        return Promise.resolve(
          new Response(JSON.stringify({ records: [], warnings: [] }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          }),
        );
      },
      onUnauthorized: () => {
        raceUnauthorized += 1;
      },
    });

    // 1. Deferred request under token A returns 401 AFTER direct setToken("token-b"): ignored.
    raceClient.setToken("token-a");
    const reqUnderA = raceClient.listManifest().catch((err: unknown) => err);
    raceClient.setToken("token-b");
    expect(raceHeaders[0]).toBe("Bearer token-a");

    queuedDeferred.get(0)!(make401());
    const errA = await reqUnderA;
    expect(errA).toBeInstanceOf(AirplanAPIError);
    expect(raceClient.hasToken()).toBe(true);
    expect(raceUnauthorized).toBe(0);

    // 2. Deferred request under token B returns 401 AFTER clearToken() + setToken("token-c"): ignored.
    const reqUnderB = raceClient.listManifest().catch((err: unknown) => err);
    raceClient.clearToken();
    raceClient.setToken("token-c");
    expect(raceHeaders[1]).toBe("Bearer token-b");

    queuedDeferred.get(1)!(make401());
    const errB = await reqUnderB;
    expect(errB).toBeInstanceOf(AirplanAPIError);
    expect(raceClient.hasToken()).toBe(true);
    expect(raceUnauthorized).toBe(0);

    // 3. Concurrent requests under token C still carry token C, and two 401s fire onUnauthorized once.
    const concurrent1 = raceClient.listManifest().catch((err: unknown) => err);
    const concurrent2 = raceClient.listManifest().catch((err: unknown) => err);
    expect(raceHeaders[2]).toBe("Bearer token-c");
    expect(raceHeaders[3]).toBe("Bearer token-c");

    queuedDeferred.get(2)!(make401());
    await concurrent1;
    expect(raceClient.hasToken()).toBe(false);
    expect(raceUnauthorized).toBe(1);

    queuedDeferred.get(3)!(make401());
    await concurrent2;
    expect(raceClient.hasToken()).toBe(false);
    expect(raceUnauthorized).toBe(1);

    // 4. Subsequent sign-in with token D sends token D normally.
    raceClient.setToken("token-d");
    await raceClient.listManifest();
    expect(raceHeaders[4]).toBe("Bearer token-d");
  });

  test("sends zero-copy multipart uploads with non-file JSON metadata part and parses download filenames", async () => {
    interface ParsedMultipartPart {
      disposition: string;
      contentType: string;
      body: string;
    }

    function parseRawMultipart(contentType: string, raw: string): ParsedMultipartPart[] {
      const match = /^multipart\/form-data; boundary=([^\s;]+)$/.exec(contentType);
      expect(match).not.toBeNull();
      const boundary = match![1];
      const segments = raw.split(`--${boundary}`);
      expect(segments[0]).toBe("");
      expect(segments[segments.length - 1]).toBe("--\r\n");

      const parsed: ParsedMultipartPart[] = [];
      for (const seg of segments.slice(1, -1)) {
        const trimmed = seg.startsWith("\r\n") ? seg.slice(2) : seg;
        const headerEnd = trimmed.indexOf("\r\n\r\n");
        expect(headerEnd).toBeGreaterThan(-1);
        const headerLines = trimmed.slice(0, headerEnd).split("\r\n");
        let body = trimmed.slice(headerEnd + 4);
        if (body.endsWith("\r\n")) {
          body = body.slice(0, -2);
        }
        let disposition = "";
        let partType = "";
        for (const line of headerLines) {
          const colon = line.indexOf(":");
          const name = line.slice(0, colon).trim().toLowerCase();
          const val = line.slice(colon + 1).trim();
          if (name === "content-disposition") {
            disposition = val;
          } else if (name === "content-type") {
            partType = val;
          }
        }
        parsed.push({ disposition, contentType: partType, body });
      }
      return parsed;
    }

    let capturedPath = "";
    let capturedContentType = "";
    let capturedBlob: Blob | null = null;

    const fakeFetch: FetchLike = async (input, init) => {
      capturedPath =
        typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      if (
        capturedPath === "/api/v1/uploads/documents" ||
        capturedPath === "/api/v1/uploads/collections"
      ) {
        capturedContentType = new Headers(init?.headers).get("Content-Type") ?? "";
        expect(init?.body instanceof Blob).toBe(true);
        expect(init?.body instanceof FormData).toBe(false);
        capturedBlob = init?.body as Blob;
        return new Response(
          JSON.stringify({
            id: "aaaaaaaaaaaaaaaaaaaaaaaaaa",
            kind: capturedPath.endsWith("collections") ? "collection" : "document",
            url: "https://plans.example.com/aaaaaaaaaaaaaaaaaaaaaaaaaa/plan.html",
            key: "aaaaaaaaaaaaaaaaaaaaaaaaaa/plan.html",
            bucket: "local",
            bytes: 123,
            content_type: "text/html",
            created_at: "2026-08-01T00:00:00Z",
            marker_version: 7,
            marker_key: "aaaaaaaaaaaaaaaaaaaaaaaaaa/.airplan.json",
            warnings: [],
          }),
          { status: 201, headers: { "Content-Type": "application/json" } },
        );
      }
      if (capturedPath === "/api/v1/uploads/get") {
        return new Response("hello", {
          status: 200,
          headers: {
            "Content-Type": "text/markdown; charset=utf-8",
            "Content-Disposition": 'attachment; filename="../plan.md"',
            "X-Airplan-Object-Key": "aaaaaaaaaaaaaaaaaaaaaaaaaa/plan.md",
          },
        });
      }
      return new Response("{}", { status: 200, headers: { "Content-Type": "application/json" } });
    };

    const client = new AirplanAPIClient({ fetchImpl: fakeFetch });
    client.setToken("tok");

    await client.uploadDocument(
      { name: "plan.md", format: "md", title: "My Plan" },
      { filename: "plan.md", content: "# Hello\n", contentType: "text/markdown; charset=utf-8" },
    );
    expect(capturedPath).toBe("/api/v1/uploads/documents");
    const docParts = parseRawMultipart(capturedContentType, await capturedBlob!.text());
    expect(docParts.length).toBe(2);
    expect(docParts[0].disposition).toBe('form-data; name="metadata"');
    expect(docParts[0].disposition).not.toContain("filename=");
    expect(docParts[0].contentType).toBe("application/json");
    expect(JSON.parse(docParts[0].body)).toEqual({
      name: "plan.md",
      format: "md",
      title: "My Plan",
    });
    expect(docParts[1].disposition).toBe('form-data; name="document"; filename="plan.md"');
    expect(docParts[1].contentType).toBe("text/markdown; charset=utf-8");
    expect(docParts[1].body).toBe("# Hello\n");

    const fileDoc = new File(["<p>HTML</p>"], "dir/report.html", { type: "text/html" });
    await client.uploadDocument({ name: "report.html", format: "html" }, fileDoc);
    const fileDocParts = parseRawMultipart(capturedContentType, await capturedBlob!.text());
    expect(fileDocParts[0].disposition).toBe('form-data; name="metadata"');
    expect(fileDocParts[0].disposition).not.toContain("filename=");
    expect(fileDocParts[0].contentType).toBe("application/json");
    expect(fileDocParts[1].disposition).toBe('form-data; name="document"; filename="report.html"');
    expect(fileDocParts[1].contentType.startsWith("text/html")).toBe(true);
    expect(fileDocParts[1].body).toBe("<p>HTML</p>");

    const fileA = new File(["img"], "dir/shot.png", { type: "image/png" });
    const fileB = new File(["raw"], "notes.txt", { type: "" });
    await client.uploadCollection({ title: "Shots" }, [fileA, fileB]);
    expect(capturedPath).toBe("/api/v1/uploads/collections");
    const colParts = parseRawMultipart(capturedContentType, await capturedBlob!.text());
    expect(colParts.length).toBe(3);
    expect(colParts[0].disposition).toBe('form-data; name="metadata"');
    expect(colParts[0].disposition).not.toContain("filename=");
    expect(colParts[0].contentType).toBe("application/json");
    expect(JSON.parse(colParts[0].body)).toEqual({ title: "Shots" });
    expect(colParts[1].disposition).toBe('form-data; name="files"; filename="shot.png"');
    expect(colParts[1].contentType).toBe("image/png");
    expect(colParts[1].body).toBe("img");
    expect(colParts[2].disposition).toBe('form-data; name="files"; filename="notes.txt"');
    expect(colParts[2].contentType).toBe("application/octet-stream");
    expect(colParts[2].body).toBe("raw");

    const downloaded = await client.getUpload({
      url_or_key: "aaaaaaaaaaaaaaaaaaaaaaaaaa",
      source: true,
    });
    expect(downloaded.filename).toBe("plan.md");
    expect(downloaded.objectKey).toBe("aaaaaaaaaaaaaaaaaaaaaaaaaa/plan.md");
    expect(await downloaded.blob.text()).toBe("hello");
  });

  test("buildMultipartBody sanitizes control characters and escapes quotes in header params", async () => {
    const built = buildMultipartBody([
      {
        name: 'meta"\r\nX-Injected: yes',
        contentType: "application/json\r\nEvil: true",
        body: '{"ok":true}',
      },
      {
        name: "files",
        filename: 'nested/bad"name\r\n.txt',
        contentType: "text/plain; charset=utf-8",
        body: new Uint8Array([97, 98, 99]),
      },
    ]);

    expect(built.boundary).toMatch(/^----airplan-[0-9a-f]{32}$/);
    const raw = await built.body.text();
    expect(raw).not.toContain("\nX-Injected:");
    expect(raw).not.toContain("\nEvil:");
    expect(raw).toContain('Content-Disposition: form-data; name="meta\\"X-Injected: yes"');
    expect(raw).toContain('name="files"; filename="bad\\"name.txt"');
    expect(raw).toContain("abc");
  });
});

describe("session and inspection generation guards", () => {
  function makeItem(id: string): UploadListItem {
    return manifestRecordToUploadItem({
      type: "upload",
      time: "2026-08-01T00:00:00Z",
      key: `${id}/plan.html`,
      marker_key: `${id}/.airplan.json`,
      url: `https://example.com/${id}/plan.html`,
      bucket: "plans",
      kind: "document",
      title: `Plan ${id}`,
    });
  }

  function makeInspection(id: string, isProtected = false): UploadInspection {
    return {
      state: "complete",
      id,
      marker_key: `${id}/.airplan.json`,
      objects: 1,
      bytes: 100,
      files: [],
      warnings: [],
      protected: isProtected,
    };
  }

  test("discards late inspection, protection, and download results after switching or closing", () => {
    const guard = createSessionInspectionGuard();
    const state = createInspectionViewState();
    const itemA = makeItem("aaaaaaaaaaaaaaaaaaaaaaaaaa");
    const itemB = makeItem("bbbbbbbbbbbbbbbbbbbbbbbbbb");

    const openA = beginInspectionOpen(state, guard, itemA);
    state.protectBusy = true;
    state.downloadingKey = "page:a";

    // Opening B immediately resets busy states from A and increments inspectionGeneration.
    const openB = beginInspectionOpen(state, guard, itemB);
    expect(state.targetItem?.id).toBe(itemB.id);
    expect(state.loading).toBe(true);
    expect(state.protectBusy).toBe(false);
    expect(state.downloadingKey).toBeNull();

    // Late completion / failure / finally from A must be discarded without mutating B.
    expect(
      applyInspectionOpenSuccess(
        state,
        guard,
        openA.session,
        openA.inspection,
        "token",
        makeInspection(itemA.id),
      ),
    ).toBe(false);
    expect(
      applyInspectionOpenError(
        state,
        guard,
        openA.session,
        openA.inspection,
        "token",
        "stale error A",
      ),
    ).toBe(false);
    expect(finishInspectionOpen(state, guard, openA.session, openA.inspection, "token")).toBe(
      false,
    );
    expect(state.data).toBeNull();
    expect(state.error).toBe("");
    expect(state.loading).toBe(true);

    // Current completion for B applies normally.
    expect(
      applyInspectionOpenSuccess(
        state,
        guard,
        openB.session,
        openB.inspection,
        "token",
        makeInspection(itemB.id),
      ),
    ).toBe(true);
    expect(finishInspectionOpen(state, guard, openB.session, openB.inspection, "token")).toBe(true);
    expect(state.data?.id).toBe(itemB.id);
    expect(state.loading).toBe(false);

    // Late protection / download errors for stale inspection or after closing / signing out are discarded.
    expect(shouldTriggerInspectionDownload(guard, openB.session, openB.inspection, "token")).toBe(
      true,
    );
    expect(shouldTriggerInspectionDownload(guard, openA.session, openA.inspection, "token")).toBe(
      false,
    );

    state.protectBusy = true;
    state.downloadingKey = "page:b";
    clearInspectionViewState(state, guard);
    expect(state.targetItem).toBeNull();
    expect(state.protectBusy).toBe(false);
    expect(state.downloadingKey).toBeNull();
    expect(shouldTriggerInspectionDownload(guard, openB.session, openB.inspection, "token")).toBe(
      false,
    );

    expect(
      applyProtectionUpdateSuccess(
        state,
        guard,
        openB.session,
        openB.inspection,
        "token",
        "Protected",
        makeInspection(itemB.id, true),
      ),
    ).toBe(false);
    expect(
      applyProtectionUpdateError(
        state,
        guard,
        openB.session,
        openB.inspection,
        "token",
        "protect err",
      ),
    ).toBe(false);
    expect(state.error).toBe("");
    expect(
      applyDownloadError(state, guard, openB.session, openB.inspection, "token", "download err"),
    ).toBe(false);
    expect(finishProtectionUpdate(state, guard, openB.session, openB.inspection, "token")).toBe(
      false,
    );
    expect(finishDownload(state, guard, openB.session, openB.inspection, "token")).toBe(false);

    // Opening C then bumping session / signing out discards C too.
    const openC = beginInspectionOpen(state, guard, itemA);
    bumpSessionGeneration(guard);
    expect(
      applyInspectionOpenSuccess(
        state,
        guard,
        openC.session,
        openC.inspection,
        "token",
        makeInspection(itemA.id),
      ),
    ).toBe(false);
    expect(
      applyInspectionOpenSuccess(
        state,
        guard,
        guard.sessionGeneration,
        guard.inspectionGeneration,
        "signed-out",
        makeInspection(itemA.id),
      ),
    ).toBe(false);
  });
});

describe("two-phase purge state machine", () => {
  function makePreview(ids: string[]): PurgePreview {
    return {
      candidates: ids.map((id) => ({
        upload_id: id,
        record: {
          type: "upload",
          time: "2026-08-01T00:00:00Z",
          key: `${id}/plan.html`,
          marker_key: `${id}/.airplan.json`,
          slug: `slug-${id.slice(0, 4)}`,
        },
        warnings: [],
      })),
      protected: [],
      versioned: [],
      invalid: 0,
      warnings: [],
    };
  }

  test("invalidates stale preview on refresh/failure and binds execution to reviewed snapshot", () => {
    const guard = createSessionInspectionGuard();
    const state = createPurgeFlowState();
    state.includeVersioned = false;

    const gen1 = beginPurgePreview(state);
    expect(
      applyPurgePreviewSuccess(
        state,
        guard,
        gen1,
        guard.sessionGeneration,
        "token",
        makePreview(["aaaaaaaaaaaaaaaaaaaaaaaaaa", "bbbbbbbbbbbbbbbbbbbbbbbbbb"]),
        false,
      ),
    ).toBe(true);
    expect(state.reviewed?.selectedIDs.size).toBe(2);

    // Unchecking one candidate leaves B selected and clears any pending confirmation.
    expect(stagePurgeConfirmation(state)).toBe(true);
    expect(state.pendingConfirm?.uploadIDs).toHaveLength(2);
    togglePurgeCandidate(state, "aaaaaaaaaaaaaaaaaaaaaaaaaa", false);
    expect(state.pendingConfirm).toBeNull();
    expect(state.reviewed?.selectedIDs.has("aaaaaaaaaaaaaaaaaaaaaaaaaa")).toBe(false);

    // Stage confirmation with only B and includeVersioned=false captured.
    expect(stagePurgeConfirmation(state)).toBe(true);
    expect(state.pendingConfirm).toEqual({
      uploadIDs: ["bbbbbbbbbbbbbbbbbbbbbbbbbb"],
      includeVersioned: false,
    });

    // Mutating filter controls invalidates open confirmation.
    state.includeVersioned = true;
    expect(invalidatePurgeConfirmation(state)).toBe(true);
    expect(state.pendingConfirm).toBeNull();

    // Starting a new preview immediately clears prior reviewed candidates, confirm, result, and error.
    state.error = "old error";
    state.result = { items: [] };
    expect(stagePurgeConfirmation(state)).toBe(true);
    const gen2 = beginPurgePreview(state);
    expect(state.reviewed).toBeNull();
    expect(state.pendingConfirm).toBeNull();
    expect(state.result).toBeNull();
    expect(state.error).toBe("");

    // Late response for gen1 is discarded.
    expect(
      applyPurgePreviewSuccess(
        state,
        guard,
        gen1,
        guard.sessionGeneration,
        "token",
        makePreview(["cccccccccccccccccccccccccc"]),
        false,
      ),
    ).toBe(false);
    expect(state.reviewed).toBeNull();

    // gen2 arrives with includeVersioned=true captured at request time.
    expect(
      applyPurgePreviewSuccess(
        state,
        guard,
        gen2,
        guard.sessionGeneration,
        "token",
        makePreview(["dddddddddddddddddddddddddd"]),
        true,
      ),
    ).toBe(true);
    finishPurgePreview(state, guard, gen2, guard.sessionGeneration, "token");

    // Re-select / clear helpers clear confirmation cleanly.
    clearPurgeCandidates(state);
    expect(state.reviewed?.selectedIDs.size).toBe(0);
    expect(stagePurgeConfirmation(state)).toBe(false);
    selectAllPurgeCandidates(state);
    expect(stagePurgeConfirmation(state)).toBe(true);

    // Change live checkbox state AFTER staging? Execution still uses the snapshot from stagePurgeConfirmation.
    state.includeVersioned = false;
    const started = beginPurgeExecute(state);
    expect(started).not.toBeNull();
    expect(started?.plan).toEqual({
      uploadIDs: ["dddddddddddddddddddddddddd"],
      includeVersioned: true,
    });

    const execResult: PurgeResult = {
      items: [{ upload_id: "dddddddddddddddddddddddddd" }],
    };
    expect(
      applyPurgeExecuteSuccess(
        state,
        guard,
        started!.generation,
        guard.sessionGeneration,
        "token",
        execResult,
      ),
    ).toBe(true);
    expect(state.reviewed).toBeNull();
    expect(state.pendingConfirm).toBeNull();
    expect(state.result).toEqual(execResult);
    finishPurgeExecute(state, guard, started!.generation, guard.sessionGeneration, "token");
    expect(state.executeBusy).toBe(false);

    resetPurgeFlowState(state);
    expect(state.result).toBeNull();
  });

  test("invalidates both in-flight previews and reviewed candidates on filter edits", () => {
    const guard = createSessionInspectionGuard();
    const state = createPurgeFlowState();
    state.includeVersioned = true;

    // 1. Editing a filter while previewPurge is in flight clears previewBusy & rejects late response.
    const inFlightGen = beginPurgePreview(state);
    state.previewBusy = true;
    state.includeVersioned = false;
    expect(invalidatePurgePreview(state)).toBe(true);
    expect(state.previewBusy).toBe(false);
    expect(state.reviewed).toBeNull();
    expect(state.pendingConfirm).toBeNull();

    expect(
      applyPurgePreviewSuccess(
        state,
        guard,
        inFlightGen,
        guard.sessionGeneration,
        "token",
        makePreview(["aaaaaaaaaaaaaaaaaaaaaaaaaa"]),
        true,
      ),
    ).toBe(false);
    expect(
      applyPurgePreviewError(
        state,
        guard,
        inFlightGen,
        guard.sessionGeneration,
        "token",
        "late error",
      ),
    ).toBe(false);
    expect(finishPurgePreview(state, guard, inFlightGen, guard.sessionGeneration, "token")).toBe(
      false,
    );
    expect(state.reviewed).toBeNull();
    expect(state.pendingConfirm).toBeNull();
    expect(state.error).toBe("");

    // 2. Editing a filter after preview completes clears reviewed candidates & confirmation.
    const nextGen = beginPurgePreview(state);
    expect(
      applyPurgePreviewSuccess(
        state,
        guard,
        nextGen,
        guard.sessionGeneration,
        "token",
        makePreview(["bbbbbbbbbbbbbbbbbbbbbbbbbb"]),
        false,
      ),
    ).toBe(true);
    expect(stagePurgeConfirmation(state)).toBe(true);
    expect(state.reviewed).not.toBeNull();
    expect(state.pendingConfirm).not.toBeNull();

    state.slug = "other-*";
    expect(invalidatePurgePreview(state)).toBe(true);
    expect(state.reviewed).toBeNull();
    expect(state.pendingConfirm).toBeNull();
    expect(stagePurgeConfirmation(state)).toBe(false);
    expect(beginPurgeExecute(state)).toBeNull();

    // No-op filter edit when already clean returns false.
    expect(invalidatePurgePreview(state)).toBe(false);
  });
});

describe("uploads cross-source cache invalidation and draft guards", () => {
  test("invalidates both sources and discards stale in-flight list completions", () => {
    const guard = createSessionInspectionGuard();
    const cache = createUploadsCacheState();
    const itemA = manifestRecordToUploadItem({
      type: "upload",
      time: "2026-08-01T00:00:00Z",
      key: "aaaaaaaaaaaaaaaaaaaaaaaaaa/plan.html",
      marker_key: "aaaaaaaaaaaaaaaaaaaaaaaaaa/.airplan.json",
    });

    const mLoad1 = beginUploadsLoad(cache, "manifest");
    expect(
      applyUploadsLoadSuccess(
        cache,
        guard,
        "manifest",
        mLoad1.requestGen,
        guard.sessionGeneration,
        "token",
        [itemA],
        [],
      ),
    ).toBe(true);
    finishUploadsLoad(
      cache,
      guard,
      "manifest",
      mLoad1.requestGen,
      guard.sessionGeneration,
      "token",
    );

    const sLoad1 = beginUploadsLoad(cache, "storage");
    expect(
      applyUploadsLoadSuccess(
        cache,
        guard,
        "storage",
        sLoad1.requestGen,
        guard.sessionGeneration,
        "token",
        [itemA],
        [],
      ),
    ).toBe(true);
    finishUploadsLoad(cache, guard, "storage", sLoad1.requestGen, guard.sessionGeneration, "token");

    expect(cache.manifest.loaded).toBe(true);
    expect(cache.storage.loaded).toBe(true);

    // Manifest-only invalidation (e.g. non-dry-run sync) leaves storage loaded.
    invalidateUploadsCacheState(cache, ["manifest"]);
    expect(cache.manifest.loaded).toBe(false);
    expect(cache.storage.loaded).toBe(true);

    // Start an in-flight storage load, then invalidate both caches (e.g. upload/delete/protect/purge).
    const sLoad2 = beginUploadsLoad(cache, "storage");
    expect(cache.storage.loading).toBe(true);
    invalidateUploadsCacheState(cache);
    expect(cache.manifest.loaded).toBe(false);
    expect(cache.storage.loaded).toBe(false);
    expect(cache.storage.loading).toBe(false);

    // Stale sLoad2 completion/error/finally must be ignored.
    expect(
      applyUploadsLoadSuccess(
        cache,
        guard,
        "storage",
        sLoad2.requestGen,
        guard.sessionGeneration,
        "token",
        [],
        [],
      ),
    ).toBe(false);
    expect(
      applyUploadsLoadError(
        cache,
        guard,
        "storage",
        sLoad2.requestGen,
        guard.sessionGeneration,
        "token",
        "stale error",
      ),
    ).toBe(false);
    expect(
      finishUploadsLoad(
        cache,
        guard,
        "storage",
        sLoad2.requestGen,
        guard.sessionGeneration,
        "token",
      ),
    ).toBe(false);
    expect(cache.storage.error).toBe("");

    resetUploadsCacheState(cache);
    expect(cache.manifest.items).toEqual([]);
    expect(cache.storage.items).toEqual([]);
  });

  test("publish draft helpers clear only matching submitted drafts", () => {
    const fileA = new File(["a"], "a.md");
    const fileB = new File(["b"], "b.md");

    expect(
      shouldClearDocumentDraft(
        { inputMode: "write", content: "# Draft", file: null },
        { inputMode: "write", content: "# Draft", file: null },
      ),
    ).toBe(true);
    expect(
      shouldClearDocumentDraft(
        { inputMode: "write", content: "# Draft", file: null },
        { inputMode: "write", content: "# Edited", file: null },
      ),
    ).toBe(false);
    expect(
      shouldClearDocumentDraft(
        { inputMode: "file", content: "", file: fileA },
        { inputMode: "file", content: "", file: fileA },
      ),
    ).toBe(true);
    expect(
      shouldClearDocumentDraft(
        { inputMode: "file", content: "", file: fileA },
        { inputMode: "file", content: "", file: fileB },
      ),
    ).toBe(false);

    expect(shouldClearCollectionDraft([fileA, fileB], [fileA, fileB])).toBe(true);
    expect(shouldClearCollectionDraft([fileA], [fileA, fileB])).toBe(false);
    expect(shouldClearCollectionDraft([fileA], [fileB])).toBe(false);
  });
});
