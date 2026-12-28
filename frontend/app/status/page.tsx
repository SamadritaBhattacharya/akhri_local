"use client";
import Link from "next/link";
import { Logo } from "@/components/Logo";
import { useState } from "react";

type Row = { product: string; ok: boolean; detail: string };
export default function Status() {
  const [rows, setRows] = useState<Row[]>([]), [state, setState] = useState<"idle" | "busy" | "error">("idle"), [msg, setMsg] = useState("");
  const test = async () => {
    setState("busy"); setRows([]);
    try {
      const r = await fetch("/api/status", { method: "POST" }), j = await r.json();
      if (!r.ok) throw new Error(j.detail ?? "The server said no.");
      setRows(j.results); setState("idle");
    } catch (e) { setMsg(e instanceof SyntaxError ? "The backend is not running." : e instanceof Error ? e.message : "Something went wrong."); setState("error"); }
  };
  return (
    <main className="paper min-h-[100svh] p-6 md:p-12">
      <div className="mx-auto max-w-3xl">
        <Link href="/" className="inline-block rounded-xl bg-ink px-3.5 py-2.5"><Logo className="text-xl md:text-2xl" /></Link>
        <h1 className="khand mt-10 text-6xl font-bold">Signal check</h1>
        <p className="mt-3 text-xl">Makes one small real call to each Sarvam product.</p>
        <button className="btn btn-go mt-6" onClick={test} disabled={state === "busy"}>{state === "busy" ? "Testing" : "Test all eight"}</button>
        {state === "error" && <p role="alert" className="mt-6 text-xl font-bold text-stop">{msg}</p>}
        <ul className="mt-8 space-y-4" aria-live="polite">{rows.map((r) => <li key={r.product} className="ticket flex items-center gap-5 p-6"><span className={`khand shrink-0 rounded-md px-4 py-2 text-2xl font-bold text-white ${r.ok ? "bg-[#0f5f5c]" : "bg-stop"}`}>{r.ok ? "Pass" : "Fail"}</span><span className="min-w-0"><strong className="khand block text-3xl">{r.product}</strong><span className="break-words text-lg">{r.detail}</span></span></li>)}</ul>
      </div>
    </main>
  );
}
