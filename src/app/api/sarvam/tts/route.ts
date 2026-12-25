import { AUNTY_LINES, isLineId } from "@/lib/lines";
import { isRateLimited } from "@/lib/rate-limit";
import { SarvamError, speak } from "@/lib/sarvam";

// Takes a line ID, not free text, so a shared link cannot be used as a free TTS service.
export async function POST(request: Request) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "local";
  if (isRateLimited(ip)) {
    return Response.json({ error: "Too many requests. Wait a minute." }, { status: 429 });
  }

  const body = (await request.json().catch(() => null)) as { lineId?: unknown } | null;
  if (!isLineId(body?.lineId)) {
    return Response.json({ error: "Unknown line." }, { status: 400 });
  }

  try {
    const audio = await speak(AUNTY_LINES[body.lineId].speech);
    return Response.json({ audio });
  } catch (error) {
    console.error("TTS failed:", error instanceof Error ? error.message : error);
    const status = error instanceof SarvamError ? error.status : undefined;
    return Response.json({ error: "Aunty lost her voice. Try again.", sarvamStatus: status }, { status: 502 });
  }
}
