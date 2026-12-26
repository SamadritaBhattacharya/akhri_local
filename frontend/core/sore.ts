// "Something else hurts": read on this device and never sent anywhere. Drafts: these need a trainer's review.
import type { Sore } from "./engine";

const AREAS: [Sore, RegExp][] = [
  ["knees", /knee|ankle|\bfoot|feet|heel|\btoes?\b|\bleg|thigh|calf|calves|shin|hamstring|quad|ghutn|takhn|\bpa+i?r\b|jaa?ngh|pindli|\bedi\b|घुटन|टखन|पैर|जाँघ|जांघ|पिंडली|एड़ी|হাঁটু|পায়ে|முழங்கால்|கால்|మోకాలు|ಮೊಣಕಾಲು|മുട്ട്|ਗੋਡ|ઘૂંટણ|गुडघ/i],
  ["back", /back|spine|\bhips?\b|waist|groin|abs?\b|stomach|core|ribs?\b|kamar|pee?th|\bpet\b|कमर|पीठ|पेट|কোমর|পিঠ|முதுகு|இடுப்பு|వెన్ను|నడుము|ಬೆನ್ನು|ಸೊಂಟ|നടുവ്|ਪਿੱਠ|ਲੱਕ|પીઠ|કમર|पाठ/i],
  ["shoulders", /shoulder|neck|\barms?\b|elbow|wrist|\bhands?\b|finger|biceps?|triceps?|gardan|kandh|kohni|kalai|haa?th|कंध|कन्ध|गर्दन|गरदन|कोहनी|कलाई|हाथ|কাঁধ|ঘাড়|হাত|தோள்|கழுத்து|கை|భుజ|మెడ|చేయి|ಭುಜ|ಕುತ್ತಿಗೆ|തോൾ|കഴുത്ത്|ਮੋਢ|ਗਰਦਨ|ખભ|ગરદન|खांद|मान/i],
];
/** Signs that need a doctor before any workout, not a gentler move. */
const DOCTOR = /chest|heart|breath|dizz|faint|numb|swell|swollen|fractur|broken|surgery|operation|pregnan|fever|seena|seene|chhaa?ti|saa?ns|chakk?ar|behosh|bukha+r|सीन|छाती|साँस|सांस|चक्कर|बेहोश|बुखार|दिल|सूजन|বুক|শ্বাস|மார்பு|மூச்சு|ఛాతీ|ಎದೆ|നെഞ്ച്|ਛਾਤੀ|છાતી/i;

/** Which areas to protect. Anything we do not recognise gets the gentlest workout: marching only. */
export function soreList(text: string): { areas: Sore[]; known: boolean; doctor: boolean } {
  const said = text.trim();
  if (!said) return { areas: [], known: true, doctor: false };
  const areas = AREAS.filter(([, words]) => words.test(said)).map(([a]) => a);
  return { areas: areas.length ? areas : ["knees", "back", "shoulders"], known: areas.length > 0, doctor: DOCTOR.test(said) };
}
