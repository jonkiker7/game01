# Star Rotor: Design Document

The living record of what Star Rotor is, what it is trying to be, and **why** it is the way it
is. The code says *what* the game does; this file says *why*, so the game keeps one consistent
vision as it grows.

**How to use this file**

- **Before proposing new ideas, features or balance changes, read this file first.** Ideas should
  fit the pillars and rules below. If an idea breaks one, say so plainly and explain the trade-off,
  rather than quietly drifting from the vision.
- **Update it in the same pull request as any change to design or balance,** with a dated line in the
  Decision log saying what changed and why. Keep the sections describing the *current* game
  accurate (replace outdated text, don't pile on).
- The owner's own words are quoted where they set direction. Quotes are the strongest evidence of
  intent; follow them over guesses.
- Numbers here are the current tuning. Exact values live in the code (`src/game/Tuning.ts`,
  `src/game/run/Run.ts`, `src/base/Save.ts` and the enemy files); if they disagree, the code
  wins and this file should be corrected.
- The progress tracker (a claude.ai artifact) holds the Codex (every enemy, mission, power-up and
  upgrade with stats and pictures) plus test items. This file holds the reasons and the vision.

---

## 1. The vision

> "A top-down helicopter game like Desert Strike or Jungle Strike for the Sega Genesis. Instead of a
> military helicopter the ship would be more of a 'space' helicopter and the environment would be
> alien planets. You should be able to boost, shoot machine guns, and shoot missiles. The graphics
> and style should look similar to the game Hades." (the first design brief)

> "I want this to be more like an arcade style shooter, where the fun part is unlocking new weapon
> types, fighting different enemies, and getting more powerful … like a roguelike game similar to
> Hades."

**Star Rotor is a phone-first, arcade roguelite twin-stick shooter.** You fly a twin-rotor
"space helicopter" over alien planets from a top-down camera, clear a run of short missions, fight
each planet's boss, and come back to a retro-futuristic space station to spend salvage, talk to the
crew and launch again.

### Pillars (in priority order)

1. **Feels great on a phone.** The left thumb moves the ship; the right thumb is free for the gun, missile,
   boost, rolls and Nova. Sessions are short, it runs at 60 fps on a phone, it's readable on a small
   screen and it plays in landscape. Every feature must work on a touch screen first.
2. **Flying is the fun.** Movement, boosting, barrel rolls and weaving through attacks are the core skill.
   Enemies and planets are designed to make you *fly well*, not to make you stand and trade hits.
3. **Arcade clarity and fairness.** Every attack is telegraphed (red lanes, landing rings, glowing
   tells). Enemies only shoot while on screen. Hits are judged by what the screen shows. Deaths should
   feel like your mistake, not the game's.
4. **Roguelite growth.** Each sortie you get stronger (power-ups, Armory weapons); between sorties
   you get permanently stronger (Rook's upgrades, ships). "It feels like I'm building a more powerful
   ship each time, instead of just changing what I have."
5. **Every planet plays differently.** "I want them to each feel different. Not just the enemies
   looking different, but also the way you play it based on their attacks and behavior."
6. **Hades-inspired presentation.** A painted, high-contrast look with ink outlines, a hub full of
   characters you talk to, and portraits with expressions.

### Influences

- **Desert Strike / Jungle Strike:** the top-down helicopter, mission objectives across a map, rescue and
  escort jobs.
- **Hades:** the run structure, home-base hub, NPC conversations, power-up choices, boons that
  build on each other, Mirror of Night style permanent upgrades, and the dash as a dodge with
  invulnerability, plus the art direction.
- **Control (Remedy):** the huge on-screen title cards at the start of each mission.
- **Diablo / Fallout 1–2:** the station's rectangular rooms seen from an isometric camera.
- **Mass Effect + classic astronaut:** the pilot's look, "tactical but not too serious".
- **Blade Runner:** the (prototype) cyberpunk planet's endless towers and flying cars.

---

## 2. Terminology (agreed 2026-11-25)

Use these words on screen and when we discuss the game. In conversation the owner may use the casual
alternatives; they mean the same thing.

| Term | Meaning | Casual alternatives |
|---|---|---|
| **Sortie** | One whole run, from launch to death, return or victory | run |
| **Mission** | Each stage of a sortie (including the boss and the bonus round) | round, encounter |
| **Sector** | The player-facing name for the place a mission happens | arena, mini-level |
| **Contract** | A job taken from BOLT's board at the station, done during a sortie | NPC mission, base mission |
| **Upgrades** | Permanent improvements bought from Rook at the station | perks (old name) |
| **Power-ups** | Picks offered during a sortie (from power orbs) | in-run upgrades |
| **Power orb** | The reward that floats in after a cleared mission | reward orb (old name) |
| **Gates** | The doors out of a sector that let you choose the next reward | |
| **Salvage** | The currency (⬢), earned in sorties | scrap |
| **Station** | The home base | base |
| **Planet** | A biome with its own look, enemies and boss | level, biome |

---

## 3. Core loop

1. **Station.** Walk the pilot around the station, talk to the crew, buy upgrades (Rook), ships (Pip),
   suits and helmets (Juno), take a contract (BOLT), check the leaderboard, then launch from the hangar.
2. **Sortie.** Fly through the three planets in order: Jungle, Desert, Ice. Each planet has
   - (jungle only) 3 easy **warm-up** missions,
   - 4–5 regular **missions** of different types, no type repeating within a sortie,
   - its **boss**, then
   - a **bonus round** (45 s: kill drones and swarmers for extra salvage).
   After each cleared mission a **power orb** offers a power-up, +Armor, salvage or Armory weapon, and
   **gates** let you pick what the next reward will be.
3. **End.** Shot down, a failed mission, returning to base from the pause menu, or beating the Frost
   Wyrm. Salvage earned is banked, the score goes on the leaderboard, and you go back to step 1 a
   bit stronger.

Failing a mission ends the sortie just like being shot down ("When you fail a mission it should be
like dying"). The exception is the bonus round: dying there only costs its bonus, and you start
the next planet with at least 75% armor.

---

## 4. Controls and feel

- **Left stick:** move (on-screen joystick, left thumb).
- **GUN:** hold to fire; drag the thumb off the button to aim (twin-stick). "I really like the feel of
  the twin stick."
- **MSL (missile):** hold to charge, drag to aim; an aim line grows with the charge (inspired by Hades'
  bow). Short charge = close range, almost in front of the ship. 3 missiles carried, each
  recharging in 5 s one after another, shown as pips around the button.
- **Dashes:** a blue ring around GUN (it moves and resizes on its own in the layout editor); tap anywhere on it to
  dash that way *on screen*, at any angle. How the ship moves depends on its facing (it keeps facing its aim):
  within 45° of the nose it's the long, fast **boost** (160 speed); within 45° of the tail a quick
  **backflip** (the ship loops nose-up over the top); otherwise a **barrel roll** to that side. The
  flip and roll are quicker dodges (115 speed, slowing gently, about 65 units of travel; the boost
  reaches a similar distance but is faster). All four share the boost charges and cooldown
  (Twin Thrusters adds charges, Afterburner speeds it up) and give brief invulnerability; Ramjet
  and the boost-charge upgrades (Frost/Flame/Arc Burst) fire on every dash. Keyboard: arrow keys
  dash, WASD moves.
- **Loadout column (Hades-style):** down the left edge in sorties, an icon per slot (primary weapon,
  secondary weapon, boost, armor, nova; "other" appears once it has something) showing what's
  fitted (the weapon's shape, its element's colour) with **+N** power-ups taken for that slot. The
  pause menu lists power-ups grouped by slot, each with its own icon: a base shape in its slot's
  colour (bullet, missile, chevrons, shield, nova star) plus a corner badge for the kind of upgrade
  (faster, bigger, +1, recharge); element ones take the element's colour (Cryo Rounds = blue bullet).
- **NOVA:** a big blast around the ship. 10 s cooldown after firing, shortened by dealing damage.
- **Camera:** top-down at a fixed angle with the ship flying high (5× its original height). The default
  camera distance is 1.25×.
- The control layout was tuned by the owner in the dev panel's layout editor (buttons tilted along the
  thumb's arc). The UI scales with the screen, and a UI SIZE slider is in the pause menu.
- **Landscape only, by convention:** the browser can't force it, and the owner chose to keep it that
  way (2026-11-30).

**Rules that came from playtesting:**
- **Missiles weave, but land where aimed (2026-12-09).** The zig-zag fades in after launch and out
  before the target, so the aim line still shows where the missile ends up; on the way it can stray
  up to about 2.4 units either side of the line (less for short shots and Siege Bombs).
- **Hits are judged on screen.** Guns fire level at flying height; a bullet hits a ground enemy if it
  crosses where that enemy *looks* on screen. Missiles hit anything in their on-screen path, and
  enemy shots hit you when they cross the ship on screen. This lets the ship fly high while combat
  still feels exact.
- **Enemies only attack while on screen.** No off-screen damage. Rooted plants only *start* an attack
  while visible.
- **Every attack has a tell:** red lanes (Vulture, Sandworm breath), a guide line (Lancer beam), landing rings (bombs), glowing or
  swelling (swarmer dive, Thornbloom, Sporecap, Pulsar).

---

## 5. The world and story

**Status: placeholder.** The owner wants to write the real story; the current text is a stand-in
("I'd like to think of and define the story instead of locking it in now").

- **Placeholder setting:** the space station *Halcyon* orbits a system overrun by an alien
  infestation (placeholder name: "the Bloom"). The pilot's placeholder callsign is VESPER; players now
  enter their own name with BOLT.

### The Swarm (enemy fiction, set 2026-12-02)

> "The drones are the primary 'alien life form' and the swarmers are the minions that attach
> themselves to local flora and fauna. They should be a biomechanical alien. Not fully defined as
> organic or mechanical, but the swarmers latch on and control/mutate the planetary life."

- **Drones:** the Swarm itself, biomechanical and on every planet.
- **Swarmers:** small minions that latch onto native plants and animals and mutate them. On every
  planet.
- **Hives:** Swarm nests that release swarmers. On every planet; they are the targets of the
  "destroy the hives" missions.
- **Infected natives:** each planet's own creatures, taken over by swarmers. Each planet has at least
  one; they give the planet its identity.
- **Killing an infected creature stops the infection spreading.** "Freeing" creatures is saved for the
  bosses, eventually: beating a boss frees it, symbolising the planet being saved (not built yet).
- **Visual rule:** infected creatures show lumpy Swarm growths with glowing nodes. Enemy colours are set
  per planet so they always stand out against the terrain (orange in the jungle, purple in the
  desert, crimson on ice).

### The crew (station NPCs)

| Name | Role | Where | Does |
|---|---|---|---|
| **BOLT** | Info-desk robot | Concourse | Directions (green guide arrow), contracts board, mission tutorials, flight training, pilot name, hard mode, game reset |
| **Rook** | Quartermaster | Armory | Sells permanent upgrades; buys them all back for 75% of their cost (a respec) |
| **Juno** | Outfitter | Boutique | Sells pilot suits and helmets (try-on preview) |
| **Pip** | Mechanic | Hangar Bay | Sells and swaps ships |

Conversations are Hades-style, with portraits, moods and choices. The owner plans to supply portrait art
(`public/portraits/<name>/<mood>.png`). Sealed rooms (Med Bay, Deck 4, Cargo Bay 2) are reserved
for future crew or story.

---

## 6. Planets

Each planet must play differently: different enemy behaviour, not just different colours.
**Constant on every planet:** drones, swarmers and hives. **Unique per planet:** the native
creatures, the boss, the look, and how hard it is.

| | Jungle | Desert | Ice |
|---|---|---|---|
| Order | 1st (where you learn) | 2nd | 3rd (final) |
| Missions | 3 warm-ups + 4, boss, bonus | 5, boss, bonus | 5, boss, bonus |
| Enemy health | ×1 | ×1.5 | ×3 |
| Enemy damage | ×1 | ×1.5 | ×3 |
| Spawns | ×1.5 | ×2.5 | ×3 |
| Wave enemies | drones 5 : swarmers 3 : Thornbloom 1 : Sporecap 1 (no Pulsars) | drones, swarmers, Vulture, Stink Beetle + 1 extra flyer | drones, swarmers, Snow Owl (weight 4), Frost Drifter + 1 extra flyer: about half of spawns are owls |
| Native | Thornbloom, Sporecap (plants) | Carrion Vulture, Stink Beetle | Snow Owl, Frost Drifter |
| Boss | Jungle Titan | Sandworm | Frost Wyrm |
| Enemy colours | orange `#fe8200` / red `#fe002f` | purple | crimson |
| Look | green plateaus, purple canyon fog, palms, pink flowers | sandy mesas, cacti, basalt columns, lilac haze | snowfields, blue crevasses, pines, glow toned down |

**Flyers and ground units (every planet except the jungle):** each mission picks **one extra flyer**
(Lancer, Sniper or Mine Layer) to go with the planet's natives, and **one ground unit** (Pulsar or
Shield Crawler). The ground unit is placed at the start like towers: 3 on the corridor maps, 5 on the
others (halved by the enemy-count trial), never replaced, never in waves or patrol groups. Crawlers
walk and turn their shield only within a 30-unit radius of their spot (`crawlerTether` in the
patrol settings; 0 = static) and count as rooted (their bombs share the 4-at-once tower limit). The
jungle is the exception: its two plants are its ground units, both in every mission (the garden).

### Jungle: learn to fly
> "The enemies are more stationary since the infected ones are more static plants. That could help
> the player learn to fly more at the start of the game."

- No Lancers, Snipers, Mine Layers, Crawlers or Pulsars. The threats are its own two plants
  (Thornbloom and Sporecap) to weave between, plus the constant Swarm. Pulsars were dropped
  because two jungle plants are enough, and a third rooted type made the maps feel crowded.
- **The garden**: every jungle mission plants about one infected plant per 5,000 square units of arena
  (about 3 on the corridor maps, up to about 11 on the big ones), warm-ups get just 1–3, and the very
  first mission of a sortie gets none. Before the garden, plants came only from waves (and felt too
  sparse). The garden started at one per 900 (20–60 plants) after the owner asked for "3 or 5 times
  more", was halved to one per 1,800 because that was too many, especially in warm-ups, then thinned
  to one per 2,500 because it still felt dense, then halved again to one per 5,000 (warm-ups 1–3)
  because the start was still too hard. Garden plants don't hold up waves, are not on the radar, only start attacks
  on screen, and at most 4 rooted enemies attack at once. That makes a dense garden a maze, not a wall.
- **Patrol groups (since 2026-12-11)** on the six patrol missions, not hybrid: the jungle has no
  special flyers, so each group is a drone and a swarmer pair (3 enemies), one group per 5,000 square
  units, at least 4, with no waves; plants come only from the garden. Warm-ups, Survive and Defend
  keep the waves below.
- Jungle waves are mostly flyers: drones 5, swarmers 3, Thornbloom 1, Sporecap 1 (each plant 1 wave
  spawn in 10). Plants in waves appear ahead of you and never leave, so at 2 in 5 they piled up,
  worst on the corridor maps, where Cargo has you fly the same path several times.
- **Jungle Titan:** a rooted plant colossus; only its open, moving pod takes full damage. In its second
  phase it summons a Thornbloom (it used to be a Pulsar).

### Desert: keep moving (direction suggested, not final)
- **One ground unit per mission** (Pulsars or Crawlers; see the rule above). The owner wanted at least
  one tower type on every desert map, without breaking "keep moving".
- **Patrol groups (trial since 2026-12-11; every number below is per planet in `TUNING.patrolsJungle`,
  `patrolsDesert`, `patrolsIce` in `src/game/Tuning.ts` and the dev panel's Gameplay → Patrols; on for
  every planet), instead of waves** on Rescue, Escort, Sabotage, Hold,
  Cargo and Destroy the Hive. Enemy numbers follow the map's size: one group per 5,000 square units
  of flyable map (5,500 on the corridor maps, Escort and Cargo), at least 3, and 7.5% more per
  mission number.
  **Hybrid (on):** the groups are the mission's special kinds only (the Vulture and the mission's
  extra type); drones and swarmers still arrive in waves and attack as before (wave size adjustable).
  A group is one kind (`kindsPerGroup` 1, was 2): a single enemy, or a pair of swarmers. Only
  flyers patrol; the ground unit is placed at the start.
  - Each group has a nest (40+ apart, 85+ from where you arrive) and flies a 4-point loop about
    45 units out at 14 a second (a lap of about 15 s, smaller where the map is narrow), its members
    spread 7 apart so they never stack.
  - It attacks when you come within 45 units, or when you shoot one. There's no limit on how many
    groups attack at once (a limit of 2 left groups sitting and watching you without attacking).
  - Leash: it gives up once you're 70 units from its nest and flies home. The short leash is what
    keeps fights local: with 100, crossing the middle of Rescue pulled in up to 7 groups.
  - A wiped-out nest refills after 15 s, only while you're 90+ units away (off screen).
  - Survive and Defend keep waves (they're about enemies coming at you), plus the waiting enemies below.
- **Enemies waiting at the start (Survive and Defend):** about one per 6,000 square units (2–9; a swarmer pick is a pack of 5),
  from this mission's wave types, spread around the arena at least 85 units from where you arrive.
  They hover asleep until you come within 75 (about the screen's edge) or shoot one, don't hold up
  waves, and aren't replaced.
- Waves are ×2.5 (the jungle is ×1.5): up to 5 enemies' worth at once in the first mission, 7–8 later,
  one more about every 1.8 s. The desert felt empty next to the jungle, which has its garden on top.
- Carrion Vulture: circles, then dives down a red lane, wheels round and dives again at where you are
  now (a fresh red lane). It attacks
  twice as often when you're below 40% armor, so it punishes a wounded pilot.
- **Sandworm:** tunnels under a dust cloud and can only be hit above ground. Sweeping sand breath,
  quicksand sinkholes. It has a fixed ring arena with a canyon-free middle. Health 2700 (before planet
  scaling), and its attacks hit hard: emerge 44, breath 10 per tick, sinkhole 12.
- **Stink Beetle:** the desert's second native, a big, chubby beetle flying nose-up on small,
  fast-buzzing wings (see-through panels with one shared drawn texture, plus a faint copy at the
  other end of each beat as a blur). It lobs a stink glob at where you're heading (up to 40 away; a
  red ring marks where it lands); each bursts into a cloud 40 across (radius 20) that hangs for 6 s (at most 3
  per beetle). Inside a cloud you're **poisoned**: 2 damage every half second (before the planet's
  multiplier), lasting 2.5 s after you leave. The armor bar turns green while poisoned; poison ticks
  don't flash the screen. The clouds fence off ground, which fits "keep moving".
- Stingwing remains a liked idea for a later native.

### Ice: read the battlefield (direction suggested, not final)
- **Frost Drifter:** the ice planet's second native, a big slow blimp-like creature whose cone of
  freezing mist slows you so the owls can catch you. One dodge clears the cone; it's a big target to
  fight on its own between sprays.
- Snow Owl: nearly invisible until it attacks (can't be targeted while hidden), then fans of ice
  feathers.
- **Crowded from the start:** waves use a 3× spawn multiplier (desert 2.5×).
- **Patrol groups like the desert's** (hybrid: drones and swarmers in waves, the specials in groups)
  on the same six missions, but denser: one group per 3,500 square units, at least 5 (desert 5,000
  and 3). Groups mix owls (weighted 4×), Drifters and the mission's extra flyer. Ice still opens with more enemies alive than the desert on every mission type.
- **Survive and Defend** keep waves plus waiting enemies (one per 2,000 square units, at least 18,
  both halved by the enemy-count trial), weighted like the waves so mostly Snow Owls.
- One ground unit per mission (Pulsars or Crawlers), like the desert.
- **Frost Wyrm:** a flying ice serpent (the owner wanted a *flying* final boss after two ground bosses).
  Frost breath slows you; an ice ring has 4 gaps to fly through; it shatters segment by segment and
  splits in two below half health.
- Other liked native ideas exist (all three of the original ice suggestions).

### Neon City (prototype only, not in sorties)
A cyberpunk night planet seen with `?city`: the ground is skyscraper rooftops, the canyons are streets
far below with flying cars, and there's magenta and cyan neon. "I don't want to do anything further with
this planet at the moment."

**Adding planets:** the owner is considering several more. Each one only loads when it's played, so adding
planets doesn't slow the game down; keep each planet's draw cost within the jungle's budget.

---

## 7. Enemies

**Fewer, tougher enemies (trial since 2026-12-09).** Every count below is halved and every enemy has
double health: wave caps (and waves arrive half as often), hives, garden plants, desert Pulsars and
waiting enemies, swarmer packs (3, not 5), warm-up drone squads and the Hive's swarmers. Saboteurs
still come in pairs. On top of the doubling, flyers have 2× again (4× their base health) and towers
(hives and rooted plants) ×0.75 (1.5× their base). Healing orbs drop half as often (upgrade bonuses
unchanged).
Bosses and mission objectives (the big hive, the fortress and its pylons) are unchanged, and so is
how hard enemies hit. The owner felt like they were "in a field of bullets"; the aim is to fight each
enemy in turn, with time to rest between fights. The numbers live in `TUNING.enemies` (count 0.5,
health 2, flyerHealth 2, towerHealth 0.75, healDrops 0.5): set them to 1 to undo it.
On top of that, every enemy (bosses included, not mission objectives or mines) has 1.1× health
and deals 1.1× damage (`strength` and `damage` in the same block; dev panel: Gameplay → Enemy strength).

| Enemy | Role | Notes |
|---|---|---|
| Drone | Constant, air | The Swarm. Circles and fires single orbs |
| Swarmer | Constant, air packs | Glows hot, then dives and explodes on contact. Softened after playtests (slower, longer tell, half damage) |
| Hive (small) | Constant, objective | Releases swarmers (at most 4 of its own, 12 in all). Replaced the old turret towers |
| Lancer | Common, air | Stops and charges (a red glow grows at its nose, thin red guide line), then sweeps a red laser beam 30° across you: from 10° to one side (random) to 20° past. 50 long, 2 thick; 6 damage on contact, then every 0.5 s in the beam. The beam stops at your ship, with sparks. A red Rail Lance-style muzzle flash (always red, whatever your element) flickers at its nose while it fires; no nose glow the rest of the time |
| Sniper | Common, air | Laser track → freeze → very fast shot. A thin, dim line and one shot; the Lancer's beam is thick, bright and sweeps |
| Mine Layer | Common, air | Loops and drops proximity mines |
| Shield Crawler | Common, ground | Front shield wears down and shatters; lobs bombs with landing rings (the bomb role moved here from towers) |
| Pulsar | Desert and ice (placed at the start only), rooted | Two-arm spiral; weaker when clustered (so a pile of them isn't instant death) |
| Thornbloom | Jungle native, rooted | Petals open (tell), then lobs a seed bomb with a landing ring, about every 3–4 s, like the old towers. Bombs stay up 1.2–2 s (close shots arc higher). No thorns |
| Sporecap | Jungle native, rooted | Puffs 3 big spore clouds in a fan toward you, landing near, middle and far, which hang in the air for 5 s: space to fly around, not bullets |
| Carrion Vulture | Desert native, air | Lane dive, then a second dive re-aimed at you: an 18-wide lane, just inside its wingtips, 22 damage (the red lane is exactly where it hits). 100 health (2.5× its first 40) |
| Snow Owl | Ice native, air | Hidden, then reveal and feather fans |
| Stink Beetle | Desert native, air | Big slow beetle (120 health). Throws a stink glob (red landing ring) every 4–5 s that becomes a 40-wide cloud for 6 s; inside, you're poisoned for 2 damage per 0.5 s, lasting 2.5 s after you leave |
| Frost Drifter | Ice native, air | Huge slow gas bag (120 health, about 4× a drone). A red cone (45 long, 70° wide) warns for 1 s, turning slowly after you, then freezing mist fills it for 1.2 s without turning: 2 damage per 0.3 s tick and a 2 s chill (45% speed, the Wyrm's slow). Rests 4–5 s between sprays. Immune to Cryo |

**Design rules for enemies**
- **Flyers are the main enemy type** ("keeping in mind that the primary enemy types should be flying").
  Ground and rooted enemies add texture.
- New enemies should be built on what an existing enemy does, so each planet's roster is new but readable
  (the Thornbloom builds on the tower/Pulsar, the Vulture on the Lancer).
- Flying enemies are drawn 1.5× bigger for readability; their attacks are not scaled up.
- Flyers that are flying freely (chasing or circling, not mid-attack) wander a little at random
  (about 8 units a second, on a smooth, changing heading) and push apart so they keep about 5 units
  between them, edge to edge. They still mostly come at you; they just don't stack in one spot.
  Mid-attack moves (dives, beams, sprays) are never nudged, so warnings stay accurate. Tunable under
  Gameplay → Enemy wander and spacing.
- Rooted enemies and hives never stand under a tree canopy (or a pine, cactus or hoodoo). They're
  placed in the open so you can see and shoot them. The big hive (Destroy the Hive) and the Sabotage
  fortress go in the middle, or on the nearest open ground to it. Small hives stand at least 24 apart.
- A Vulture or any other dasher must have a lane telegraph; a beam (Lancer) must show a guide line first. Bombs must have a landing ring.

**Mini-bosses (pinned):** the Skyreaver (flying gunship) and the Juggernaut (tank) were the original
bosses. They're no longer used as planet bosses; the plan is to scale them down as mid-run mini-bosses.
How that works is undecided.

---

## 8. Missions

**Warm-ups** (the jungle only, always first). They exist because playtesters found the start too hard.
"I need some easy missions to ease players in." Never more than 3 enemies at a time.
- Eliminate the Threats (always the first mission: 2 drones, then 3, and no plants)
- Knock Out the Hives
- Salvage Sweep
- Rescue the Pilots
- Swarm Hive (a central hive tower releasing swarmers)

**Regular missions:**
- Destroy the Hives (big arena, hunt them down)
- Survive the Swarm
- Rescue the Crew
- Defend the Generator
- Escort the Convoy (left-to-right corridor)
- Sabotage the Fortress (pylons, then the fortress)
- Hold the Zones (3 zones, radius 18; stay inside for 8 s to capture each)
- Deliver the Cargo (corridor; capacity depends on the ship)

**Boss**, then **Bonus Round**.

**Mission rules**
- Arena size fits the mission: big for hunting hives, tight for swarms. The corridor map is used
  only where it improves the mission (convoy, cargo); "the arena should make sense with the mission
  type".
- No mission type repeats within a sortie. Each planet has at least one hive mission.
- Objectives (crew, cargo, hives) start at least ¾ of a screen away from where you arrive, so
  they're never trivially under you.
- Protect missions (generator, convoy) have health bars and a real failure.
- Every sector is freshly generated: an organic arena edge, mesas and canyons, bridges that ground
  enemies and the convoy know how to cross, and a dark tree (or mesa) border fading to black.
- The mission title card is huge (85% of the screen, inspired by Control). The game is frozen while it's up,
  and enemies arrive just as it fades.

---

## 9. Progression and economy

### During a sortie
- **Power-ups:** pick 1 of 3 after a cleared mission. The families are Gun, Missile, Boost, Hull, Nova,
  Arc (lightning), Cryo (ice) and Plasma (fire), plus Duos that need two families (Hades' Duo boons).
- **One element per projectile (owner, 2026-12-09).** Bullets carry at most one element (Arc,
  Cryo or Plasma Rounds), and so do missiles (Warheads); bullets and missiles may differ, so the
  Duos still work across them. Once bullets have an element, the other elements' Rounds are no
  longer offered; instead an occasional **switch card** ("Switch to Plasma Rounds") changes the
  element and keeps the level, so a level-2 Cryo player is never offered a level-1 Plasma. At most
  one switch card per offer, in about half the offers. Switching away leaves the old family's
  extras (Frostbite, Meltdown, Duos) idle until you switch back.
- **Element levels 1–5 (owner, 2026-12-09).** Rounds and Warheads go to level 5, and every element
  grows by about the same amount: roughly 1×, 1.5×, 2.1×, 2.7× and 3.3× its level-1 strength. Each
  grows in more than one way (damage, duration, reach, number of enemies hit). Level 3 is where
  each starts to spread: Cryo Rounds freezes chill their neighbours, Plasma Rounds catch nearby
  enemies, Arc chains to more enemies, and Cryo and Plasma Warheads reach past the blast. The card
  shows that level's numbers. The tables are in `src/game/run/Elements.ts`.
- **Resistances (owner, 2026-12-09).** Enemies can resist an element's *status* (chill and freeze,
  burning, lightning jumping to them) until your element level is high enough; the hit's damage
  still lands. A resisted hit gives a dull grey puff.
  - **Planet climate:** every enemy on the ice planet resists cold, and every enemy in the desert
    resists heat (level 3 needed). The jungle has no climate resistance.
  - **Natives:** the Snow Owl never freezes and the Carrion Vulture never burns. The Sporecap (damp)
    resists fire to level 3.
  - **Swarm types:** hives resist freezing, and Pulsars and Shield Crawlers resist lightning (level 3).
  - **Bosses** give in only to level 5, and some never to their own climate: the Frost Wyrm never
    freezes, the Sandworm never burns, and the Jungle Titan (a plant) burns from level 3. A frozen
    boss thaws in half the time (1.5 s at most).
  - Boost charges (Frost, Flame and Arc Burst, up to level 4) follow the same rule, so they can break
    level-3 resistance but never a boss's.
- **Armory weapons** replace a weapon and then *build on it*: once you take one, later offers enhance it
  rather than offering to switch back. The options are:
  - primary: Scatter Cannon or Rail Lance;
  - secondary: Cluster Bomb or Swarm Rockets;
  - boost charges: Frost, Flame or Arc Burst, released on every dash: a 27.5 ring (Arc reaches 44)
    that hits each enemy for 60 (half a full missile, × missile damage upgrades; Arc +15 per level),
    plus its freeze or burn.
- **Rewards and gates:** a power-up, a weapon, +Armor (+10% maximum armor for the sortie, then a heal
  of 30% of it) or salvage.

### Run tracker (2026-12-10)
- Every sortie counts as a run (winning, being shot down or leaving early; flight training doesn't).
- Back at the station, a card pops up: **SORTIES FLOWN**, the number ticking up by one as a new
  tally mark is chalked in. The first time you beat the game it adds "GAME BEATEN IN N RUNS!"
  (BOLT's hard-mode offer waits until the card closes); after that it notes "First beaten on
  run #N".
- A **Sortie Log** chalkboard in the Pilot Quarters (filling the west wall) shows the
  run count, tally marks, and the run you first beat the game on (plus total wins). Walk up and
  press READ for the card. Saves from before this started don't know the first-win run, so they
  just say GAME BEATEN.

### Ships (play styles, 2026-12-02)
Each ship flies differently (`applyShipLoadout` in `src/game/run/Upgrades.ts`):

| Ship | Style | Loadout |
|---|---|---|
| **Manta** (starter) | All-rounder | Machine gun and lock-on missiles, 100 armor, carries 2 cargo |
| **Atlas** | Heavy hitter | Scatter Cannon and lobbed Siege Bombs (wide blast, no homing), 160 armor, 18% slower, slower boost, carries 4 |
| **Valkyrie** | Speed | 15% faster, quick boost, Arc Burst and ramming on every boost and roll, lighter gun, 80 armor, carries 3 |
| **Kestrel** | (Not designed yet) | Same as the Manta for now. Suggestion: precision ship (Rail Lance, Swarm Rockets, low armor) |

### Rook's upgrades (permanent, 2026-12-02)
These are a plain list, a Hades Mirror of Night *inspiration* without the A/B slot pairs. Every upgrade has
several levels, and each level costs about **1.8× the last** (2.5× for the strongest: Second Wind
and Twin Thrusters). Buying everything costs about 22,000 salvage. The owner asked for "more that you
can spend salvage on" and "multiple levels that get exponentially more expensive".

- **Hull:** Hull Plating, Reactive Armor, Field Repairs, Second Wind (Hades' Death Defiance)
- **Weapons:** Gun Calibration, First Strike, Expanded Rack, Nova Capacitor
- **Flight:** Tuned Thrusters, Twin Thrusters (extra boost charges; Hades' extra dash)
- **Economy:** Scavenger Protocol, Tractor Beam, Requisition (reroll power-up offers)

Prices are first guesses and need tuning against real salvage income.

### Other unlocks
- Juno sells suits and helmets (cosmetic).
- **Contracts** from BOLT: Retrieve, Hunt (an elite "alpha") and Uplink, paying salvage. Bounty, Courier,
  Specimen scan and Clean sweep are kept as possibilities.
- **Hard mode:** after beating the Frost Wyrm, BOLT offers enemies ×1.75 for more points, with a badge
  by the launch button.

---

## 10. Score and leaderboard

- **Score:** damage dealt (1 point per damage) + mission clear (1,000; boss 2,500) + time left
  (30 points per second) + protection bonus (health left on a generator or convoy).
  It's balanced so that "you should still be more motivated to quickly complete the mission" than to
  farm damage.
- A score breakdown is shown after each mission and at the end.
- **Shared online leaderboard** (Firebase), arcade-style top 10, on the wall in the Concourse,
  tilted toward the camera so players can read it.

---

## 11. Art and audio direction

- **Hades-inspired painted toon look:** rim lighting, ink outlines and a strong silhouette, with an alien palette
  (from the owner's reference image: greens, blues, purples and pink flora).
- **Terrain:** "the 'ground' is the top of large flat-ish rocks"; you see down into canyons for depth.
  Trees and plants sit on top. The terrain is placeholder geometry for now; the owner plans Blender
  models.
- **Readability beats realism:** the enemy colour scheme is chosen per planet to contrast with the
  terrain (after playtesters struggled to see enemies, they became orange). Glow was toned down on
  ice because bloom hid enemies.
- **Look settings live in the dev panel, per planet**, for anything artistic: sun, rim colour, fog, glow and
  vignette. Anything about performance (shadows, glow quality) is global.
- **Station:** retro-futuristic and huge. You see a few rooms of a vast station, with sliding sci-fi doors, a grand
  Concourse, stairs, shafts in the floor and planets out the windows. Walls fade only when they hide the
  pilot.
- **Ships:** the Manta is the owner's own Blender model. Ships are white or blue with twin wing-mounted
  rotors, and their engine flames grow with the throttle.
- **Weapon effects: one comic-book language, a different look per weapon (owner, 2026-12-09).**
  Every weapon's effects share a Hades-like comic style: sharp, angular, irregular shapes and paths,
  flat colour in hard bands (no soft gradients), and only the white-hot core glows. **No outlines on
  effects: only solid objects get outlines.** Within that, each weapon looks clearly different. The
  source art is in `art/vfx/` (Blender scripts and `.blend` files, one texture sheet per weapon);
  preview them on `vfx.html`.
  - **Machine gun:** traditional orange/yellow, from the owner's Pinterest board (a stylised
    muzzle-flash tutorial and a 2D FX reel). Muzzle flash: a forward cone with spikes and small
    curved slashes, 4 drawings at random, about 6 frames per shot, drawn over the ship's nose so the
    hull never hides it (bigger and longer since 2026-12-09: it was hard to see). Tracer: a jagged, tapered streak
    with a needle tip and a white-hot, orange head that cools along the tail into neon pink and a
    black smoke tip, like the missile trail. No two bullets look alike (owner, 2026-12-09): each
    picks one of 4 drawings (straight, one gentle kink, a soft zig-zag, a small step; two break off
    a tail dash) with a
    random length, width and mirroring. Hits: a 4-frame spark star on enemies, big enough to read on a
    phone (doubled, owner 2026-12-09) and at varied sizes,
    sometimes with a second small spark beside it; a flash and breaking ring on the ground.
  - **Scatter Cannon (2026-12-09):** everything short, fat and chunky. Pellets are blunt slugs
    with a stubby tail (4 drawings), the muzzle blast is a wide fan of stubby spikes with lumps
    flung ahead, and hits are round "pops" that burst into flying chunks instead of thin sparks.
  - **Rail Lance (2026-12-09):** everything long, straight and precise. The bolt is a ruler-straight
    lance with a diamond head and chevrons riding along it, the muzzle fires a needle spike
    through shockwave rings, and a hit is a sharp X slash with a ring snapping outward (it pierces,
    so the hit is a cut, not a burst).
  - **Elements recolour the weapon (owner, 2026-12-09):** the same shapes in the element's
    colours. Fire (default) is yellow/orange into pink and black; **Cryo** is an icy white core,
    bright baby blue, violet and a deep indigo tail; **Plasma** is a white core, red and hot pink
    with no yellow at all, and black smoke; **Arc** is white and electric yellow with no orange,
    and an electric purple tip at the tail (owner, 2026-12-09: plasma looked too like fire, arc too
    like cryo). Bullets
    follow the Rounds element, missiles (trail, flame, BOOM and the rocket's nose, fins and
    stripe) the Warheads element. Palettes are in `art/vfx/palettes.py`.
  - **Missiles (and Swarm Rockets, Siege Bombs, bomblets):** rarer, so more elaborate. The rocket
    zig-zags in sharp straight legs, side to side and up and down, and its trail follows that path.
    The trail is mostly yellow and orange, cools into neon pink, and ends in black, broken-up smoke.
    It is widest just behind the rocket and tapers to a thin wisp at its far end, so it never ends
    in a wide smoke sheet at the launcher. The rocket itself is a solid model (so it gets the ships'
    toon shading and ink outline): a faceted cream body, hot-pink nose and X fins, a yellow band and
    a dark nozzle, barrel-rolling as it weaves. Made in Blender (`art/models/missile.py`), loaded
    from `public/models/missile.glb`.
    Comic flame on the rocket, a launch burst, and an 8-frame BOOM (white flash, pink/orange burst,
    fire cloud with flying shards, cooling into black smoke chunks) with lingering smoke puffs.
  - **Each missile weapon has its own rocket and effects (owner, 2026-12-09),** same family look
    and element colours, from `art/vfx/ordnance_fx.py` and the models in `art/models/missile.py`:
    - **Swarm Rockets:** slim three-finned darts with quick, tight zig-zags, a thin dashed trail of
      diamonds and small 4-point sparkle pops instead of a full BOOM (a volley stays light).
    - **Cluster Bomb:** a fat banded canister with the missile trail and BOOM; you see its bomblets
      thrown out of the blast, spinning, and each goes off in a quick POP with rays and a ring.
    - **Siege Bomb:** a heavy teardrop bomb with box fins, no motor flame, a lazy wobble and a thick
      lumpy smoke trail; it lands in the BOOM plus a jagged ground slam and a broken shockwave
      ring with flying rocks.
- **Audio:** retro-future synthwave music. Player weapons sound mechanical ("more like actual guns than
  lasers"); enemy weapons sound alien and electronic. Boss music is lower and darker, not faster
  (like a Mario dungeon). The owner plans to supply custom sounds (slots are ready).

---

## 12. Technology and performance

- **Stack:** three.js + TypeScript + Vite, deployed to GitHub Pages and installable as a Home Screen app
  (it auto-updates to the latest build).
- **Phone-first budget:** keep 60 fps on the owner's phone. Bloom is the biggest cost, so there are
  quality modes (full bloom, light bloom, halos, off). Terrain shadows can be baked.
- **Model budget** if moving to Blender models (rules of thumb for mid-range phones, 2026-12-01):
  player ship 3–8k triangles, regular enemy 1–3k (swarmers under 1k), boss 10–25k, tree 300–1,500,
  bush 50–300, rock 100–600, station NPC 3–6k. Keep the total on screen at 150–300k triangles and
  under about 300 draw calls. Use instancing (a few shared models per planet), GLB with compressed
  meshes, KTX2 textures, about 100 MB of textures in total, and a shared toon palette texture
  rather than realistic texture sets. Today's code-built jungle plants are about 2–2.5k triangles each.
- **Effects are one texture sheet per weapon and one draw call per kind of effect:** the machine
  gun draws from `public/vfx/gun_fx.png` (1024², ~100 KB), missiles from `public/vfx/missile_fx.png`
  (~150 KB) and the Swarm, Cluster and Siege extras from `public/vfx/ordnance_fx.png`. Each rocket
  kind is one instanced mesh plus its outline, drawn only while one is flying. Tracers, sparks, bursts and missile models are instanced, and all missile trails share one mesh;
  when several explosions go off at once the extras draw less (see `Effects.missileExplosion`).
- Far-off enemies are hidden; rooted ones far away also stop thinking.
- **Dev tools:** `?dev` panel (look, tuning, control layout, skip to planet or boss, reset). URL
  parameters for testing are documented in the README.
- **Future:** a possible move to Unity for Steam or app-store release was discussed (2026-11-30) but is
  not planned yet.

---

## 13. Lessons from playtesting

These come up again and again; keep them in mind for every new enemy or mission.

- **The start must be gentle.** New players struggled, which led to the warm-ups, flight training, BOLT's
  tutorials and softer swarmers.
- **Readability problems are the most common complaint:** enemies were hard to see (now orange and 1.5× bigger),
  aiming wasn't obvious (now in the tutorial), and the ship-full state was unclear (now a SHIP FULL!
  box).
- **Difficulty overshoots easily.** The desert and ice went to ×2 and ×3 and then had to come back to
  ×1.5 and ×2. Change difficulty in small steps.
- **Tune bombs by speed before radius.** Tower bombs needed several tries: radius 20, then twice the
  original speed.
- **Stacked hazards kill instantly,** like several Pulsars on top of each other or a Pulsar firing as you
  spawn. Dampen clusters and add grace periods.
- **"Too similar" enemies feel like filler,** like the Sniper and Lancer. Every enemy needs its own
  distinct answer from the player.

---

## 14. Open questions and parked ideas

**Waiting on the owner**
- The real story, callsign and dialogue; portrait art; custom sounds; room signs.
- The Kestrel's play style.
- The desert and ice identities beyond their natives (second natives such as the Stingwing).
- Freeing bosses at the end of a planet (story beat).
- How mini-bosses (Skyreaver, Juggernaut) slot into a sortie.
- What's behind the sealed station rooms.

**Parked ideas** (not committed)
- Heat-style difficulty modifiers
- Daily seeded sortie
- Arena hazards (spore geysers, collapsing bridges, wind)
- Elite enemy variants
- Crew keepsakes
- Branching sortie map
- Achievements
- Controller support
- Photo mode
- Settings and save backup
- Fuel (shelved for the arcade feel)

---

## 15. Decision log

Newest last. Each entry is what was decided and why.

- **2026-11-18** three.js + TypeScript, phone-first, hosted on GitHub Pages. The owner wanted to play on
  their phone easily.
- **2026-11-18** Twin-stick aiming for the gun *and* the charged missile (Hades bow). It felt better than
  fixed-forward fire.
- **2026-11-18** Missiles hit whatever they cross on screen (and lock on). Charged shots kept missing.
- **2026-11-18** Ship flies 5× higher; towers half-height, hit by screen position. To keep the camera view
  and enemy readability while combat stays exact.
- **2026-11-18** Manta chosen from 4 twin-rotor designs (bigger fans, a tail).
- **2026-11-18** 3 missiles recharging one at a time (now 5 s). Pips around the button, no countdown ring.
- **2026-11-18** No fuel; health only. Arcade feel first.
- **2026-11-18** Roguelite structure with a Hades-style hub. "The most fun and the best for mobile."
- **2026-11-19** The station was redesigned as rectangular rooms (Diablo/Fallout style) around a
  Concourse with BOLT. It feels like one corner of a huge station.
- **2026-11-19** See-through walls (not cutaways); later they only fade when they block the pilot.
- **2026-11-19** Different ship stats deferred (ships cosmetic for now). Revisited 2026-12-02.
- **2026-11-20** Six new enemy types, two random types per planet at first, to learn each pairing.
- **2026-11-20** Barrel-roll buttons beside BOOST, as another dodge and flying mechanic.
- **2026-11-22** Swarmers softened. They were too fast and too deadly.
- **2026-11-24** Mesa-and-canyon terrain from the owner's references.
- **2026-11-25** Terminology agreed (section 2).
- **2026-11-25** A new generated sector every mission, with organic edges and a snaking corridor for
  horizontal missions.
- **2026-11-25** Nova gets a 10 s cooldown, shortened by damage dealt. It could be spammed.
- **2026-11-25** Failing a mission ends the sortie, the same as dying.
- **2026-11-25** Score system and shared leaderboard; mission clocks; Deliver the Cargo with ship cargo
  capacity.
- **2026-11-25** Pulsars weaker when clustered, with fewer arms. Stacked Pulsars were instant death.
- **2026-11-26** First-launch flight tutorial, BOLT's flight training and mission tutorials. Playtesters
  didn't know how to aim.
- **2026-11-26** Enemies turned orange (`#fe8200` / `#fe002f`), and the palette made switchable per planet.
  Enemies were hard to see.
- **2026-11-27** Warm-up missions at the start of a sortie (Hades-style ramp). Playtesters found it too
  hard.
- **2026-11-28** Bonus round after each boss.
- **2026-11-28** Three planets per sortie (Jungle → Desert → Ice), each with its own boss: Jungle Titan
  stays the jungle's. The Skyreaver and Juggernaut were pinned as future mini-bosses.
- **2026-11-28** Armory weapons build on what you have ("building a more powerful ship").
- **2026-11-28** Boost charges (Frost, Flame, Arc), made nearly Nova-sized so they actually hit.
- **2026-11-28** Look settings made per planet in the dev panel; performance settings stay global.
- **2026-11-29** Planet difficulty eased to desert ×1.5 and ice ×2 after overshooting.
- **2026-11-29** Shield Crawler's shield wears down and shatters. Players couldn't kill it.
- **2026-11-29** Hard mode offered after beating the game.
- **2026-11-30** Frost Wyrm as the ice boss (the owner wanted a flying final boss).
- **2026-11-30** Split Shot bullets do 60% damage each (they had been doubling damage).
- **2026-12-01** Objectives spawn at least ¾ of a screen away; busier jungle; tougher hives.
- **2026-12-01** Neon City prototype built, then parked.
- **2026-12-02** **The Swarm fiction:** drones are the alien, swarmers infect local life, and drones,
  swarmers and hives are constant across planets. Each planet gets infected natives.
- **2026-12-02** Towers became **hives** that release swarmers; the bombs moved to the Shield Crawler.
  The towers' mortar role didn't fit the Swarm.
- **2026-12-02** Natives: Thornbloom and Sporecap (jungle), Carrion Vulture (desert), Snow Owl (ice).
- **2026-12-02** **Per-planet play identity:** the jungle is stationary plants, to teach flying.
- **2026-12-02** Ships got play styles: Manta all-rounder, Atlas heavy hitter, Valkyrie speed.
- **2026-12-02** Rook's upgrades expanded to 13 levelled upgrades with exponential prices (a plain list,
  not Hades' A/B pairs).
- **2026-12-02** **The jungle garden:** 20–60 planted plants per jungle arena; plants only attack on screen,
  at most 4 at once; drones twice as common as swarmer packs. The jungle had felt full of swarmers
  and empty of plants.
- **2026-12-02** This design document was started, to keep the vision consistent across sessions.
- **2026-12-02** Jungle garden halved (one plant per 1,800 square units, at most 30) and warm-ups cut to
  3–5 plants. 20–60 was too many, especially in the warm-ups, which should stay easy.
- **2026-12-02** No garden in the first mission; the Thornbloom drops its thorns and lobs a seed bomb
  every 3–4 s; the Sporecap puffs 3 bigger clouds at different distances. The first mission still felt
  too hard, the Thornbloom's thorns plus bombs were too much, and the Sporecap felt like it was doing nothing.
- **2026-12-02** Plants, Pulsars and hives are placed clear of tree canopies and other tall props. A
  Thornbloom had spawned in the middle of a giant tree.
- **2026-12-02** The side-thruster flames are half as long during the hangar takeoff. They looked
  about twice too long there. In-flight flames are unchanged.
- **2026-12-02** No Pulsars on the jungle (waves, garden or the Titan's summons): its own two plants
  are enough. Garden thinned to one plant per 2,500 square units. Jungle waves are now drones 5 :
  swarmers 3 : Thornbloom 1 : Sporecap 1, down from 2 plants in 5. Plants felt dense everywhere,
  most of all on Deliver the Cargo's narrow corridor.
- **2026-12-02** Thornbloom bombs stay in the air at least 1.2 s (was 0.65 s), so point-blank shots
  can be dodged; short shots arc higher instead of drifting. The 2 s maximum, and other mortars
  (Shield Crawler, bosses), are unchanged.
- **2026-12-02** Jungle garden halved again: one plant per 5,000 square units (about 3–11 per mission),
  and 1–3 in warm-ups (was 3–5). The plants, especially early on, still made the jungle too hard.
- **2026-12-02** The desert felt empty: its waves were the jungle's without the garden. Desert spawns
  raised to ×2.5; each desert mission starts with some of its enemies waiting asleep around the map;
  Pulsars are the desert's one tower type, placed at the start (3 on corridor maps, 5 elsewhere) and
  never replaced (no Pulsars in desert waves).
- **2026-12-03** The big hive and the Sabotage fortress move to the nearest open ground when the
  middle of the arena has trees (a hive had spawned on top of one). Small hives stand at least 24
  apart (two had spawned right next to each other). Carrion Vulture health 40 → 100: it went down
  too easily.
- **2026-12-09** New machine gun effects, made in Blender from the owner's reference board: toon
  muzzle flash, tracer rounds and hit sparks (enemy and ground), replacing the glowing capsule
  bullets and sphere flashes. The Manta's gun muzzles moved from under the fans to the nose (the
  hull hid the flash), so bullets now start about 3 units further forward. Scatter and rail keep
  their old look for now; the effects code takes any colour sheet, so they can get their own later.
- **2026-12-09** Comic missile effects (owner): missiles zig-zag in sharp legs, side to side and up
  and down, with a trail that follows the path and cools from yellow/orange into neon pink and black
  smoke; new launch burst, exhaust flame and comic explosion (also used by bomblets). The old soft
  smoke puffs behind missiles are gone. Rule set by the owner: all weapon effects share a Hades-like
  comic style but each looks different, and only solid objects get outlines, never effects.
- **2026-12-09** Effects polish (owner): bullets felt identical, so the tracer is now 4 drawings,
  some with sharp zig-zag kinks, picked per bullet with random length, width and mirroring (still
  one draw call); enemy hit sparks vary more in size and sometimes double up. Missile trails now
  taper from widest behind the rocket to thinnest at the far end, instead of swelling into a wide
  black sheet near the ship.
- **2026-12-09** Missile model (owner): the plain capsule-and-cone rocket is replaced by a faceted
  comic rocket made in Blender, in the trail's colours (cream, hot pink, yellow), with X fins that
  read from above and a barrel roll as it weaves. About a third bigger than before so it reads
  from the game camera. It's the first model loaded from a file (glTF); everything else is still
  built in code.
- **2026-12-09** Effects performance and readability (owner): enemy hit sparks doubled in size (hard
  to see). Cluster Bomb (5 bomblets) felt slow, so explosions now share a busy budget: when several
  go off together, the extras skip their smoke puffs and widest glow and share out embers and
  debris; a Swarm volley shows launch bursts for the first two rockets only. All rockets in flight
  are now one instanced mesh plus one outline (2 draw calls in all, was 8 per rocket); the outline
  stays, since batched it costs almost nothing.
- **2026-12-09** Tracers (owner): kinks were a bit too angular, so they're about half as deep; the
  tail now cools from orange into neon pink and black smoke, tying the gun to the missile palette.
  Texture-only change, so it costs nothing at any bullet count.
- **2026-12-09** Elements (owner): bullets and missiles each carry one element at most; other
  elements come back only as level-keeping switch cards. It made no sense for one bullet to freeze
  and burn, and a level-1 offer of a second element after level 2 of the first felt wasted. The
  machine gun and missile effects now recolour per element (cryo baby blue and violet, plasma red,
  arc cyan and purple), from per-element versions of each effects sheet (~100–150 KB each, loaded
  only when that element is taken).
- **2026-12-09** Scatter Cannon and Rail Lance get their own effects (owner: "similar but
  different"): chunky slugs, a fan blast and bursting pops for the Scatter; a chevroned lance,
  a needle-and-rings muzzle and X-slash hits for the Rail. Both take the element colours. Plasma
  is now red and pink with no yellow, and Arc yellow and white with no orange, so neither looks
  like fire or cryo. The machine gun's muzzle flash is ~40% bigger, lasts twice as long (0.1 s)
  and draws over the hull, and the missile launch burst is bigger and slower (owner: couldn't
  see them).
- **2026-12-09** Swarm Rockets, Cluster Bomb and Siege Bomb get their own rockets and effects (owner:
  every weapon similar in feel but visually different). Swarm: slim darts, tight fast zig-zags, a
  dashed trail and sparkle pops. Cluster: a fat canister whose bomblets are thrown out visibly and
  POP. Siege: a heavy finned bomb with a smoky trail and a ground slam with a shockwave ring.
  Bomblets now go off 0.2-0.45 s after the blast (was 0.12-0.37 s) so you can see them fly.
- **2026-12-09** Element levels and resistances (owner). Rounds and Warheads go to level 5 (were 2),
  and every element grows at the same pace (level 2 used to nearly double Arc and Cryo Rounds but
  add only a third to Plasma). Levels grow damage, duration, reach and enemies hit, with spreading
  from level 3. Enemies now resist elements: the ice planet's resist cold, the desert's heat
  (level 3), natives more, and bosses need level 5 (the Frost Wyrm never freezes, the Sandworm
  never burns). Bosses can now be frozen (briefly) at level 5; before, they could only be chilled,
  and Frost Burst no longer chills bosses.
- **2026-12-09** Trial: half as many enemies everywhere, each with double health (bosses and mission
  objectives unchanged). Fights felt like a field of bullets; the aim is one enemy at a time with
  rests in between. The owner may revert it: `TUNING.enemies` count and health back to 1.
- **2026-12-09** Trial tuned after play: flyers twice as tough again, towers (hives, plants) at 75%,
  healing orbs drop half as often, and saboteurs back to pairs (one at a time made Defend and Escort
  too easy). The trial felt better; flyers went down too fast and towers were the slog.
- **2026-12-09** "SHIP FULL!" moved from under the objective panel to the bottom centre of the screen,
  bigger and blinking. It was hard to notice up in the corner.
- **2026-12-09** The Repair reward (heal 40%) became +Armor: +10% maximum armor for the rest of the
  sortie and a heal of 30% of it. You never know whether you'll need a repair, so a power-up was
  always the better pick; +Armor is worth taking even at full health.
- **2026-12-10** HUD: the mission box moved from beside the radar to the top centre (the boss bar
  sits under it), and the score shrank to half size, beside the salvage count under the armor bar.
  The score was in the most prominent spot but matters least mid-mission.
- **2026-12-10** The mission box is wider (420) and at the very top, with the clock on the progress
  line, so it takes two lines, not three. The fps / quality readout moved to the bottom centre and
  the sound button sits just right of the box.
- **2026-12-10** Barrel rolls are relative to the ship's nose again (left roll = the ship's left), not
  screen left/right (2026-11-24); the owner prefers it. BOOST became a wide crescent like the roll
  buttons turned on their side, so it can sit over GUN in the owner's new button layout.
- **2026-12-10** Directional dashes replace BOOST and the two rolls: four crescent buttons around GUN
  dash in screen directions, and the ship's facing picks the move (boost toward the nose, backflip
  toward the tail, barrel roll to the side). One shared cooldown; the forward boost stays longer and
  faster, the other three are quicker dodges. The owner wants boosting to be more of a skill.
- **2026-12-10** Dash buttons show two wide stacked chevrons instead of double-arrow characters, at the
  owner's request.
- **2026-12-10** The owner's own control layout is the default: the dash ring is turned 25° to follow
  the thumb, GUN and NOVA are a little smaller (0.85×), and MSL sits higher, left of the ring.
- **2026-12-10** Rolls and backflips carry the ship about twice as far (roughly 34 → 65 units): kick
  95 → 115 and they slow down less during the dodge. The owner found them underwhelming, not enough
  to get clear of attacks.
- **2026-12-10** Default layout updated to the owner's tweak: bigger dash crescents (1.55–1.6×).
- **2026-12-10** Default layout: MSL moved down beside the dash ring and NOVA further left, per the
  owner's layout.
- **2026-12-10** Sandworm: 3× health (900 → 2700 before planet scaling) and 2× damage on all its
  attacks (emerge 44, breath 10 per tick, sinkhole 12). The owner found it too easy.
- **2026-12-10** Ice planet: enemy health 2× → 6× and damage 2× → 4× (3× and 2× what they were),
  bosses included; planets now set health and damage separately. Snow Owls are 4× as likely in the
  ice waves (about half of all spawns): the owner saw only about one per mission.
- **2026-12-10** The four dash buttons became one blue ring around GUN: tap anywhere on it to dash
  that way, a full 360°. It is blue to set it apart from the purple NOVA, with no icons, and it
  follows GUN's place and size. Facing still picks boost, roll or backflip.
- **2026-12-10** Dash ring made thinner (inner edge moved out) so there's a clear gap between it and
  GUN.
- **2026-12-10** Default layout: MSL bigger (1.3×), MSL and NOVA nudged, per the owner's layout.
- **2026-12-10** The mission box narrows on smaller screens (and beside a notch) so there's always a
  gap between it and the armor bar; up to 420px wide as before.
- **2026-12-10** Mission objectives (salvage crystals, crew, cargo, zones…) are always placed at least 10
  units inside the arena's edge, and healing orbs from wrecks outside the edge float back inside:
  a Salvage Sweep crystal had spawned out in the trees where the ship couldn't reach it.
- **2026-12-10** Run tracker: a tally card after every sortie and a Sortie Log board in the Pilot
  Quarters, so players know how many runs they've flown and how many it took to beat the game.
- **2026-12-10** Rook's shop has a "Sell Back All Upgrades" row: every permanent upgrade returns 75%
  of what it cost (two taps to confirm), so players can respec without losing all their salvage.
- **2026-12-10** The dash ring is no longer tied to GUN: it's its own item (DASH RING) in the layout
  editor, moved and resized about its own middle. Owner's layout: MSL 1.35× at 181/39, NOVA 1.15× at 271/8.
- **2026-12-10** Dash ring 1.5x thicker (band 28 -> 42 units, growing outward so the gap to GUN stays):
  the owner's thumb was missing the thin ring and dashes didn't always register.
- **2026-12-10** The ship can't be hurt once a mission or boss is beaten (until the next one starts):
  the Jungle Titan's last bombs were still landing after it died and hitting the owner.
- **2026-12-10** Coming back from a sortie when a new build went live: the reload now lands straight at
  the station with the run tally (no TAP TO START, which is only for a fresh launch). Pilot Quarters
  redesigned: bunk and locker moved to the north wall, so the Sortie Log fills the west wall (1.75x).
- **2026-12-10** Dash charges use the missile pips' look and behaviour (gold when ready, empty when
  spent, filling cyan as one recharges), on an arc outside the dash ring, always shown even with one
  charge, for a consistent HUD. Replaces the small dots that only showed with Twin Thrusters.
- **2026-12-10** Bonus round: 25% more enemies (at most 10 alive, was 8, and one every 0.64 s, was 0.8,
  both before the enemy-count trial's x0.5) and healing orbs drop twice as often there.
- **2026-12-10** Loadout column on the left in sorties (slot icons with +N) and power-up icons grouped
  by slot in the pause menu, so it's easy to see what you've taken (owner's request, like Hades).
- **2026-12-10** SHIP FULL! sign smaller (13px, was 17) and raised above NOVA's height (92px from the
  bottom), so it never covers a button; checked clear of NOVA on four phone sizes.
- **2026-12-10** Reinforced Hull's icon is now a shield inside a second shield's outline (it looked too
  like Nano Repair's shield with a +).
- **2026-12-10** HUD margins: iOS reports the camera cut-out's margin on both sides in landscape, so
  the HUD was pushed in on both. Now only the camera's side keeps it (detected from the screen's
  orientation); the other side sits about 10px from the edge, spreading the HUD out.
- **2026-12-10** The Nova slot (Capacitor, Overload) is always shown in the loadout column, as a fifth
  icon (it used to appear only once taken). The owner may fold it into another slot later.
- **2026-12-11** Armor numbers (current/max, 9px) to the right of the armor bar. The bar is narrower
  (150 -> 110px) and the mission box keeps 8px more clearance, so the numbers never reach it.
- **2026-12-11** Ice planet: spawn multiplier 2× → 3×, plus waiting enemies at the start (one per
  2,000 sq units, min 18, before the trial halving; mostly Snow Owls), so it opens busier than the
  desert. The owner found the ice planet emptier than the desert.
- **2026-12-11** Ice planet: enemy health 6× → 3× and damage 4× → 3×, to balance the new crowd at the
  start and the 3× spawns.

- **2026-12-11** The desert's tower rule is now the default for every planet but the jungle: Pulsars
  placed at the start only (3 corridor / 5 elsewhere, before the trial halving), never in waves. Ice
  gains its starting Pulsars and loses them from its waves.
- **2026-12-11** New ice native, the Frost Drifter: a huge slow gas bag that sprays freezing mist in a
  45-unit, 70° cone after a 1 s red warning (chills you to 45% speed for 2 s). The owner wanted a
  second ice enemy alongside the owls, with an attack like the Sandworm's breath.
- **2026-12-11** Desert trial: patrol groups instead of waves on its travel missions. Enemy numbers
  scale with the map's size, groups loop around a nest, notice you within 60, attack at most 2 groups
  at once, give up 100 from home and refill 45 s after being wiped out. The owner found levels
  swinging between empty and too dense; if it works, it can spread to the other planets.
- **2026-12-11** Desert patrols: no limit on groups attacking at once (groups waiting for a slot sat
  and stared without attacking); attack range 60 → 45 and leash 100 → 70 to keep fights local.
- **2026-12-11** Desert patrols: longer, faster loops (45 out, 14/s; groups sat still and stacked),
  mixed groups of two kinds (one-kind groups were obvious), zone 4,500 → 6,000 sq units to keep the
  total about the same, and refills after 15 s (was 45) once you're 90+ away.
- **2026-12-11** Patrol settings moved into TUNING, one set per planet (on/off, zone size, groups,
  kinds and enemies per group, loop, attack range, leash, a separate corridor-map leash, attack limit,
  refill), editable live in the dev panel and included in Copy settings. Only the desert has them on;
  turning them on for the ice planet also drops its waiting-enemy crowd.
- **2026-12-11** Desert patrols become a hybrid: groups are only the special kinds (Vulture + the
  mission's extra type), while drones and swarmers come in waves as before. Zone 6,000 → 4,000 sq
  units with at least 4 groups (the owner's tuning: pure patrols felt too empty). Hybrid and wave
  size are per-planet settings.
- **2026-12-11** Shield Crawlers on patrol missions become tethered towers: placed at the start
  like plants, walking only within 30 units of their spot, rooted like other towers. They used to
  wait asleep and then chase you across the map, and couldn't join flying patrols.
- **2026-12-11** Patrols turned on for the ice planet, a little denser than the desert (one group
  per 3,500 sq units, at least 5) so ice still opens busier. They replace its waiting enemies on
  the six patrol missions.
- **2026-12-11** Patrols turned on for the jungle. With no special flyers there, its groups are
  drones and swarmers (not hybrid, so no waves on patrol missions), one per 5,000 sq units, at least
  4: lighter than the desert, as the first planet. Plants stay in the garden; patrols no longer
  place extra rooted plants.
- **2026-12-11** Performance pass: enemies free their GPU geometry and materials when removed (each
  kill used to leak about 9 geometries, so long sorties kept growing); halos forget removed enemies;
  the score label no longer forces a page layout every frame; the loadout column only rebuilds when
  power-ups change (checked once a second as a backstop); far, hidden enemies skip their per-frame
  matrix updates. Nothing should look or play differently. Tree and station draw-cost cuts were
  considered and skipped for now.
- **2026-12-11** New desert native: the Stink Beetle (stink clouds that poison you, with the poison
  lasting 2.5 s after you leave). It joins desert patrol groups and Survive/Defend waves with an
  even chance with the Vulture, which also gives patrol groups a second flyer when the mission's
  extra type is the Shield Crawler.
- **2026-12-11** Stink Beetle colours swapped at the owner's request: purple shell (lighter purple
  bands, dark plum belly), rust-brown head and legs.
- **2026-12-11** Enemy picks split into flyers and ground units (desert and ice): each mission adds
  one extra flyer (Lancer, Sniper or Mine Layer) and one ground unit (Pulsar or Shield Crawler),
  placed at the start like towers (3 corridor / 5 open, halved by the trial), never in waves or
  patrols. Crawlers are always tethered (30 radius). Ice drops from 2 extra types to 1 flyer. The
  jungle keeps both its plants.
- **2026-12-11** Desert patrols: at least 3 groups (was 4), and the corridor maps (Escort, Cargo) get
  their own zone size, 5,500 square units per group (new per-planet `corridorZoneArea`, 0 = same as
  open maps), taking Escort from 4 groups to 3. The owner found the convoy mission too dense; the
  area alone gave Escort 4 groups, so the minimum change wouldn't have helped on its own. Dev panel
  gains "Power-ups (in a sortie)": choose a power-up, choose a weapon, or +3 random, for testing a
  later planet straight from the dev panel.
- **2026-12-11** Dev panel reordered for testing: Skip to, Power-ups and Gameplay first, then Planet
  look, Camera, Shadows, Performance and the buttons.
- **2026-12-11** Dev panel "↻ Restart mission" (top of the panel): flies the current or last mission
  again from its start, with the same mission type, level layout and enemy types, and the power-ups,
  armor, score and salvage you had when it began (dev power-ups taken mid-mission are kept). Works
  mid-mission, after being shot down, and back at the station. For testing.
- **2026-12-11** Dev panel "🛡 Set armor amount" under Restart mission: type an amount to set the
  ship's armor in a sortie (1 up to its max). For testing.
- **2026-12-11** Patrol groups halved: one kind per group (was 2), so a group is 1 enemy or a pair of
  swarmers, on every planet (the owner wanted smaller groups). Carrion Vulture dive: lane 4.6 → 12
  wide and damage 14 → 22. The red lane used to be half as wide as the real hit (it hit anything
  within 4.6 of the bird, a 9.2-wide band); now the lane shown is exactly the hit area. Stink Beetle
  clouds no longer follow the beetle while it patrols or flies home (they only stayed put while it
  was attacking).
- **2026-12-11** Desert patrol zone 4,000 → 5,000 square units per group (the owner's tuning: felt
  better on the phone). Corridor maps stay at 5,500.
- **2026-12-11** Battle Arena (dev panel "⚔ Go to Battle Arena"): an open practice arena with no
  mission, waves or patrols, where any enemy can be spawned from a drop-down panel on the right
  (under the radar): pick a planet (its look, colours and enemy toughness), an enemy (every Swarm
  type, ground unit, native and boss) and how many, then SPAWN. CLEAR ALL removes everything, and
  Invincible stops all damage. Regular enemies spawn about 35 units ahead at the planet's first
  regular mission strength; bosses spawn in the middle at their real fight strength (the Sandworm
  rebuilds its ring-canyon arena). Shot down means back in the air; leave through the pause menu.
  Power-ups are kept when switching planets. For play-testing.
- **2026-12-11** Carrion Vulture dive lane 12 → 18 wide: from just inside one wingtip to the other
  (the wings span about 20 at the drawn size, about 18 swept back in the dive). Owner's request.
- **2026-12-11** Carrion Vulture second pass: instead of flying back down the same lane, it turns,
  finds you again and dives at where you are then, with a fresh red lane for the same 0.6 s tell.
- **2026-12-11** Control layout from the owner: GUN 1× (was 0.85×) at 35/41, inside the dash ring
  (unchanged, 0.85× at −23/−16). MSL, its pips and NOVA unchanged.
- **2026-12-11** Stink Beetle: pink head (the spikes' colour; legs stay brown) and clouds twice as
  big, radius 10 → 20 (40 across), flattened a little so they don't tower over the ship. The design
  doc had said "10 across"; the radius was 10.
- **2026-12-11** Enemy health bars: a small, thin bar over each enemy once it has taken damage,
  staying until it dies; the fill shrinks right to left, green → yellow → red. Not on bosses or
  mission objectives (they have the bar across the top), mines, or hidden Snow Owls. All bars share
  two instanced meshes (two draw calls however many are up). Dev panel: Performance → enemy health
  bars, on by default.
- **2026-12-11** Lancer: the dash down a red lane is replaced by a sweeping laser beam. It charges 0.7 s
  (nose glows, faint guide line), then sweeps 30° over 1.2 s, from 10° to one side of you to 20° past,
  locked when it fires. 50 long, 2 thick, 6 damage on contact then every 0.5 s; the beam stops at the
  ship it hits so you can tell. The owner preferred the Vulture's dash and wanted the Lancer distinct.
- **2026-12-12** Lancer: the red dot always lit on its nose is gone. A red glow now grows there only
  while it charges, and the Rail Lance's muzzle flash flickers at the nose while the beam fires.
- **2026-12-12** Lancer muzzle flash: always red (the Rail Lance's plasma colours). It no longer takes
  the player's element colour.
- **2026-12-12** Enemy wander and spacing: free-flying enemies now wander a little at random (8 u/s)
  and push apart (5 units edge to edge), so chasers don't stack in one spot. Never during an attack.
- **2026-12-12** Boost charges stronger: radius 22 → 27.5 (+25%; Arc's reach 35 → 44) and 60 damage
  per enemy (was 4 for Frost and Flame, 20 for Arc), scaled by missile damage upgrades. They're harder
  to land than the gun, so they should hit harder.
- **2026-12-12** Every enemy 10% stronger: 1.1× health (bosses too; not objectives or mines) and
  1.1× damage to the player. The owner felt balance was good and wanted a slight bump.
- **2026-12-12** Hold the Zones: zones are 50% bigger (radius 12 → 18). The owner found it much harder
  to complete than the other missions.
