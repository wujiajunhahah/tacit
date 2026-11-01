// Bundles the extension into extension/dist and draws its icons. The same code also ships as a page
// script, dist/tacit-web.js, for the demo site and the browser tests; it is not part of the extension.
// The browser tests load a test build of the extension from .build/extension-test, never extension/dist: the same
// code with __TACIT_TEST__ on, so they can see inside the slip, which is closed to pages in what ships.

import { cpSync, rmSync } from 'node:fs';
import { writeIcons } from './icons';

const root = new URL('..', import.meta.url).pathname;
const ext = `${root}extension`;
const test = `${root}.build/extension-test`;
const common = { target: 'browser', format: 'iife', minify: false } as const;
const extension = [`${ext}/src/content.ts`, `${ext}/src/background.ts`, `${ext}/src/popup.ts`];
/** Every build says which it is; release.yml refuses to ship one that does not, or a test build. */
const release = { define: { __TACIT_TEST__: 'false' } };
const testing = { define: { __TACIT_TEST__: 'true' }, banner: '// Tacit test build: the slip is open to the page. Never ship this.' };

await writeIcons(`${ext}/icons`);
rmSync(test, { recursive: true, force: true });
const results = await Promise.all([
  Bun.build({ ...common, ...release, entrypoints: extension, outdir: `${ext}/dist` }),
  Bun.build({ ...common, ...release, entrypoints: [`${ext}/src/tacit-web.ts`], outdir: `${root}dist` }),
  Bun.build({ ...common, ...testing, entrypoints: extension, outdir: `${test}/dist` }),
]);

for (const result of results) {
  if (result.success) continue;
  for (const log of result.logs) console.error(log);
  process.exit(1);
}

for (const file of ['manifest.json', 'popup.html', '_locales', 'icons']) cpSync(`${ext}/${file}`, `${test}/${file}`, { recursive: true });
for (const out of results.flatMap((r) => r.outputs)) console.log(`built ${out.path.replace(root, '')} (${(out.size / 1024).toFixed(1)} KB)`);
console.log('icons written to extension/icons');
