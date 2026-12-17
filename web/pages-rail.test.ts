import { describe, expect, test } from "bun:test";

import {
  bundleId,
  loadRailOffset,
  pagesRailKey,
  railScrollTarget,
  saveRailOffset,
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

// A 300px list showing 100px at a time, with a 30px entry.
function geometry(overrides: Partial<RailGeometry>): RailGeometry {
  return {
    saved: null,
    entryTop: 0,
    entryBottom: 30,
    clientHeight: 100,
    maxScroll: 200,
    ...overrides,
  };
}

const entry = "https://plans.example/aaaaaaaaaaaaaaaaaaaaaaaaaa/index.html";

describe("Pages rail scroll target", () => {
  test("restores a saved offset that keeps the entry fully visible", () => {
    expect(railScrollTarget(geometry({ saved: 40, entryTop: 60, entryBottom: 90 }))).toBe(40);
    expect(railScrollTarget(geometry({ saved: 40.5, entryTop: 60, entryBottom: 90 }))).toBe(40.5);
  });

  test("tolerates one pixel of overhang at either edge", () => {
    expect(railScrollTarget(geometry({ saved: 40, entryTop: 39, entryBottom: 69 }))).toBe(40);
    expect(railScrollTarget(geometry({ saved: 40, entryTop: 111, entryBottom: 141 }))).toBe(40);
    expect(railScrollTarget(geometry({ saved: 40, entryTop: 38, entryBottom: 68 }))).toBe(38);
    expect(railScrollTarget(geometry({ saved: 40, entryTop: 112, entryBottom: 142 }))).toBe(42);
  });

  test("aligns the top of an entry above the saved view", () => {
    expect(railScrollTarget(geometry({ saved: 150, entryTop: 60, entryBottom: 90 }))).toBe(60);
  });

  test("aligns the bottom of an entry below the saved view", () => {
    expect(railScrollTarget(geometry({ saved: 10, entryTop: 150, entryBottom: 180 }))).toBe(80);
  });

  test("aligns the top of an entry taller than the view", () => {
    expect(railScrollTarget(geometry({ saved: 0, entryTop: 80, entryBottom: 220 }))).toBe(80);
  });

  test("reveals from the top without a saved offset", () => {
    expect(railScrollTarget(geometry({ entryTop: 20, entryBottom: 50 }))).toBe(0);
    expect(railScrollTarget(geometry({ entryTop: 250.25, entryBottom: 280.25 }))).toBe(180.25);
  });

  test("clamps saved and computed offsets to the scrollable range", () => {
    expect(railScrollTarget(geometry({ saved: 500, entryTop: 250, entryBottom: 280 }))).toBe(200);
    expect(railScrollTarget(geometry({ saved: -20, entryTop: 10, entryBottom: 40 }))).toBe(0);
    expect(railScrollTarget(geometry({ saved: 0, entryTop: 280, entryBottom: 320 }))).toBe(200);
    expect(
      railScrollTarget(geometry({ saved: 30, entryTop: 10, entryBottom: 40, maxScroll: -5 })),
    ).toBe(0);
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
