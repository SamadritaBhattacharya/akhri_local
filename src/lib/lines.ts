// Aunty's ready-made lines. `text` is shown on screen, `speech` is sent to Bulbul
// (Sarvam's docs say Indic words sound best in their native script).
export const AUNTY_LINES = {
  halfSquat: {
    text: "Yeh squat tha ya namaste?",
    speech: "यह squat था या नमस्ते?",
  },
  stop: {
    text: "Beta, train rukegi, main nahi rukungi.",
    speech: "बेटा, train रुकेगी, मैं नहीं रुकूँगी।",
  },
  strongFinish: {
    text: "Hmm... Sharma ji ke bete se achha hai.",
    speech: "हम्म... शर्मा जी के बेटे से अच्छा है।",
  },
} as const;

export type LineId = keyof typeof AUNTY_LINES;

export function isLineId(value: unknown): value is LineId {
  return typeof value === "string" && Object.hasOwn(AUNTY_LINES, value);
}
