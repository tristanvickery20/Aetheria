import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { randomBytes } from "node:crypto";
const require = createRequire(process.env.QA_BROWSER_PACKAGE);
const engine = process.env.QA_ENGINE || "chromium";
const browser = await require("playwright")[engine].launch(engine === "chromium" ? { args:["--use-angle=swiftshader","--enable-unsafe-swiftshader"] } : {});
const mobile = engine === "webkit";
const context = await browser.newContext(mobile ? {viewport:{width:844,height:390},isMobile:true,hasTouch:true,deviceScaleFactor:1} : {viewport:{width:1440,height:900},deviceScaleFactor:1});
const page = await context.newPage();
const root = "http://127.0.0.1:5173";
const output = "qa-evidence";
await mkdir(output,{recursive:true});
const results = [];
const check = (name, condition) => { assert.ok(condition,name); results.push(name); console.log("PASS",name); };
const snap = async name => {
  await page.locator(".entrance-backdrop img").first().evaluate(async img => {await img.decode();});
  await page.screenshot({path:`${output}/${engine}-${name}.png`,animations:"disabled"});
};
const username = "gate"+randomBytes(4).toString("hex");
const password = "DraK9!"+randomBytes(12).toString("hex");
const hero = "Aldric";
const login = async (pass=password) => {
  await page.getByLabel("Username",{exact:true}).fill(username);
  await page.getByLabel("Password",{exact:true}).fill(pass);
  await page.getByRole("button",{name:/Enter World/}).click();
};
try {
  await page.goto(root,{waitUntil:"domcontentloaded"});
  await page.locator(".entrance-status[data-state=ready]").waitFor({timeout:25_000});
  check("health probe reports real reachable realm", await page.locator(".entrance-status").innerText() === "Realm reachable");
  check("login no WebGL canvas",await page.locator("canvas").count()===0);
  await snap("01-login");
  // Simulate a reverse proxy serving an HTML outage response without touching the backend.
  await page.route("**/api/auth/login",r=>r.fulfill({status:503,contentType:"text/html",body:"<html>Starting</html>"}));
  await login();
  await page.getByRole("alert").filter({hasText:"temporarily unavailable"}).waitFor();
  check("HTML 503 handled without Safari parser exception",!(await page.getByRole("alert").innerText()).includes("expected pattern"));
  await page.getByLabel("Password",{exact:true}).fill("");
  await snap("02-unavailable");
  await page.unroute("**/api/auth/login");
  await page.route("**/api/auth/login", async r=>{
    await new Promise(resolve=>setTimeout(resolve,6800));
    await r.fulfill({status:200,contentType:"text/html",body:"<html>Not JSON</html>"});
  });
  await login();
  await page.getByText("Still waiting for the realm.",{exact:false}).waitFor();
  check("slow authentication feedback renders",await page.getByRole("button",{name:/Connecting/}).isDisabled());
  await page.getByRole("alert").filter({hasText:"unexpected response"}).waitFor();
  check("200 HTML treated as invalid response",await page.getByRole("button",{name:/Enter World/}).isEnabled());
  await page.unroute("**/api/auth/login");
  await login("NotThePassword9!");
  await page.getByRole("alert").waitFor();
  check("real rejection does not establish session",!(await page.evaluate(()=>localStorage.getItem("token"))));
  await page.getByRole("button",{name:/Register/}).click();
  await page.getByLabel("Username",{exact:true}).fill("");
  await page.getByLabel("Password",{exact:true}).fill("");
  await snap("03-registration");
  await page.getByLabel("Username",{exact:true}).fill(username);
  await page.getByLabel("Password",{exact:true}).fill(password);
  await page.getByLabel("Private preview invite (if required)").fill(process.env.DRAK_PREVIEW_INVITE);
  await page.getByText("Remember username on this device").click();
  await page.getByRole("button",{name:/Create Account/}).click();
  await page.getByRole("button",{name:/Create other races/}).waitFor();
  await page.waitForFunction(()=>!document.querySelector(".drak-select-roster .drak-select-new:disabled"));
  check("real UI registration establishes session and empty roster",await page.getByRole("button",{name:"Enter game"}).isDisabled());
  await snap("04-empty-roster");
  // Use the unchanged actual creator UI and authoritative endpoint.
  await page.getByRole("button",{name:/Create other races/}).click();
  await page.getByPlaceholder("Set name (2-16 characters)").fill(hero);
  await page.getByRole("button",{name:"✦ Create",exact:true}).click({timeout:30_000});
  await page.getByRole("button",{name:/Aldric/}).waitFor({timeout:60_000});
  await page.locator(".drak-select-canvas canvas").waitFor();
  await page.waitForTimeout(1200);
  check("actual character creation and selectable 3D preview",await page.getByRole("button",{name:"Enter game"}).isEnabled());
  await snap("05-character-select");
  const before = await page.evaluate(async ()=>{
    const res=await fetch("/api/auth/characters",{headers:{Authorization:"Bearer "+localStorage.getItem("token")}});
    return (await res.json()).characters;
  });
  check("authoritative fixture contains created character",before.length===1 && before[0].name===hero);
  await page.getByRole("button",{name:"Log out"}).click();
  await page.getByLabel("Username",{exact:true}).waitFor();
  check("remembered username and no stored password",await page.getByLabel("Username",{exact:true}).inputValue()===username && !(await page.evaluate(()=>localStorage.getItem("savedCreds"))));
  await login();
  await page.getByRole("button",{name:/Aldric/}).waitFor({timeout:45_000});
  await page.waitForFunction(()=>!document.querySelector(".drak-select-roster .drak-select-new:disabled"));
  const after = await page.evaluate(async ()=>{
    const res=await fetch("/api/auth/characters",{headers:{Authorization:"Bearer "+localStorage.getItem("token")}});
    return (await res.json()).characters;
  });
  assert.deepEqual(after,before);
  check("relogin preserves character ID, appearance, equipment and progression",true);
  // Roster error cannot remove stored authoritative data or permit a stale entry.
  await page.route("**/api/auth/characters",r=>r.fulfill({status:502,contentType:"text/html",body:"offline"}));
  await page.reload({waitUntil:"domcontentloaded"});
  // The baseline restores no token automatically; sign in again if necessary.
  if (await page.getByLabel("Username",{exact:true}).isVisible()) await login();
  await page.getByText("Could not refresh characters.",{exact:false}).waitFor({timeout:30_000});
  check("roster failure requires explicit retry",await page.getByRole("button",{name:"Retry connection"}).isVisible() && await page.getByRole("button",{name:"Enter game"}).isDisabled());
  await page.unroute("**/api/auth/characters");
  await page.getByRole("button",{name:"Retry connection"}).click();
  await page.getByRole("button",{name:/Aldric/}).waitFor();
  await page.getByRole("button",{name:"Log out"}).click();
  await page.getByRole("button",{name:/Forgot Password/}).click();
  await page.locator(".entrance-recovery .entrance-panel").waitFor();
  check("recovery remains accessible in new shell",await page.locator(".entrance-recovery canvas").count()===0);
  await snap("06-account-recovery");
  await page.getByRole("button",{name:/Back to Login/i}).click();
  if (mobile) {
    await page.setViewportSize({width:390,height:844});
    await snap("07-portrait-login");
    await page.getByRole("button",{name:/Register/}).click();
    await snap("08-portrait-registration");
    await page.setViewportSize({width:568,height:300});
    await page.getByRole("button",{name:/Create Account/}).scrollIntoViewIfNeeded();
    check("short landscape registration action reachable",await page.getByRole("button",{name:/Create Account/}).isVisible());
    const geometry=await page.locator(".entrance-shell").evaluate(el=>({scrollWidth:el.scrollWidth,clientWidth:el.clientWidth}));
    check("short landscape has no horizontal overflow",geometry.scrollWidth<=geometry.clientWidth+1);
    await snap("09-short-landscape-registration");
  }
  await writeFile(`${output}/${engine}-results.json`,JSON.stringify({engine,assertions:results,pass:true},null,2));
} catch(error) {
  await page.screenshot({path:`${output}/${engine}-failure.png`,animations:"disabled"}).catch(()=>{});
  await writeFile(`${output}/${engine}-results.json`,JSON.stringify({engine,assertions:results,pass:false,error:String(error)},null,2));
  throw error;
} finally {await browser.close();}
