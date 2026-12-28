// Takes only the two walk clips out of the Microsoft Rocketbox animations (MIT), fits them to our people and shrinks them.
// node scripts/make-walk.mjs <folder with anims-male.glb and anims-female.glb>
import { Document, NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { meshopt, resample } from "@gltf-transform/functions";
import { MeshoptDecoder, MeshoptEncoder } from "meshoptimizer";
await MeshoptDecoder.ready; await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.decoder": MeshoptDecoder, "meshopt.encoder": MeshoptEncoder });
const mul = ([a, b, c, d], [x, y, z, w]) => [d * x + a * w + b * z - c * y, d * y - a * z + b * w + c * x, d * z + a * y - b * x + c * w, d * w - a * x - b * y - c * z];
const doc = new Document(), buffer = doc.createBuffer(), scene = doc.createScene(), nodes = new Map();
const node = (name) => { if (!nodes.has(name)) { const n = doc.createNode(name); nodes.set(name, n); scene.addChild(n); } return nodes.get(name); };
for (const [file, name] of [["anims-male.glb", "walkm"], ["anims-female.glb", "walkf"]]) {
  const src = await io.read(`${process.argv[2]}/${file}`), clip = src.getRoot().listAnimations().find((a) => a.getName() === "walk"), out = doc.createAnimation(name);
  const put = (bone, path, time, values) => {
    const s = doc.createAnimationSampler().setInput(doc.createAccessor().setBuffer(buffer).setType("SCALAR").setArray(new Float32Array(time))).setOutput(doc.createAccessor().setBuffer(buffer).setType(path === "rotation" ? "VEC4" : "VEC3").setArray(new Float32Array(values)));
    out.addSampler(s).addChannel(doc.createAnimationChannel().setTargetNode(node(bone)).setTargetPath(path).setSampler(s));
  };
  for (const c of clip.listChannels()) {
    const bone = c.getTargetNode().getName().replaceAll(" ", "_"), path = c.getTargetPath(), time = c.getSampler().getInput().getArray(), v = c.getSampler().getOutput(), n = time.length, at = (i) => v.getElement(i, []);
    if (/Finger|Nub/.test(bone)) continue;
    if (bone === "Bip01_Pelvis") {
      if (path === "rotation") { // their hips turn in the pelvis, ours in the bone above it
        put(bone, path, time, Array.from({ length: n }, (_, i) => mul([0.5, 0.5, 0.5, 0.5], at(i))).flat()); put("Bip01", "rotation", [0, time[n - 1]], [-0.5, -0.5, -0.5, 0.5, -0.5, -0.5, -0.5, 0.5]);
      } else { // metres to centimetres, walking on the spot: the game decides where they go
        const a = at(0), b = at(n - 1), drift = b.map((x, k) => (k === 1 ? 0 : x - a[k])); console.log(name, "one stride covers", drift.map((x) => x.toFixed(2)).join(", "), "m in", time[n - 1].toFixed(2), "s");
        put("Bip01", path, time, Array.from({ length: n }, (_, i) => at(i).map((x, k) => (x - (k === 1 ? 0 : a[k]) - (drift[k] * time[i]) / time[n - 1]) * 100)).flat());
      }
    } else if (path === "rotation") put(bone, path, time, Array.from({ length: n }, (_, i) => at(i)).flat());
  }
}
await doc.transform(resample(), meshopt({ encoder: MeshoptEncoder, level: "medium" }));
await io.write("public/landing/people/walk.glb", doc);
