// Build-time only. Pinned upstream source; no CDN/runtime dependency.
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const revision="3d07a13c4c300c5e5b19388f77ae90346b4568d2";
const root=dirname(fileURLToPath(import.meta.url));
const dest=join(root,"src/vendor/brackenwake");
const stamp=join(dest,".source-revision");
export function prepareCharacterSource(){
  if(existsSync(stamp)&&readFileSync(stamp,"utf8").trim()===revision)return;
  const work=mkdtempSync(join(tmpdir(),"drak-character-"));
  const checkout=join(work,"source");
  const git=(...args)=>execFileSync("git",args,{stdio:"inherit",timeout:180000});
  try{
    git("init",checkout);
    git("-C",checkout,"remote","add","origin","https://github.com/holokat/game-assets.git");
    git("-C",checkout,"sparse-checkout","init","--cone");
    git("-C",checkout,"sparse-checkout","set","site/fantasy-studio");
    git("-C",checkout,"fetch","--depth=1","--filter=blob:none","origin",revision);
    git("-C",checkout,"checkout","--detach","FETCH_HEAD");
    const actual=execFileSync("git",["-C",checkout,"rev-parse","HEAD"],{encoding:"utf8"}).trim();
    if(actual!==revision)throw Error("Unexpected asset revision");
    const staging=join(work,"staged");
    // Only source imported by our adapter enters the bundle. Never run
    // upstream build scripts, install its dependencies or embed its editor.
    cpSync(join(checkout,"site/fantasy-studio"),staging,{recursive:true});
    cpSync(join(checkout,"LICENSE"),join(staging,"LICENSE"));
    writeFileSync(join(staging,".source-revision"),revision+"\n");
    mkdirSync(dirname(dest),{recursive:true});
    rmSync(dest,{recursive:true,force:true});
    cpSync(staging,dest,{recursive:true});
    console.log("Prepared pinned character source",revision);
  }finally{rmSync(work,{recursive:true,force:true});}
}
