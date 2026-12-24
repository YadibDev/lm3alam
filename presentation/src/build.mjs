/*
  Puts everything in one file: ../maalem.html
    node presentation/src/build.mjs      (needs frontend/node_modules: "npm ci" in frontend/)
*/
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url)), REPO = join(HERE, '../..'), FRONT = join(REPO, 'frontend');
const require = createRequire(join(FRONT, 'package.json'));
const esbuild = createRequire(require.resolve('@angular/build/package.json'))('esbuild');
const text = (path) => readFileSync(join(HERE, path), 'utf8');
const inline = (path, type) => `data:${type};base64,${readFileSync(path).toString('base64')}`;
const asset = (name) => join(HERE, 'assets', name);

const images = { mohamed: inline(asset('mohamed.svg'), 'image/svg+xml') };
for (const name of ['said', 'hassan', 'youssef']) images[name] = inline(join(FRONT, `public/people/${name}.svg`), 'image/svg+xml');
for (const name of ['fr-problem', 'fr-price', 'fr-offers', 'fr-pay', 'fr-final', 'ar-offers', 'fr-way-desk', 'ar-way-desk', 'mascot']) images[name] = inline(asset(name + '.webp'), 'image/webp');

for (const who of ['customer', 'worker']) for (let n = 0; n < 7; n++) images[`${who}-${n}`] = inline(asset(`phones/${who}-${n}.webp`), 'image/webp');
images.qr = inline(asset('qr.svg'), 'image/svg+xml');
const site = text('content.js').match(/site: '(.*?)'/)[1];
if (!text('assets/qr.svg').includes(`<title>${site}</title>`)) throw Error(`assets/qr.svg is not the QR code of ${site}: run tools/qr.py`);

const { checks, ...helper } = JSON.parse(text('assets/bouch3ayb.json'));
const font = (file) => inline(join(FRONT, 'public/fonts', file), 'font/woff2');
const data = {
  images, helper,
  tests: JSON.parse(text('assets/tests.json')),
  fonts: { readex: font('readex-pro.woff2'), readexArabic: font('readex-pro-arabic.woff2'), barlow: font('barlow-condensed-700.woff2') },
};

const bundle = (options) => esbuild.buildSync({ bundle: true, write: false, format: 'iife', target: 'es2022', charset: 'utf8', nodePaths: [join(FRONT, 'node_modules')], ...options }).outputFiles[0].text;

// Bouch3ayb in 3D is the model of the site, always in its light quality: smoother on a projector.
const MODEL = join(FRONT, 'src/app/bouch3ayb/model.ts'), LITE = /const lite =\s/;
const model = readFileSync(MODEL, 'utf8');
if (!LITE.test(model)) throw Error('model.ts has changed: "const lite =" is not there any more');
const mascot = bundle({
  minify: true,
  stdin: { contents: model.replace(LITE, 'const lite = true || ') + '\n(window as any).createBouch3ayb = createModel;', loader: 'ts', resolveDir: dirname(MODEL) },
});

const safe = (code) => code.replace(/<\/(script)/gi, '<\\/$1');
let page = text('index.html');
for (const [mark, value] of [
  ['CONTENT', safe(text('content.js').trim())],
  ['STYLE', text('style.css').trim()],
  ['DATA', 'window.DATA=' + JSON.stringify(data).replace(/</g, '\\u003c')],
  ['MASCOT', safe(mascot)],
  ['PROGRAM', safe(bundle({ entryPoints: [join(HERE, 'main.js')] }))],
]) {
  const parts = page.split(`/*${mark}*/`);
  if (parts.length !== 2) throw Error(`index.html must have /*${mark}*/ once`);
  page = parts.join(value);
}
const out = process.argv[2] ?? join(HERE, '../maalem.html');
writeFileSync(out, page);
console.log(out, (page.length / 1e6).toFixed(1) + ' MB,', data.tests.length, 'tests');
