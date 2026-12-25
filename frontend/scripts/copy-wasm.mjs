// MediaPipe's engine is served from our own site, so the camera page needs no outside servers.
import { cpSync, mkdirSync } from "node:fs";
const from = "node_modules/@mediapipe/tasks-vision/wasm/", to = "public/mediapipe/";
mkdirSync(to, { recursive: true });
for (const f of ["vision_wasm_internal.js", "vision_wasm_internal.wasm", "vision_wasm_module_internal.js", "vision_wasm_module_internal.wasm"]) cpSync(from + f, to + f);
