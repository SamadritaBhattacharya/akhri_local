export type Reply = { text: string; audio: string | null };
export type Pain = "none" | "possible" | "urgent";
export type ArgueResult = { heard: string; pain: Pain; verdict?: "convinced" | "unsure" | "rejected"; trust?: number; reply?: Reply };
export type Claim = { topic: string; claim: string };
export type QuestionResult = { heard: string; pain: Pain; result?: "consistent" | "contradiction" | "unclear"; claim?: Claim | null; reply?: Reply };
export type Said = Blob | string;

async function send<T>(path: string, said: Said, fields: Record<string, string>): Promise<T> {
  const f = new FormData();
  if (typeof said === "string") f.set("text", said); else f.set("audio", said, "reply");
  for (const [k, v] of Object.entries(fields)) f.set(k, v);
  const r = await fetch(path, { method: "POST", body: f, signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error(`${path} ${r.status}`);
  return r.json() as Promise<T>;
}
export const argue = (said: Said, history: { who: string; said: string }[], gentle: boolean) => send<ArgueResult>("/api/argue", said, { history: JSON.stringify(history), gentle: String(gentle) });
export const question = (said: Said, claims: Claim[], asked: string, last: boolean) => send<QuestionResult>("/api/question", said, { claims: JSON.stringify(claims), asked, last: String(last) });
