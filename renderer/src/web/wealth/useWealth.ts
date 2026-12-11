// Wealth tracker runtime: stash requests, poe.ninja prices, storage and the auto-snapshot timer.
// Used by the single WidgetWealth instance.
//
// Data source: the legacy stash endpoint `character-window/get-stash-items` with the user's
// POESESSID, used exactly like PoE1 tools use it, plus `realm=poe2`. As of 2026-12-11 GGG serves
// PoE1 data there whatever the realm, so every run checks the items' realm and stops at the first
// response if it is PoE1. Never uses the trade API (owner's rule: don't risk trade rate limits).

import { computed, onUnmounted, shallowReactive, shallowRef, watch } from "vue";
import { Host } from "@/web/background/IPC";
import { AppConfig } from "@/web/Config";
import { usePoeninja } from "@/web/background/Prices";
import { TRADE_TAG_TO_REF } from "@/assets/data";
import { RateLimiter } from "@/web/price-check/trade/RateLimiter";
import { adjustRateLimits } from "@/web/price-check/trade/common";
import { type NinjaLookup, type CurrencyToDiv } from "./value";
import { type StashResponse, RealmMismatchError, readStash } from "./stash";
import {
  type WealthData,
  emptyData,
  itemsToStore,
  loadData,
  makeSnapshot,
  saveData,
  sessionStats,
  storageKey,
  valueAll,
} from "./snapshot";
import type { WealthWidget } from "./widget";

const STASH_URL = "www.pathofexile.com/character-window/get-stash-items";
const REALM = "poe2";
/** our own spacing on top of the endpoint's rate-limit headers */
const REQUEST_GAP_MS = 1500;
const AUTO_CHECK_MS = 60_000;

/** shared by every run; replaced by the server's rules after the first response */
const STASH_LIMITS = shallowReactive(new Set([new RateLimiter(1, 2)]));

export type WealthPhase = "idle" | "prices" | "tabs";

export interface WealthStatus {
  phase: WealthPhase;
  tabsDone: number;
  tabsTotal: number;
  /** i18n key under `wealth.err_*`, plus an optional detail */
  error: { code: string; detail?: string } | null;
  warning: string | null;
}

class WealthError extends Error {
  constructor(
    public code: string,
    public detail?: string,
  ) {
    super(code + (detail ? `: ${detail}` : ""));
  }
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export function useWealth(config: WealthWidget) {
  const { findPriceByQuery, queuePricesFetch } = usePoeninja();

  const account = computed(() =>
    (config.accountName || AppConfig().accountName || "").trim(),
  );
  const sessid = computed(() => (config.poesessid ?? "").trim());
  const league = computed(() => AppConfig().leagueId ?? "");
  const key = computed(() =>
    account.value && league.value
      ? storageKey(league.value, account.value)
      : null,
  );

  const data = shallowRef<WealthData>(emptyData());
  const status = shallowRef<WealthStatus>({
    phase: "idle",
    tabsDone: 0,
    tabsTotal: 0,
    error: null,
    warning: null,
  });
  let abort: AbortController | null = null;
  /** set when the endpoint answered with PoE1 data; auto snapshots wait for a manual run */
  let autoPaused = false;

  watch(
    key,
    (k) => {
      data.value = k ? loadData(localStorage, k) : emptyData();
    },
    { immediate: true },
  );

  function setStatus(patch: Partial<WealthStatus>) {
    status.value = { ...status.value, ...patch };
  }

  // --- prices -----------------------------------------------------------------------------

  const ninja: NinjaLookup = (ns, name, variant) => {
    const p = findPriceByQuery({ ns, name, variant });
    return p ? p.primaryValue : null;
  };

  function exPerDiv(): number | undefined {
    const ex = ninja("ITEM", "Exalted Orb");
    return ex ? 1 / ex : undefined;
  }

  const currencyToDiv: CurrencyToDiv = (currency, amount) => {
    if (currency === "divine") return amount;
    const ref = TRADE_TAG_TO_REF.get(currency);
    if (ref) {
      const unit = ninja("ITEM", ref);
      if (unit != null) return unit * amount;
    }
    const rate = exPerDiv();
    if (currency === "exalted" && rate) return amount / rate;
    return null;
  };

  async function ensurePrices(signal: AbortSignal): Promise<boolean> {
    for (let i = 0; i < 60; i++) {
      if (signal.aborted) throw new WealthError("cancelled");
      queuePricesFetch();
      if (exPerDiv() != null) return true;
      await sleep(500);
    }
    return false;
  }

  // --- stash requests ---------------------------------------------------------------------

  let lastRequest = 0;

  async function stashRequest(
    params: Record<string, string>,
    signal: AbortSignal,
  ): Promise<StashResponse> {
    const wait = lastRequest + REQUEST_GAP_MS - Date.now();
    if (wait > 0) await sleep(wait);
    if (signal.aborted) throw new WealthError("cancelled");
    await RateLimiter.waitMulti(STASH_LIMITS);
    lastRequest = Date.now();

    const response = await Host.proxy(
      `${STASH_URL}?${new URLSearchParams(params).toString()}`,
      {
        headers: { "Accept": "application/json", "x-poe-sessid": sessid.value },
        signal,
      },
    );
    adjustRateLimits(STASH_LIMITS, response.headers);

    if (response.status === 429) {
      throw new WealthError(
        "rate_limited",
        response.headers.get("retry-after") ?? undefined,
      );
    }
    if (response.status === 401 || response.status === 403) {
      throw new WealthError("forbidden");
    }
    let body: StashResponse;
    try {
      body = (await response.json()) as StashResponse;
    } catch {
      throw new WealthError("bad_response", String(response.status));
    }
    if (body.error) throw new WealthError("api", body.error.message);
    return body;
  }

  // --- snapshot ---------------------------------------------------------------------------

  const isRunning = computed(() => status.value.phase !== "idle");

  async function snapshot(opts: { manual: boolean } = { manual: true }) {
    if (isRunning.value) return;
    const k = key.value;
    if (!k) {
      setStatus({ error: { code: "no_account" } });
      return;
    }
    if (!/^[0-9a-f]{32}$/i.test(sessid.value)) {
      setStatus({ error: { code: "no_session" } });
      return;
    }
    if (opts.manual) autoPaused = false;

    abort = new AbortController();
    const signal = abort.signal;
    const base = {
      accountName: account.value,
      realm: REALM,
      league: league.value,
    };
    setStatus({
      phase: "prices",
      tabsDone: 0,
      tabsTotal: 0,
      error: null,
      warning: null,
    });

    try {
      const havePrices = await ensurePrices(signal);
      if (!havePrices) setStatus({ warning: "no_prices" });

      setStatus({ phase: "tabs" });
      const read = await readStash(
        (params) => stashRequest({ ...base, ...params }, signal),
        {
          ignoredTabs: config.ignoredTabs,
          onProgress: (tabsDone, tabsTotal) =>
            setStatus({ tabsDone, tabsTotal }),
        },
      );
      const { tabs, items } = read;

      const valued = valueAll(
        items,
        ninja,
        currencyToDiv,
        config.useListedPrices,
      );
      const d = loadData(localStorage, k);
      d.tabs = tabs;
      d.items = itemsToStore(valued);
      d.snapshots.push(
        makeSnapshot(valued, {
          t: Date.now(),
          tabsRead: read.tabsRead,
          exPerDiv: exPerDiv(),
        }),
      );
      saveData(localStorage, k, d);
      if (key.value === k) data.value = d;
      setStatus({ phase: "idle" });
    } catch (e) {
      const err =
        e instanceof WealthError
          ? e
          : e instanceof RealmMismatchError
            ? new WealthError("realm")
            : new WealthError(
                "api",
                e instanceof Error ? e.message : String(e),
              );
      if (err.code === "realm") autoPaused = true;
      setStatus({
        phase: "idle",
        error:
          err.code === "cancelled"
            ? null
            : { code: err.code, detail: err.detail },
      });
    } finally {
      abort = null;
    }
  }

  function cancel() {
    abort?.abort();
  }

  function update(patch: Partial<WealthData>) {
    const k = key.value;
    if (!k) return;
    const d = { ...data.value, ...patch };
    saveData(localStorage, k, d);
    data.value = d;
  }

  function startSession() {
    update({ sessionStart: Date.now() });
    snapshot();
  }

  function endSession() {
    update({ sessionStart: null });
  }

  function clearHistory() {
    update({ snapshots: [], sessionStart: null });
  }

  // --- derived ----------------------------------------------------------------------------

  const valued = computed(() =>
    valueAll(data.value.items, ninja, currencyToDiv, config.useListedPrices),
  );
  const latest = computed(() => data.value.snapshots.at(-1) ?? null);
  const session = computed(() => sessionStats(data.value));

  // --- auto snapshots ---------------------------------------------------------------------

  const timer = setInterval(() => {
    if (
      !config.autoSnapshotMinutes ||
      autoPaused ||
      isRunning.value ||
      !key.value ||
      !sessid.value
    )
      return;
    queuePricesFetch();
    const last = data.value.snapshots.at(-1)?.t ?? 0;
    if (Date.now() - last >= config.autoSnapshotMinutes * 60_000) {
      snapshot({ manual: false });
    }
  }, AUTO_CHECK_MS);
  onUnmounted(() => {
    clearInterval(timer);
    cancel();
  });

  return {
    account,
    sessid,
    league,
    data,
    status,
    isRunning,
    valued,
    latest,
    session,
    exPerDiv,
    snapshot,
    cancel,
    startSession,
    endSession,
    clearHistory,
  };
}
