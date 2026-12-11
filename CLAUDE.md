# Exiled Exchange 2 — PoE2 1.0 build (fork notes for Claude sessions)

This file is the hand-off for any Claude Code session working on this repo, on any PC. Read it
fully before changing anything. Update the **Status** section before you push.

## What this repo is

- A standalone build of [Kvan7/Exiled-Exchange-2](https://github.com/Kvan7/Exiled-Exchange-2) (EE2),
  the Path of Exile 2 fork of Awakened PoE Trade, published as
  https://github.com/angad666/exiled-exchange-2-poe2 and shared with friends.
- Goal: (1) the owner's build works on PoE2 **1.0** (launched 2026-12-11, league "Conquerors of
  Wraeclast") before upstream releases, same idea as the owner's PoE1 fork
  [angad666/awakened-poe-trade-330](https://github.com/angad666/awakened-poe-trade-330);
  (2) a **Wealth tracker** widget modelled on WealthyExile (PoE1 site): stash net worth over time,
  per-tab breakdown, top items, currency per hour.
- It is a plain repo, not a GitHub fork. **Never open PRs or issues upstream:** upstream's
  `AI_POLICY.md` forbids agent-written code. Fixes stay here.

## Branches and remotes

```
git clone https://github.com/angad666/exiled-exchange-2-poe2.git exiled-exchange-2
cd exiled-exchange-2
git remote rename origin fork
git remote add origin https://github.com/Kvan7/Exiled-Exchange-2.git
git fetch origin
git checkout -b poe2-1.0 fork/master   # local working branch, pushes to fork/master
git branch -u fork/master
```

- `fork/master` = our release branch. It was cut from upstream **`dev`** (not master) at
  `d0cd3edf` on 2026-12-11 because upstream's 1.0 prep lives on `dev`.
- To take upstream fixes: `git fetch origin && git merge origin/dev` (prefer merge, not rebase, so
  pushes stay fast-forward). Re-check our changes listed under Status after every merge.
- Version scheme `1.0.2xx` in `main/package.json` (start 1.0.201), so it never collides with
  upstream's `0.x` versions. Bump it for every release.

## Build (Windows)

Node 24 (CI) or 22+. From the repo root:

```
cd renderer && npm ci && npm run build      # vite → renderer/dist
cd ../main && npm ci && npm run build       # tsc + esbuild → main/dist
npx vue-tsc --noEmit                         # (in renderer) type check, must be clean
npx vitest run                               # (in renderer) unit tests
npx eslint src                               # (in renderer) CI runs lint; keep it clean
```

- Run the app for testing: `cd main && npm run dev` after `cd renderer && npm run dev`, or package.
- **VS Code terminals set `ELECTRON_RUN_AS_NODE`**: unset it before launching Electron
  (`env -u ELECTRON_RUN_AS_NODE ...` in bash, `Remove-Item Env:ELECTRON_RUN_AS_NODE` in PowerShell).
  Packaged builds ignore it (electronFuses `runAsNode: false` in `main/electron-builder.yml`).
- Local packaging: `cd main && npx electron-builder build --win -p never` → `main/dist/*.exe`.
  electron-builder needs the winCodeSign cache pre-extracted when the user has no symlink
  privilege: extract `winCodeSign-2.6.0.7z` into
  `%LOCALAPPDATA%\electron-builder\Cache\winCodeSign\winCodeSign-2.6.0` (7-Zip errors on the two
  darwin symlinks can be ignored).

## Release

Easiest path is CI (`.github/workflows/main.yml`): on every push to `master` it builds Windows,
Linux and Mac installers and uploads them **only if a draft release for that version exists**
(`electron-builder -p onTagOrDraft`).

1. Bump `main/package.json` version (e.g. 1.0.202), commit, update Status below.
2. `gh release create v1.0.202 --draft --title "v1.0.202" --notes "..." -R angad666/exiled-exchange-2-poe2`
3. `git push fork poe2-1.0:master` → wait for the Build workflow → check the draft has
   `Exiled-Exchange-2-Setup-1.0.202.exe`, the portable exe and `latest.yml`.
4. `gh release edit v1.0.202 --draft=false -R angad666/exiled-exchange-2-poe2`.

The in-app updater reads releases from this repo (electron-updater, `repository` in
`main/package.json`). Settings live in `%APPDATA%\exiled-exchange-2\apt-data\config.json`, shared
with the official EE2 install.

## PoE2 1.0 checklist (do once the game is live)

1. Copy items in game (Ctrl+C on hover, or EE2's price-check key) across categories: currency,
   runes/soul cores/idols, uniques, rares of each slot, waystones/tablets, gems, new 1.0 league
   items. Note every "Unknown item"/parse error and every wrong filter.
2. Game data: `dataParser/` (python, see its README) rebuilds `renderer/public/data/*/items.ndjson`
   and `stats.ndjson` from the game files. Upstream usually ships a "data update" commit within
   days; prefer merging that over running the parser ourselves.
3. Lesson from the PoE1 fork: data updates can silently drop items that still exist. Diff old vs new
   `items.ndjson` and check anything removed against live trade listings.
4. `renderer/public/data/item-drop.json`: one unresolvable id makes the whole boss-drop panel show
   "Can't find"; audit ids against `items.ndjson` after data updates.
5. League list: `renderer/src/web/background/Leagues.ts` reads `/api/trade2/data/leagues`; check
   the 1.0 league shows up and is selected.

## Wealth tracker

Code: `renderer/src/web/wealth/` (widget `wealth`, registered in
`renderer/src/web/overlay/widget-registry.ts`, default instance + config migration in
`renderer/src/web/Config.ts`, strings in `renderer/public/data/en/app_i18n.json` under `wealth`).

### Why it reads public tabs through the trade site (researched 2026-12-11)

- GGG's official API (`/developer/docs/reference`) documents stashes as **"Account Stashes (PoE1
  only)"**; PoE2 only has characters/leagues/ladders. GGG is also not accepting new OAuth apps.
- The legacy POESESSID endpoints `pathofexile.com/character-window/get-stash-items` and
  `get-characters` **ignore `realm=poe2`** and return the PoE1 account (tested in the owner's
  logged-in browser: realm "pc" characters, PoE1 Standard tabs). pathofexile2.com has no
  `character-window` and no account pages.
- What works: `POST https://www.pathofexile.com/api/trade2/search/poe2/<league>` with
  `filters.trade_filters.filters.account.input = "Name#1234"` and `sale_type: any`, no login
  needed. It returns the items in the account's **public (premium) stash tabs**. Fetch results
  (`/api/trade2/fetch/<ids>?query=<id>`) include `listing.stash.{name,x,y}` (tab name) and
  `item.stackSize`. Private tabs are invisible; the widget says so.
- Search returns at most **100 ids** per query (`total` can be larger), so the tracker splits the
  query (category → priced/unpriced → rarity → price/ilvl/stack ranges) until each bucket is ≤ 100.
- Rate limits seen 2026-12-11: search `Account 3:5`, `Ip 8:10,15:60,60:300`; fetch
  `Account 6:4`, `Ip 12:4,16:12,100:300`. The tracker shares EE2's limiters
  (`RATE_LIMIT_RULES` in `price-check/trade/common.ts`) and spaces its own requests so price
  checks still work while a snapshot runs. Fetched items are cached by id, so later snapshots only
  fetch new items (plus stackables older than 30 min).

### Valuation

1. poe.ninja price from EE2's price DB (`usePoeninja().findPriceByQuery`, values in divines) ×
   stack size. Keys: uniques `{ns:"UNIQUE", name, variant: baseType}`, gems `{ns:"GEM"}`,
   everything else `{ns:"ITEM", name: baseType}`; uncut gems `"Uncut Skill Gem (Level N)"`.
2. Otherwise the listing's asking price (`listing.price`, converted through ninja currency rates).
3. Otherwise "unvalued" (counted, not added).

EE2 only loads ninja prices for leagues it marks popular on the pc realm; Standard on PoE2 had
exchange items (currency, runes, essences, uncut gems...) but no uniques on 2026-12-11.

### Storage

`localStorage` key `ee2-wealth-v1:<league>:<account>` → `{ items, snapshots, sessionStart }`.
Snapshots keep totals only (total, per tab, per category, counts); items keep the latest fetch.

## Owner preferences

- Act without asking for confirmation on this project (build, push, release); report what was done.
- Hotkeys: function keys, not numpad. F5/F9 are /hideout and /exit in the owner's trade-app config;
  F12 is reserved by Windows.
- Owner does not use LiveSplit or Exile UI.
- Keep personal details (account names, emails, POESESSID) out of this public repo.

## Status

- 2026-12-11 `1fcc9bec` Package as standalone PoE2 1.0 build: version 1.0.201, About-page links and
  updater point here, runAsNode fuse off, README header.
- 2026-12-11 Wealth tracker: in progress (see "Wealth tracker"). Not released yet.
- No installer has been released from this repo yet. Next: finish tracker → test against PoE2
  Standard / the 1.0 league with real public tabs → 1.0 item checklist above → release v1.0.201.
