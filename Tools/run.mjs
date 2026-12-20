#!/usr/bin/env node
// Runs a content generator of the game: node Tools/run.mjs [World|Sprites|...]  (default: World)
// Bundles Tools/Generator/<Name>.ts with esbuild (@undot/* aliased to the engine's package sources, like the engine's own sample
// generators) and runs it in Node. The engine checkout is read from UNDOT_ENGINE (default: ../Undot next to this project).
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(here, '..');
const engineRoot = fs.realpathSync.native(path.resolve(process.env.UNDOT_ENGINE ?? path.join(projectRoot, '..', 'Undot')));
const { build } = createRequire(path.join(engineRoot, 'package.json'))('esbuild');
const selected = process.argv.slice(2);
const names = selected.length ? selected : ['World'];
const alias = {};
alias['@undot-gen'] = path.join(engineRoot, 'templates', '.generator');
for (const pkg of fs.readdirSync(path.join(engineRoot, 'packages'))) alias[`@undot/${pkg}`] = path.join(engineRoot, 'packages', pkg, 'src', 'index.ts');
for (const name of names) {
  const out = path.join(projectRoot, 'Intermediate', 'Generator', `make-${name}.mjs`);
  const t0 = Date.now();
  await build({
    entryPoints: [path.join(here, 'Generator', `${name}.ts`)],
    outfile: out,
    bundle: true,
    platform: 'node',
    format: 'esm',
    target: 'node20',
    keepNames: true,
    alias,
    nodePaths: [path.join(engineRoot, 'node_modules')],
    external: ['playcanvas', '@dimforge/rapier3d-compat', 'vite', 'esbuild'],
    define: { EDITOR: 'true', __ENGINE_ROOT__: JSON.stringify(engineRoot), __PROJECT_ROOT__: JSON.stringify(projectRoot) },
    tsconfigRaw: { compilerOptions: { experimentalDecorators: true, useDefineForClassFields: true } },
    logLevel: 'error',
  });
  await import(pathToFileURL(out).href + `?t=${Date.now()}`);
  console.log(`${name}: ${((Date.now() - t0) / 1000).toFixed(1)} s`);
}
