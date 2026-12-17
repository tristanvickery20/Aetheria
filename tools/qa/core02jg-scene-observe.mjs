import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
assert.equal(process.env.QA_DISPOSABLE,'1');
const path='packages/client/src/scene/Scene.tsx',s=readFileSync(path,'utf8'),anchor='pos.y=me.flying?flyAlt.current:groundY+jumpY.current;';
assert.equal(s.split(anchor).length,2);
writeFileSync(path,s.replace(anchor,anchor+'\n      (window as any).__drakQaVisualPosition={x:pos.x,y:pos.y,z:pos.z};'));
