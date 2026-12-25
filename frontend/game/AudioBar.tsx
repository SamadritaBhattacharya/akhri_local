"use client";
// The mic and speaker buttons, like in a video call: tap to mute, open the arrow to choose a device.
import { Check, ChevronDown, Headphones, Laptop, Mic as MicIcon, MicOff, Volume1, Volume2, VolumeX, type LucideIcon } from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { t } from "@/core/i18n";
import { BASE, canPickSpeaker, listDevices, onSound, setSound, sound, type Device } from "./devices";
import { sfx } from "./sound";
import { Mic } from "./voice";

const useSound = () => useSyncExternalStore((f) => onSound(f), sound, () => BASE);
const NONE = { mics: [] as Device[], speakers: [] as Device[], named: false };

function Menu({ id, title, open, onOpen, children }: { id: string; title: string; open: boolean; onOpen: (o: boolean) => void; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  // The popover lives above everything else on the page, so it is placed under its button by hand.
  const place = () => {
    const el = box.current, b = document.querySelector(`[popovertarget="${id}"]`)?.getBoundingClientRect(); if (!el || !b) return;
    const w = Math.min(352, innerWidth - 24), below = innerHeight - b.bottom - 24, up = below < 300 && b.top > below;
    Object.assign(el.style, { width: `${w}px`, left: `${Math.max(12, Math.min(innerWidth - w - 12, b.right - w < 12 ? b.left : b.right - w))}px`, top: up ? "auto" : `${b.bottom + 10}px`, bottom: up ? `${innerHeight - b.top + 10}px` : "auto", maxHeight: `${Math.max(below, up ? b.top - 24 : 0)}px` });
  };
  useEffect(() => { if (!open) return; const close = () => box.current?.hidePopover(); addEventListener("resize", close); return () => removeEventListener("resize", close); }, [open]);
  return (
    <div ref={box} id={id} popover="auto" role="dialog" aria-label={title} onBeforeToggle={(e) => { if (e.newState === "open") place(); }} onToggle={(e) => onOpen(e.newState === "open")}
      className="fixed inset-auto m-0 overflow-y-auto rounded-2xl border-3 border-ink bg-paper p-4 text-left text-ink shadow-[0_18px_50px_-12px_rgba(0,0,0,.6)]">
      {open && children}
    </div>
  );
}

function Choices({ list, value, name, label, onPick }: { list: Device[]; value: string; name: string; label: string; onPick: (id: string) => void }) {
  const at = list.some((d) => d.id === value) ? value : ""; // the chosen one is unplugged, so the usual one is in use
  return (
    <fieldset><legend className="khand text-2xl font-bold">{label}</legend>
      <div className="mt-2 grid gap-1">{list.map((d) => { const Icon = d.headphones ? Headphones : name === "mic" ? MicIcon : d.id ? Volume2 : Laptop; return (
        <label key={d.id} className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-lg px-3 py-2 has-focus-visible:outline-4 has-focus-visible:outline-mauve ${at === d.id ? "bg-signal" : "hover:bg-signal/35"}`}>
          <input type="radio" name={name} className="sr-only" checked={at === d.id} onChange={() => onPick(d.id)} />
          <Icon aria-hidden className="size-6 shrink-0" />
          <span className="min-w-0 flex-1 leading-tight"><b className="block truncate text-base">{d.id ? d.name : t("Same as this device")}</b><span className="block truncate text-sm">{d.id ? (d.headphones ? t("Headphones") : name === "mic" ? t("Normal mic") : t("Normal speaker")) : d.name}</span></span>
          {at === d.id && <Check aria-hidden className="size-6 shrink-0" strokeWidth={3} />}
        </label>); })}</div>
    </fieldset>
  );
}

function MicMenu({ list, live, onNames }: { list: typeof NONE; live: () => Mic | null; onNames: () => void }) {
  const s = useSound(), [level, setLevel] = useState(0), [blocked, setBlocked] = useState(false);
  useEffect(() => {
    let own: Mic | null = null, on = true;
    if (!live()?.ready) { const m = (own = new Mic()); m.open().then(() => { if (!on) return m.close(); setBlocked(false); onNames(); }, () => { if (on) setBlocked(true); }); }
    const timer = setInterval(() => { const m = live()?.ready ? live() : own; setLevel(m ? Math.min(1, m.level() * 9) : 0); }, 70);
    return () => { on = false; clearInterval(timer); own?.close(); };
  }, [live, onNames]);
  if (blocked) return <p role="alert" className="text-lg font-bold">{t("The mic is blocked. Allow it in your browser's address bar, then open this again.")}</p>;
  return (
    <>
      <Choices list={list.mics} value={s.mic} name="mic" label={t("Microphone")} onPick={(mic) => setSound({ mic })} />
      <p className="mt-4 font-bold">{t("Say something. The bar should jump.")}</p>
      <div aria-hidden className="mt-2 flex gap-1">{Array.from({ length: 14 }, (_, i) => <i key={i} className={`h-4 flex-1 rounded-sm ${level * 14 > i ? (i > 10 ? "bg-coral" : "bg-teal") : "bg-ink/15"}`} />)}</div>
    </>
  );
}

function SpeakerMenu({ list }: { list: typeof NONE }) {
  const s = useSound(), id = useId(), worn = (list.speakers.find((d) => d.id === s.speaker) ?? list.speakers[0])?.headphones;
  return (
    <>
      {canPickSpeaker() && list.named ? <Choices list={list.speakers} value={s.speaker} name="speaker" label={t("Speaker")} onPick={(speaker) => { setSound({ speaker }); setTimeout(sfx.chime, 250); }} />
        : <p className="text-lg font-bold">{canPickSpeaker() ? t("Open the mic menu once and allow the mic. Then your speakers show up here.") : t("This browser plays through the speaker or headphones your phone is using.")}</p>}
      <label htmlFor={id} className="mt-4 flex justify-between font-bold"><span>{t("Volume")}</span><span className="tabular-nums">{Math.round(s.volume * 100)}%</span></label>
      <input id={id} type="range" min={0} max={100} step={5} value={Math.round(s.volume * 100)} onChange={(e) => setSound({ volume: Number(e.target.value) / 100, muted: false })} className="mt-1 h-11 w-full accent-teal" />
      <button type="button" className="btn btn-paper mt-1 w-full !min-h-12 !text-xl" onClick={() => { setSound({ muted: false }); sfx.chime(); }}><Volume2 aria-hidden className="size-6" />{t("Test sound")}</button>
      {!worn && <p className="mt-3 leading-snug">{t("With headphones on, Aunty hears you better and never hears herself.")}</p>}
    </>
  );
}

function Split({ on, Icon, label, menu, menuLabel, open, onTap }: { on: boolean; Icon: LucideIcon; label: string; menu: string; menuLabel: string; open: boolean; onTap: () => void }) {
  return (
    <div className={`flex overflow-hidden rounded-lg border-3 border-ink shadow-[0_4px_0_#10262b] ${on ? "bg-paper text-ink" : "bg-stop text-white"}`}>
      <button type="button" aria-label={label} title={label} aria-pressed={!on} onClick={onTap} className="grid min-h-[50px] w-12 place-items-center hover:bg-signal/50 max-md:w-11"><Icon aria-hidden className="size-6" strokeWidth={2.4} /></button>
      <button type="button" popoverTarget={menu} aria-label={menuLabel} title={menuLabel} aria-expanded={open} className="grid min-h-[50px] w-9 place-items-center border-l-2 border-current/25 hover:bg-signal/50 max-md:w-8"><ChevronDown aria-hidden className={`size-5 transition-transform ${open ? "rotate-180" : ""}`} strokeWidth={2.6} /></button>
    </div>
  );
}

const noMic = () => null;
export function AudioBar({ mic = noMic, micOn, onMic, speakerOnly = false }: { speakerOnly?: boolean; mic?: () => Mic | null; micOn: boolean; onMic: (on: boolean) => void }) {
  const s = useSound(), id = useId().replace(/\W/g, ""), [list, setList] = useState(NONE), [open, setOpen] = useState("");
  const refresh = useCallback(() => { void listDevices().then(setList); }, []);
  useEffect(() => { refresh(); navigator.mediaDevices?.addEventListener("devicechange", refresh); return () => navigator.mediaDevices?.removeEventListener("devicechange", refresh); }, [refresh]);
  const show = (which: string) => (o: boolean) => { if (o) refresh(); setOpen((was) => (o ? which : was === which ? "" : was)); };
  const quiet = s.muted || s.volume === 0, worn = (list.speakers.find((d) => d.id === s.speaker) ?? list.speakers[0])?.headphones;
  return (
    <div className="flex gap-2" onKeyDown={(e) => { if (e.key === "Escape" && open) e.stopPropagation(); }}>
      {!speakerOnly && <Split on={micOn} Icon={micOn ? MicIcon : MicOff} label={micOn ? t("Turn the mic off") : t("Turn the mic on")} menu={`${id}m`} menuLabel={t("Choose a mic")} open={open === "mic"} onTap={() => onMic(!micOn)} />}
      <Split on={!quiet} Icon={quiet ? VolumeX : worn ? Headphones : s.volume < 0.5 ? Volume1 : Volume2} label={quiet ? t("Turn the sound on") : t("Turn the sound off")} menu={`${id}s`} menuLabel={t("Choose a speaker")} open={open === "speaker"} onTap={() => setSound(quiet ? { muted: false, volume: s.volume || 1 } : { muted: true })} />
      <Menu id={`${id}m`} title={t("Choose a mic")} open={open === "mic"} onOpen={show("mic")}><MicMenu list={list} live={mic} onNames={refresh} /></Menu>
      <Menu id={`${id}s`} title={t("Choose a speaker")} open={open === "speaker"} onOpen={show("speaker")}><SpeakerMenu list={list} /></Menu>
    </div>
  );
}
