// Two arguments from our own typed tests on 26 December 2026, shown only while the AI is offline.
// The replies, the verdicts and the trust numbers are exactly what Sarvam sent back that night, typos and all. Do not polish them: the screen says "recorded".
// The voices were not kept, so the opening lines use their saved clips and the browser reads the replies. `speech` is the same text in Devanagari, for a Hindi voice.
import type { LineId } from "./lines";

export type Beat = { who: "aunty" | "tc"; line: LineId } | { who: "player"; text: string; speech: string } | { who: "aunty" | "tc"; text: string; speech: string; trust?: number; verdict?: string };
export const EXAMPLES: Record<"seat" | "ticket", Beat[]> = {
  seat: [
    { who: "aunty", line: "aunty_seat" },
    { who: "player", text: "seat do", speech: "सीट दो" },
    { who: "aunty", text: "Seedhe seat maangna, aur squat mein chipakna. Train nahi, gym ki bench lagi hai kya?", speech: "सीधे सीट माँगना, और स्क्वॉट में चिपकना। ट्रेन नहीं, जिम की बेंच लगी है क्या?", trust: 0.157, verdict: "Aunty did not buy that excuse" },
    { who: "player", text: "Aunty, subah 6 baje se khada hoon, agle station pe samosa meri taraf se", speech: "आंटी, सुबह 6 बजे से खड़ा हूँ, अगले स्टेशन पे समोसा मेरी तरफ़ से" },
    { who: "aunty", text: "Samosa ki baat chhodo, tumhare reps jaldi khatam hote toh seat pehle milti. Le lo seat.", speech: "समोसा की बात छोड़ो, तुम्हारे रेप्स जल्दी ख़त्म होते तो सीट पहले मिलती। ले लो सीट।", trust: 0.953, verdict: "Seat won!" },
  ],
  ticket: [
    { who: "tc", line: "tc_open" },
    { who: "player", text: "Churchgate se chadha hoon, sir", speech: "चर्चगेट से चढ़ा हूँ, सर" },
    { who: "tc", text: "Churchgate? Phir itni bheed mein ticket kyun nahi dikhaya pehle.", speech: "चर्चगेट? फिर इतनी भीड़ में टिकट क्यों नहीं दिखाया पहले।" },
    { who: "player", text: "Dost ki shaadi mein", speech: "दोस्त की शादी में" },
    { who: "tc", text: "Bheed mein shaadi ki kahani? Pehle Churchgate bola tha. Abhi dikhaoge?", speech: "भीड़ में शादी की कहानी? पहले चर्चगेट बोला था। अभी दिखाओगे?" },
    { who: "player", text: "Dadar se chadha tha, sir", speech: "दादर से चढ़ा था, सर" },
    { who: "tc", text: "Pehle Churchgate, ab Dadar? Yaad rakhna.", speech: "पहले चर्चगेट, अब दादर? याद रखना।", verdict: "Lie caught!" },
  ],
};
