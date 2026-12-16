import {useMobileModeLayout} from "./MobileModePicker";
import type {Room} from "colyseus.js";
import type {MapId,WorldState} from "@game/shared";
import {Minimap} from "./Minimap";

// Share the mode layout predicate; do not independently gate the map.
export function MobileMinimap({room,mapId}:{room:Room<WorldState>;mapId:MapId}){
 const enabled=useMobileModeLayout();
 return enabled?<div className="drak-mobile-minimap" data-no-screen-joy><Minimap room={room} mapId={mapId}/></div>:null;
}
