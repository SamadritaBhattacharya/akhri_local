"use client";
// Draws its children normally for a moment, then swaps them for a few merged meshes.
// Used for things that do not need to move: it removes hundreds of draw calls per frame.
import { useFrame } from "@react-three/fiber";
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

function bake(root: THREE.Group): THREE.Group {
  root.updateWorldMatrix(true, true);
  const inv = root.matrixWorld.clone().invert(), m4 = new THREE.Matrix4();
  const buckets = new Map<string, { mat: THREE.MeshStandardMaterial; cast: boolean; geos: THREE.BufferGeometry[] }>();
  root.traverseVisible((o) => {
    const mesh = o as THREE.Mesh; if (!mesh.isMesh) return;
    const mat = mesh.material as THREE.MeshStandardMaterial, g = mesh.geometry.clone();
    for (const k of Object.keys(g.attributes)) if (k !== "position" && k !== "normal") g.deleteAttribute(k);
    g.applyMatrix4(m4.multiplyMatrices(inv, mesh.matrixWorld));
    const n = g.attributes.position.count, c = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) mat.color.toArray(c, i * 3);
    g.setAttribute("color", new THREE.BufferAttribute(c, 3));
    const key = [mat.type, (mat.roughness ?? 0).toFixed(1), (mat.metalness ?? 0).toFixed(1), mat.side, !!g.index, mesh.castShadow].join();
    const b = buckets.get(key) ?? { mat, cast: mesh.castShadow, geos: [] }; b.geos.push(g); buckets.set(key, b);
  });
  const out = new THREE.Group();
  for (const { mat, cast, geos } of buckets.values()) {
    const g = mergeGeometries(geos); geos.forEach((x) => x.dispose()); if (!g) continue;
    const m = mat.clone(); m.color.set("#fff"); m.vertexColors = true;
    const mesh = new THREE.Mesh(g, m); mesh.castShadow = cast; mesh.receiveShadow = true; out.add(mesh);
  }
  return out;
}

export function Bake({ children }: { children: React.ReactNode }) {
  const src = useRef<THREE.Group>(null), frames = useRef(0);
  const [done, setDone] = useState<THREE.Group | null>(null);
  useFrame(() => { if (!done && src.current && ++frames.current === 4) setDone(bake(src.current)); });
  useEffect(() => () => { done?.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } }); }, [done]);
  return done ? <primitive object={done} /> : <group ref={src}>{children}</group>;
}
