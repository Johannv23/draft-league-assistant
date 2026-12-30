// Compiles the parts of Pokémon Showdown we need (simulator + Champions data) into vendor/showdown.
// Usage: node tools/vendor-showdown.mjs <path to a pokemon-showdown checkout>
import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';
const { transformSync } = createRequire(import.meta.url)('esbuild');
const src = process.argv[2];
const out = path.resolve('vendor/showdown');
fs.rmSync(out, { recursive: true, force: true });
let files = 0;
function walk(rel, keep = () => true) {
  for (const e of fs.readdirSync(path.join(src, rel), { withFileTypes: true })) {
    const r = path.join(rel, e.name);
    if (!keep(r)) continue;
    if (e.isDirectory()) { walk(r, keep); continue; }
    fs.mkdirSync(path.join(out, rel), { recursive: true });
    if (e.name.endsWith('.ts') && !e.name.endsWith('.d.ts')) {
      const code = transformSync(fs.readFileSync(path.join(src, r), 'utf8'), { loader: 'ts', format: 'cjs', target: 'node22' }).code;
      fs.writeFileSync(path.join(out, r.replace(/\.ts$/, '.js')), code);
      files++;
    } else if (e.name.endsWith('.json')) fs.copyFileSync(path.join(src, r), path.join(out, r));
  }
}
walk('sim', r => !/^sim\/(examples|tools)/.test(r));
walk('lib');
walk('data', r => !/^data\/(mods\/(?!champions)|random-battles|cg-)/.test(r));
fs.mkdirSync(path.join(out, 'config'), { recursive: true });
fs.writeFileSync(path.join(out, 'config/formats.js'), `exports.Formats = [
  { section: 'Lab' },
  { name: '[Gen 9 Champions] Lab', mod: 'champions', gameType: 'doubles', ruleset: [] },
];\n`);
fs.copyFileSync(path.join(src, 'LICENSE'), path.join(out, 'LICENSE'));
fs.writeFileSync(path.join(out, 'SOURCE.txt'), `Pokémon Showdown (MIT), https://github.com/smogon/pokemon-showdown\nCommit 3d04c821e98f0eb57591433cd517e0a25963319e\nCompiled by tools/vendor-showdown.mjs. config/formats.js is ours.\n`);
fs.writeFileSync(path.join(out, 'package.json'), '{"type":"commonjs","private":true}\n');
console.log(`Compiled ${files} files`);
