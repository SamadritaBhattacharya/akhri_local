"use client";
// Joins everything inside it that never moves into a few meshes, so a train of a thousand parts costs about ten draw calls.
// Parts keep their own colour. Textured, see-through and custom-painted parts are left alone, and so is anything marked `userData.live`.
import { useLayoutEffect, useRef } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export function Fuse({ children }: { children: React.ReactNode }) {
  const src = useRef<THREE.Group>(null!), out = useRef<THREE.Group>(null!);
  useLayoutEffect(() => {
    const root = src.current, target = out.current; root.updateWorldMatrix(true, true);
    const inv = root.matrixWorld.clone().invert(), m4 = new THREE.Matrix4(), one = new THREE.Matrix4(), hidden: THREE.Object3D[] = [];
    const sets = new Map<string, { mat: THREE.MeshStandardMaterial; cast: boolean; geos: THREE.BufferGeometry[] }>();
    const walk = (o: THREE.Object3D) => {
      if (o.userData.live || !o.visible) return;
      const mesh = o as THREE.InstancedMesh, mat = mesh.material as THREE.MeshStandardMaterial;
      if (mesh.isMesh && !(o as THREE.SkinnedMesh).isSkinnedMesh && mat.isMeshStandardMaterial && !mat.map && !mat.transparent && !(mat as THREE.MeshPhysicalMaterial).transmission && !Object.hasOwn(mat, "onBeforeCompile")) {
        const key = [mat.roughness.toFixed(1), mat.metalness.toFixed(1), mat.emissive.getHex(), mat.emissiveIntensity, mat.side, mesh.castShadow].join();
        const set = sets.get(key) ?? { mat, cast: mesh.castShadow, geos: [] }; sets.set(key, set);
        for (let i = 0; i < (mesh.isInstancedMesh ? mesh.count : 1); i++) {
          const g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone(), n = g.attributes.position.count, c = new Float32Array(n * 3);
          for (const k of Object.keys(g.attributes)) if (k !== "position" && k !== "normal") g.deleteAttribute(k);
          m4.multiplyMatrices(inv, mesh.matrixWorld); if (mesh.isInstancedMesh) { mesh.getMatrixAt(i, one); m4.multiply(one); } g.applyMatrix4(m4);
          for (let k = 0; k < n; k++) mat.color.toArray(c, k * 3);
          g.setAttribute("color", new THREE.BufferAttribute(c, 3)); set.geos.push(g);
        }
        hidden.push(o); o.visible = false; // its children are walked first below
      }
    };
    const all: THREE.Object3D[] = []; const collect = (o: THREE.Object3D) => { if (o.userData.live || !o.visible) return; o.children.forEach(collect); all.push(o); }; collect(root); all.forEach(walk);
    for (const { mat, cast, geos } of sets.values()) {
      const g = mergeGeometries(geos); geos.forEach((x) => x.dispose()); if (!g) continue;
      const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: mat.roughness, metalness: mat.metalness, emissive: mat.emissive, emissiveIntensity: mat.emissiveIntensity, side: mat.side });
      const mesh = new THREE.Mesh(g, m); mesh.castShadow = cast; mesh.receiveShadow = true; target.add(mesh);
    }
    // The parts that were joined never move again, so leave them out of the work done for every frame.
    const asleep: THREE.Object3D[] = [], still = (o: THREE.Object3D): boolean => { const kids = o.children.map(still), done = !o.userData.live && kids.every(Boolean) && (hidden.includes(o) || (!(o as THREE.Mesh).isMesh && !(o as THREE.Light).isLight)); if (!done) o.children.forEach((c, i) => { if (kids[i]) { c.updateMatrixWorld = () => {}; asleep.push(c); } }); return done; };
    if (still(root)) { root.updateMatrixWorld = () => {}; asleep.push(root); }
    return () => { for (const o of asleep) delete (o as Partial<THREE.Object3D>).updateMatrixWorld; for (const o of hidden) o.visible = true; for (const o of [...target.children] as THREE.Mesh[]) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); target.remove(o); } };
  }, []);
  return <><group ref={src}>{children}</group><group ref={out} /></>;
}
