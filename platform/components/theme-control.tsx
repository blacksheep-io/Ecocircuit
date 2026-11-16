"use client";

import {useEffect, useId, useRef, useState, type KeyboardEvent} from "react";
import {Check, ChevronDown, Monitor, Moon, Sun} from "lucide-react";
import {useTheme} from "./theme-provider";
import type {ThemePreference} from "../lib/theme-preference";

const options = [{value:"light", label:"Light", Icon:Sun}, {value:"dark", label:"Dark", Icon:Moon}, {value:"system", label:"System", Icon:Monitor}] as const;

export function ThemeControl({placement="public"}: {placement?:"public"|"workspace"|"standalone"}) {
  const {preference, theme, setPreference} = useTheme();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null), trigger = useRef<HTMLButtonElement>(null), menu = useRef<HTMLDivElement>(null);
  const menuId = `appearance-${useId()}`;
  useEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(() => menu.current?.querySelector<HTMLButtonElement>('[aria-checked="true"]')?.focus());
    const outside = (event: PointerEvent) => {if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false);};
    document.addEventListener("pointerdown", outside);
    return () => {cancelAnimationFrame(frame); document.removeEventListener("pointerdown", outside);};
  }, [open]);
  function close(restoreFocus=false) {setOpen(false); if (restoreFocus) trigger.current?.focus();}
  function choose(value: ThemePreference) {setPreference(value); close(true);}
  function menuKey(event: KeyboardEvent<HTMLDivElement>) {
    const buttons = Array.from(menu.current?.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]') ?? []);
    const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (event.key === "Escape") {event.preventDefault(); event.stopPropagation(); close(true);}
    else if (["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) {
      event.preventDefault();
      const next = event.key === "Home" ? 0 : event.key === "End" ? buttons.length-1 : (index + (event.key === "ArrowDown" ? 1 : -1) + buttons.length) % buttons.length;
      buttons[next]?.focus();
    }
  }
  return <div ref={root} className={`theme-control theme-control-${placement}`} onBlur={event => {if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOpen(false);}}>
    <button ref={trigger} type="button" className="theme-toggle" aria-label={`Appearance: ${theme}. Choose theme`} title={`Appearance: ${theme}`} aria-haspopup="menu" aria-expanded={open} aria-controls={open?menuId:undefined} onClick={() => setOpen(value=>!value)} onKeyDown={event => {if (event.key === "ArrowDown" || event.key === "ArrowUp") {event.preventDefault(); setOpen(true);}}}>
      <Sun size={17} className="theme-sun" aria-hidden="true"/><Moon size={17} className="theme-moon" aria-hidden="true"/>
      <span className="theme-control-label">Appearance</span><ChevronDown size={10} aria-hidden="true"/>
    </button>
    {open && <div ref={menu} id={menuId} className="theme-menu" role="menu" aria-label="Appearance" onKeyDown={menuKey}>
      <span className="theme-menu-title">APPEARANCE</span>
      {options.map(({value,label,Icon}) => <button key={value} type="button" role="menuitemradio" tabIndex={-1} aria-checked={preference===value} onClick={() => choose(value)}><Icon size={17} aria-hidden="true"/><span>{label}</span>{preference===value && <Check size={15} aria-hidden="true"/>}</button>)}
      <p>System follows your device.</p>
    </div>}
  </div>;
}
