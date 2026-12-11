// Stash items for the wealth tracker, and their value in divine orbs.
// Pure: the poe.ninja lookup is injected, so this is unit-tested.

/** a tab from `character-window/get-stash-items?tabs=1` (PoE1 format) */
export interface StashTab {
  n: string;
  i: number;
  id: string;
  type: string;
  hidden?: boolean;
}

/** the parts of a stash item the tracker reads (PoE1 format; PoE2 items add `realm: "poe2"`) */
export interface StashItem {
  id: string;
  icon: string;
  name: string;
  typeLine: string;
  baseType: string;
  frameType?: number;
  ilvl?: number;
  stackSize?: number;
  note?: string;
  realm?: string;
  x?: number;
  y?: number;
  properties?: Array<{ name: string; values: Array<[string, number]> }>;
}

export interface Price {
  amount: number;
  currency: string;
}

export interface WealthItem {
  id: string;
  tab: string;
  name: string;
  typeLine: string;
  baseType: string;
  frameType: number;
  stack: number;
  ilvl?: number;
  level?: number;
  icon: string;
  /** from the item's price note, or the tab's name ("~price 1 divine") */
  price?: Price;
}

export const FRAME_UNIQUE = 3;
export const FRAME_GEM = 4;
export const FRAME_CURRENCY = 5;
export const FRAME_CARD = 6;

/** "~price 5 exalted", "~b/o 1/10 divine" → total price for the item (or whole stack) */
export function parsePriceNote(note: string | undefined): Price | undefined {
  if (!note) return undefined;
  const m =
    /^~(?:b\/o|price)\s+(\d+(?:[.,]\d+)?)(?:\/(\d+(?:[.,]\d+)?))?\s+(\S+)/.exec(
      note.trim(),
    );
  if (!m) return undefined;
  const num = parseFloat(m[1].replace(",", "."));
  const den = m[2] ? parseFloat(m[2].replace(",", ".")) : 1;
  if (!(num > 0) || !(den > 0)) return undefined;
  return { amount: num / den, currency: m[3] };
}

export function toWealthItem(item: StashItem, tab: StashTab): WealthItem {
  const levelProp = item.properties?.find((p) => p.name === "Level");
  const level = levelProp ? parseInt(levelProp.values[0]?.[0] ?? "", 10) : NaN;
  return {
    id: item.id,
    tab: tab.n,
    name: item.name,
    typeLine: item.typeLine,
    baseType: item.baseType,
    frameType: item.frameType ?? 0,
    stack: item.stackSize ?? 1,
    ilvl: item.ilvl,
    level: Number.isNaN(level) ? undefined : level,
    icon: item.icon,
    price: parsePriceNote(item.note) ?? parsePriceNote(tab.n),
  };
}

/**
 * The PoE1 endpoint ignores `realm=poe2` today and answers with the PoE1 account. PoE2 items
 * carry `realm: "poe2"` (GGG API docs, Item type), so a response whose items lack it is PoE1.
 */
export function responseRealm(items: StashItem[]): "poe2" | "poe1" | "unknown" {
  if (!items.length) return "unknown";
  return items.some((i) => i.realm === "poe2") ? "poe2" : "poe1";
}

export function displayName(item: WealthItem): string {
  return item.name ? `${item.name}, ${item.typeLine}` : item.typeLine;
}

/** poe.ninja lookup: unit value in divines, or null when ninja has no entry */
export type NinjaLookup = (
  ns: string,
  name: string,
  variant?: string,
) => number | null;

/** divines for `amount` of a currency named in a price note (e.g. "exalted", "divine") */
export type CurrencyToDiv = (currency: string, amount: number) => number | null;

export type ValueSource = "ninja" | "listed" | "none";

export interface ItemValue {
  div: number;
  source: ValueSource;
}

export function ninjaUnitValue(
  item: WealthItem,
  ninja: NinjaLookup,
): number | null {
  if (item.frameType === FRAME_UNIQUE && item.name) {
    return (
      ninja("UNIQUE", item.name, item.baseType) ??
      ninja("UNIQUE", item.name, "Relic") ??
      ninja("UNIQUE", item.name)
    );
  }
  if (item.frameType === FRAME_GEM) {
    const gem = ninja("GEM", item.baseType);
    if (gem != null) return gem;
  }
  if (item.level != null && item.baseType.startsWith("Uncut ")) {
    const uncut = item.baseType.includes("(Level")
      ? item.baseType
      : `${item.baseType} (Level ${item.level})`;
    const v = ninja("ITEM", uncut);
    if (v != null) return v;
  }
  return ninja("ITEM", item.baseType) ?? ninja("ITEM", item.typeLine);
}

export function valueItem(
  item: WealthItem,
  ninja: NinjaLookup,
  currencyToDiv: CurrencyToDiv,
  useListedPrices: boolean,
): ItemValue {
  const unit = ninjaUnitValue(item, ninja);
  if (unit != null) {
    return { div: unit * item.stack, source: "ninja" };
  }
  if (useListedPrices && item.price) {
    const div = currencyToDiv(item.price.currency, item.price.amount);
    if (div != null) return { div, source: "listed" };
  }
  return { div: 0, source: "none" };
}

/** group key for the per-category breakdown */
export function itemGroup(item: WealthItem): string {
  if (item.frameType === FRAME_UNIQUE) return "unique";
  if (item.frameType === FRAME_GEM) return "gem";
  if (item.frameType === FRAME_CURRENCY) return "currency";
  if (item.frameType === FRAME_CARD) return "card";
  return "other";
}
