// Copies the in-browser voice activity detection (Silero VAD) and ONNX Runtime
// files into public/vad so the browser loads them from our own domain.
import { cpSync, mkdirSync, existsSync } from "node:fs";
import { join } from "node:path";

const out = join(process.cwd(), "public", "vad");
mkdirSync(out, { recursive: true });

const files = [
  ["node_modules/onnxruntime-web/dist/ort.wasm.min.js", "ort.wasm.min.js"],
  ["node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm", "ort-wasm-simd-threaded.wasm"],
  ["node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.mjs", "ort-wasm-simd-threaded.mjs"],
  ["node_modules/@ricky0123/vad-web/dist/bundle.min.js", "vad.bundle.min.js"],
  ["node_modules/@ricky0123/vad-web/dist/vad.worklet.bundle.min.js", "vad.worklet.bundle.min.js"],
  ["node_modules/@ricky0123/vad-web/dist/silero_vad_v5.onnx", "silero_vad_v5.onnx"],
  ["node_modules/@ricky0123/vad-web/dist/silero_vad_legacy.onnx", "silero_vad_legacy.onnx"],
];

for (const [src, dest] of files) {
  if (!existsSync(src)) {
    console.error(`Missing ${src}. Run npm install first.`);
    process.exit(1);
  }
  cpSync(src, join(out, dest));
}
console.log(`Copied ${files.length} VAD assets to public/vad`);
