// Copies the MediaPipe WebAssembly runtime into public/ so face blurring
// works without a third-party CDN. Runs on every install (postinstall).
import { cpSync, existsSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const source = join(root, "node_modules", "@mediapipe", "tasks-vision", "wasm");
const target = join(root, "public", "mediapipe", "wasm");

if (!existsSync(source)) {
  console.error(`[copy-mediapipe-wasm] missing ${source}; is @mediapipe/tasks-vision installed?`);
  process.exit(1);
}
mkdirSync(target, { recursive: true });
cpSync(source, target, { recursive: true });
console.log("[copy-mediapipe-wasm] copied MediaPipe wasm to public/mediapipe/wasm");
