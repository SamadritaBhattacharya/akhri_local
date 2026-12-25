import "server-only";

const BASE_URL = "https://api.sarvam.ai";
const TIMEOUT_MS = 15_000;
const RETRY_DELAY_MS = 500;

export class SarvamError extends Error {
  constructor(public status: number) {
    super(`Sarvam request failed with status ${status}`);
  }
}

async function sarvamPost(path: string, body: object): Promise<unknown> {
  const key = process.env.SARVAM_API_KEY;
  if (!key) throw new Error("SARVAM_API_KEY is not set");

  const send = () =>
    fetch(`${BASE_URL}${path}`, {
      method: "POST",
      headers: { "api-subscription-key": key, "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });

  let res = await send();
  if (res.status === 429 || res.status === 503) {
    await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
    res = await send();
  }
  if (!res.ok) throw new SarvamError(res.status);
  return res.json();
}

/** Bulbul text to speech. Returns base64 WAV audio. */
export async function speak(text: string): Promise<string> {
  const data = (await sarvamPost("/text-to-speech", {
    model: "bulbul:v4-flash",
    language_code: "hi-IN",
    speaker: "ritu_hi_social_lively",
    text,
  })) as { audios?: string[] };

  const audio = data.audios?.[0];
  if (!audio) throw new Error("Sarvam returned no audio");
  return audio;
}
