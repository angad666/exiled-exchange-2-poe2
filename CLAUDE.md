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

Easiest path is CI (`.github/workflows/main.yml`): on every push to `master` it builds Windows
and Linux installers (Mac dropped on the fork: GitHub no longer offers `macos-14` runners) and uploads them **only if a draft release for that version exists**
(`electron-builder -p onTagOrDraft`).

1. Bump the version in all five places upstream's `versionCheck.py` checks (CI fails otherwise):
   `main/package.json`, `main/package-lock.json` (top + `packages[""]`), the `Setup-x.y.z` name in
   `README.md`, the first option in `.github/ISSUE_TEMPLATE/bug-report.yml`, `appVersion` in
   `docs/.vitepress/config.js`. Run `python versionCheck.py`. Commit, update Status below.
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

Code: `renderer/src/web/wealth/` (widget `wealth`, single instance, coins icon in the widget menu;
registered in `renderer/src/web/overlay/widget-registry.ts`; added to existing configs by a
presence check at the end of `upgradeConfig` in `renderer/src/web/Config.ts`; strings under `wealth`
in `renderer/public/data/en/app_i18n.json`; tests in `renderer/specs/web/wealth.test.ts`).

### Owner's rule: never use the trade API for this

The tracker must **not** query `/api/trade2/*` (owner doesn't want their IP rate-limited by the
trade site). A trade-search version was built and run once on 2026-12-11 and was stopped and
deleted at the owner's request. Data comes only from a stash endpoint; prices from poe.ninja.
`grep -rn "trade2\|RATE_LIMIT_RULES" renderer/src/web/wealth` must stay empty.

### Data source: the PoE1 stash endpoint, assumed to work the same for PoE2

- `GET https://www.pathofexile.com/character-window/get-stash-items?accountName=<Name#1234>&realm=poe2&league=<league>&tabs=1&tabIndex=0`
  (tab list + tab 0 items), then `tabs=0&tabIndex=<i>` for each selected tab. Auth: POESESSID
  cookie. Exactly the PoE1 contract; `stash.ts` (`readStash`) is written against it.
- The POESESSID is typed into the widget settings (stored in the local config only). The renderer
  sends it as header `x-poe-sessid`; `main/src/proxy.ts` turns that into `Cookie: POESESSID=...`
  only for the official GGG hosts and only if it is 32 hex digits.
- Pacing: ≥ 1.5 s between requests plus the endpoint's own `x-rate-limit-*` headers (own limiter
  set, not the trade one). One request per selected tab per snapshot; the Tabs view's "Read"
  checkboxes (`ignoredTabs`) skip tabs entirely.
- **Status 2026-12-11: GGG does not serve PoE2 stashes there.** The endpoint ignores `realm=poe2`
  and returns the PoE1 account (PoE2 Standard shares the name "Standard"). GGG's official API also
  documents stashes as "PoE1 only", and pathofexile2.com has no `character-window`. So every run
  checks the items: PoE2 items carry `realm: "poe2"`; a response with items but no such marker is
  PoE1, and the run stops at that first response (`RealmMismatchError`, widget shows `err_realm`,
  auto snapshots pause until a manual run). Owner's decision: if GGG enables it, we use it;
  otherwise the tracker stays unused.
- **Test after the 1.0 launch** (league with a PoE2-only name): logged in to pathofexile.com, open
  `.../character-window/get-stash-items?accountName=<Name%231234>&realm=poe2&league=<1.0 league name>&tabs=1&tabIndex=0`.
  PoE2 tab names/items with `"realm": "poe2"` → set account + POESESSID in the widget and take a
  snapshot. Also re-check https://www.pathofexile.com/developer/docs/reference for PoE2 stash
  support (OAuth would need a registered client; GGG wasn't accepting applications).

### Valuation (`value.ts`)

1. poe.ninja price from EE2's price DB (`usePoeninja().findPriceByQuery`, values in divines) ×
   stack size. Keys: uniques `{ns:"UNIQUE", name, variant: baseType}`, gems `{ns:"GEM"}`,
   everything else `{ns:"ITEM", name: baseType}`; uncut gems `"Uncut Skill Gem (Level N)"`.
2. Otherwise the price note (`~price 5 exalted`, `~b/o 1/10 divine`) on the item, else on the tab
   name, converted through ninja currency rates (setting "Value items poe.ninja doesn't price…").
3. Otherwise unvalued (counted, not added).

EE2 loads ninja prices only for leagues it marks popular on the pc realm. PoE2 Standard had exchange
items (currency, runes, essences, uncut gems...) but no uniques on 2026-12-11.

### Storage and UI

`localStorage` key `ee2-wealth-v2:<league>:<account>` → `{ tabs, items, snapshots, sessionStart }`.
Snapshots keep totals only (total, per tab, per group, counts); `items` keeps the valued items of
the last snapshot (max 3000). UI: net worth (div + ex), session change and per hour, history chart
(24h/7d/all), Tabs view (read toggles, value, share), Top items view, settings (account,
POESESSID, auto snapshot interval, default off; min value; price-note toggle; clear history).

Not done yet: a function-key hotkey to open the widget (owner prefers F-keys), character
inventories (`character-window/get-items`), i18n for other languages (they fall back to English).

## Owner preferences

- Act without asking for confirmation on this project (build, push, release); report what was done.
- Hotkeys: function keys, not numpad. F5/F9 are /hideout and /exit in the owner's trade-app config;
  F12 is reserved by Windows.
- Owner does not use LiveSplit or Exile UI.
- Keep personal details (account names, emails, POESESSID) out of this public repo.

## Status

- 2026-12-11 `1fcc9bec` Package as standalone PoE2 1.0 build: version 1.0.201, About-page links and
  updater point here, runAsNode fuse off, README header.
- 2026-12-11 Wealth tracker on the stash endpoint (see "Wealth tracker"): built, unit-tested
  (13 tests), renders in the overlay; never run against a live PoE2 stash because GGG doesn't
  serve one yet. `specs/web/client-log.test.ts` fails locally on Windows (also on upstream `dev`) but passes in CI.
- 2026-12-14 `f3c03dc7` Merged upstream **master** at v1.0.101 (upstream merged dev into master; 1.0
  data updates day 1+2, new shield types, trap fix, Assassin coin). Our version stays 1.0.201 (above
  upstream's 1.0.101). Kept upstream's macos-15 CI job. Upstream now releases from master, so take
  updates with `git merge origin/master`. Installed locally on the desktop from
  `main/dist/Exiled Exchange 2 Setup 1.0.201.exe` (/S over the official app; settings kept).
- 2026-12-17 Re-checked PoE2 stash access after 1.0: GGG's API reference still labels Account
  Stashes and Public Stashes "(PoE1 only)" (realm list: xbox/sony; poe2 only on leagues, ladder,
  characters, item filters, currency exchange). `pathofexile2.com/character-window/...` serves the
  site homepage (no endpoint). Unauthenticated curl to `www.pathofexile.com/character-window` gets a
  Cloudflare challenge, so the live test must be done logged in (browser or the widget itself).
  Live test, logged in, `realm=poe2&league=Conquerors of Wraeclast`: `{"error":{"code":2,"message":
  "Invalid query"}}`, i.e. the endpoint looks the league up among PoE1 leagues. Same with
  `league=Standard` returns the PoE1 Standard stash (PoE1 remove-only tabs such as Legion, Map
  Device Storage), confirming `realm=poe2` is ignored. **Result: PoE2
  stashes are not served after 1.0.** Tracker stays dormant; re-test only if GGG announces PoE2
  stash API support (watch the "(PoE1 only)" label in the developer reference).
- 2026-12-17 Merged upstream **master** at v1.0.103 (data update with the remaining 1.0 uniques,
  waystone tier/mod fix, map 8-mod filter, item check in the price-check window, config v37).
  Version 1.0.202. Checked against poe2wiki Cargo (`items`, `release_version="1.0.0"`, rarity
  Unique): all 62 droppable 1.0 uniques are in `items.ndjson` and every explicit line matches a
  `stats.ndjson` matcher (wiki splits multi-line stats over `<br>`; Abyssus wording differs from
  the wiki, game data is right). Not in data: Echo of Kalandra, Gatecrasher, Graveturn Bell
  (`drop_enabled=0` on the wiki). No uniques removed by the update.
- 2026-12-17 **v1.0.202 released** (first release from this repo), built by CI. The first CI run
  skipped uploads ("release doesn't exist") because the repo's default Actions token is read-only
  and can't see drafts; fixed by `permissions: contents: write` in `.github/workflows/main.yml`.
- 2026-12-19 Merged upstream **master** at v1.0.104 (Mageblood price-check stat fix #1128, new
  FullCampaign specs). Version 1.0.203, released. Prices need no repo update: EE2 fetches poe.ninja
  data live through `api.exiledexchange2.dev/proxy` (Prices.ts). Upstream `dev` also has an
  item-drop.json refresh and drops the bundled copy (fetched from the proxy); not on master yet.
- 2026-12-19 **v1.0.204**: 9 uniques were not recognised ("item.unknown"): upstream's 1.0.103 data has 14 UNIQUE
  rows with no name (data builder missed their Words), still so on upstream `dev`. Named by hand in
  `renderer/public/data/en/items.ndjson` from GGG's trade data (`/api/trade2/data/items`, unique name + base):
  Eshtera's Path, Safrin's Resolve, Zaida's Longevity (Ring), Molten Tenet (Plate Belt), Horns of Brynden, Pledge
  of Absolution, Reverie, The Biting Gale, Vow of Naoma (plain + Runemastered base). Other languages still nameless.
  Check after every upstream data update: trade-data uniques minus `items.ndjson` UNIQUE names should be empty,
  and no UNIQUE row without a name; an upstream data update may overwrite these lines (take theirs if named).
- 2026-12-19 **v1.0.205**: 70 uniques had no art (`%NOT_FOUND%`): dataParser's image_provider takes icons from
  trade listings in the old "Fate of the Vaal" league, where 1.0 uniques have none (GGG's gen/image URLs are signed,
  so they can't be built). Art for 60 of them is taken from the game files instead (patch 1.0.0.5.3:
  UniqueStashLayout -> ItemVisualIdentity.DDSFile, DDS -> PNG at 47 px per cell, as GGG's scale 1) and shipped in
  `renderer/public/images/uniques/`; their `icon` is `/images/uniques/<File>.png` in every language. Still without art
  (no name -> art link in the game data): Caged Mammoth, Demigod's Virtue, Eshtera's Path, Molten Tenet, Pledge of
  Absolution, Reverie, Safrin's Resolve, The Biting Gale, Vow of Naoma, Zaida's Longevity. Not via the trade API
  (owner's rule: rate-limit risk). An upstream data update that brings real icons replaces these lines: take theirs.
- 2026-12-25 **v1.0.206**: PoE2 **1.0.1** data (game patch 1.0.1.2.2), which upstream did not have yet on any branch.
  Added in all 10 languages: Goldshaper, Gatecrasher, Zalatl's Ire, Anoint in Blood, Bat Idol, Bloodbound Essence,
  Essence of the Sanguar, Enriched Crimson / Bloodstone Amulet, Toxic Residue, Scattered Fragments, the new
  Runeforged / Runemastered bases and unique variants, 43 stats, 11 trade ids, 3 notables, reworded lines (Winter's Bite,
  Requires no charge, trap Cooldown uses); renamed trade tags (Sanguar Oil / Resin / Thread). Icons for the uniques that
  had none come from poe.ninja's data; `images/items/` holds 4 icons from the game files (DDS there is RGBA: ffmpeg swaps
  red and blue, decode the raw pixels). Spec: `renderer/specs/Parser/patch-1.0.1.test.ts`.
  Cherry-picked upstream `dev` 75d3df6f, 949d4a76, b4fbacd1, 83b76fbf, ae47e3bf, dc19510b (Mageblood filter, normalised
  greater/perfect prices, drops); left out 1c84d62f (unfinished counter widget).
  How: dataParser in a scratch copy with `"patch"` instead of `"steam"` in config.json, then a line-by-line merge that
  only adds rows, ids and matchers (upstream's released data is built by a newer private parser: do not overwrite it with
  this one's output). The parser copy needed: pandas < 3, column names CritChance / Bosses_MonsterVarietiesKeys,
  "crafted" in MOD_TYPES, "Turkish" in the language names, forgemarked ids skipped, value-only augment matchers.
  Static trade data (`/api/trade2/data/*`) only, no trade searches. An upstream 1.0.1 data update replaces all this: take theirs.
- 2026-12-30 **v1.0.207**: merged upstream **master** at v1.0.105 (bulk exchange API deprecated: off by default, needs a login
  in the built-in browser; socket count fix for increased effect of socketed items; Counter widget; Turkish; config v38).
  Upstream's own 1.0.1 data replaces ours in every language (it has all our trade ids and ~475 more stat lines). Kept on top:
  names for the 14 UNIQUE rows upstream still ships without one (en only, icons in every language) and art for Toxic Residue /
  Scattered Fragments. Dropped: Runemastered Torment Jacket (not in game data 1.0.1.2.3) and the Wombgift trade tags (as upstream).
  Upstream now has real icons, so 59 of the 60 files in `renderer/public/images/uniques/` and RogueExileAmulet1/2 in
  `images/items/` are unused. Merge tip: `-X ignore-cr-at-eol` (some files here were committed with CRLF); resolve ndjson with
  `git checkout --theirs`, then re-apply the names.
- 2027-01-01 **v1.0.208**: merged upstream **master** at v1.0.106 (trade site's "query too complex" error explained with a link to
  the built-in browser login; note when a result list is inexact; search info popover with complexity; Shift = 10x step on
  stat rolls; Mageblood duplicate filter only on by default when the built-in browser is enabled). Only version strings
  conflicted; no game data or dependency changes.
- Next: work through the rest of the 1.0 checklist.
