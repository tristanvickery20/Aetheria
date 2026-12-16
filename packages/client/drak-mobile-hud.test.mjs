import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=p=>readFileSync(new URL(p,import.meta.url),"utf8");
const css=read("./src/ui/MobileHud.css");
const mobile=read("./src/ui/MobileMinimap.tsx");
const mode=read("./src/ui/MobileModePicker.tsx");
const touch=read("./src/ui/TouchControls.tsx");
const menu=read("./src/ui/MenuBar.tsx");
const game=read("./src/Game.tsx");
const minimap=read("./src/ui/Minimap.tsx");
const q="(hover: none) and (pointer: coarse) and (orientation: landscape) and (min-width: 568px)";
test("mobile CSS and map mount share the same coarse landscape query",()=>{
 assert.ok(css.includes("@media "+q));
 assert.ok(mode.includes('TOUCH_QUERY="(hover: none) and (pointer: coarse)"'));
 assert.ok(mode.includes('MOBILE_LAYOUT_QUERY=TOUCH_QUERY+" and (orientation: landscape) and (min-width: 568px)"'));
 assert.ok(mode.includes('media.removeEventListener("change",sync)'));
 assert.ok(mobile.includes('const enabled=useMobileModeLayout()'));
 assert.ok(touch.includes('const isTouch = useTouchInput()'));
 assert.ok(css.includes('height:100dvh'));
 assert.ok(!css.includes('min-height: 300px'));
 assert.ok(!mode.includes('min-height: 300px'));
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

test("QA-02A-01 hides only the redundant floating cancel inside the map query",()=>{
 const waypoint=read("./src/ui/WaypointControls.tsx");
 const rule="#game-canvas .drak-floating-waypoint-cancel{display:none}";
 assert.ok(waypoint.includes('className="drak-floating-waypoint-cancel absolute'));
 assert.ok(css.includes(rule));
 assert.equal(css.split(rule).length,2);
 assert.ok(css.indexOf(rule)>css.indexOf("@media "+q));
 assert.ok(css.includes(".drak-minimap-clear{flex:none;min-width:var(--mh-hit);min-height:var(--mh-hit)"));
 assert.ok(minimap.includes('onClick={() => setWaypoint(null)}'));
 assert.ok(waypoint.includes('if (e.key === "Escape" && waypoint)'));
 assert.ok(waypoint.includes('onClick={() => setWaypoint(null)}'));
});

test("mobile tutorial and menu utilities retain actions without obstructing the control lanes",()=>{
 const tutorial=read("./src/ui/TutorialFinger.tsx");
 for(const token of ["drak-tutorial-tip","drak-tutorial-actions","onClick={finish}","onClick={next}"])assert.ok(tutorial.includes(token));
 for(const token of ["#game-canvas .drak-tutorial-tip{position:absolute","z-index:32;pointer-events:none","grid-row:1 / span 2","min-width:var(--mh-hit);min-height:var(--mh-hit);padding:3px 4px;pointer-events:auto","drak-menu-utilities","min-width:44px;min-height:44px","drak-mobile-menu-scroll{touch-action:pan-y"])assert.ok(css.includes(token));
});
