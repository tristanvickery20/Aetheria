import test from "node:test";
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {readFileSync} from "node:fs";
import {dirname,join} from "node:path";
import vm from "node:vm";
const require=createRequire(import.meta.url);
const cjs=join(dirname(require.resolve("colyseus.js")),"transport","WebSocketTransport.js");
const esm=join(dirname(cjs),"../../esm/transport/WebSocketTransport.mjs");
for(const file of [cjs,esm]){
 test("locked transport uses browser protocols only: "+file.split("/").at(-1),()=>{
  let source=readFileSync(file,"utf8");
  // Exercise the actual installed constructor body, without real network I/O.
  const start=source.indexOf("class WebSocketTransport");
  const end=source.indexOf("\n}",start);
  assert.ok(start>=0&&end>start);
  const body=source.slice(start,end+2);
  for(const browser of [true,false]){
   const calls=[];
   class WebSocket {constructor(...args){calls.push(args);if(browser&&typeof args[1]==="object"&&!Array.isArray(args[1]))throw Error("invalid browser subprotocol");}}
   const sandbox={WebSocket,...(browser?{window:{WebSocket}}:{})};
   const T=vm.runInNewContext(body+"\nWebSocketTransport",sandbox);
   const transport=new T({});transport.protocols=["example"];transport.connect("ws://localhost",{"x-test":"value"});
   assert.equal(calls.length,1);
   assert.equal(calls[0][0],"ws://localhost");
   if(browser)assert.deepEqual(calls[0][1],["example"]);
   else {assert.equal(calls[0][1].headers["x-test"],"value");assert.equal(calls[0][1].protocols[0],"example");}
   assert.equal(transport.ws.binaryType,"arraybuffer");
  }
 });
}
