// Presentation state only. No room, inventory, equipment or action dispatch.
export const MOBILE_MODES=["exploration","combat","construction","taming"] as const;
export type MobileContextMode=typeof MOBILE_MODES[number];
export type MobileModeState={confirmed:MobileContextMode;draft:MobileContextMode|null};
export type MobileModeAction={type:"open"}|{type:"choose";mode:MobileContextMode}|{type:"confirm"}|{type:"cancel"};
export const initialMobileMode:MobileModeState={confirmed:"exploration",draft:null};
export function mobileModeReducer(state:MobileModeState,action:MobileModeAction):MobileModeState{
 switch(action.type){
 case "open":return state.draft===null?{...state,draft:state.confirmed}:state;
 case "choose":return state.draft!==null&&MOBILE_MODES.includes(action.mode)?{...state,draft:action.mode}:state;
 case "confirm":return state.draft===null?state:{confirmed:state.draft,draft:null};
 case "cancel":return state.draft===null?state:{...state,draft:null};
 }
}
export function mobileBarMode(mode:MobileContextMode):"combat"|"exploration"{
 return mode==="combat"?"combat":"exploration";
}
