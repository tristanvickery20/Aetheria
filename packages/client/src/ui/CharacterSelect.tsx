import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { parseAppearance, drakRaceName, JOBS, ABILITIES, deriveFighterProfile, deriveDrakArmor, drakItem, type JobId } from "@game/shared";
import { useStore, type CharacterSummary } from "../store";
import { SavedHeroModel } from "../scene/models/SavedHeroModel";
import { CharacterCreator } from "./CharacterCreator";
import { DrakBrand, EntranceBackdrop } from "./Entrance";
import { entranceFetch, readEntranceResponse } from "./entranceResponse";
import "./DrakCharacterSelect.css";
import { useT } from "../locales/useT";

const MAX = 3;
const CharacterStudio = lazy(()=>import("./DrakCharacterStudio"));
const DrakInventory=lazy(()=>import("./DrakInventory"));
const DrakPractice=lazy(()=>import("./DrakPractice"));

export function CharacterSelect() {
  const t = useT();
  const { token, username, characters, setCharacters, selectCharacter, logout } = useStore();
  const [creating, setCreating] = useState(false);
  const [inventory,setInventory]=useState(false);
  const [practice,setPractice]=useState(false);
  const [studio, setStudio] = useState<"preview"|"create"|null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [rosterState, setRosterState] = useState<"loading" | "ready" | "error">("loading");
  const [rosterAttempt, setRosterAttempt] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(characters?.[0]?.id ?? null);

  useEffect(() => {
    if (!token) return;
    let active = true;
    const controller = new AbortController();
    setRosterState("loading");
    entranceFetch("/api/auth/characters", { headers: { Authorization: `Bearer ${token}` }, signal: controller.signal })
      .then(d => {
        if (!Array.isArray(d.characters)) throw new Error("Invalid character roster");
        if (!active) return;
        const roster = d.characters as CharacterSummary[];
        setCharacters(roster);
        setSelectedId(previous => roster.some(c => c.id === previous) ? previous : roster[0]?.id ?? null);
        setRosterState("ready");
      })
      .catch(() => { if (active) setRosterState("error"); });
    return () => { active = false; controller.abort(); };
  }, [token, rosterAttempt, setCharacters]);

  if (studio) return <Suspense fallback={<div className="drak-select"><p>Loading Character Studio…</p><button onClick={()=>setStudio(null)}>Back</button></div>}><CharacterStudio onBack={()=>setStudio(null)} onCreated={studio==="create"?(c)=>{setCharacters([...(characters??[]),c]);setSelectedId(c.id);setStudio(null);}:undefined}/></Suspense>;

  if (creating) {
    return (
      <CharacterCreator
        onCancel={() => setCreating(false)}
        onCreated={(c) => {
          setCharacters([...(characters ?? []), c]);
          setSelectedId(c.id);
          setCreating(false);
        }}
      />
    );
  }

  const list = characters ?? [];
  const selected = list.find((c) => c.id === selectedId) ?? null;
  if(practice&&selected?.drakGear&&selected.drakProfile&&token)return <Suspense fallback={<div className="drak-select">Loading Fighter practice…</div>}><DrakPractice key={selected.id} character={selected} token={token} onBack={()=>setPractice(false)}/></Suspense>;
  if(inventory&&selected?.drakGear&&(selected.drakProfile||selected.drakWizardProfile)&&token)return <Suspense fallback={<div className="drak-select">Loading inventory…</div>}><DrakInventory key={selected.id} character={selected} token={token} onClose={()=>setInventory(false)} onUpdate={gear=>setCharacters((useStore.getState().characters??[]).map(c=>c.id===selected.id?{...c,drakGear:gear}:c))}/></Suspense>;

  async function onDelete(id: string) {
    if (!confirm(t("charsel.deleteConfirm"))) return;
    setBusy(true);
    setErr(null);
    try {
      const res = await fetch(`/api/auth/characters/${id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) await readEntranceResponse(res);
      const nextList = list.filter((c) => c.id !== id);
      setCharacters(nextList);
      if (selectedId === id) setSelectedId(nextList[0]?.id ?? null);
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  }

  function onPlay() {
    if (!selectedId) return;
    selectCharacter(selectedId);
  }

  const jobName = (job:string) => JOBS[job as JobId]?.name ?? job;
  const ap = selected ? parseAppearance(selected.appearance) : null;
  const profile = selected?.drakProfile;
  const derived = profile ? deriveFighterProfile(profile) : null;
  return (
    <main className="drak-select">
      <EntranceBackdrop />
      <header className="drak-select-header">
        <DrakBrand compact />
        <div><h2>Choose your hero</h2><p>{username}</p></div>
      </header>
      <div className="drak-select-content">
        <section className="drak-select-roster" aria-label="Character roster">
          <h2>Characters <small>{list.length} / {MAX}</small></h2>
          {rosterState === "loading" && <p className="drak-select-note" role="status">Loading character roster…</p>}
          {rosterState === "error" && <div className="drak-select-roster-error" role="alert">Could not refresh characters. Saved characters have not been removed.<button type="button" className="drak-select-new" onClick={() => setRosterAttempt(n => n + 1)}>Retry connection</button></div>}
          {list.map(c=><button type="button" key={c.id}
            className={`drak-select-card ${selectedId===c.id?"is-selected":""}`}
            aria-pressed={selectedId===c.id} disabled={busy}
            onClick={()=>setSelectedId(c.id)}>
            <span className="drak-select-emblem" aria-hidden="true">✦</span>
            <span><strong>{c.name}</strong><small>Level {c.level} · {jobName(c.job)}</small></span>
          </button>)}
          {list.length<MAX && <><button type="button" className="drak-select-new" disabled={busy || rosterState !== "ready"} onClick={()=>setStudio("create")}>＋ Create modular hero</button><button type="button" className="drak-select-new" disabled={busy || rosterState !== "ready"} onClick={()=>setCreating(true)}>Create other races</button></>}
          <button type="button" className="drak-select-new" disabled={busy} onClick={()=>setStudio("preview")}>Character Studio (preview)</button>
        </section>
        <section className="drak-select-preview" aria-label="Character preview">
          <div className="drak-select-canvas">
            {selected ? <Canvas camera={{position:[0,1.6,4.8],fov:37}} dpr={[1,1.25]} gl={{antialias:true,alpha:true}}>
              <ambientLight intensity={0.75} color="#b4b7b9"/>
              <directionalLight position={[4,5,3]} intensity={1.4} color="#e2ccb1"/>
              <directionalLight position={[-3,2,-3]} intensity={0.65} color="#9eafc2"/>
              {selected && ap && <Rotating><group position={[0,-0.85,0]}>
                <SavedHeroModel key={selected.id} bodyColor={ap.shirt} appearance={ap} drakGear={selected.drakGear??undefined} isMoving={()=>false} />
              </group></Rotating>}
              <Pedestal/>
            </Canvas> : <div className="drak-select-empty" aria-hidden="true"><span>✦</span></div>}
          </div>
          {selected ? <div className="drak-select-caption"><strong>{selected.name}</strong><span>Level {selected.level} · {jobName(selected.job)}</span></div> : <div className="drak-select-caption">Create a character to begin.</div>}
        </section>
        <section className="drak-select-details" aria-label="Character details">
          <h2>Character details</h2>
          {selected && ap ? <>
            <DetailRow label="Race" value={ap.race ? drakRaceName(ap.race) : "Legacy human"}/>
            <DetailRow label="Class" value={jobName(selected.job)}/>
            <DetailRow label="Level" value={String(selected.level)}/>
            <DetailRow label="Location" value={selected.mapId}/>
            {profile && derived ? <div className="drak-select-note">
              <strong>Drak rules preview · Level {profile.level}</strong>
              <div className="grid grid-cols-3 gap-1 mt-2">
                {ABILITIES.map(k=><span key={k} className="drak-frame p-1 text-center">{k.toUpperCase()} {profile.scores[k]}</span>)}
              </div>
              <DetailRow label="Preview HP" value={String(derived.maxHp)}/>
              <DetailRow label="Preview AC" value={String(selected.drakGear?deriveDrakArmor(selected.drakGear,"fighter",profile.scores).ac:derived.ac)}/>
              <DetailRow label="Proficiency" value={"+"+derived.proficiency}/>
              <DetailRow label="Preview weapon" value={selected.drakGear?(drakItem(selected.drakGear.slots.main_hand)?.name??"Unarmed"):derived.weapon.name}/>
              {selected.drakGear&&<><h3 className="mt-2 text-xs font-bold">Saved Drak loadout</h3>
                {Object.entries(selected.drakGear.slots).map(([slot,id])=><DetailRow key={slot} label={slot.replaceAll("_"," ")} value={drakItem(id)?.name??String(id)}/>)}
                <h3 className="mt-2 text-xs font-bold">Starter inventory</h3>
                {Object.entries(selected.drakGear.bag).map(([id,qty])=><DetailRow key={id} label={drakItem(id)?.name??id} value={String(qty)}/>)}
              </>}
              <p>Not active in live combat. Existing HP, equipment and level remain unchanged.</p>
            </div> : selected.drakWizardProfile?<div className="drak-select-note"><strong>Wizard · Level {selected.drakWizardProfile.level}</strong><p>Known spells: {selected.drakWizardProfile.spells.known.map(id=>id.replaceAll("_"," ")).join(", ")}</p><p>Saved spell slots and equipment.</p></div>:<p className="drak-select-note">Legacy playtest character. Your existing progression is preserved.</p>}
          </> : <p className="drak-select-note">No character selected.</p>}
        </section>
      </div>
      <footer className="drak-select-footer">
        {err && <p role="alert" className="drak-select-error">{err}</p>}
        <button type="button" className="drak-select-play" disabled={!selected||busy||rosterState !== "ready"} onClick={onPlay}>Enter game</button>
        <div className="drak-select-secondary">
          {selected?.drakGear&&(selected.drakProfile||selected.drakWizardProfile)&&<>{selected.drakProfile&&<button type="button" disabled={busy} onClick={()=>setPractice(true)}>Fighter practice</button>}<button type="button" disabled={busy} onClick={()=>setInventory(true)}>Character &amp; inventory</button></>}
          <button type="button" disabled={busy} onClick={logout}>Log out</button>
          {selected && <button type="button" className="drak-select-delete" disabled={busy || rosterState !== "ready"} onClick={()=>onDelete(selected.id)}>Delete character</button>}
        </div>
      </footer>
    </main>
  );
}

function DetailRow({label,value}:{label:string;value:string}) {
  return <div className="drak-select-detail"><span>{label}</span><strong>{value}</strong></div>;
}

function Rotating({ children }: { children: React.ReactNode }) {
  const ref = useRef<THREE.Group>(null);
  const reducedMotion = useRef(window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  useFrame((_, dt) => {
    if (ref.current && !reducedMotion.current) ref.current.rotation.y += dt * 0.4;
  });
  return <group ref={ref}>{children}</group>;
}

function Pedestal(){
  return <group position={[0,-0.93,0]}>
    <mesh><cylinderGeometry args={[0.85,0.98,0.16,10]}/><meshStandardMaterial color="#5b5852" roughness={0.96}/></mesh>
    <mesh position={[0,-0.12,0]}><cylinderGeometry args={[1.02,1.06,0.10,10]}/><meshStandardMaterial color="#343331" roughness={0.96}/></mesh>
  </group>;
}

export type { CharacterSummary };

