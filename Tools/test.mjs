#!/usr/bin/env node
// Runs the game's engine-free tests: node Tools/test.mjs
// Bundles Tools/Tests/GameTests.ts with the engine checkout's esbuild (UNDOT_ENGINE, default ../Undot) and runs it in Node.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = fs.realpathSync.native(path.resolve(here, '..'));
const engineRoot = fs.realpathSync.native(path.resolve(process.env.UNDOT_ENGINE ?? path.join(projectRoot, '..', 'Undot')));
const { build } = createRequire(path.join(engineRoot, 'package.json'))('esbuild');
const out = path.join(projectRoot, 'Intermediate', 'Tests', 'game-tests.mjs');
await build({
  entryPoints: [path.join(here, 'Tests', 'GameTests.ts')],
  outfile: out,
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node20',
  define: { __PROJECT_ROOT__: JSON.stringify(projectRoot) },
  tsconfigRaw: { compilerOptions: { experimentalDecorators: true, useDefineForClassFields: true } },
  logLevel: 'error',
});
await import(pathToFileURL(out).href + `?t=${Date.now()}`);
