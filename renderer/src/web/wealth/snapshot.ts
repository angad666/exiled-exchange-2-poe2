// Snapshot maths and storage for the wealth tracker. Pure apart from the Storage passed in.

import {
  type WealthItem,
  type ItemValue,
  type NinjaLookup,
  type CurrencyToDiv,
  type StashTab,
  valueItem,
  itemGroup,
} from "./value";

export interface Snapshot {
  /** epoch ms */
  t: number;
  /** total in divines, over the tabs that were read */
  total: number;
  /** exalted orbs per divine when taken (for display in exalts) */
  exPerDiv?: number;
  byTab: Record<string, number>;
  byGroup: Record<string, number>;
  items: number;
  valued: number;
  tabsRead: number;
}

export interface WealthData {
  v: 2;
  /** tab list from the last snapshot */
  tabs: StashTab[];
  /** items from the last snapshot that had a value, most valuable first */
  items: WealthItem[];
  snapshots: Snapshot[];
  sessionStart: number | null;
}

export const MAX_SNAPSHOTS = 5000;
export const MAX_STORED_ITEMS = 3000;

export function emptyData(): WealthData {
  return { v: 2, tabs: [], items: [], snapshots: [], sessionStart: null };
}

export function storageKey(league: string, account: string): string {
  return `ee2-wealth-v2:${league}:${account.toLowerCase()}`;
}

export function loadData(storage: Storage, key: string): WealthData {
  try {
    const raw = storage.getItem(key);
    if (!raw) return emptyData();
    const data = JSON.parse(raw) as WealthData;
    if (data.v !== 2 || !Array.isArray(data.snapshots)) return emptyData();
    return data;
  } catch {
    return emptyData();
  }
}

export function saveData(storage: Storage, key: string, data: WealthData) {
  if (data.snapshots.length > MAX_SNAPSHOTS) {
    data.snapshots = data.snapshots.slice(-MAX_SNAPSHOTS);
  }
  storage.setItem(key, JSON.stringify(data));
}

export interface ValuedItem {
  item: WealthItem;
  value: ItemValue;
}

export function valueAll(
  items: WealthItem[],
  ninja: NinjaLookup,
  currencyToDiv: CurrencyToDiv,
  useListedPrices: boolean,
): ValuedItem[] {
  return items
    .map((item) => ({
      item,
      value: valueItem(item, ninja, currencyToDiv, useListedPrices),
    }))
    .sort((a, b) => b.value.div - a.value.div);
}

export function makeSnapshot(
  valued: ValuedItem[],
  opts: { t: number; tabsRead: number; exPerDiv?: number },
): Snapshot {
  const byTab: Record<string, number> = {};
  const byGroup: Record<string, number> = {};
  let total = 0;
  let valuedCount = 0;
  for (const { item, value } of valued) {
    byTab[item.tab] = (byTab[item.tab] ?? 0) + value.div;
    total += value.div;
    if (value.source !== "none") valuedCount += 1;
    const g = itemGroup(item);
    byGroup[g] = (byGroup[g] ?? 0) + value.div;
  }
  return {
    t: opts.t,
    total,
    exPerDiv: opts.exPerDiv,
    byTab,
    byGroup,
    items: valued.length,
    valued: valuedCount,
    tabsRead: opts.tabsRead,
  };
}

/** the items worth keeping between snapshots (for the "Top items" view) */
export function itemsToStore(valued: ValuedItem[]): WealthItem[] {
  return valued
    .filter((v) => v.value.source !== "none")
    .slice(0, MAX_STORED_ITEMS)
    .map((v) => v.item);
}

export interface SessionStats {
  start: Snapshot;
  latest: Snapshot;
  change: number;
  hours: number;
  /** null until the session spans at least 5 minutes */
  perHour: number | null;
}

/** change since the first snapshot taken at or after `sessionStart` */
export function sessionStats(data: WealthData): SessionStats | null {
  if (data.sessionStart == null) return null;
  const start = data.snapshots.find((s) => s.t >= data.sessionStart!);
  const latest = data.snapshots[data.snapshots.length - 1];
  if (!start || !latest) return null;
  const hours = (latest.t - start.t) / 3_600_000;
  const change = latest.total - start.total;
  return {
    start,
    latest,
    change,
    hours,
    perHour: hours >= 5 / 60 ? change / hours : null,
  };
}
