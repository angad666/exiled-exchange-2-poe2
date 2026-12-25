/**
 * Items added in PoE2 1.0.1 (2026-12-23) are recognised
 */
import { parseClipboard } from "@/parser";
import { init, ITEM_BY_REF } from "@/assets/data";
import { setupTests } from "@specs/vitest.setup";
import { beforeEach, describe, expect, it } from "vitest";

const Goldshaper = `Item Class: One Hand Maces
Rarity: Unique
Goldshaper
Construct Hammer
--------
Requires: Level 65, 80 Str
--------
Item Level: 82
--------
{ Unique Modifier — Damage, Physical, Attack }
140(126-148)% increased Physical Damage
{ Unique Modifier — Elemental, Fire, Resistance }
+35(30-40)% to Fire Resistance
{ Unique Modifier }
Inflicts Molten Gold on Hit if you have Heavy Stunned a target in the past 10 seconds — Unscalable Value
{ Unique Modifier }
You are Unaffected by Ignite — Unscalable Value
`;

const simple = (cls: string, rarity: string, name: string) =>
  `Item Class: ${cls}\nRarity: ${rarity}\n${name}\n--------\nStack Size: 1/10\n`;

describe("1.0.1 items", () => {
  beforeEach(async () => {
    setupTests();
    await init("en");
  });

  it("parses Goldshaper with all its modifiers", () => {
    const res = parseClipboard(Goldshaper);
    expect(res.isOk()).toBe(true);
    const item = res._unsafeUnwrap();
    expect(item.info.refName).toBe("Goldshaper");
    expect(item.unknownModifiers).toEqual([]);
    expect(item.statsByType.map((s) => s.stat.ref)).toEqual(
      expect.arrayContaining([
        "Inflicts Molten Gold on Hit if you have Heavy Stunned a target in the past 10 seconds",
        "You are Unaffected by Ignite",
      ]),
    );
  });

  it.each([
    ["Augment", "Bat Idol", "bat-idol"],
    ["Stackable Currency", "Bloodbound Essence", "bloodbound-essence"],
    ["Stackable Currency", "Essence of the Sanguar", "essence-of-the-sanguar"],
  ])("parses %s %s", (cls, name, tag) => {
    const res = parseClipboard(simple(cls, "Currency", name));
    expect(res.isOk()).toBe(true);
    const { info } = res._unsafeUnwrap();
    expect(info.refName).toBe(name);
    expect(info.tradeTag).toBe(tag);
  });

  it.each([
    ["UNIQUE", "Gatecrasher"],
    ["UNIQUE", "Zalatl's Ire"],
    ["UNIQUE", "Anoint in Blood"],
    ["ITEM", "Enriched Crimson Amulet"],
    ["ITEM", "Enriched Bloodstone Amulet"],
    ["GEM", "Toxic Residue"],
    ["GEM", "Scattered Fragments"],
  ] as const)("knows %s %s and has art for it", (ns, name) => {
    const found = ITEM_BY_REF(ns, name);
    expect(found?.length).toBeGreaterThan(0);
    expect(found![0].icon).not.toBe("%NOT_FOUND%");
  });
});
