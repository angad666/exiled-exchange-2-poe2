// Reads every selected stash tab through the legacy stash endpoint
// (`character-window/get-stash-items`), the way PoE1 tools do, and refuses PoE1 data.
// Pure: the request function is injected, so this is unit-tested.

import {
  type StashItem,
  type StashTab,
  type WealthItem,
  responseRealm,
  toWealthItem,
} from "./value";

export interface StashResponse {
  numTabs?: number;
  tabs?: StashTab[];
  items?: StashItem[];
  error?: { code: number; message: string };
}

/** query parameters of one request: `tabs` ("1" = include the tab list) and `tabIndex` */
export type StashRequest = (params: {
  tabs: "0" | "1";
  tabIndex: string;
}) => Promise<StashResponse>;

export class RealmMismatchError extends Error {
  constructor() {
    super("The stash endpoint returned Path of Exile 1 items");
  }
}

export interface StashRead {
  tabs: StashTab[];
  items: WealthItem[];
  tabsRead: number;
  requests: number;
}

export async function readStash(
  request: StashRequest,
  opts: {
    ignoredTabs: string[];
    onProgress?: (done: number, total: number) => void;
  },
): Promise<StashRead> {
  let requests = 1;
  const first = await request({ tabs: "1", tabIndex: "0" });
  const tabs = (first.tabs ?? []).filter((t) => !t.hidden);

  // stop at the first response that shows PoE1 data, before reading any more tabs
  let realm = responseRealm(first.items ?? []);
  if (realm === "poe1") throw new RealmMismatchError();

  const toRead = tabs.filter((t) => !opts.ignoredTabs.includes(t.n));
  opts.onProgress?.(0, toRead.length);

  const items: WealthItem[] = [];
  let done = 0;
  for (const tab of toRead) {
    let res: StashResponse;
    if (tab.i === 0) {
      res = first;
    } else {
      requests += 1;
      res = await request({ tabs: "0", tabIndex: String(tab.i) });
    }
    if (realm === "unknown") {
      realm = responseRealm(res.items ?? []);
      if (realm === "poe1") throw new RealmMismatchError();
    }
    for (const item of res.items ?? []) items.push(toWealthItem(item, tab));
    done += 1;
    opts.onProgress?.(done, toRead.length);
  }
  return { tabs, items, tabsRead: toRead.length, requests };
}
