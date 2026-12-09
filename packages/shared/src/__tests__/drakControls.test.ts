import {describe,it,expect} from "vitest";
import {cameraRelativeMove,joystickVector} from "../drakControls.js";
describe("camera-relative free orbit",()=>{
 it("screen left remains left at any camera yaw",()=>{
  for(const yaw of [0,Math.PI/2,Math.PI,Math.PI*1.5,.71]){
   const {mx,mz}=cameraRelativeMove(-1,0,yaw);
   expect(mx*Math.cos(yaw)-mz*Math.sin(yaw)).toBeCloseTo(-1,9);
   expect(mx*Math.sin(yaw)+mz*Math.cos(yaw)).toBeCloseTo(0,9);
  }
 });
 it("forward and diagonal are independent of character heading",()=>{
  const yaw=.7,{mx,mz}=cameraRelativeMove(0,-1,yaw);
  expect(mx*Math.sin(yaw)+mz*Math.cos(yaw)).toBeCloseTo(-1,9);
  const d=cameraRelativeMove(1,-1,yaw);
  expect(Math.hypot(d.mx,d.mz)).toBeCloseTo(1,9);
 });
 it("joystick preserves direction, deadzone, full travel and half travel",()=>{
  expect(joystickVector(2,0,40)).toEqual({x:0,y:0});
  expect(joystickVector(-100,0,40)).toEqual({x:-1,y:0});
  const a=joystickVector(20,0,40);
  expect(a.x).toBeCloseTo((.5-.12)/.88,9);
  expect(a.y).toBe(0);
  const d=joystickVector(40,40,40);
  expect(Math.hypot(d.x,d.y)).toBeCloseTo(1,9);
 });
});
