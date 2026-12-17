// Wide-layout Pages rail scroll memory (SPEC.md §3, "Managed page links and navigation").
//
// Bundle URLs are capabilities and every bundle on an origin shares
// sessionStorage, so the stored value names its bundle only by a one-way hash
// of the entry URL. It never contains a URL or directory name.

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface RailGeometry {
  /** Saved list scroll offset, or null when there is none. */
  saved: number | null;
  /** Current entry's top edge in list-content coordinates. */
  entryTop: number;
  /** Current entry's bottom edge in list-content coordinates. */
  entryBottom: number;
  /** Previous page link's top edge, absent on the first page. */
  previousTop?: number;
  /** Next page link's bottom edge, absent on the last page. */
  nextBottom?: number;
  clientHeight: number;
  maxScroll: number;
}

export const pagesRailKey = "airplan-pages-rail";

const visibilityTolerance = 1;

// Keeps the saved offset while the entry and the page links before and after
// it are fully visible, so following a nearby page leaves the list still.
// Otherwise it centers that span, which keeps both neighbors in view even when
// directory labels widen the gap on one side. Clamping means a span at either
// end of the list rests against that end; centering then clamps to the same
// offset, so the list stays put there.
export function railScrollTarget(geometry: RailGeometry): number {
  const maxScroll = Math.max(0, geometry.maxScroll);
  const clamp = (value: number) => Math.min(Math.max(value, 0), maxScroll);
  const base = geometry.saved === null ? 0 : clamp(geometry.saved);
  const spanTop = geometry.previousTop ?? geometry.entryTop;
  const spanBottom = geometry.nextBottom ?? geometry.entryBottom;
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
  // Page links in list order match the footer's previous and next pages;
  // directory labels are not links.
  const links = Array.from(rail.querySelectorAll<HTMLElement>(".pages-page > a"));
  const index = links.indexOf(entry);
  const previous: HTMLElement | undefined = index > 0 ? links[index - 1] : undefined;
  const next: HTMLElement | undefined = index >= 0 ? links[index + 1] : undefined;

  let storage: StorageLike | undefined;
  try {
    storage = window.sessionStorage;
  } catch {}

  // Narrow layouts, Bundle history, and print hide the rail or stop it from
  // scrolling on its own; it is neither restored nor saved then.
  function eligible(): boolean {
    if (rail.clientHeight <= 0) return false;
    const overflow = getComputedStyle(rail).overflowY;
    return overflow === "auto" || overflow === "scroll";
  }

  function restore(): void {
    const listRect = rail.getBoundingClientRect();
    const entryRect = entry.getBoundingClientRect();
    const previousRect = previous?.getBoundingClientRect();
    const nextRect = next?.getBoundingClientRect();
    const origin = listRect.top + rail.clientTop - rail.scrollTop;
    const top = railScrollTarget({
      saved: loadRailOffset(storage, railBundle),
      entryTop: entryRect.top - origin,
      entryBottom: entryRect.bottom - origin,
      previousTop: previousRect && previousRect.top - origin,
      nextBottom: nextRect && nextRect.bottom - origin,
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
