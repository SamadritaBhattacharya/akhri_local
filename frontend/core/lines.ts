import data from "./lines.json";

export type Who = "aunty" | "conductor" | "tc";
export type LineId = keyof typeof data;
export type Line = { who: Who; text: string; speech: string; gentle?: boolean };
export const LINES = data as Record<LineId, Line>;
export const WHO_NAME: Record<Who, string> = { aunty: "Aunty", conductor: "Conductor", tc: "Ticket checker" };
