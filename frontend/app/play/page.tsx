import type { Metadata } from "next";
import Play from "@/game/Play";

export const metadata: Metadata = { title: "Play Akhri Local" };
export default function PlayPage() {
  return <Play />;
}
