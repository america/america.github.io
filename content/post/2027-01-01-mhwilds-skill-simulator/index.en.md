---
title: "Monster Hunter Wilds Skill Simulator (Browser-Based, No Ads)"
date: 2027-01-01T08:40:00+09:00
draft: false
description: "A browser-based Monster Hunter Wilds armor set and skill simulator powered by HiGHS WebAssembly. Supports separate weapon/armor skills, additional skill search, elemental resistance constraints, transcendence slots, and crafting materials."
tags:
  - monster-hunter
  - ai-development
cover:
  image: "cover.en.png"
---

I built a browser-based skill simulator for **Monster Hunter Wilds** and hosted it directly on this site. All optimization runs locally in your browser via HiGHS WebAssembly (MILP), with no sign-up, no backend server, and no ads. (The simulator UI is currently in Japanese.)

<div style="text-align:center; padding:24px 16px; margin:20px 0; background:#f5f6fa; border-radius:16px;">
  <a href="/mhwilds-sim/"
     style="display:inline-block; width:100%; max-width:360px; padding:16px 20px; background:#c27824; color:#fff; text-decoration:none; font-size:18px; font-weight:bold; border-radius:12px;">
    Open Skill Simulator (Free)
  </a>
  <p style="margin:10px 0 0; font-size:14px; color:#555;">Runs in-browser with HiGHS WASM · No ads · Conditions &amp; loadouts saved locally</p>
</div>

## Features

* **Separate Weapon & Armor Skills**: Matches MHWilds slot rules by separating weapon skills and armor/series/group skills. Supports production weapon presets (slots + innate skills) as well as Artian weapon series/group skills.
* **Additional Skill Search (More Skills)**: Automatically checks which extra weapon, armor, or series/group skills can still fit on top of your current build, with one-click addition and re-search.
* **Minimum Elemental Resistance Constraints**: Set minimum thresholds for Fire, Water, Thunder, Ice, or Dragon resistance, accounting for resistance skills (+6 / +12 / +20) and decorations.
* **Transcendence Slot Support**: Toggle expanded slots for Rarity 5 and Rarity 6 armor pieces.
* **Crafting Materials & Unlock Conditions**: Click any armor piece or charm in the results to view required materials, zenny cost, and special unlock sources (side missions, item trades, support ship, arena coins, Arch-Tempered quests, and events).
* **Local Persistence**: Excluded decorations, owned decoration counts, custom charms, search conditions, and saved loadouts are stored in browser `localStorage`.

## Source Code & CLI

The full source code, including the Python CLI and local server version, is available on GitHub under GNU GPL v3:

* Repository: [america/mhwilds-sim](https://github.com/america/mhwilds-sim)

## Credits & Licenses

* Equipment, skill, decoration, and charm data: [EXXXI/WildsSim](https://github.com/EXXXI/WildsSim) (MIT License)
* Crafting material data: [LartTyler/mhdb-wilds-data](https://github.com/LartTyler/mhdb-wilds-data) (GNU GPL v3)
* In-browser MILP solver: [highs-js](https://github.com/lovasoa/highs-js) (MIT License)
