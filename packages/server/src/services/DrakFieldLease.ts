import {randomUUID} from "node:crypto";
import type {Prisma} from "@prisma/client";
import {prisma} from "../db.js";

export const DRAK_FIELD_LEASE_MS=8000;
export const DRAK_TAMING_RETENTION_MS=24*60*60*1000;
const FIELD="field";
/** Before listening after a process crash, give its last database-clock
 * lease one bounded expiry window. Do not make a client matchmaker request
 * wait longer than its five-second HTTP deadline. A healthy other holder
 * may renew meanwhile; acquisition still fails closed, never steals it. */
export async function waitForFieldStartup():Promise<void>{
 const rows=await prisma.$queryRaw<{remaining:number}[]> `SELECT GREATEST(0,EXTRACT(EPOCH FROM ("expiresAt"-clock_timestamp()))*1000)::double precision AS remaining FROM "DrakFieldLease" WHERE "id"=${FIELD}`;
 const remaining=rows[0]?.remaining??0;
 if(remaining>0)await new Promise(resolve=>setTimeout(resolve,Math.min(DRAK_FIELD_LEASE_MS,Math.ceil(remaining))+100));
}
export class DrakFieldLeaseLost extends Error {}
/** Single durable field world. Database time and row locking fence stale rooms
 * across processes; no process-local mutex or Redis availability assumption. */
export class DrakFieldLease {
 readonly holder=randomUUID();
 private held=false;
 private stopped=false;
 private timer:ReturnType<typeof setInterval>|undefined;
 private renewing=false;
 private deadline=0;
 get active(){return this.held&&!this.stopped&&performance.now()<this.deadline;}
 async tryAcquire():Promise<boolean>{
  if(this.stopped)return false;
  const start=performance.now();
  const rows=await prisma.$queryRaw<{holder:string}[]> `INSERT INTO "DrakFieldLease" ("id","holder","expiresAt")
   VALUES (${FIELD},${this.holder},clock_timestamp()+(${DRAK_FIELD_LEASE_MS}::double precision*interval '1 millisecond'))
   ON CONFLICT ("id") DO UPDATE SET "holder"=EXCLUDED."holder","expiresAt"=EXCLUDED."expiresAt"
   WHERE "DrakFieldLease"."expiresAt"<=clock_timestamp()
   RETURNING "holder"`;
  this.held=rows.length===1&&rows[0].holder===this.holder;
  this.deadline=start+DRAK_FIELD_LEASE_MS;
  return this.active;
 }
 async acquire(onLost:()=>void):Promise<void>{
  // Room disposal can briefly overlap a new join. Keep this below the
  // matchmaker HTTP timeout; the startup wait handles crash recovery.
  const until=Date.now()+1500;
  while(!await this.tryAcquire()){
   if(this.stopped||Date.now()>=until)throw new DrakFieldLeaseLost("field already active");
   await new Promise(resolve=>setTimeout(resolve,250));
  }
  this.timer=setInterval(()=>{void this.heartbeat(onLost);},2000);this.timer.unref?.();
 }
 private async heartbeat(onLost:()=>void){
  if(!this.held||this.stopped||this.renewing)return;
  this.renewing=true;
  const start=performance.now();
  try{
   if(!this.active)throw new DrakFieldLeaseLost("local lease deadline expired");
   const rows=await prisma.$queryRaw<{holder:string}[]> `UPDATE "DrakFieldLease"
     SET "expiresAt"=clock_timestamp()+(${DRAK_FIELD_LEASE_MS}::double precision*interval '1 millisecond')
     WHERE "id"=${FIELD} AND "holder"=${this.holder} AND "expiresAt">clock_timestamp() RETURNING "holder"`;
   if(rows.length!==1)throw new DrakFieldLeaseLost("field lease expired");
   this.deadline=start+DRAK_FIELD_LEASE_MS;
  }catch(e){if(this.held&&!this.stopped){this.held=false;clearInterval(this.timer);console.error("[Drak field] lease lost",e);onLost();}}
  finally{this.renewing=false;}
 }
 async fence(tx:Prisma.TransactionClient):Promise<void>{
  if(!this.active)throw new DrakFieldLeaseLost("field lease inactive");
  const rows=await tx.$queryRaw<{holder:string}[]> `SELECT "holder" FROM "DrakFieldLease"
   WHERE "id"=${FIELD} AND "holder"=${this.holder} AND "expiresAt">clock_timestamp() FOR UPDATE`;
  if(rows.length!==1)throw new DrakFieldLeaseLost("field lease fenced");
 }
 async close():Promise<void>{
  this.stopped=true;this.held=false;clearInterval(this.timer);
  // Never release another room's ownership. Pending transactions holding the
  // row lock finish before this update; new ones fail the local fence.
  await prisma.$executeRaw `UPDATE "DrakFieldLease" SET "expiresAt"=clock_timestamp() WHERE "id"=${FIELD} AND "holder"=${this.holder}`;
 }
}
