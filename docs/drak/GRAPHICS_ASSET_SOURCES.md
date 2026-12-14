# Tales of Drak — graphics and asset source register
Owner-directed reference, 2026-12-14. Consult before any stylization or art replacement work. This is a procurement and integration plan, not evidence of downloaded assets, licenses audited at file level, implementation, or successful runtime tests. No purchase authorized. Follow MASTER_GAME_DESIGN.md and latest owner instructions; visual references do not change gameplay scope, races, classes or lore.

## Direction and constraints
Aim for World of ClaudeCraft quality or better in a coherent, subdued, dark medieval fantasy style; Skyrim atmosphere/customization, ARK construction/resources, readable WoW-style silhouettes and Destiny 1 environmental mystery. These commercial games are inspiration only. Keep the existing Three.js/R3F/TypeScript/Colyseus stack, behind-character camera, gothic HUD, contextual ARK/SWTOR hotbars, D&D-inspired rules, saves, authoritative collision/AI, crafting and taming. Keep authored geography and spawn points; regenerate resources, not the map. Zero additional spend initially. iPhone Safari is a first-class target. Do not divert the current gameplay milestone or rebuild existing systems merely to change visuals.

## Diagnosis and benchmark
Reference: https://github.com/levy-street/world-of-claudecraft ; credits: https://github.com/levy-street/world-of-claudecraft/blob/main/CREDITS.md ; candidate loader: https://github.com/levy-street/world-of-claudecraft/blob/main/src/render/characters/assets.ts (reconfirm paths and license).
Audit snapshot: drak/phase-20h-hotbar-verification, packages/client/src/scene. WolfModel.tsx constructs primitives; DrakStructures.tsx uses box geometry for buildings/stations; DayNight.tsx explicitly omits atmospheric sky shader, animated clouds, postprocessing; Environment.tsx uses fixed palettes; materials.ts uses five-step toon gradient; ChunkedTerrain.tsx limits resident chunks to nine after performance problems. SavedHeroModel.tsx and DrakModularActor.ts already use Brackenwake-derived modular character/equipment/animation integration; preserve it and expand rather than replace indiscriminately. SettingsPanel.tsx already has quality, shadows, particles and performance overlay controls. SkillEffects.tsx provides existing effect dispatch. Inspect the latest branch before changing these.
ClaudeCraft credits include reusable original CC0 packs and restricted newer custom assets. Do not assume its code license covers all art. Acquire original packs and verify per-file terms. Benchmark lighting, foliage, water, texture quality, animations, draw calls and mobile frame times, not merely screenshots.

## Source priority and catalogue
Primary coordinated families: Quaternius, KayKit, Kenney; existing Brackenwake character adapter; ambientCG/Poly Haven for materials. Choose a consistent scale, silhouette and palette; do not mix every pack indiscriminately. All URLs below are discovery candidates from research, not guaranteed current availability or license clearance. Reconfirm source, license and download before import. Full kit counts may include paid tiers.

### Characters, equipment, animation
- https://quaternius.com/packs/modularcharacteroutfitsfantasy.html — modular fantasy outfits (full kit advertised 12 outfits/62 parts).
- https://quaternius.com/packs/universalbasecharacters.html — rigged base bodies.
- https://quaternius.com/packs/ultimatemodularcharacters.html — additional humanoids/clothing.
- https://quaternius.com/packs/universalanimationlibrary.html ; https://quaternius.com/packs/universalanimationlibrary2.html — movement/combat/tool animations, retarget and test.
- https://kaylousberg.itch.io/kaykit-adventurers ; https://kaylousberg.itch.io/kaykit-character-animations ; https://github.com/KayKit-Game-Assets — adventurers, NPCs, animations and pack repositories.
- https://github.com/holokat/brackenwake — existing donor; preserve rig, attachment transforms and attribution.
- https://lowpolycrate.com/studio/character ; https://lowpolycrate.com/packs/characters — customization and creature reference; raw redistribution restrictions require explicit verification before committing.
- https://syntystore.com/products/polygon-fantasy-kingdom — optional paid fallback ONLY with owner approval.
Coverage: existing approved races/classes, faces, hair/beards, skin/hair colors, body options, armor by slot, cloaks, shields, weapons, held tools; idle/walk/run, combat, casting, hit/death, gather, eat, ride, swim, interact. Targets from research (not promised): 30+ hairstyles, 15+ beards/faces, 6 body variants, 50+ armor looks, 100+ weapons, 80+ animations. Race count remains governed by master design.

### Creatures, wildlife, mounts, breeding
- https://quaternius.com/packs/ultimatemonsters.html — full pack advertised 50 animated monsters.
- https://quaternius.com/packs/ultimateanimatedanimals.html ; https://quaternius.com/packs/animatedfish.html ; https://poly.pizza/u/Quaternius — wildlife, fish, fantasy monsters.
- https://quaternius.itch.io/bestiary-dungeon-monsters-kit — humanoid enemies.
- https://github.com/KayKit-Game-Assets/KayKit-Character-Pack-Skeletons-1.0 — undead.
- https://gobkit.com/freebies ; https://gobkit.com/api/free — advertised CC0 animated creature catalogue; validate each result.
- https://algumacoisaqq.itch.io/fantasy-creatures-wolf-giant-rat-spider-wasp-centipede — advertised CC0 rigged creatures including saddle points on selected models; optimize/convert.
Coverage: chickens, cows, sheep, goats, pigs, rabbits, foxes, rats, deer, bears, wolves, boars, horses, mammoths, flying beasts, fish, goblins, orcs, skeletons, slimes, golems, ghosts, spiders, dragons, hydras, eggs/nests/juveniles/variants. These are asset candidates, not new approved species or lore. Map model/clip IDs to existing entity IDs; preserve AI, hitboxes, attacks, loot and taming.

### Modular construction, towns and dungeons
- https://quaternius.com/packs/medievalvillagemegakit.html — first choice grid-compatible construction (full kit 300+ pieces advertised).
- https://quaternius.com/packs/medievalvillage.html — finished landmarks.
- https://kenney.nl/assets/castle-kit ; https://kenney.nl/assets/graveyard-kit ; https://kenney.nl/assets/survival-kit ; https://kenney.nl/assets/watercraft-kit — fortifications, crypts, camps, boats.
- https://github.com/KayKit-Game-Assets/KayKit-Dungeon-Remastered-1.0 ; https://kaylousberg.itch.io/kaykit-medieval-hexagon — dungeons and landmarks.
- https://quaternius.com/packs/ultimatemodularruins.html ; https://quaternius.com/packs/piratekit.html — ruins and ports.
- https://loafbrr.itch.io/mines-and-cave-set ; https://loafbrr.itch.io/canyon-terrain-asset — mines, caves, canyons.
- https://lowpolycrate.com/packs/kits ; https://zaddyfi.itch.io/survival-camp — supplemental references; verify license.
Coverage: thatch/wood/stone/reinforced/castle visual tiers where supported, foundations, floors, walls, doorways, doors, roofs, stairs, windows, fences, pillars, railings, gates, bridges. Normalize pivots, dimensions, door hinges and sockets to existing Drak grid and build transforms; preview/placed visuals match, preserve collision and persistence. Towns, shops, inns, stables, castles, ruins, camps, caves, crypts, ports, interiors; maintain fixed authored geography.

### Crafting stations, furniture, storage
- https://quaternius.com/packs/fantasypropsmegakit.html — first choice (full kit advertises 200+ props, four texture sets).
- https://kaylousberg.itch.io/ ; https://kaylousberg.itch.io/rpg-tools-bits ; https://quaternius.com/packs/survival.html ; https://mint.gg/free-3d-models/collection/blacksmith-and-alchemy — furniture, survival, station parts.
Coverage: workbench, forge/anvil/bellows/grinder, campfire/oven/cooking pot/spit, alchemy bench/cauldron/mortar, sawhorse, tanning rack, loom/spinning wheel, rune altar, jewelry bench, troughs, planters, nests/stables, crates/barrels/chests/cabinets. Assemble from existing parts if no exact asset; do not invent a crafting discipline solely because art exists.

### Resources, weapons, tools, materials, food, farming
- https://kaylousberg.itch.io/resource-bits ; https://kaylousberg.itch.io/rpg-tools-bits ; https://kaylousberg.itch.io/fantasy-weapons-bits — primary resource and equipment models.
- https://quaternius.com/packs/ultimaterpg.html ; https://akalabs.itch.io/survival-fantasy-tools-50 — supplemental equipment.
- https://quaternius.com/packs/ultimatefood.html ; https://quaternius.com/packs/ultimatecrops.html ; https://kenney.nl/assets/food-kit ; https://quaternius.com/packs/fantasypropsmegakit.html ; https://kaylousberg.itch.io/ — food/crop/kitchen candidates.
Coverage: logs/branches/sticks/planks/bark, rocks/flint/bricks, ore/ingots (copper, iron, silver, gold etc.), herbs/fiber/berries/seeds, hides/leather/bones/feathers, gems/crystals/runes, rope/nails/cloth/glass/charcoal, axes/picks/sickles/knives/fishing rods, swords/bows/shields, coins/keys/scrolls/relics. Raw/cooked meat/fish, bread, cheese, eggs, fruit, vegetables, mushrooms, meals/soup, water/ale/potions. Crop states seedling/growing/mature/harvested. One registry item maps to consistent equipped, dropped, harvested, placed and inventory visuals where relevant; generate icons from 3D models.

### Terrain, biomes, surfaces and lighting
- https://quaternius.com/packs/stylizednaturemegakit.html ; https://quaternius.com/packs/ultimatenature.html ; https://quaternius.com/packs/ultimatestylizednature.html ; https://kaylousberg.itch.io/kaykit-forest ; https://kenney.nl/assets/nature-kit — trees, plants, rocks, cliffs.
- https://loafbrr.itch.io/canyon-terrain-asset ; https://gobkit.com/freebies ; https://polyhaven.com/models — additional landscape props.
- https://ambientcg.com/ ; https://polyhaven.com/ — CC0 material and HDRI sources; use consistent color/normal/roughness/AO maps as budget permits.
Coverage: temperate forest, grasslands, swamps, frozen regions, desert, possible volcanic regions only if authored map warrants them. Oaks, birches, pines, grasses, flowers, ferns, moss, fallen trees, reeds, rocks, ice, dunes, canyon shapes, water, paths and weather. Keep terrain heights, collision, world seed/authored map and spawn locations intact. Avoid photoreal assets that clash with stylized shapes.

### Effects, icons and audio
- https://github.com/Alchemist0823/three.quarks ; https://github.com/Alchemist0823/three.quarks-editor ; https://kenney.nl/assets/particle-pack — reusable batched effects.
- https://colorlesslab.itch.io/fantasy-rpg-item-icons-400 ; https://game-icons.net/ ; https://shikashipx.itch.io/shikashis-fantasy-icons-pack ; https://opengameart.org/content/fantasy-rpg-icons-0 ; https://annomotion.studio/packs/fantasy-rpg-item-icons ; https://dungeonhunter.itch.io/cozy-painted-rpg-icons — icon candidates. Verify attribution/terms. Prefer automated renders from in-game models for inventory consistency; ability symbols may be separate.
- https://kenney.nl/assets/rpg-audio ; https://opengameart.org/content/cc0-sound-effects ; https://sonniss.com/gameaudiogdc ; https://freesound.org/ ; https://opengameart.org/content/cc0-fantasy-music-sounds — sound/music candidates, license per asset.
Coverage: fire, lightning, ice, poison, heal, shields, trails, impacts, teleport, enchantment, sparks, smoke, dust, weather; surface footsteps, tools, wildlife, station and biome ambiance. Preserve existing effects triggers and HUD design.

### Donor rendering implementations to investigate (not cleared for copy)
- https://github.com/levy-street/world-of-claudecraft — asset loading, batching, attachment, lighting, LOD/quality tiers, water.
- https://github.com/elberacasa/claudeage — terrain and GPU creature animations.
- https://github.com/imsarah/threejs-world — vegetation, sky, terrain, water.
- https://github.com/bhoot1234567890/sandbox-world — day/night and vegetation/water.
- https://github.com/danielsobrado/drusniel-gods-end — atmosphere, foliage, weather.
- https://github.com/boona13/threejs-grass-water-shaders — grass and water.
- https://threejs.org/examples/ — official loading, lighting, animation and postprocessing examples.
Verify repo existence, license, version, dependencies and relevant exact code before adapting; no copy if license absent/incompatible.

### Additional search warehouses
https://3dvalley.com/3d-models ; https://poly.pizza/ ; https://gobkit.com/freebies ; https://quaternius.com/ ; https://github.com/KayKit-Game-Assets ; https://kenney.nl/assets ; https://opengameart.org/ ; https://itch.io/game-assets/free/tag-3d ; https://sketchfab.com/ ; https://mint.gg/free-3d-models/collection/medieval-fantasy ; https://lowpolycrate.com/ ; https://polyhaven.com/ ; https://ambientcg.com/ ; https://assethoard.com/ .

## Asset pipeline and acceptance
1. Inventory actual current shared IDs and models, identify gaps; prefer one consistent primary pack per family. Record asset ID, source URL, author, exact file/version/hash, license and attribution, redistribution status, paid/free tier, dimensions, pivot, orientation, material/texture IDs, clips/rig/sockets, collision bounds, LOD variants and validation results. No raw restricted assets in public GitHub or redistribution; retain required notices. Verify links and licenses at acquisition; no unlicensed commercial assets.
2. Normalize to GLB/glTF with shared scale, animation mappings, material variants, texture atlas where appropriate. Use GLTFLoader, Meshopt and KTX2/Basis as compatible; cache models, clone skeletons correctly, dispose safely, lazy load/stream, instance repeated static props; avoid per-entity materials/React churn. Generate transparent inventory renders offline.
3. Central visual registry maps stable game IDs to assets/fallbacks without changing gameplay schemas or save IDs. Shared transform/collision and socket tests. Use existing Drak rig and equipment alignment as baseline.
4. Mobile/standard/ultra initial targets: 30/60/60+ FPS (unmeasured), 512/1024/2048px texture tiers as appropriate, reduced/dense/very dense vegetation, local/medium/extended shadows, lightweight/animated/enhanced water, aggressive/moderate/extended LOD, off/selective/enhanced bloom. Profile GPU/CPU, memory, draw calls, frame time and loading on Safari and desktop before expanding. Use feature flags and fallback. No claim of performance without measurement.
5. First showcase: same starting area, terrain, trees/grass, water, house, wolf, existing avatar, one buildable wall/door, dropped resource and food. Same camera and comparable time-of-day screenshots vs baseline. Test character customization, movement, collision, gathering, combat, build snapping/door/preview, reconnect, two-client persistence and iPhone touch. Run relevant tests/build; deploy only verified preview, owner playtest instructions.

## Separate future graphics track (not a change to gameplay sequence)
- G1 asset infrastructure: manifest/registry, loading/cache/compression, icon generation, instrumentation.
- G2 one complete showcase zone with quality/performance proof before mass import.
- G3 world rendering: atmospheric skies, biome materials, foliage, weather, distant LOD, water.
- G4 characters/equipment: extend existing rig and animation system, no regression in saved appearances.
- G5 creatures: replace procedural placeholders, taming/mount/breeding presentation where gameplay supports it.
- G6 survival/construction: gathering nodes, tools, food, materials, grid building pieces, stations/furniture.
- G7 architecture: authored towns, castles, dungeons, camps, ruins, mines, landmarks.
- G8 polish: effects, icons, audio, combat animation, atmosphere, mobile optimization/regression.

Planning scale only: 150 character/equipment, 100 creature, 120 weapon/tool, 100 resource/material, 100 food, 200 building, 200 furniture/station, 200 environment, 150 architecture, 75 VFX entries = 1,395 target entries, plus textures/audio/icons/animations. Many can share assets; not a requirement to download or load every entry. Coverage estimates from initial research (55–95% by category) are not audited. Avoid scope inflation; approved gameplay inventory drives acquisition. Unique bosses/legendary gear and lore-specific landmarks may require custom art. Start free; premium kit expansion only with explicit approval. Do not implement graphics track ahead of the active gameplay plan unless owner instructs.
