// Runs in a window of its own that nobody sees and that has no internet: a small speech model (Whisper base) writes down the words it hears in some seconds of a song.
import { pipeline, env } from '/transformers.js';
env.allowLocalModels = true;
env.allowRemoteModels = false;
env.localModelPath = '/model/';
env.useBrowserCache = false;
if ('useWasmCache' in env) env.useWasmCache = false;
const wasm = env.backends.onnx.wasm;
wasm.wasmPaths = { wasm: '/ort.wasm' };
wasm.numThreads = self.crossOriginIsolated ? Math.max(1, Math.min(4, navigator.hardwareConcurrency >> 2)) : 1;
const ready = pipeline('automatic-speech-recognition', 'whisper', { dtype: 'q8', device: 'wasm' });
window.ready = () => ready.then(() => `${wasm.numThreads} threads`);
// sound: 16-bit samples as base64, 16000 per second. Answers [[word, second]]
window.hear = async (sound, language) => {
  const b = Uint8Array.from(atob(sound), c => c.charCodeAt(0)),
    x = Float32Array.from(new Int16Array(b.buffer, 0, b.length >> 1), v => v / 32768),
    listen = await ready,
    r = await listen(x, { return_timestamps: 'word', language, task: 'transcribe', max_new_tokens: 90 });
  return (r.chunks || []).slice(0, 120).map(c => [String(c.text).trim().slice(0, 40), +c.timestamp[0] || 0]);
};
