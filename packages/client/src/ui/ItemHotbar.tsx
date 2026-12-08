// Item hotbar — 5 slots bound to number keys 1..5.
// Bind: from Inventory, right-click an item → dispatchEvent("hotbar:bind", { itemId })
// Clear: right-click an occupied hotbar slot.
// Use: press 1..5 (keyboard) or click the slot. Server cooldowns honored.

import { useEffect, useState } from "react";
import type { Room } from "colyseus.js";
import { ITEMS, type WorldState } from "@game/shared";
import { useStore } from "../store";
import { useRecallCooldown } from "../hooks/useRecallCooldown";

export function ItemHotbar({ room }: { room: Room<WorldState> }) {
  const [,tick] = useState(0);
  useEffect(()=>{const id=setInterval(()=>tick(v=>v+1),250); return ()=>clearInterval(id);},[]);
  const hotbar = useStore((s) => s.hotbar);
  const setSlot = useStore((s) => s.setHotbarSlot);
  const recallCd = useRecallCooldown(room);

  const me = room.state.players.get(room.sessionId);
  const findInvIdx = (itemId: string | null): number => {
    if (!itemId || !me) return -1;
    for (let i = 0; i < me.inventory.length; i++) {
      if (me.inventory[i].itemId === itemId) return i;
    }
    return -1;
  };
  const useSlot = (slot: number) => {
    const itemId = hotbar[slot];
    if (!itemId) return;
    if (itemId === "recall_stone" && recallCd > 0) return;
    const idx = findInvIdx(itemId);
    if (idx < 0) return;
    room.send("useItem", { invIndex: idx });
  };

  // Keyboard 1..5
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t?.tagName === "INPUT" || t?.tagName === "TEXTAREA") return;
      if (!e.shiftKey || e.ctrlKey || e.altKey || e.metaKey || e.repeat) return;
      const n = Number(e.code.replace(/^Digit/, ""));
      if (/^Digit[1-5]$/.test(e.code)) useSlot(n - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [hotbar, recallCd, room]);

  // Bind from inventory via custom event
  useEffect(() => {
    const onBind = (e: Event) => {
      const detail = (e as CustomEvent<{ itemId: string }>).detail;
      if (!detail?.itemId) return;
      const empty = hotbar.findIndex((s) => s === null);
      const slot = empty >= 0 ? empty : 0;
      setSlot(slot, detail.itemId);
    };
    window.addEventListener("hotbar:bind", onBind);
    return () => window.removeEventListener("hotbar:bind", onBind);
  }, [hotbar, setSlot]);

  return <div className="drak-slot-row" aria-label="Item slots">
    {Array.from({length:12},(_,i)=>{
      const itemId=hotbar[i] ?? null;
      const def=itemId?ITEMS[itemId]:null;
      const idx=findInvIdx(itemId);
      const qty=idx>=0 && me?me.inventory[idx].qty:0;
      const onCd=itemId==="recall_stone" && recallCd>0;
      return <button type="button" key={i} className={`drak-slot ${def?"":"drak-empty"}`}
        disabled={i>=hotbar.length || !def || idx<0 || onCd}
        onClick={()=>useSlot(i)} onContextMenu={e=>{e.preventDefault();if(i<hotbar.length)setSlot(i,null);}}
        title={def?def.name+" — Shift+"+(i+1):i<hotbar.length?"Bind from inventory":"Reserved item slot"}>
        {i<hotbar.length && <span className="drak-slot-key">S{i+1}</span>}
        {def && <span>{def.icon}</span>}
        {qty>0 && <span className="drak-slot-count">{qty}</span>}
        {onCd && <span className="absolute inset-0 grid place-items-center bg-black/75 text-xs">{recallCd}s</span>}
      </button>;
    })}
  </div>;
}
