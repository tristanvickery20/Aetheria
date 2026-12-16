// Test-only instrumentation of the exact source checkout. Never deployed.
import {readFileSync,writeFileSync} from 'node:fs';
const root='packages/client/src/ui/';
function replace(path,anchor,withText){const s=readFileSync(root+path,'utf8');if(s.split(anchor).length!==2)throw Error('instrumentation anchor '+path);writeFileSync(root+path,s.replace(anchor,withText));}
const path='DrakContextBar.tsx';
replace(path,' const automatic:DrakBarMode=', ' if((window as any).__qaProfile)(window as any).__qaProfile.context++;\n const automatic:DrakBarMode=');
replace('drakMobileExploration.ts',' const item=drakItem(id),action=drakQuickAction(id);',' const qa=(globalThis as any).__qaProfile,started=qa?performance.now():0;if(qa)qa.slots++;\n const item=drakItem(id),action=drakQuickAction(id);');
replace('drakMobileExploration.ts',' return {total,status,short,available,label:', ' if(qa)qa.slotMs+=performance.now()-started;\n return {total,status,short,available,label:');
