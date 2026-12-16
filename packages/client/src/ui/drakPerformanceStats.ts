export type FrameSession={durationMs:number;frames:number;windows:number;minFps:number|null;maxGapMs:number;stalls250:number};
export const freshFrameSession=():FrameSession=>({durationMs:0,frames:0,windows:0,minFps:null,maxGapMs:0,stalls250:0});
/** Track every foreground frame interval, including unfinished windows. */
export function recordFrame(s:FrameSession,dt:number){
 if(!Number.isFinite(dt)||dt<=0)return;
 s.durationMs+=dt;s.frames++;s.maxGapMs=Math.max(s.maxGapMs,dt);if(dt>250)s.stalls250++;
}
export function recordWindow(s:FrameSession,frames:number,elapsed:number){
 if(!frames||elapsed<=0)return;
 const fps=frames*1000/elapsed;s.windows++;s.minFps=s.minFps===null?fps:Math.min(s.minFps,fps);
}
export function formatDuration(ms:number){const seconds=Math.floor(ms/1000);return Math.floor(seconds/60)+":"+String(seconds%60).padStart(2,"0");}
