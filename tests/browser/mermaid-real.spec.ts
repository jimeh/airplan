import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

import { expect, test, type Page } from "@playwright/test";

import { binaryPath, cleanEnv, repoRoot } from "./airplan-binary.ts";

const execFileAsync = promisify(execFile);
const here = dirname(fileURLToPath(import.meta.url));
const fixturePath = join(here, "testdata", "real-mermaid.md");
const shortFixturePath = join(here, "testdata", "scroll-overflow.md");
const brokenFixturePath = join(here, "testdata", "real-mermaid-broken.md");
const featuresFixturePath = join(here, "testdata", "real-mermaid-features.md");
const viewerFixturePath = join(here, "testdata", "real-mermaid-viewer.md");
const mermaidPackage = "@mermaid-js/mermaid-max";
const mermaidModule = "mermaid-max.esm.min.mjs";
const manifestPath = join(repoRoot, "internal", "deps", "mermaid.json");
const packageJSONPath = join(repoRoot, "package.json");

let baseURL = "";
let mermaidDistRoot = "";
let mermaidDistURL = "";
let server: ReturnType<typeof createServer>;
let tempRoot = "";

test.beforeAll(async () => {
  if (!existsSync(binaryPath)) {
    throw new Error(
      `${binaryPath} is missing; tests/browser/global-setup.ts must build it before the suite`,
    );
  }

  const manifest = JSON.parse(await readFile(manifestPath, "utf8")) as {
    package: string;
    version: string;
  };
  const packageJSON = JSON.parse(await readFile(packageJSONPath, "utf8")) as {
    devDependencies?: Record<string, string>;
  };
  expect(manifest.package).toBe(mermaidPackage);
  expect(packageJSON.devDependencies?.[mermaidPackage]).toBe(manifest.version);

  mermaidDistRoot = resolve(repoRoot, "node_modules", mermaidPackage, "dist");
  mermaidDistURL = `https://cdn.jsdelivr.net/npm/${mermaidPackage}@${manifest.version}/dist/`;

  tempRoot = await mkdtemp(join(tmpdir(), "airplan-real-mermaid-"));
  const outputPath = join(tempRoot, "index.html");
  const shortOutputPath = join(tempRoot, "short.html");
  const brokenOutputPath = join(tempRoot, "broken.html");
  const featuresOutputPath = join(tempRoot, "features.html");
  const viewerOutputPath = join(tempRoot, "viewer.html");
  await execFileAsync(
    binaryPath,
    ["preview", "--repo", "none", "--output", outputPath, fixturePath],
    { cwd: repoRoot, env: cleanEnv() },
  );
  await execFileAsync(
    binaryPath,
    ["preview", "--repo", "none", "--output", shortOutputPath, shortFixturePath],
    { cwd: repoRoot, env: cleanEnv() },
  );
  await execFileAsync(
    binaryPath,
    ["preview", "--repo", "none", "--output", brokenOutputPath, brokenFixturePath],
    { cwd: repoRoot, env: cleanEnv() },
  );
  await execFileAsync(
    binaryPath,
    ["preview", "--repo", "none", "--output", featuresOutputPath, featuresFixturePath],
    { cwd: repoRoot, env: cleanEnv() },
  );
  await execFileAsync(
    binaryPath,
    ["preview", "--repo", "none", "--output", viewerOutputPath, viewerFixturePath],
    { cwd: repoRoot, env: cleanEnv() },
  );
  const html = await readFile(outputPath);
  const shortHTML = await readFile(shortOutputPath);
  const brokenHTML = await readFile(brokenOutputPath);
  const featuresHTML = await readFile(featuresOutputPath);
  const viewerHTML = await readFile(viewerOutputPath);
  expect(html.toString()).toContain(`${mermaidDistURL}${mermaidModule}`);

  server = createServer((request, response) => {
    const pages: Record<string, Buffer> = {
      "/": html,
      "/short": shortHTML,
      "/broken": brokenHTML,
      "/features": featuresHTML,
      "/viewer": viewerHTML,
    };
    const body = request.url ? (pages[request.url] ?? null) : null;
    if (body === null) {
      response.writeHead(404).end();
      return;
    }
    response.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    response.end(body);
  });
  await new Promise<void>((resolveListen, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolveListen);
  });
  const address = server.address() as AddressInfo;
  baseURL = `http://127.0.0.1:${address.port}`;
});

test.afterAll(async () => {
  if (server) {
    await new Promise<void>((resolveClose, reject) => {
      server.close((error) => (error ? reject(error) : resolveClose()));
    });
  }
  if (tempRoot) await rm(tempRoot, { recursive: true, force: true });
});

async function routeMermaidRuntime(
  page: Page,
  gate: Promise<void> = Promise.resolve(),
  isGated: (relativePath: string) => boolean = (relativePath) => relativePath === mermaidModule,
) {
  const mermaidDistPath = new URL(mermaidDistURL).pathname;
  await page.route(`${mermaidDistURL}**`, async (route) => {
    const requestURL = new URL(route.request().url());
    const relativePath = decodeURIComponent(requestURL.pathname.slice(mermaidDistPath.length));
    const localPath = resolve(mermaidDistRoot, relativePath);
    if (!localPath.startsWith(`${mermaidDistRoot}${sep}`)) {
      await route.abort();
      return;
    }
    if (isGated(relativePath)) await gate;
    await route.fulfill({
      contentType: "text/javascript; charset=utf-8",
      headers: { "Access-Control-Allow-Origin": "*" },
      path: localPath,
    });
  });
}

test("renders the pinned Mermaid runtime and keeps diagrams interactive", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-light", "one project covers the real runtime");

  const browserErrors: string[] = [];
  page.on("pageerror", (error) => browserErrors.push(`page error: ${error.message}`));
  page.on("response", (response) => {
    if (new URL(response.url()).pathname.endsWith("/.airplan-versions.json")) return;
    if (response.status() >= 400) {
      browserErrors.push(`response error: ${response.status()} ${response.url()}`);
    }
  });
  page.on("console", (message) => {
    if (
      message.text() ===
      "Failed to load resource: the server responded with a status of 404 (Not Found)"
    ) {
      return;
    }
    if (message.type() === "error" || message.text().startsWith("airplan: Mermaid")) {
      browserErrors.push(`${message.type()}: ${message.text()}`);
    }
  });

  await routeMermaidRuntime(page);

  await page.goto(baseURL);

  const diagrams = page.locator("pre.mermaid");
  await expect(diagrams).toHaveCount(4);
  await expect(diagrams.locator(":scope > svg")).toHaveCount(4);
  await expect(page.locator("pre.mermaid.mermaid-failed")).toHaveCount(0);

  for (const [index, labels] of [
    [0, ["Source", "Renderer", "Rendered plan"]],
    [1, ["Renderer", "Document", "render"]],
    [2, ["Reader", "Airplan", "Uploads and renders", "Reads rendered plans"]],
    // Mermaid ignores a directive's maxTextSize only while its default secure
    // keys survive alongside the page's own list.
    [3, ["Directive", "Secure defaults kept"]],
  ] as const) {
    const svg = diagrams.nth(index).locator(":scope > svg");
    for (const label of labels) await expect(svg).toContainText(label);
    const geometry = await svg.evaluate((element) => {
      const root = element as SVGSVGElement;
      return { height: root.viewBox.baseVal.height, width: root.viewBox.baseVal.width };
    });
    expect(geometry.width).toBeGreaterThan(0);
    expect(geometry.height).toBeGreaterThan(0);
  }

  const firstDiagram = diagrams.first().locator(":scope > svg");
  const lightSVG = await firstDiagram.evaluate((element) => element.outerHTML);
  const appearanceButton = page.getByRole("button", { name: "Appearance" });
  await appearanceButton.click();
  await page.getByRole("button", { name: "Dark", exact: true }).click();
  await expect.poll(() => firstDiagram.evaluate((element) => element.outerHTML)).not.toBe(lightSVG);
  await appearanceButton.click();
  await expect(page.locator("[data-airplan-appearance-panel]")).toBeHidden();

  await diagrams.first().hover();
  await diagrams.first().getByRole("button", { name: "Open diagram viewer" }).click();
  const viewer = page.locator("[data-airplan-mermaid-dialog]");
  await expect(viewer).toBeVisible();
  await expect(viewer.locator(".mermaid-surface > svg")).toContainText("Rendered plan");
  expect(browserErrors, "the real Mermaid runtime emitted browser errors").toEqual([]);
});

test("short documents do not overflow after the real Mermaid runtime loads", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-light", "one project covers the real runtime");

  await page.setViewportSize({ width: 1280, height: 800 });
  await routeMermaidRuntime(page);
  await page.goto(`${baseURL}/short`);

  await expect(page.locator("pre.mermaid > svg")).toHaveCount(1);
  const viewportGeometry = await page.evaluate(() => ({
    clientHeight: document.documentElement.clientHeight,
    scrollHeight: document.documentElement.scrollHeight,
  }));
  expect(viewportGeometry.scrollHeight).toBe(viewportGeometry.clientHeight);
});

test("failed diagrams leave no Mermaid error graphic behind", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-light", "one project covers the real runtime");

  await routeMermaidRuntime(page);
  await page.goto(`${baseURL}/broken`);

  const diagrams = page.locator("pre.mermaid");
  await expect(diagrams.first().locator(":scope > svg")).toContainText("Rendered");
  await expect(diagrams.nth(1)).toHaveClass(/mermaid-failed/);
  await expect(diagrams.nth(1)).toContainText("this is not valid ][");
  // A quote has muted text, but the source stays as readable as elsewhere.
  const quoted = page.locator("blockquote > pre.mermaid.mermaid-failed");
  const color = await diagrams.nth(1).evaluate((block) => getComputedStyle(block).color);
  await expect(quoted).toHaveCSS("color", color);
  await expect(page.locator("blockquote")).not.toHaveCSS("color", color);
  // The dark variant is shown only after every diagram's dark render,
  // including the failed one, has finished.
  await page.getByRole("button", { name: "Appearance" }).click();
  await page.getByRole("button", { name: "Dark", exact: true }).click();
  await expect(diagrams.first().locator(":scope > svg#airplan-mermaid-github-dark-0")).toHaveCount(
    1,
  );
  await expect(page.locator("body > [id^='dairplan-mermaid-']")).toHaveCount(0);
  await expect(page.getByText("Syntax error in text")).toHaveCount(0);
});

test("a module that arrives after page load draws only airplan's renders", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-light", "one project covers the real runtime");

  await page.addInitScript(() => {
    const foreignGraphics: string[] = [];
    Object.assign(globalThis, { foreignGraphics });
    new MutationObserver((records) => {
      for (const node of records.flatMap((record) => Array.from(record.addedNodes))) {
        if (!(node instanceof Element)) continue;
        for (const svg of [node, ...node.querySelectorAll("svg")]) {
          if (!svg.matches("pre.mermaid > svg, body > svg, body > div > svg")) continue;
          if (!svg.id.startsWith("airplan-mermaid-")) foreignGraphics.push(svg.outerHTML);
        }
      }
    }).observe(document, { childList: true, subtree: true });
  });
  let releaseModule = () => {};
  const moduleGate = new Promise<void>((release) => {
    releaseModule = release;
  });
  await routeMermaidRuntime(page, moduleGate);
  await page.goto(`${baseURL}/broken`, { waitUntil: "load" });
  expect(await page.evaluate(() => document.readyState)).toBe("complete");
  await expect(page.locator("pre.mermaid svg")).toHaveCount(0);
  releaseModule();

  const diagrams = page.locator("pre.mermaid");
  await expect(diagrams.first().locator(":scope > svg")).toContainText("Rendered");
  await expect(diagrams.nth(1)).toHaveClass(/mermaid-failed/);
  await expect(diagrams.nth(1)).toContainText("this is not valid ][");
  expect(
    await page.evaluate(
      () => (globalThis as typeof globalThis & { foreignGraphics: string[] }).foreignGraphics,
    ),
  ).toEqual([]);
});

test("Mermaid features render, icon names show as written, and unsafe content is inert", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-light", "one project covers the real runtime");

  const problems: string[] = [];
  page.on("pageerror", (error) => problems.push(error.message));
  page.on("console", (message) => {
    if (message.text().startsWith("airplan: Mermaid")) problems.push(message.text());
  });
  page.on("dialog", async (dialog) => {
    problems.push(`dialog: ${dialog.message()}`);
    await dialog.dismiss();
  });
  await routeMermaidRuntime(page);
  await page.goto(`${baseURL}/features`);

  const graphics = page.locator("pre.mermaid > svg");
  await expect(graphics).toHaveCount(9);
  const [labels, elk, layered, sketch, sequence, mindmap, kanban] = await graphics.all();

  await expect(labels.locator("code")).toHaveText("airplan");
  await expect(labels.locator("small")).toHaveText("Reader");
  // The page registers no icon packs, so Mermaid shows an icon's name.
  await expect(labels).toContainText("fa:fa-car Car");
  await expect(labels.getByRole("math").locator("path")).not.toHaveCount(0);
  await expect(labels).not.toContainText("$$");

  await expect(mindmap).toContainText("Books");
  await expect(mindmap).toContainText("fa:fa-car Travel");
  await expect(sequence).toContainText("fa:fa-car message");

  await expect(kanban.locator("a").getByText("2038")).toHaveCSS(
    "text-decoration-line",
    "underline",
  );

  const edges = (svg: typeof elk) =>
    svg
      .locator(".edgePaths path:not(.marker)")
      .evaluateAll((paths) => paths.map((path) => path.getAttribute("d")));
  const elkEdges = await edges(elk);
  const layeredEdges = await edges(layered);
  for (const paths of [elkEdges, layeredEdges]) {
    expect(paths).toHaveLength(6);
    for (const path of paths) expect(path).toMatch(/^M\S+/);
  }
  expect(elkEdges).not.toEqual(layeredEdges);

  // Rough outlines replace the plain rectangle of a node.
  await expect(layered.locator(".node rect")).toHaveCount(5);
  await expect(sketch.locator(".node")).toHaveCount(2);
  await expect(sketch.locator(".node rect")).toHaveCount(0);

  const links = await labels
    .locator("a")
    .evaluateAll((anchors) =>
      anchors.map((anchor) => anchor.getAttribute("href") ?? anchor.getAttribute("xlink:href")),
    );
  expect(links).toContain("https://example.com/fa:fa-car");
  expect(links).toContain("tel:+15550100");
  await expect(labels).toContainText("Unsafe bold");
  const unsafe = await page.locator("pre.mermaid").evaluateAll((blocks) =>
    blocks
      .flatMap((block) => Array.from(block.querySelectorAll("*")))
      .filter(
        (element) =>
          element.matches("script, iframe") ||
          Array.from(element.attributes).some(
            ({ name, value }) =>
              name.startsWith("on") ||
              (/(^|:)(href|src)$/.test(name) && /^\s*(javascript|data):/i.test(value)),
          ),
      )
      .map((element) => element.outerHTML),
  );
  expect(unsafe).toEqual([]);
  for (const text of ["Unsafe", "Script link", "Data link"]) {
    await labels.locator(".node").filter({ hasText: text }).dispatchEvent("click");
  }
  expect(problems).toEqual([]);
});

test("dark themes draw distinct, readable mindmap branches and kanban columns", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-dark", "one project covers dark section colors");

  // Its foreground and light surface leave the least room for contrast.
  await page.addInitScript(() => localStorage.setItem("airplan-dark-theme", "solarized-dark"));
  await routeMermaidRuntime(page);
  await page.goto(`${baseURL}/features`);

  for (const [diagram, sections, shape] of [
    ["mindmap", ".mindmap-node:not(.section-root)", ".node-bkg"],
    ["kanban", ".cluster", "rect"],
  ] as const) {
    const graphic = page.locator(`pre.mermaid > svg[aria-roledescription="${diagram}"]`);
    await expect(graphic).toHaveId(/solarized-dark/);
    const colors = await graphic.locator(sections).evaluateAll((elements, shape) => {
      const context = document.createElement("canvas").getContext("2d")!;
      const rendered = (color: string) => {
        context.fillStyle = color;
        context.fillRect(0, 0, 1, 1);
        const channels = Array.from(context.getImageData(0, 0, 1, 1).data.slice(0, 3));
        const [r, g, b] = channels.map((value) => {
          const channel = value / 255;
          return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
        });
        return { channels, luminance: 0.2126 * r + 0.7152 * g + 0.0722 * b };
      };
      return elements.map((element) => {
        const fill = rendered(getComputedStyle(element.querySelector(shape)!).fill);
        // A label with an icon name is SVG text instead of HTML.
        const text = element.querySelector(".nodeLabel, text")!;
        const style = getComputedStyle(text);
        const label = rendered(text instanceof SVGElement ? style.fill : style.color);
        const [low, high] = [fill.luminance, label.luminance].sort((a, b) => a - b);
        return { contrast: (high + 0.05) / (low + 0.05), fill: fill.channels.join() };
      });
    }, shape);
    expect(colors, diagram).toHaveLength(2);
    expect(new Set(colors.map(({ fill }) => fill)).size, diagram).toBe(2);
    for (const { contrast, fill } of colors) {
      expect(fill, diagram).not.toBe("0,0,0");
      expect(contrast, `${diagram} label on ${fill}`).toBeGreaterThanOrEqual(4.5);
    }
  }
});

test("a Gantt chart keeps its text size on a narrow screen", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "narrow-light", "the layout depends on a narrow page");

  await routeMermaidRuntime(page);
  await page.goto(`${baseURL}/features`);
  const chart = page.locator("pre.mermaid > svg").filter({ hasText: "Draft" });
  await expect(chart).toHaveCount(1);
  const scale = await chart.evaluate(
    (svg: SVGSVGElement) => svg.getBoundingClientRect().width / svg.viewBox.baseVal.width,
  );
  // The chart fills the page width less padding; a 1200 px layout gives 0.26.
  expect(scale).toBeGreaterThan(0.7);
});

test("diagrams that draw late keep the block being read in place", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-light", "one project covers the real runtime");

  let releaseChunk = () => {};
  const chunkGate = new Promise<void>((release) => {
    releaseChunk = release;
  });
  // The last diagram waits for its chunk while the earlier ones are rendered.
  await routeMermaidRuntime(page, chunkGate, (relativePath) =>
    relativePath.endsWith("/diagram-gantt.mjs"),
  );
  const chunkRequest = page.waitForRequest(/\/diagram-gantt\.mjs$/);
  await page.goto(`${baseURL}/features`);
  await chunkRequest;
  const block = page.locator("pre.mermaid").nth(3);
  // The top of the block sits above the viewport, so the reader is inside it.
  await block.evaluate((element) => {
    const top = element.getBoundingClientRect().top + scrollY + 20;
    scrollTo({ top, behavior: "instant" });
  });
  const top = () => block.evaluate((element) => Math.round(element.getBoundingClientRect().top));
  expect(await top()).toBe(-20);
  // Scroll anchoring picks its anchor when a frame is drawn.
  await page.evaluate(
    () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
  );
  releaseChunk();
  await expect(page.locator("pre.mermaid > svg")).toHaveCount(9);
  await expect.poll(top).toBe(-20);
});

test("HTML labels survive theme, print, and viewer changes", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-light", "one project covers the real runtime");

  await routeMermaidRuntime(page);
  await page.goto(`${baseURL}/features`);
  const block = page.locator("pre.mermaid").first();
  const viewerSVG = page.locator("[data-airplan-mermaid-surface] > svg");

  async function expectIntactGraphics(theme: string) {
    await expect(block.locator(`:scope > svg#airplan-mermaid-${theme}-0`)).toHaveCount(1);
    await expect(block.locator("code")).toHaveText("airplan");
    const faults = await page.evaluate(() => {
      const found: string[] = [];
      const graphics = document.querySelectorAll(
        "pre.mermaid > svg, [data-airplan-mermaid-surface] > svg",
      );
      for (const svg of graphics) {
        for (const label of svg.querySelectorAll("foreignObject")) {
          if (!label.textContent.trim()) found.push(`empty label in ${svg.id}`);
        }
        for (const element of [svg, ...svg.querySelectorAll("*")]) {
          if (element.id && document.querySelectorAll(`[id="${element.id}"]`).length > 1) {
            found.push(`duplicate id ${element.id}`);
          }
          for (const { name, value } of element.attributes) {
            const references = Array.from(value.matchAll(/url\(["']?#([^)"']+)/g), ([, id]) => id);
            // A link may lead to anywhere on the page.
            if (/(^|:)href$/.test(name) && value.startsWith("#") && !element.matches("a")) {
              references.push(value.slice(1));
            }
            if (/^aria-(labelledby|describedby)$/.test(name)) {
              references.push(...value.split(/\s+/));
            }
            for (const id of references) {
              if (!svg.querySelector(`[id="${id}"]`)) found.push(`unresolved ${id} in ${svg.id}`);
            }
          }
        }
      }
      return found;
    });
    expect(faults).toEqual([]);
  }

  await expectIntactGraphics("github-light");
  await block.hover();
  await block.getByRole("button", { name: "Open diagram viewer" }).click();
  await expect(viewerSVG.locator("code")).toHaveText("airplan");
  for (const colorScheme of ["dark", "light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    await expect(viewerSVG).toHaveId(new RegExp(`-airplan-mermaid-github-${colorScheme}-0$`));
    await expect(viewerSVG.locator("code")).toHaveText("airplan");
    await expectIntactGraphics(`github-${colorScheme}`);
  }
  await page.keyboard.press("Escape");
  for (let pass = 0; pass < 2; pass++) {
    await page.emulateMedia({ media: "print" });
    await expectIntactGraphics("github-light");
    await page.emulateMedia({ media: "screen" });
    await expectIntactGraphics("github-dark");
  }
});

async function openViewer(page: Page, index: number) {
  // A page control can cover the button, and a key press would depend on focus,
  // which a viewer that just closed returns to its own button a moment later.
  await page
    .locator("pre.mermaid")
    .nth(index)
    .getByRole("button", { name: "Open diagram viewer" })
    .dispatchEvent("click");
}

test("code in labels is centered on one line without the page's code styling", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-light", "one project covers the real runtime");

  await routeMermaidRuntime(page);
  await page.goto(`${baseURL}/features`);
  await expect(page.locator("pre.mermaid > svg")).toHaveCount(9);
  await openViewer(page, 7);
  for (const root of ["pre.mermaid >> nth=7", "[data-airplan-mermaid-surface]"]) {
    const labels = page
      .locator(root)
      .locator("foreignObject")
      .filter({ has: page.locator("code") });
    await expect(labels).toHaveCount(2);
    for (const label of await labels.all()) {
      const code = label.locator("code");
      await expect(code).toHaveCSS("padding", "0px");
      await expect(code).toHaveCSS("border-top-width", "0px");
      await expect(code).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
      const { lines, offset } = await label.evaluate((element: SVGForeignObjectElement) => {
        const range = document.createRange();
        range.selectNodeContents(element.firstElementChild!);
        const [text, box] = [range.getBoundingClientRect(), element.getBoundingClientRect()];
        // The viewer draws the label at another scale.
        const scale = box.height / element.height.baseVal.value;
        return {
          lines: Math.round(element.height.baseVal.value / 24),
          offset: Math.abs(text.left + text.right - box.left - box.right) / 2 / scale,
        };
      });
      expect(lines, root).toBe(1);
      expect(offset, root).toBeLessThanOrEqual(1);
    }
  }
  // Authored HTML that shares Mermaid's class name keeps the page's styling.
  await expect(page.locator("#rendered > .html-label code")).not.toHaveCSS("padding", "0px");
});

test("reduced motion pauses animated edges and follows a live change", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-light", "one project covers the real runtime");

  await page.emulateMedia({ reducedMotion: "reduce" });
  await routeMermaidRuntime(page);
  await page.goto(`${baseURL}/features`);
  await expect(page.locator("pre.mermaid > svg")).toHaveCount(9);
  const inline = page.locator("pre.mermaid").nth(7).locator(":scope > svg");
  const viewer = page.locator("[data-airplan-mermaid-surface] > svg");
  const paused = (svg: typeof inline) =>
    svg.evaluate((element: SVGSVGElement) => element.animationsPaused());

  await expect(inline.locator("animate")).toHaveCount(1);
  expect(await paused(inline)).toBe(true);
  await openViewer(page, 7);
  expect(await paused(viewer)).toBe(true);
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(viewer).toHaveId(/github-dark/);
  expect([await paused(inline), await paused(viewer)]).toEqual([true, true]);
  for (const [reducedMotion, expected] of [
    ["no-preference", false],
    ["reduce", true],
  ] as const) {
    await page.emulateMedia({ reducedMotion });
    await expect.poll(() => paused(inline)).toBe(expected);
    await expect.poll(() => paused(viewer)).toBe(expected);
  }
  // A paused edge keeps its dashes.
  for (const svg of [inline, viewer]) {
    await expect(svg.locator(":has(> animate) > path:not(.marker)")).not.toHaveCSS(
      "stroke-dasharray",
      "none",
    );
  }
  await page.emulateMedia({ media: "print" });
  await expect(inline).toHaveId(/github-light/);
  expect(await paused(inline)).toBe(true);
});

test("diagram links open from the viewer", async ({ context, page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-light", "one project covers the real runtime");

  await context.route("https://example.com/**", (route) =>
    route.fulfill({ body: "Destination", contentType: "text/html" }),
  );
  await routeMermaidRuntime(page);
  await page.goto(`${baseURL}/viewer`);
  await expect(page.locator("pre.mermaid > svg")).toHaveCount(8);
  const surface = page.locator("[data-airplan-mermaid-surface]");

  await openViewer(page, 6);
  const popup = page.waitForEvent("popup");
  await surface.locator("a").getByText("2038").click();
  await expect(await popup).toHaveURL("https://example.com/2038");
  await page.keyboard.press("Escape");

  await openViewer(page, 0);
  const links = surface.locator("a");
  await expect(links).toHaveCount(1);
  expect(await surface.innerHTML()).not.toMatch(/(javascript|data):/i);
  await links.click();
  await expect(page).toHaveURL("https://example.com/plan");
});

test("the viewer opens each kind of diagram at its beginning on a phone", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "narrow-light", "the opening view depends on a phone screen");

  await routeMermaidRuntime(page);
  await page.goto(`${baseURL}/viewer`);
  await expect(page.locator("pre.mermaid > svg")).toHaveCount(8);
  const zoom = page.locator("[data-airplan-mermaid-zoom-value]");
  // Distances from the canvas edges, in screen pixels.
  const view = () =>
    page.locator("[data-airplan-mermaid-canvas]").evaluate((canvas) => {
      const box = canvas.getBoundingClientRect();
      const svg = canvas.querySelector<SVGSVGElement>("svg")!;
      const source = document.querySelector<SVGSVGElement>(
        `pre.mermaid > [id="${svg.id.replace(/^airplan-mermaid-viewer-\d+-/, "")}"]`,
      )!.viewBox.baseVal;
      const shown = svg.viewBox.baseVal;
      const scale = box.width / shown.width;
      const first = svg.querySelector(".node, .mindmap-node")?.getBoundingClientRect();
      return {
        bottom: Math.round((shown.y + shown.height - source.y - source.height) * scale),
        firstCenter: first && [
          Math.round(first.x + first.width / 2 - box.x - box.width / 2),
          Math.round(first.y + first.height / 2 - box.y - box.height / 2),
        ],
        left: Math.round((source.x - shown.x) * scale),
        right: Math.round((shown.x + shown.width - source.x - source.width) * scale),
        top: Math.round((source.y - shown.y) * scale),
      };
    });

  for (const [index, name, expected] of [
    [0, "left to right", { left: 24 }],
    [1, "right to left", { right: 24 }],
    [2, "fan-out down", { firstCenter: [0, expect.any(Number)] }],
    [3, "fan-out up", { firstCenter: [0, expect.any(Number)] }],
    [4, "mindmap", { firstCenter: [0, expect.any(Number)] }],
    [5, "sequence", { left: 24 }],
  ] as const) {
    await openViewer(page, index);
    await expect(zoom, name).toHaveText("75%");
    const opened = await view();
    expect(opened, name).toMatchObject(expected);
    // None of these is taller than the screen at 75%.
    expect(Math.abs(opened.top - opened.bottom), name).toBeLessThanOrEqual(1);

    if (index === 0) {
      await page.emulateMedia({ colorScheme: "dark" });
      await expect(page.locator("[data-airplan-mermaid-surface] > svg")).toHaveId(/github-dark/);
      await expect(zoom).toHaveText("75%");
      expect(await view()).toEqual(opened);
    }
    await page.keyboard.press("0");
    const fitted = await view();
    for (const side of ["left", "right", "top", "bottom"] as const) {
      expect(fitted[side], `${name} ${side}`).toBeGreaterThanOrEqual(24);
    }
    await page.keyboard.press("Escape");
  }

  await openViewer(page, 7);
  await expect(zoom).toHaveText("100%");
});
