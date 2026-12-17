// Wide-layout Pages rail scroll memory (SPEC.md §3, "Managed page links and navigation").
//
// Bundle URLs are capabilities and every bundle on an origin shares
// sessionStorage, so the stored value names its bundle only by a one-way hash
// of the entry URL. It never contains a URL or directory name.

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface RailBox {
  top: number;
  bottom: number;
}

export interface RailGeometry {
  /** Saved list scroll offset, or null when there is none. */
  saved: number | null;
  /** Current entry's top edge in list-content coordinates. */
  entryTop: number;
  /** Current entry's bottom edge in list-content coordinates. */
  entryBottom: number;
  /**
   * Rail links for the pages the footer Previous and Next links open, in
   * list-content coordinates. Either can sit above or below the entry, and a
   * page without one contributes nothing.
   */
  neighbors: readonly RailBox[];
  clientHeight: number;
  maxScroll: number;
}

export const pagesRailKey = "airplan-pages-rail";

const visibilityTolerance = 1;

// Keeps the saved offset while the entry and the links to its previous and
// next pages are fully visible, so following a nearby page leaves the list
// still. Otherwise it centers the span from the highest of them to the lowest,
// which keeps both neighbors in view even when directory labels or grouping
// put one further away. Clamping means a span at either end of the list rests
// against that end; centering then clamps to the same offset, so the list
// stays put there.
export function railScrollTarget(geometry: RailGeometry): number {
  const maxScroll = Math.max(0, geometry.maxScroll);
  const clamp = (value: number) => Math.min(Math.max(value, 0), maxScroll);
  const base = geometry.saved === null ? 0 : clamp(geometry.saved);
  let spanTop = geometry.entryTop;
  let spanBottom = geometry.entryBottom;
  for (const neighbor of geometry.neighbors) {
    spanTop = Math.min(spanTop, neighbor.top);
    spanBottom = Math.max(spanBottom, neighbor.bottom);
  }
  const spanHeight = spanBottom - spanTop;
  if (spanHeight <= geometry.clientHeight) {
    if (
      spanTop >= base - visibilityTolerance &&
      spanBottom <= base + geometry.clientHeight + visibilityTolerance
    ) {
      return base;
    }
    return clamp(spanTop + spanHeight / 2 - geometry.clientHeight / 2);
  }
  return entryScrollTarget(geometry, base, clamp);
}

// The fallback when the neighbors cannot fit: keeps the base while the entry
// has room around it, one entry height shrunk to what the view can spare.
function entryScrollTarget(
  geometry: RailGeometry,
  base: number,
  clamp: (value: number) => number,
): number {
  const entryHeight = geometry.entryBottom - geometry.entryTop;
  const room = Math.min(entryHeight, Math.max(0, (geometry.clientHeight - entryHeight) / 2));
  if (
    geometry.entryTop >= base + room - visibilityTolerance &&
    geometry.entryBottom <= base + geometry.clientHeight - room + visibilityTolerance
  ) {
    return base;
  }
  if (entryHeight > geometry.clientHeight) return clamp(geometry.entryTop);
  return clamp(geometry.entryTop + entryHeight / 2 - geometry.clientHeight / 2);
}

// cyrb53: a fast, synchronous, non-cryptographic 53-bit string hash. It works
// without crypto.subtle, which insecure origins and file:// pages lack.
function cyrb53(value: string): number {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    h1 = Math.imul(h1 ^ code, 2654435761);
    h2 = Math.imul(h2 ^ code, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507);
  h1 ^= Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507);
  h2 ^= Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return 4294967296 * (2097151 & h2) + (h1 >>> 0);
}

/**
 * Returns the stored identity of the bundle whose entry page is `entrypoint`,
 * resolved against `base`, or null when it does not form a URL.
 */
export function bundleId(entrypoint: string, base: string): string | null {
  let url: URL;
  try {
    url = new URL(entrypoint, base);
  } catch {
    return null;
  }
  url.hash = "";
  url.search = "";
  return cyrb53(url.href).toString(36);
}

export function loadRailOffset(storage: StorageLike | undefined, bundle: string): number | null {
  let raw: string | null;
  try {
    raw = storage?.getItem(pagesRailKey) ?? null;
  } catch {
    return null;
  }
  if (raw === null) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof parsed !== "object" || parsed === null) return null;
  const { bundle: stored, top } = parsed as { bundle?: unknown; top?: unknown };
  if (stored !== bundle) return null;
  if (typeof top !== "number" || !Number.isFinite(top) || top < 0) return null;
  return top;
}

export function saveRailOffset(
  storage: StorageLike | undefined,
  bundle: string,
  top: number,
): void {
  if (!Number.isFinite(top) || top < 0) return;
  try {
    storage?.setItem(pagesRailKey, JSON.stringify({ bundle, top }));
  } catch {}
}

/**
 * Reveals the current page in the wide Pages rail and keeps the rail's scroll
 * offset across page navigations within a tab. It never moves the document
 * scroll position, focus, or location.
 */
export function initPagesRail(d: Document): void {
  const nav = d.querySelector<HTMLElement>(".page-shell > nav.pages-nav#pages");
  const list = nav?.querySelector<HTMLElement>(".pages-list");
  const current = list?.querySelector<HTMLElement>('a[aria-current="page"]');
  const entrypoint = nav?.dataset.airplanEntrypoint;
  if (!list || !current || !entrypoint) return;
  const bundle = bundleId(entrypoint, window.location.href);
  if (bundle === null) return;
  const rail: HTMLElement = list;
  const entry: HTMLElement = current;
  const railBundle: string = bundle;
  // The list groups pages under their directories while the footer follows
  // declaration order, so the neighbors are the rail links that open the same
  // pages as the footer's Previous and Next links, not the adjacent items.
  // The generated footer is the last child of #rendered; authored Markdown
  // before it may reuse the same class names.
  const links = Array.from(rail.querySelectorAll<HTMLAnchorElement>(".pages-page > a"));
  const neighbors: HTMLElement[] = [];
  for (const direction of ["previous", "next"]) {
    const footer = d.querySelector<HTMLAnchorElement>(
      `#rendered > nav.page-sequence:last-child > a.page-sequence-${direction}[href]`,
    );
    const link = footer && links.find((candidate) => candidate.href === footer.href);
    if (link && link !== entry) neighbors.push(link);
  }

  let storage: StorageLike | undefined;
  try {
    storage = window.sessionStorage;
  } catch {}

  // Narrow layouts, Bundle history, and print hide the rail or stop it from
  // scrolling on its own, and a short list fits without scrolling; it is
  // neither restored nor saved then, so a fitting list keeps the saved offset.
  function eligible(): boolean {
    if (rail.clientHeight <= 0 || rail.scrollHeight <= rail.clientHeight) return false;
    const overflow = getComputedStyle(rail).overflowY;
    return overflow === "auto" || overflow === "scroll";
  }

  function restore(): void {
    const listRect = rail.getBoundingClientRect();
    const entryRect = entry.getBoundingClientRect();
    const neighborRects = neighbors.map((link) => link.getBoundingClientRect());
    const origin = listRect.top + rail.clientTop - rail.scrollTop;
    const top = railScrollTarget({
      saved: loadRailOffset(storage, railBundle),
      entryTop: entryRect.top - origin,
      entryBottom: entryRect.bottom - origin,
      neighbors: neighborRects.map((rect) => ({
        top: rect.top - origin,
        bottom: rect.bottom - origin,
      })),
      clientHeight: rail.clientHeight,
      maxScroll: rail.scrollHeight - rail.clientHeight,
    });
    if (Math.abs(top - rail.scrollTop) >= 0.5) {
      rail.scrollTo({ top, behavior: "instant" });
    }
  }

  function save(): void {
    if (eligible()) saveRailOffset(storage, railBundle, rail.scrollTop);
  }

  let wasEligible = eligible();
  if (wasEligible) restore();

  if (typeof ResizeObserver === "function") {
    new ResizeObserver(function () {
      const now = eligible();
      if (now && !wasEligible) restore();
      wasEligible = now;
    }).observe(rail);
  }

  let savePending = false;
  rail.addEventListener(
    "scroll",
    function () {
      if (savePending) return;
      savePending = true;
      window.requestAnimationFrame(function () {
        savePending = false;
        save();
      });
    },
    { passive: true },
  );
  // A navigation can start before the coalesced write runs.
  window.addEventListener("pagehide", save);
}
