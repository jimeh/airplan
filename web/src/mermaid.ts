import {
  createLatestRequestGuard,
  type AirplanThemeChangeDetail,
  type MermaidThemeCatalog,
  type ThemeCatalog,
} from "./theme-state";

import { iconDiagramClose, iconDiagramOpen } from "../../airplan/assets/generated/icons.ts";

interface MermaidRenderResult {
  bindFunctions?: (element: Element) => void;
  svg: string;
}

interface MermaidAPI {
  initialize(options: Record<string, unknown>): void;
  render(id: string, source: string | null): Promise<MermaidRenderResult>;
}

interface MermaidModule {
  default: MermaidAPI;
  /** Absent before Mermaid 13. */
  createMermaid?: () => MermaidAPI;
}

interface MermaidViewer {
  enhance(block: HTMLPreElement): void;
  /** Closes the viewer if it shows this block, whose drawing is about to go. */
  release(block: HTMLPreElement): void;
}

declare global {
  interface Window {
    __AIRPLAN_MERMAID_THEMES__?: MermaidThemeCatalog;
  }
}

const diagrams = Array.from(document.querySelectorAll<HTMLPreElement>("pre.mermaid"));
const mermaidModuleURL = "__AIRPLAN_MERMAID_MODULE_URL__";
const sources = diagrams.map((diagram) => diagram.textContent);
const variants = diagrams.map(() => new Map<string, MermaidRenderResult>());
const failedVariants = diagrams.map(() => new Set<string>());
const failureNotes = diagrams.map((_diagram, index) => {
  const note = document.createElement("p");
  // Not "airplan-mermaid-", which starts the IDs of drawings. Mermaid 11 and 12
  // remove an element that has the ID they are about to draw.
  note.id = `airplan-diagram-note-${index}`;
  note.className = "mermaid-note";
  note.textContent = "This diagram could not be drawn. Its source is shown instead.";
  return note;
});
const catalog = window.__AIRPLAN_THEME_CATALOG__ as ThemeCatalog | undefined;
const mermaidCatalog = window.__AIRPLAN_MERMAID_THEMES__ as MermaidThemeCatalog | undefined;
const printMedia = matchMedia("print");
const reducedMotionMedia = matchMedia("(prefers-reduced-motion: reduce)");
const printThemeKey = "__airplan-print-github-light";
let mermaidCloneID = 0;
let viewer: MermaidViewer | null = null;
let visibleTheme = window.__airplanThemeState?.theme ?? catalog?.defaultLight ?? "github-light";
const lastScreenThemes = diagrams.map(() => visibleTheme);
let printActive = printMedia.matches;
let prepareTheme: ((themeID: string, show?: boolean) => Promise<void>) | undefined;
const pendingThemes = new Set<string>();
const requestGuard = createLatestRequestGuard();

function showSource(index: number): void {
  const diagram = diagrams[index];
  viewer?.release(diagram);
  diagram.textContent = sources[index];
  diagram.classList.remove("mermaid-rendered");
  diagram.classList.add("mermaid-failed");
  // Outside the block, whose text stays exactly the source.
  diagram.before(failureNotes[index]);
  diagram.setAttribute("role", "group");
  diagram.setAttribute("aria-labelledby", failureNotes[index].id);
}

/**
 * Stops or runs SVG animations; page.css stops CSS ones. The SVG must already be
 * in the document, because Firefox ignores a pause before that.
 */
function applyMotionPreference(svg: SVGSVGElement): void {
  if (reducedMotionMedia.matches) svg.pauseAnimations();
  else svg.unpauseAnimations();
}

/**
 * Shows a rendered theme, or the source when its labels cannot be completed. The
 * variant is kept either way, so each later request for the theme tries again.
 */
function showVariant(index: number, theme: string): void {
  const rendered = variants[index].get(theme);
  if (!rendered) return;
  const diagram = diagrams[index];
  diagram.innerHTML = rendered.svg;
  try {
    // The SVG string can hold placeholders for HTML labels, which this call
    // fills. It must run before the viewer clones the SVG.
    rendered.bindFunctions?.(diagram);
  } catch (error) {
    showSource(index);
    console.warn(`airplan: Mermaid ${theme} diagram ${index + 1} binding failed`, error);
    return;
  }
  diagram.classList.add("mermaid-rendered");
  diagram.classList.remove("mermaid-failed");
  failureNotes[index].remove();
  diagram.removeAttribute("role");
  diagram.removeAttribute("aria-labelledby");
  const svg = diagram.querySelector<SVGSVGElement>(":scope > svg");
  if (svg) applyMotionPreference(svg);
  if (viewer) viewer.enhance(diagram);
  if (theme !== printThemeKey) lastScreenThemes[index] = theme;
}

/**
 * Shows a theme, or else the drawing that the screen would have, or else the
 * source once the theme has failed. A theme that is still rendering is not a
 * failure, so without a drawing it changes nothing.
 */
function showTheme(index: number, theme: string): void {
  const drawn = [theme, visibleTheme, lastScreenThemes[index]].find((id) =>
    variants[index].has(id),
  );
  if (drawn !== undefined) showVariant(index, drawn);
  else if (failedVariants[index].has(theme)) showSource(index);
}

function showPrintTheme(): void {
  diagrams.forEach((_diagram, index) => showTheme(index, printThemeKey));
}

function showScreenTheme(): void {
  diagrams.forEach((_diagram, index) => showTheme(index, visibleTheme));
}

/** Shows a failure at once only for the theme on display, not for a prepared one. */
function recordFailure(index: number, theme: string): void {
  failedVariants[index].add(theme);
  if (theme === (printActive ? printThemeKey : visibleTheme)) showTheme(index, theme);
}

function requestPreparation(themeID: string, show = true): void {
  if (prepareTheme) {
    void prepareTheme(themeID, show);
  } else {
    pendingThemes.add(themeID);
  }
}

window.addEventListener("airplan:themechange", (event) => {
  const detail = (event as CustomEvent<AirplanThemeChangeDetail>).detail;
  visibleTheme = detail.theme;
  if (!printActive) requestPreparation(detail.theme);
});
window.addEventListener("airplan:themeprepare", (event) => {
  const detail = (event as CustomEvent<{ theme: string }>).detail;
  requestPreparation(detail.theme, false);
});
printMedia.addEventListener("change", (event) => {
  printActive = event.matches;
  if (printActive) showPrintTheme();
  else {
    requestPreparation(visibleTheme);
    showScreenTheme();
  }
});
reducedMotionMedia.addEventListener("change", () => {
  document
    .querySelectorAll<SVGSVGElement>(":is(pre.mermaid, .mermaid-surface) > svg")
    .forEach(applyMotionPreference);
});
window.addEventListener("beforeprint", () => {
  printActive = true;
  showPrintTheme();
});
window.addEventListener("afterprint", () => {
  printActive = false;
  requestPreparation(visibleTheme);
  showScreenTheme();
});

function createButton(label: string, action: string, content: string) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "mermaid-button";
  button.setAttribute(`data-airplan-mermaid-${action}`, "");
  button.setAttribute("aria-label", label);
  button.title = label;
  button.innerHTML = content;
  return button;
}

interface SVGGeometry {
  x: number;
  y: number;
  width: number;
  height: number;
}

function readSVGGeometry(svg: SVGSVGElement): SVGGeometry {
  const values = svg
    .getAttribute("viewBox")
    ?.trim()
    .split(/[\s,]+/)
    .map(Number);
  if (
    values?.length === 4 &&
    Number.isFinite(values[0]) &&
    Number.isFinite(values[1]) &&
    Number.isFinite(values[2]) &&
    values[2] > 0 &&
    Number.isFinite(values[3]) &&
    values[3] > 0
  ) {
    return { x: values[0], y: values[1], width: values[2], height: values[3] };
  }
  const width = Number.parseFloat(svg.getAttribute("width") || "");
  const height = Number.parseFloat(svg.getAttribute("height") || "");
  return {
    x: 0,
    y: 0,
    width: Number.isFinite(width) && width > 0 ? width : 800,
    height: Number.isFinite(height) && height > 0 ? height : 600,
  };
}

function cloneMermaidSVG(svg: SVGSVGElement): SVGSVGElement {
  const clone = svg.cloneNode(true) as SVGSVGElement;
  const prefix = `airplan-mermaid-viewer-${mermaidCloneID++}-`;
  const ids = new Map<string, string>();
  const elements: Element[] = [clone, ...clone.querySelectorAll("*")];

  elements.forEach((element) => {
    const original = element.getAttribute("id");
    if (!original) return;
    const replacement = `${prefix}${original}`;
    ids.set(original, replacement);
    element.setAttribute("id", replacement);
  });

  elements.forEach((element) => {
    Array.from(element.attributes).forEach((attribute) => {
      // A link leads where it does on the page. Mermaid 11 and 12 give subgraphs
      // plain IDs, which can equal the heading ID that a link names.
      if (element.localName === "a" && /^(xlink:)?href$/.test(attribute.name)) return;
      let value = attribute.value;
      ids.forEach((replacement, original) => {
        value = value.replaceAll(`url(#${original})`, `url(#${replacement})`);
        if (value === `#${original}`) value = `#${replacement}`;
      });
      if (attribute.name === "aria-labelledby" || attribute.name === "aria-describedby") {
        value = value
          .split(/\s+/)
          .map((id) => ids.get(id) || id)
          .join(" ");
      }
      if (value !== attribute.value) {
        element.setAttribute(attribute.name, value);
      }
    });
  });

  const idsBySpecificity = Array.from(ids).sort(([left], [right]) => right.length - left.length);
  clone.querySelectorAll<HTMLStyleElement>("style").forEach((style) => {
    let css = style.textContent || "";
    idsBySpecificity.forEach(([original, replacement]) => {
      const escaped = original.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const token = new RegExp(`#${escaped}(?![\\w-])`, "g");
      css = css.replace(token, () => `#${replacement}`);
    });
    style.textContent = css;
  });
  return clone;
}

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(Math.max(value, minimum), maximum);
}

function closestLink(target: EventTarget | null): Element | null {
  return target instanceof Element ? target.closest("a") : null;
}

function opensFragmentHere(link: Element): boolean {
  // The target property of an SVG link is not a string, so read the attribute.
  const target = (link.getAttribute("target") ?? "").toLowerCase();
  const staysHere =
    ["", "_self"].includes(target) ||
    (target === "_parent" && window === window.parent) ||
    (target === "_top" && window === window.top);
  if (!staysHere) return false;
  const href = link.getAttribute("href") ?? link.getAttribute("xlink:href");
  if (!href?.includes("#")) return false;
  try {
    const [destination] = new URL(href, document.baseURI).href.split("#");
    return destination === location.href.split("#")[0];
  } catch {
    return false;
  }
}

/** The part of one axis that something covers. */
interface Span {
  start: number;
  end: number;
}

/**
 * The pan along one axis that shows the beginning of a diagram. Positions are
 * relative to the diagram's center, and so is the span of its first node.
 */
function openingPan(length: number, first: Span | null, view: number, margin: number): number {
  const limit = (length - view) / 2 + margin;
  if (limit <= 0) return 0;
  if (!first) return -limit;
  const center = (first.start + first.end) / 2;
  const outerThird = length / 6;
  if (center <= -outerThird && first.end <= view / 2 - limit) return -limit;
  if (center >= outerThird && first.start >= limit - view / 2) return limit;
  return clamp(center, -limit, limit);
}

/** How far a view has to move to show a span, or its start when it is longer. */
function revealDistance(span: Span, view: Span): number {
  if (span.start < view.start || span.end - span.start > view.end - view.start) {
    return span.start - view.start;
  }
  return Math.max(span.end - view.end, 0);
}

const fitMargin = 24;
const minimumScale = 0.05;
const maximumScale = 8;
// Mermaid draws labels at 16 px, so these are text sizes of 9.6 px and 12 px.
// Between the two, a whole diagram beats a cropped one with larger text.
const readableFitScale = 0.6;
const openingScale = 0.75;
// Matches a phone in either orientation, and any other window as small as one.
const phoneMedia = matchMedia("(max-width: 479.98px), (max-height: 479.98px)");

function createMermaidViewer(): MermaidViewer | null {
  const dialog = document.createElement("dialog");
  if (typeof dialog.showModal !== "function") return null;

  dialog.id = "airplan-mermaid-dialog";
  dialog.className = "mermaid-dialog";
  dialog.setAttribute("data-airplan-mermaid-dialog", "");
  dialog.setAttribute("aria-labelledby", "airplan-mermaid-dialog-title");

  const shell = document.createElement("div");
  shell.className = "mermaid-dialog-shell";
  const header = document.createElement("header");
  header.className = "mermaid-dialog-header";
  const title = document.createElement("strong");
  title.id = "airplan-mermaid-dialog-title";
  title.textContent = "Mermaid diagram";
  header.appendChild(title);

  const toolbar = document.createElement("div");
  toolbar.className = "mermaid-toolbar";
  toolbar.setAttribute("role", "toolbar");
  toolbar.setAttribute("aria-label", "Diagram zoom controls");
  const zoomOut = createButton("Zoom out", "zoom-out", "&minus;");
  const zoomValue = document.createElement("output");
  zoomValue.className = "mermaid-zoom-value";
  zoomValue.setAttribute("data-airplan-mermaid-zoom-value", "");
  zoomValue.setAttribute("aria-live", "polite");
  zoomValue.textContent = "100%";
  const zoomIn = createButton("Zoom in", "zoom-in", "+");
  const fit = createButton("Fit diagram", "fit", "Fit");
  const closeButton = createButton("Close diagram viewer", "close", iconDiagramClose);
  toolbar.append(zoomOut, zoomValue, zoomIn, fit, closeButton);
  header.appendChild(toolbar);

  const canvas = document.createElement("div");
  canvas.className = "mermaid-canvas";
  canvas.setAttribute("data-airplan-mermaid-canvas", "");
  canvas.tabIndex = 0;
  canvas.setAttribute("role", "group");
  canvas.setAttribute(
    "aria-label",
    "Zoomable Mermaid diagram. Scroll, pinch, or use plus and minus to zoom. " +
      "Drag or use arrow keys to pan.",
  );
  const surface = document.createElement("div");
  surface.className = "mermaid-surface";
  surface.setAttribute("data-airplan-mermaid-surface", "");
  canvas.appendChild(surface);

  const help = document.createElement("p");
  help.className = "mermaid-help";
  for (const [input, text] of [
    ["hover", "Scroll or pinch to zoom · Drag to pan · 0 to fit"],
    ["touch", "Pinch to zoom · Drag to pan · Fit shows it all"],
  ]) {
    const line = document.createElement("span");
    line.className = `mermaid-help-${input}`;
    line.textContent = text;
    help.appendChild(line);
  }
  shell.append(header, canvas, help);
  dialog.appendChild(shell);
  document.body.appendChild(dialog);

  let sourceBlock: HTMLPreElement | null = null;
  let returnFocus: HTMLElement | null = null;
  let viewerSVG: SVGSVGElement | null = null;
  let geometry: SVGGeometry = { x: 0, y: 0, width: 1, height: 1 };
  let scale = 1;
  let panX = 0;
  let panY = 0;
  const activePointers = new Map<
    number,
    { type: string; x: number; y: number; startX: number; startY: number; moved: boolean }
  >();
  // False while a press on a link may still turn out to be a click. It keeps its
  // value after the last pointer lifts, for the click that follows.
  let panning = false;
  let pressBeganOnBackdrop = false;
  // The view that a resize applies again, until the reader moves the diagram.
  let automaticView: (() => void) | null = null;
  let pinchDistance = 0;
  let pinchMidpointX = 0;
  let pinchMidpointY = 0;

  function applyViewBox() {
    zoomValue.textContent = `${Math.round(scale * 100)}%`;
    surface.style.setProperty("--mermaid-scale", String(scale));
    if (!viewerSVG) return;
    const bounds = canvas.getBoundingClientRect();
    const viewWidth = Math.max(bounds.width, 1) / scale;
    const viewHeight = Math.max(bounds.height, 1) / scale;
    const centerX = geometry.x + geometry.width / 2 + panX;
    const centerY = geometry.y + geometry.height / 2 + panY;
    viewerSVG.setAttribute(
      "viewBox",
      [centerX - viewWidth / 2, centerY - viewHeight / 2, viewWidth, viewHeight].join(" "),
    );
  }

  function moveView() {
    automaticView = null;
    applyViewBox();
  }

  function fittedScale() {
    const bounds = canvas.getBoundingClientRect();
    return Math.min(
      Math.max(bounds.width - 2 * fitMargin, 1) / geometry.width,
      Math.max(bounds.height - 2 * fitMargin, 1) / geometry.height,
      1,
    );
  }

  function clampScale(value: number) {
    // Fit goes below the usual minimum for a very large diagram. The current
    // scale counts too: a resize can leave it below the new fit.
    return clamp(value, Math.min(minimumScale, fittedScale(), scale), maximumScale);
  }

  function fitDiagram() {
    automaticView = fitDiagram;
    scale = fittedScale();
    panX = 0;
    panY = 0;
    applyViewBox();
  }

  function showOpeningView() {
    fitDiagram();
    automaticView = showOpeningView;
    if (scale >= readableFitScale || !phoneMedia.matches) return;
    const { left, top, width, height } = canvas.getBoundingClientRect();
    const box = viewerSVG?.querySelector(".node, .mindmap-node")?.getBoundingClientRect();
    const first = box && box.width > 0 && box.height > 0 ? box : null;
    // The fitted view centers the diagram on the canvas.
    const span = (from: number, to: number, center: number): Span => ({
      start: (from - center) / scale,
      end: (to - center) / scale,
    });
    const firstX = first && span(first.left, first.right, left + width / 2);
    const firstY = first && span(first.top, first.bottom, top + height / 2);
    scale = openingScale;
    const margin = fitMargin / scale;
    panX = openingPan(geometry.width, firstX, width / scale, margin);
    panY = openingPan(geometry.height, firstY, height / scale, margin);
    applyViewBox();
  }

  function setZoomBetweenPoints(
    nextScale: number,
    fromClientX: number,
    fromClientY: number,
    toClientX: number,
    toClientY: number,
  ) {
    const clamped = clampScale(nextScale);
    if (clamped === scale && fromClientX === toClientX && fromClientY === toClientY) return;
    const bounds = canvas.getBoundingClientRect();
    const centerX = bounds.left + bounds.width / 2;
    const centerY = bounds.top + bounds.height / 2;
    panX += (fromClientX - centerX) / scale - (toClientX - centerX) / clamped;
    panY += (fromClientY - centerY) / scale - (toClientY - centerY) / clamped;
    scale = clamped;
    moveView();
  }

  function setZoom(nextScale: number, clientX?: number, clientY?: number) {
    if (clientX !== undefined && clientY !== undefined) {
      setZoomBetweenPoints(nextScale, clientX, clientY, clientX, clientY);
      return;
    }
    const clamped = clampScale(nextScale);
    if (clamped === scale) return;
    scale = clamped;
    moveView();
  }

  function beginPinch() {
    const [first, second] = Array.from(activePointers.values());
    if (!first || !second) {
      pinchDistance = 0;
      return;
    }
    pinchDistance = Math.hypot(second.x - first.x, second.y - first.y);
    pinchMidpointX = (first.x + second.x) / 2;
    pinchMidpointY = (first.y + second.y) / 2;
  }

  function beginPanning() {
    panning = true;
    canvas.classList.add("mermaid-canvas-panning");
    for (const pointerId of activePointers.keys()) {
      try {
        canvas.setPointerCapture(pointerId);
      } catch {}
    }
  }

  function endGesture() {
    activePointers.clear();
    pinchDistance = 0;
    canvas.classList.remove("mermaid-canvas-panning");
  }

  function showSVG(svg: SVGSVGElement, reset: boolean) {
    const clone = cloneMermaidSVG(svg);
    viewerSVG = clone;
    geometry = readSVGGeometry(svg);
    clone.style.width = "100%";
    clone.style.height = "100%";
    clone.style.maxWidth = "none";
    clone.style.maxHeight = "none";
    const linkIndex = Array.from(surface.querySelectorAll("a")).findIndex(
      (link) => link === document.activeElement,
    );
    const view = { automaticView, panX, panY };
    surface.replaceChildren(clone);
    applyMotionPreference(clone);
    if (linkIndex >= 0) (clone.querySelectorAll("a")[linkIndex] ?? canvas).focus();
    // Focusing a link can pan to it, but new colors must not move the diagram.
    ({ automaticView, panX, panY } = view);
    if (reset) fitDiagram();
    else applyViewBox();
  }

  function resizeView() {
    if (dialog.open) (automaticView ?? applyViewBox)();
  }
  if (typeof ResizeObserver === "function") {
    new ResizeObserver(resizeView).observe(canvas);
  } else {
    window.addEventListener("resize", resizeView);
  }

  function closeViewer() {
    if (!dialog.open) return;
    // Page scrolling returns first, because a link that closes the viewer is
    // about to scroll the page.
    document.body.classList.remove("mermaid-dialog-open");
    dialog.close();
  }

  function openViewer(
    block: HTMLPreElement,
    trigger: HTMLButtonElement,
    pointerInitiated: boolean,
  ) {
    const svg = block.querySelector<SVGSVGElement>("svg");
    if (!svg) return;
    sourceBlock = block;
    returnFocus = trigger;
    showSVG(svg, false);
    dialog.showModal();
    document.body.classList.add("mermaid-dialog-open");
    showOpeningView();
    canvas.classList.toggle("mermaid-canvas-pointer-focus", pointerInitiated);
    canvas.focus();
  }

  zoomOut.addEventListener("click", () => setZoom(scale / 1.25));
  zoomIn.addEventListener("click", () => setZoom(scale * 1.25));
  fit.addEventListener("click", fitDiagram);
  closeButton.addEventListener("click", closeViewer);
  dialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    closeViewer();
  });
  dialog.addEventListener("pointerdown", (event) => {
    pressBeganOnBackdrop = event.target === dialog;
  });
  dialog.addEventListener("click", (event) => {
    // A press inside that ends outside also clicks the dialog.
    if (event.target === dialog && pressBeganOnBackdrop) closeViewer();
  });
  dialog.addEventListener("close", () => {
    document.body.classList.remove("mermaid-dialog-open");
    endGesture();
    canvas.classList.remove("mermaid-canvas-pointer-focus");
    const target = returnFocus;
    sourceBlock = null;
    returnFocus = null;
    if (target?.isConnected) {
      setTimeout(() => target.focus(), 0);
    }
  });
  dialog.addEventListener("keydown", (event) => {
    canvas.classList.remove("mermaid-canvas-pointer-focus");
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === "+" || event.key === "=") {
      event.preventDefault();
      setZoom(scale * 1.25);
      return;
    }
    if (event.key === "-") {
      event.preventDefault();
      setZoom(scale / 1.25);
      return;
    }
    if (event.key === "0") {
      event.preventDefault();
      fitDiagram();
      return;
    }
    if (!(event.target instanceof Node && canvas.contains(event.target))) return;
    const panStep = event.shiftKey ? 120 : 40;
    const direction = {
      ArrowLeft: [-panStep, 0],
      ArrowRight: [panStep, 0],
      ArrowUp: [0, -panStep],
      ArrowDown: [0, panStep],
    }[event.key];
    if (!direction) return;
    event.preventDefault();
    panX += direction[0] / scale;
    panY += direction[1] / scale;
    moveView();
  });
  canvas.addEventListener(
    "wheel",
    (event) => {
      event.preventDefault();
      const deltaMultiplier =
        event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? canvas.clientHeight : 1;
      const delta = clamp(event.deltaY * deltaMultiplier, -500, 500);
      setZoom(scale * Math.exp(-delta * 0.001), event.clientX, event.clientY);
    },
    { passive: false },
  );
  canvas.addEventListener("focusin", (event) => {
    const link = closestLink(event.target);
    if (!link?.matches(":focus-visible")) return;
    const bounds = canvas.getBoundingClientRect();
    const target = link.getBoundingClientRect();
    // Leaves room for the focus ring.
    const inset = 16;
    const moveX = revealDistance(
      { start: target.left, end: target.right },
      { start: bounds.left + inset, end: bounds.right - inset },
    );
    const moveY = revealDistance(
      { start: target.top, end: target.bottom },
      { start: bounds.top + inset, end: bounds.bottom - inset },
    );
    if (moveX === 0 && moveY === 0) return;
    panX += moveX / scale;
    panY += moveY / scale;
    moveView();
  });
  canvas.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    const { pointerType: type, clientX: x, clientY: y } = event;
    // A primary pointer is the first of its type to go down, so any other of
    // that type was released unseen.
    if (event.isPrimary) {
      for (const [pointerId, pointer] of activePointers) {
        if (pointer.type === type) releasePointer({ pointerId });
      }
    }
    if (activePointers.size >= 2) return;
    if (activePointers.size === 0) panning = false;
    activePointers.set(event.pointerId, { type, x, y, startX: x, startY: y, moved: false });
    canvas.classList.add("mermaid-canvas-pointer-focus");
    // A captured pointer clicks the canvas instead of the link under it.
    if (activePointers.size === 2 || !closestLink(event.target)) beginPanning();
    if (activePointers.size === 2) beginPinch();
  });
  // On the window, because a press on a link is not captured: it can end outside
  // the canvas, or on a link that a theme change has replaced.
  window.addEventListener("pointermove", (event) => {
    const pointer = activePointers.get(event.pointerId);
    if (!pointer) return;
    // A menu or another window can swallow the release of a button.
    if (event.pointerType !== "touch" && !(event.buttons & 1)) {
      releasePointer(event);
      return;
    }
    const slop = event.pointerType === "mouse" ? 4 : 10;
    const { clientX: x, clientY: y } = event;
    const { startX, startY } = pointer;
    pointer.moved ||= Math.hypot(x - startX, y - startY) > slop;
    // The first pan makes up for the moves that could still have been a click.
    const deltaX = x - (panning ? pointer.x : startX);
    const deltaY = y - (panning ? pointer.y : startY);
    pointer.x = x;
    pointer.y = y;
    if (!panning && !pointer.moved) return;
    if (activePointers.size === 1) {
      if (!panning) beginPanning();
      // A press that trembles does not count as moving the diagram.
      if (pointer.moved) automaticView = null;
      panX -= deltaX / scale;
      panY -= deltaY / scale;
      applyViewBox();
      return;
    }
    const [first, second] = Array.from(activePointers.values());
    if (!first || !second) return;
    const nextDistance = Math.hypot(second.x - first.x, second.y - first.y);
    const nextMidpointX = (first.x + second.x) / 2;
    const nextMidpointY = (first.y + second.y) / 2;
    if (pinchDistance > 0 && nextDistance > 0) {
      setZoomBetweenPoints(
        scale * (nextDistance / pinchDistance),
        pinchMidpointX,
        pinchMidpointY,
        nextMidpointX,
        nextMidpointY,
      );
    }
    pinchDistance = nextDistance;
    pinchMidpointX = nextMidpointX;
    pinchMidpointY = nextMidpointY;
  });
  function releasePointer({ pointerId }: Pick<PointerEvent, "pointerId">) {
    if (!activePointers.delete(pointerId)) return;
    try {
      canvas.releasePointerCapture(pointerId);
    } catch {}
    if (activePointers.size === 0) endGesture();
  }
  window.addEventListener("pointerup", releasePointer);
  window.addEventListener("pointercancel", releasePointer);
  // Another window can take the release, and the next input may not be a move.
  window.addEventListener("blur", () => {
    // The button can also still be down, and its release must not open a link.
    if (activePointers.size > 0) panning = true;
    endGesture();
  });
  // Native dragging of a link would cancel the pointer.
  canvas.addEventListener("dragstart", (event) => event.preventDefault());
  canvas.addEventListener(
    "click",
    (event) => {
      // The detail of a keyboard click is 0.
      if (panning && event.detail > 0) event.preventDefault();
    },
    { capture: true },
  );
  canvas.addEventListener("click", (event) => {
    if (event.defaultPrevented) return;
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const link = closestLink(event.target);
    if (!link || !opensFragmentHere(link)) return;
    // Focusing the opener would scroll the page back from the link's target.
    returnFocus = null;
    closeViewer();
  });

  return {
    enhance(block: HTMLPreElement) {
      const svg = block.querySelector<SVGSVGElement>("svg");
      if (!svg) return;
      let trigger = block.querySelector<HTMLButtonElement>(":scope > [data-airplan-mermaid-open]");
      if (!trigger) {
        trigger = createButton("Open diagram viewer", "open", iconDiagramOpen);
        trigger.classList.add("mermaid-open");
        trigger.setAttribute("aria-haspopup", "dialog");
        trigger.setAttribute("aria-controls", dialog.id);
        const activeTrigger = trigger;
        trigger.addEventListener("click", (event) =>
          openViewer(block, activeTrigger, event.detail > 0),
        );
        block.appendChild(trigger);
      }
      // The dialog is hidden in print, where its links cannot take focus. The
      // screen theme that follows brings it up to date.
      if (sourceBlock === block && dialog.open && !printActive) {
        returnFocus = trigger;
        showSVG(svg, false);
      }
    },
    release(block: HTMLPreElement) {
      if (sourceBlock !== block || !dialog.open) return;
      // The opener goes away with the drawing, so focus returns to the block.
      block.tabIndex = -1;
      block.addEventListener("blur", () => block.removeAttribute("tabindex"), { once: true });
      returnFocus = block;
      closeViewer();
    },
  };
}

try {
  if (!catalog || !mermaidCatalog) throw new Error("theme catalog is unavailable");
  const palettes = mermaidCatalog;
  // Mermaid 13 starts its own run() before initialize() can turn that off when
  // the module arrives after the document has loaded. It skips marked blocks.
  for (const diagram of diagrams) diagram.setAttribute("data-processed", "true");
  const { default: mermaid, createMermaid } = (await import(mermaidModuleURL)) as MermaidModule;
  let queue = Promise.resolve();
  const preparations = new Map<string, Promise<void>>();

  function themePrepared(key: string): boolean {
    return variants.every((cache, index) => cache.has(key) || failedVariants[index].has(key));
  }

  function renderTheme(themeID: string, key = themeID): Promise<void> {
    if (themePrepared(key)) return Promise.resolve();
    const existing = preparations.get(key);
    if (existing) return existing;
    const variables = key === printThemeKey ? palettes.print : palettes.themes[themeID];
    if (!variables) return Promise.resolve();
    const task = queue.then(async () => {
      if (themePrepared(key)) return;
      const pageWidth = document.body.clientWidth;
      try {
        mermaid.initialize({
          startOnLoad: false,
          securityLevel: "strict",
          // Without this, a failed render leaves Mermaid's error graphic in
          // a temporary container appended to body.
          suppressErrorRendering: true,
          // Mermaid merges this list with its own secure keys.
          secure: ["theme", "themeVariables", "themeCSS", "darkMode"],
          theme: "base",
          themeVariables: variables,
          // Before Mermaid 13, kanban column titles use textColor, which can be
          // unreadable on a dark theme's section colors. Mermaid 13 picks a
          // readable title color itself and has no themeCSS.
          ...(!createMermaid && typeof variables.cScaleLabel0 === "string"
            ? {
                themeCSS: `[class*="section-"] .cluster-label span { color: ${variables.cScaleLabel0}; }`,
              }
            : {}),
          // Our palettes target the classic look. Mermaid 13 always draws it and
          // ignores this value, but documents can keep a stored mermaid_url for
          // Mermaid 12, which defaults to neo. Layout stays Mermaid's
          // per-diagram default, so mindmaps keep theirs.
          look: "classic",
          // Mermaid 13 draws HTML labels only when asked. Earlier releases
          // ignore this key, so their output does not change.
          html: { labels: true },
          // Mermaid 13 lays a Gantt chart out 1200 px wide on every screen, so
          // its text would shrink with the chart on a narrow one. Earlier
          // releases read this key too, but fit the chart to the page without it.
          ...(createMermaid && pageWidth > 0 && pageWidth < 1200
            ? { gantt: { useWidth: pageWidth } }
            : {}),
          // Mermaid 13 keeps only the first three by default. These are the
          // schemes that earlier releases kept under strict security.
          linkSchemes: [
            "http",
            "https",
            "mailto",
            "ftp",
            "ftps",
            "tel",
            "callto",
            "sms",
            "cid",
            "xmpp",
            "matrix",
          ],
        });
      } catch (error) {
        diagrams.forEach((_diagram, index) => recordFailure(index, key));
        console.warn(`airplan: Mermaid ${themeID} initialization failed`, error);
        return;
      }
      for (const [index, source] of sources.entries()) {
        if (variants[index].has(key) || failedVariants[index].has(key)) continue;
        try {
          const rendered = await mermaid.render(
            `airplan-mermaid-${key.replace(/[^a-z0-9-]/g, "-")}-${index}`,
            source,
          );
          variants[index].set(key, rendered);
          // The browser drops scroll anchoring for a block whose box changes in
          // the same step as its content, so style it before showVariant runs.
          const { classList } = diagrams[index];
          if (!classList.contains("mermaid-failed")) classList.add("mermaid-rendered");
          if (!viewer) viewer = createMermaidViewer();
        } catch (error) {
          recordFailure(index, key);
          console.warn(`airplan: Mermaid ${themeID} diagram ${index + 1} rendering failed`, error);
        }
      }
    });
    queue = task.catch(() => {});
    preparations.set(key, task);
    void task.then(
      () => preparations.delete(key),
      () => preparations.delete(key),
    );
    return task;
  }

  async function requestTheme(themeID: string, show = true): Promise<void> {
    const request = show ? requestGuard.next() : 0;
    await renderTheme(themeID);
    if (show && requestGuard.isCurrent(request) && visibleTheme === themeID && !printActive) {
      showScreenTheme();
    }
  }
  prepareTheme = requestTheme;

  const state = window.__airplanThemeState;
  const startup = new Set([
    state?.lightTheme ?? catalog.defaultLight,
    state?.darkTheme ?? catalog.defaultDark,
  ]);
  for (const themeID of startup) await renderTheme(themeID);
  await preparations.get("github-light");
  if (palettes.themes["github-light"] && themePrepared("github-light")) {
    variants.forEach((cache, index) => {
      const rendered = cache.get("github-light");
      if (rendered) cache.set(printThemeKey, rendered);
      if (failedVariants[index].has("github-light")) failedVariants[index].add(printThemeKey);
    });
  } else {
    await renderTheme("github-light", printThemeKey);
  }
  for (const themeID of pendingThemes) await renderTheme(themeID);
  pendingThemes.clear();
  await renderTheme(visibleTheme);
  if (printActive) showPrintTheme();
  else showScreenTheme();
} catch (error) {
  diagrams.forEach((_diagram, index) => showSource(index));
  console.warn("airplan: Mermaid rendering failed", error);
}
