# CORE-02K — Ancient Kingdom entrance

Assignment 02K-CORE-001. Base: `6e77bfe17f9ba35dd3d1b3555e29605e1a965052`. Isolated branch: `drak/core-02k-ancient-kingdom`.

## Scope and engineering gates

- Original login, registration, recovery and character roster shell; reusable responsive CSS, no new dependencies, no gameplay modifications or database changes.
- Login and recovery use the existing auth endpoints and preserve their payloads and server-authoritative errors. Remember only the username, not passwords; do not automatically retry mutations. Non-JSON responses and gateway errors produce actionable feedback; health polling is advisory only and never blocks login. Retry character roster explicitly on failure; keep cached summaries and disable create/enter/delete until authoritative refresh.
- Replace the entrance's Three.js backdrop with a 1672 × 941 WebP (~185 KiB); a single transform/opacity mist layer is disabled with reduced-motion or coarse pointers. Existing live character preview and character creation remain native Aetheria.
- Use private disposable PostgreSQL/Redis, actual browser registration, rejected login, legacy creator, roster, re-login/persistence, proxy error injection and screenshots. Desktop Chromium and mobile-emulated WebKit; physical iPhone is not implied by browser emulation.
- Do not merge or deploy until owner visual approval and manager's separate clearance.

## Source registry and license

World of ClaudeCraft, https://github.com/levy-street/world-of-claudecraft/tree/39fc13e39d1c7c80b600890769d1c9adb95be76e
- Root LICENSE verified MIT, blob edc043017f293aec4b49fdd2a41a2bc1efd8d784. THIRD_PARTY_NOTICES.md explicitly says bundled art is separately credited in CREDITS.md.
- `src/ui/loading_slow_hint_core.ts`, blob ec6c41409650851658ae4408a14c665e74c35a43: exact small pure threshold function and constant adopted in Entrance.tsx, with React binding to actual authentication wait. No donor dependency or state.
- `src/ui/landing_first.ts`, blob a0e4389d85efc555707476d4f293601e976154c7, and `src/ui/loading_backdrop.ts`, blob f98bfd4e865294c3d3496af61c88662f1ef6cef6: inspected; favor native image-first presentation and deferred game canvas instead of importing donor boot/runtime, random backgrounds, or extra asset downloads. No copied code from these modules.
- No donor artwork, logos, fonts, music or screenshots reused. No external artwork licenses assumed. Existing saved-hero rendering retained under its prior source/asset record.
- New `packages/client/src/assets/drak-entrance/ancient-kingdom.webp`: original generated artwork created for Tales of Drak with the built-in image generation tool, not retrieved from a donor. Prompt: "A wide landscape matte painting of an ancient ruined medieval kingdom nestled within towering misty mountains, viewed from a broken Gothic stone archway and cracked paved terrace. Grand distant ruined citadel on the LEFT third, remnants of battlements, fog rolling through a deep valley, dramatic slate mountains and subdued warm golden shafts of late light. The RIGHT third is softly shadowed low-detail stone and atmospheric darkness for a login UI overlay. Dark medieval fantasy, atmospheric photorealistic environment concept art, physically believable weathered stone and cinematic chiaroscuro. Refined desaturated blue-gray, muted ochre, ancient bronze. No characters, no text, no logos, no interface, no watermark. Wide landscape framing with enough dramatic detail for a mobile crop. Original world and architecture, not an imitation of a specific existing game." Resized/encoded WebP; no third-party artwork. Typography uses system serif and sans-serif only. Existing asset licenses remain unchanged.

### MIT notice (adopted donor code)

MIT License

Copyright (c) 2026 Levy Street

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.



## First exact-head validation (dd008c6f, run 50292391689)

Both engines passed client/server compilation, production bundle and unit checks. Chromium passed actual UI registration, creation, session and durable roster comparisons; the later roster failure fixture timed out after page reload. WebKit displayed the normal server rejection instead of the browser-route 503 fixture (interception not reliable). Actual screenshots also exposed a clipped landscape status line. Rev 2 uses a loopback HTTP fixture proxy common to both engines, explicit logout/relogin for roster refresh testing, and denser short-landscape layout. No backend or auth protocol changes. Exact revised validation required.
