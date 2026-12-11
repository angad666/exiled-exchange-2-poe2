import type { Widget, Anchor } from "@/web/overlay/widgets";

export interface WealthWidget extends Widget {
  anchor: Anchor;
  /** "Name#1234"; empty = the account name from the price-check settings */
  accountName: string;
  /** pathofexile.com session cookie; stays in the local config, sent only to pathofexile.com */
  poesessid?: string;
  /** 0 = only on demand */
  autoSnapshotMinutes: number;
  /** items worth less (in divines) are left out of the item list, not the totals */
  minItemValue: number;
  /** value items poe.ninja doesn't price at their price note (item or tab name) */
  useListedPrices: boolean;
  /** tab names that are not read at all */
  ignoredTabs: string[];
}

export function defaultWealthWidget(): WealthWidget {
  return {
    wmId: 0,
    wmType: "wealth",
    wmTitle: "{icon=fa-coins}",
    wmWants: "hide",
    wmZorder: null,
    wmFlags: ["invisible-on-blur"],
    anchor: { pos: "tl", x: 30, y: 12 },
    accountName: "",
    poesessid: "",
    autoSnapshotMinutes: 0,
    minItemValue: 0.01,
    useListedPrices: true,
    ignoredTabs: [],
  };
}
