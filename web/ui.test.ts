import { describe, expect, test } from "bun:test";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

import {
  AirplanAPIClient,
  AirplanAPIError,
  buildCLIConfigSnippet,
  buildMCPConfigSnippet,
  buildMCPURL,
  filterUploads,
  formatAPIError,
  formatBytes,
  formatTimestamp,
  manifestRecordToUploadItem,
  parseContentDispositionFilename,
  reduceManifestRecords,
  remoteUploadToUploadItem,
  safeExternalURL,
  sanitizeDownloadFilename,
  sortUploads,
  uploadDirectoryKey,
  type FetchLike,
  type ManifestRecord,
  type Problem,
  type RemoteUpload,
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

  test("sends multipart uploads with non-file metadata part and parses download filenames", async () => {
    let capturedPath = "";
    let capturedForm: FormData | null = null;

    const fakeFetch: FetchLike = async (input, init) => {
      capturedPath =
        typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      if (
        capturedPath === "/api/v1/uploads/documents" ||
        capturedPath === "/api/v1/uploads/collections"
      ) {
        capturedForm = init?.body as FormData;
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
      { filename: "plan.md", content: "# Hello\n" },
    );
    expect(capturedPath).toBe("/api/v1/uploads/documents");
    expect(typeof capturedForm!.get("metadata")).toBe("string");
    expect(JSON.parse(capturedForm!.get("metadata") as string)).toEqual({
      name: "plan.md",
      format: "md",
      title: "My Plan",
    });
    expect(capturedForm!.get("document")).toBeTruthy();

    const fileA = new File(["img"], "dir/shot.png", { type: "image/png" });
    await client.uploadCollection({ title: "Shots" }, [fileA]);
    expect(capturedPath).toBe("/api/v1/uploads/collections");
    expect(typeof capturedForm!.get("metadata")).toBe("string");
    const serializedForm = await new Response(capturedForm!).text();
    expect(serializedForm).toContain('name="files"; filename="shot.png"');
    expect(serializedForm).not.toContain('filename="dir/shot.png"');

    const downloaded = await client.getUpload({
      url_or_key: "aaaaaaaaaaaaaaaaaaaaaaaaaa",
      source: true,
    });
    expect(downloaded.filename).toBe("plan.md");
    expect(downloaded.objectKey).toBe("aaaaaaaaaaaaaaaaaaaaaaaaaa/plan.md");
    expect(await downloaded.blob.text()).toBe("hello");
  });
});
