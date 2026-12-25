"use client";

import { useState } from "react";
import { AUNTY_LINES, type LineId } from "@/lib/lines";

const LINE_IDS = Object.keys(AUNTY_LINES) as LineId[];

export function AuntyButton() {
  const [next, setNext] = useState(0);
  const [subtitle, setSubtitle] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function handleClick() {
    const lineId = LINE_IDS[next];
    setNext((next + 1) % LINE_IDS.length);
    setSubtitle(AUNTY_LINES[lineId].text);
    setError("");
    setBusy(true);
    try {
      const res = await fetch("/api/sarvam/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lineId }),
      });
      const data = (await res.json()) as { audio?: string; error?: string };
      if (!res.ok || !data.audio) throw new Error(data.error);

      const player = new Audio(`data:audio/wav;base64,${data.audio}`);
      await new Promise<void>((resolve, reject) => {
        player.onended = () => resolve();
        player.onerror = () => reject(new Error("Could not play the audio."));
        player.play().catch(reject);
      });
    } catch (err) {
      setError((err instanceof Error && err.message) || "Something went wrong. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col items-center gap-8">
      <button
        onClick={handleClick}
        disabled={busy}
        className="rounded-full bg-yellow-400 px-10 py-5 text-2xl font-bold text-black hover:bg-yellow-300 disabled:opacity-60"
      >
        {busy ? "Aunty is talking..." : "Hear Aunty"}
      </button>
      <p aria-live="polite" className="min-h-24 text-4xl font-bold">
        {subtitle}
      </p>
      {error && <p role="alert" className="text-xl text-red-300">{error}</p>}
    </div>
  );
}
