import { cp, mkdir, readFile, readdir } from 'node:fs/promises';
import { build } from 'esbuild';
import { patchTransformersProgress } from './transformers-progress.mjs';

await mkdir('dist', { recursive: true });
await cp('static', 'dist', { recursive: true });

for (const name of ['@huggingface/transformers', '@huggingface/jinja', 'kokoro-js', 'phonemizer', 'react', 'react-dom']) {
  await cp(`node_modules/${name}/LICENSE`, `dist/licenses/${name.replaceAll('/', '-')}.txt`);
}

const ort = 'node_modules/onnxruntime-web/dist';
await mkdir('dist/ort', { recursive: true });
const runtimes = (await readdir(ort)).filter((name) => /^ort-wasm-simd-threaded(?:\.jsep)?\.(?:mjs|wasm)$/.test(name));
if (runtimes.length !== 4) throw new Error('Missing the bundled ONNX Web runtime.');
await Promise.all(runtimes.map((name) => cp(`${ort}/${name}`, `dist/ort/${name}`)));

const phonemizer = 'node_modules/espeak-phonemizer';
for (const asset of ['data/data.data', 'data/manifest.json', 'wasm/espeak-ng.wasm']) {
  await cp(`${phonemizer}/dist/${asset}`, `dist/espeak/${asset}`);
}
for (const asset of ['LICENSE', 'THIRD_PARTY_NOTICES.md', 'BUILDING.md']) {
  await cp(`${phonemizer}/${asset}`, `dist/espeak/${asset}`);
}

await build({
  entryPoints: {
    background: 'src/background.js',
    offscreen: 'src/offscreen.js',
    popup: 'src/popup-main.jsx',
    'tts-worker': 'src/tts-worker.js',
  },
  plugins: [{
    name: 'transformers-download-progress',
    setup(builder) {
      builder.onLoad({ filter: /@huggingface[\/]transformers[\/]dist[\/]transformers\.web\.js$/ }, async ({ path }) => ({
        contents: patchTransformersProgress(await readFile(path, 'utf8')),
        loader: 'js',
      }));
    },
  }],
  outdir: 'dist',
  bundle: true,
  minify: true,
  platform: 'browser',
  external: ['node:*'],
  format: 'esm',
  target: 'chrome138',
  legalComments: 'linked',
  logLevel: 'info',
});
