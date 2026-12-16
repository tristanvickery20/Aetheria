# CORE-02J-A — Gothic HUD asset integration
Assignment 02JA-CORE-001 | Revision 1 | Intake blocked
Base: 51fbd19db8ef674054548642f2e81f49470e926c (PR #16)
Scope: presentation only; no merge/deploy or 02J-B.

## Source registry / missing inputs
| Source | Status | Rights / action |
| --- | --- | --- |
| drak-hud-assets-v02.zip | Reported output of separate Gothic asset-preparation chat: 61 assets, 51 SVG masters, 114 transparent PNG exports, ~1.6 MB. Archive not attached or available to CORE. Counts not independently verified. | Inspect README, manifest, per-asset origins and distribution rights before integration. |
| Approved four-mode HUD reference | Manager's handoff identifies a separate reference for Exploration, Combat, Construction and Taming. Image not attached or available to CORE. | Use as visual target, not a flattened functional overlay; no unapproved recreation. |
| Existing Aetheria/Drak UI at base | Available in repository; existing CSS/React components inspected. | Reuse current handlers and existing project attribution. No new donor assets selected. |

Search of available project/library files, current working directory, repository default-branch search and branch names containing gothic/02j/asset did not locate the supplied archive or current four-mode reference. Do not substitute the older desktop HUD spec for this reference. Missing asset inventory and license assessment cannot be completed until actual archive bytes are available.

## Integration surfaces (existing components)
- MobileHud.css / DrakHud.css: preserve accepted layout selectors, safe-area offsets, dynamic viewport, 44px hit areas, four-slot scroll strip and short-height protections. Add reusable presentation tokens and decorative skins without expanding hit rectangles.
- DrakContextBar.tsx / Hotbar.tsx: map actual stable item/ability identities to verified icons; keep counts, cooldowns, disabled and selected states, readable fallback text, accessible labels and titles. No slot remapping or command changes.
- TouchControls.tsx / MobileModePicker.tsx: skin existing controls, preserve touch input and confirmed mode transitions.
- MobileMinimap.tsx / Minimap.tsx: frame existing canvas, preserve map hit testing and waypoint clear.
- Existing player/target frames and resource bars: apply supplied borders/fills without changing live data.
- Existing construction/taming contextual controls: appearance only, no changes to rules, transactions or inventory behavior.

## Asset intake and performance gates
Review actual asset inventory, source and license, check alpha transparency and dimensions; select one runtime variant per use rather than bundling all exports. Use local Vite-resolved assets with content hashes, avoid embedding base64 images in JS, do not add libraries or remote runtime fetches. Keep vector masters outside runtime where appropriate, optimize raster textures to actual rendered sizes and record bytes before/after. Prefer CSS-only decorations with pointer-events:none; no fake HUD values. Record icon mapping, missing icons and fallback policy.

## Targeted acceptance
Reuse existing real-client browser harness and 02I viewport checks. Verify actual asset load, no missing requests, four modes with correct live icons and counts, nonoverlap and hit sizes at 844x250 and normal landscape, responsive rotation and desktop compatibility. Capture actual rendered gameplay screenshots per mode, plus desktop; distinguish browser emulation from physical iPhone. Build and typecheck, preserve earlier gameplay tests; avoid repeating unrelated server/taming/construction transaction suites unless a demonstrated regression warrants them. Document exact tested SHA and evidence. No screenshots or tests claimed for an unimplemented skin.

## Current disposition
Branch established from requested corrected candidate. Documentation only; no source/assets changed. Await supplied archive and approved four-mode image (or accessible repository/file location). No implementation or acceptance candidate yet.

## Revision 3 implementation
Actual supplied archive received and inspected. SHA-256 b2403e322d459ae0b6b86debb11ad985b35aa0d0ae4103dfc027277d967371c3. Its embedded reference is byte-identical to the supplied four-mode image. Original README states traced and reconstructed glyphs, nine draft item crops plus medallion, no external assets or fonts; confirm concept rights before commercial distribution. 51 SVG masters / 114 PNG exports, 61 unique assets. SVG frames retained from prior asset-import commit 9e111b4e; one locally optimized 192x192 indexed PNG atlas, 6,861 bytes, verified Git blob 0daf2e9109b2e9af99ff0d9dd3b59c2e94f170b9. Original PNG icons and item crops downsampled to 32px, 32-color palette, no external requests. Runtime atlas order: attack, bag, cancel, combat, construction, crest, exploration, feed, gather, inspect, interact, menu, near-far, offhand, place, rotate, snap, subdue, surge, sword, taming, use, wind, item-axe, item-berries, item-doorframe, item-foundation, item-meat, item-medallion, item-potion, item-sword, item-torch, item-wall. Unused duplicate exports not imported. CSS is scoped to accepted mobile query, no layout/handler changes; whitelisted item identities map to sprites, all others retain original text. Item mappings: {"wood_axe":"item-axe","handaxe":"item-axe","battleaxe":"item-axe","greataxe":"item-axe","berry":"item-berries","timber_doorway_kit":"item-doorframe","timber_foundation_kit":"item-foundation","wolf_meat":"item-meat","shortsword":"item-sword","longsword":"item-sword","greatsword":"item-sword","torch":"item-torch","timber_wall_kit":"item-wall"}. Generic sword/axe sprites denote weapon/tool families, not exact models. Existing target/HP/mana/torpor/taming values and authority retained. The original action set, rests, tutorials, compass/quest display, construction preview eligibility, and unconscious wolf inspect/feed workflow remain unchanged; reference-only behavior differences belong to later phases. No fabricated resource bars or empty actions. Desktop CSS is untouched. Missing: high-resolution item illustrations, wizard-specific spell artwork, other gear/food/kit icons, original world art; original item crops are draft and limited resolution. Existing labels and accessible button names kept. Targeted real-client workflow reuses prior viewport regression and adds screenshots of four modes at normal landscape plus short construction and desktop. It uses the existing 2D browser fixture, not physical-device 3D acceptance. No deployment.
