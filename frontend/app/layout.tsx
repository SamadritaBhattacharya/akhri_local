import type { Metadata, Viewport } from "next";
import { Khand, Modak, Mukta } from "next/font/google";
import "./globals.css";

const khand = Khand({ variable: "--font-khand", weight: ["600", "700"], subsets: ["latin", "devanagari"] });
const modak = Modak({ variable: "--font-modak", weight: "400", subsets: ["latin", "devanagari"] });
const mukta = Mukta({ variable: "--font-mukta", weight: ["400", "600", "700"], subsets: ["latin", "devanagari"] });

export const metadata: Metadata = {
  title: "Akhri Local: the last train runs on your sweat",
  description: "A camera and voice workout game on Mumbai's last local. Reps earn your fare, and Aunty won't let you skip.",
};
export const viewport: Viewport = { themeColor: "#10262b", viewportFit: "cover" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${khand.variable} ${modak.variable} ${mukta.variable}`}>
      <body>{children}</body>
    </html>
  );
}
