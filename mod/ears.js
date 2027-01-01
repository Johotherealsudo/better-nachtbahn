// Runs in a window of its own that nobody sees and that has no internet: a speech model (Whisper, see ears.cjs) writes down the words it hears in some seconds of a song.
import { pipeline, env } from '/transformers.js';
env.allowLocalModels = true;
env.allowRemoteModels = false;
env.localModelPath = '/model/';
env.useBrowserCache = false;
if ('useWasmCache' in env) env.useWasmCache = false;
const gpu = location.search == '?gpu',
  wasm = env.backends.onnx.wasm;
wasm.wasmPaths = { wasm: gpu ? '/gpu/ort.wasm' : '/ort.wasm' };
wasm.numThreads = !gpu && self.crossOriginIsolated ? Math.max(1, Math.min(4, navigator.hardwareConcurrency >> 2)) : 1;
let ready = null;
// set: the folder of the model
window.ready = set =>
  (ready ??= (async () => {
    if (gpu && !(await navigator.gpu?.requestAdapter())?.features.has('shader-f16')) throw Error('no graphics card for it');
    return pipeline('automatic-speech-recognition', set, { dtype: gpu ? 'q4f16' : 'q8', device: gpu ? 'webgpu' : 'wasm' });
  })()).then(() => `${wasm.numThreads} threads`);
const samples = sound => {
  const b = Uint8Array.from(atob(sound), c => c.charCodeAt(0));
  return Float32Array.from(new Int16Array(b.buffer, 0, b.length >> 1), v => v / 32768);
};
// the language that is sung, as two letters
window.tongue = async sound => {
  const { processor, model } = await ready,
    { input_features } = await processor(samples(sound)),
    r = await model.generate({ input_features, decoder_input_ids: [50258], max_new_tokens: 1 }),
    id = Number(r.tolist()[0].at(-1));
  return Object.entries(model.generation_config.lang_to_id).find(([, v]) => v == id)?.[0].replace(/[<|>]/g, '') || '';
};
// sound: 16-bit samples as base64, 16000 per second. Answers [[word, second]]
window.hear = async (sound, language) => {
  const x = samples(sound),
    listen = await ready,
    r = await listen(x, { return_timestamps: 'word', language, task: 'transcribe', max_new_tokens: x.length > 13 * 16000 ? 220 : 90 });
  return (r.chunks || []).slice(0, 200).map(c => [String(c.text).trim().slice(0, 40), +c.timestamp[0] || 0]);
};
