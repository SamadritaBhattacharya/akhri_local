// Jolt Physics: the open box slides on a trunk, and twelve ladoos roll, bump and jump in it. Loaded only when Story Mode starts.
// This is for the eyes only. How many ladoos are left is decided in core/saga.ts, so a slow device never loses one.
import { RIDE } from "../../core/config";

/** Metres. The physics runs ten times larger, because Jolt is made for things bigger than a sweet. */
export const LADOO = 0.045, TRAY = { x: 0.205, z: 0.157, wall: 0.05 }, TRUNK = { x: 0.34, z: 0.27 };
const K = 10, STEP = 1 / 60;
/** Where a ladoo lies when nothing moves. */
export const nest = (i: number): [number, number, number] => [((i % 4) - 1.5) * 0.099, LADOO + 0.012, (Math.floor(i / 4) - 1) * 0.099];

export type Tray = {
  /** `ax` and `az`: how hard the train pulls at everything, in metres per second squared. */
  step(dt: number, ax: number, az: number): void;
  /** A bad rep or a bump in the track. 1 is a good knock. */
  knock(power: number): void;
  drop(i: number): void; back(i: number): void;
  /** Wedged into the corner of the seat: the box itself stays put. */
  grip(on: boolean): void;
  /** Position and turn of the tray (12) or a ladoo (0 to 11), into `out`: x y z qx qy qz qw. */
  read(i: number, out: Float32Array): void;
  dispose(): void;
};

export async function makeTray(): Promise<Tray> {
  const { default: init } = await import("jolt-physics"), J = await init();
  const settings = new J.JoltSettings(), pairs = new J.ObjectLayerPairFilterTable(2); pairs.EnableCollision(0, 1); pairs.EnableCollision(1, 1);
  const broad = new J.BroadPhaseLayerInterfaceTable(2, 2); broad.MapObjectToBroadPhaseLayer(0, new J.BroadPhaseLayer(0)); broad.MapObjectToBroadPhaseLayer(1, new J.BroadPhaseLayer(1));
  settings.mObjectLayerPairFilter = pairs; settings.mBroadPhaseLayerInterface = broad; settings.mObjectVsBroadPhaseLayerFilter = new J.ObjectVsBroadPhaseLayerFilterTable(broad, 2, pairs, 2);
  settings.mMaxBodies = 32; settings.mMaxWorkerThreads = 0;
  const jolt = new J.JoltInterface(settings); J.destroy(settings);
  const world = jolt.GetPhysicsSystem(), bodies = world.GetBodyInterface(), g = new J.Vec3(0, -9.81 * K, 0), v = new J.Vec3(0, 0, 0), at = new J.RVec3(0, 0, 0), flat = new J.Quat(0, 0, 0, 1);

  const box = (x: number, y: number, z: number, px: number, py: number, pz: number, into: InstanceType<typeof J.StaticCompoundShapeSettings>) => { const half = new J.Vec3(x * K, y * K, z * K), p = new J.Vec3(px * K, py * K, pz * K); into.AddShape(p, flat, new J.BoxShapeSettings(half, 0.02), 0); J.destroy(half); J.destroy(p); };
  const make = (shape: InstanceType<typeof J.Shape>, y: number, fixed: boolean, friction: number, bounce: number, mass: number) => {
    at.Set(0, y * K, 0); const s = new J.BodyCreationSettings(shape, at, flat, fixed ? J.EMotionType_Static : J.EMotionType_Dynamic, fixed ? 0 : 1);
    s.mFriction = friction; s.mRestitution = bounce; if (!fixed) { s.mOverrideMassProperties = J.EOverrideMassProperties_CalculateInertia; s.mMassPropertiesOverride.mMass = mass; s.mLinearDamping = 0.25; s.mAngularDamping = 0.5; }
    const b = bodies.CreateBody(s); J.destroy(s); bodies.AddBody(b.GetID(), fixed ? J.EActivation_DontActivate : J.EActivation_Activate); return b;
  };
  const trunk = new J.StaticCompoundShapeSettings(); box(TRUNK.x, 0.05, TRUNK.z, 0, -0.05, 0, trunk); // with a low rim, so the box can slide but never leaves
  for (const s of [-1, 1]) { box(0.01, 0.06, TRUNK.z, s * TRUNK.x, 0.06, 0, trunk); box(TRUNK.x, 0.06, 0.01, 0, 0.06, s * TRUNK.z, trunk); }
  const base = make(trunk.Create().Get(), 0, true, 0.5, 0.1, 1);
  const open = new J.StaticCompoundShapeSettings(); box(TRAY.x, 0.006, TRAY.z, 0, 0.006, 0, open);
  for (const s of [-1, 1]) { box(0.006, 0.1, TRAY.z, s * TRAY.x, 0.1, 0, open); box(TRAY.x, 0.1, 0.006, 0, 0.1, s * TRAY.z, open); } // twice as high as it looks, so a jumping ladoo falls back in
  const tray = make(open.Create().Get(), 0.002, false, 0.35, 0.05, 6);
  const ball = new J.SphereShape(LADOO * K), balls = Array.from({ length: RIDE.ladoos }, (_, i) => { const b = make(ball, 0, false, 0.7, 0.35, 0.5), [x, y, z] = nest(i); at.Set(x * K, y * K, z * K); bodies.SetPosition(b.GetID(), at, J.EActivation_Activate); return b; });
  const gone = new Set<number>(); let left = 0, held = false;

  /** A ladoo that got out anyway is put back above the box. */
  const rescue = (i: number) => {
    const c = tray.GetPosition(), x = c.GetX(), y = c.GetY(), z = c.GetZ(), p = balls[i].GetPosition(); // Jolt reuses one object for every answer, so copy the numbers first
    if (Math.abs(p.GetX() - x) < 0.24 * K && Math.abs(p.GetZ() - z) < 0.19 * K && p.GetY() > -0.05 * K) return;
    at.Set(x, y + 0.16 * K, z); bodies.SetPosition(balls[i].GetID(), at, J.EActivation_Activate); v.Set(0, 0, 0); bodies.SetLinearVelocity(balls[i].GetID(), v);
  };
  return {
    step(dt, ax, az) {
      left = Math.min(left + dt, STEP * 3); // a long pause never becomes a long calculation
      g.Set(-ax * K, -9.81 * K, -az * K); world.SetGravity(g);
      if (Math.abs(ax) + Math.abs(az) > 0.3) { bodies.ActivateBody(tray.GetID()); balls.forEach((b, i) => { if (!gone.has(i)) bodies.ActivateBody(b.GetID()); }); }
      for (; left >= STEP; left -= STEP) jolt.Step(STEP, 1);
      balls.forEach((_, i) => { if (!gone.has(i)) rescue(i); });
    },
    knock(power) {
      if (!held) { v.Set((Math.random() - 0.5) * 30 * power, 45 * power, (Math.random() - 0.5) * 20 * power); bodies.AddImpulse(tray.GetID(), v); }
      balls.forEach((b, i) => { if (gone.has(i)) return; v.Set((Math.random() - 0.5) * 3 * power, (2 + Math.random() * 2.5) * power, (Math.random() - 0.5) * 3 * power); bodies.AddImpulse(b.GetID(), v); });
    },
    drop(i) { if (gone.has(i)) return; gone.add(i); bodies.RemoveBody(balls[i].GetID()); },
    back(i) { if (!gone.delete(i)) return; const c = tray.GetPosition(); at.Set(c.GetX(), c.GetY() + 0.15 * K, c.GetZ()); bodies.SetPosition(balls[i].GetID(), at, J.EActivation_DontActivate); bodies.AddBody(balls[i].GetID(), J.EActivation_Activate); },
    grip(on) { if (on === held) return; held = on; bodies.SetFriction(tray.GetID(), on ? 20 : 0.35); },
    read(i, out) { const b = i === 12 ? tray : balls[i], p = b.GetPosition(), q = b.GetRotation(); out[0] = p.GetX() / K; out[1] = p.GetY() / K; out[2] = p.GetZ() / K; out[3] = q.GetX(); out[4] = q.GetY(); out[5] = q.GetZ(); out[6] = q.GetW(); },
    dispose() { balls.forEach((b, i) => { if (!gone.has(i)) bodies.RemoveBody(b.GetID()); bodies.DestroyBody(b.GetID()); }); for (const b of [tray, base]) { bodies.RemoveBody(b.GetID()); bodies.DestroyBody(b.GetID()); } for (const x of [g, v, at, flat]) J.destroy(x); J.destroy(jolt); },
  };
}
