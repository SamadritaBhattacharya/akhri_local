import { AuntyButton } from "./aunty-button";

export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-10 bg-slate-950 p-6 text-center text-white">
      <h1 className="text-6xl font-black sm:text-8xl">Akhri Local</h1>
      <p className="text-2xl">Your daily commute is your workout, and Aunty won&apos;t let you skip.</p>
      <AuntyButton />
    </main>
  );
}
