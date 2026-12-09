import {useEffect,useRef,useState} from "react";
import {Canvas,useFrame} from "@react-three/fiber";
import {OrbitControls} from "@react-three/drei";
import {
  buildModularActor, DEFAULT_STUDIO_CHOICE, FACE_OPTIONS, HAIR_OPTIONS,
  SKIN_OPTIONS, HAIR_COLOR_OPTIONS, STUDIO_MOTIONS,
  type StudioChoice,type StudioMotion,type ModularActor,
} from "../scene/models/DrakModularActor";
import "./DrakCharacterStudio.css";
import {DEFAULT_APPEARANCE, DEFAULT_FIGHTER_STARTER, DRAK_STARTER_PACKAGES, getDrakStarter, drakItem, starterContents, createFighterProfile, deriveFighterProfile, type ModularAppearance} from "@game/shared";
import {useStore,type CharacterSummary} from "../store";

const label=(s:string)=>s.replace(/[_-]/g," ").replace(/\b\w/g,x=>x.toUpperCase());
function ActorView({actor,motion}:{actor:ModularActor;motion:StudioMotion}){
  useEffect(()=>{actor.animator.set(motion);},[actor,motion]);
  useFrame((_,dt)=>actor.animator.update(Math.min(dt,.05)));
  return <primitive object={actor.root} dispose={null}/>;
}
function Choice({name,value,options,onChange}:{name:string;value:string;options:readonly string[];onChange:(v:string)=>void}){
  return <label className="drak-studio-field"><span>{name}</span><select value={value} onChange={e=>onChange(e.target.value)}>{options.map(v=><option value={v} key={v}>{label(v)}</option>)}</select></label>;
}
export default function DrakCharacterStudio({onBack,onCreated}:{onBack:()=>void;onCreated?:(c:CharacterSummary)=>void}){
  const token=useStore(s=>s.token);
  const [name,setName]=useState("");
  const [saving,setSaving]=useState(false);
  const [saveError,setSaveError]=useState("");
  const [starterId,setStarterId]=useState(DEFAULT_FIGHTER_STARTER);
  const starter=getDrakStarter("fighter",starterId)!;
  const stats=deriveFighterProfile(createFighterProfile("variant_human",starterId));
  const initial=():StudioChoice=>({...DEFAULT_STUDIO_CHOICE});
  function chooseStarter(id:string){
    const p=getDrakStarter("fighter",id);
    if(!p)return;
    setStarterId(id);
    setChoice(c=>({...c,weapon:p.slots.main_hand as StudioChoice["weapon"],armor:p.slots.chest==="chain_mail"?"chain":"leather",shield:p.slots.off_hand==="shield"}));
  }
  const [choice,setChoice]=useState<StudioChoice>(initial);
  const [motion,setMotion]=useState<StudioMotion>("idle");
  const [actor,setActor]=useState<ModularActor|null>(null);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState("");
  const generation=useRef(0);
  useEffect(()=>{
    const id=++generation.current;
    let owned:ModularActor|null=null;
    setLoading(true);setError("");setActor(null);
    buildModularActor(choice).then(next=>{
      if(generation.current!==id){next.dispose();return;}
      owned=next;setActor(next);setLoading(false);
    }).catch(e=>{if(generation.current===id){setError(e instanceof Error?e.message:"Unable to build character");setLoading(false);}});
    return ()=>{generation.current++;owned?.dispose();};
  },[choice]);
  function patch<K extends keyof StudioChoice>(key:K,value:StudioChoice[K]){
    setChoice(c=>({...c,[key]:value}));
  }
  async function save(){
    if(!onCreated||saving||loading||error||!actor||!token)return;
    setSaving(true);setSaveError("");
    const modular:ModularAppearance={version:1,body:choice.body,face:choice.face,hair:choice.hair,skin:choice.skin,hairColor:choice.hairColor};
    try{
      const response=await fetch("/api/auth/characters",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},
        body:JSON.stringify({name:name.trim(),job:"fighter",starterId,appearance:{...DEFAULT_APPEARANCE,race:"variant_human",modular}})});
      const data=await response.json();
      if(!response.ok)throw Error(data.error??"Character creation failed");
      onCreated(data.character);
    }catch(e){setSaveError(e instanceof Error?e.message:"Character creation failed");}finally{setSaving(false);}
  }
  return <main className="drak-studio">
    <header><button type="button" disabled={saving} onClick={onBack}>‹ Back</button><div><h1>Character Studio</h1><p>Tales of Drak · {onCreated?"Create Variant Human Fighter":"Model preview"}</p></div><button type="button" disabled={saving} onClick={()=>{setStarterId(DEFAULT_FIGHTER_STARTER);setChoice(initial());setMotion("idle");}}>Reset</button></header>
    <div className="drak-studio-layout">
      <section className="drak-studio-stage" aria-label="3D character preview">
        <Canvas camera={{position:[2.7,1.55,3.6],fov:36}} dpr={[1,1.25]} gl={{antialias:true}}>
          <color attach="background" args={["#1b1c1c"]}/>
          <ambientLight intensity={0.9} color="#c3c6ce"/>
          <directionalLight position={[4,5,3]} intensity={2} color="#f1ddbf"/>
          <directionalLight position={[-3,2,-3]} intensity={1.1} color="#9eafc2"/>
          <mesh position={[0,-.08,0]}><cylinderGeometry args={[.8,.9,.15,24]}/><meshStandardMaterial color="#48453f" roughness={.95}/></mesh>
          {actor&&!loading&&<ActorView actor={actor} motion={motion}/>}
          <OrbitControls target={[0,.9,0]} enablePan={false} minDistance={1.8} maxDistance={7} maxPolarAngle={Math.PI*.53}/>
        </Canvas>
        {loading&&<div className="drak-studio-status" role="status">Building character…</div>}
        {error&&<div className="drak-studio-status" role="alert">{error}</div>}
        <div className="drak-studio-hint">Drag to rotate · Pinch to zoom</div>
      </section>
      <section className="drak-studio-settings" aria-label="Appearance and equipment">
        {onCreated&&<><h2>Identity</h2><label className="drak-studio-field"><span>Name</span><input className="drak-studio-name" value={name} maxLength={16} disabled={saving} onChange={e=>setName(e.target.value)}/></label><p className="drak-studio-note">Variant Human · Fighter · Level 1. Other races use the original creator.</p></>}
        <h2>Appearance</h2>
        <Choice name="Body type" value={choice.body} options={["male","female"]} onChange={v=>setChoice(c=>({...c,body:v==="female"?"female":"male",hair:"default",face:"default"}))}/>
        <Choice name="Face" value={choice.face} options={FACE_OPTIONS[choice.body]} onChange={v=>patch("face",v)}/>
        <Choice name="Hairstyle" value={choice.hair} options={HAIR_OPTIONS[choice.body]} onChange={v=>patch("hair",v)}/>
        <Choice name="Skin tone" value={choice.skin} options={SKIN_OPTIONS} onChange={v=>patch("skin",v)}/>
        <Choice name="Hair color" value={choice.hairColor} options={HAIR_COLOR_OPTIONS} onChange={v=>patch("hairColor",v)}/>
        {onCreated&&<><h2>Starting equipment</h2>
          <label className="drak-studio-field"><span>Fighter package</span><select value={starterId} disabled={saving} onChange={e=>chooseStarter(e.target.value)}>{DRAK_STARTER_PACKAGES.fighter.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
          <p className="drak-studio-note">HP {stats.maxHp} · AC {stats.ac} · Attack +{stats.attackBonus}</p>
          <div className="drak-studio-note">{starterContents(starter).map(({id,qty})=><div key={id}>{qty>1?qty+" × ":""}{drakItem(id)?.name}</div>)}</div>
          <p className="drak-studio-note">Saved Drak starter gear; not active in legacy world combat yet.</p>
        </>}
        {!onCreated&&<><h2>Equipment</h2>
        <Choice name="Chest armor" value={choice.armor} options={["chain","leather","plate"]} onChange={v=>patch("armor",v as StudioChoice["armor"])}/>
        <Choice name="Weapon" value={choice.weapon} options={["longsword","greatsword","longbow","none"]} onChange={v=>patch("weapon",v as StudioChoice["weapon"])}/>
        <label className="drak-studio-field"><span>Shield</span><input type="checkbox" checked={choice.shield&&choice.weapon==="longsword"} disabled={choice.weapon!=="longsword"} onChange={e=>patch("shield",e.target.checked)}/></label>
        </>}
        <h2>Animation</h2>
        <Choice name="Motion" value={motion} options={STUDIO_MOTIONS} onChange={v=>setMotion(v as StudioMotion)}/>
        {onCreated?<><p className="drak-studio-note">Your appearance and chosen starter package are saved together. The game grants only the selected package.</p><button type="button" className="drak-studio-create" disabled={saving||loading||!!error||!actor||!token||!/^[a-zA-Z0-9_]{2,16}$/.test(name.trim())} onClick={save}>{saving?"Creating…":"Create character"}</button>{saveError&&<p role="alert">{saveError}</p>}</>:<p className="drak-studio-note">Preview only. No character, equipment or stats will be saved or changed.</p>}
        <a href="/third-party/brackenwake-LICENSE.txt" target="_blank" rel="noreferrer">Model source license</a>
      </section>
    </div>
  </main>;
}
