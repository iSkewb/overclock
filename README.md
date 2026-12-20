# Overclock: Space Race

Multiplayer rooms (2–6 players), one shared world type, a shared Crystal Exchange, blueprints, public contracts, auctions, sabotage, and a live leaderboard.

## Play
**https://iskewb.github.io/overclock/**: create a room, share the 4-letter code, and everyone joins from that link.

To test alone with several tabs and no internet database, add `?local` to the address (https://iskewb.github.io/overclock/?local).

## How this build is hosted
- **GitHub Pages** serves `index.html` from the `main` branch (Settings → Pages → Deploy from a branch → `main` / root). `.nojekyll` stops GitHub from processing the files.
- **Firebase:** the game shares the **herd-mind** Firebase project (Realtime Database, free Spark plan) with Herd Mind. All Overclock data lives under `overclock/rooms/…`, so it never touches Herd Mind's `rooms/`.
- Players are signed in anonymously, as in Herd Mind; the database rules require it.
- **Database rules:** `database.rules.json` here is Herd Mind's rules plus an `overclock` section. Paste the whole file into Firebase console → Realtime Database → Rules → Publish. Changing rules only in this repo does nothing.

## How a match works
- Host creates a room and shares the 4-letter code; host picks 10/15/20 minutes (15 is the default) and starts.
- Everyone plays the same kind of world (the Ferrous/Glacial split and direct trades were removed in Dec 2026: haggling over fixed amounts didn't fit an economy that flows per second).
- The **Starship Yard** (🛸, $325 each) turns 1 rocket + 2 💎 crystals into a starship. Mine crystals yourself (at most 3 Crystal Mines, max level 3) or buy them on the Exchange.
- **Crystal Exchange:** one lobby-wide price (starts at $15). Buying pushes it up, selling pulls it down (a buy of 25 × players crystals moves it about 2.7×), and it drifts back toward $15 by 2% a second. You buy 10% above and sell 10% below the price. **Auto-buy** keeps 20 crystals in stock; **Auto-sell** sells everything above 40. Selling crystals from the Resources table also goes through the Exchange.
- So players affect each other through the price: if everyone builds Starship Yards, crystals get expensive; whoever over-mined can cash in. Tuning: `EX_*` constants.
- **Contracts:** from 2:30, the host's browser posts a public contract every 2 minutes (90 s to fill). It asks for about 45 seconds of the whole lobby's income.
  - The last contract always ends before the Grand Launch starts.
  - It asks for **one specific good**, announced 60 s before it opens ("NEXT: Hull plates in 45s"), so you can stockpile or pivot. The good comes from a list that changes over the match: early ore, ice, plates or fuel; mid-game plates, fuel or rockets; late rockets or starships.
  - Anyone can **Give** toward it. Goods are handed over immediately.
  - If it's filled, the reward (1.6× the goods' base value) is split by each player's share of the value delivered.
  - If it fails, anyone who delivered less than a **fair share** (target ÷ players) pays a cash fine of 50% of their shortfall, split among the players who did deliver a fair share; contributors also get back half of what they gave. (A penalty on everyone changed nothing in a race for relative net worth.) A failed exclusive contract (Contract Rights) still costs its holder 20% output for 60 s.
  - A fully built Spaceport sells for up to 2×, which is more than contracts pay. So the leaders are tempted to let others fill them, and that's the free-rider tension.
- **Auctions:** from 1:30, the host's browser runs an auction every 2 minutes, 60 s apart from contracts. A panel appears at the bottom of the screen while factories keep running.
  - **Live (2 of 3):** 20 s on the clock. Raises must be at least 10%, and any bid leaves at least 3 s on the clock (anti-snipe). Your bid is held, and refunded automatically if someone outbids you.
  - **Sealed (1 of 3):** 15 s to submit a hidden bid (you can raise it). Only an encrypted fingerprint of each bid is shared until bidding closes; then every bidder's browser reveals its bid (4 s), the host checks it against the fingerprint, the highest valid bid wins and pays, and everyone else gets their money back.
  - **Prizes:** ⚛️ Fusion Reactor and 🌋 Deep Core Drill (unique machines, one each per match, placed for free from your Build panel); 🏦 Galactic Exchange Seat (+30% on all your sales); 💾 Overclock Chip (+15% to all your machines, stacks); 📦 Rare Cache (crystals + helium-3); 📜 Contract Rights (the next contract is yours alone, including the penalty if it fails).
  - Opening bids scale with the average player's income.
  - The winner of an auction sits out the next one.
- **Sabotage** (opens at 3:00): pick a target in the Sabotage panel. Prices are a percentage of the **target's** net worth, so hitting the leader costs the most.
  - **Blockades:** aim at a blank copy of their 6×6 grid and fire a 1×1 (0.7%), 2×2 (1.5%) or full row/column (2%) strike. Machines hit go offline for 20 s (12 s for a line), and anything relying on them loses its bonus too. Your hits and misses stay on that player's targeting map, Battleship-style, but they may rearrange since.
  - **Radar 3×3** (0.5%) reveals an area without damage. **Heist** (1%) steals 8% of a resource you choose. **Embargo** (0.7%) locks them out of the Crystal Exchange for 30 s.
  - **Defenses:** a **Firewall** (1.5% of your own net worth) blocks the next attack. A **Decoy** ($60, Build panel) looks like a real machine to blockades and radar.
  - After being hit, a player is immune for 30 s. With 3+ players you can't hit the same person twice in a row.
  - Attacks are announced in the feed but anonymous. The victim can pay 1% of their net worth to **Reveal** the attacker to everyone.
- **Blueprints:** each match deals 3 of 6 special machines to everyone (cyan in the Build panel): **Satellite Works** (1×2: 2 plates + 1 of your own rare → $100 satellite), **Mass Driver** (ore/ice sell +10% per touching Drill/Harvester), **Repair Drones** (touching machines can't be blockaded), **Orbital Ring** (2×2: +20% to machines within 2 cells), **Habitat Dome** (2×2: $4/s per different kind of machine touching it), **Research Lab** (upgrades 15% cheaper, up to 2). Different blueprints make different builds best.
- **Expand (late game):** from level 3, a machine can **Expand** instead of a plain upgrade (button or **E**): same price, it takes over an empty neighbouring cell, gains the level and runs ×1.3 faster, and its new cell reaches new neighbours. It trades space for output.
- **Machine shapes:** big machines cover several cells: Foundry and Electrolyzer 1×2, Rocket Yard an L of 3, Spaceport 1×2, Starship Yard 2×2 (everything else is 1×1). Rotate with **R** or the Rotate button. On a phone, the first tap shows the outline and a tap on the outline builds it. A machine counts each different neighbour touching any of its edges once, and gets a vein or vent bonus if any of its cells covers one. A blockade on any cell knocks out the whole machine, so a big yard is a big target. A Decoy takes the shape of whatever it pretends to be (pick it while placing).
- **Every world is different:** each player gets a random **trait** (shown in the header). Each one changes what is worth building or where it fits: **Rare Belt** (6 rare mines up to level 4: you're the supplier), **Solar Belt** (Solar Arrays also boost Foundries and Electrolyzers), **Low Gravity** (Rocket Yards are 1×2), **Shipwright Guild** (starships need 1 rare, yards cost 50% more), **Machine Minds** (AI Cores reach diagonals, +30% each), **Crater Rights** (one-cell machines can go on craters), **Trade Hub** (plates and fuel sell for 20% more, so selling them can beat rockets). Each match's grid has random **deposits**, and **every player gets the same grid** that match: 3 rich veins (+60% for extractors), 2 thermal vents (+40% for processors) and 2 craters where nothing can be built. The best layout changes every match. Grids follow fairness rules: no crater in the centre 4 cells, no vein or vent in a corner, every vein and vent has at least 3 buildable neighbours, and at least one vein touches a vent.
- **Grand Launch:** the last 90 s of every match. Rockets and starships sell for ×1.5, and factories count at their full price in net worth (50% before that), so buying late never lowers your score. A countdown starts 30 s before, and the header flashes while it's live.
- **Secret objectives:** each player's browser privately picks one (Hoarder: most rockets held at the end · Broker: most value moved through the Exchange · Contractor: most contract deliveries · Saboteur: most attacks landed · Collector: most auctions won · Planner: most empty buildable cells at the end). Every objective costs you something to chase; the old Fleet Admiral and Tycoon rewarded what everyone did anyway. Only you can see yours (header, gold). At the end everyone's stats are revealed: #1 among all players in your objective's stat earns 10% of the lobby's average net worth, #2 earns 4%. Two players can draw the same objective.
- **Save and resume:** your factory is saved in your browser every 3 s. After a refresh or crash, the lobby shows **Resume match CODE as NAME**; if you closed the tab, the same button takes back your seat. Saves are deleted when the match ends.
- Highest net worth when the clock hits zero wins.

## Fairness and integrity
- **Background tabs:** each factory runs on the shared match clock. A tab that was in the background (switching to Discord, say) catches up on every second it missed as soon as it runs again, so switching tabs costs nothing.
- **Host backup:** contracts and auctions are run by the host's browser, which writes a heartbeat. If it goes quiet for 10 s (closed or throttled), the next player in join order takes over automatically.
- **Console cheating:** with Firebase set up, the game runs as a JavaScript module, so typing things like `S.cash=1e9` in the console does nothing. In local test mode the internals are exposed on purpose for automated tests.
- **Limit:** each player's browser still computes and reports its own economy. Someone determined, using the browser debugger, could still cheat. Fully preventing that needs a game server (Firebase Cloud Functions, which require the paid plan). For a friends' game this level is reasonable.

## Look
The retro arcade skin is self-contained: the pixel sprites are drawn in code (`SPRITES` + `PAL` near the bottom of the script), and the colours are CSS variables at the top of the stylesheet. The fonts, Press Start 2P and VT323 (both SIL Open Font License 1.1), are embedded, so the game works offline.

## Notes
- Each player's factory runs in their own browser; Firebase only carries room info, offers, deliveries, the feed and leaderboard snapshots (every 2s), so a match stays well within the free plan.
- Contracts and auctions need the host to stay in the game, and they don't appear in solo practice.
- In solo practice, the foreign rare can be bought from the Exchange for $25 each.

## Balance (v3, from bot simulations of 4- and 6-player matches; historical, from the two-planet version with direct trades)
- Starships use only the other world's rare. Without this, whoever built Starship Yards first used up their own rare and stopped selling, and the other world starved. With it, the two worlds end within about 10% of each other.
- Rare deposits are capped (3 mines, level 3) and starships skip the Spaceport bonus. Without these limits, trading players ended 2.5–3.7× ahead of a world without trading.
- At $325 per starship, trading players end about 1.7× ahead of a world without trading. A player who refuses to trade ends at about 60–72% of the traders, so trading is strongly rewarded without making it impossible to compete otherwise.
- The level cap is 7 (was 6). Bots run out of worthwhile purchases around minute 13–16, so 15 minutes is the default length. The contracts, auctions and sabotage in later phases will give players more to spend on late in the match.
- Limits: bots trade at a fixed $20 per rare, while real players negotiate prices. Bots also plan only one move ahead, so they tend to adopt starships all at once or not at all.


## Grand Launch (v5)
Before the Grand Launch, sensible play stopped investing about 2–3 minutes before the end, because machines only counted at 50%. With it, bots made about 10 purchases each in the last 3 minutes instead of about 1, while the final spread (first/median ≈ 1.2) and the comeback rate stayed the same. A longer, stronger window (120 s at ×2) made no meaningful difference. Settings: `LAUNCH_SECS`, `LAUNCH_MULT`.

## World traits (v5)
Trait values were set with bot simulations at roughly +7–15% each; the simulator can't resolve differences under about ±10%, so watch for a trait that wins too often. Edit them in `TRAITS`, `DEPOSITS` and `info()`.

## Balance v4 (full-match bot simulations: contracts, auctions and sabotage)
10 seeded 15-minute matches each with 4 and 6 bots, compared with an economy-only baseline. The scripts are in `sim/` (`node sim/full.js '{"players":6}'`).

| Problem found | Fix | Result |
| --- | --- | --- |
| Only ~35% of contracts filled: plates, fuel and rockets get used by players' own Rocket and Starship Yards, so contracts for them couldn't be met | Value-target contracts that accept whatever is spare at that stage; size 60 s of lobby income | 80–85% filled; failures still happen |
| ~70% of auctions unsold: opening bids scaled with the whole lobby's income | Opening bid uses the average player's income × 14 | ~82% sold |
| Auction snowball: the eventual winner took ~45% of auctions | Last winner sits out the next auction | Winner takes ~20–25%, a fair share |
| Sabotage widened the gap (first/last 1.27 → 1.71): trailing attackers paid ~7% of the leader's net worth for small damage | Prices cut to about a fifth | Gap between first and median narrows vs no sabotage; ~70% of attacks hit the leader; lobby spends ~1.5% of net worth on it |

Final numbers: first/median 1.18–1.19, and the minute-8 leader was overtaken in 5/10 (4 players) and 8/10 (6 players) matches.
Limits: the bots all use one strategy and bid from rough value estimates, and they can't model negotiation or grudges, so real players' skill differences will spread results further.

## Contract tuning (Phase 3)
All the knobs are at the top of the script: `CT_FIRST`, `CT_EVERY`, `CT_DUR`, `CT_SIZE`, `CT_REWARD`, `CT_REFUND`, `CT_PENALTY`, `CT_PEN_SECS`.

## Auction tuning (Phase 4)
`AU_OPEN_MULT`, `AU_FIRST`, `AU_EVERY`, `AU_LIVE`, `AU_SEALED`, `AU_SNIPE`, `AU_MIN_RAISE`, `AU_SEALED_CHANCE`, and each prize's opening-bid factor `f` in `LOTS`.
The 3 s anti-snipe window is tight over the internet; raise `AU_SNIPE` to 4–5 if late bids feel unfair.

## Sabotage tuning (Phase 5)
`SAB_OPEN`, `SAB_IMMUNE`, `BLOCK_DUR`, `LINE_DUR`, `HEIST`, `EMBARGO`, `FIREWALL_F`, `REVEAL_F`, and each attack's price factor `f` in `SABS`.


## Machine shapes (v6)
Added so the 6×6 grid becomes a packing puzzle: with shapes, the old end-game factory no longer fits, so you choose what to leave out. `SHAPES` near the top of the script holds the footprints.
Sim (`node sim/footprint.js '{"rareP":15}'`, plus a lookahead bot for the numbers below; economy only, 6 grids × 2 planets):

| Variant | Avg net worth | Machines built | Rocket/Starship Yards |
| --- | --- | --- | --- |
| 1×1 machines, upgrades ×3 (old) | 1.40M | 34 | ~3 / 3 |
| Shapes, upgrades ×3 | 1.17M | 24 | ~2 / 1 |
| Shapes, upgrades ×2.7 (live) | 1.70M | 27 | ~2 / 1 |

Upgrade cost growth went from ×3 to ×2.7 per level, because once space runs out, upgrades are where the money goes; "build another one or upgrade the one I have" is now a real choice. ×2.5 inflated net worth almost 2×.
Limits: the sim bot plans only a few moves ahead and trades rare at a fixed price, so treat the numbers as relative.

Follow-up (same day): with one random grid per player, the best grid scored 2.2× the worst for the same bot (1.4× with 1×1 machines), so now everyone shares one grid per match. The Spaceport shrank from a T to 1×2: as a T the bots built it in 7/16 games, as 1×2 in 16/16. Decoys copy the footprint of the machine they imitate, so radar can't tell them apart by size.

## Replayability pass (v7)
Traits, objectives, contracts and Expand were changed so that matches differ in *what* is worth building, not only where. Sim numbers (`sim/footprint.js`, lookahead bot, economy only, noisy at about ±15%):
- Traits vs no trait: Rare Belt +8%, Solar Belt +2%, Low Gravity +21%, Shipwright −2% (its real value is needing half the rare in trades, which the sim can't see), Machine Minds +20%. Trade Hub at +40% plate/fuel prices was +35% and Crater Rights (any machine on craters) +30%, so they were cut to +20% plate/fuel prices (about +12%) and one-cell machines only (about +10–17%). Trade Hub bots skip Rocket Yards entirely, which is the point.
- Expand: requiring room for every upgrade past level 3 cut net worth by 68% (too harsh). As an option with ×1.3, bots expanded about 10 times a match and built 22 machines instead of 26: a real space-or-output choice, net worth +11%.
- Contracts with one specific good used to fill only ~35% of the time; the 60 s warning, smaller size (45 s of income) and bigger reward (1.6×) are meant to fix that, but the bot sim can't model stockpiling, so watch the fill rate in play.

## Blueprints (v8)
Tuned with `sim/footprint.js '{"bp":["driver"],"growFrom":3,"growOpt":1,"growX":1.3}'` (greedy bot, 8 grids × 2 planets; baseline 1.17M):
Mass Driver at +25%/neighbour doubled net worth, so it's +10% (+22%); Habitat Dome $4/s per kind (about +10–18%, bots build one); Satellite Works at $100 (+5%, built about half the time); Orbital Ring is neutral for the greedy bot because it can't plan a placement around it, so humans should do better. Research Lab and Repair Drones can't be valued by the bot (indirect effects). Watch for any blueprint that every player always buys.

Note: `sim/footprint.js` still models rare as a fixed-price trade between two planets, so its numbers predate the one-world Exchange.

## Territory mode (prototype, territory.html)
A separate mode on one shared grid (10×10 for 2 players, 14×14 for 3–4, 16×16 for 5–6). The only placement rule: a new machine must share a side with one of your own machines. Territory is never tracked; space you wall off is yours because no rival machine can touch it.
- Chain: Ore Drill (on ore) → Foundry (1×2, touching a Drill) → Rocket Yard (L, touching a Foundry). Crystal Mines sit on crystal and sell for $12. Solar Arrays +30% to touching producers. Pylons ($15) only extend reach: walls and blocks.
- Strike: destroy any rival machine except a base, cost $40 + 40% of its value, 40 s cooldown. The owner gets 50% of its base cost back to rebuild, so a gap on a shared border becomes a race.
- Jump: twice per match, build anywhere at ×2 cost (so nobody is boxed in for good).
- Map: one quadrant generated and rotated 4 ways, so corner starts are equal; 5–6 players add two edge starts.
- Bots (host adds them in the lobby) fill seats and are run by the host's browser. Test with `territory.html?local&speed=20`.
- Bot games (Dec 2026): a 4-player 14×14 map is about 66% built by minute 6 and 79% by minute 12, so the land grab is the first half and border fights the second. Rooms share overclock/rooms/ with classic matches, marked kind:'territory'; the classic lobby redirects them.
- Fixes after the first comparison (Dec 2026): **Shield** ($150) blocks one strike on itself or a touching machine, then recharges 60 s (the attacker still pays). **Meteor** every 3 min, announced 30 s ahead on the most evenly contested empty cell; nobody can build there until it lands, then it is rich ore (Drill ×3). **Auction** every 3 min (first at 2:30): a 20 s live auction for a Fusion Reactor (+60% to touching producers), late bids extend to 5 s; the winner places it from the shop (touch rule applies). **Fair opening**: 15 s map preview before the clock starts, and one build every 2 s for everyone (bots too), so clicking speed matters less.
- Bot game after the fixes (4 players, 12 min): 3 meteors, 3 auctions ($199–$890), 20 strikes with 1 blocked by a shield, map 86% built.

## Balance pass (Dec 2026, bot playtests)
- Classic sim (sim/footprint.js with rareP 9, which is roughly where the Exchange settles when several players sell): with upgrade prices = build prices, the lookahead bot built **no Rocket or Starship Yards** in 8/8 games; upgrading raw Drills/Harvesters (cheap base) beat every processor. New `UP_BASE` (upgrades only): Drill/Harvester 35, Foundry/Electrolyzer 40, Rocket Yard 130, Starship Yard 500, Spaceport 100. Result: yards in 8/8 games, starship yards in 4/8, net worth ×2 (auctions and contracts scale with income).
- Trade Hub (plates/fuel +20%) fell to −11% after that; now +4% on everything you sell except Exchange crystals (sim +16%, within noise of the other traits: Low Gravity +6%, Machine Minds −1%). Sim option `hubAll`.
- AUTO sell is the default (sells a good unless one of your machines or the next/open contract needs it); buttons cycle AUTO → ALL → off.
- Territory: same idea (`UP_BASE` drill 45, foundry 60, yard 160): Rocket Yards went from a negative to a positive link with winning in bot games. 6-player edge starts ended ~1.35× the average because the corners' edge ore sat next to them; home ore is now a small field on each base's inner diagonal (edge starts back to ~1.0–1.1×).

## Late-game pass (Dec 2026)
Bot sim showed income going flat ~6-8 min into a 15 min match: the 6x6 grid filled and every machine hit level 7.
- **Land:** the board is now 8x8. You start with the 6x6 core; the 4 border strips (6 cells, one deposit each) are bought by clicking them ($3k, x4 per strip). Corners open with both neighbouring strips. Land counts toward net worth like machines.
- **Level cap 7 -> 10.** Sim (`node sim/footprint.js`, land and cap 10 are now defaults; `{"land":0,"maxLv":7}` = old): buys in the last 3 min 0 -> ~30, builds 24 -> 47, avg end net worth 2.5M -> 7.4M. The sim no longer applies a payback rule by default (machines count at full value at the end); `{"payback":1}` restores it.
- **Sabotage:** blockades/radar cost seconds of the target's income (b1 2 s, b4 4 s, line 5 s, radar 2 s). A landed blockade pays the attacker 50% of the target's estimated lost output (struck machines' share of invested cash x income x duration), capped at 80% of the price.
- **Objectives:** 5% / 2% of average net worth (was 10% / 4%).
- **Territory:** a strike salvages 25% of the wrecked machine's value for the attacker.
- **Upgrade best (B):** a button under your cash buys the cheapest upgrade that adds output (skips starved/unsupplied/blocked processors, boosts, ports, decoys); hovering it outlines the machine.
- Grids where bots skip rockets: the lookahead bot also skips them on 2 of 5 grids yet scores 8.8M-12.2M (vs 10.4M-17.8M with rockets), so it's a layout-dependent strategy, not a generator bug. Left as is.
- **Trait draft + starter kits:** Start game opens a draft (room.state 'draft', room.draft {order,pool,turn,until,picks}); players pick in turn (12 s, host auto-picks on timeout), lowest net worth last match first. Pool = players+2 traits. Kits (KITS) are free machine tokens / cash. Trade Hub is now +2%. "Rematch in this room" on the results screen returns everyone to the room (a new draft pulls in players still on results). Sim: `'{"trait":"x","start":50+kit}'` (6 grids, greedy, noisy): vs no trait + $120: Rare Belt -1%, Minds -1%, Hub +7%, Crater Rights (no kit) +17%, Low Gravity -5%, Solar -12%, Shipwright -11%.
