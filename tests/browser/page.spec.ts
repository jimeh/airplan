import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

import { expect, test as base, type Locator, type Page } from "@playwright/test";

import { binaryPath, cleanEnv, fixtureBinaryPath, repoRoot } from "./airplan-binary.ts";

const execFileAsync = promisify(execFile);
const here = dirname(fileURLToPath(import.meta.url));
const fixturePath = join(here, "testdata", "smoke.md");
const bundleFixtureRoot = join(here, "testdata", "bundle");
const sourceFixturePath = join(
  repoRoot,
  "airplan",
  "testdata",
  "TestRenderMarkdownGolden",
  "upload_example_go.html",
);
const expectedCode = "const answer = 42;\nconsole.log(answer);\n";
const mermaidModule = `
let theme = 'github-light';
let themeVariables = {};
function escapeHTML(value) {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}
export default {
  initialize(config) {
    globalThis.__airplanMermaidOptions = config;
    theme = config.themeVariables.airplanTheme;
    themeVariables = config.themeVariables;
    (globalThis.__airplanMermaidThemeCSS ||= {})[theme] = config.themeCSS ?? null;
  },
  async render(id, source) {
    const name = theme;
    const renderThemeVariables = { ...themeVariables };
    globalThis.__airplanMermaidRenders ||= {};
    globalThis.__airplanMermaidRenders[name] = (globalThis.__airplanMermaidRenders[name] || 0) + 1;
    if (globalThis.__airplanMermaidStartupTheme && !globalThis.__airplanMermaidStartupThemeSent) {
      globalThis.__airplanMermaidStartupThemeSent = true;
      setTimeout(() => window.dispatchEvent(new CustomEvent('airplan:themechange', {
        detail: {
          mode: 'light', resolvedMode: 'light',
          theme: globalThis.__airplanMermaidStartupTheme, variant: 'light',
        },
      })), 5);
    }
    if (globalThis.__airplanMermaidStartupPrint && !globalThis.__airplanMermaidStartupPrintSent) {
      globalThis.__airplanMermaidStartupPrintSent = true;
      setTimeout(() => window.dispatchEvent(new Event('beforeprint')), 5);
    }
    if (globalThis.__airplanMermaidDelay) {
      await new Promise((resolve) => setTimeout(resolve, globalThis.__airplanMermaidDelay));
    }
    await globalThis.__airplanMermaidGates?.[name];
    if (name === 'tokyo-night') await new Promise((resolve) => setTimeout(resolve, 20));
    if (name === 'one-dark') throw new Error('intentional per-theme failure');
    if ((globalThis.__airplanMermaidFailTheme ?? name) === name &&
        globalThis.__airplanMermaidFailSource &&
        source.includes(globalThis.__airplanMermaidFailSource)) {
      throw new Error('intentional per-diagram failure');
    }
    const drawing = globalThis.__airplanMermaidDrawing;
    if (drawing) {
      return {
        svg: '<svg xmlns="http://www.w3.org/2000/svg" id="' + id + '" data-mermaid-theme="' + name +
          '" viewBox="0 0 ' + drawing.width + ' ' + drawing.height + '">' + drawing.body + '</svg>',
      };
    }
    return {
      svg: '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="240"' +
        ' viewBox="-80 -20 800 280" role="img" data-mermaid-theme="' + name +
        '" id="' + id + '" aria-labelledby="' + id + '-title ' + id +
        '-label" aria-describedby="' + id + '-desc">' +
        '<title id="' + id + '-title">Diagram</title>' +
        '<desc id="' + id + '-desc">Rendered Mermaid fixture</desc>' +
        '<defs><use href="#' + id + '-node"/><marker id="' + id + '-arrow"><path fill="' + renderThemeVariables.lineColor +
        '" d="M0 0L10 5L0 10z"/>' +
        '</marker><linearGradient id="' + id + '-gradient"><stop offset="0"/>' +
        '</linearGradient></defs><style>#' + id + '-node{fill:url(#' + id +
        '-gradient)}#' + id + '-label{font-weight:600}#' + id +
        '-node-extra{opacity:.5}</style>' +
        '<g id="' + id + '-node" aria-labelledby="' + id + '-label">' +
        '<rect x="18" y="72" width="580" height="96" rx="10" fill="' +
        renderThemeVariables.primaryColor + '" stroke="' + renderThemeVariables.primaryBorderColor + '"/>' +
        '<path d="M20 120H600" stroke="' + renderThemeVariables.lineColor +
        '" marker-end="url(#' + id + '-arrow)"/>' +
        '<a href="#' + id + '-node"><text id="' + id + '-label" x="24"' +
        ' y="112" fill="' + renderThemeVariables.textColor + '">' +
        escapeHTML(source) + '</text></a>' +
        '<foreignObject x="24" y="126" width="180" height="32">' +
        '<div xmlns="http://www.w3.org/1999/xhtml">HTML label</div>' +
        '</foreignObject></g></svg>',
      bindFunctions() {
        if (globalThis.__airplanMermaidFailBinding &&
            source.includes(globalThis.__airplanMermaidFailBinding) &&
            (globalThis.__airplanMermaidFailBindingTheme ?? name) === name) {
          throw new Error('intentional binding failure');
        }
      },
    };
  },
};
`;
const failureNote = "This diagram could not be drawn. Its source is shown instead.";
const legacyThemePage = `<!doctype html><html><body>
<button type="button" id="legacy-dark">Use legacy dark</button>
<script>document.querySelector('#legacy-dark').addEventListener('click', () => {
  localStorage.setItem('airplan-theme', 'dark');
});</script></body></html>`;

let baseURL = "";
let bundleURL = "";
let collectionURL = "";
let customURL = "";
let fixedURL = "";
let fixedCollectionURL = "";
let subsetURL = "";
let collectionMembers = new Map<string, Buffer>();
let fixtureSource = "";
let mermaidURL = "";
let server: ReturnType<typeof createServer>;
let shortHTML = Buffer.alloc(0);
let shortURL = "";
let sourceURL = "";
let tempRoot = "";
let collectionHTML = Buffer.alloc(0);
let customHTML = Buffer.alloc(0);
let fixedHTML = Buffer.alloc(0);
let fixedCollectionHTML = Buffer.alloc(0);
let subsetHTML = Buffer.alloc(0);
let revisionHTML = Buffer.alloc(0);
let revisionNotesHTML = Buffer.alloc(0);
let revisionNotesSource = Buffer.alloc(0);
let revisionSingleHTML = Buffer.alloc(0);
let bundleMembers = new Map<string, Buffer>();
// One long bundle served under two directories that share an origin, and a
// bundle that declares its pages out of directory order.
const longBundlePrefixes = ["/long-a/", "/long-b/"];
const interleavedBundlePrefix = "/interleaved/";
let longBundleMembers = new Map<string, Buffer>();
let interleavedBundleMembers = new Map<string, Buffer>();

function railBundleMember(url: string | undefined) {
  const prefix = [...longBundlePrefixes, interleavedBundlePrefix].find((candidate) =>
    url?.startsWith(candidate),
  );
  if (!prefix) return null;
  const name = url!.slice(prefix.length);
  const members = prefix === interleavedBundlePrefix ? interleavedBundleMembers : longBundleMembers;
  const body = members.get(name);
  return body ? { body, name } : null;
}

async function readBundleOutput(outputPath: string) {
  const members = new Map<string, Buffer>();
  for (const name of await readdir(outputPath, { recursive: true })) {
    if (!extname(name)) continue;
    members.set(name.replaceAll("\\", "/"), await readFile(join(outputPath, name)));
  }
  return members;
}

const versionRequests: Array<{
  headers: import("node:http").IncomingHttpHeaders;
  url: string;
}> = [];

function isVersionManifestURL(url: string) {
  try {
    return new URL(url).pathname.endsWith("/.airplan-versions.json");
  } catch {
    return false;
  }
}

function isRevisionMarkerURL(url: string) {
  try {
    return new URL(url).pathname.endsWith("/.airplan.json");
  } catch {
    return false;
  }
}

function linkedBundlePage(
  source: Buffer,
  revision: number,
  chainID: string,
  logicalPath: string,
  entrypoint: string,
) {
  const html = source.toString();
  const versions = '<meta name="airplan-versions" content="../.airplan-versions.json">';
  if (!html.includes(versions)) throw new Error("bundle fixture lacks versions metadata");
  return html.replace(
    versions,
    versions +
      `\n<meta name="airplan-revision" content="${revision}">` +
      `\n<meta name="airplan-revision-chain" content="${chainID}">` +
      `\n<meta name="airplan-page-path" content="${logicalPath}">` +
      `\n<meta name="airplan-entrypoint" content="${entrypoint}">`,
  );
}

const test = base.extend({
  page: async ({ page }, use) => {
    const errors: string[] = [];
    await page.route(mermaidURL, (route) =>
      route.fulfill({
        body: mermaidModule,
        contentType: "text/javascript; charset=utf-8",
      }),
    );
    page.on("pageerror", (error) => {
      errors.push(`page error: ${error.message}`);
    });
    page.on("response", (response) => {
      if (response.status() !== 404) return;
      if (isVersionManifestURL(response.url()) || isRevisionMarkerURL(response.url())) return;
      errors.push(`response error: 404 ${response.url()}`);
    });
    page.on("console", (message) => {
      if (message.type() === "error") {
        if (
          message.text() ===
          "Failed to load resource: the server responded with a status of 404 (Not Found)"
        ) {
          return;
        }
        errors.push(`console error: ${message.text()}`);
      }
    });

    await use(page);
    expect(errors, "the rendered page emitted browser errors").toEqual([]);
  },
});

test.beforeAll(async () => {
  if (!existsSync(binaryPath)) {
    throw new Error(
      `${binaryPath} is missing; it is built by ` +
        "tests/browser/global-setup.ts, which runs only when Playwright " +
        "uses this repository's playwright.config.ts",
    );
  }
  tempRoot = await mkdtemp(join(tmpdir(), "airplan-browser-"));
  fixtureSource = await readFile(fixturePath, "utf8");
  const outputPath = join(tempRoot, "index.html");
  const shortFixturePath = join(tempRoot, "short.md");
  const shortOutputPath = join(tempRoot, "short.html");
  const collectionOutputPath = join(tempRoot, "collection.html");
  const customOutputPath = join(tempRoot, "custom.html");
  const fixedOutputPath = join(tempRoot, "fixed.html");
  const fixedCollectionOutputPath = join(tempRoot, "fixed-collection.html");
  const subsetOutputPath = join(tempRoot, "subset.html");
  const revisionOutputPath = join(tempRoot, "revision.html");
  const bundleOutputPath = join(tempRoot, "bundle");
  const configRoot = join(tempRoot, "config");
  const env = cleanEnv();
  env.XDG_CONFIG_HOME = configRoot;

  await writeFile(
    shortFixturePath,
    "# Short document\n\n## First section\n\nFirst.\n\n## Last section\n\nLast.\n",
  );

  // The binary is built once by the global setup; running it here keeps
  // this hook well inside its timeout even on a cold Go cache.
  await execFileAsync(
    binaryPath,
    ["preview", "--repo", "none", "--output", outputPath, fixturePath],
    { cwd: repoRoot, env },
  );
  await execFileAsync(
    binaryPath,
    ["preview", "--repo", "none", "--output", shortOutputPath, shortFixturePath],
    { cwd: repoRoot, env },
  );
  await execFileAsync(
    binaryPath,
    [
      "preview",
      "--repo",
      "none",
      "--slug",
      "index",
      "--page",
      "docs/design.md",
      "--page",
      "examples/server.go",
      "--output-dir",
      bundleOutputPath,
      "README.md",
    ],
    { cwd: bundleFixtureRoot, env },
  );
  const longSourceRoot = join(tempRoot, "long-bundle-source");
  const longOutputPath = join(tempRoot, "long-bundle");
  const longPages: string[] = [];
  await mkdir(join(longSourceRoot, "guide"), { recursive: true });
  await writeFile(join(longSourceRoot, "README.md"), "# Long bundle overview\n\nEntry.\n");
  const paragraphs = (count: number) =>
    Array.from({ length: count }, (_, line) => `Paragraph ${line + 1}.`).join("\n\n");
  for (let index = 1; index <= 14; index++) {
    const name = `a${String(index).padStart(2, "0")}.md`;
    // This root page has a deep fragment target with room below it. Its item
    // keeps room around it both from the top and a little below it.
    const body =
      index === 5 ? `${paragraphs(120)}\n\n## Deep target\n\n${paragraphs(60)}\n` : "Body.\n";
    await writeFile(join(longSourceRoot, name), `# Root page ${name.slice(1, 3)}\n\n${body}`);
    longPages.push(name);
  }
  for (let index = 1; index <= 15; index++) {
    const name = `guide/g${String(index).padStart(2, "0")}.md`;
    await writeFile(join(longSourceRoot, name), `# Guide page ${name.slice(7, 9)}\n\nBody.\n`);
    longPages.push(name);
  }
  await execFileAsync(
    binaryPath,
    [
      "preview",
      "--repo",
      "none",
      "--slug",
      "index",
      ...longPages.flatMap((name) => ["--page", name]),
      "--output-dir",
      longOutputPath,
      "README.md",
    ],
    { cwd: longSourceRoot, env },
  );
  // The list groups pages under the directory where they first appear, so
  // Notes follows the whole guide directory even though it is declared between
  // Guide 01 and Guide 02. The footer still follows the list: Guide 01 links
  // to Page a08 and Guide 02, and Notes links to Guide 04 and Page b01.
  const interleavedSourceRoot = join(tempRoot, "interleaved-bundle-source");
  const interleavedOutputPath = join(tempRoot, "interleaved-bundle");
  const numbered = (count: number, from: number, name: (n: string) => [string, string]) =>
    Array.from({ length: count }, (_, index) => name(String(from + index).padStart(2, "0")));
  const interleavedPages = [
    ...numbered(8, 1, (n) => [`a${n}.md`, `Page a${n}`]),
    ["guide/g01.md", "Guide 01"],
    ["notes.md", "Notes"],
    ...numbered(3, 2, (n) => [`guide/g${n}.md`, `Guide ${n}`]),
    ...numbered(9, 1, (n) => [`b${n}.md`, `Page b${n}`]),
  ];
  await mkdir(join(interleavedSourceRoot, "guide"), { recursive: true });
  await writeFile(join(interleavedSourceRoot, "README.md"), "# Interleaved overview\n\nEntry.\n");
  for (const [name, title] of interleavedPages) {
    // Authored links reusing the footer's class names must not be taken for
    // the generated Previous and Next links.
    const decoyTarget = name.startsWith("guide/") ? "../b09.html" : "b09.html";
    const decoys =
      name === "guide/g01.md" || name === "notes.md"
        ? `<a class="page-sequence-previous" href="${decoyTarget}">Decoy back</a>\n` +
          `<a class="page-sequence-next" href="${decoyTarget}">Decoy on</a>\n\n`
        : "";
    await writeFile(join(interleavedSourceRoot, name), `# ${title}\n\n${decoys}Body.\n`);
  }
  await execFileAsync(
    binaryPath,
    [
      "preview",
      "--repo",
      "none",
      "--slug",
      "index",
      ...interleavedPages.flatMap(([name]) => ["--page", name]),
      "--output-dir",
      interleavedOutputPath,
      "README.md",
    ],
    { cwd: interleavedSourceRoot, env },
  );
  const subsetConfigPath = join(tempRoot, "subset-config", "airplan.toml");
  await mkdir(dirname(subsetConfigPath), { recursive: true });
  await writeFile(
    subsetConfigPath,
    `available_themes = ["tokyo-night", "one-dark"]
light_theme = "one-dark"
dark_theme = "tokyo-night"
`,
  );
  await execFileAsync(
    binaryPath,
    [
      "preview",
      "--config",
      subsetConfigPath,
      "--repo",
      "none",
      "--output",
      subsetOutputPath,
      fixturePath,
    ],
    { cwd: repoRoot, env },
  );
  const fixedConfigPath = join(tempRoot, "fixed-config", "airplan.toml");
  await mkdir(dirname(fixedConfigPath), { recursive: true });
  await writeFile(fixedConfigPath, `theme = "tokyo-night"\n`);
  await execFileAsync(
    binaryPath,
    [
      "preview",
      "--config",
      fixedConfigPath,
      "--repo",
      "none",
      "--output",
      fixedOutputPath,
      fixturePath,
    ],
    { cwd: repoRoot, env },
  );
  await execFileAsync(fixtureBinaryPath, [revisionOutputPath], {
    cwd: repoRoot,
    env,
  });
  await writeFile(
    join(tempRoot, "shot.svg"),
    '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20">' +
      '<rect width="20" height="20" fill="green"/></svg>',
  );
  await writeFile(join(tempRoot, "demo.webm"), "video fixture");
  await writeFile(join(tempRoot, "sound.ogg"), "audio fixture");
  await writeFile(join(tempRoot, "notes.bin"), "generic fixture");
  await execFileAsync(
    binaryPath,
    [
      "preview",
      "--config",
      fixedConfigPath,
      "--files",
      "--repo",
      "none",
      "--output",
      fixedCollectionOutputPath,
      join(tempRoot, "notes.bin"),
    ],
    { cwd: repoRoot, env },
  );
  await execFileAsync(
    binaryPath,
    [
      "preview",
      "--files",
      "--repo",
      "https://github.com/jimeh/airplan",
      "--title",
      "<Evidence & results>",
      "--output",
      collectionOutputPath,
      join(tempRoot, "shot.svg"),
      join(tempRoot, "demo.webm"),
      join(tempRoot, "sound.ogg"),
      join(tempRoot, "notes.bin"),
    ],
    { cwd: repoRoot, env },
  );
  const customConfigPath = join(tempRoot, "custom-config", "airplan.toml");
  await mkdir(dirname(customConfigPath), { recursive: true });
  await writeFile(
    customConfigPath,
    `light_theme = "custom-dark"
dark_theme = "github-light"

[themes.custom-dark]
name = "Custom Dark"
variant = "dark"
background = "#101010"
foreground = "#eeeeee"
muted = "#aaaaaa"
accent = "#6699ff"
accent_foreground = "#101010"
border = "#444444"
surface = "#202020"
surface_emphasis = "#303030"
info = "#55bbdd"
success = "#66bb77"
important = "#bb88ee"
warning = "#ddbb55"
danger = "#ee6677"
syntax = "derived"
`,
  );
  await execFileAsync(
    binaryPath,
    [
      "preview",
      "--config",
      customConfigPath,
      "--repo",
      "none",
      "--output",
      customOutputPath,
      fixturePath,
    ],
    { cwd: repoRoot, env },
  );
  const html = await readFile(outputPath);
  shortHTML = await readFile(shortOutputPath);
  collectionHTML = await readFile(collectionOutputPath);
  customHTML = await readFile(customOutputPath);
  fixedHTML = await readFile(fixedOutputPath);
  fixedCollectionHTML = await readFile(fixedCollectionOutputPath);
  subsetHTML = await readFile(subsetOutputPath);
  revisionHTML = await readFile(revisionOutputPath);
  revisionNotesHTML = await readFile(join(tempRoot, "notes.html"));
  revisionNotesSource = await readFile(join(tempRoot, "notes.md"));
  revisionSingleHTML = await readFile(join(tempRoot, "single.html"));
  bundleMembers = new Map([
    ["/bundle/index.html", await readFile(join(bundleOutputPath, "index.html"))],
    ["/bundle/docs/design.html", await readFile(join(bundleOutputPath, "docs", "design.html"))],
    [
      "/bundle/examples/server.go.html",
      await readFile(join(bundleOutputPath, "examples", "server.go.html")),
    ],
  ]);
  longBundleMembers = await readBundleOutput(longOutputPath);
  interleavedBundleMembers = await readBundleOutput(interleavedOutputPath);
  collectionMembers = new Map([
    ["/demo.webm", await readFile(join(tempRoot, "demo.webm"))],
    ["/sound.ogg", await readFile(join(tempRoot, "sound.ogg"))],
    ["/notes.bin", await readFile(join(tempRoot, "notes.bin"))],
  ]);
  const sourceHTML = await readFile(sourceFixturePath);
  const match = html.toString().match(/(https:\/\/[^"']+\/mermaid[^"']+\.mjs)/);
  if (!match) throw new Error("rendered fixture has no Mermaid module URL");
  [, mermaidURL] = match;

  server = createServer(async (request, response) => {
    let body;
    if (request.url === "/") {
      body = html;
    } else if (request.url === "/short") {
      body = shortHTML;
    } else if (request.url === "/source") {
      body = sourceHTML;
    } else if (request.url === `/${"r".repeat(26)}/plan.html`) {
      body = revisionHTML;
    } else if (request.url === `/${"r".repeat(26)}/notes.html`) {
      body = revisionNotesHTML;
    } else if (request.url === `/${"r".repeat(26)}/notes.md`) {
      response.writeHead(200, { "Content-Type": "text/markdown; charset=utf-8" });
      response.end(revisionNotesSource);
      return;
    } else if (request.url === `/${"t".repeat(26)}/single.html`) {
      body = revisionSingleHTML;
    } else if (request.url === `/${"r".repeat(26)}/.airplan-changes.diff`) {
      response.writeHead(200, { "Content-Type": "text/plain; charset=utf-8" });
      response.end("--- revision-1/plan.md\n+++ revision-2/plan.md\n");
      return;
    } else if (request.url && /^\/[a-z2-7]{26}\/plan\.html$/.test(request.url)) {
      body = html;
    } else if (request.url && bundleMembers.has(request.url)) {
      body = bundleMembers.get(request.url);
      response.writeHead(200, {
        "Cache-Control": "no-store",
        "Content-Type": "text/html; charset=utf-8",
      });
      response.end(body);
      return;
    } else if (railBundleMember(request.url)) {
      const { body, name } = railBundleMember(request.url)!;
      response.writeHead(200, {
        "Cache-Control": "no-store",
        "Content-Type": name.endsWith(".html")
          ? "text/html; charset=utf-8"
          : "text/markdown; charset=utf-8",
      });
      response.end(body);
      return;
    } else if (request.url === "/collection") {
      body = collectionHTML;
    } else if (request.url === "/custom") {
      body = customHTML;
    } else if (request.url === "/subset") {
      body = subsetHTML;
    } else if (request.url === "/fixed") {
      body = fixedHTML;
    } else if (request.url === "/fixed-collection") {
      body = fixedCollectionHTML;
    } else if (request.url === "/legacy-theme") {
      body = Buffer.from(legacyThemePage);
    } else if (request.url === "/shot.svg") {
      body = await readFile(join(tempRoot, "shot.svg"));
      response.writeHead(200, { "Content-Type": "image/svg+xml" });
      response.end(body);
      return;
    } else if (request.url && collectionMembers.has(request.url)) {
      body = collectionMembers.get(request.url);
      response.writeHead(200, { "Content-Type": "application/octet-stream" });
      response.end(body);
      return;
    } else if (request.url?.startsWith("/.airplan-versions.json?")) {
      versionRequests.push({ url: request.url, headers: request.headers });
      response.writeHead(404).end();
      return;
    } else {
      response.writeHead(404).end();
      return;
    }
    response.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    response.end(body);
  });
  await new Promise<void>((resolve, reject) => {
    server!.once("error", reject);
    server!.listen(0, "127.0.0.1", resolve);
  });
  const address = server.address() as AddressInfo;
  baseURL = `http://127.0.0.1:${address.port}`;
  bundleURL = `${baseURL}/bundle/index.html`;
  collectionURL = `${baseURL}/collection`;
  customURL = `${baseURL}/custom`;
  subsetURL = `${baseURL}/subset`;
  shortURL = `${baseURL}/short`;
  fixedURL = `${baseURL}/fixed`;
  fixedCollectionURL = `${baseURL}/fixed-collection`;
  sourceURL = `${baseURL}/source`;
});

test("short documents keep the first ToC item active near the page top", async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 800 });
  await page.goto(shortURL);

  const viewportGeometry = await page.evaluate(() => ({
    clientHeight: document.documentElement.clientHeight,
    scrollHeight: document.documentElement.scrollHeight,
  }));
  expect(viewportGeometry.scrollHeight).toBe(viewportGeometry.clientHeight);

  const tocLinks = page.locator("#toc .toc-list a");
  await expect(tocLinks).toHaveCount(2);
  await expect(tocLinks.first()).toHaveClass(/active/);
  await expect(tocLinks.last()).not.toHaveClass(/active/);

  await page.setViewportSize({ width: 1400, height: 420 });
  await page.evaluate(() => window.scrollTo(0, 100));
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(100);
  await expect(tocLinks.first()).toHaveClass(/active/);
  await expect(tocLinks.last()).not.toHaveClass(/active/);
});

test("bundle pages use ordinary navigation and update both rails", async ({
  context,
  page,
}, testInfo) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: baseURL });
  await page.goto(bundleURL);
  await expect(page).toHaveTitle("Bundle overview");
  await expect(page.locator("pre.mermaid")).toHaveCount(0);

  const inlinePages = page.locator(".page-shell > .pages-nav");
  const openPages = page.getByRole("button", { name: "Open pages" });
  const pagesTrigger = page.locator(".pages-trigger");
  await expect(pagesTrigger).toHaveAttribute("aria-controls", "pages-popover");
  await expect(pagesTrigger).toHaveAttribute("popovertarget", "");
  expect(await pagesTrigger.getAttribute("aria-haspopup")).toBeNull();
  expect(
    await pagesTrigger.evaluate(
      (trigger) => (trigger as HTMLButtonElement).popoverTargetElement?.id,
    ),
  ).toBe("pages-popover");
  if (testInfo.project.name.startsWith("narrow-")) {
    await expect(inlinePages).toBeHidden();
    await expect(openPages).toBeVisible();
  } else {
    await expect(inlinePages).toBeVisible();
    await expect(openPages).toBeHidden();
    const columns = await page.evaluate(() => {
      const pages = document.querySelector(".pages-nav")!.getBoundingClientRect();
      const content = document.querySelector(".content")!.getBoundingClientRect();
      const toc = document.querySelector(".toc")!.getBoundingClientRect();
      return {
        contentLeft: content.left,
        contentRight: content.right,
        pagesRight: pages.right,
        tocLeft: toc.left,
      };
    });
    expect(columns.pagesRight).toBeLessThanOrEqual(columns.contentLeft);
    expect(columns.tocLeft).toBeGreaterThanOrEqual(columns.contentRight);
  }

  await expect(inlinePages.locator('a[aria-current="page"]')).toContainText("README.md");
  const selectedPageRadii = await inlinePages
    .locator('a[aria-current="page"]')
    .evaluate((selectedPage) => {
      const styles = getComputedStyle(selectedPage);
      return [
        styles.borderTopLeftRadius,
        styles.borderTopRightRadius,
        styles.borderBottomRightRadius,
        styles.borderBottomLeftRadius,
      ];
    });
  expect(selectedPageRadii).toEqual(["0px", "6px", "6px", "0px"]);
  await expect(inlinePages.locator(".pages-directory-label")).toHaveText(["docs", "examples"]);
  await expect(inlinePages.locator(".pages-directory-label .icon")).toHaveCount(2);
  await expect(inlinePages.locator("details, summary")).toHaveCount(0);
  await expect(page.locator("#toc .rail-title")).toHaveText("On this page");
  await expect(page.locator(".page-sequence-next")).toContainText("Design notes");
  const entryLifetime = await page.evaluate(
    () => (window as typeof window & { __airplanBundleLifetime?: string }).__airplanBundleLifetime,
  );
  expect(entryLifetime).toBeTruthy();

  if (testInfo.project.name.startsWith("narrow-")) {
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    const sequenceClearance = await page.locator("#rendered").evaluate(() => {
      const sequence = document.querySelector<HTMLElement>(".page-sequence")!;
      const trigger = document.querySelector<HTMLElement>(".toc-trigger")!;
      return trigger.getBoundingClientRect().top - sequence.getBoundingClientRect().bottom;
    });
    expect(sequenceClearance).toBeGreaterThanOrEqual(24);
    await page.evaluate(() => window.scrollTo(0, 0));

    await openPages.click();
    const popover = page.locator("#pages-popover");
    await expect(popover).toBeVisible();
    await expect(popover.locator('a[aria-current="page"]')).toContainText("README.md");
    await expect(popover.locator(".pages-directory-label")).toHaveText(["docs", "examples"]);
    await expect(popover.locator("details, summary")).toHaveCount(0);
    await expect(openPages).toHaveAttribute("aria-expanded", "true");
    await openPages.click();
    await expect(popover).toBeHidden();
    await openPages.click();
    await page.keyboard.press("Escape");
    await expect(popover).toBeHidden();
    await expect(openPages).toBeFocused();
    await openPages.click();
    await page.mouse.click(380, 820);
    await expect(popover).toBeHidden();
    await openPages.click();

    await page.setViewportSize({ width: 1400, height: 844 });
    await expect(popover).toBeHidden();
    await page.setViewportSize({ width: 390, height: 844 });
    await openPages.click();
    await expect(popover).toBeVisible();
    await Promise.all([
      page.waitForURL(`${baseURL}/bundle/docs/design.html`),
      popover.getByRole("link", { name: /Design notes/ }).click(),
    ]);
  } else {
    await Promise.all([
      page.waitForURL(`${baseURL}/bundle/docs/design.html`),
      inlinePages.getByRole("link", { name: /Design notes/ }).click(),
    ]);
  }

  await expect(page).toHaveTitle("Design notes");
  const designLifetime = await page.evaluate(
    () => (window as typeof window & { __airplanBundleLifetime?: string }).__airplanBundleLifetime,
  );
  expect(designLifetime).toBeTruthy();
  expect(designLifetime).not.toBe(entryLifetime);
  await expect
    .poll(() => page.evaluate(() => sessionStorage.getItem("airplan-bundle-authored-runs")))
    .toBe("2");
  await expect(page.locator(".page-shell > .pages-nav a[aria-current=page] .page-path")).toHaveText(
    "design.md",
  );
  await expect(
    page.locator(".page-shell > .pages-nav .pages-directory.is-current > .pages-directory-label"),
  ).toHaveText("docs");
  const documentBreadcrumb = testInfo.project.name.startsWith("narrow-")
    ? page.locator(".document-breadcrumb-header")
    : page.locator(".toolbar-breadcrumb");
  await expect(documentBreadcrumb).toBeVisible();
  await expect(documentBreadcrumb.locator(".document-breadcrumb-root .icon")).toHaveCount(1);
  await expect(documentBreadcrumb.locator(".document-breadcrumb-root")).toHaveAttribute(
    "aria-label",
    "Document bundle",
  );
  await expect(documentBreadcrumb.locator(".document-breadcrumb-root")).toHaveAttribute(
    "href",
    "../index.html",
  );
  await expect(documentBreadcrumb.locator(".document-breadcrumb-segment")).toHaveText([
    "docs",
    "design.md",
  ]);
  if (!testInfo.project.name.startsWith("narrow-")) {
    const toolbarCenters = await page.locator(".toolbar").evaluate((toolbar) => {
      const breadcrumb = toolbar.querySelector(".toolbar-breadcrumb")!.getBoundingClientRect();
      const actions = toolbar.querySelector(".toolbar-actions")!.getBoundingClientRect();
      return {
        actions: actions.top + actions.height / 2,
        breadcrumb: breadcrumb.top + breadcrumb.height / 2,
      };
    });
    expect(toolbarCenters.breadcrumb).toBeCloseTo(toolbarCenters.actions, 0);
  }
  await expect(page.locator(".document-breadcrumb-revision")).toHaveCount(0);
  await expect(page.locator("pre.mermaid > svg")).toHaveCount(1);
  await expect(page.locator(".page-sequence-previous")).toContainText("Bundle overview");
  await expect(page.locator(".page-sequence-next")).toContainText("server.go");

  const sourceButton = page.getByRole("button", { name: "Source view" });
  await sourceButton.click();
  await expect(page.locator("#source")).toBeVisible();
  await page.getByRole("button", { name: "Copy markdown" }).click();
  await expect
    .poll(() => page.evaluate(() => navigator.clipboard.readText()))
    .toContain("# Design notes");
  await page.getByRole("button", { name: "Read view" }).click();

  if (testInfo.project.name.startsWith("narrow-")) {
    await page.getByRole("button", { name: "Open table of contents" }).click();
    await page.locator("#toc-dialog").getByRole("link", { name: "Deep dive" }).click();
  } else {
    await page.locator("#toc").getByRole("link", { name: "Deep dive" }).click();
  }
  await expect(page).toHaveURL(`${baseURL}/bundle/docs/design.html#deep-dive`);
  await page.goBack();
  await expect(page).toHaveURL(`${baseURL}/bundle/docs/design.html`);
  await page.goBack();
  await expect(page).toHaveURL(bundleURL);
  await page.goForward();
  await expect(page).toHaveURL(`${baseURL}/bundle/docs/design.html`);
});

test("bundle toolbar stays sticky and keeps Pages left when rails collapse", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-light", "one project covers the medium breakpoint");

  await page.setViewportSize({ width: 1000, height: 640 });
  await page.goto(`${baseURL}/bundle/docs/design.html`);

  const topControls = page.locator(".top-controls");
  const pages = page.getByRole("button", { name: "Open pages" });
  await expect(page.locator(".page-shell > .pages-nav")).toBeHidden();
  await expect(pages).toBeVisible();
  await expect(page.locator(".toolbar-breadcrumb")).toBeHidden();
  await expect(page.locator(".document-breadcrumb-header")).toBeVisible();
  const layout = await topControls.evaluate((element) => {
    const styles = getComputedStyle(element);
    const toolbar = element.querySelector<HTMLElement>(".toolbar")!;
    const toolbarStyles = getComputedStyle(toolbar);
    const trigger = element.querySelector(".pages-trigger")!.getBoundingClientRect();
    const bounds = toolbar.getBoundingClientRect();
    return {
      backdropFilter: styles.backdropFilter,
      borderBottomWidth: styles.borderBottomWidth,
      position: styles.position,
      left: trigger.left - bounds.left,
      leftPadding: Number.parseFloat(toolbarStyles.paddingLeft),
    };
  });
  expect(layout.position).toBe("sticky");
  expect(layout.backdropFilter).toContain("blur(18px)");
  expect(layout.borderBottomWidth).toBe("0px");
  expect(layout.left).toBeCloseTo(layout.leftPadding, 0);

  await pages.click();
  const popover = page.locator("#pages-popover");
  await expect(popover).toBeVisible();
  for (const width of [1000, 520]) {
    await page.setViewportSize({ width, height: 640 });
    await expect
      .poll(() =>
        page.evaluate(() => {
          const toolbarBounds = document.querySelector(".toolbar")!.getBoundingClientRect();
          const popoverBounds = document.querySelector("#pages-popover")!.getBoundingClientRect();
          return popoverBounds.top - toolbarBounds.bottom;
        }),
      )
      .toBeCloseTo(8, 0);
  }

  const pagesPanelStyle = await popover.evaluate((element) => {
    const styles = getComputedStyle(element);
    const bounds = element.getBoundingClientRect();
    return {
      background: styles.backgroundColor,
      borderRadius: styles.borderRadius,
      boxShadow: styles.boxShadow,
      left: bounds.left,
      right: window.innerWidth - bounds.right,
    };
  });

  await pages.click();
  await expect(popover).toBeHidden();
  const appearanceTrigger = page.getByRole("button", { name: "Appearance" });
  await appearanceTrigger.click();
  const panelStyles = await page.evaluate(() => {
    const appearancePanel = getComputedStyle(document.querySelector(".appearance-panel")!);
    const appearanceBounds = document.querySelector(".appearance-panel")!.getBoundingClientRect();
    return {
      background: appearancePanel.backgroundColor,
      borderRadius: appearancePanel.borderRadius,
      boxShadow: appearancePanel.boxShadow,
      left: appearanceBounds.left,
      right: window.innerWidth - appearanceBounds.right,
    };
  });
  expect(pagesPanelStyle.background).toBe(panelStyles.background);
  expect(pagesPanelStyle.borderRadius).toBe(panelStyles.borderRadius);
  expect(pagesPanelStyle.boxShadow).toBe(panelStyles.boxShadow);
  expect(pagesPanelStyle.left).toBeCloseTo(panelStyles.left, 0);
  expect(pagesPanelStyle.right).toBeCloseTo(panelStyles.right, 0);
  await appearanceTrigger.click();

  for (const width of [1400, 1000]) {
    await page.setViewportSize({ width, height: 640 });
    await page.evaluate(() => window.scrollTo(0, 320));
    await expect
      .poll(() => topControls.evaluate((element) => element.getBoundingClientRect().top))
      .toBeCloseTo(0, 0);
    const stickyHeight = await page
      .locator("html")
      .evaluate((element) =>
        Number.parseFloat(getComputedStyle(element).getPropertyValue("--airplan-sticky-height")),
      );
    expect(stickyHeight).toBeCloseTo(
      await topControls.evaluate((element) => (element as HTMLElement).offsetHeight),
      0,
    );
  }
});

test("wide rail headings remain outside their scroll areas", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-light", "one wide project covers rail structure");

  await page.setViewportSize({ width: 1400, height: 240 });
  await page.goto(`${baseURL}/bundle/docs/design.html`);
  const pagesBounds = await page.locator(".pages-nav").boundingBox();
  const tocBounds = await page.locator(".toc").boundingBox();
  expect(pagesBounds).not.toBeNull();
  expect(tocBounds).not.toBeNull();
  expect(pagesBounds!.x + pagesBounds!.width).toBeLessThanOrEqual(tocBounds!.x);
  for (const selector of [".pages-nav", ".toc"]) {
    const rail = page.locator(selector);
    const result = await rail.evaluate((element) => {
      const title = element.querySelector<HTMLElement>(".rail-title")!;
      const list = element.querySelector<HTMLOListElement>("ol")!;
      const before = title.getBoundingClientRect().top;
      list.scrollTop = 48;
      return {
        railOverflow: getComputedStyle(element).overflowY,
        listOverflow: getComputedStyle(list).overflowY,
        titleTopBefore: before,
        titleTopAfter: title.getBoundingClientRect().top,
      };
    });
    expect(result.railOverflow).toBe("hidden");
    expect(result.listOverflow).toBe("auto");
    expect(result.titleTopAfter).toBeCloseTo(result.titleTopBefore, 0);
  }
});

for (const fixedNavbar of [true, false]) {
  test(`wide rails fit the viewport before scrolling with fixed navbar ${fixedNavbar ? "on" : "off"}`, async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop-light", "one wide project covers rail geometry");

    if (!fixedNavbar) {
      await page.addInitScript(() => localStorage.setItem("airplan-fixed-navbar", "false"));
    }
    await page.setViewportSize({ width: 1400, height: 200 });
    await page.goto(`${baseURL}/bundle/docs/design.html`);
    await expect(page.locator("html")).toHaveAttribute(
      "data-airplan-fixed-navbar",
      String(fixedNavbar),
    );
    const pagesList = page.locator(".page-shell > .pages-nav .pages-list");
    // The rail's height cap must be in effect, or fitting proves nothing.
    expect(await pagesList.evaluate((list) => list.scrollHeight > list.clientHeight)).toBe(true);

    for (const selector of [".pages-nav", ".toc"]) {
      const geometry = await page.locator(selector).evaluate((rail) => {
        const bounds = rail.getBoundingClientRect();
        const toolbar = document.querySelector(".top-controls")!.getBoundingClientRect();
        return {
          scrollY: window.scrollY,
          viewportHeight: document.documentElement.clientHeight,
          toolbarBottom: toolbar.bottom,
          railTop: bounds.top,
          railBottom: bounds.bottom,
          stuckTop: parseFloat(getComputedStyle(rail).top),
        };
      });
      expect(geometry.scrollY).toBe(0);
      expect(geometry.railTop).toBeGreaterThanOrEqual(geometry.toolbarBottom);
      expect(geometry.railBottom, selector).toBeLessThanOrEqual(geometry.viewportHeight);
      if (fixedNavbar) {
        // Resting where it sticks means scrolling never changes what fits.
        expect(geometry.railTop, selector).toBeCloseTo(geometry.stuckTop, 0);
      }
    }

    const lastLink = await pagesList.evaluate((list) => {
      list.scrollTop = list.scrollHeight;
      const links = list.querySelectorAll("a");
      const link = links[links.length - 1]!.getBoundingClientRect();
      return {
        scrollY: window.scrollY,
        viewportHeight: document.documentElement.clientHeight,
        listTop: list.getBoundingClientRect().top,
        listBottom: list.getBoundingClientRect().bottom,
        linkTop: link.top,
        linkBottom: link.bottom,
      };
    });
    expect(lastLink.scrollY).toBe(0);
    // A collapsed list would clip the link above its own bounds.
    expect(lastLink.linkTop).toBeGreaterThanOrEqual(lastLink.listTop - 1);
    expect(lastLink.linkBottom).toBeLessThanOrEqual(lastLink.listBottom + 1);
    expect(lastLink.linkBottom).toBeLessThanOrEqual(lastLink.viewportHeight);
  });
}

const pagesRailList = ".page-shell > .pages-nav .pages-list";
const wideRailViewport = { width: 1400, height: 800 };

function longBundleURL(name: string, prefix = longBundlePrefixes[0]) {
  return `${baseURL}${prefix}${name}`;
}

async function readPagesRail(page: Page) {
  return page.locator(pagesRailList).evaluate((list) => {
    const bounds = list.getBoundingClientRect();
    const links = Array.from(list.querySelectorAll("a"));
    const index = links.findIndex((link) => link.getAttribute("aria-current") === "page");
    const edges = (link: Element) => {
      const rect = link.getBoundingClientRect();
      return {
        bottom: rect.bottom - bounds.top - list.clientTop,
        name: link.textContent?.trim() ?? "",
        top: rect.top - bounds.top - list.clientTop,
      };
    };
    const entry = edges(links[index]);
    return {
      // The items before and after the current one, in list order. The
      // footer's Previous and Next always open these pages.
      adjacent: [links[index - 1], links[index + 1]].filter(Boolean).map(edges),
      clientHeight: list.clientHeight,
      entryBottom: entry.bottom,
      entryTop: entry.top,
      scrollHeight: list.scrollHeight,
      scrollTop: list.scrollTop,
      windowY: window.scrollY,
    };
  });
}

function expectCurrentEntryVisible(rail: Awaited<ReturnType<typeof readPagesRail>>) {
  expect(rail.entryTop).toBeGreaterThanOrEqual(-1);
  expect(rail.entryBottom).toBeLessThanOrEqual(rail.clientHeight + 1);
}

// A current item flush with an edge reads as the end of the list, so its
// neighbors must be in view too.
function expectAdjacentEntriesVisible(rail: Awaited<ReturnType<typeof readPagesRail>>) {
  expectCurrentEntryVisible(rail);
  for (const entry of rail.adjacent) {
    expect(entry.top, `${entry.name} starts in view`).toBeGreaterThanOrEqual(-1);
    expect(entry.bottom, `${entry.name} ends in view`).toBeLessThanOrEqual(rail.clientHeight + 1);
  }
}

function adjacentEntriesVisible(rail: Awaited<ReturnType<typeof readPagesRail>>) {
  return [{ bottom: rail.entryBottom, top: rail.entryTop }, ...rail.adjacent].every(
    (entry) => entry.top >= -1 && entry.bottom <= rail.clientHeight + 1,
  );
}

// Scrolls the wide Pages list so the named item starts `margin` pixels below
// its top edge, and returns the resulting offset.
async function scrollPagesRailTo(page: Page, name: RegExp, margin = 0) {
  return page
    .locator(pagesRailList)
    .getByRole("link", { name })
    .evaluate((link, margin) => {
      const list = link.closest<HTMLElement>(".pages-list")!;
      const offset =
        link.getBoundingClientRect().top - list.getBoundingClientRect().top + list.scrollTop;
      list.scrollTop = Math.round(offset - margin);
      return list.scrollTop;
    }, margin);
}

async function pagesRailLinkVisible(page: Page, name: RegExp) {
  return page
    .locator(pagesRailList)
    .getByRole("link", { name })
    .evaluate((link) => {
      const list = link.closest<HTMLElement>(".pages-list")!.getBoundingClientRect();
      const bounds = link.getBoundingClientRect();
      return bounds.top >= list.top - 1 && bounds.bottom <= list.bottom + 1;
    });
}

// Records the list offset when parsing finishes. The page script runs before
// DOMContentLoaded, so an animated restore would not have arrived yet.
async function recordPagesRailAtReady(page: Page) {
  await page.addInitScript(() => {
    document.addEventListener("DOMContentLoaded", () => {
      const list = document.querySelector(".page-shell > .pages-nav .pages-list");
      (window as typeof window & { __railTopAtReady?: number }).__railTopAtReady = list?.scrollTop;
    });
  });
}

type TransitionWindow = typeof window & { __airplanPageTransition?: Promise<unknown> };

async function trackPageTransitions(page: Page) {
  await page.addInitScript(() => {
    window.addEventListener("pagereveal", (event) => {
      const transition = (event as Event & { viewTransition?: ViewTransition | null })
        .viewTransition;
      (window as TransitionWindow).__airplanPageTransition = transition?.finished.catch(
        () => undefined,
      );
    });
  });
}

async function waitForPageTransition(page: Page) {
  await page.evaluate(() => (window as TransitionWindow).__airplanPageTransition);
}

async function pagesRailTopAtReady(page: Page) {
  return page.evaluate(
    () => (window as typeof window & { __railTopAtReady?: number }).__railTopAtReady,
  );
}

test("wide Pages rail reveals the current page on a first visit", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-light", "one wide project covers rail memory");

  // A late item centers, and the last item rests at the end of the list. Each
  // visit uses its own tab, so neither inherits a saved offset.
  for (const name of ["guide/g05.html", "guide/g15.html"]) {
    const view = await page.context().newPage();
    try {
      await view.setViewportSize(wideRailViewport);
      await view.goto(longBundleURL(name));
      const rail = await readPagesRail(view);
      expect(rail.scrollHeight, "the fixture must overflow the rail").toBeGreaterThan(
        rail.clientHeight,
      );
      expect(rail.scrollTop).toBeGreaterThan(0);
      expectAdjacentEntriesVisible(rail);
      expect(rail.windowY).toBe(0);
      expect(await view.evaluate(() => document.activeElement === document.body)).toBe(true);
    } finally {
      await view.close();
    }
  }
});

test("wide Pages rail keeps its offset across page links", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-light", "one wide project covers rail memory");

  await recordPagesRailAtReady(page);
  await trackPageTransitions(page);
  await page.setViewportSize(wideRailViewport);
  await page.goto(longBundleURL("index.html"));
  // Both items clicked below stay in view with the pages before and after
  // them, so the list keeps this offset.
  const offset = await scrollPagesRailTo(page, /^Root page 09\b/);
  expect(offset).toBeGreaterThan(0);
  expect(await pagesRailLinkVisible(page, /^Guide page 01\b/)).toBe(true);
  expect(await pagesRailLinkVisible(page, /^Root page 11\b/)).toBe(true);

  const list = page.locator(pagesRailList);
  await Promise.all([
    page.waitForURL(longBundleURL("guide/g01.html")),
    list.getByRole("link", { name: /^Guide page 01\b/ }).click(),
  ]);
  let rail = await readPagesRail(page);
  expect(Math.abs(rail.scrollTop - offset)).toBeLessThanOrEqual(1);
  expect(Math.abs((await pagesRailTopAtReady(page))! - offset)).toBeLessThanOrEqual(1);
  expectCurrentEntryVisible(rail);
  expect(rail.windowY).toBe(0);

  // The cross-document View Transition overlay intercepts pointer input until
  // it finishes, and a retried click would scroll the rail itself.
  await waitForPageTransition(page);
  await Promise.all([
    page.waitForURL(longBundleURL("a11.html")),
    list.getByRole("link", { name: /^Root page 11\b/ }).click(),
  ]);
  rail = await readPagesRail(page);
  expect(Math.abs(rail.scrollTop - offset)).toBeLessThanOrEqual(1);
  expectCurrentEntryVisible(rail);

  // A new tab has its own session storage, so its first-visit reveal of the
  // same page differs from the kept offset.
  const fresh = await page.context().newPage();
  try {
    await fresh.setViewportSize(wideRailViewport);
    await fresh.goto(longBundleURL("guide/g01.html"));
    const firstVisit = await readPagesRail(fresh);
    expect(Math.abs(firstVisit.scrollTop - offset)).toBeGreaterThan(1);
  } finally {
    await fresh.close();
  }
});

test("wide Pages rail keeps an offset scrolled just before navigating", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-light", "one wide project covers rail memory");

  await page.setViewportSize(wideRailViewport);
  await page.goto(longBundleURL("index.html"));
  // Scrolling and clicking in one task leaves no frame for a coalesced write.
  // The item and the pages before and after it stay in view, so the offset
  // stays.
  const [, offset] = await Promise.all([
    page.waitForURL(longBundleURL("guide/g02.html")),
    page
      .locator(pagesRailList)
      .getByRole("link", { name: /^Guide page 02\b/ })
      .evaluate((link: HTMLAnchorElement) => {
        const list = link.closest<HTMLElement>(".pages-list")!;
        const top =
          link.getBoundingClientRect().top - list.getBoundingClientRect().top + list.scrollTop;
        list.scrollTop = Math.round(top - 120);
        const offset = list.scrollTop;
        link.click();
        return offset;
      }),
  ]);
  expect(offset).toBeGreaterThan(0);
  const rail = await readPagesRail(page);
  expect(Math.abs(rail.scrollTop - offset)).toBeLessThanOrEqual(1);
});

// The next item starts hidden above or below the saved view; the reveal
// centers it so the pages on both sides of it show too.
for (const { from, next, saved } of [
  { from: "a05.html", next: "Root page 06", saved: "end" },
  { from: "a12.html", next: "Root page 13", saved: "start" },
] as const) {
  test(`wide Pages rail reveals a next page hidden ${saved === "end" ? "above" : "below"} the saved offset`, async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop-light", "one wide project covers rail memory");

    await page.setViewportSize(wideRailViewport);
    await page.goto(longBundleURL(from));
    const offset = await page.locator(pagesRailList).evaluate((list, saved) => {
      list.scrollTop = saved === "end" ? list.scrollHeight : 0;
      return list.scrollTop;
    }, saved);
    expect(await pagesRailLinkVisible(page, new RegExp(`^${next}\\b`))).toBe(false);
    await Promise.all([
      page.waitForURL(longBundleURL(`a${next.slice(-2)}.html`)),
      page.locator(".page-sequence-next").click(),
    ]);
    const rail = await readPagesRail(page);
    expect(rail.adjacent).toHaveLength(2);
    expectAdjacentEntriesVisible(rail);
    expect(Math.abs(rail.scrollTop - offset)).toBeGreaterThan(1);
  });
}

// Reading page after page with the footer link keeps the list still while the
// current item has room, rather than nudging it one item per page.
test("wide Pages rail stays put while reading on with the next link", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-light", "one wide project covers rail memory");

  await trackPageTransitions(page);
  await page.setViewportSize(wideRailViewport);
  await page.goto(longBundleURL("a11.html"));
  let rail = await readPagesRail(page);
  const offsets = [rail.scrollTop];
  for (const next of ["a12.html", "a13.html", "a14.html", "guide/g01.html"]) {
    await waitForPageTransition(page);
    await Promise.all([
      page.waitForURL(longBundleURL(next)),
      page.locator(".page-sequence-next").click(),
    ]);
    rail = await readPagesRail(page);
    expectCurrentEntryVisible(rail);
    offsets.push(rail.scrollTop);
  }
  const moves = offsets.slice(1).filter((top, step) => Math.abs(top - offsets[step]) > 1);
  expect(moves.length, `list offsets ${offsets.join(", ")}`).toBeLessThanOrEqual(1);
  expect(offsets[0], "the first visit centers the start").toBeGreaterThan(0);
});

// The guide directory label sits between Root page 14 and Guide page 01, so
// the neighbor across it is further away than one item. At this height, four
// steps from a centered start bring the item beside the label to one item's
// height from the list edge, with its neighbor across the label cut off.
const directoryBoundaryViewport = { width: 1400, height: 740 };
for (const { start, via, steps, boundary } of [
  {
    start: "guide/g05.html",
    via: "previous",
    steps: ["guide/g04.html", "guide/g03.html", "guide/g02.html", "guide/g01.html"],
    boundary: "Root page 14",
  },
  {
    start: "a10.html",
    via: "next",
    steps: ["a11.html", "a12.html", "a13.html", "a14.html"],
    boundary: "Guide page 01",
  },
] as const) {
  test(`wide Pages rail shows both neighbors across a directory with the ${via} link`, async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop-light", "one wide project covers rail memory");

    await trackPageTransitions(page);
    await page.setViewportSize(directoryBoundaryViewport);
    await page.goto(longBundleURL(start));
    let rail = await readPagesRail(page);
    expectAdjacentEntriesVisible(rail);
    for (const step of steps) {
      await waitForPageTransition(page);
      await Promise.all([
        page.waitForURL(longBundleURL(step)),
        page.locator(`.page-sequence-${via}`).click(),
      ]);
      rail = await readPagesRail(page);
      expect(rail.adjacent, `${step} has two neighbors`).toHaveLength(2);
      expectAdjacentEntriesVisible(rail);
    }
    expect(rail.adjacent.map((entry) => entry.name)).toContainEqual(
      expect.stringContaining(boundary),
    );
  });
}

test("wide Pages rail memory is per bundle and stores no URL", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-light", "one wide project covers rail memory");

  await page.setViewportSize(wideRailViewport);
  await page.goto(longBundleURL("index.html"));
  expect(await scrollPagesRailTo(page, /^Root page 03\b/)).toBeGreaterThan(0);
  // This item has room around it both at the other bundle's offset and from
  // the top, so only a first visit leaves the list at the top.
  await page.goto(longBundleURL("a10.html", longBundlePrefixes[1]));
  const rail = await readPagesRail(page);
  expect(rail.scrollTop).toBe(0);
  expectCurrentEntryVisible(rail);

  await scrollPagesRailTo(page, /^Root page 08\b/);
  await Promise.all([
    page.waitForURL(longBundleURL("guide/g01.html", longBundlePrefixes[1])),
    page
      .locator(pagesRailList)
      .getByRole("link", { name: /^Guide page 01\b/ })
      .click(),
  ]);
  const entries = await page.evaluate(() =>
    Array.from({ length: sessionStorage.length }, (_, index) => {
      const key = sessionStorage.key(index)!;
      return [key, sessionStorage.getItem(key)] as const;
    }),
  );
  expect(entries.map(([key]) => key)).toContain("airplan-pages-rail");
  for (const [key, value] of entries) {
    for (const fragment of ["long-", "127.0.0.1", "/", ".html"]) {
      expect(`${key}=${value}`).not.toContain(fragment);
    }
  }
});

for (const fixedNavbar of [true, false]) {
  test(`wide Pages rail restore leaves document scroll and fragment alone with fixed navbar ${fixedNavbar ? "on" : "off"}`, async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop-light", "one wide project covers rail memory");

    if (!fixedNavbar) {
      await page
        .context()
        .addInitScript(() => localStorage.setItem("airplan-fixed-navbar", "false"));
    }
    const target = longBundleURL("a05.html#deep-target");
    function documentPosition(view: Page) {
      return view.evaluate(() => ({
        hash: location.hash,
        headingTop: Math.round(document.getElementById("deep-target")!.getBoundingClientRect().top),
        railTop: document.querySelector(".page-shell > .pages-nav .pages-list")!.scrollTop,
        windowY: Math.round(window.scrollY),
      }));
    }
    // The built-in page scrolls smoothly to its fragment, so wait until the
    // position stops changing between polls.
    async function settledDocumentPosition(view: Page) {
      let previous: Awaited<ReturnType<typeof documentPosition>> | null = null;
      await expect
        .poll(
          async () => {
            const current = await documentPosition(view);
            const settled =
              previous !== null &&
              current.windowY > 0 &&
              current.windowY === previous.windowY &&
              current.headingTop === previous.headingTop;
            previous = current;
            return settled;
          },
          { intervals: [100] },
        )
        .toBe(true);
      return previous!;
    }

    // The current item has room in the list's first view, so a fresh tab
    // never moves the rail. It keeps that room at the saved offset below.
    const control = await page.context().newPage();
    let expected: Awaited<ReturnType<typeof documentPosition>>;
    try {
      await control.setViewportSize(wideRailViewport);
      await control.goto(target);
      await expect(control.locator("html")).toHaveAttribute(
        "data-airplan-fixed-navbar",
        String(fixedNavbar),
      );
      expected = await settledDocumentPosition(control);
    } finally {
      await control.close();
    }
    expect(expected.railTop).toBe(0);
    expect(expected.windowY).toBeGreaterThan(0);

    await page.setViewportSize(wideRailViewport);
    await page.goto(longBundleURL("index.html"));
    await page.locator(pagesRailList).evaluate((list) => {
      list.scrollTop = 30;
    });
    await page.goto(target);
    expect((await documentPosition(page)).railTop).toBe(30);
    await expect.poll(() => documentPosition(page)).toEqual({ ...expected, railTop: 30 });
  });
}

test("wide Pages rail reveals the current page without session storage", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-light", "one wide project covers rail memory");

  await page.addInitScript(() => {
    Object.defineProperty(window, "sessionStorage", {
      configurable: true,
      get() {
        throw new DOMException("Storage is disabled", "SecurityError");
      },
    });
  });
  await page.setViewportSize(wideRailViewport);
  await page.goto(longBundleURL("guide/g05.html"));
  let rail = await readPagesRail(page);
  expect(rail.scrollTop).toBeGreaterThan(0);
  expectAdjacentEntriesVisible(rail);

  // Without a saved offset, the next page reveals its item from the top again.
  await Promise.all([
    page.waitForURL(longBundleURL("guide/g04.html")),
    page
      .locator(pagesRailList)
      .getByRole("link", { name: /^Guide page 04\b/ })
      .click(),
  ]);
  rail = await readPagesRail(page);
  expect(rail.scrollTop).toBeGreaterThan(0);
  expectAdjacentEntriesVisible(rail);
});

test("wide Pages rail restores without motion under reduced motion", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-light", "one wide project covers rail memory");

  await page.emulateMedia({ reducedMotion: "reduce" });
  await recordPagesRailAtReady(page);
  await page.setViewportSize(wideRailViewport);
  await page.goto(longBundleURL("index.html"));
  const offset = await scrollPagesRailTo(page, /^Root page 10\b/);
  await Promise.all([
    page.waitForURL(longBundleURL("guide/g01.html")),
    page
      .locator(pagesRailList)
      .getByRole("link", { name: /^Guide page 01\b/ })
      .click(),
  ]);
  expect(Math.abs((await pagesRailTopAtReady(page))! - offset)).toBeLessThanOrEqual(1);
  expect(Math.abs((await readPagesRail(page)).scrollTop - offset)).toBeLessThanOrEqual(1);
});

test("Pages rail reveals the current page when a narrow layout widens", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-light", "one project covers the layout change");

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(longBundleURL("guide/g12.html"));
  await expect(page.getByRole("button", { name: "Open pages" })).toBeVisible();
  expect(await page.locator(pagesRailList).evaluate((list) => list.scrollTop)).toBe(0);

  await page.setViewportSize(wideRailViewport);
  await expect
    .poll(async () => {
      const rail = await readPagesRail(page);
      return rail.clientHeight > 0 && rail.scrollTop > 0 && adjacentEntriesVisible(rail);
    })
    .toBe(true);
});

// Tall enough for the whole long bundle list to fit without scrolling.
const fittingRailViewport = { width: 1400, height: 2000 };

test("Pages rail reveals the current page when a fitting list starts to overflow", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-light", "one project covers the layout change");

  await page.setViewportSize(fittingRailViewport);
  await page.goto(longBundleURL("guide/g15.html"));
  const fitting = await readPagesRail(page);
  expect(fitting.clientHeight).toBeGreaterThan(0);
  expect(fitting.scrollHeight, "the list must fit").toBeLessThanOrEqual(fitting.clientHeight);

  await page.setViewportSize(wideRailViewport);
  await expect
    .poll(async () => {
      const rail = await readPagesRail(page);
      return rail.scrollHeight > rail.clientHeight && adjacentEntriesVisible(rail);
    })
    .toBe(true);
});

test("Pages rail keeps the saved offset while the list fits", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-light", "one project covers the layout change");

  await page.setViewportSize(wideRailViewport);
  await page.goto(longBundleURL("index.html"));
  // Guide page 01 and the pages on both sides of it stay in view at this
  // offset, so restoring it keeps it.
  const offset = await scrollPagesRailTo(page, /^Root page 09\b/);
  expect(offset).toBeGreaterThan(0);
  expect(await pagesRailLinkVisible(page, /^Guide page 01\b/)).toBe(true);
  // The scroll write is coalesced to a frame; wait until it lands so the
  // fitting list below is the only later writer.
  await expect
    .poll(() =>
      page.evaluate(() => JSON.parse(sessionStorage.getItem("airplan-pages-rail") ?? "{}").top),
    )
    .toBe(offset);

  // The list fits here, so its offset drops to zero, and navigating away
  // must not save that over the earlier offset.
  await page.setViewportSize(fittingRailViewport);
  await expect
    .poll(async () => {
      const rail = await readPagesRail(page);
      return rail.scrollTop === 0 && rail.scrollHeight <= rail.clientHeight;
    })
    .toBe(true);
  // A typed navigation still saves on pagehide, and unlike a link click it
  // starts no View Transition for the resize below to abort.
  await page.goto(longBundleURL("guide/g01.html"));

  await page.setViewportSize(wideRailViewport);
  await expect
    .poll(async () => {
      const rail = await readPagesRail(page);
      return rail.scrollHeight > rail.clientHeight && Math.abs(rail.scrollTop - offset) <= 1;
    })
    .toBe(true);
});

const interleavedRailViewport = { width: 1400, height: 500 };

// Reads the rail items for the pages that the footer links open, matched by
// title rather than by list position or link target, and the titles of the
// page entries directly above and below the current one.
async function readFooterRailEntries(page: Page) {
  return page.locator(pagesRailList).evaluate((list) => {
    const bounds = list.getBoundingClientRect();
    const edges = (element: Element) => {
      const rect = element.getBoundingClientRect();
      return {
        bottom: rect.bottom - bounds.top - list.clientTop,
        top: rect.top - bounds.top - list.clientTop,
      };
    };
    const links = Array.from(list.querySelectorAll("a"));
    const titleOf = (link: Element | undefined) =>
      link?.querySelector(".page-title")?.textContent?.trim() ?? "";
    const index = links.findIndex((link) => link.getAttribute("aria-current") === "page");
    const footer = Array.from(
      document.querySelectorAll("#rendered > nav.page-sequence:last-child > .page-sequence-link"),
    ).map((link) => {
      const title = link.querySelector(".page-sequence-title")?.textContent?.trim() ?? "";
      const entry = links.find((candidate) => titleOf(candidate) === title);
      return { title, ...(entry ? edges(entry) : { bottom: Number.NaN, top: Number.NaN }) };
    });
    return {
      adjacent: [titleOf(links[index - 1]), titleOf(links[index + 1])],
      clientHeight: list.clientHeight,
      current: edges(links[index]),
      footer,
      scrollHeight: list.scrollHeight,
    };
  });
}

for (const { name, previous, next } of [
  { name: "guide/g01.html", previous: "Page a08", next: "Guide 02" },
  { name: "notes.html", previous: "Guide 04", next: "Page b01" },
] as const) {
  test(`footer follows the wide Pages rail order on interleaved ${name}`, async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop-light", "one wide project covers rail memory");

    await page.setViewportSize(interleavedRailViewport);
    await page.goto(`${baseURL}${interleavedBundlePrefix}${name}`);
    const rail = await readFooterRailEntries(page);
    expect(rail.scrollHeight, "the fixture must overflow the rail").toBeGreaterThan(
      rail.clientHeight,
    );
    expect(rail.adjacent, "rail entries around the current page").toEqual([previous, next]);
    expect(
      rail.footer.map((entry) => entry.title),
      "footer Previous and Next",
    ).toEqual(rail.adjacent);
    const entries = [rail.current, ...rail.footer];
    const spanTop = Math.min(...entries.map((entry) => entry.top));
    const spanBottom = Math.max(...entries.map((entry) => entry.bottom));
    expect(spanBottom - spanTop, "the span must fit the rail").toBeLessThanOrEqual(
      rail.clientHeight,
    );
    for (const entry of [{ title: "current", ...rail.current }, ...rail.footer]) {
      expect(entry.top, `${entry.title} starts in view`).toBeGreaterThanOrEqual(-1);
      expect(entry.bottom, `${entry.title} ends in view`).toBeLessThanOrEqual(
        rail.clientHeight + 1,
      );
    }
  });
}

test("bundle navigation keeps its narrow no-JavaScript fallback", async ({ browser }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-light", "one project covers the no-JS fallback");
  const context = await browser.newContext({
    colorScheme: "light",
    javaScriptEnabled: false,
    viewport: { width: 390, height: 844 },
  });
  try {
    const page = await context.newPage();
    await page.goto(bundleURL);
    const pages = page.locator(".page-shell > .pages-nav");
    await expect(pages).toBeVisible();
    await expect(page.getByRole("button", { name: "Open pages" })).toBeHidden();
    await expect(pages.locator('a[aria-current="page"]')).toContainText("README.md");
    await pages.getByRole("link", { name: /Design notes/ }).click();
    await expect(page).toHaveURL(`${baseURL}/bundle/docs/design.html`);
    await expect(
      page.locator(".page-shell > .pages-nav a[aria-current=page] .page-path"),
    ).toHaveText("design.md");
  } finally {
    await context.close();
  }
});

test("built-in page transitions honor reduced motion", async ({ page }) => {
  await page.goto(bundleURL);
  const compactCSS = await page.locator("style").evaluateAll((styles) =>
    styles
      .map((style) => style.textContent || "")
      .join("\n")
      .replaceAll(/\s/g, ""),
  );
  expect(compactCSS).toContain(
    "@media(prefers-reduced-motion:no-preference){@view-transition{navigation:auto;}}",
  );
  expect(
    await page.evaluate(() => matchMedia("(prefers-reduced-motion:no-preference)").matches),
  ).toBe(true);
  await page.emulateMedia({ reducedMotion: "reduce" });
  expect(
    await page.evaluate(() => matchMedia("(prefers-reduced-motion:no-preference)").matches),
  ).toBe(false);
});

test("bundle print output contains only the loaded page", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-light", "one project covers bundle printing");
  await page.goto(`${baseURL}/bundle/docs/design.html`);
  const detail = page.locator("#bundle-print-detail");
  await expect(detail).not.toHaveAttribute("open", "");
  await page.emulateMedia({ media: "print" });
  await expect(detail.getByText("Printed bundle content")).toBeVisible();
  await expect(page.locator(".pages-nav")).toBeHidden();
  await expect(page.locator(".page-sequence")).toBeHidden();
  await expect(page.locator(".pages-trigger")).toBeHidden();
});

test("collection overview presents and links every media kind", async ({ context, page }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: baseURL });
  await page.goto(collectionURL);
  await expect(page).toHaveTitle("<Evidence & results>");
  await expect(
    page.getByRole("heading", {
      level: 1,
      name: "<Evidence & results>",
    }),
  ).toBeVisible();
  await expect(page.locator("ol.files > li.file")).toHaveCount(4);
  await expect(page.locator('img[loading="lazy"]')).toHaveCount(1);
  const imageFile = page.locator(".file", {
    has: page.getByRole("heading", { name: "shot.svg" }),
  });
  const imagePreview = imageFile.locator(".preview--image > a");
  await expect(imagePreview).toHaveAttribute("href", "./shot.svg");
  await expect(imageFile.getByRole("link", { name: "Open" })).toHaveAttribute("href", "./shot.svg");
  await expect(imagePreview).toHaveAccessibleName("shot.svg");
  await expect(page.locator("video[controls]:not([autoplay])")).toHaveCount(1);
  await expect(page.locator("audio[controls]:not([autoplay])")).toHaveCount(1);
  await expect(page.locator(".file .preview")).toHaveCount(3);
  const visualMediaGaps = await page.locator(".preview img, .preview video").evaluateAll((media) =>
    media.map((element) => {
      const frame = element.closest(".preview")!.getBoundingClientRect();
      const content = element.getBoundingClientRect();
      return {
        top: content.top - frame.top,
        right: frame.right - content.right,
        bottom: frame.bottom - content.bottom,
        left: content.left - frame.left,
      };
    }),
  );
  for (const gaps of visualMediaGaps) {
    expect(gaps).toEqual({ top: 0, right: 0, bottom: 0, left: 0 });
  }
  await expect(page.locator(".preview img")).toHaveCSS("max-height", "none");
  await expect(page.locator(".preview video")).toHaveCSS("object-fit", "contain");
  await expect(page.locator(".preview--audio")).toHaveCSS("border-top-width", "1px");
  await expect(
    page
      .locator(".file", {
        has: page.getByRole("heading", { name: "notes.bin" }),
      })
      .locator(".preview"),
  ).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "notes.bin" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Open" })).toHaveCount(4);
  await expect(page.getByRole("link", { name: "Download" })).toHaveCount(4);
  await expect(page.locator(".file .actions .icon")).toHaveCount(16);
  await expect(page.getByRole("link", { name: "Repository" }).locator(".icon")).toHaveCount(1);
  await page.keyboard.press("Tab");
  const overviewCopy = page.getByRole("button", {
    name: "Copy page link",
  });
  await expect(overviewCopy).toBeFocused();
  await expect(overviewCopy.locator(".icon-copy")).toBeVisible();
  await expect(overviewCopy.locator(".icon-check")).toBeHidden();
  await expect(overviewCopy).toHaveCSS("outline-style", "solid");
  await expect(overviewCopy).toHaveCSS("outline-width", "2px");
  const fileCopy = page.locator('[data-copy="./notes.bin"]');
  await fileCopy.click();
  await expect
    .poll(() => page.evaluate(() => navigator.clipboard.readText()))
    .toBe(`${baseURL}/notes.bin`);
  await expect(fileCopy).toHaveText("Copied");
  await expect(fileCopy.locator(".icon-copy")).toBeHidden();
  await expect(fileCopy.locator(".icon-check")).toBeVisible();
  await page.waitForTimeout(300);
  await fileCopy.click();
  await page.waitForTimeout(1000);
  await expect(fileCopy).toHaveText("Copied");
  await page.waitForTimeout(300);
  await expect(fileCopy).toHaveText("Copy link");
  await expect(fileCopy.locator(".icon-copy")).toBeVisible();
  await expect(fileCopy.locator(".icon-check")).toBeHidden();
  await overviewCopy.click();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(collectionURL);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
  expect(overflow).toBe(false);
});

test("collection overview shares document theme controls", async ({ page }) => {
  await page.goto(collectionURL);
  const root = page.locator("html");
  await page.getByRole("button", { name: "Appearance" }).click();
  const lightTheme = page.getByRole("button", { name: "Light", exact: true });
  const systemTheme = page.getByRole("button", { name: "System", exact: true });
  const darkTheme = page.getByRole("button", { name: "Dark", exact: true });

  await expect(systemTheme).toHaveAttribute("aria-pressed", "true");
  await expect(root).toHaveAttribute("data-airplan-mode", "system");

  await darkTheme.click();
  await expect(root).toHaveAttribute("data-airplan-mode", "dark");
  await expect(darkTheme).toHaveAttribute("aria-pressed", "true");
  await expect.poll(() => page.evaluate(() => localStorage.getItem("airplan-theme"))).toBe("dark");

  await page.reload();
  await expect(root).toHaveAttribute("data-airplan-mode", "dark");
  await page.getByRole("button", { name: "Appearance" }).click();
  await expect(darkTheme).toHaveAttribute("aria-pressed", "true");

  await lightTheme.click();
  await expect(root).toHaveAttribute("data-airplan-mode", "light");
  await expect(lightTheme).toHaveAttribute("aria-pressed", "true");

  await systemTheme.click();
  await expect(root).toHaveAttribute("data-airplan-mode", "system");
  await expect(systemTheme).toHaveAttribute("aria-pressed", "true");
  await expect.poll(() => page.evaluate(() => localStorage.getItem("airplan-theme"))).toBeNull();
});

test("appearance panel groups the full catalog and allows cross-variant slots", async ({
  page,
}, testInfo) => {
  await page.goto(baseURL);
  const root = page.locator("html");
  const trigger = page.getByRole("button", { name: "Appearance" });
  await trigger.click();
  const panel = page.getByRole("group", { name: "Appearance settings" });
  await expect(panel).toBeVisible();
  const lightSelect = page.getByRole("combobox", { name: "Light theme", exact: true });
  const darkSelect = page.getByRole("combobox", { name: "Dark theme", exact: true });
  const options = async (select: typeof lightSelect) =>
    select.locator("option").evaluateAll((nodes) =>
      nodes.map((node) => ({
        value: (node as HTMLOptionElement).value,
        label: node.textContent,
      })),
    );
  expect(await options(lightSelect)).toEqual(await options(darkSelect));
  await expect(lightSelect.locator("optgroup")).toHaveCount(2);
  await expect(lightSelect.locator('optgroup[label="Light themes"] option')).toHaveCount(5);
  await expect(lightSelect.locator('optgroup[label="Dark themes"] option')).toHaveCount(6);

  await page.getByRole("button", { name: "Light", exact: true }).click();
  await lightSelect.selectOption("one-dark");
  await expect(root).toHaveAttribute("data-airplan-resolved-mode", "light");
  await expect(root).toHaveAttribute("data-airplan-theme", "one-dark");
  await expect(root).toHaveAttribute("data-airplan-theme-variant", "dark");
  await expect(root).toHaveCSS("color-scheme", "dark");

  await darkSelect.selectOption("tokyo-night-day");
  await page.getByRole("button", { name: "Dark", exact: true }).click();
  await expect(root).toHaveAttribute("data-airplan-resolved-mode", "dark");
  await expect(root).toHaveAttribute("data-airplan-theme", "tokyo-night-day");
  await expect(root).toHaveAttribute("data-airplan-theme-variant", "light");
  await expect(root).toHaveCSS("color-scheme", "light");
  await page.reload();
  await expect(root).toHaveAttribute("data-airplan-theme", "tokyo-night-day");
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem("airplan-light-theme")))
    .toBe("one-dark");

  await page.evaluate(() => localStorage.setItem("airplan-light-theme", "custom-on-another-page"));
  await page.getByRole("button", { name: "Appearance" }).click();
  await page.getByRole("button", { name: "Light", exact: true }).click();
  await page.reload();
  await expect(root).toHaveAttribute("data-airplan-theme", "github-light");
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem("airplan-light-theme")))
    .toBe("custom-on-another-page");

  if (testInfo.project.name.startsWith("narrow-")) {
    await trigger.click();
    const box = await panel.boundingBox();
    if (!box) throw new Error("appearance panel has no bounds");
    const viewport = page.viewportSize();
    if (!viewport) throw new Error("appearance panel test has no viewport");
    expect(box.x).toBeGreaterThanOrEqual(8);
    expect(box.x + box.width).toBeLessThanOrEqual(viewport.width - 8);
  }
  if (testInfo.project.name === "desktop-light" || testInfo.project.name === "narrow-light") {
    if (!(await panel.isVisible())) await trigger.click();
    await page.screenshot({ path: testInfo.outputPath("appearance-panel.png"), fullPage: true });
  }
});

test("configured subset is the only grouped appearance catalog", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-light", "one project covers catalog filtering");
  await page.goto(subsetURL);
  await page.getByRole("button", { name: "Appearance" }).click();
  const light = page.getByRole("combobox", { name: "Light theme", exact: true });
  const dark = page.getByRole("combobox", { name: "Dark theme", exact: true });
  for (const select of [light, dark]) {
    await expect(select.locator('optgroup[label="Light themes"]')).toHaveCount(0);
    await expect(select.locator('optgroup[label="Dark themes"] option')).toHaveCount(2);
    await expect(select.locator("option")).toHaveText(["Tokyo Night", "One Dark"]);
  }
});

test("forced theme ignores stored theme preferences and retains document layout controls", async ({
  browser,
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-light", "one project covers fixed pages");
  await page.addInitScript(() => {
    localStorage.setItem("airplan-color-mode", "light");
    localStorage.setItem("airplan-light-theme", "github-light");
    localStorage.setItem("airplan-dark-theme", "github-dark");
  });
  await page.goto(fixedURL);
  await expect(page.locator("html")).toHaveAttribute("data-airplan-theme", "tokyo-night");
  await page.getByRole("button", { name: "Appearance" }).click();
  await expect(page.getByRole("button", { name: "System", exact: true })).toHaveCount(0);
  await expect(page.getByRole("combobox", { name: "Light theme", exact: true })).toHaveCount(0);
  await expect(page.getByRole("switch", { name: "Fixed navbar", exact: true })).toBeVisible();
  await page.goto(fixedCollectionURL);
  await expect(page.locator("html")).toHaveAttribute("data-airplan-theme", "tokyo-night");
  await expect(page.getByRole("button", { name: "Appearance" })).toHaveCount(0);
  await page.goto(fixedURL);
  await expect(page.locator("pre.mermaid svg").first()).toHaveAttribute(
    "data-mermaid-theme",
    "tokyo-night",
  );
  await page.emulateMedia({ media: "print" });
  await expect(page.locator("pre.mermaid svg").first()).toHaveAttribute(
    "data-mermaid-theme",
    "github-light",
  );
  const noJS = await browser.newContext({ colorScheme: "light", javaScriptEnabled: false });
  try {
    const noJSPage = await noJS.newPage();
    await noJSPage.goto(fixedURL);
    await expect(noJSPage.getByRole("button", { name: "Appearance" })).toBeHidden();
    await expect(noJSPage.locator("body")).toHaveCSS("background-color", "rgb(26, 27, 38)");
  } finally {
    await noJS.close();
  }
});

test("fixed navbar defaults on and persists its opt-out", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-light", "one project covers navbar state");
  await page.goto(baseURL);

  const root = page.locator("html");
  const toolbar = page.locator(".top-controls");
  await expect(root).toHaveAttribute("data-airplan-fixed-navbar", "true");
  await expect(toolbar).toHaveCSS("position", "sticky");
  await page.evaluate(() => window.scrollTo(0, 400));
  await expect
    .poll(() => toolbar.evaluate((element) => element.getBoundingClientRect().top))
    .toBeCloseTo(0, 0);
  await page.getByRole("button", { name: "Appearance" }).click();
  const fixedNavbar = page.getByRole("switch", { name: "Fixed navbar", exact: true });
  await expect(fixedNavbar).toBeChecked();

  await fixedNavbar.click();
  await expect(root).toHaveAttribute("data-airplan-fixed-navbar", "false");
  await expect(toolbar).toHaveCSS("position", "static");
  await page.evaluate(() => window.scrollBy(0, 200));
  await expect
    .poll(() => toolbar.evaluate((element) => element.getBoundingClientRect().bottom))
    .toBeLessThan(0);
  await expect(fixedNavbar).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(() =>
        getComputedStyle(document.documentElement).getPropertyValue("--airplan-sticky-height"),
      ),
    )
    .toBe("0px");
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem("airplan-fixed-navbar")))
    .toBe("false");

  await page.reload();
  await expect(root).toHaveAttribute("data-airplan-fixed-navbar", "false");
  await expect(toolbar).toHaveCSS("position", "static");
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.getByRole("button", { name: "Appearance" }).click();
  await expect(fixedNavbar).not.toBeChecked();
  await fixedNavbar.click();
  await expect(root).toHaveAttribute("data-airplan-fixed-navbar", "true");
  await expect(toolbar).toHaveCSS("position", "sticky");
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem("airplan-fixed-navbar")))
    .toBeNull();
});

test("appearance controls pair mode labels with icons and align custom select chevrons", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "narrow-light", "one narrow project covers appearance UI");
  await page.goto(baseURL);
  const trigger = page.getByRole("button", { name: "Appearance" });
  await expect(trigger.locator('[data-airplan-resolved-icon="light"]')).toBeVisible();
  await expect(trigger.locator('[data-airplan-resolved-icon="dark"]')).toBeHidden();

  await trigger.click();
  for (const name of ["System", "Light", "Dark"]) {
    await expect(page.getByRole("button", { name, exact: true }).locator("svg.icon")).toHaveCount(
      1,
    );
  }
  const lightSelect = page.getByRole("combobox", { name: "Light theme", exact: true });
  const darkSelect = page.getByRole("combobox", { name: "Dark theme", exact: true });
  await expect(lightSelect).toBeVisible();
  await expect(darkSelect).toBeVisible();
  await expect(lightSelect).toHaveCSS("appearance", "none");

  const selectGeometry = await lightSelect.evaluate((select) => {
    const icon = select.parentElement!.querySelector<SVGElement>("[data-airplan-select-icon]")!;
    const selectBox = select.getBoundingClientRect();
    const iconBox = icon.getBoundingClientRect();
    return {
      endInset: selectBox.right - iconBox.right,
      centerOffset: Math.abs(
        selectBox.top + selectBox.height / 2 - (iconBox.top + iconBox.height / 2),
      ),
      pointerEvents: getComputedStyle(icon).pointerEvents,
    };
  });
  expect(selectGeometry.endInset).toBeGreaterThanOrEqual(8);
  expect(selectGeometry.endInset).toBeLessThanOrEqual(16);
  expect(selectGeometry.centerOffset).toBeLessThanOrEqual(1);
  expect(selectGeometry.pointerEvents).toBe("none");

  await page.emulateMedia({ colorScheme: "dark" });
  await expect(trigger.locator('[data-airplan-resolved-icon="light"]')).toBeHidden();
  await expect(trigger.locator('[data-airplan-resolved-icon="dark"]')).toBeVisible();
  await page.getByRole("button", { name: "Light", exact: true }).click();
  await expect(trigger.locator('[data-airplan-resolved-icon="light"]')).toBeVisible();
  await expect(trigger.locator('[data-airplan-resolved-icon="dark"]')).toBeHidden();
  await lightSelect.selectOption("one-dark");
  await expect(trigger.locator('[data-airplan-resolved-icon="light"]')).toBeVisible();
  await page.getByRole("button", { name: "Dark", exact: true }).click();
  await expect(trigger.locator('[data-airplan-resolved-icon="light"]')).toBeHidden();
  await expect(trigger.locator('[data-airplan-resolved-icon="dark"]')).toBeVisible();
});

test("collapsed toolbar and appearance controls keep stable heights", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-light", "one project covers responsive geometry");
  await page.goto(baseURL);

  const geometries = [];
  for (const width of [1000, 700, 520, 390]) {
    await page.setViewportSize({ width, height: 700 });
    const trigger = page.getByRole("button", { name: "Appearance" });
    await trigger.click();
    geometries.push(
      await page.evaluate(() => {
        const toolbar = document.querySelector(".toolbar")!.getBoundingClientRect();
        const trigger = document
          .querySelector("[data-airplan-appearance-trigger]")!
          .getBoundingClientRect();
        const panel = document.querySelector(".appearance-panel")!.getBoundingClientRect();
        const mode = document.querySelector("[data-airplan-color-mode]")!.getBoundingClientRect();
        const modeTrack = document.querySelector(".appearance-modes")!.getBoundingClientRect();
        const viewMode = document.querySelector(".viewtoggle button")!.getBoundingClientRect();
        const select = document
          .querySelector('select[data-airplan-theme-slot="light"]')!
          .getBoundingClientRect();
        const toolbarBackground = getComputedStyle(
          document.querySelector(".top-controls")!,
        ).backgroundColor;
        return {
          toolbarHeight: toolbar.height,
          triggerHeight: trigger.height,
          modeHeight: mode.height,
          modeTrackHeight: modeTrack.height,
          viewModeHeight: viewMode.height,
          selectHeight: select.height,
          panelGap: panel.top - toolbar.bottom,
          panelLeft: panel.left,
          panelRight: document.documentElement.clientWidth - panel.right,
          panelViewportRight: window.innerWidth - panel.right,
          triggerRight: document.documentElement.clientWidth - trigger.right,
          toolbarBackground,
        };
      }),
    );
    await trigger.click();
  }

  expect(geometries.map(({ toolbarHeight }) => toolbarHeight)).toEqual([56, 56, 56, 56]);
  expect(geometries.map(({ triggerHeight }) => triggerHeight)).toEqual([44, 44, 44, 44]);
  expect(geometries.map(({ modeHeight, viewModeHeight }) => modeHeight - viewModeHeight)).toEqual([
    0, 0, 0, 0,
  ]);
  expect(
    geometries.map(({ selectHeight, modeTrackHeight }) => selectHeight - modeTrackHeight),
  ).toEqual([0, 0, 0, 0]);
  expect(geometries.map(({ panelGap }) => panelGap)).toEqual([8, 8, 8, 8]);
  expect(
    geometries.slice(0, 2).map(({ panelRight, triggerRight }) => panelRight - triggerRight),
  ).toEqual([0, 0]);
  expect(geometries.every(({ toolbarBackground }) => toolbarBackground.endsWith(" / 0.6)"))).toBe(
    true,
  );
  expect(geometries.at(-1)?.panelLeft).toBeCloseTo(16, 0);
  expect(geometries.at(-1)?.panelViewportRight).toBeCloseTo(16, 0);
});

test("appearance panel dismisses accessibly and restores focus", async ({ page }) => {
  await page.goto(baseURL);
  const trigger = page.getByRole("button", { name: "Appearance" });
  const panel = page.getByRole("group", { name: "Appearance settings" });
  await trigger.click();
  await expect(panel).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();
  await expect(trigger).toBeFocused();
  await trigger.click();
  const viewport = page.viewportSize();
  if (!viewport) throw new Error("appearance dismissal test has no viewport");
  await page.mouse.click(4, viewport.height - 4);
  await expect(panel).toBeHidden();
  await expect(trigger).toBeFocused();

  if (viewport.width <= 768) return;
  await trigger.click();
  const sourceView = page.getByRole("button", { name: "Source view" });
  await sourceView.click();
  await expect(panel).toBeHidden();
  await expect(sourceView).toBeFocused();
});

test("mode follows system changes and legacy state cannot clobber new state", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-light", "one project covers storage migration");
  await page.addInitScript(() => localStorage.setItem("airplan-theme", "dark"));
  await page.goto(baseURL);
  await expect(page.locator("html")).toHaveAttribute("data-airplan-mode", "dark");
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem("airplan-color-mode")))
    .toBe("dark");
  await page.getByRole("button", { name: "Appearance" }).click();
  await page.getByRole("button", { name: "System", exact: true }).click();
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(page.locator("html")).toHaveAttribute("data-airplan-resolved-mode", "dark");
  await page.emulateMedia({ colorScheme: "light" });
  await expect(page.locator("html")).toHaveAttribute("data-airplan-resolved-mode", "light");
  await page.getByRole("button", { name: "Light", exact: true }).click();
  await page.goto(`${baseURL}/legacy-theme`);
  await page.getByRole("button", { name: "Use legacy dark" }).click();
  await page.goto(baseURL);
  await expect(page.locator("html")).toHaveAttribute("data-airplan-mode", "light");
});

test("custom uploader themes drive no-JS defaults and derived syntax", async ({
  browser,
  page,
}, testInfo) => {
  await page.goto(customURL);
  const expectedTheme = testInfo.project.name.endsWith("-dark") ? "github-light" : "custom-dark";
  await expect(page.locator("html")).toHaveAttribute("data-airplan-theme", expectedTheme);
  if (expectedTheme === "custom-dark") {
    await expect(page.locator("body")).toHaveCSS("background-color", "rgb(16, 16, 16)");
    await expect(page.locator(".chroma .k, .chroma .kd").first()).toHaveCSS(
      "color",
      "rgb(102, 153, 255)",
    );
  }
  if (testInfo.project.name === "desktop-light") {
    await page.screenshot({ path: testInfo.outputPath("custom-theme.png"), fullPage: true });
  }
  await page.getByRole("button", { name: "Appearance" }).click();
  await expect(
    page
      .getByRole("combobox", { name: "Light theme", exact: true })
      .locator('option[value="custom-dark"]'),
  ).toHaveText("Custom Dark");

  const noJS = await browser.newContext({
    colorScheme: testInfo.project.name.endsWith("-dark") ? "dark" : "light",
    javaScriptEnabled: false,
  });
  try {
    const noJSPage = await noJS.newPage();
    await noJSPage.goto(customURL);
    await expect(noJSPage.getByRole("button", { name: "Appearance" })).toHaveCount(0);
    await expect(noJSPage.locator("body")).toHaveCSS(
      "background-color",
      testInfo.project.name.endsWith("-dark") ? "rgb(255, 255, 255)" : "rgb(16, 16, 16)",
    );
  } finally {
    await noJS.close();
  }
});

test("every built-in theme produces a coherent live palette", async ({ page }, testInfo) => {
  await page.goto(baseURL);
  await page.getByRole("button", { name: "Appearance" }).click();
  await page.getByRole("button", { name: "Light", exact: true }).click();
  const select = page.getByRole("combobox", { name: "Light theme", exact: true });
  const catalog = await select.locator("option").evaluateAll((nodes) =>
    nodes.map((node) => ({
      id: (node as HTMLOptionElement).value,
      variant:
        (node.parentElement as HTMLOptGroupElement | null)?.label === "Dark themes"
          ? "dark"
          : "light",
    })),
  );
  expect(catalog).toHaveLength(11);
  for (const theme of catalog) {
    await select.selectOption(theme.id);
    await expect(page.locator("html")).toHaveAttribute("data-airplan-theme", theme.id);
    await expect(page.locator("html")).toHaveCSS("color-scheme", theme.variant);
    const colors = await page.locator("body").evaluate((body) => {
      const styles = getComputedStyle(body);
      return [styles.backgroundColor, styles.color];
    });
    expect(colors[0]).not.toBe(colors[1]);
    expect(colors[0]).not.toBe("rgba(0, 0, 0, 0)");
    if (testInfo.project.name === "desktop-light") {
      await page.screenshot({ path: testInfo.outputPath(`theme-${theme.id}.png`), fullPage: true });
    }
  }
});

test("built-in pages share canonical toolbar control styling", async ({ page }) => {
  const controlStyles = async () =>
    page.evaluate(() => {
      const toolbar = document.querySelector<HTMLElement>(".toolbar")!;
      const toggle = toolbar.querySelector<HTMLElement>(".appearance")!;
      const button = toggle.querySelector<HTMLButtonElement>("[data-airplan-appearance-trigger]")!;
      const icon = button.querySelector<SVGElement>(".icon")!;
      const action = toolbar.querySelector<HTMLButtonElement>(".toolbar-actions button")!;
      const toolbarStyle = getComputedStyle(toolbar);
      const toggleStyle = getComputedStyle(toggle);
      const buttonStyle = getComputedStyle(button);
      const iconStyle = getComputedStyle(icon);
      const actionStyle = getComputedStyle(action);
      return {
        toolbarGap: toolbarStyle.gap,
        toggleHeight: toggle.getBoundingClientRect().height,
        toggleGap: toggleStyle.gap,
        togglePadding: toggleStyle.padding,
        toggleRadius: toggleStyle.borderRadius,
        buttonWidth: button.getBoundingClientRect().width,
        buttonHeight: button.getBoundingClientRect().height,
        buttonPadding: buttonStyle.padding,
        buttonRadius: buttonStyle.borderRadius,
        iconWidth: iconStyle.width,
        iconHeight: iconStyle.height,
        actionHeight: action.getBoundingClientRect().height,
        actionPadding: actionStyle.padding,
        actionRadius: actionStyle.borderRadius,
        actionDisplay: actionStyle.display,
        actionAlignItems: actionStyle.alignItems,
        actionJustifyContent: actionStyle.justifyContent,
        actionGap: actionStyle.gap,
        actionColor: actionStyle.color,
        actionBackground: actionStyle.backgroundColor,
        actionFontSize: actionStyle.fontSize,
        actionLineHeight: actionStyle.lineHeight,
      };
    });

  await page.goto(baseURL);
  const documentStyles = await controlStyles();
  await page.goto(collectionURL);
  expect(await controlStyles()).toEqual(documentStyles);
});

test("toolbar controls do not transition during theme changes", async ({ page }) => {
  for (const url of [baseURL, collectionURL]) {
    await page.goto(url);
    const controls = page.locator(".toolbar a, .toolbar button");
    await expect
      .poll(async () =>
        controls.evaluateAll((elements) =>
          elements.every((element) => getComputedStyle(element).transitionDuration === "0s"),
        ),
      )
      .toBe(true);
    await page.getByRole("button", { name: "Appearance" }).click();
    await page.getByRole("button", { name: "Dark", exact: true }).click();
    await expect
      .poll(async () =>
        controls.evaluateAll((elements) =>
          elements.every((element) => getComputedStyle(element).transitionDuration === "0s"),
        ),
      )
      .toBe(true);
  }
});

test.afterAll(async () => {
  if (server) {
    await new Promise<void>((resolve, reject) => {
      server!.close((error) => (error ? reject(error) : resolve()));
    });
  }
  if (tempRoot) await rm(tempRoot, { recursive: true, force: true });
});

test("standalone Markdown performs cache-busted dormant revision discovery", async ({ page }) => {
  const start = versionRequests.length;
  await page.goto(baseURL);
  await expect.poll(() => versionRequests.length).toBe(start + 1);
  await page.reload();
  await expect.poll(() => versionRequests.length).toBe(start + 2);

  const requests = versionRequests.slice(start);
  const nonces = requests.map(({ url }) => new URL(url, baseURL).searchParams.get("_airplan"));
  expect(nonces[0]).toBeTruthy();
  expect(nonces[1]).toBeTruthy();
  expect(nonces[1]).not.toBe(nonces[0]);
  for (const request of requests) {
    expect(request.headers["cache-control"]).toContain("no-cache");
  }
});

test("revision metadata renders a compact picker and stale notice", async ({ page }) => {
  const dirs = ["a".repeat(26), "b".repeat(26), "c".repeat(26)];
  const revisions = dirs.map((dir, index) => ({
    number: index + 1,
    url: `${baseURL}/${dir}/plan.html`,
    created_at: `2026-08-15T10:${String(index * 10).padStart(2, "0")}:00Z`,
    ...(index === 0
      ? {}
      : {
          diff_url: `${baseURL}/${dir}/.airplan-changes.diff`,
        }),
  }));
  await page.route("**/.airplan-versions.json?*", (route) => {
    const requestURL = new URL(route.request().url());
    const currentDir = requestURL.pathname.split("/").at(-2);
    const currentRevision = dirs.indexOf(currentDir || "") + 1;
    return route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({
        schema: "airplan-versions",
        version: 1,
        chain_id: "d".repeat(26),
        current_revision: currentRevision,
        latest_revision: 3,
        last_assigned_revision: 3,
        revisions,
      }),
    });
  });
  await page.goto(`${baseURL}/${dirs[0]}/plan.html`);
  const picker = page.getByRole("combobox", { name: "Document revision" });
  await expect(picker).toHaveValue(revisions[0].url);
  await expect(picker.locator("option")).toHaveCount(3);
  await expect(picker.locator("option")).toHaveText([
    "Revision 1 of 3",
    "Revision 2 of 3",
    "Revision 3 (Latest)",
  ]);
  await expect(page.getByRole("link", { name: "Previous" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Next" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: /Latest: revision/ })).toHaveCount(0);
  await expect(page.locator(".toolbar").getByRole("combobox")).toHaveCount(0);
  const heading = page.locator("[data-revision-heading]");
  await expect(heading.getByRole("combobox")).toBeVisible();
  await expect(page.locator(".revision-picker-label")).toHaveText("Revision 1 of 3");
  await expect(page.locator(".revision-picker-label")).toHaveAttribute("aria-hidden", "true");
  await expect(heading).toHaveClass(/is-stale/);
  const coverage = await heading.evaluate((element) => {
    const bounds = element.getBoundingClientRect();
    const select = element.querySelector("select")!.getBoundingClientRect();
    const chevron = getComputedStyle(element, "::after");
    return {
      top: select.top - bounds.top,
      right: bounds.right - select.right,
      bottom: bounds.bottom - select.bottom,
      left: select.left - bounds.left,
      chevronWidth: Number.parseFloat(chevron.width),
      width: bounds.width,
    };
  });
  for (const edge of ["top", "right", "bottom", "left"] as const) {
    expect(coverage[edge]).toBeCloseTo(0, 0);
  }
  expect(coverage.chevronWidth).toBeCloseTo(6, 0);
  expect(coverage.width).toBeLessThan(180);
  await Promise.all([page.waitForURL(revisions[2].url), picker.selectOption(revisions[2].url)]);
  await expect(page.locator(".revision-picker-label")).toHaveText("Revision 3 (Latest)");
  await expect(page.locator("[data-revision-heading]")).not.toHaveClass(/is-stale/);
});

test("child revision selection preserves logical page and falls back to entry", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-light", "one project covers marker routing");
  const currentDir = "v".repeat(26);
  const targetDir = "w".repeat(26);
  const chainID = "s".repeat(26);
  const specialLogical = "docs/design ?#%.md";
  const specialRendered = "docs/design ?#%.html";
  const encodedRendered = specialRendered.split("/").map(encodeURIComponent).join("/");
  const currentChild = `${baseURL}/${currentDir}/${encodedRendered}`;
  const targetChild = `${baseURL}/${targetDir}/${encodedRendered}`;
  const targetEntry = `${baseURL}/${targetDir}/index.html`;
  const childHTML = linkedBundlePage(
    bundleMembers.get("/bundle/docs/design.html")!,
    2,
    chainID,
    specialLogical,
    "../index.html",
  );
  await page.route(currentChild, (route) =>
    route.fulfill({ contentType: "text/html; charset=utf-8", body: childHTML }),
  );
  await page.route(`${baseURL}/${targetDir}/**`, (route) =>
    route.fulfill({ contentType: "text/html; charset=utf-8", body: childHTML }),
  );
  const versionsPattern = `**/${currentDir}/.airplan-versions.json?*`;
  let versionsBody = JSON.stringify({
    schema: "airplan-versions",
    version: 1,
    chain_id: chainID,
    current_revision: 2,
    latest_revision: 2,
    last_assigned_revision: 2,
    revisions: [
      { number: 1, url: targetEntry, created_at: "2026-08-15T10:00:00Z" },
      {
        number: 2,
        url: `${baseURL}/${currentDir}/index.html`,
        created_at: "2026-08-15T10:10:00Z",
        diff_url: `${baseURL}/${currentDir}/.airplan-changes.diff`,
      },
    ],
  });
  await page.route(versionsPattern, (route) =>
    route.fulfill({
      contentType: "application/json",
      body: versionsBody,
    }),
  );
  const markerPattern = `**/${targetDir}/.airplan.json?*`;
  const validMarker = {
    schema: "airplan-upload",
    version: 6,
    directory: targetDir,
    created_at: "2026-08-15T10:00:00Z",
    kind: "document",
    slug: "index",
    format: "md",
    title: "Bundle overview",
    repo: "https://github.com/acme/service",
    producer: { name: "airplan", version: "0.10.0" },
    render: {
      generation: 5,
      template: { kind: "builtin" },
      indexable: false,
      no_external_assets: false,
      mermaid_url: "https://cdn.jsdelivr.net/npm/mermaid@11/dist/mermaid.esm.min.mjs",
      themes: {
        default_light: "github-light",
        default_dark: "github-dark",
        catalog_sha256: "c".repeat(64),
      },
    },
    entrypoint: "index.html",
    revision: { chain_id: chainID, number: 1 },
    objects: [
      {
        name: "index.html",
        role: "page",
        bytes: 100,
        content_type: "text/html; charset=utf-8",
        sha256: "a".repeat(64),
      },
      {
        name: "index.md",
        role: "source",
        bytes: 10,
        content_type: "text/markdown; charset=utf-8",
        sha256: "b".repeat(64),
      },
      {
        name: specialRendered,
        role: "page",
        bytes: 100,
        content_type: "text/html; charset=utf-8",
        sha256: "d".repeat(64),
      },
      {
        name: specialLogical,
        role: "source",
        bytes: 10,
        content_type: "text/markdown; charset=utf-8",
        sha256: "e".repeat(64),
      },
    ],
    pages: [
      {
        path: "README.md",
        page: "index.html",
        source: "index.md",
        format: "md",
        lang: "Markdown",
      },
      {
        path: specialLogical,
        page: specialRendered,
        source: specialLogical,
        format: "md",
        lang: "Markdown",
      },
    ],
  };
  let markerBody = JSON.stringify(validMarker);
  await page.route(markerPattern, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 100));
    await route.fulfill({ contentType: "application/json", body: markerBody });
  });

  await page.goto(currentChild + "#deep-dive");
  const selector = page.getByRole("combobox", { name: "Document revision" });
  const navigation = page.waitForURL(targetChild + "#deep-dive");
  const selection = selector.selectOption({ label: "Revision 1 of 2" });
  await expect(selector).toBeDisabled();
  await Promise.all([navigation, selection]);
  await expect(page).toHaveURL(targetChild + "#deep-dive");

  const revisionOneEntry = `${baseURL}/${"q".repeat(26)}/index.html`;
  versionsBody = JSON.stringify({
    schema: "airplan-versions",
    version: 1,
    chain_id: chainID,
    current_revision: 2,
    latest_revision: 3,
    last_assigned_revision: 3,
    revisions: [
      { number: 1, url: revisionOneEntry, created_at: "2026-08-15T09:50:00Z" },
      {
        number: 2,
        url: `${baseURL}/${currentDir}/index.html`,
        created_at: "2026-08-15T10:00:00Z",
        diff_url: `${baseURL}/${currentDir}/.airplan-changes.diff`,
      },
      {
        number: 3,
        url: targetEntry,
        created_at: "2026-08-15T10:10:00Z",
        diff_url: `${baseURL}/${targetDir}/.airplan-changes.diff`,
      },
    ],
  });
  // Revision 1 above uses a v6 marker; revision 3 uses the v7 marker that
  // current writers emit. Both share one wire format.
  const validRevisionThreeMarker = {
    ...validMarker,
    version: 7,
    extension: { future: true },
    producer: { ...validMarker.producer, extension: "accepted" },
    render: {
      ...validMarker.render,
      extension: true,
      template: { ...validMarker.render.template, extension: true },
      themes: { ...validMarker.render.themes, extension: true },
    },
    revision: {
      chain_id: chainID,
      number: 3,
      previous_url: `${baseURL}/${currentDir}/index.html`,
      extension: true,
    },
    objects: [
      { ...validMarker.objects[0], extension: true },
      ...validMarker.objects.slice(1),
      {
        name: ".airplan-changes.diff",
        role: "diff",
        bytes: 100,
        content_type: "text/plain; charset=utf-8",
        sha256: "f".repeat(64),
        extension: true,
      },
    ],
    pages: [{ ...validMarker.pages[0], extension: true }, ...validMarker.pages.slice(1)],
  };
  markerBody = JSON.stringify(validRevisionThreeMarker);
  await page.goto(currentChild + "#deep-dive");
  await Promise.all([
    page.waitForURL(targetChild + "#deep-dive"),
    page.getByRole("combobox", { name: "Document revision" }).selectOption({
      label: "Revision 3 (Latest)",
    }),
  ]);
  await expect(page).toHaveURL(targetChild + "#deep-dive");

  // Markers impose no item count, so a revision far beyond the former
  // 100-item writer limit still resolves to the matching child page.
  const extraPages = Array.from({ length: 120 }, (_, index) => `extra/page-${index}.md`);
  const largeRevisionThreeMarker = {
    ...validRevisionThreeMarker,
    objects: [
      ...validRevisionThreeMarker.objects,
      ...extraPages.flatMap((logical, index) => [
        {
          name: logical.replace(/\.md$/, ".html"),
          role: "page",
          bytes: 100,
          content_type: "text/html; charset=utf-8",
          sha256: (index % 10).toString().repeat(64),
        },
        {
          name: logical,
          role: "source",
          bytes: 10,
          content_type: "text/markdown; charset=utf-8",
          sha256: (index % 10).toString().repeat(64),
        },
      ]),
      ...Array.from({ length: 150 }, (_, index) => ({
        name: `assets/item-${index}.bin`,
        role: "asset",
        bytes: 1,
        content_type: "application/octet-stream",
        sha256: "f".repeat(64),
      })),
    ],
    pages: [
      ...validRevisionThreeMarker.pages,
      ...extraPages.map((logical) => ({
        path: logical,
        page: logical.replace(/\.md$/, ".html"),
        source: logical,
        format: "md",
        lang: "Markdown",
      })),
    ],
  };
  markerBody = JSON.stringify(largeRevisionThreeMarker);
  await page.goto(currentChild + "#deep-dive");
  await Promise.all([
    page.waitForURL(targetChild + "#deep-dive"),
    page.getByRole("combobox", { name: "Document revision" }).selectOption({
      label: "Revision 3 (Latest)",
    }),
  ]);
  await expect(page).toHaveURL(targetChild + "#deep-dive");

  const conflictPageObjects = ["a!b", "a/b"].flatMap((logical, index) => [
    {
      name: `${logical}.html`,
      role: "page",
      bytes: 100,
      content_type: "text/html; charset=utf-8",
      sha256: String(index + 1).repeat(64),
    },
    {
      name: logical,
      role: "source",
      bytes: 10,
      content_type: "text/markdown; charset=utf-8",
      sha256: String(index + 3).repeat(64),
    },
  ]);
  const conflictPages = ["a!b", "a/b"].map((logical) => ({
    path: logical,
    page: `${logical}.html`,
    source: logical,
    format: "md",
    lang: "Markdown",
  }));
  const pageAncestorConflictMarker = {
    ...validRevisionThreeMarker,
    objects: [...validRevisionThreeMarker.objects, ...conflictPageObjects],
    pages: [
      { ...validRevisionThreeMarker.pages[0], path: "a" },
      ...validRevisionThreeMarker.pages.slice(1),
      ...conflictPages,
    ],
  };
  const objectAncestorConflictMarker = {
    ...validRevisionThreeMarker,
    objects: [
      ...validRevisionThreeMarker.objects,
      ...["a", "a!b", "a/b"].map((name, index) => ({
        name,
        role: "asset",
        bytes: 1,
        content_type: "application/octet-stream",
        sha256: String(index + 6).repeat(64),
      })),
    ],
  };
  const invalidTargets = [
    { name: "missing marker", status: 404, body: "" },
    { name: "malformed marker", status: 200, body: "{" },
    {
      name: "duplicate root field",
      status: 200,
      body: JSON.stringify(validRevisionThreeMarker).replace(/^\{/, '{"schema":"airplan-upload",'),
    },
    {
      name: "duplicate nested field",
      status: 200,
      body: JSON.stringify(validRevisionThreeMarker).replace(
        '"producer":{"name":"airplan"',
        '"producer":{"name":"airplan","name":"airplan"',
      ),
    },
    {
      name: "wrong version",
      status: 200,
      body: JSON.stringify({ ...validRevisionThreeMarker, version: 5 }),
    },
    {
      name: "future version",
      status: 200,
      body: JSON.stringify({ ...validRevisionThreeMarker, version: 8 }),
    },
    {
      name: "wrong directory",
      status: 200,
      body: JSON.stringify({ ...validRevisionThreeMarker, directory: "x".repeat(26) }),
    },
    {
      name: "non-adjacent object ancestor conflict",
      status: 200,
      body: JSON.stringify(objectAncestorConflictMarker),
    },
    {
      name: "non-adjacent page ancestor conflict",
      status: 200,
      body: JSON.stringify(pageAncestorConflictMarker),
    },
    {
      name: "noncanonical repository",
      status: 200,
      body: JSON.stringify({
        ...validRevisionThreeMarker,
        repo: "https://github.com/acme/service.git",
      }),
    },
    {
      name: "noncanonical slug",
      status: 200,
      body: JSON.stringify({ ...validRevisionThreeMarker, slug: "Index" }),
    },
    {
      name: "non-UTC timestamp",
      status: 200,
      body: JSON.stringify({
        ...validRevisionThreeMarker,
        created_at: "2026-08-15T11:10:00+01:00",
      }),
    },
    {
      name: "missing producer",
      status: 200,
      body: JSON.stringify({ ...validRevisionThreeMarker, producer: undefined }),
    },
    {
      name: "missing light theme provenance",
      status: 200,
      body: JSON.stringify({
        ...validRevisionThreeMarker,
        render: {
          ...validRevisionThreeMarker.render,
          themes: { ...validRevisionThreeMarker.render.themes, default_light: undefined },
        },
      }),
    },
    {
      name: "null dark theme provenance",
      status: 200,
      body: JSON.stringify({
        ...validRevisionThreeMarker,
        render: {
          ...validRevisionThreeMarker.render,
          themes: { ...validRevisionThreeMarker.render.themes, default_dark: null },
        },
      }),
    },
    {
      name: "oversized theme provenance",
      status: 200,
      body: JSON.stringify({
        ...validRevisionThreeMarker,
        render: {
          ...validRevisionThreeMarker.render,
          themes: { ...validRevisionThreeMarker.render.themes, default_light: "a".repeat(49) },
        },
      }),
    },
    {
      name: "wrong chain",
      status: 200,
      body: JSON.stringify({
        ...validRevisionThreeMarker,
        revision: { ...validRevisionThreeMarker.revision, chain_id: "z".repeat(26) },
      }),
    },
    {
      name: "reserved case-folded object",
      status: 200,
      body: JSON.stringify({
        ...validRevisionThreeMarker,
        objects: [
          ...validRevisionThreeMarker.objects,
          {
            name: "docs/.AIRPLAN-secret",
            role: "asset",
            bytes: 0,
            content_type: "application/octet-stream",
            sha256: "f".repeat(64),
          },
        ],
      }),
    },
    {
      name: "oversized marker",
      status: 200,
      body: JSON.stringify({ ...validRevisionThreeMarker, padding: "x".repeat(4 * 1024 * 1024) }),
    },
    {
      name: "mismatched entrypoint",
      status: 200,
      body: JSON.stringify({ ...validRevisionThreeMarker, entrypoint: "other.html" }),
    },
    {
      name: "traversal mapping",
      status: 200,
      body: JSON.stringify({
        ...validRevisionThreeMarker,
        pages: [
          validRevisionThreeMarker.pages[0],
          { ...validRevisionThreeMarker.pages[1], page: "../escape.html" },
        ],
      }),
    },
    {
      name: "duplicate rendered mapping",
      status: 200,
      body: JSON.stringify({
        ...validRevisionThreeMarker,
        pages: [
          ...validRevisionThreeMarker.pages,
          { ...validRevisionThreeMarker.pages[1], path: "docs/copy.md" },
        ],
      }),
    },
    {
      name: "missing logical page",
      status: 200,
      body: JSON.stringify({
        ...validRevisionThreeMarker,
        pages: validRevisionThreeMarker.pages.slice(0, 1),
      }),
    },
  ];
  for (const invalid of invalidTargets) {
    await page.unroute(markerPattern);
    await page.route(markerPattern, (route) =>
      route.fulfill({
        status: invalid.status,
        contentType: "application/json",
        body: invalid.body,
      }),
    );
    await page.goto(currentChild + "#deep-dive");
    await page.getByRole("combobox", { name: "Document revision" }).selectOption({
      label: "Revision 3 (Latest)",
    });
    await expect(page, invalid.name).toHaveURL(targetEntry);
  }

  await page.goto(currentChild + "#deep-dive");
  await page.evaluate(
    (limit) => {
      sessionStorage.removeItem("airplan-marker-stream-pulls");
      sessionStorage.removeItem("airplan-marker-stream-cancelled");
      const nativeFetch = window.fetch.bind(window);
      window.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
        const requestURL = input instanceof Request ? input.url : String(input);
        if (!new URL(requestURL, window.location.href).pathname.endsWith("/.airplan.json"))
          return nativeFetch(input, init);
        let pulls = 0;
        return new Response(
          new ReadableStream<Uint8Array>({
            pull(controller) {
              pulls += 1;
              sessionStorage.setItem("airplan-marker-stream-pulls", String(pulls));
              controller.enqueue(new Uint8Array(limit + 1));
              if (pulls === 5) controller.close();
            },
            cancel() {
              sessionStorage.setItem("airplan-marker-stream-cancelled", "true");
            },
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }) as typeof window.fetch;
    },
    4 * 1024 * 1024,
  );
  await page.getByRole("combobox", { name: "Document revision" }).selectOption({
    label: "Revision 3 (Latest)",
  });
  await expect(page).toHaveURL(targetEntry);
  await expect
    .poll(() => page.evaluate(() => sessionStorage.getItem("airplan-marker-stream-cancelled")))
    .toBe("true");
  const markerPulls = Number(
    await page.evaluate(() => sessionStorage.getItem("airplan-marker-stream-pulls")),
  );
  expect(markerPulls).toBeGreaterThan(0);
  expect(markerPulls).toBeLessThan(5);
});

test("revision metadata rejects same-origin URLs outside the current key prefix", async ({
  page,
}) => {
  const currentDir = "e".repeat(26);
  const otherDir = "f".repeat(26);
  await page.route("**/.airplan-versions.json?*", (route) =>
    route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({
        schema: "airplan-versions",
        version: 1,
        chain_id: "g".repeat(26),
        current_revision: 1,
        latest_revision: 2,
        last_assigned_revision: 2,
        revisions: [
          {
            number: 1,
            url: `${baseURL}/${currentDir}/plan.html`,
            created_at: "2026-08-15T10:00:00Z",
          },
          {
            number: 2,
            url: `${baseURL}/other/${otherDir}/plan.html`,
            created_at: "2026-08-15T10:10:00Z",
            diff_url: `${baseURL}/other/${otherDir}/.airplan-changes.diff`,
          },
        ],
      }),
    }),
  );
  await page.goto(`${baseURL}/${currentDir}/plan.html`);
  await expect(page.getByRole("combobox", { name: "Document revision" })).toHaveCount(0);
  await expect(page.locator(".revision-heading.is-picker")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Browser smoke plan" })).toBeVisible();
});

test("valid revision metadata with one live member labels it as latest", async ({ page }) => {
  const currentDir = "h".repeat(26);
  const warnings: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "warning") warnings.push(message.text());
  });
  await page.route("**/.airplan-versions.json?*", (route) =>
    route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({
        schema: "airplan-versions",
        version: 1,
        chain_id: "i".repeat(26),
        current_revision: 2,
        latest_revision: 2,
        last_assigned_revision: 2,
        revisions: [
          {
            number: 1,
            deleted: true,
            deleted_at: "2026-08-15T10:20:00Z",
          },
          {
            number: 2,
            url: `${baseURL}/${currentDir}/plan.html`,
            created_at: "2026-08-15T10:10:00Z",
            diff_url: `${baseURL}/${currentDir}/.airplan-changes.diff`,
          },
        ],
      }),
    }),
  );
  await page.goto(`${baseURL}/${currentDir}/plan.html`);
  const picker = page.getByRole("combobox", { name: "Document revision" });
  await expect(picker).toBeVisible();
  await expect(picker.locator("option")).toHaveText(["Revision 2 (Latest)"]);
  await expect(page.locator(".revision-picker-label")).toHaveText("Revision 2 (Latest)");
  await expect(page.locator("[data-revision-heading]")).not.toHaveClass(/is-stale/);
  expect(warnings).toEqual([]);
});

test("empty revision metadata fails closed without breaking the document", async ({ page }) => {
  const currentDir = "j".repeat(26);
  const warnings: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "warning") warnings.push(message.text());
  });
  await page.route("**/.airplan-versions.json?*", (route) =>
    route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({
        schema: "airplan-versions",
        version: 1,
        chain_id: "k".repeat(26),
        current_revision: 1,
        latest_revision: 0,
        last_assigned_revision: 0,
        revisions: [],
      }),
    }),
  );
  await page.goto(`${baseURL}/${currentDir}/plan.html`);
  await expect(page.getByRole("combobox", { name: "Document revision" })).toHaveCount(0);
  await expect(page.locator(".revision-heading.is-picker")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Browser smoke plan" })).toBeVisible();
  await expect
    .poll(() => warnings)
    .toContain("airplan: revision metadata is unavailable or invalid");
});

test("revision Changes view switches and exposes its adjacent raw diff", async ({ page }) => {
  const firstDir = "q".repeat(26);
  const currentDir = "r".repeat(26);
  const revisions = [
    {
      number: 1,
      url: `${baseURL}/${firstDir}/plan.html`,
      created_at: "2026-08-15T10:00:00Z",
    },
    {
      number: 2,
      url: `${baseURL}/${currentDir}/plan.html`,
      created_at: "2026-08-15T10:10:00Z",
      diff_url: `${baseURL}/${currentDir}/.airplan-changes.diff`,
    },
  ];
  await page.route("**/.airplan-versions.json?*", (route) =>
    route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({
        schema: "airplan-versions",
        version: 1,
        chain_id: "s".repeat(26),
        current_revision: 2,
        latest_revision: 2,
        last_assigned_revision: 2,
        revisions,
      }),
    }),
  );
  await page.goto(revisions[1].url);
  await page.setViewportSize({ width: 1400, height: 800 });
  const wideControlLayout = await page.locator(".page-shell").evaluate((element) => {
    const topControlsElement = element.querySelector<HTMLElement>(".top-controls")!;
    const topControls = topControlsElement.getBoundingClientRect();
    const toolbar = element
      .querySelector<HTMLElement>(".top-controls .toolbar")!
      .getBoundingClientRect();
    const actionElement = element.querySelector<HTMLElement>(".toolbar .file-actions button")!;
    const trailingAction = element.querySelector<HTMLElement>(".appearance-trigger")!;
    const action = actionElement.getBoundingClientRect();
    const actionStyle = getComputedStyle(actionElement);
    const headingRow = element
      .querySelector<HTMLElement>(".document-heading-row")!
      .getBoundingClientRect();
    const heading = element.querySelector<HTMLElement>(".document-heading-row h1")!;
    const headingBounds = heading.getBoundingClientRect();
    const headingStyle = getComputedStyle(heading);
    const viewElement = element.querySelector<HTMLElement>(".viewtoggle button")!;
    const view = viewElement.getBoundingClientRect();
    const viewStyle = getComputedStyle(viewElement);
    const modeToggle = element.querySelector<HTMLElement>(".mode-toggle")!.getBoundingClientRect();
    const activeMode = element
      .querySelector<HTMLElement>(".mode-toggle button.active")!
      .getBoundingClientRect();
    const revisionControls = element
      .querySelector<HTMLElement>(".revision-controls")!
      .getBoundingClientRect();
    const revisionPickerElement = element.querySelector<HTMLElement>(
      ".revision-heading.is-picker",
    )!;
    const revisionPicker = element
      .querySelector<HTMLElement>(".revision-heading.is-picker")!
      .getBoundingClientRect();
    const allChangesElement = element.querySelector<HTMLElement>(".all-changes-link")!;
    const allChanges = allChangesElement.getBoundingClientRect();
    const viewControlsStyle = getComputedStyle(
      element.querySelector<HTMLElement>(".view-controls")!,
    );
    return {
      actionCenter: action.top + action.height / 2,
      actionColor: actionStyle.color,
      actionFontSize: actionStyle.fontSize,
      actionLineHeight: actionStyle.lineHeight,
      actionRightInset: toolbar.right - trailingAction.getBoundingClientRect().right,
      frostedLeft: topControls.left,
      frostedRight: topControls.right,
      frostedWidth: topControls.width,
      headingMaxWidth: headingStyle.maxWidth,
      headingWidth: headingBounds.width,
      headingRowWidth: headingRow.width,
      modeTrackHeight: modeToggle.height,
      modeButtonHeight: activeMode.height,
      revisionHeight: revisionPicker.height,
      allChangesHeight: allChanges.height,
      controlsAligned:
        Math.abs(
          modeToggle.top + modeToggle.height / 2 - (revisionPicker.top + revisionPicker.height / 2),
        ) < 1,
      revisionRightAligned: Math.abs(revisionControls.right - revisionPicker.right) < 1,
      allChangesBeforeRevision: allChanges.right <= revisionPicker.left,
      revisionBackground: getComputedStyle(revisionPickerElement).backgroundColor,
      allChangesBackground: getComputedStyle(allChangesElement).backgroundColor,
      allChangesColor: getComputedStyle(allChangesElement).color,
      topControlsPosition: getComputedStyle(topControlsElement).position,
      toolbarLeft: toolbar.left,
      toolbarRight: toolbar.right,
      toolbarBottom: topControls.bottom,
      viewFontSize: viewStyle.fontSize,
      viewLineHeight: viewStyle.lineHeight,
      viewTop: view.top,
      viewBorderBottomWidth: viewControlsStyle.borderBottomWidth,
    };
  });
  expect(wideControlLayout.viewFontSize).toBe(wideControlLayout.actionFontSize);
  expect(wideControlLayout.viewLineHeight).toBe(wideControlLayout.actionLineHeight);
  expect(wideControlLayout.viewBorderBottomWidth).toBe("0px");
  expect(wideControlLayout.headingMaxWidth).toBe("none");
  expect(wideControlLayout.headingWidth).toBeCloseTo(wideControlLayout.headingRowWidth, 0);
  expect(wideControlLayout.modeTrackHeight).toBeGreaterThan(wideControlLayout.revisionHeight);
  expect(wideControlLayout.modeButtonHeight).toBeCloseTo(wideControlLayout.revisionHeight, 0);
  expect(wideControlLayout.modeButtonHeight).toBeCloseTo(wideControlLayout.allChangesHeight, 0);
  expect(wideControlLayout.controlsAligned).toBe(true);
  expect(wideControlLayout.revisionRightAligned).toBe(true);
  expect(wideControlLayout.allChangesBeforeRevision).toBe(true);
  expect(wideControlLayout.revisionBackground).toBe("rgba(0, 0, 0, 0)");
  expect(wideControlLayout.allChangesBackground).toBe("rgba(0, 0, 0, 0)");
  expect(wideControlLayout.allChangesColor).toBe(wideControlLayout.actionColor);
  expect(wideControlLayout.topControlsPosition).toBe("sticky");
  expect(wideControlLayout.frostedLeft).toBeCloseTo(0, 0);
  expect(wideControlLayout.frostedRight).toBeCloseTo(1400, 0);
  expect(wideControlLayout.frostedWidth).toBeCloseTo(1400, 0);
  expect(wideControlLayout.toolbarLeft).toBeCloseTo(268, 0);
  expect(wideControlLayout.toolbarRight).toBeCloseTo(1132, 0);
  expect(wideControlLayout.viewTop).toBeGreaterThan(wideControlLayout.toolbarBottom);
  await expect(
    page.locator(".toolbar-breadcrumb .document-breadcrumb-segment:last-child"),
  ).toHaveText("plan.md");
  await expect(page.locator(".document-header").getByRole("heading", { level: 1 })).toHaveText(
    "Browser revision",
  );
  await expect(page.locator(".document-breadcrumb-revision")).toHaveCount(0);

  await page.setViewportSize({ width: 1000, height: 800 });
  const mediumControlLayout = await page.locator(".top-controls").evaluate((element) => {
    const frosted = element.getBoundingClientRect();
    const controls = element.querySelector<HTMLElement>(".toolbar")!.getBoundingClientRect();
    const action = element.querySelector<HTMLElement>(".appearance-trigger")!;
    return {
      actionRightInset: controls.right - action.getBoundingClientRect().right,
      frostedLeft: frosted.left,
      frostedRight: frosted.right,
      frostedWidth: frosted.width,
      toolbarLeft: controls.left,
      toolbarRight: controls.right,
    };
  });
  expect(mediumControlLayout.actionRightInset).toBeCloseTo(wideControlLayout.actionRightInset, 0);
  expect(mediumControlLayout.frostedLeft).toBeCloseTo(0, 0);
  expect(mediumControlLayout.frostedRight).toBeCloseTo(1000, 0);
  expect(mediumControlLayout.frostedWidth).toBeCloseTo(1000, 0);
  expect(mediumControlLayout.toolbarLeft).toBeCloseTo(68, 0);
  expect(mediumControlLayout.toolbarRight).toBeCloseTo(932, 0);

  const pageShell = page.locator(".page-shell");
  for (const width of [700]) {
    await page.setViewportSize({ width, height: 800 });
    await expect
      .poll(() =>
        pageShell.evaluate((element) => {
          const view = element.querySelector(".view-controls .viewtoggle")!;
          const revision = element.querySelector(".revision-controls")!;
          return {
            domOrder: Boolean(
              revision.compareDocumentPosition(view) & Node.DOCUMENT_POSITION_FOLLOWING,
            ),
            visualOrder:
              revision.getBoundingClientRect().bottom <= view.getBoundingClientRect().top,
          };
        }),
      )
      .toEqual({ domOrder: true, visualOrder: true });
  }
  await expect(page.getByRole("button", { name: "Read view" }).locator("svg.icon")).toHaveCount(1);
  await expect(page.getByRole("button", { name: "Source view" }).locator("svg.icon")).toHaveCount(
    1,
  );
  await page.setViewportSize({ width: 700, height: 800 });
  const toolbarLayout = await page.locator(".top-controls").evaluate((element) => {
    const view = document.querySelector(".view-controls .viewtoggle")!.getBoundingClientRect();
    const frosted = element.getBoundingClientRect();
    const toolbar = element.querySelector<HTMLElement>(".toolbar")!.getBoundingClientRect();
    return {
      display: getComputedStyle(element).display,
      frostedLeft: frosted.left,
      frostedRight: frosted.right,
      frostedWidth: frosted.width,
      position: getComputedStyle(element).position,
      toolbarBottom: frosted.bottom,
      toolbarLeft: toolbar.left,
      toolbarRight: toolbar.right,
      viewTop: view.top,
    };
  });
  expect(toolbarLayout.display).toBe("flex");
  expect(toolbarLayout.frostedLeft).toBeCloseTo(0, 0);
  expect(toolbarLayout.frostedRight).toBeCloseTo(700, 0);
  expect(toolbarLayout.frostedWidth).toBeCloseTo(700, 0);
  expect(toolbarLayout.position).toBe("sticky");
  expect(toolbarLayout.toolbarLeft).toBeCloseTo(0, 0);
  expect(toolbarLayout.toolbarRight).toBeCloseTo(700, 0);
  expect(toolbarLayout.viewTop).toBeGreaterThanOrEqual(toolbarLayout.toolbarBottom);
  const collapsedToolbarHeights = [];
  for (const width of [1000, 700, 520]) {
    await page.setViewportSize({ width, height: 800 });
    collapsedToolbarHeights.push(
      await page.locator(".toolbar").evaluate((element) => element.getBoundingClientRect().height),
    );
  }
  expect(collapsedToolbarHeights).toEqual([56, 56, 56]);
  const modeBackgrounds = await page
    .locator(".view-controls .mode-toggle button")
    .evaluateAll((buttons) =>
      buttons.map((button) => ({
        active: button.classList.contains("active"),
        background: getComputedStyle(button).backgroundColor,
      })),
    );
  expect(
    modeBackgrounds.filter((button) => !button.active).map((button) => button.background),
  ).toEqual(["rgba(0, 0, 0, 0)", "rgba(0, 0, 0, 0)"]);
  expect(modeBackgrounds.find((button) => button.active)?.background).not.toBe("rgba(0, 0, 0, 0)");
  const pagesButton = page.getByRole("button", { name: "Open pages" });
  await expect(pagesButton).toBeVisible();
  await pagesButton.click();
  await page.locator(".pages-popover-nav").getByRole("link", { name: "Notes notes.md" }).click();
  await expect(page).toHaveURL(`${baseURL}/${currentDir}/notes.html`);
  await expect(page.getByRole("heading", { level: 1, name: "Notes" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Open raw markdown" })).toHaveAttribute(
    "href",
    "./notes.md",
  );
  await expect(page.getByRole("link", { name: "All changes" })).toHaveAttribute(
    "href",
    "./plan.html#airplan-all-changes",
  );
  const notesSource = await page.request.get(`${baseURL}/${currentDir}/notes.md`);
  expect(notesSource.ok()).toBe(true);
  expect(await notesSource.text()).toBe("# Notes\n\nSupporting revision fixture page.\n");
  await page.goto(revisions[1].url);
  const changesButton = page.getByRole("button", { name: "Changes view" });
  await expect(changesButton).toBeVisible();
  await expect(changesButton.locator("svg.icon")).toHaveCount(1);
  await changesButton.click();
  await expect(page.locator("#changes")).toBeVisible();
  await expect(page.locator("#rendered")).toBeHidden();
  await expect(page.locator("#changes")).toContainText("Changes to plan.md from revision 1");
  await expect(page.locator("#changes")).toContainText("-Original");
  await expect(page.locator("#changes")).toContainText("+Revised");
  await expect(page.getByRole("link", { name: "Open raw diff" })).toHaveAttribute(
    "href",
    "./.airplan-changes.diff",
  );
  await page.emulateMedia({ media: "print" });
  await expect(page.locator("#changes")).toBeHidden();
  await expect(page.locator("#rendered")).toBeVisible();
  await page.emulateMedia({ media: "screen" });
  await page.getByRole("button", { name: "Read view" }).click();
  await expect(page.locator("#rendered")).toBeVisible();
  await expect(page.locator("#changes")).toBeHidden();
  await page.getByRole("link", { name: "All changes" }).click();
  await expect(page).toHaveURL(/#airplan-all-changes$/);
  await expect(page.locator("[data-airplan-all-changes]")).toBeVisible();
  await expect(page.locator("#rendered")).toBeHidden();
  await expect(page.getByRole("button", { name: "Open pages" })).toBeHidden();
  const allChangesActions = page.getByRole("navigation", { name: "All changes actions" });
  await expect(allChangesActions.getByRole("link", { name: "Back to plan.md" })).toBeVisible();
  await expect(allChangesActions.getByRole("link", { name: "Open raw diff" })).toBeVisible();
  await expect(page.locator(".toolbar-context-history")).toHaveText("Bundle history");
  await expect(page.locator(".toolbar-context-history")).toBeVisible();
  await expect(page.locator(".document-header")).toBeHidden();
  const historyRevision = page
    .locator("[data-airplan-all-changes]")
    .getByRole("combobox", { name: "Document revision" });
  await expect(historyRevision).toBeVisible();
  await expect(historyRevision.locator("option")).toHaveCount(2);
  const actionPlacement = await allChangesActions.evaluate((element) => {
    const back = element.querySelector(".all-changes-back")!;
    const raw = element.querySelector(".raw-diff")!;
    const heading = element.querySelector("h1")!;
    const diff = element.parentElement!.parentElement!.querySelector("pre")!;
    return {
      backBeforeHeading: back.getBoundingClientRect().bottom <= heading.getBoundingClientRect().top,
      backBeforeDiff: back.getBoundingClientRect().bottom <= diff.getBoundingClientRect().top,
      rawBeforeDiff: raw.getBoundingClientRect().bottom <= diff.getBoundingClientRect().top,
    };
  });
  expect(actionPlacement).toEqual({
    backBeforeHeading: true,
    backBeforeDiff: true,
    rawBeforeDiff: true,
  });
  await page.reload();
  await expect(page.locator("[data-airplan-all-changes]")).toBeVisible();
  await page.goBack();
  await expect(page).not.toHaveURL(/#airplan-all-changes$/);
  await expect(page.locator("#rendered")).toBeVisible();
  await page.getByRole("link", { name: "All changes" }).click();
  await historyRevision.selectOption(revisions[0].url);
  await expect(page).toHaveURL(revisions[0].url);
  await expect(page.locator("#rendered")).toBeVisible();
});

test("single-page revision omits the redundant All changes action", async ({ page }) => {
  const firstDir = "u".repeat(26);
  const currentDir = "t".repeat(26);
  const revisions = [
    {
      number: 1,
      url: `${baseURL}/${firstDir}/single.html`,
      created_at: "2026-08-15T10:00:00Z",
    },
    {
      number: 2,
      url: `${baseURL}/${currentDir}/single.html`,
      created_at: "2026-08-15T10:10:00Z",
      diff_url: `${baseURL}/${currentDir}/.airplan-changes.diff`,
    },
  ];
  await page.route("**/.airplan-versions.json?*", (route) =>
    route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({
        schema: "airplan-versions",
        version: 1,
        chain_id: "t".repeat(26),
        current_revision: 2,
        latest_revision: 2,
        last_assigned_revision: 2,
        revisions,
      }),
    }),
  );

  await page.goto(revisions[1].url);
  await expect(page.getByRole("combobox", { name: "Document revision" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Changes view" })).toBeVisible();
  await expect(page.getByRole("link", { name: "All changes" })).toHaveCount(0);
});

test("rendered page controls work", async ({ context, page }, testInfo) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: baseURL });
  await page.goto(baseURL);

  const dark = testInfo.project.name.endsWith("-dark");
  await expect(page).toHaveTitle("Browser smoke plan");
  await expect(page.getByRole("heading", { level: 1, name: "Browser smoke plan" })).toBeVisible();
  await expect(page.locator("#rendered").getByText("This fixture verifies")).toBeVisible();
  const toolbar = page.getByRole("navigation", { name: "Document controls" });
  const narrow = testInfo.project.name.startsWith("narrow-");
  // Chromium 159 serializes the computed flex-end keyword as flow-end.
  await expect(toolbar).toHaveCSS("justify-content", /^(flex|flow)-end$/);
  await expect
    .poll(() =>
      toolbar.evaluate((element) =>
        Array.from(element.querySelectorAll(".copy-source, .download, .raw, .appearance"))
          .filter((child) => !(child as HTMLElement).hidden)
          .map((child) =>
            Array.from(child.classList).find((name) =>
              ["copy-source", "download", "raw", "appearance"].includes(name),
            ),
          ),
      ),
    )
    .toEqual(["copy-source", "appearance"]);
  await expect(page.locator(".view-controls .viewtoggle")).toBeVisible();
  await expect(toolbar.locator(".viewtoggle")).toHaveCount(0);
  const dividerDisplay = await page
    .locator(".appearance")
    .evaluate((element) => getComputedStyle(element, "::before").display);
  const copyDivider = await page
    .locator(".copy-source")
    .evaluate((element) => getComputedStyle(element, "::before").content);
  expect(copyDivider).toBe("none");
  if (narrow) {
    const alignment = await toolbar.evaluate((element) => {
      const bounds = element.getBoundingClientRect();
      const styles = getComputedStyle(element);
      const theme = element.querySelector(".appearance")!.getBoundingClientRect();
      const copy = element.querySelector(".copy-source")!.getBoundingClientRect();
      const fileActions = element.querySelector(".file-actions")!.getBoundingClientRect();
      return {
        right: bounds.right - theme.right,
        rightPadding: Number.parseFloat(styles.paddingRight),
        themeCenter: theme.top + theme.height / 2,
        copyCenter: copy.top + copy.height / 2,
        actionsRight: bounds.right - fileActions.right,
      };
    });
    expect(alignment.right).toBeCloseTo(alignment.rightPadding, 0);
    expect(alignment.copyCenter).toBeCloseTo(alignment.themeCenter, 0);
    expect(alignment.actionsRight).toBeGreaterThanOrEqual(0);
    expect(dividerDisplay).toBe("none");
  } else {
    expect(dividerDisplay).not.toBe("none");
    const dividerSpacing = await page.locator(".appearance").evaluate((element) => {
      const bounds = element.getBoundingClientRect();
      const divider = getComputedStyle(element, "::before");
      const previousAction = element.previousElementSibling!.lastElementChild!;
      const dividerX = bounds.left + Number.parseFloat(divider.left);
      const dividerWidth = Number.parseFloat(divider.width);
      return {
        before: dividerX - previousAction.getBoundingClientRect().right,
        after: bounds.left - (dividerX + dividerWidth),
      };
    });
    expect(dividerSpacing.before).toBeCloseTo(dividerSpacing.after, 0);
  }
  expect(
    await page.evaluate(
      (scheme) => window.matchMedia(`(prefers-color-scheme: ${scheme})`).matches,
      dark ? "dark" : "light",
    ),
  ).toBe(true);
  const theme = await page.evaluate(() => {
    const styles = window.getComputedStyle(document.body);
    const brightness = (value: string) =>
      (value.match(/\d+/g) || [])
        .slice(0, 3)
        .map(Number)
        .reduce((sum: number, channel: number) => sum + channel, 0);
    return {
      background: brightness(styles.backgroundColor),
      foreground: brightness(styles.color),
    };
  });
  if (dark) {
    expect(theme.background).toBeLessThan(theme.foreground);
  } else {
    expect(theme.background).toBeGreaterThan(theme.foreground);
  }

  await page.getByRole("button", { name: "Appearance" }).click();
  const lightTheme = page.getByRole("button", { name: "Light", exact: true });
  const systemTheme = page.getByRole("button", { name: "System", exact: true });
  const darkTheme = page.getByRole("button", { name: "Dark", exact: true });
  const diagram = page.locator("pre.mermaid svg").first();
  await expect(systemTheme).toHaveAttribute("aria-pressed", "true");
  await expect(diagram).toHaveAttribute(
    "data-mermaid-theme",
    dark ? "github-dark" : "github-light",
  );

  await lightTheme.click();
  await expect(page.locator("html")).toHaveAttribute("data-airplan-mode", "light");
  await expect(lightTheme).toHaveAttribute("aria-pressed", "true");
  await expect(diagram).toHaveAttribute("data-mermaid-theme", "github-light");
  await expect(page.locator(".chroma .nx").first()).toHaveCSS("color", "rgb(31, 35, 40)");

  await darkTheme.click();
  await expect(page.locator("html")).toHaveAttribute("data-airplan-mode", "dark");
  await expect(darkTheme).toHaveAttribute("aria-pressed", "true");
  await expect(diagram).toHaveAttribute("data-mermaid-theme", "github-dark");
  await expect(page.locator(".chroma .nx").first()).toHaveCSS("color", "rgb(230, 237, 243)");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-airplan-mode", "dark");
  await page.getByRole("button", { name: "Appearance" }).click();
  await expect(darkTheme).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("pre.mermaid svg").first()).toHaveAttribute(
    "data-mermaid-theme",
    "github-dark",
  );
  await systemTheme.click();
  await expect(page.locator("html")).toHaveAttribute("data-airplan-mode", "system");
  await expect(systemTheme).toHaveAttribute("aria-pressed", "true");

  if (testInfo.project.name.startsWith("narrow-")) {
    await expect(page.locator("#toc")).toBeHidden();
    const openToc = page.getByRole("button", {
      name: "Open table of contents",
    });
    await expect(openToc).toHaveAttribute("aria-hidden", "false");
    await openToc.click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("heading", { name: "Contents" })).toBeVisible();
    await dialog.getByRole("link", { name: "Code sample" }).click();
    await expect(dialog).toBeHidden();
    await expect(page).toHaveURL(/#code-sample$/);
  } else {
    const inlineToc = page.locator("#toc");
    await inlineToc.getByRole("link", { name: "Details" }).click();
    await expect(page).toHaveURL(/#details$/);
    await expect(page.getByRole("heading", { name: "Details" })).toBeVisible();
  }

  const renderedButton = page.getByRole("button", { name: "Read view" });
  const sourceButton = page.getByRole("button", { name: "Source view" });
  await expect(renderedButton).toHaveAttribute("aria-pressed", "true");
  await expect(sourceButton).toHaveAttribute("aria-pressed", "false");
  await sourceButton.click();
  await expect(sourceButton).toHaveAttribute("aria-pressed", "true");
  await expect(renderedButton).toHaveAttribute("aria-pressed", "false");
  await expect(page.locator("#source")).toBeVisible();
  await expect(page.locator("#rendered")).toBeHidden();

  await page.getByRole("button", { name: "Copy markdown" }).click();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(fixtureSource);

  await renderedButton.click();
  await expect(page.locator("#rendered")).toBeVisible();
  const copyCode = page.getByRole("button", { name: "Copy code" }).first();
  await copyCode.click();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(expectedCode);
});

test("authored disclosures look clickable and keep native behavior", async ({ page }) => {
  await page.goto(baseURL);
  const summaries = page.locator("#rendered summary");
  const summary = summaries.filter({ hasText: "Collapsed details" });
  const disclosure = page
    .getByRole("group")
    .filter({ has: page.locator(":scope > summary", { hasText: "Collapsed details" }) });
  const frontmatterSummary = summaries.filter({ hasText: "Frontmatter" });
  // Resolves the active theme's link color for the current media.
  const linkColor = () =>
    page.locator("#rendered").evaluate((rendered) => {
      const probe = document.createElement("span");
      probe.style.color = "var(--link)";
      rendered.append(probe);
      const color = getComputedStyle(probe).color;
      probe.remove();
      return color;
    });

  const screenLink = await linkColor();
  await expect(summary).toHaveCSS("cursor", "pointer");
  await expect(summary).not.toHaveCSS("user-select", "none");
  await expect(summary).toHaveCSS("display", "list-item");
  await expect(summary).toHaveCSS("list-style-type", "disclosure-closed");
  // Hover recolors only the marker, leaving text contrast untouched.
  const markerColor = () =>
    summary.evaluate((element) => getComputedStyle(element, "::marker").color);
  const restingMarker = await markerColor();
  const restingColor = await summary.evaluate((element) => getComputedStyle(element).color);
  const restingBackground = await summary.evaluate(
    (element) => getComputedStyle(element).backgroundColor,
  );
  expect(restingMarker).not.toBe(screenLink);
  await summary.hover();
  await expect.poll(markerColor).toBe(screenLink);
  await expect(summary).toHaveCSS("color", restingColor);
  await expect(summary).toHaveCSS("background-color", restingBackground);
  await page.mouse.move(0, 0);
  await expect.poll(markerColor).toBe(restingMarker);

  // A pointer click toggles natively without leaving a keyboard focus ring.
  await summary.click();
  await expect(disclosure).toHaveJSProperty("open", true);
  await expect(summary).toHaveCSS("list-style-type", "disclosure-open");
  await expect(summary).toBeFocused();
  await expect(summary).toHaveCSS("outline-style", "none");
  await summary.click();
  await expect(disclosure).toHaveJSProperty("open", false);

  await frontmatterSummary.focus();
  await page.keyboard.press("Tab");
  await expect(summary).toBeFocused();
  await expect(summary).toHaveCSS("outline-style", "solid");
  await expect(summary).toHaveCSS("outline-width", "2px");
  await expect(summary).toHaveCSS("outline-offset", "2px");
  await expect(summary).toHaveCSS("outline-color", screenLink);
  await page.keyboard.press("Enter");
  await expect(disclosure).toHaveJSProperty("open", true);
  await page.keyboard.press("Enter");
  await expect(disclosure).toHaveJSProperty("open", false);

  // The frontmatter box clips overflow, so its ring is inset.
  await page.keyboard.press("Shift+Tab");
  await expect(frontmatterSummary).toBeFocused();
  await expect(frontmatterSummary).toHaveCSS("cursor", "pointer");
  await expect(frontmatterSummary).toHaveCSS("outline-style", "solid");
  await expect(frontmatterSummary).toHaveCSS("outline-offset", "-2px");

  // The page's focus ring and hover cue are screen-only; print keeps the
  // browser's own focus handling. Print reflows the page, so hover again under
  // print media to keep the pointer over the summary.
  await page.keyboard.press("Tab");
  await expect(summary).toBeFocused();
  await page.emulateMedia({ media: "print" });
  await summary.hover();
  await expect(summary).toBeFocused();
  await expect(summary).not.toHaveCSS("outline-style", "solid");
  expect(await markerColor()).not.toBe(await linkColor());
  await page.emulateMedia({ media: "screen" });
  await expect(summary).toHaveCSS("outline-style", "solid");
});

test("toggling a disclosure keeps its summary in place on a scrolled page", async ({ page }) => {
  const viewport = page.viewportSize()!;
  await page.setViewportSize({ width: viewport.width, height: 400 });
  await page.goto(baseURL);
  const summary = page.locator("#rendered summary").filter({ hasText: "Collapsed details" });
  const disclosure = page
    .getByRole("group")
    .filter({ has: page.locator(":scope > summary", { hasText: "Collapsed details" }) });
  // Reads the summary's viewport offset after the next rendered frames, so
  // any scroll anchoring adjustment has been applied.
  const settledTop = () =>
    summary.evaluate(
      (element) =>
        new Promise<number>((resolve) =>
          requestAnimationFrame(() =>
            requestAnimationFrame(() => resolve(element.getBoundingClientRect().top)),
          ),
        ),
    );

  await summary.evaluate((element) => {
    const top = element.getBoundingClientRect().top + window.scrollY - 200;
    window.scrollTo({ top, behavior: "instant" });
  });
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
  const restingTop = await settledTop();
  expect(restingTop).toBeCloseTo(200, 0);

  await summary.click();
  await expect(disclosure).toHaveJSProperty("open", true);
  expect(await settledTop()).toBe(restingTop);

  await summary.click();
  await expect(disclosure).toHaveJSProperty("open", false);
  expect(await settledTop()).toBe(restingTop);
});

test("Mermaid viewer is shared, theme-aware, and responsive", async ({ page }, testInfo) => {
  await page.goto(baseURL);

  const triggers = page.getByRole("button", { name: "Open diagram viewer" });
  await expect(triggers).toHaveCount(4);
  const firstTrigger = triggers.first();
  await expect(firstTrigger).toHaveCSS("opacity", "0");
  await expect(firstTrigger).toHaveCSS("pointer-events", "none");
  await page.locator("pre.mermaid").first().hover();
  await expect(firstTrigger).toHaveCSS("opacity", "1");
  await firstTrigger.focus();
  await expect(firstTrigger).toBeFocused();
  await firstTrigger.click();

  const dialog = page.locator("[data-airplan-mermaid-dialog]");
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText("Mermaid diagram")).toBeVisible();
  await expect(dialog.locator("[data-airplan-mermaid-canvas]")).toBeFocused();
  const geometry = await dialog.evaluate((element) => {
    const bounds = element.getBoundingClientRect();
    return {
      width: bounds.width,
      height: bounds.height,
      viewportWidth: window.innerWidth,
      viewportHeight: window.innerHeight,
      background: getComputedStyle(element).backgroundColor,
    };
  });
  expect(geometry.width).toBeGreaterThan(geometry.viewportWidth * 0.9);
  expect(geometry.height).toBeGreaterThan(geometry.viewportHeight * 0.9);
  expect(geometry.background).toBe(
    testInfo.project.name.endsWith("-dark") ? "rgb(13, 17, 23)" : "rgb(255, 255, 255)",
  );

  const inlineIDs = await page
    .locator("pre.mermaid svg")
    .first()
    .locator("[id]")
    .evaluateAll((elements) => elements.map((el) => el.id));
  const inlineRootID = await page.locator("pre.mermaid svg").first().getAttribute("id");
  const clone = dialog.locator(".mermaid-surface > svg");
  const cloneData = await clone.evaluate((svg) => ({
    ids: Array.from(svg.querySelectorAll("[id]"), (el) => el.id),
    marker: svg.querySelector("[marker-end]")!.getAttribute("marker-end") || "",
    use: svg.querySelector("use")!.getAttribute("href") || "",
    link: svg.querySelector("a")!.getAttribute("href"),
    labelledBy: (svg.getAttribute("aria-labelledby") || "").split(/\s+/),
    describedBy: (svg.getAttribute("aria-describedby") || "").split(/\s+/),
    nestedLabelledBy: svg.querySelector("g")!.getAttribute("aria-labelledby") || "",
    style: svg.querySelector("style")!.textContent || "",
    foreignObjectText: svg.querySelector("foreignObject")?.textContent || "",
  }));
  expect(cloneData.ids.some((id) => inlineIDs.includes(id))).toBe(false);
  const referenced = [
    cloneData.marker.slice(5, -1),
    cloneData.use.slice(1),
    ...cloneData.labelledBy,
    ...cloneData.describedBy,
    cloneData.nestedLabelledBy,
  ];
  for (const id of referenced) {
    expect(cloneData.ids).toContain(id);
  }
  expect(cloneData.link).toBe(`#${inlineRootID}-node`);
  for (const id of cloneData.ids) {
    if (id.endsWith("-node") || id.endsWith("-label")) {
      expect(cloneData.style).toContain(`#${id}`);
    }
  }
  const cloneNodeID = cloneData.ids.find((id) => id.endsWith("-node"));
  expect(cloneData.style).toContain(`#${inlineRootID || ""}-node-extra{opacity:.5}`);
  expect(cloneData.style).not.toContain(`#${cloneNodeID}-extra`);
  expect(cloneData.foreignObjectText).toBe("HTML label");

  await dialog.getByRole("button", { name: "Close diagram viewer" }).click();
  await expect(dialog).toBeHidden();
  await expect(firstTrigger).toBeFocused();
  await page.locator("pre.mermaid").nth(1).hover();
  await triggers.nth(1).click();
  await expect(dialog).toBeVisible();
  await expect(page.locator("[data-airplan-mermaid-dialog]")).toHaveCount(1);
  await expect(dialog.locator(".mermaid-surface > svg")).toContainText("Source --> Render");
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(triggers.nth(1)).toBeFocused();
});

test("Mermaid themes render lazily, cache, reject races, and isolate failures", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-light", "one project covers Mermaid cache behavior");
  await page.goto(baseURL);
  const diagram = page.locator("pre.mermaid svg").first();
  await expect(diagram).toHaveAttribute("data-mermaid-theme", "github-light");
  await expect
    .poll(() =>
      page.evaluate(() => ({
        ...(globalThis as typeof globalThis & { __airplanMermaidRenders?: Record<string, number> })
          .__airplanMermaidRenders,
      })),
    )
    .toMatchObject({ "github-light": 4, "github-dark": 4 });

  await page.getByRole("button", { name: "Appearance" }).click();
  await page.getByRole("button", { name: "Light", exact: true }).click();
  const select = page.getByRole("combobox", { name: "Light theme", exact: true });
  await select.selectOption("tokyo-night");
  await expect(diagram).toHaveAttribute("data-mermaid-theme", "tokyo-night");
  await select.selectOption("solarized-light");
  await expect(diagram).toHaveAttribute("data-mermaid-theme", "solarized-light");
  await select.selectOption("tokyo-night");
  await expect(diagram).toHaveAttribute("data-mermaid-theme", "tokyo-night");
  expect(
    await page.evaluate(
      () =>
        (globalThis as typeof globalThis & { __airplanMermaidRenders: Record<string, number> })
          .__airplanMermaidRenders["tokyo-night"],
    ),
  ).toBe(4);

  await select.selectOption("github-dark");
  await expect(diagram).toHaveAttribute("data-mermaid-theme", "github-dark");
  await select.selectOption("tokyo-night");
  await select.selectOption("catppuccin-latte");
  await expect(diagram).toHaveAttribute("data-mermaid-theme", "catppuccin-latte");

  await select.selectOption("one-dark");
  await expect(page.locator("html")).toHaveAttribute("data-airplan-theme", "one-dark");
  await expect(diagram).toHaveAttribute("data-mermaid-theme", "catppuccin-latte");
  await page.emulateMedia({ media: "print" });
  await expect(diagram).toHaveAttribute("data-mermaid-theme", "github-light");
  await page.emulateMedia({ media: "screen" });
  await expect(diagram).toHaveAttribute("data-mermaid-theme", "catppuccin-latte");
  await select.selectOption("rose-pine-dawn");
  await expect(diagram).toHaveAttribute("data-mermaid-theme", "rose-pine-dawn");
});

test("Mermaid startup applies theme changes that arrive while rendering", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-light", "one project covers startup races");
  await page.addInitScript(() => {
    const fixtureWindow = globalThis as typeof globalThis & {
      __airplanMermaidDelay?: number;
      __airplanMermaidStartupTheme?: string;
    };
    fixtureWindow.__airplanMermaidDelay = 30;
    fixtureWindow.__airplanMermaidStartupTheme = "tokyo-night-day";
  });
  await page.goto(baseURL);
  await expect(page.locator("pre.mermaid svg").first()).toHaveAttribute(
    "data-mermaid-theme",
    "tokyo-night-day",
  );
});

test("Mermaid startup applies print changes that arrive while rendering", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-light", "one project covers startup print races");
  await page.addInitScript(() => {
    localStorage.setItem("airplan-color-mode", "dark");
    const fixtureWindow = globalThis as typeof globalThis & {
      __airplanMermaidDelay?: number;
      __airplanMermaidFailSource?: string;
      __airplanMermaidStartupPrint?: boolean;
    };
    fixtureWindow.__airplanMermaidDelay = 30;
    fixtureWindow.__airplanMermaidFailSource = "Source --> Render";
    fixtureWindow.__airplanMermaidStartupPrint = true;
  });
  await page.goto(baseURL);
  await expect(page.locator("html")).toHaveAttribute("data-airplan-theme", "github-dark");
  await expect(page.locator("pre.mermaid svg").first()).toHaveAttribute(
    "data-mermaid-theme",
    "github-light",
  );
  // With nothing drawn for the screen yet, print decides that this one failed.
  await expect(page.getByText(failureNote)).toHaveCount(1);
});

test("Mermaid shows no failure note while the visible theme can still draw", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-dark", "the failing theme must be the hidden one");
  await page.addInitScript(() => {
    localStorage.setItem("airplan-light-theme", "one-dark");
    const { promise, resolve } = Promise.withResolvers<void>();
    Object.assign(globalThis, {
      __airplanMermaidGates: { "github-dark": promise },
      releaseDarkTheme: resolve,
    });
  });
  await page.goto(baseURL);
  // Startup renders the light slot first, so all of its failures are in.
  await page.waitForFunction(
    () =>
      (globalThis as typeof globalThis & { __airplanMermaidRenders?: Record<string, number> })
        .__airplanMermaidRenders?.["github-dark"] === 1,
  );
  await expect(page.getByText(failureNote)).toHaveCount(0);
  await expect(page.locator("pre.mermaid:is(.mermaid-failed, [role])")).toHaveCount(0);

  await page.evaluate(() =>
    (globalThis as typeof globalThis & { releaseDarkTheme: () => void }).releaseDarkTheme(),
  );
  await expect(page.locator("pre.mermaid > svg")).toHaveCount(4);
  await expect(page.getByText(failureNote)).toHaveCount(0);
});

test("Mermaid shows a failure of the visible theme before the hidden theme renders", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-light", "the visible theme must render first");
  await page.addInitScript(() => {
    Object.assign(globalThis, {
      __airplanMermaidFailSource: "Source --> Render",
      __airplanMermaidGates: { "github-dark": new Promise(() => {}) },
    });
  });
  await page.goto(baseURL);
  await expect(page.getByRole("group", { name: failureNote, exact: true })).toHaveCount(1);
  await page.emulateMedia({ media: "print" });
  // The other diagrams have a drawing by now, which print can use.
  await expect(page.locator("pre.mermaid > svg")).toHaveCount(3);
  await expect(page.getByText(failureNote)).toHaveCount(1);
});

test("Mermaid prints the screen drawing when only the print theme fails", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-dark", "print and screen themes must differ");
  await page.addInitScript(() => {
    Object.assign(globalThis, {
      __airplanMermaidFailSource: "Source --> Render",
      __airplanMermaidFailTheme: "github-light",
    });
  });
  await page.emulateMedia({ media: "print" });
  await page.goto(baseURL);
  const drawings = page.locator("pre.mermaid > svg");
  await expect(drawings).toHaveCount(4);
  await expect(drawings.nth(1)).toHaveAttribute("data-mermaid-theme", "github-dark");
  await expect(drawings.nth(0)).toHaveAttribute("data-mermaid-theme", "github-light");
  await expect(page.getByText(failureNote)).toHaveCount(0);
});

test("Mermaid print render IDs replace disallowed key characters with hyphens", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-light", "one project covers generated IDs");
  await page.addInitScript(() => {
    localStorage.setItem("airplan-light-theme", "solarized-dark");
    localStorage.setItem("airplan-dark-theme", "tokyo-night");
  });
  await page.goto(baseURL);
  await page.emulateMedia({ media: "print" });
  await expect(page.locator("pre.mermaid > svg").first()).toHaveAttribute(
    "id",
    "airplan-mermaid---airplan-print-github-light-0",
  );
});

test("Mermaid isolates one failed diagram from valid diagrams", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-light", "one project covers diagram isolation");
  await page.goto(baseURL);
  await page.evaluate(() => {
    const fixtureWindow = globalThis as typeof globalThis & {
      __airplanMermaidFailSource?: string;
    };
    fixtureWindow.__airplanMermaidFailSource = "Source --> Render";
  });
  await page.getByRole("button", { name: "Appearance" }).click();
  await page.getByRole("button", { name: "Light", exact: true }).click();
  await page
    .getByRole("combobox", { name: "Light theme", exact: true })
    .selectOption("solarized-light");

  const diagrams = page.locator("pre.mermaid");
  await expect(diagrams.locator('svg[data-mermaid-theme="solarized-light"]')).toHaveCount(3);
  await expect(diagrams.nth(0).locator("svg[data-mermaid-theme]")).toHaveAttribute(
    "data-mermaid-theme",
    "solarized-light",
  );
  await expect(diagrams.nth(1).locator("svg[data-mermaid-theme]")).toHaveAttribute(
    "data-mermaid-theme",
    "github-light",
  );
  await expect(page.getByRole("button", { name: "Open diagram viewer" })).toHaveCount(4);
  await expect(page.getByText(failureNote)).toHaveCount(0);
});

test("Mermaid falls back to source for a diagram whose binding fails", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-light", "one project covers binding failures");
  await page.addInitScript(() => {
    Object.assign(globalThis, { __airplanMermaidFailBinding: "Source --> Render" });
  });
  const warnings: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "warning") warnings.push(message.text());
  });
  await page.goto(baseURL);

  const diagrams = page.locator("pre.mermaid");
  await expect(diagrams.locator(":scope > svg")).toHaveCount(3);
  await expect(diagrams.nth(1)).toHaveClass(/mermaid-failed/);
  await expect(diagrams.nth(1)).not.toHaveClass(/mermaid-rendered/);
  const source = "flowchart TD\n  Source --> Render --> Share\n";
  expect(await diagrams.nth(1).evaluate((block) => block.textContent)).toBe(source);
  await expect(page.getByRole("button", { name: "Open diagram viewer" })).toHaveCount(3);
  const note = page.getByText(failureNote);
  await expect(note).toHaveCount(1);
  const failedBlock = page.getByRole("group", { name: failureNote, exact: true });
  await expect(failedBlock).toHaveText(/^flowchart TD/);
  const [noteBox, blockBox] = [(await note.boundingBox())!, (await failedBlock.boundingBox())!];
  expect(noteBox.x).toBeCloseTo(blockBox.x);
  expect(noteBox.width).toBeCloseTo(blockBox.width);
  expect(noteBox.y + noteBox.height).toBeCloseTo(blockBox.y);

  // A drag from the text above the note to the end of the source.
  const above = page.getByText("Text above the diagram.");
  await note.evaluate((element) => {
    const paragraph = document.createElement("p");
    paragraph.textContent = "Text above the diagram.";
    element.before(paragraph);
  });
  await above.scrollIntoViewIfNeeded();
  const [start, end] = [(await above.boundingBox())!, (await failedBlock.boundingBox())!];
  await page.mouse.move(start.x + 1, start.y + start.height / 2);
  await page.mouse.down();
  await page.mouse.move(end.x + end.width - 4, end.y + end.height - 4, { steps: 5 });
  await page.mouse.up();
  const selected = await page.evaluate(() => getSelection()!.toString());
  expect(selected).toContain("Text above the diagram.");
  expect(selected).toContain(source.trim());
  expect(selected).not.toContain("could not be drawn");
  expect(warnings).toEqual([
    expect.stringMatching(/^airplan: Mermaid github-light diagram 2 binding failed/),
  ]);

  // Showing the same theme again tries again, without another render.
  await page.evaluate(() => {
    Object.assign(globalThis, { __airplanMermaidFailBinding: "" });
  });
  for (const colorScheme of ["dark", "light"] as const) {
    await page.emulateMedia({ colorScheme });
    await expect(
      diagrams.locator(`:scope > svg[data-mermaid-theme="github-${colorScheme}"]`),
    ).toHaveCount(4);
  }
  await expect(page.locator("pre.mermaid.mermaid-failed")).toHaveCount(0);
  await expect(note).toHaveCount(0);
  await expect(page.locator("pre.mermaid:is([role], [aria-labelledby])")).toHaveCount(0);
  expect(
    await page.evaluate(
      () =>
        (globalThis as typeof globalThis & { __airplanMermaidRenders: Record<string, number> })
          .__airplanMermaidRenders["github-light"],
    ),
  ).toBe(4);
});

for (const [failing, theme] of [
  ["screen", "github-dark"],
  ["print", "github-light"],
] as const) {
  test(`Mermaid shows source only on ${failing} when that binding fails`, async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop-dark", "print and screen themes must differ");
    await page.addInitScript((failingTheme) => {
      Object.assign(globalThis, {
        __airplanMermaidFailBinding: "Source --> Render",
        __airplanMermaidFailBindingTheme: failingTheme,
      });
    }, theme);
    await page.goto(baseURL);

    const block = page.locator("pre.mermaid").nth(1);
    for (const media of ["screen", "print", "screen", "print", "screen"] as const) {
      await page.emulateMedia({ media });
      if (media === failing) {
        await expect(block).toHaveText(/^flowchart TD\s+Source --> Render --> Share\s*$/);
        await expect(block).toHaveClass(/mermaid-failed/);
        await expect(page.getByText(failureNote)).toHaveCount(1);
        await expect(page.getByText(failureNote)).toBeVisible();
      } else {
        await expect(block.locator(":scope > svg")).toHaveAttribute(
          "data-mermaid-theme",
          media === "print" ? "github-light" : "github-dark",
        );
        await expect(block).not.toHaveClass(/mermaid-failed/);
        await expect(page.getByText(failureNote)).toHaveCount(0);
      }
    }
  });
}

test("Mermaid shows source after print when the screen theme never rendered", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-light", "one project covers failed screen themes");
  await page.addInitScript(() => localStorage.setItem("airplan-light-theme", "one-dark"));
  await page.goto(baseURL);

  const diagrams = page.locator("pre.mermaid");
  await expect(page.locator("pre.mermaid.mermaid-failed")).toHaveCount(4);
  await expect(page.getByText(failureNote)).toHaveCount(4);
  await page.emulateMedia({ media: "print" });
  await expect(diagrams.locator(':scope > svg[data-mermaid-theme="github-light"]')).toHaveCount(4);
  await expect(page.getByText(failureNote)).toHaveCount(0);
  await page.emulateMedia({ media: "screen" });
  await expect(page.locator("pre.mermaid.mermaid-failed")).toHaveCount(4);
  await expect(page.getByText(failureNote)).toHaveCount(4);
  await expect(diagrams.locator(":scope > svg")).toHaveCount(0);
});

test("Mermaid viewer closes when its diagram falls back to source", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-light", "one project covers binding failures");
  await page.addInitScript(() => {
    Object.assign(globalThis, {
      __airplanMermaidFailBinding: "Source --> Render",
      __airplanMermaidFailBindingTheme: "github-dark",
    });
  });
  await page.goto(baseURL);

  const block = page.locator("pre.mermaid").nth(1);
  await block.hover();
  await block.getByRole("button", { name: "Open diagram viewer" }).click();
  const dialog = page.locator("[data-airplan-mermaid-dialog]");
  await expect(dialog).toBeVisible();
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(block).toHaveClass(/mermaid-failed/);
  await expect(dialog).toBeHidden();
  await expect(block).toBeFocused();
  await expect(page.getByRole("group", { name: failureNote, exact: true })).toBeFocused();
  await expect(page.locator("body")).not.toHaveClass(/mermaid-dialog-open/);
});

test("Mermaid gets a Gantt width only from version 13 on a narrow page", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-light", "the test sets its own page widths");
  for (const [exports, width, narrow] of [
    ["", 390, false],
    ["export const createMermaid = () => ({});", 390, true],
    ["export const createMermaid = () => ({});", 1600, false],
  ] as const) {
    await page.unroute(mermaidURL);
    await page.route(mermaidURL, (route) =>
      route.fulfill({
        body: `${mermaidModule}\n${exports}`,
        contentType: "text/javascript; charset=utf-8",
      }),
    );
    await page.setViewportSize({ width, height: 844 });
    await page.goto(baseURL);
    await expect(page.locator("pre.mermaid > svg")).toHaveCount(4);
    const { gantt, pageWidth } = await page.evaluate(() => ({
      gantt: (globalThis as typeof globalThis & { __airplanMermaidOptions: { gantt?: unknown } })
        .__airplanMermaidOptions.gantt,
      pageWidth: document.body.clientWidth,
    }));
    expect(gantt).toEqual(narrow ? { useWidth: pageWidth } : undefined);
  }
});

test("kanban titles get the section label color only before Mermaid 13 in dark themes", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-light", "one project covers Mermaid's options");
  for (const [exports, dark] of [
    ["", expect.stringMatching(/\.cluster-label span \{ color: #[0-9a-f]{6}; \}$/)],
    ["export const createMermaid = () => ({});", null],
  ] as const) {
    await page.unroute(mermaidURL);
    await page.route(mermaidURL, (route) =>
      route.fulfill({
        body: `${mermaidModule}\n${exports}`,
        contentType: "text/javascript; charset=utf-8",
      }),
    );
    await page.goto(baseURL);
    await expect
      .poll(() =>
        page.evaluate(
          () =>
            (
              globalThis as typeof globalThis & {
                __airplanMermaidThemeCSS?: Record<string, string | null>;
              }
            ).__airplanMermaidThemeCSS,
        ),
      )
      .toEqual({ "github-light": null, "github-dark": dark });
  }
});

test("Mermaid opener media behavior follows input and motion preferences", async ({
  browser,
  page,
}, testInfo) => {
  test.skip(
    testInfo.project.name !== "desktop-light",
    "one desktop project covers computed media-query behavior",
  );

  await page.goto(baseURL);
  const trigger = page
    .getByRole("button", {
      name: "Open diagram viewer",
    })
    .first();
  await expect(trigger).toHaveCSS("opacity", "0");
  await expect(trigger).toHaveCSS("pointer-events", "none");

  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(trigger).toHaveCSS("transition-duration", "0s");

  const touchContext = await browser.newContext({
    colorScheme: "light",
    hasTouch: true,
    viewport: { width: 390, height: 844 },
  });
  try {
    const touchPage = await touchContext.newPage();
    await touchPage.route(mermaidURL, (route) =>
      route.fulfill({
        body: mermaidModule,
        contentType: "application/javascript",
        status: 200,
      }),
    );
    await touchPage.goto(baseURL);
    expect(await touchPage.evaluate(() => matchMedia("(hover: none)").matches)).toBe(true);
    expect(await touchPage.evaluate(() => matchMedia("(any-pointer: coarse)").matches)).toBe(true);
    const touchTrigger = touchPage
      .getByRole("button", {
        name: "Open diagram viewer",
      })
      .first();
    await expect(touchTrigger).toHaveCSS("opacity", "1");
    await expect(touchTrigger).toHaveCSS("pointer-events", "auto");
    const block = touchPage.locator("pre.mermaid").first();
    const [button, drawing] = [
      (await touchTrigger.boundingBox())!,
      (await block.locator(":scope > svg").boundingBox())!,
    ];
    expect(button.y + button.height).toBeLessThanOrEqual(drawing.y);
    await touchPage.emulateMedia({ media: "print" });
    await expect(touchTrigger).toBeHidden();
    expect(
      await block.evaluate((element) => {
        const { paddingBottom, paddingTop } = getComputedStyle(element);
        return paddingTop === paddingBottom;
      }),
    ).toBe(true);
  } finally {
    await touchContext.close();
  }
});

test("Mermaid viewer supports touch pinch zoom without a persistent focus ring", async ({
  browser,
}, testInfo) => {
  test.skip(
    testInfo.project.name !== "desktop-light",
    "one project covers touch viewer interactions",
  );

  const touchContext = await browser.newContext({
    colorScheme: "dark",
    hasTouch: true,
    viewport: { width: 390, height: 844 },
  });
  try {
    const touchPage = await touchContext.newPage();
    await touchPage.route(mermaidURL, (route) =>
      route.fulfill({
        body: mermaidModule,
        contentType: "application/javascript",
        status: 200,
      }),
    );
    await touchPage.goto(baseURL);
    const touchTrigger = touchPage
      .getByRole("button", {
        name: "Open diagram viewer",
      })
      .first();
    await touchTrigger.click();

    const dialog = touchPage.locator("[data-airplan-mermaid-dialog]");
    const canvas = dialog.locator("[data-airplan-mermaid-canvas]");
    const viewerSVG = dialog.locator(".mermaid-surface > svg");
    const zoom = dialog.locator("[data-airplan-mermaid-zoom-value]");
    await expect(canvas).toBeFocused();
    await expect(canvas).toHaveClass(/mermaid-canvas-pointer-focus/);
    await expect(canvas).toHaveCSS("outline-style", "none");
    await expect(canvas).toHaveCSS("content", "none", { pseudo: "after" });

    const initialPercent = Number.parseInt((await zoom.textContent()) || "", 10);
    const readViewBox = async (): Promise<[number, number, number, number]> => {
      const value = await viewerSVG.getAttribute("viewBox");
      const numbers = value?.trim().split(/\s+/).map(Number);
      if (numbers?.length !== 4 || numbers.some((number) => !Number.isFinite(number))) {
        throw new Error(`invalid Mermaid viewer viewBox: ${value}`);
      }
      return numbers as [number, number, number, number];
    };
    const initialViewBox = await readViewBox();
    const bounds = await canvas.boundingBox();
    if (!bounds) throw new Error("Mermaid touch canvas has no bounding box");
    const startRatio = { x: 0.35, y: 0.35 };
    const endRatio = { x: 0.4, y: 0.4 };
    const firstStartX = bounds.x + bounds.width * 0.2;
    const secondStartX = bounds.x + bounds.width * 0.5;
    const startY = bounds.y + bounds.height * startRatio.y;
    const firstEndX = bounds.x + bounds.width * 0.15;
    const secondEndX = bounds.x + bounds.width * 0.65;
    const endY = bounds.y + bounds.height * endRatio.y;
    const anchoredPoint = [
      initialViewBox[0] + startRatio.x * initialViewBox[2],
      initialViewBox[1] + startRatio.y * initialViewBox[3],
    ];

    await canvas.dispatchEvent("pointerdown", {
      button: 0,
      clientX: firstStartX,
      clientY: startY,
      isPrimary: true,
      pointerId: 91,
      pointerType: "touch",
    });
    await canvas.dispatchEvent("pointerdown", {
      button: 0,
      clientX: secondStartX,
      clientY: startY,
      isPrimary: false,
      pointerId: 92,
      pointerType: "touch",
    });
    await canvas.dispatchEvent("pointermove", {
      clientX: firstEndX,
      clientY: endY,
      isPrimary: true,
      pointerId: 91,
      pointerType: "touch",
    });
    await canvas.dispatchEvent("pointermove", {
      clientX: secondEndX,
      clientY: endY,
      isPrimary: false,
      pointerId: 92,
      pointerType: "touch",
    });

    await expect
      .poll(async () => Number.parseInt((await zoom.textContent()) || "", 10))
      .toBeGreaterThan(initialPercent * 1.5);
    const pinchedViewBox = await readViewBox();
    expect(pinchedViewBox[2]).toBeCloseTo(initialViewBox[2] * 0.6, 0);
    expect(pinchedViewBox[0] + endRatio.x * pinchedViewBox[2]).toBeCloseTo(anchoredPoint[0], 0);
    expect(pinchedViewBox[1] + endRatio.y * pinchedViewBox[3]).toBeCloseTo(anchoredPoint[1], 0);
    await expect(canvas).toHaveClass(/mermaid-canvas-pointer-focus/);

    await canvas.dispatchEvent("pointerup", {
      clientX: firstEndX,
      clientY: endY,
      isPrimary: true,
      pointerId: 91,
      pointerType: "touch",
    });
    const handoffDistance = { x: 30, y: 20 };
    await canvas.dispatchEvent("pointermove", {
      clientX: secondEndX + handoffDistance.x,
      clientY: endY + handoffDistance.y,
      isPrimary: false,
      pointerId: 92,
      pointerType: "touch",
    });
    const handedOffViewBox = await readViewBox();
    const pinchedScale = bounds.width / pinchedViewBox[2];
    expect(handedOffViewBox[0] - pinchedViewBox[0]).toBeCloseTo(-handoffDistance.x / pinchedScale);
    expect(handedOffViewBox[1] - pinchedViewBox[1]).toBeCloseTo(-handoffDistance.y / pinchedScale);
    await canvas.dispatchEvent("pointercancel", {
      clientX: secondEndX + handoffDistance.x,
      clientY: endY + handoffDistance.y,
      isPrimary: false,
      pointerId: 92,
      pointerType: "touch",
    });
    await expect(canvas).not.toHaveClass(/mermaid-canvas-panning/);

    await touchPage.keyboard.press("Escape");
    await expect(dialog).not.toBeVisible();
    await expect(touchTrigger).toBeFocused();
    await touchPage.keyboard.press("Enter");
    await expect(canvas).toBeFocused();
    await expect(canvas).not.toHaveClass(/mermaid-canvas-pointer-focus/);
    await expect(canvas).toHaveCSS("border-top-width", "2px", { pseudo: "after" });
  } finally {
    await touchContext.close();
  }
});

test("Mermaid viewer shows its whole keyboard ring above the diagram", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-light", "one project covers the focus ring");
  await page.addInitScript(() => {
    Object.assign(globalThis, {
      __airplanMermaidDrawing: {
        width: 400,
        height: 400,
        body: '<rect class="node" width="400" height="400" fill="rgb(255, 0, 0)"/>',
      },
    });
  });
  await page.goto(baseURL);
  // A smooth scroll to the button would shift the screenshot.
  await page
    .getByRole("button", { name: "Open diagram viewer" })
    .first()
    .evaluate((button) => button.focus({ preventScroll: true }));
  await page.keyboard.press("Enter");
  const canvas = page.locator("[data-airplan-mermaid-canvas]");
  await expect(canvas).toBeFocused();
  for (let press = 0; press < 12; press++) await page.keyboard.press("+");

  // Counts ring pixels in the middle of each side. The canvas can start between
  // two pixels, so the first row or column may belong to its neighbor.
  const screenshot = (await canvas.screenshot()).toString("base64");
  const colors = await canvas.evaluate(async (element, data) => {
    const image = new Image();
    image.src = `data:image/png;base64,${data}`;
    await image.decode();
    const { width, height } = image;
    const context = Object.assign(document.createElement("canvas"), { width, height }).getContext(
      "2d",
    )!;
    context.drawImage(image, 0, 0);
    const pixel = (x: number, y: number) =>
      `rgb(${Array.from(context.getImageData(x, y, 1, 1).data.slice(0, 3)).join(", ")})`;
    const [x, y] = [width >> 1, height >> 1];
    const probe = document.createElement("a");
    probe.style.color = "var(--link)";
    element.append(probe);
    const link = getComputedStyle(probe).color;
    probe.remove();
    const ringWidth = (at: (edge: number) => string) =>
      [0, 1, 2, 3].filter((edge) => at(edge) === link).length;
    return {
      inside: pixel(x, 10),
      ring: [
        ringWidth((edge) => pixel(x, edge)),
        ringWidth((edge) => pixel(x, height - 1 - edge)),
        ringWidth((edge) => pixel(edge, y)),
        ringWidth((edge) => pixel(width - 1 - edge, y)),
      ],
    };
  }, screenshot);
  expect(colors).toEqual({ inside: "rgb(255, 0, 0)", ring: [2, 2, 2, 2] });
});

test("reduced motion stops diagrams that animate in CSS", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-light", "one project covers reduced motion");
  await page.addInitScript(() => {
    Object.assign(globalThis, {
      __airplanMermaidDrawing: {
        width: 400,
        height: 100,
        // Mermaid 11 and 12 animate edges with an ID selector's specificity.
        body:
          "<style>@keyframes dash { to { stroke-dashoffset: 0; } }" +
          " :is(#fixture, svg) .edge { stroke-dasharray: 9, 5; animation: dash 20s linear infinite; }" +
          '</style><path class="edge" d="M0 50H400" stroke="black"/>',
      },
    });
  });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(baseURL);
  const block = page.locator("pre.mermaid").first();
  await block.hover();
  await block.getByRole("button", { name: "Open diagram viewer" }).click();
  const edges = [block.locator(".edge"), page.locator("[data-airplan-mermaid-surface] .edge")];
  for (const [reducedMotion, animation] of [
    ["reduce", "none"],
    ["no-preference", "dash"],
  ] as const) {
    await page.emulateMedia({ reducedMotion });
    for (const edge of edges) {
      await expect(edge).toHaveCSS("animation-name", animation);
      await expect(edge).toHaveCSS("stroke-dasharray", "9px, 5px");
    }
  }
});

test("Mermaid viewer zooms, pans, and preserves its view across themes", async ({
  page,
}, testInfo) => {
  test.skip(
    testInfo.project.name !== "desktop-light",
    "one desktop project covers the complete interaction cluster",
  );
  await page.goto(baseURL);
  const trigger = page
    .getByRole("button", {
      name: "Open diagram viewer",
    })
    .first();
  await page.locator("pre.mermaid").first().hover();
  await trigger.click();

  const dialog = page.locator("[data-airplan-mermaid-dialog]");
  const canvas = dialog.locator("[data-airplan-mermaid-canvas]");
  const surface = dialog.locator("[data-airplan-mermaid-surface]");
  const viewerSVG = dialog.locator(".mermaid-surface > svg");
  const zoom = dialog.locator("[data-airplan-mermaid-zoom-value]");
  const initialPercent = Number.parseInt((await zoom.textContent()) || "", 10);
  expect(initialPercent).toBeLessThanOrEqual(100);
  const readViewBox = async (): Promise<[number, number, number, number]> => {
    const value = await viewerSVG.getAttribute("viewBox");
    const numbers = value?.trim().split(/\s+/).map(Number);
    if (numbers?.length !== 4 || numbers.some((number) => !Number.isFinite(number))) {
      throw new Error(`invalid Mermaid viewer viewBox: ${value}`);
    }
    return numbers as [number, number, number, number];
  };
  const initialViewBox = await readViewBox();
  expect(initialViewBox[0] + initialViewBox[2] / 2).toBeCloseTo(320);
  expect(initialViewBox[1] + initialViewBox[3] / 2).toBeCloseTo(120);
  const renderingLayers = await viewerSVG.evaluate((svg) => {
    const canvas = svg.closest("[data-airplan-mermaid-canvas]");
    const surface = svg.closest("[data-airplan-mermaid-surface]");
    const shell = svg.closest(".mermaid-dialog-shell");
    const dialog = svg.closest("dialog");
    return [svg, surface, canvas, shell, dialog].map((element) => ({
      className: element?.getAttribute("class") || element?.tagName || "unknown",
      transform: element ? getComputedStyle(element).transform : "missing",
      willChange: element ? getComputedStyle(element).willChange : "missing",
    }));
  });
  expect(renderingLayers).toEqual(
    renderingLayers.map((layer) => ({ ...layer, transform: "none", willChange: "auto" })),
  );

  const modifiedKeyPrevented = await canvas.evaluate((element) => {
    const event = new KeyboardEvent("keydown", {
      bubbles: true,
      cancelable: true,
      ctrlKey: true,
      key: "+",
    });
    element.dispatchEvent(event);
    return event.defaultPrevented;
  });
  expect(modifiedKeyPrevented).toBe(false);
  await expect(zoom).toHaveText(`${initialPercent}%`);

  await dialog.getByRole("button", { name: "Zoom in" }).click();
  await expect(zoom).toHaveText(`${Math.round(initialPercent * 1.25)}%`);
  await dialog.getByRole("button", { name: "Zoom out" }).click();
  await expect(zoom).toHaveText(`${initialPercent}%`);

  const bounds = await canvas.boundingBox();
  if (!bounds) throw new Error("Mermaid canvas has no bounding box");
  const pointerRatio = { x: 0.75, y: 0.25 };
  const fitButton = dialog.getByRole("button", { name: "Fit diagram" });
  const anchorBefore = [
    initialViewBox[0] + pointerRatio.x * initialViewBox[2],
    initialViewBox[1] + pointerRatio.y * initialViewBox[3],
  ];
  await canvas.dispatchEvent("wheel", {
    deltaMode: 1,
    deltaY: -1,
    clientX: bounds.x + bounds.width * pointerRatio.x,
    clientY: bounds.y + bounds.height * pointerRatio.y,
  });
  const lineWheelScale = Math.exp(0.016);
  const lineWheelViewBox = await readViewBox();
  expect(lineWheelViewBox[2]).toBeCloseTo(initialViewBox[2] / lineWheelScale);
  await fitButton.click();
  await expect(zoom).toHaveText(`${initialPercent}%`);

  await canvas.dispatchEvent("wheel", {
    deltaMode: 2,
    deltaY: -10,
    clientX: bounds.x + bounds.width * pointerRatio.x,
    clientY: bounds.y + bounds.height * pointerRatio.y,
  });
  const clampedWheelScale = Math.exp(0.5);
  const clampedWheelViewBox = await readViewBox();
  expect(clampedWheelViewBox[2]).toBeCloseTo(initialViewBox[2] / clampedWheelScale);
  await fitButton.click();
  await expect(zoom).toHaveText(`${initialPercent}%`);

  await canvas.dispatchEvent("wheel", {
    deltaY: -100,
    clientX: bounds.x + bounds.width * pointerRatio.x,
    clientY: bounds.y + bounds.height * pointerRatio.y,
  });
  const wheelScale = Math.exp(0.1);
  await expect(zoom).toHaveText(`${Math.round(initialPercent * wheelScale)}%`);
  const anchoredViewBox = await readViewBox();
  expect(anchoredViewBox[2]).toBeCloseTo(initialViewBox[2] / wheelScale);
  expect(anchoredViewBox[3]).toBeCloseTo(initialViewBox[3] / wheelScale);
  expect(anchoredViewBox[0] + pointerRatio.x * anchoredViewBox[2]).toBeCloseTo(anchorBefore[0], 0);
  expect(anchoredViewBox[1] + pointerRatio.y * anchoredViewBox[3]).toBeCloseTo(anchorBefore[1], 0);
  const activeScale = bounds.width / anchoredViewBox[2];

  await canvas.focus();
  await page.keyboard.press("ArrowRight");
  const keyboardViewBox = await readViewBox();
  expect(keyboardViewBox[0] - anchoredViewBox[0]).toBeCloseTo(40 / activeScale);
  expect(keyboardViewBox[1]).toBeCloseTo(anchoredViewBox[1]);
  await page.keyboard.press("Shift+ArrowDown");
  const shiftedViewBox = await readViewBox();
  expect(shiftedViewBox[0]).toBeCloseTo(keyboardViewBox[0]);
  expect(shiftedViewBox[1] - keyboardViewBox[1]).toBeCloseTo(120 / activeScale);

  await canvas.dispatchEvent("pointerdown", {
    button: 0,
    pointerId: 7,
    clientX: 200,
    clientY: 200,
  });
  await expect(canvas).toHaveClass(/mermaid-canvas-panning/);
  await expect(canvas).toHaveCSS("transform", "none");
  await canvas.dispatchEvent("pointermove", {
    pointerId: 7,
    buttons: 1,
    clientX: 260,
    clientY: 230,
  });
  await canvas.dispatchEvent("pointerup", {
    pointerId: 7,
    clientX: 260,
    clientY: 230,
  });
  const draggedViewBox = await readViewBox();
  expect(draggedViewBox[0] - shiftedViewBox[0]).toBeCloseTo(-60 / activeScale);
  expect(draggedViewBox[1] - shiftedViewBox[1]).toBeCloseTo(-30 / activeScale);

  const oldCloneID = await viewerSVG.getAttribute("id");
  if (!oldCloneID) {
    throw new Error("Mermaid viewer state is incomplete");
  }
  await page.evaluate(() => {
    document.documentElement.dataset.airplanTheme = "github-dark";
    window.dispatchEvent(
      new CustomEvent("airplan:themechange", {
        detail: { mode: "dark", resolvedMode: "dark", theme: "github-dark", variant: "dark" },
      }),
    );
  });
  await expect(viewerSVG).toHaveAttribute("data-mermaid-theme", "github-dark");
  await expect(viewerSVG).not.toHaveAttribute("id", oldCloneID);
  const themedViewBox = await readViewBox();
  themedViewBox.forEach((value, index) => expect(value).toBeCloseTo(draggedViewBox[index]));
  await expect(surface).not.toHaveAttribute("style", /transform/);
  await expect(viewerSVG).not.toHaveAttribute("style", /transform/);

  await page.keyboard.press("+");
  await expect(zoom).not.toHaveText(`${Math.round(initialPercent * wheelScale)}%`);
  for (let index = 0; index < 40; index += 1) {
    await page.keyboard.press("-");
  }
  await expect(zoom).toHaveText("5%");
  for (let index = 0; index < 40; index += 1) {
    await page.keyboard.press("+");
  }
  await expect(zoom).toHaveText("800%");
  const maximumViewBox = await readViewBox();
  const maximumBounds = await canvas.boundingBox();
  if (!maximumBounds) throw new Error("Mermaid canvas has no maximum-zoom bounds");
  expect(maximumViewBox[2]).toBeCloseTo(maximumBounds.width / 8);
  expect(maximumViewBox[3]).toBeCloseTo(maximumBounds.height / 8);
  await page.keyboard.press("0");
  await expect(zoom).toHaveText(`${initialPercent}%`);
  const fittedViewBox = await readViewBox();
  fittedViewBox.forEach((value, index) => expect(value).toBeCloseTo(initialViewBox[index]));

  const fittedScale = maximumBounds.width / fittedViewBox[2];
  await page.setViewportSize({ width: 1100, height: 800 });
  const resizedBounds = await canvas.boundingBox();
  if (!resizedBounds) throw new Error("Mermaid canvas has no resized bounds");
  await expect
    .poll(async () => (await readViewBox())[2])
    .toBeCloseTo(resizedBounds.width / fittedScale);
  const resizedViewBox = await readViewBox();
  expect(resizedViewBox[3]).toBeCloseTo(resizedBounds.height / fittedScale);
  expect(resizedViewBox[0] + resizedViewBox[2] / 2).toBeCloseTo(320);
  expect(resizedViewBox[1] + resizedViewBox[3] / 2).toBeCloseTo(120);

  await page.mouse.click(2, 2);
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
});

interface MermaidDrawing {
  width: number;
  height: number;
  body: string;
}

const viewerLink = (href: string, x: number, y: number, attributes = "") =>
  `<a href="${href}" ${attributes}><rect x="${x}" y="${y}" width="100" height="40"/></a>`;

/** Opens a stub drawing in the viewer and records whether each click was cancelled. */
async function openMermaidDrawing(page: Page, drawing: MermaidDrawing) {
  await page.route(mermaidURL, (route) =>
    route.fulfill({ body: mermaidModule, contentType: "text/javascript; charset=utf-8" }),
  );
  await page.addInitScript((value) => {
    const cancelledClicks: boolean[] = [];
    Object.assign(globalThis, { __airplanMermaidDrawing: value, cancelledClicks });
    window.addEventListener("click", (event) => cancelledClicks.push(event.defaultPrevented));
  }, drawing);
  await page.goto(baseURL);
  return openMermaidViewer(page);
}

async function openMermaidViewer(page: Page) {
  const block = page.locator("pre.mermaid").first();
  await block.hover();
  await block.getByRole("button", { name: "Open diagram viewer" }).click();
  const dialog = page.locator("[data-airplan-mermaid-dialog]");
  const canvas = dialog.locator("[data-airplan-mermaid-canvas]");
  await expect(canvas).toBeFocused();
  await page.evaluate(() => {
    (globalThis as typeof globalThis & { cancelledClicks: boolean[] }).cancelledClicks.length = 0;
  });
  const svg = dialog.locator(".mermaid-surface > svg");
  return {
    canvas,
    cancelledClicks: () =>
      page.evaluate(
        () => (globalThis as typeof globalThis & { cancelledClicks: boolean[] }).cancelledClicks,
      ),
    dialog,
    links: svg.locator("a"),
    svg,
    viewBox: async () => (await svg.getAttribute("viewBox"))!.split(" ").map(Number),
    zoom: dialog.locator("[data-airplan-mermaid-zoom-value]"),
  };
}

async function centerOf(locator: Locator) {
  const box = await locator.boundingBox();
  if (!box) throw new Error("the element has no box");
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

const linkedDrawing: MermaidDrawing = {
  width: 800,
  height: 300,
  body: viewerLink("/short", 100, 100) + viewerLink("/short", 500, 100, 'target="_blank"'),
};

test("Mermaid viewer opens a clicked link and only pans when one is dragged", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-light", "one project covers viewer links");
  let viewer = await openMermaidDrawing(page, linkedDrawing);
  const opened = await viewer.viewBox();

  const popup = page.waitForEvent("popup");
  await viewer.links.nth(1).click();
  const popupPage = await popup;
  await expect(popupPage).toHaveURL(shortURL);
  await popupPage.close();
  await expect(viewer.dialog).toBeVisible();

  // The pointer returns to the link, so its release would click it.
  const press = await centerOf(viewer.links.first());
  await page.mouse.move(press.x, press.y);
  await page.mouse.down();
  await page.mouse.move(press.x + 80, press.y + 30, { steps: 4 });
  await expect(viewer.canvas).toHaveClass(/mermaid-canvas-panning/);
  const dragged = await viewer.viewBox();
  expect(dragged[0] - opened[0]).toBeCloseTo(-80);
  expect(dragged[1] - opened[1]).toBeCloseTo(-30);
  await page.mouse.move(press.x, press.y);
  await page.mouse.up();
  await expect(viewer.canvas).not.toHaveClass(/mermaid-canvas-panning/);
  expect(await viewer.cancelledClicks()).toEqual([false, true]);
  await expect(page).toHaveURL(`${baseURL}/`);

  // The press focused the link, which leaves the keys working.
  await expect(viewer.links.first()).toBeFocused();
  const beforeArrow = await viewer.viewBox();
  await page.keyboard.press("ArrowRight");
  expect((await viewer.viewBox())[0] - beforeArrow[0]).toBeCloseTo(40);
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(shortURL);

  await page.goto(baseURL);
  viewer = await openMermaidViewer(page);
  await viewer.links.first().click();
  await expect(page).toHaveURL(shortURL);
});

test("Mermaid viewer ends a press on a link wherever it is released", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-light", "one project covers viewer links");
  const viewer = await openMermaidDrawing(page, linkedDrawing);
  const expectIdle = async () => {
    await expect(viewer.canvas).not.toHaveClass(/mermaid-canvas-panning/);
    const resting = await viewer.viewBox();
    await page.mouse.move(600, 500);
    await page.mouse.move(640, 540);
    expect(await viewer.viewBox()).toEqual(resting);
    await expect(viewer.dialog).toBeVisible();
    await expect(page).toHaveURL(`${baseURL}/`);
  };

  let press = await centerOf(viewer.links.first());
  await page.mouse.move(press.x, press.y);
  await page.mouse.down();
  await page.mouse.move(3, 3);
  await page.mouse.up();
  await expectIdle();

  // A press on another part of the dialog also clicks the dialog itself.
  const heading = await centerOf(viewer.dialog.getByText("Mermaid diagram"));
  await page.mouse.move(heading.x, heading.y);
  await page.mouse.down();
  await page.mouse.move(3, 3);
  await page.mouse.up();
  await expectIdle();

  await page.keyboard.press("0");
  press = await centerOf(viewer.links.first());
  await page.mouse.move(press.x, press.y);
  await page.mouse.down();
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(viewer.svg).toHaveAttribute("data-mermaid-theme", "github-dark");
  await page.mouse.move(press.x + 2, press.y);
  await page.mouse.up();
  await expectIdle();

  // Switching windows with the button held ends the press, so it is no click.
  press = await centerOf(viewer.links.first());
  await page.mouse.move(press.x, press.y);
  await page.mouse.down();
  await page.evaluate(() => window.dispatchEvent(new Event("blur")));
  await page.mouse.move(press.x + 20, press.y);
  await page.mouse.move(press.x, press.y);
  await page.mouse.up();
  await expectIdle();

  // A menu or another window takes the release, so the next move has no button.
  const session = await page.context().newCDPSession(page);
  for (const link of [viewer.links.first(), viewer.canvas]) {
    const { x, y } = link === viewer.canvas ? { x: 600, y: 500 } : await centerOf(link);
    await page.mouse.move(x, y);
    await page.mouse.down();
    const resting = await viewer.viewBox();
    await session.send("Input.dispatchMouseEvent", {
      type: "mouseMoved",
      x: x + 90,
      y,
      buttons: 0,
    });
    await expect(viewer.canvas).not.toHaveClass(/mermaid-canvas-panning/);
    expect(await viewer.viewBox()).toEqual(resting);
    await page.mouse.move(3, 3);
    await page.mouse.up();
  }

  // Fitting in the middle of a drag does not make the next move jump.
  await page.mouse.move(600, 500);
  await page.mouse.down();
  await page.mouse.move(400, 500);
  await page.keyboard.press("0");
  const fitted = await viewer.viewBox();
  await page.mouse.move(410, 500);
  expect((await viewer.viewBox())[0] - fitted[0]).toBeCloseTo(-10);
  await page.mouse.up();

  // Dragging back to where the press began still moves the fitted diagram.
  await page.mouse.move(600, 500);
  await page.mouse.down();
  await page.mouse.move(400, 500);
  await page.keyboard.press("0");
  await page.mouse.move(600, 500);
  await page.mouse.up();
  const viewCenter = async () => {
    const [x, , width] = await viewer.viewBox();
    return x + width / 2;
  };
  const draggedCenter = await viewCenter();
  expect(draggedCenter - (fitted[0] + fitted[2] / 2)).toBeCloseTo(-200);
  const viewport = page.viewportSize()!;
  await page.setViewportSize({ ...viewport, width: viewport.width - 200 });
  await expect.poll(async () => (await viewer.viewBox())[2]).toBeCloseTo(fitted[2] - 200);
  expect(await viewCenter()).toBeCloseTo(draggedCenter);
  await page.setViewportSize(viewport);
  await expect.poll(async () => (await viewer.viewBox())[2]).toBeCloseTo(fitted[2]);

  const beforeNext = await viewer.viewBox();
  await page.mouse.move(600, 500);
  await page.mouse.down();
  await page.mouse.move(650, 500);
  expect((await viewer.viewBox())[0] - beforeNext[0]).toBeCloseTo(-50);
  await page.mouse.up();
  await viewer.links.first().click();
  await expect(page).toHaveURL(shortURL);
});

test("Mermaid viewer taps open links while touch drags and pinches do not", async ({
  browser,
}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-light", "one project covers touch links");
  const context = await browser.newContext({
    hasTouch: true,
    viewport: { width: 390, height: 844 },
  });
  try {
    const page = await context.newPage();
    const viewer = await openMermaidDrawing(page, {
      width: 320,
      height: 300,
      body: viewerLink("/short", 20, 100) + viewerLink("#final-checks", 200, 100),
    });
    await expect(viewer.dialog.getByText("Fit shows it all")).toBeVisible();
    await expect(viewer.dialog.getByText("0 to fit")).toBeHidden();

    const session = await context.newCDPSession(page);
    const touch = (type: string, points: Array<{ id: number; x: number; y: number }>) =>
      session.send("Input.dispatchTouchEvent", {
        type: type as "touchStart",
        touchPoints: points,
      });
    const left = { id: 1, ...(await centerOf(viewer.links.first())) };
    const right = { id: 2, ...(await centerOf(viewer.links.nth(1))) };
    const openedZoom = await viewer.zoom.textContent();
    // Touch moves arrive with the next frame, so each result is polled.
    const viewStart = async (axis: 0 | 1) => (await viewer.viewBox())[axis];

    // Within the distance where the browser still reports a tap.
    const openedX = await viewStart(0);
    await touch("touchStart", [left]);
    await touch("touchMove", [{ ...left, x: left.x + 13 }]);
    await expect.poll(() => viewStart(0)).toBeCloseTo(openedX - 13);
    await touch("touchEnd", [{ ...left, x: left.x + 13 }]);
    await expect.poll(viewer.cancelledClicks).toEqual([true]);

    // The left finger stays on its link and lifts last.
    await touch("touchStart", [left]);
    await touch("touchStart", [left, right]);
    await touch("touchMove", [left, { ...right, x: right.x - 60 }]);
    await expect(viewer.zoom).not.toHaveText(openedZoom!);
    await touch("touchEnd", [{ ...right, x: right.x - 60 }]);
    const pinchedY = await viewStart(1);
    await touch("touchMove", [{ ...left, y: left.y + 40 }]);
    await expect.poll(() => viewStart(1)).toBeLessThan(pinchedY - 30);
    await touch("touchMove", [left]);
    await expect.poll(() => viewStart(1)).toBeCloseTo(pinchedY);
    await touch("touchEnd", [left]);
    await expect(viewer.canvas).not.toHaveClass(/mermaid-canvas-panning/);
    expect(await viewer.cancelledClicks()).not.toContain(false);
    await expect(page).toHaveURL(`${baseURL}/`);

    // A finger that moves a little before the second one lands does not make
    // the pinch jump.
    await page.keyboard.press("0");
    const viewWidth = async () => (await viewer.viewBox())[2];
    const fittedWidth = await viewWidth();
    const first = { id: 1, ...(await centerOf(viewer.links.first())) };
    const moved = { ...first, x: first.x + 9 };
    const second = { id: 2, x: moved.x + 60, y: first.y };
    await touch("touchStart", [first]);
    await touch("touchMove", [moved]);
    await touch("touchStart", [moved, second]);
    await touch("touchMove", [moved, { ...second, x: moved.x + 66 }]);
    await expect.poll(viewWidth).toBeCloseTo(fittedWidth / 1.1);
    await touch("touchEnd", []);
    await expect(viewer.canvas).not.toHaveClass(/mermaid-canvas-panning/);

    // A touch joins a mouse press instead of replacing it.
    const pressed = await centerOf(viewer.links.first());
    await page.mouse.move(pressed.x, pressed.y);
    await page.mouse.down();
    await touch("touchStart", [{ id: 1, x: pressed.x + 100, y: pressed.y }]);
    await page.mouse.move(pressed.x - 30, pressed.y);
    await expect.poll(viewWidth).toBeCloseTo(fittedWidth / 1.1 / 1.3);
    await page.mouse.up();
    await touch("touchEnd", []);
    await expect(viewer.canvas).not.toHaveClass(/mermaid-canvas-panning/);
    expect(await viewer.cancelledClicks()).not.toContain(false);
    await expect(page).toHaveURL(`${baseURL}/`);

    // Another window takes the release of the mouse, and the next input is a tap.
    await page.mouse.move(pressed.x, pressed.y);
    await page.mouse.down();
    await page.evaluate(() => window.dispatchEvent(new Event("blur")));

    // A tap that trembles is still a tap.
    const tap = { id: 1, ...(await centerOf(viewer.links.nth(1))) };
    await touch("touchStart", [tap]);
    await touch("touchMove", [{ ...tap, x: tap.x + 6 }]);
    await touch("touchEnd", [{ ...tap, x: tap.x + 6 }]);
    await expect(page).toHaveURL(`${baseURL}/#final-checks`);
  } finally {
    await context.close();
  }
});

test("Mermaid viewer closes for a fragment link and leaves the page at its target", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-light", "one project covers fragment links");
  // Scrolling is instant with reduced motion.
  await page.emulateMedia({ reducedMotion: "reduce" });
  const viewer = await openMermaidDrawing(page, {
    width: 800,
    height: 300,
    body:
      viewerLink("#final-checks", 100, 100) +
      // Mermaid 11 and 12 write xlink:href.
      '<a xlink:href="#final-checks" target="_top"><rect x="300" y="100" width="100" height="40"/></a>',
  });

  const tab = page.context().waitForEvent("page");
  await viewer.links.first().click({ modifiers: ["ControlOrMeta"] });
  await (await tab).close();
  await expect(viewer.dialog).toBeVisible();

  await viewer.links.first().click();
  await expect(viewer.dialog).toBeHidden();
  await expect(page).toHaveURL(`${baseURL}/#final-checks`);
  // Returning focus to the opener is deferred, so let that task pass.
  await page.evaluate(
    () => new Promise((done) => setTimeout(() => requestAnimationFrame(done), 0)),
  );
  const fromViewer = await page.evaluate(() => scrollY);
  await expect(page.getByRole("heading", { name: "Final checks" })).toBeInViewport();
  await expect(page.getByRole("button", { name: "Open diagram viewer" }).first()).not.toBeFocused();

  await page.goto(baseURL);
  await page.locator("pre.mermaid a").first().click();
  await expect(page).toHaveURL(`${baseURL}/#final-checks`);
  expect(await page.evaluate(() => scrollY)).toBe(fromViewer);

  await page.goto(baseURL);
  const reopened = await openMermaidViewer(page);
  await reopened.links.nth(1).press("Enter");
  await expect(reopened.dialog).toBeHidden();
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(fromViewer);
});

test("Mermaid viewer reveals an off-screen link for the keyboard only", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-light", "one project covers viewer focus");
  const viewer = await openMermaidDrawing(page, {
    width: 1100,
    height: 300,
    body: viewerLink("/short", 0, 0) + viewerLink("/short", 1000, 260),
  });
  await expect(viewer.dialog.getByText("0 to fit")).toBeVisible();
  await expect(viewer.dialog.getByText("Fit shows it all")).toBeHidden();
  for (let step = 0; step < 6; step++) await page.keyboard.press("+");
  await expect(viewer.links.first()).not.toBeInViewport();
  const canvas = (await viewer.canvas.boundingBox())!;

  for (const link of [viewer.links.first(), viewer.links.nth(1)]) {
    await page.keyboard.press("Tab");
    await expect(link).toBeFocused();
    await expect(link).toHaveCSS("outline-style", "solid");
    const box = (await link.boundingBox())!;
    expect(box.x).toBeGreaterThan(canvas.x);
    expect(box.y).toBeGreaterThan(canvas.y);
    expect(box.x + box.width).toBeLessThan(canvas.x + canvas.width);
    expect(box.y + box.height).toBeLessThan(canvas.y + canvas.height);
  }
  // Only the drawing moved, not a box around it.
  expect(await viewer.canvas.evaluate((el) => [el.scrollLeft, el.scrollTop])).toEqual([0, 0]);

  // Leaves the focused link partly outside, then presses its visible part.
  await viewer.canvas.focus();
  for (let step = 0; step < 4; step++) await page.keyboard.press("ArrowLeft");
  const cut = (await viewer.links.nth(1).boundingBox())!;
  expect(cut.x + cut.width).toBeGreaterThan(canvas.x + canvas.width);
  const resting = await viewer.viewBox();
  await page.mouse.move(cut.x + 10, cut.y + 10);
  await page.mouse.down();
  await expect(viewer.links.nth(1)).toBeFocused();
  expect(await viewer.viewBox()).toEqual(resting);
  await page.mouse.move(cut.x - 40, cut.y + 10);
  await page.mouse.up();

  // A theme change replaces the link, but keeps focus and the reader's position.
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Tab");
  for (let step = 0; step < 4; step++) await page.keyboard.press("ArrowLeft");
  const beforeTheme = await viewer.viewBox();
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(viewer.svg).toHaveAttribute("data-mermaid-theme", "github-dark");
  await expect(viewer.links.nth(1)).toBeFocused();
  expect(await viewer.viewBox()).toEqual(beforeTheme);
  await page.pdf();
  await expect(viewer.links.nth(1)).toBeFocused();
  await page.keyboard.press("ArrowRight");
  expect((await viewer.viewBox())[0]).toBeGreaterThan(beforeTheme[0]);
});

test("Mermaid viewer opens a diagram too small to read at its beginning on phones", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-light", "the test sets its own viewports");
  const phone = { width: 390, height: 844 };
  const node = (x: number, y = 20, width = 100) =>
    `<g class="node"><rect x="${x}" y="${y}" width="${width}" height="40"/></g>`;
  const viewer = await openMermaidDrawing(page, { width: 100, height: 100, body: "" });

  async function open(viewport: { width: number; height: number }, drawing: MermaidDrawing) {
    await page.keyboard.press("Escape");
    await expect(viewer.dialog).toBeHidden();
    await page.setViewportSize(viewport);
    await page
      .locator("pre.mermaid > svg")
      .first()
      .evaluate((svg, { width, height, body }) => {
        svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
        svg.innerHTML = body;
      }, drawing);
    await openMermaidViewer(page);
    const [x, y, width, height] = await viewer.viewBox();
    return {
      bottom: y + height,
      left: x,
      percent: Number.parseInt((await viewer.zoom.textContent())!, 10),
      right: x + width,
      top: y,
    };
  }

  // The canvas is 372 px wide at 390, so 540 units are the widest that fit at 60%.
  for (const [viewport, width, fitted] of [
    [phone, 530, 61],
    [phone, 550, null],
    [{ width: 479, height: 844 }, 3000, null],
    [{ width: 480, height: 844 }, 3000, 14],
    [{ width: 844, height: 390 }, 3000, null],
    [{ width: 1280, height: 500 }, 3000, 40],
  ] as const) {
    const view = await open(viewport, { width, height: 100, body: node(0) });
    const label = `${width} units at ${viewport.width}x${viewport.height}`;
    if (fitted) {
      expect(view.percent, label).toBe(fitted);
      expect(view.left + view.right, label).toBeCloseTo(width);
    } else {
      expect(view.percent, label).toBe(75);
      expect(view.left, label).toBeCloseTo(-32);
    }
    expect(view.top + view.bottom, label).toBeCloseTo(100);
  }

  // The view is 496 units wide here, and the margin is 32.
  for (const [body, left] of [
    [node(1900), 2000 + 32 - 496],
    [node(950), 1000 - 248],
    // Aligning the left edge would cut this node off.
    [node(400), 450 - 248],
    [node(1900, 20, 0), -32],
    ["", -32],
  ] as const) {
    expect((await open(phone, { width: 2000, height: 100, body })).left).toBeCloseTo(left);
  }
  const tall = await open(phone, { width: 300, height: 3000, body: node(100, 2940) });
  expect(tall.bottom).toBeCloseTo(3000 + 32);
  expect(tall.left + tall.right).toBeCloseTo(300);

  // Rotating keeps the beginning in view, then the reader's own position.
  const landscape = { width: phone.height, height: phone.width };
  const large = await open(phone, { width: 8000, height: 100, body: node(0) });
  expect(large.percent).toBe(75);
  // Neither a press that trembles nor a sideways scroll moves the diagram, and a
  // pointer held through the rotation drags from the new view.
  await page.mouse.move(202, 300);
  await page.mouse.wheel(80, 0);
  await page.mouse.down();
  await page.mouse.move(200, 300);
  await page.setViewportSize(landscape);
  await expect.poll(async () => (await viewer.viewBox())[2]).toBeCloseTo(810 / 0.75);
  expect((await viewer.viewBox())[0]).toBeCloseTo(-32);
  await page.mouse.move(185, 300);
  expect((await viewer.viewBox())[0]).toBeCloseTo(-32 + 15 / 0.75);
  await page.mouse.up();
  await page.keyboard.press("Shift+ArrowRight");
  const moved = await viewer.viewBox();
  await page.setViewportSize(phone);
  await expect.poll(async () => (await viewer.viewBox())[2]).toBeCloseTo(372 / 0.75);
  const rotated = await viewer.viewBox();
  expect(rotated[0] + rotated[2] / 2).toBeCloseTo(moved[0] + moved[2] / 2);

  await viewer.dialog.getByRole("button", { name: "Fit diagram" }).click();
  await expect(viewer.zoom).toHaveText("4%");
  await page.setViewportSize(landscape);
  await expect(viewer.zoom).toHaveText("10%");
  await page.setViewportSize(phone);
  await expect(viewer.zoom).toHaveText("4%");
  const fitted = await viewer.viewBox();
  expect(fitted[0]).toBeLessThan(0);
  expect(fitted[0] + fitted[2]).toBeGreaterThan(8000);
  await page.keyboard.press("-");
  expect(await viewer.viewBox()).toEqual(fitted);
});

test("Mermaid viewer falls back from missing SVG geometry", async ({ page }, testInfo) => {
  test.skip(
    testInfo.project.name !== "desktop-light",
    "one desktop project covers missing viewer geometry",
  );
  await page.goto(baseURL);
  const diagram = page.locator("pre.mermaid").first();
  await diagram.locator(":scope > svg").evaluate((svg) => {
    svg.removeAttribute("viewBox");
    svg.setAttribute("width", "320");
    svg.removeAttribute("height");
  });
  await diagram.hover();
  await diagram.getByRole("button", { name: "Open diagram viewer" }).click();

  const viewerSVG = page.locator("[data-airplan-mermaid-dialog] .mermaid-surface > svg");
  const viewBox = await viewerSVG.evaluate((svg) =>
    (svg.getAttribute("viewBox") || "").trim().split(/\s+/).map(Number),
  );
  expect(viewBox).toHaveLength(4);
  expect(viewBox.every(Number.isFinite)).toBe(true);
  expect(viewBox[0] + viewBox[2] / 2).toBeCloseTo(160);
  expect(viewBox[1] + viewBox[3] / 2).toBeCloseTo(300);
  expect(await viewerSVG.evaluate((svg) => [svg.style.width, svg.style.height])).toEqual([
    "100%",
    "100%",
  ]);
  await expect(viewerSVG).toHaveCSS("transform", "none");
});

test("Mermaid failures preserve source without viewer controls", async ({ page }, testInfo) => {
  test.skip(
    testInfo.project.name !== "desktop-light",
    "one desktop project covers the progressive-enhancement fallback",
  );
  await page.unroute(mermaidURL);
  await page.route(mermaidURL, (route) =>
    route.fulfill({
      body: `export default {
        initialize() {},
        async render() { throw new Error('fixture render failure'); }
      };`,
      contentType: "text/javascript; charset=utf-8",
    }),
  );
  await page.goto(baseURL);

  const diagrams = page.locator("pre.mermaid");
  await expect(diagrams).toHaveCount(4);
  await expect(diagrams.first()).toHaveClass(/mermaid-failed/);
  await expect(diagrams.first()).toContainText("flowchart LR");
  await expect(page.getByText(failureNote)).toHaveCount(4);
  await expect(
    page.getByRole("button", {
      name: "Open diagram viewer",
    }),
  ).toHaveCount(0);
  await expect(page.locator("[data-airplan-mermaid-dialog]")).toHaveCount(0);

  await page.unroute(mermaidURL);
  await page.route(mermaidURL, (route) =>
    route.fulfill({
      body: "export default { initialize() { throw new Error('fixture'); }, async render() {} };",
      contentType: "text/javascript; charset=utf-8",
    }),
  );
  await page.reload();
  await expect(page.getByText(failureNote)).toHaveCount(4);

  await page.unroute(mermaidURL);
  let releaseModule = () => {};
  const moduleGate = new Promise<void>((release) => {
    releaseModule = release;
  });
  await page.route(mermaidURL, async (route) => {
    await moduleGate;
    await route.fulfill({
      body: "this is not valid JavaScript",
      contentType: "text/javascript; charset=utf-8",
    });
  });
  const moduleRequest = page.waitForRequest(mermaidURL);
  await page.reload({ waitUntil: "commit" });
  await moduleRequest;
  await expect(diagrams).toHaveCount(4);
  // The source also shows while the module loads, which is not a failure.
  await expect(page.getByText(failureNote)).toHaveCount(0);
  releaseModule();
  await expect(page.getByText(failureNote)).toHaveCount(4);
  await expect(diagrams.first()).not.toHaveClass(/mermaid-rendered/);
  await expect(diagrams.first()).toContainText("flowchart LR");
  await expect(
    page.getByRole("button", {
      name: "Open diagram viewer",
    }),
  ).toHaveCount(0);
  await expect(page.locator("[data-airplan-mermaid-dialog]")).toHaveCount(0);
});

test("Mermaid viewer requires native modal dialog support", async ({ page }, testInfo) => {
  test.skip(
    testInfo.project.name !== "desktop-light",
    "one desktop project covers dialog feature detection",
  );
  await page.addInitScript(() => {
    Object.defineProperty(HTMLDialogElement.prototype, "showModal", {
      configurable: true,
      value: undefined,
    });
  });
  await page.goto(baseURL);

  await expect(page.locator("pre.mermaid svg")).toHaveCount(4);
  await expect(
    page.getByRole("button", {
      name: "Open diagram viewer",
    }),
  ).toHaveCount(0);
  await expect(page.locator("[data-airplan-mermaid-dialog]")).toHaveCount(0);
});

test("revision 404 filtering does not match unrelated resources", () => {
  expect(isVersionManifestURL("https://plans.example.com/id/.airplan-versions.json?nonce=1")).toBe(
    true,
  );
  expect(isVersionManifestURL("https://plans.example.com/id/missing.png")).toBe(false);
  expect(
    isVersionManifestURL(
      "https://plans.example.com/id/missing.png?redirect=/.airplan-versions.json?nonce=1",
    ),
  ).toBe(false);
});

test("uploaded source controls share the first row on narrow screens", async ({
  page,
}, testInfo) => {
  test.skip(
    !testInfo.project.name.startsWith("narrow-"),
    "the regression only applies to the narrow toolbar grid",
  );

  await page.goto(sourceURL);

  const toolbar = page.getByRole("navigation", {
    name: "Document controls",
  });
  await expect(toolbar.locator(".viewtoggle")).toHaveCount(0);
  await expect(toolbar.getByRole("link", { name: "Download source" })).toBeVisible();
  await expect(toolbar.getByRole("link", { name: "Open raw source" })).toBeVisible();
  await expect(toolbar.locator(".document-breadcrumb-root")).toHaveAttribute(
    "aria-label",
    "Document",
  );
  await expect(toolbar.locator(".document-breadcrumb-root .icon")).toHaveCount(1);

  const sourceJoin = await page.locator(".filehead").evaluate((heading) => {
    const wrapper = heading.nextElementSibling!;
    const pre = wrapper.querySelector("pre")!;
    const filename = heading.querySelector("code")!;
    const filenameStyle = getComputedStyle(filename);
    return {
      adjacent: Math.abs(heading.getBoundingClientRect().bottom - pre.getBoundingClientRect().top),
      filenameBackground: filenameStyle.backgroundColor,
      filenameBorder: filenameStyle.borderTopWidth,
      filenameFontSize: filenameStyle.fontSize,
      filenamePadding: filenameStyle.paddingTop,
      headingFontSize: getComputedStyle(heading).fontSize,
      topLeftRadius: getComputedStyle(pre).borderTopLeftRadius,
      topRightRadius: getComputedStyle(pre).borderTopRightRadius,
    };
  });
  expect(sourceJoin.adjacent).toBeLessThan(1);
  expect(sourceJoin.filenameBackground).toBe("rgba(0, 0, 0, 0)");
  expect(sourceJoin.filenameBorder).toBe("0px");
  expect(sourceJoin.filenameFontSize).toBe(sourceJoin.headingFontSize);
  expect(sourceJoin.filenamePadding).toBe("0px");
  expect(sourceJoin.topLeftRadius).toBe("0px");
  expect(sourceJoin.topRightRadius).toBe("0px");

  const alignment = await toolbar.evaluate((element) => {
    const bounds = element.getBoundingClientRect();
    const styles = getComputedStyle(element);
    const actions = element.querySelector(".file-actions")!.getBoundingClientRect();
    const theme = element.querySelector(".appearance")!.getBoundingClientRect();
    return {
      actionsCenter: actions.top + actions.height / 2,
      right: bounds.right - theme.right,
      rightPadding: Number.parseFloat(styles.paddingRight),
      themeCenter: theme.top + theme.height / 2,
    };
  });
  expect(alignment.actionsCenter).toBeCloseTo(alignment.themeCenter, 0);
  expect(alignment.right).toBeCloseTo(alignment.rightPadding, 0);

  await page.setViewportSize({ width: 280, height: 700 });
  await expect(page.locator(".toolbar-breadcrumb")).toBeVisible();
  await expect(page.locator(".document-breadcrumb-header")).toBeHidden();
  const breadcrumbOverflow = await page.locator(".toolbar-breadcrumb").evaluate((breadcrumb) => {
    const finalSegment = breadcrumb.querySelector<HTMLElement>(
      ".document-breadcrumb-segment:last-child",
    )!;
    const actions = document.querySelector<HTMLElement>(".file-actions")!.getBoundingClientRect();
    const bounds = breadcrumb.getBoundingClientRect();
    const styles = getComputedStyle(finalSegment);
    return {
      clearsActions: bounds.right <= actions.left,
      overflow: styles.overflow,
      textOverflow: styles.textOverflow,
      truncated: finalSegment.scrollWidth > finalSegment.clientWidth,
      whiteSpace: styles.whiteSpace,
    };
  });
  expect(breadcrumbOverflow).toEqual({
    clearsActions: true,
    overflow: "hidden",
    textOverflow: "ellipsis",
    truncated: true,
    whiteSpace: "nowrap",
  });
});

test("print view is compact and expands disclosures", async ({ browser, page }, testInfo) => {
  test.skip(
    !testInfo.project.name.startsWith("desktop-"),
    "desktop projects cover both print color schemes",
  );

  await page.goto(baseURL);
  const frontmatter = page.locator(".frontmatter");
  const disclosure = page.locator("#print-disclosure");
  await expect(frontmatter).not.toHaveAttribute("open", "");
  await expect(frontmatter.getByText("Print coverage")).toBeHidden();
  await expect(disclosure).not.toHaveAttribute("open", "");
  await expect(disclosure.getByText("Print must include")).toBeHidden();

  await page.getByRole("button", { name: "Appearance" }).click();
  const darkTheme = page.getByRole("button", { name: "Dark", exact: true });
  await darkTheme.click();
  await expect(page.locator("pre.mermaid svg").first()).toHaveAttribute(
    "data-mermaid-theme",
    "github-dark",
  );
  await page.emulateMedia({ media: "print" });
  await expect(page.locator(".toolbar")).toBeHidden();
  await expect(
    page
      .getByRole("button", {
        name: "Open diagram viewer",
      })
      .first(),
  ).toBeHidden();
  await expect(page.locator("[data-airplan-mermaid-dialog]")).toHaveCSS("display", "none");
  await expect(frontmatter.getByText("Print coverage")).toBeVisible();
  await expect(disclosure.getByText("Print must include")).toBeVisible();
  await expect(page.locator("body")).toHaveCSS("font-size", "14px");
  await expect(page.locator("body")).toHaveCSS("line-height", "20.3px");
  await expect(page.locator("body")).toHaveCSS("background-color", "rgb(255, 255, 255)");
  await expect(
    page.getByRole("heading", {
      level: 1,
      name: "Browser smoke plan",
    }),
  ).toHaveCSS("color", "rgb(31, 35, 40)");
  await expect(page.locator(".chroma .k, .chroma .kd").first()).toHaveCSS(
    "color",
    "rgb(207, 34, 46)",
  );
  await expect(page.locator("pre.mermaid svg").first()).toHaveAttribute(
    "data-mermaid-theme",
    "github-light",
  );

  const noJSContext = await browser.newContext({
    colorScheme: testInfo.project.name.endsWith("-dark") ? "dark" : "light",
    javaScriptEnabled: false,
  });
  try {
    const noJSPage = await noJSContext.newPage();
    await noJSPage.goto(baseURL);
    await noJSPage.emulateMedia({ media: "print" });
    await expect(noJSPage.locator("html")).toHaveCSS("color-scheme", "light");
    await expect(noJSPage.locator("body")).toHaveCSS("background-color", "rgb(255, 255, 255)");
    await expect(noJSPage.locator("body")).toHaveCSS("color", "rgb(31, 35, 40)");
    await expect(noJSPage.locator(".frontmatter").getByText("Print coverage")).toBeVisible();
    await expect(
      noJSPage.locator("#print-disclosure").getByText("Print must include"),
    ).toBeVisible();
    for (const selector of ["[data-print-hidden]", "[data-print-script]", "[data-print-style]"]) {
      await expect(noJSPage.locator(selector)).toHaveCount(1);
      await expect(noJSPage.locator(selector)).toBeHidden();
    }
  } finally {
    await noJSContext.close();
  }

  await page.emulateMedia({ media: "screen" });
  await expect(page.locator("pre.mermaid svg").first()).toHaveAttribute(
    "data-mermaid-theme",
    "github-dark",
  );
  const initialStates = await page
    .locator("details")
    .evaluateAll((details) => details.map((detail) => (detail as HTMLDetailsElement).open));
  await page.evaluate(() => {
    const stateWindow = window as typeof window & {
      printDisclosureStates: boolean[][];
    };
    stateWindow.printDisclosureStates = [];
    window.addEventListener("beforeprint", () => {
      stateWindow.printDisclosureStates.push(
        Array.from(document.querySelectorAll<HTMLDetailsElement>("details")).map(
          (details) => details.open,
        ),
      );
    });
    window.addEventListener("afterprint", () => {
      stateWindow.printDisclosureStates.push(
        Array.from(document.querySelectorAll<HTMLDetailsElement>("details")).map(
          (details) => details.open,
        ),
      );
    });
  });
  await page.pdf({ format: "Letter", printBackground: true });
  const states = await page.evaluate(
    () => (window as typeof window & { printDisclosureStates: boolean[][] }).printDisclosureStates,
  );
  expect(states).toHaveLength(2);
  expect(states[0]).toHaveLength(initialStates.length);
  expect(states[0].every((open: boolean) => open)).toBe(true);
  expect(states[1]).toEqual(initialStates);
  await expect(page.locator("pre.mermaid svg").first()).toHaveAttribute(
    "data-mermaid-theme",
    "github-dark",
  );
  await expect(frontmatter).not.toHaveAttribute("open", "");
  await expect(disclosure).not.toHaveAttribute("open", "");
  await expect(page.locator("#print-open-disclosure")).toHaveAttribute("open", "");
});

test("print palette stays GitHub Light from Solarized, One Dark, and custom themes", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-light", "one project covers fixed print palettes");
  for (const sample of [
    { name: "solarized-light", url: baseURL, select: "solarized-light" },
    { name: "one-dark", url: baseURL, select: "one-dark" },
    { name: "custom-dark", url: customURL, select: "" },
  ]) {
    await page.emulateMedia({ media: "screen", colorScheme: "light" });
    await page.goto(sample.url);
    if (sample.select) {
      await page.getByRole("button", { name: "Appearance" }).click();
      await page.getByRole("button", { name: "Light", exact: true }).click();
      await page
        .getByRole("combobox", { name: "Light theme", exact: true })
        .selectOption(sample.select);
      await expect(page.locator("html")).toHaveAttribute("data-airplan-theme", sample.select);
    }
    await page.emulateMedia({ media: "print" });
    await expect(page.locator("html")).toHaveCSS("color-scheme", "light");
    await expect(page.locator("body")).toHaveCSS("background-color", "rgb(255, 255, 255)");
    await expect(page.locator("body")).toHaveCSS("color", "rgb(31, 35, 40)");
    await expect(page.locator(".chroma .k, .chroma .kd").first()).toHaveCSS(
      "color",
      "rgb(207, 34, 46)",
    );
    await expect(page.locator("pre.mermaid svg").first()).toHaveAttribute(
      "data-mermaid-theme",
      "github-light",
    );
    await page.screenshot({
      path: testInfo.outputPath(`print-${sample.name}.png`),
      fullPage: true,
    });
  }
});
