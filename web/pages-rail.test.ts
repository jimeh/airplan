import { describe, expect, test } from "bun:test";

import {
  bundleId,
  loadRailOffset,
  pagesRailKey,
  railScrollTarget,
  saveRailOffset,
  type RailBox,
  type RailGeometry,
  type StorageLike,
} from "./src/pages-rail.ts";

class MemoryStorage implements StorageLike {
  values = new Map<string, string>();
  getItem(key: string) {
    return this.values.get(key) ?? null;
  }
  setItem(key: string, value: string) {
    this.values.set(key, value);
  }
}

type GeometryOverrides = Partial<RailGeometry> & {
  entryTop: number;
  /** Top of a 20px previous page link above the entry. */
  previousTop?: number;
  /** Bottom of a 20px next page link below the entry. */
  nextBottom?: number;
};

// A 1000px list showing 200px at a time, with 20px entries. By default the
// previous and next page links sit directly above and below the entry, so
// centering the entry puts its top 90px into the view. Pass `undefined` for
// `previousTop` or `nextBottom` to model the first or last page, or give
// `neighbors` to place the links anywhere.
function geometry(overrides: GeometryOverrides): RailGeometry {
  const { previousTop, nextBottom, ...rest } = overrides;
  const entryBottom = rest.entryBottom ?? rest.entryTop + 20;
  const neighbors: RailBox[] = [];
  const previous = "previousTop" in overrides ? previousTop : rest.entryTop - 20;
  const next = "nextBottom" in overrides ? nextBottom : entryBottom + 20;
  if (previous !== undefined) neighbors.push({ top: previous, bottom: previous + 20 });
  if (next !== undefined) neighbors.push({ top: next - 20, bottom: next });
  return {
    saved: null,
    entryBottom,
    neighbors,
    clientHeight: 200,
    maxScroll: 800,
    ...rest,
  };
}

const entry = "https://plans.example/aaaaaaaaaaaaaaaaaaaaaaaaaa/index.html";

describe("Pages rail scroll target", () => {
  const cases: Array<[string, GeometryOverrides, number]> = [
    ["first visit keeps the top when the entry has room", { entryTop: 40 }, 0],
    ["first visit leaves the first entry at the top", { entryTop: 0, previousTop: undefined }, 0],
    ["first visit centers a late entry", { entryTop: 500 }, 410],
    ["first visit centers a fractional entry", { entryTop: 500.25 }, 410.25],
    ["restore keeps an offset with room around the entry", { saved: 300, entryTop: 400 }, 300],
    ["restore keeps a fractional offset", { saved: 300.5, entryTop: 400 }, 300.5],
    ["restore centers an entry flush with the top edge", { saved: 300, entryTop: 305 }, 215],
    ["restore centers an entry flush with the bottom edge", { saved: 300, entryTop: 475 }, 385],
    ["tolerates one pixel less room above", { saved: 300, entryTop: 319 }, 300],
    ["centers with two pixels less room above", { saved: 300, entryTop: 318 }, 228],
    ["tolerates one pixel less room below", { saved: 300, entryTop: 461 }, 300],
    ["centers with two pixels less room below", { saved: 300, entryTop: 462 }, 372],
    ["centers an entry above the saved view", { saved: 600, entryTop: 100 }, 10],
    ["centers an entry below the saved view", { saved: 0, entryTop: 700 }, 610],
    [
      "clamps centering near the start of the list",
      { saved: 50, entryTop: 0, previousTop: undefined },
      0,
    ],
    [
      "keeps the end offset for the last entry",
      { saved: 800, entryTop: 980, nextBottom: undefined },
      800,
    ],
    [
      "clamps centering at the end of the list",
      { saved: 300, entryTop: 980, nextBottom: undefined },
      800,
    ],
    ["clamps a saved offset past the end", { saved: 5000, entryTop: 900 }, 800],
    ["clamps a negative saved offset", { saved: -20, entryTop: 40 }, 0],
    ["ignores a negative scroll range", { saved: 30, entryTop: 10, maxScroll: -5 }, 0],
    [
      "shrinks room in a short list",
      { saved: 100, entryTop: 104, clientHeight: 30, maxScroll: 970 },
      100,
    ],
    [
      "centers in a short list without enough room",
      { saved: 100, entryTop: 102, clientHeight: 30, maxScroll: 970 },
      97,
    ],
    [
      "needs no room when the list fits only the entry",
      { saved: 100, entryTop: 100, clientHeight: 20, maxScroll: 980 },
      100,
    ],
    [
      "reveals an entry hidden in a list that fits only it",
      { saved: 90, entryTop: 100, clientHeight: 20, maxScroll: 980 },
      100,
    ],
    [
      "aligns the top of an entry taller than the view",
      { saved: 0, entryTop: 100, entryBottom: 400 },
      100,
    ],
    // Directory labels between page links widen the gap on one side.
    [
      "first visit centers the span when labels sit above the entry",
      { entryTop: 500, previousTop: 400 },
      370,
    ],
    [
      "restore centers when the previous page is hidden above",
      { saved: 410, entryTop: 500, previousTop: 400 },
      370,
    ],
    [
      "restore keeps an offset showing a widened gap above",
      { saved: 380, entryTop: 500, previousTop: 400 },
      380,
    ],
    [
      "restore centers when the next page is hidden below",
      { saved: 300, entryTop: 400, nextBottom: 520 },
      350,
    ],
    [
      "restore keeps an offset showing a widened gap below",
      { saved: 340, entryTop: 400, nextBottom: 520 },
      340,
    ],
    [
      "tolerates the next page one pixel past the bottom edge",
      { saved: 300, entryTop: 400, nextBottom: 501 },
      300,
    ],
    [
      "centers when a row gap puts the next page past the tolerance",
      { saved: 240, entryTop: 400, previousTop: 378.5, nextBottom: 441.5 },
      310,
    ],
    [
      "tolerates the previous page one pixel above the top edge",
      { saved: 300, entryTop: 400, previousTop: 299 },
      300,
    ],
    [
      "centers when the previous page is two pixels above the top edge",
      { saved: 300, entryTop: 400, previousTop: 298 },
      269,
    ],
    [
      "keeps the top for the first page above a directory label",
      { saved: 0, entryTop: 0, previousTop: undefined, nextBottom: 120 },
      0,
    ],
    [
      "clamps centering for the first page above a directory label",
      { saved: 50, entryTop: 0, previousTop: undefined, nextBottom: 120 },
      0,
    ],
    [
      "centers the last page below a directory label",
      { saved: 600, entryTop: 980, previousTop: 860, nextBottom: undefined },
      800,
    ],
    [
      "keeps an offset when the span exactly fills the view",
      { saved: 300, entryTop: 400, previousTop: 300, nextBottom: 500 },
      300,
    ],
    [
      "falls back to the entry room when the span does not fit",
      { saved: 0, entryTop: 400, previousTop: 300, nextBottom: 520, clientHeight: 100 },
      360,
    ],
    [
      "keeps an offset with entry room when the span does not fit",
      { saved: 370, entryTop: 400, previousTop: 300, nextBottom: 520, clientHeight: 100 },
      370,
    ],
    // Directory grouping can put the footer's previous and next pages on the
    // same side of the entry, or anywhere in the list.
    [
      "centers the span when both neighbors sit above the entry",
      {
        saved: 400,
        entryTop: 500,
        neighbors: [
          { top: 360, bottom: 380 },
          { top: 420, bottom: 440 },
        ],
      },
      340,
    ],
    [
      "keeps an offset showing both neighbors above the entry",
      {
        saved: 340,
        entryTop: 500,
        neighbors: [
          { top: 420, bottom: 440 },
          { top: 360, bottom: 380 },
        ],
      },
      340,
    ],
    [
      "centers the span when both neighbors sit below the entry",
      {
        saved: 300,
        entryTop: 400,
        neighbors: [
          { top: 500, bottom: 520 },
          { top: 560, bottom: 580 },
        ],
      },
      390,
    ],
    [
      "centers the span when the next page sits far above and the previous below",
      {
        saved: 400,
        entryTop: 480,
        neighbors: [
          { top: 520, bottom: 540 },
          { top: 360, bottom: 380 },
        ],
      },
      350,
    ],
    [
      "keeps an offset with entry room when neighbors far below cannot fit",
      {
        saved: 300,
        entryTop: 400,
        neighbors: [
          { top: 420, bottom: 440 },
          { top: 700, bottom: 720 },
        ],
      },
      300,
    ],
    [
      "centers the entry when neighbors far below cannot fit",
      {
        saved: 0,
        entryTop: 400,
        neighbors: [
          { top: 420, bottom: 440 },
          { top: 700, bottom: 720 },
        ],
      },
      310,
    ],
    [
      "centers on the entry alone without resolved neighbors",
      { saved: 0, entryTop: 500, neighbors: [] },
      410,
    ],
    [
      "keeps an offset with the entry alone in view without resolved neighbors",
      { saved: 300, entryTop: 300, neighbors: [] },
      300,
    ],
  ];

  for (const [name, overrides, expected] of cases) {
    test(name, () => {
      expect(railScrollTarget(geometry(overrides))).toBe(expected);
    });
  }

  test("is stable once applied", () => {
    for (const [, overrides] of cases) {
      const applied = railScrollTarget(geometry(overrides));
      expect(railScrollTarget(geometry({ ...overrides, saved: applied }))).toBe(applied);
    }
  });

  test("moves at most once over four next steps from a centered entry", () => {
    let saved = railScrollTarget(geometry({ entryTop: 390 }));
    expect(saved).toBe(300);
    const offsets: number[] = [];
    for (let step = 1; step <= 4; step++) {
      saved = railScrollTarget(geometry({ saved, entryTop: 390 + step * 20 }));
      offsets.push(saved);
    }
    expect(offsets).toEqual([300, 300, 300, 380]);
  });
});

describe("Pages rail bundle identity", () => {
  test("is stable and ignores query and fragment", () => {
    const id = bundleId("index.html", entry);
    expect(id).toMatch(/^[0-9a-z]+$/);
    expect(
      bundleId("../index.html", "https://plans.example/aaaaaaaaaaaaaaaaaaaaaaaaaa/docs/a.html"),
    ).toBe(id);
    expect(bundleId("index.html?x=1#top", entry)).toBe(id);
  });

  test("differs between bundle directories", () => {
    const other = "https://plans.example/bbbbbbbbbbbbbbbbbbbbbbbbbb/index.html";
    expect(bundleId("index.html", other)).not.toBe(bundleId("index.html", entry));
  });

  test("rejects an entrypoint that does not resolve", () => {
    expect(bundleId("index.html", "not a url")).toBeNull();
  });
});

describe("Pages rail storage", () => {
  const id = bundleId("index.html", entry)!;

  test("round-trips fractional offsets without storing a URL", () => {
    const storage = new MemoryStorage();
    saveRailOffset(storage, id, 123.75);
    expect(loadRailOffset(storage, id)).toBe(123.75);
    const stored = storage.getItem(pagesRailKey)!;
    expect(JSON.parse(stored)).toEqual({ bundle: id, top: 123.75 });
    expect(stored).not.toContain("plans.example");
    expect(stored).not.toContain("aaaaaaaaaaaaaaaaaaaaaaaaaa");
    expect(stored).not.toContain("index.html");
  });

  test("ignores a missing value or another bundle's offset", () => {
    const storage = new MemoryStorage();
    expect(loadRailOffset(storage, id)).toBeNull();
    saveRailOffset(storage, "other", 50);
    expect(loadRailOffset(storage, id)).toBeNull();
    expect(loadRailOffset(undefined, id)).toBeNull();
  });

  test("ignores malformed stored values", () => {
    const storage = new MemoryStorage();
    for (const raw of [
      "{",
      "null",
      "42",
      `{"bundle":"${id}"}`,
      `{"bundle":"${id}","top":"10"}`,
      `{"bundle":"${id}","top":-1}`,
      `{"bundle":"${id}","top":1e999}`,
    ]) {
      storage.setItem(pagesRailKey, raw);
      expect(loadRailOffset(storage, id)).toBeNull();
    }
  });

  test("never stores negative or non-finite offsets", () => {
    const storage = new MemoryStorage();
    saveRailOffset(storage, id, 10);
    saveRailOffset(storage, id, -1);
    saveRailOffset(storage, id, Number.NaN);
    saveRailOffset(storage, id, Number.POSITIVE_INFINITY);
    expect(loadRailOffset(storage, id)).toBe(10);
  });

  test("survives storage exceptions", () => {
    const broken: StorageLike = {
      getItem() {
        throw new Error("blocked");
      },
      setItem() {
        throw new Error("blocked");
      },
    };
    expect(loadRailOffset(broken, id)).toBeNull();
    expect(() => saveRailOffset(broken, id, 10)).not.toThrow();
  });

  test("keeps the earlier value when a write fails", () => {
    const storage = new MemoryStorage();
    saveRailOffset(storage, id, 10);
    const failing: StorageLike = {
      getItem: (key) => storage.getItem(key),
      setItem() {
        throw new Error("quota");
      },
    };
    saveRailOffset(failing, id, 20);
    expect(loadRailOffset(storage, id)).toBe(10);
  });
});
