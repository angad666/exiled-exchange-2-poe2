import { describe, expect, it } from "vitest";
import {
  type StashItem,
  type StashTab,
  type WealthItem,
  ninjaUnitValue,
  parsePriceNote,
  responseRealm,
  toWealthItem,
  valueItem,
} from "@/web/wealth/value";
import {
  RealmMismatchError,
  readStash,
  type StashResponse,
} from "@/web/wealth/stash";
import {
  MAX_STORED_ITEMS,
  emptyData,
  itemsToStore,
  makeSnapshot,
  sessionStats,
  valueAll,
} from "@/web/wealth/snapshot";

// --- fixtures --------------------------------------------------------------------------------

function stashItem(p: Partial<StashItem>): StashItem {
  return {
    id: Math.random().toString(16).slice(2),
    icon: "",
    name: "",
    typeLine: "Exalted Orb",
    baseType: "Exalted Orb",
    frameType: 5,
    realm: "poe2",
    ...p,
  };
}

function tab(i: number, n: string): StashTab {
  return { i, n, id: `t${i}`, type: "NormalStash" };
}

function item(p: Partial<WealthItem>): WealthItem {
  return {
    id: "x",
    tab: "1",
    name: "",
    typeLine: "",
    baseType: "",
    frameType: 0,
    stack: 1,
    icon: "",
    ...p,
  };
}

const NINJA: Record<string, number> = {
  "ITEM|Exalted Orb": 0.001,
  "ITEM|Uncut Skill Gem (Level 19)": 0.2,
  "UNIQUE|Hate Skin|Flowing Raiment": 3,
  "GEM|Ahn's Citadel": 15,
};
const ninja = (ns: string, name: string, variant?: string) =>
  NINJA[[ns, name, variant].filter((p) => p != null).join("|")] ?? null;
const toDiv = (currency: string, amount: number) =>
  currency === "divine"
    ? amount
    : currency === "exalted"
      ? amount * 0.001
      : null;

// --- reading the stash -----------------------------------------------------------------------

function fakeEndpoint(tabs: Array<{ tab: StashTab; items: StashItem[] }>) {
  const calls: string[] = [];
  const request = async (params: {
    tabs: "0" | "1";
    tabIndex: string;
  }): Promise<StashResponse> => {
    calls.push(`${params.tabs}:${params.tabIndex}`);
    const idx = Number(params.tabIndex);
    return {
      numTabs: tabs.length,
      tabs: params.tabs === "1" ? tabs.map((t) => t.tab) : undefined,
      items: tabs.find((t) => t.tab.i === idx)?.items ?? [],
    };
  };
  return { request, calls };
}

describe("readStash", () => {
  it("reads the tab list once, then each selected tab", async () => {
    const fake = fakeEndpoint([
      { tab: tab(0, "Currency"), items: [stashItem({ stackSize: 10 })] },
      { tab: tab(1, "Dump"), items: [stashItem({}), stashItem({})] },
      { tab: tab(2, "Ignored"), items: [stashItem({})] },
    ]);
    const progress: string[] = [];
    const res = await readStash(fake.request, {
      ignoredTabs: ["Ignored"],
      onProgress: (d, t) => progress.push(`${d}/${t}`),
    });
    expect(fake.calls).toEqual(["1:0", "0:1"]);
    expect(res.tabs.map((t) => t.n)).toEqual(["Currency", "Dump", "Ignored"]);
    expect(res.items.map((i) => i.tab)).toEqual(["Currency", "Dump", "Dump"]);
    expect(res.tabsRead).toBe(2);
    expect(res.requests).toBe(2);
    expect(progress).toEqual(["0/2", "1/2", "2/2"]);
  });

  it("stops after the first request when the endpoint returns PoE1 items", async () => {
    const poe1 = (p: Partial<StashItem>) =>
      stashItem({ ...p, realm: undefined });
    const fake = fakeEndpoint([
      { tab: tab(0, "Map Device Storage (Remove-only)"), items: [poe1({})] },
      { tab: tab(1, "Legion (Remove-only)"), items: [poe1({})] },
    ]);
    await expect(readStash(fake.request, { ignoredTabs: [] })).rejects.toThrow(
      RealmMismatchError,
    );
    expect(fake.calls).toEqual(["1:0"]);
  });

  it("checks the realm on the first non-empty tab when tab 0 is empty", async () => {
    const fake = fakeEndpoint([
      { tab: tab(0, "Empty"), items: [] },
      { tab: tab(1, "Legion"), items: [stashItem({ realm: undefined })] },
      { tab: tab(2, "More"), items: [stashItem({ realm: undefined })] },
    ]);
    await expect(readStash(fake.request, { ignoredTabs: [] })).rejects.toThrow(
      RealmMismatchError,
    );
    expect(fake.calls).toEqual(["1:0", "0:1"]);
  });

  it("leaves hidden tabs out", async () => {
    const fake = fakeEndpoint([
      { tab: tab(0, "A"), items: [stashItem({})] },
      { tab: { ...tab(1, "Folder"), hidden: true }, items: [stashItem({})] },
    ]);
    const res = await readStash(fake.request, { ignoredTabs: [] });
    expect(res.tabs.map((t) => t.n)).toEqual(["A"]);
    expect(fake.calls).toEqual(["1:0"]);
  });
});

describe("realm check", () => {
  it("classifies responses", () => {
    expect(responseRealm([])).toBe("unknown");
    expect(responseRealm([stashItem({ realm: undefined })])).toBe("poe1");
    expect(responseRealm([stashItem({ realm: "poe2" })])).toBe("poe2");
  });
});

// --- price notes and valuation ---------------------------------------------------------------

describe("price notes", () => {
  it("parses ~price and ~b/o notes, including fractions", () => {
    expect(parsePriceNote("~price 5 exalted")).toEqual({
      amount: 5,
      currency: "exalted",
    });
    expect(parsePriceNote("~b/o 1/10 divine")).toEqual({
      amount: 0.1,
      currency: "divine",
    });
    expect(parsePriceNote("~price 2,5 divine")).toEqual({
      amount: 2.5,
      currency: "divine",
    });
    expect(parsePriceNote("my notes")).toBeUndefined();
    expect(parsePriceNote(undefined)).toBeUndefined();
  });

  it("uses the tab name as the price when the item has no note", () => {
    const w = toWealthItem(
      stashItem({ typeLine: "Some Ring", baseType: "Ruby Ring", frameType: 2 }),
      tab(4, "~price 1 divine (Remove-only)"),
    );
    expect(w.price).toEqual({ amount: 1, currency: "divine" });
    const noted = toWealthItem(
      stashItem({ note: "~price 3 exalted" }),
      tab(4, "~price 1 divine"),
    );
    expect(noted.price).toEqual({ amount: 3, currency: "exalted" });
  });

  it("reads stack size and gem level", () => {
    const w = toWealthItem(
      stashItem({
        typeLine: "Uncut Skill Gem",
        baseType: "Uncut Skill Gem",
        stackSize: 3,
        properties: [{ name: "Level", values: [["19", 0]] }],
      }),
      tab(0, "Gems"),
    );
    expect(w).toMatchObject({ tab: "Gems", stack: 3, level: 19 });
  });
});

describe("valuation", () => {
  it("prices stacks, uniques, gems and uncut gems from poe.ninja", () => {
    expect(
      valueItem(
        item({
          baseType: "Exalted Orb",
          typeLine: "Exalted Orb",
          stack: 250,
          frameType: 5,
        }),
        ninja,
        toDiv,
        true,
      ),
    ).toEqual({ div: 0.25, source: "ninja" });
    expect(
      ninjaUnitValue(
        item({
          name: "Hate Skin",
          typeLine: "Flowing Raiment",
          baseType: "Flowing Raiment",
          frameType: 3,
        }),
        ninja,
      ),
    ).toBe(3);
    expect(
      ninjaUnitValue(item({ baseType: "Ahn's Citadel", frameType: 4 }), ninja),
    ).toBe(15);
    expect(
      ninjaUnitValue(
        item({
          baseType: "Uncut Skill Gem",
          typeLine: "Uncut Skill Gem",
          level: 19,
          frameType: 5,
        }),
        ninja,
      ),
    ).toBe(0.2);
  });

  it("falls back to the price note, and can be told not to", () => {
    const rare = item({
      typeLine: "Loath Guide",
      baseType: "Twin Bow",
      frameType: 2,
      price: { amount: 50, currency: "exalted" },
    });
    expect(valueItem(rare, ninja, toDiv, true)).toEqual({
      div: 0.05,
      source: "listed",
    });
    expect(valueItem(rare, ninja, toDiv, false)).toEqual({
      div: 0,
      source: "none",
    });
  });
});

// --- snapshots -------------------------------------------------------------------------------

describe("snapshots", () => {
  it("totals by tab and group, and keeps only valued items", () => {
    const valued = valueAll(
      [
        item({
          id: "a",
          tab: "Currency",
          baseType: "Exalted Orb",
          stack: 1000,
          frameType: 5,
        }),
        item({
          id: "b",
          tab: "Dump",
          name: "Hate Skin",
          baseType: "Flowing Raiment",
          frameType: 3,
        }),
        item({ id: "c", tab: "Dump", baseType: "Nothing", frameType: 2 }),
      ],
      ninja,
      toDiv,
      true,
    );
    const s = makeSnapshot(valued, { t: 1, tabsRead: 2 });
    expect(s.total).toBeCloseTo(4);
    expect(s.byTab).toEqual({ Currency: 1, Dump: 3 });
    expect(s.byGroup).toEqual({ currency: 1, unique: 3, other: 0 });
    expect(s.items).toBe(3);
    expect(s.valued).toBe(2);
    expect(itemsToStore(valued).map((i) => i.id)).toEqual(["b", "a"]);
  });

  it("caps the stored item list", () => {
    const many = Array.from({ length: MAX_STORED_ITEMS + 10 }, (_, i) => ({
      item: item({ id: String(i) }),
      value: { div: 1, source: "ninja" as const },
    }));
    expect(itemsToStore(many)).toHaveLength(MAX_STORED_ITEMS);
  });

  it("reports change and rate per hour for a session", () => {
    const snap = (t: number, total: number) => ({
      t,
      total,
      byTab: {},
      byGroup: {},
      items: 0,
      valued: 0,
      tabsRead: 0,
    });
    const d = emptyData();
    d.sessionStart = 1000;
    d.snapshots.push(
      snap(0, 5),
      snap(2000, 10),
      snap(2000 + 2 * 3_600_000, 16),
    );
    const s = sessionStats(d)!;
    expect(s.change).toBe(6);
    expect(s.hours).toBeCloseTo(2);
    expect(s.perHour).toBeCloseTo(3);
  });
});
