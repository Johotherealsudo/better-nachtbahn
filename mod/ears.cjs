// The speech models of "Listen along", from a light one for weak PCs to one for a good graphics card. Each file has to be exactly the one this version was tested with.
// What they are made from: Whisper by OpenAI, in the form of onnx-community on huggingface.co. They run with transformers.js and onnxruntime-web.
const NPM = 'https://cdn.jsdelivr.net/npm/',
  TF = ['transformers.js', NPM + '@huggingface/transformers@4.4.0/dist/transformers.web.min.js', 528524, '7e3daf9b01dc987c4470fb3809d1553601a20c55b1c555dca0640f1dccd42fd1'],
  CPU = [
    TF,
    ['ort.js', NPM + 'onnxruntime-web@1.31.1/dist/ort.wasm.bundle.min.mjs', 77024, '51bd7168175767324ab0acfcfc4ca94a096a3826e3ebac9ccc4f195eb865f8dd'],
    ['ort.wasm', NPM + 'onnxruntime-web@1.31.1/dist/ort-wasm-simd-threaded.wasm', 14848852, '4b884c203b0fa48d057be3332c65513ff85aa3c5bddd6946acc0fab7ecda001d'],
  ],
  GPU = [
    TF,
    ['gpu/ort.js', NPM + 'onnxruntime-web@1.31.1/dist/ort.webgpu.bundle.min.mjs', 122491, 'c90275ffcd0e74e8929f527840ce9339399bfd45f11a74887e4b81a893907b70'],
    ['gpu/ort.wasm', NPM + 'onnxruntime-web@1.31.1/dist/ort-wasm-simd-threaded.asyncify.wasm', 28747738, 'ca319e9539cd0f1e291cf56074760121eaf39650f5dbf84b6e52c07f4b2944ec'],
  ];
const SETS = {
  tiny: {
    from: 'https://huggingface.co/onnx-community/whisper-tiny_timestamped/resolve/517244293732ee2d58139af5814231b7e6830a0d/',
    files: [
      ['config.json', 2243, '46aeea0a406afbeb563fc8e59ca10609203df4299af6a83f73752fef369efd2d'],
      ['generation_config.json', 3772, 'f5c67e5a4f7102f8cb4d058bc95da276bbc19eeec997267c3bb0f25ef68facd1'],
      ['preprocessor_config.json', 339, 'a6a76d28c93edb273669eb9e0b0636a2bddbb1272c3261e47b7ca6dfdbac1b8d'],
      ['tokenizer.json', 2480466, '27fc476bfe7f17299480be2273fc0608e4d5a99aba2ab5dec5374b4482d1a566'],
      ['tokenizer_config.json', 282683, '2a4c4281cf9f51ac6ccc406fdc711a087afe6530f671fa7b80953edc498275ce'],
      ['onnx/encoder_model_quantized.onnx', 10097109, 'd4397fbfed1975bb5dd1bedb748808367331c85293f54cbc927774728daec2b2'],
      ['onnx/decoder_model_merged_quantized.onnx', 30730264, 'ced2053c1aa8ff7048927197416a5c169f50010e7b280e5d564b46a991fca011'],
    ],
  },
  whisper: {
    from: 'https://huggingface.co/onnx-community/whisper-base_timestamped/resolve/608c49e61301901684bc36cac8f74b95ff6b5a8e/',
    files: [
      ['config.json', 2243, 'f4d0608f7d918166da7edb3e188de5ef1bfe70d9802e785d271fd88111e9cf4b'],
      ['generation_config.json', 3832, '61070cf8de25b1e9256e8e102ded49d8d24a8369ed36ef84fdf21549e68125a0'],
      ['preprocessor_config.json', 339, 'a6a76d28c93edb273669eb9e0b0636a2bddbb1272c3261e47b7ca6dfdbac1b8d'],
      ['tokenizer.json', 2480466, '27fc476bfe7f17299480be2273fc0608e4d5a99aba2ab5dec5374b4482d1a566'],
      ['tokenizer_config.json', 282682, '2e036e4dbacfdeb7242c7d4ec4149f4a16e86026048f94d1637e3a8ee9c6a573'],
      ['onnx/encoder_model_quantized.onnx', 23159167, '2714484ebe1bae7c1646e8eadb768bb9d415cf11763466d21f23039a29c62e6f'],
      ['onnx/decoder_model_merged_quantized.onnx', 53712708, 'cf9a8d5bcddc0917a0078135b484cedcaf44f28909cd91910abd29dced9171db'],
    ],
  },
  small: {
    from: 'https://huggingface.co/onnx-community/whisper-small_timestamped/resolve/65caa70f294b46e1c33ff820aae6b16d048ab818/',
    files: [
      ['config.json', 2227, '457854d452f17661e197d74aee12b8e74fb75ba30ebfaa7426d0d61ea1e08a18'],
      ['generation_config.json', 3893, 'f538b28220c6a6d6f1af1458d4141cacb4ef4963df3de98a19490440c412ddf0'],
      ['preprocessor_config.json', 339, 'a6a76d28c93edb273669eb9e0b0636a2bddbb1272c3261e47b7ca6dfdbac1b8d'],
      ['tokenizer.json', 2480466, '27fc476bfe7f17299480be2273fc0608e4d5a99aba2ab5dec5374b4482d1a566'],
      ['tokenizer_config.json', 282683, '2a4c4281cf9f51ac6ccc406fdc711a087afe6530f671fa7b80953edc498275ce'],
      ['onnx/encoder_model_quantized.onnx', 92240498, '9f5635b596e6084045c7426ca6f6f99db8ce606ea895397c3b4a3c0aa3f9b070'],
      ['onnx/decoder_model_merged_quantized.onnx', 156795750, 'c831996a6d5a535cf17447b0d7ecc36da6b72696e6fb906852ba6136b9199abb'],
    ],
  },
  turbo: {
    from: 'https://huggingface.co/onnx-community/whisper-large-v3-turbo_timestamped/resolve/b3f77bf9a8c4d5ea3415827033d1ffea7955fd9a/',
    files: [
      ['config.json', 1330, '32c02d1dfb9a93ff236cdcf0f741f8f3a4cedb437c407a361a022451ac009131'],
      ['generation_config.json', 3797, '8568ddf83476167b4607014956b87142763fa6923e71259a606734beb39bdfc8'],
      ['preprocessor_config.json', 340, '7ccc62c6f2765af1f3b46c00c9b5894426835a05021c8b9c01eecb6dfb542711'],
      ['tokenizer.json', 2480645, 'b3c8202bbf06d8ee4232c5984baa563784ac4737e2e7fdc42fa180200d3cfcdb'],
      ['tokenizer_config.json', 282843, '844b642c73a91359722f47b35705f7174686df33d252695d8572cf9ac03a6389'],
      ['onnx/encoder_model_q4f16.onnx', 370035242, '65261f977474ce30e46ed2c2b885e8ef68ef917941f78af48b098b86fad1adaa'],
      ['onnx/decoder_model_merged_q4f16.onnx', 193566135, '617e5b4f91ca190c43fa4d3bd2e671cfbee19c9a6ac4890f0a4bbaf658f00cf4'],
    ],
  },
};
const files = (set, run) => [...run, ...SETS[set].files.map(([f, n, h]) => [`model/${set}/${f}`, SETS[set].from + f, n, h])];
// rank: a better one writes the words of a song again. writes: hears well enough to write down words that are nowhere to be found. win, step: seconds it hears for that, and how often
const LEVELS = [
  { id: 'light', set: 'tiny', rank: 1, name: 'Light', for: 'For weak PCs. Finds the times only roughly.', files: files('tiny', CPU) },
  { id: 'normal', set: 'whisper', rank: 2, name: 'Normal', for: 'For most PCs. Finds the times of most songs.', files: files('whisper', CPU) },
  { id: 'strong', set: 'small', rank: 3, name: 'Strong', for: 'For a good processor. Better times, and writes down the words of songs that have none online.', writes: true, win: 12, step: 9, files: files('small', CPU) },
  { id: 'max', set: 'turbo', rank: 4, name: 'Max', for: 'For a good graphics card with 6 GB or more. The biggest model. Writes down missing words too.', writes: true, win: 24, step: 20, gpu: true, files: files('turbo', GPU) },
];
module.exports = { LEVELS };
