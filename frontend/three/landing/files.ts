// Every file the landing scene needs, in two groups. The first picture waits only for FIRST. LATER is for the coach interior.
const P = "/landing/people/", W = "/landing/world/";
const maps = (who: string, ...parts: string[]) => parts.map((p) => `${P}${who}_${p}.webp`);
const world = (...names: string[]) => names.map((n) => `${W}${n}.webp`);

export const SKY = `${W}sky.hdr`;
export const FIRST = {
  models: [...["aunty", "moves", "man1", "man3", "woman1"].map((n) => `${P}${n}.glb`), `${W}fern.glb`, `${W}grass.glb`],
  pictures: [...world("ghats", "falls", "sky", "gravel", "gravel_n", "mud", "mud_n", "bush", "jungle", "rust"), ...maps("aunty", "head", "body", "hair", "head_n", "body_n"), ...["man1", "man3", "woman1"].flatMap((n) => maps(n, "head", "body", "hair"))],
};
export const LATER = {
  models: ["hero", "tc", "man2", "woman2"].map((n) => `${P}${n}.glb`),
  pictures: [...world("seat", "seat_n"), ...maps("hero", "head", "body", "head_n", "body_n"), ...maps("tc", "head", "body", "hair", "head_n", "body_n"), ...maps("man2", "head", "body"), ...maps("woman2", "head", "body", "hair")],
};
/** Everything the ride needs. Asked for while the player is still on the setup page. */
export const RIDE_FILES = {
  models: ["aunty", "moves", "hero", "tc", "man1", "man2", "man3", "woman1", "woman2"].map((n) => `${P}${n}.glb`),
  pictures: [...world("jungle", "seat", "seat_n"), ...["aunty", "tc"].flatMap((n) => maps(n, "head", "body", "hair", "head_n", "body_n")), ...maps("hero", "head", "body", "head_n", "body_n"), ...maps("man2", "head", "body"), ...["man1", "man3", "woman1", "woman2"].flatMap((n) => maps(n, "head", "body", "hair"))],
};
