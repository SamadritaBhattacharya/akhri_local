import data from "./lines.json";

/** "player" lines are for the player to say, so nobody voices them. */
export type Who = "aunty" | "conductor" | "tc" | "announcer" | "player";
export type LineId = keyof typeof data;
export type Line = { who: Who; text: string; speech: string; gentle?: boolean; device?: boolean }; // device: no saved recording, so the browser reads it and it costs nothing
export const LINES = data as Record<LineId, Line>;
export const WHO_NAME: Record<Who, string> = { aunty: "Aunty", conductor: "Conductor", tc: "Ticket checker", announcer: "Announcement", player: "You" };
