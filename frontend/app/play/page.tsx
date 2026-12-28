import type { Metadata } from "next";
import { Modak, Mukta } from "next/font/google";
import Play from "@/game/Play";

// The same fonts as in the layout, named again so that this page asks for them early.
const modak = Modak({ variable: "--font-modak", weight: "400", subsets: ["latin", "devanagari"] });
const mukta = Mukta({ variable: "--font-mukta", weight: ["400", "600", "700"], subsets: ["latin", "devanagari"] });

export const metadata: Metadata = { title: "Play Akhri Local" };
export default function PlayPage() {
  return <div className={`contents ${modak.variable} ${mukta.variable}`}><Play /></div>;
}
