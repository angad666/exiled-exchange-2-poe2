# ![Perfect Jewelers Orb](./renderer/public/images/jeweler.png) Exiled Exchange 2 — PoE2 1.0 build

This is [Exiled Exchange 2](https://github.com/Kvan7/Exiled-Exchange-2) by Kvan7 (the Path of Exile 2
fork of [Awakened PoE Trade](https://github.com/SnosMe/awakened-poe-trade)), built from its latest
source with fixes for Path of Exile 2 1.0 items. Hotkeys, settings and behaviour are the same as the
official app.

**Download:** grab `Exiled-Exchange-2-Setup-1.0.201.exe` (or newer) from the
[latest release](https://github.com/angad666/exiled-exchange-2-poe2/releases/latest) and run it.
Installing over the official app keeps your settings. Windows may show a SmartScreen warning
because the installer isn't code-signed: click *More info → Run anyway*.

Updates for this build come from this repository's releases, not the official one.

### What's different from the official release

- Includes the official app's unreleased 1.0 preparation (its `dev` branch).
- **Wealth tracker** (coins icon in the widget menu): stash net worth over time, per-tab breakdown,
  top items and currency per hour, valued with poe.ninja prices. It reads your stash the way PoE1
  trackers do (pathofexile.com stash endpoint + your POESESSID). GGG doesn't serve PoE2 stashes
  there yet; until it does, the tracker says so and stays idle. It never uses the trade site.

## Moving from POE1/Awakened PoE Trade

1. Download latest release from [releases](https://github.com/angad666/exiled-exchange-2-poe2/releases/latest)
2. Run installer
3. Run Exiled Exchange 2
4. Launch PoE2 to generate correct files
5. Quit PoE2 and EE2 after seeing the banner popup that EE2 loaded
6. Copy `apt-data` from `%APPDATA%\awakened-poe-trade` to `%APPDATA%\exiled-exchange-2` to copy your previous settings
  - Resulting directory structure should look like this:
  - `%APPDATA%\exiled-exchange-2\apt-data\`
    - `config.json`
7. Edit `config.json` and change the value of "windowTitle": "Path of Exile" to instead be "Path of Exile 2", otherwise it will open only for poe1
8. Start Exiled Exchange 2 and PoE2

## FAQ

<https://kvan7.github.io/Exiled-Exchange-2/faq>

## Tool showcase

| Gem                                                | Rare                                                 | Unique                                                   | Currency                                                     |
| -------------------------------------------------- | ---------------------------------------------------- | -------------------------------------------------------- | ------------------------------------------------------------ |
| ![Gem Check](./docs/reference-images/GemCheck.png) | ![Rare Check](./docs/reference-images/RareCheck.png) | ![Unique Check](./docs/reference-images/UniqueCheck.png) | ![Currency Check](./docs/reference-images/CurrencyCheck.png) |

### Development

See [DEVELOPING.md](./DEVELOPING.md)

### Acknowledgments

- [awakened-poe-trade](https://github.com/SnosMe/awakened-poe-trade)
- [libuiohook](https://github.com/kwhat/libuiohook)
- [RePoE](https://github.com/brather1ng/RePoE)
- [poeprices.info](https://www.poeprices.info/)
- [poe.ninja](https://poe.ninja/)

![graph](https://i.imgur.com/MATqhv7.png)
