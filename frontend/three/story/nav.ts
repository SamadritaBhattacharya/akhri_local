// Recast Navigation: people walk through the coach and along the platform, around benches, poles, the player and each other. Loaded only when Story Mode starts.
/** A block nobody can walk through: middle x and z, half width, half depth. */
export type Block = [x: number, z: number, hx: number, hz: number];
export type Ground = { floor: [x0: number, z0: number, x1: number, z1: number][]; blocks: Block[] };

const BENCH = [1.75, -0.7, -3.15, -5.6];
export const COACH: Ground = {
  floor: [[-1.72, -10.7, 1.72, 2.9]],
  blocks: [...[-1, 1].flatMap((s) => BENCH.map((z): Block => [s * 1.42, z, 0.3, 1.02])), [0, 0.9, 0.42, 0.42]], // the player stands in the middle and is never walked through
};
/** The platform at Borivali. x is counted from the track, z along it. The gap in the train's side is the door the player holds. */
export const DOOR_Z = -21.5, EDGE = -1.62;
export const PLATFORM: Ground = {
  floor: [[-8.6, DOOR_Z - 9, EDGE, DOOR_Z + 9], [EDGE - 0.1, DOOR_Z - 0.62, -0.2, DOOR_Z + 0.62], [-1.3, DOOR_Z - 4, 1.2, DOOR_Z + 4]],
  blocks: [[-6.9, DOOR_Z - 5.2, 0.35, 0.35], [-6.9, DOOR_Z + 0.8, 0.35, 0.35], [-6.9, DOOR_Z + 6.8, 0.35, 0.35]],
};

export type Walkers = { add(x: number, z: number, speed: number): number; go(id: number, x: number, z: number): void; put(id: number, x: number, z: number): void; step(dt: number): void; at(id: number): { x: number; z: number; vx: number; vz: number }; dispose(): void };

/** Started once: two starts at the same time would share one broken memory. */
let started: Promise<void> | null = null;

export async function makeWalkers(ground: Ground): Promise<Walkers> {
  const [{ init, Crowd }, { generateSoloNavMesh }] = await Promise.all([import("@recast-navigation/core"), import("@recast-navigation/generators")]); await (started ??= init().catch((e) => { started = null; throw e; }));
  const pos: number[] = [], ix: number[] = [];
  const quad = (a: number[], b: number[], c: number[], d: number[]) => { const n = pos.length / 3; pos.push(...a, ...b, ...c, ...d); ix.push(n, n + 1, n + 2, n, n + 2, n + 3); };
  for (const [x0, z0, x1, z1] of ground.floor) quad([x0, 0, z0], [x0, 0, z1], [x1, 0, z1], [x1, 0, z0]);
  for (const [x, z, hx, hz] of ground.blocks) { // four walls and a top, too high to step on
    const [a, b, c, d] = [[x - hx, z - hz], [x - hx, z + hz], [x + hx, z + hz], [x + hx, z - hz]], h = 1.5, up = (p: number[], y: number) => [p[0], y, p[1]];
    for (const [p, q] of [[a, b], [b, c], [c, d], [d, a]]) quad(up(p, 0), up(q, 0), up(q, h), up(p, h)); quad(up(a, h), up(b, h), up(c, h), up(d, h));
  }
  const made = generateSoloNavMesh(pos, ix, { cs: 0.06, ch: 0.05, walkableRadius: 3, walkableHeight: 34, walkableClimb: 4, minRegionArea: 4, maxEdgeLen: 40, maxSimplificationError: 0.8 });
  if (!made.success) throw new Error("nav mesh");
  const crowd = new Crowd(made.navMesh, { maxAgents: 16, maxAgentRadius: 0.4 }), on = (x: number, z: number) => crowd.navMeshQuery.findClosestPoint({ x, y: 0, z }, { halfExtents: { x: 1.2, y: 1, z: 1.2 } }).point, agents: ReturnType<typeof crowd.addAgent>[] = [];
  return {
    add(x, z, speed) { agents.push(crowd.addAgent(on(x, z), { radius: 0.2, height: 1.7, maxAcceleration: 4, maxSpeed: speed, collisionQueryRange: 1.2, pathOptimizationRange: 4, separationWeight: 1.2 })); return agents.length - 1; },
    go(id, x, z) { agents[id].requestMoveTarget(on(x, z)); },
    put(id, x, z) { agents[id].teleport(on(x, z)); agents[id].resetMoveTarget(); },
    step(dt) { crowd.update(1 / 30, Math.min(dt, 0.1), 3); },
    at(id) { const p = agents[id].interpolatedPosition, v = agents[id].velocity(); return { x: p.x, z: p.z, vx: v.x, vz: v.z }; },
    dispose() { crowd.destroy(); made.navMesh.destroy(); },
  };
}
