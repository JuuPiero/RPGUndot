/** A shaded relief of the land (E:/App/TEMP/rpg/shots/relief.png or PREVIEW_OUT): node Tools/run.mjs Preview */
import fs from 'node:fs';
import { Height, RoadAt, MERE, TARN, Ellipse } from './Landform';
import { Img } from './kit/toon/image.mjs';

const N = 560;
const S = 1120 / N;
const H = new Float32Array(N * N);
let Min = 1e9;
let Max = -1e9;
for (let j = 0; j < N; j++)
  for (let i = 0; i < N; i++) {
    const X = 560 - j * S;
    const Y = -560 + i * S;
    const h = Height(X, Y);
    H[j * N + i] = h;
    Min = Math.min(Min, h);
    Max = Math.max(Max, h);
  }
const I = new Img(N, N);
for (let j = 1; j < N - 1; j++)
  for (let i = 1; i < N - 1; i++) {
    const X = 560 - j * S;
    const Y = -560 + i * S;
    const h = H[j * N + i];
    const gx = (H[j * N + i + 1] - H[j * N + i - 1]) / (2 * S);
    const gy = (H[(j - 1) * N + i] - H[(j + 1) * N + i]) / (2 * S);
    const sh = Math.max(0.15, Math.min(1.2, 0.75 - gx * 0.6 + gy * 0.4));
    let c = h < 0 ? [0.1, 0.25, 0.5] : h < 1.5 ? [0.85, 0.8, 0.55] : h < 60 ? [0.35 + h / 200, 0.55, 0.25] : h < 140 ? [0.55, 0.5, 0.45] : [0.95, 0.95, 1];
    if (Ellipse(X, Y, MERE) < 1 && h < MERE.Z) c = [0.2, 0.4, 0.7];
    if (Ellipse(X, Y, TARN) < 1 && h < TARN.Z) c = [0.75, 0.85, 0.95];
    if (RoadAt(X, Y).D < 0) c = [0.6, 0.45, 0.3];
    if (Math.abs(X) > 504 || Math.abs(Y) > 504) c = c.map((v) => v * 0.6);
    I.set(i, j, c[0] * sh, c[1] * sh, c[2] * sh, 1);
  }
fs.writeFileSync(process.env.PREVIEW_OUT ?? 'E:/App/TEMP/rpg/shots/relief.png', I.png());
console.log(`heights ${Min.toFixed(1)} .. ${Max.toFixed(1)}`);
