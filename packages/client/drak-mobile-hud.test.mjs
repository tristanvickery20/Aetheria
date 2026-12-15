import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=p=>readFileSync(new URL(p,import.meta.url),"utf8");
const css=read("./src/ui/MobileHud.css");
const mobile=read("./src/ui/MobileMinimap.tsx");
const menu=read("./src/ui/MenuBar.tsx");
const game=read("./src/Game.tsx");
const minimap=read("./src/ui/Minimap.tsx");
const q="(hover: none) and (pointer: coarse) and (orientation: landscape) and (min-width: 568px) and (min-height: 300px)";
test("mobile CSS and map mount share the same coarse landscape query",()=>{
 assert.ok(css.includes("@media "+q));
 assert.ok(mobile.includes('const QUERY="'+q+'"'));
 assert.ok(mobile.includes('media.removeEventListener("change",sync)'));
 assert.ok(game.includes("<MobileMinimap room={room} mapId={mapId} />"));
 assert.ok(mobile.includes("data-no-screen-joy"));
});
test("four visible slots preserve the existing hit area and scroll access",()=>{
 for(const edge of ["left","right","top","bottom"])assert.ok(css.includes("env(safe-area-inset-"+edge+")"));
 for(const token of ["--mh-hit:44px","--mh-strip:calc(4 * var(--mh-hit) + 3 * var(--mh-gap))","--mh-left-reserve:112px","--mh-right-reserve:148px","grid-auto-columns:var(--mh-hit)","overflow-x:auto","touch-action:pan-x","scroll-snap-type:x mandatory"])assert.ok(css.includes(token));
 assert.ok(menu.includes('aria-label="Inventory" onClick={toggleInv}'));
 assert.ok(menu.includes('drak-desktop-inventory-symbol'));
 assert.ok(minimap.includes("px / rect.width"));
 assert.ok(minimap.includes("py / rect.height"));
});
