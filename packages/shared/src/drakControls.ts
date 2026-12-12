/** Free-orbit locomotion: camera yaw is independent of character facing. */
export function cameraRelativeMove(right:number,down:number,yaw:number){
 const mag=Math.max(1,Math.hypot(right,down)),c=Math.cos(yaw),s=Math.sin(yaw);
 return {mx:(right*c+down*s)/mag,mz:(-right*s+down*c)/mag};
}
/** Radial deadzone; preserve the direction and remap analog travel. */
export function joystickVector(dx:number,dy:number,radius:number,deadzone=.12){
 const d=Math.hypot(dx,dy);
 if(!Number.isFinite(d)||radius<=0||d<=radius*deadzone)return {x:0,y:0};
 const magnitude=Math.min(1,(d/radius-deadzone)/(1-deadzone));
 return {x:dx/d*magnitude,y:dy/d*magnitude};
}
