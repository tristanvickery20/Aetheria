/**
 * CollisionService — server-side obstacle registry and collision resolution.
 * Obstacles come from two sources:
 *   1. Static map spawn data (trees, rocks, bushes placed by MAPS config)
 *   2. Player-placed structures (houses, farms, etc.)
 *
 * Obstacle: { x, z, r } where r = collision radius in world units.
 */
import { type MapId, drakTerrain,drakBuildObstacles,type BuildPiece } from "@game/shared";

export type Obstacle = { x: number; z: number; r: number };

export class CollisionService {
  private obstacles:Obstacle[]=[];
  private resources:Obstacle[]|null=null;
  private modular:Obstacle[]=[];
  updateDrakStructures(pieces:readonly BuildPiece[]){this.modular=pieces.flatMap(drakBuildObstacles);}

  private chunks=new Map<string,Obstacle[]>();
  constructor(private mapId:MapId){this.setMap(mapId);}
  setMap(mapId:MapId){
    if(this.mapId===mapId&&this.resources!==null)return;
    this.mapId=mapId;this.chunks.clear();this.resources=null;this.modular=[];
    // Coordinates in MAPS are already world coordinates (Spawn.spawnMonster
    // passes them through unchanged); scaling them creates invisible walls.
    this.obstacles=mapId==="field"?drakTerrain.villageObstacles.map(o=>({...o})):[];
  }
  updateResources(monsters:Iterable<{kind:string;dead:boolean;pos:{x:number;z:number}}>) {
    const obstacles:Obstacle[]=[];
    for(const m of monsters){
      if(m.dead)continue;
      const r=m.kind==="tree_node"?Math.hypot(.2,.2)+.18:m.kind==="rock_node"?.64:0;
      if(r)obstacles.push({x:m.pos.x,z:m.pos.z,r});
    }
    this.resources=obstacles;
  }
  private nearby(x:number,z:number):Obstacle[]{
    const out=[...this.obstacles,...(this.resources??[]),...this.modular.filter(o=>Math.abs(o.x-x)<32&&Math.abs(o.z-z)<32)];
    if(this.mapId!=="field")return out;
    const {cx,cz}=drakTerrain.worldToChunk(x,z);
    for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++){
      const key=drakTerrain.chunkKey(cx+dx,cz+dz);
      let list=this.chunks.get(key);
      if(!list){
        list=drakTerrain.chunkObstacles(cx+dx,cz+dz);
        if(this.chunks.size>=128)this.chunks.delete(this.chunks.keys().next().value!);
        this.chunks.set(key,list);
      }
      out.push(...list);
    }
    return out;
  }

  /** Update obstacles with a player's placed structures. */
  updatePlayerStructures(structuresJson: string) {
    // structures: [{ id, itemId, x, z }] — x/z are absolute world coords
    try {
      const structures: Array<{ x: number; z: number; itemId: string }> = JSON.parse(structuresJson);
      // Remove previous player-structure obstacles (they start with prefix "struct_")
      this.obstacles = this.obstacles.filter((o) => (o as any)._struct !== true);
      for (const s of structures) {
        // Every structure has a collision radius; default to 1.5 for buildings
        const r = s.itemId === "structure_farm" ? 1.8 : 1.5;
        this.obstacles.push({ x: s.x, z: s.z, r, _struct: true } as any);
      }
    } catch {
      // ignore malformed JSON
    }
  }

  // ── Collision queries ───────────────────────────────────────────────────────

  /** True if (x, z) is inside any solid obstacle. */
  isBlocked(x: number, z: number): boolean {
    for (const o of this.nearby(x,z)) {
      const dx = x - o.x;
      const dz = z - o.z;
      if (dx * dx + dz * dz < o.r * o.r) return true;
    }
    return false;
  }

  /** Conservative ranged cover using the same registered obstacle footprints
   * as movement, plus the actual rendered terrain height. No per-tick work. */
  hasRangedLineOfSight(ax:number,az:number,bx:number,bz:number):boolean{
    if(![ax,az,bx,bz].every(Number.isFinite))return false;
    const dx=bx-ax,dz=bz-az,length=Math.hypot(dx,dz);
    if(length>24)return false;
    if(length<.01)return true;
    const startY=drakTerrain.groundHeight(this.mapId,ax,az)+1.2;
    const endY=drakTerrain.groundHeight(this.mapId,bx,bz)+.65;
    const obstacles=this.nearby((ax+bx)/2,(az+bz)/2);
    for(const o of obstacles){
      const t=((o.x-ax)*dx+(o.z-az)*dz)/(length*length);
      if(t<=0||t>=1)continue;
      if((ax+t*dx-o.x)**2+(az+t*dz-o.z)**2<o.r*o.r)return false;
    }
    const steps=Math.ceil(length/.5);
    for(let i=1;i<steps;i++){
      const t=i/steps;
      if(drakTerrain.groundHeight(this.mapId,ax+t*dx,az+t*dz)>=startY+(endY-startY)*t)return false;
    }
    return true;
  }

  // ── Collision resolution ─────────────────────────────────────────────────────
  // Uses axis-slide approach: try full movement → X only → Z only → full stop.
  // Multi-sample along path so fast speeds can't tunnel through obstacles.

  /**
/**
   * Resolve player movement against obstacles.
   * Modifies p.pos.x / p.pos.z in place.
   *
   * @param p          Player to resolve
   * @param preX       Player X position before this tick's movement
   * @param preZ       Player Z position before this tick's movement
   * @param mx         Movement direction X (normalized)
   * @param mz         Movement direction Z (normalized)
   * @param speed      Current speed in units/second
   * @param dt         Delta time in seconds
   */
  resolve(p:{pos:{x:number;z:number}},preX:number,preZ:number,_mx?:number,_mz?:number,_speed?:number,_dt?:number):void{
    // Use the actual survival-adjusted, clamped destination. Never reconstruct
    // the previous position from a different speed or bypass a stun.
    const dx=p.pos.x-preX,dz=p.pos.z-preZ;
    const len=Math.hypot(dx,dz);
    if(len<1e-6)return;
    const obstacles=this.nearby(preX,preZ);
    // Allow escape from an already-overlapping obstacle, but not deeper entry.
    const allowed=(x:number,z:number,fromX:number,fromZ:number)=>obstacles.every(o=>{
      const d=(x-o.x)**2+(z-o.z)**2,old=(fromX-o.x)**2+(fromZ-o.z)**2;
      return d>=o.r*o.r||d>old+1e-8;
    });
    const steps=Math.max(1,Math.ceil(len/.15));
    let x=preX,z=preZ;
    const sx=dx/steps,sz=dz/steps;
    for(let i=0;i<steps;i++){
      if(allowed(x+sx,z+sz,x,z)){x+=sx;z+=sz;continue;}
      // Slide only along requested axes, never steer in the opposite direction.
      if(Math.abs(sx)>=Math.abs(sz)){
        if(sx&&allowed(x+sx,z,x,z))x+=sx;
        else if(sz&&allowed(x,z+sz,x,z))z+=sz;
        else break;
      }else{
        if(sz&&allowed(x,z+sz,x,z))z+=sz;
        else if(sx&&allowed(x+sx,z,x,z))x+=sx;
        else break;
      }
    }
    p.pos.x=x;p.pos.z=z;
  }

  /**
   * Compute a steering direction toward (tx, tz) that avoids obstacles.
   * Uses a simple direct steering with wall-slide.
   * Returns { mx, mz } normalized direction, or null if completely blocked.
   */
  steer(
    fromX: number,
    fromZ: number,
    tx: number,
    tz: number,
    avoidRadius = 1.2,
  ): { mx: number; mz: number } | null {
    const dx = tx - fromX;
    const dz = tz - fromZ;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.1) return null;

    const dn = dx / dist;
    const dnZ = dz / dist;

    // Direct path is clear → return it
    if (!this.isBlocked(fromX + dn * avoidRadius, fromZ + dnZ * avoidRadius)) {
      return { mx: dn, mz: dnZ };
    }

    // Try 45° offset left (+dnZ, -dn)
    const leftX = dnZ;
    const leftZ = -dn;
    if (!this.isBlocked(fromX + leftX * avoidRadius, fromZ + leftZ * avoidRadius)) {
      return { mx: leftX, mz: leftZ };
    }

    // Try 45° offset right (-dnZ, +dn)
    const rightX = -dnZ;
    const rightZ = dn;
    if (!this.isBlocked(fromX + rightX * avoidRadius, fromZ + rightZ * avoidRadius)) {
      return { mx: rightX, mz: rightZ };
    }

    // Try 90° perpendicular options
    const perp1X = -dnZ;
    const perp1Z = dn;
    if (!this.isBlocked(fromX + perp1X * avoidRadius, fromZ + perp1Z * avoidRadius)) {
      return { mx: perp1X, mz: perp1Z };
    }

    const perp2X = dnZ;
    const perp2Z = -dn;
    if (!this.isBlocked(fromX + perp2X * avoidRadius, fromZ + perp2Z * avoidRadius)) {
      return { mx: perp2X, mz: perp2Z };
    }

    // All directions blocked
    return null;
  }
}