// Townsfolk, humanoid foes and the final boss as parametric chibi designs, in the heroes' style (heroes.mjs):
// makeFolk(spec) builds a design from a hair style, headwear, outfit layers and a hand prop.
import { ramp } from './chibi.mjs';
import { lock, shine, spike, torso } from './humanoid.mjs';
import { arm, clumpLines, dirOf, emblem, face, legs, magicCircle, raised, smear, sparkles } from './heroes.mjs';

const CLOTH = { rim: true };
const METAL = { rim: true, spec: true };
const HEAD = { head: true };
const flat = (c) => ramp(c, { flat: true });

// ---------------------------------------------------------------------------------------------------------------- hair
function hair(F, sk, M, style, sw, fl) {
  if (style === 'bald') {
    const L = F.layer(12, HEAD);
    const [hx, hy] = sk.head;
    if (sk.view === 'side') L.ellipse(hx - 8, hy + 2.5, 3.4, 3.8, M.hair);
    else if (sk.view === 'front') for (const s of [-1, 1]) L.ellipse(hx + s * 10.6, hy + 2.5, 2, 3.4, M.hair);
    else L.ellipse(hx, hy + 3, 11, 6, M.hair);
    return;
  }
  const [hx, hy] = sk.head;
  const H = M.hair;
  const v = sk.view;
  // back hair (long / braid / bun)
  if (style === 'long') {
    const B = F.layer(v === 'back' ? 30 : -35, HEAD);
    if (v === 'side') lock(B, [hx - 6, hy - 3], [hx - 10 - fl * 4 + sw, hy + 22], 11, 4, -1.5 + sw, H);
    else for (const s of [-1, 1]) lock(B, [hx + s * 8, hy - 1], [hx + s * 10 + sw, hy + 22], 8, 4, sw, H);
    if (v === 'back') lock(B, [hx, hy], [hx + sw, hy + 24], 14, 6, sw, H);
  }
  const L = F.layer(12, HEAD);
  if (v === 'side') {
    L.ellipse(hx - 1, hy - 2.5, 12.8, 11.4, H);
    L.clear((x, y) => ((x - (hx + 5)) / 10.2) ** 2 + ((y - (hy + 6.5)) / 10.2) ** 2 < 1);
    if (style === 'messy') {
      spike(L, [hx - 2, hy - 6], [hx + 3, hy - 7], [hx + 3, hy + 0.5], 1.4, H);
      spike(L, [hx + 2, hy - 7], [hx + 8, hy - 6], [hx + 9, hy - 0.5], 1, H);
      spike(L, [hx - 7, hy - 11], [hx - 1, hy - 13.5], [hx - 9.5, hy - 15.5], 0.8, H);
      spike(L, [hx - 12, hy - 5], [hx - 9, hy + 2], [hx - 15.5, hy + 2 + sw], 0.6, H);
    } else {
      L.poly([[hx - 3, hy - 7], [hx + 10, hy - 5.5], [hx + 11, hy - 2], [hx + 8, hy - 1], [hx + 5, hy - 2.5], [hx + 2, hy - 0.5], [hx - 3, hy]], H);
    }
    if (style === 'bun') L.ellipse(hx - 9, hy - 9, 4.4, 4.2, H);
    if (style === 'braid') {
      const B = F.layer(17, HEAD);
      for (let i = 0; i < 5; i++) B.ellipse(hx - 4 + sw * (0.2 + i * 0.12), hy + 5 + i * 2.2, 1.8, 1.3, H);
    }
  } else if (v === 'front') {
    L.ellipse(hx, hy - 2.5, 13, 11.4, H);
    L.clear((x, y) => ((x - hx) / 10) ** 2 + ((y - (hy + 6.5)) / 10) ** 2 < 1);
    if (style === 'messy') {
      spike(L, [hx - 11, hy - 5], [hx - 5, hy - 7], [hx - 9.5, hy], 0.6, H);
      spike(L, [hx - 6, hy - 7], [hx + 1, hy - 7.5], [hx - 3.5, hy + 0.5], 0.8, H);
      spike(L, [hx, hy - 7.5], [hx + 6, hy - 7], [hx + 4.5, hy - 0.5], -0.8, H);
      spike(L, [hx + 5, hy - 7], [hx + 11, hy - 5], [hx + 9.5, hy + 0.5], -0.6, H);
    } else L.poly([[hx - 11, hy - 5], [hx + 11, hy - 5], [hx + 10, hy - 1.5], [hx + 4, hy - 1], [hx, hy - 3], [hx - 4, hy - 1], [hx - 10, hy - 1.5]], H);
    if (style === 'bun') F.layer(-9, HEAD).ellipse(hx, hy - 13, 4.6, 4, H);
    if (style === 'braid') {
      const B = F.layer(17, HEAD);
      for (let i = 0; i < 5; i++) B.ellipse(hx + 10 + sw * (0.2 + i * 0.12), hy + 5 + i * 2.2, 1.8, 1.3, H);
    }
  } else {
    L.ellipse(hx, hy - 1.5, 13, 12, H);
    if (style === 'bun') F.layer(13, HEAD).ellipse(hx, hy - 9, 4.6, 4.2, H);
    if (style === 'braid') {
      const B = F.layer(13, HEAD);
      for (let i = 0; i < 6; i++) B.ellipse(hx + sw * (0.2 + i * 0.12), hy + 6 + i * 2.2, 1.8, 1.3, H);
    }
  }
  clumpLines(L, sk.head, H, v, 4);
  shine(L, sk.head, 1, H, v, v === 'back' ? { dx: 0, dy: -4, a0: 200, a1: 340 } : {});
}

// ---------------------------------------------------------------------------------------------------------------- headwear
function headwear(F, sk, M, kind, sw, fl) {
  if (!kind) return;
  const [hx, hy] = sk.head;
  const v = sk.view;
  const side = v === 'side';
  const L = F.layer(14, HEAD);
  const cx = side ? hx - 1 : hx;
  if (kind === 'hood' || kind === 'veil') {
    const R = kind === 'hood' ? M.hood : M.veil;
    const back = F.layer(v === 'back' ? 31 : -34, HEAD);
    if (side) lock(back, [hx - 6, hy - 4], [hx - 12 - fl * 3 + sw, hy + (kind === 'veil' ? 20 : 12)], 12, 6, -1 + sw, R);
    else back.ellipse(hx, hy + 4, 14, kind === 'veil' ? 18 : 13, R);
    L.ellipse(cx, hy - 3, 14.2, 12.6, R);
    if (v !== 'back') L.clear((x, y) => ((x - (side ? hx + 4 : hx)) / (side ? 10.4 : 10.4)) ** 2 + ((y - (hy + 3.5)) / 10.6) ** 2 < 1);
    if (kind === 'veil') {
      const T = F.layer(14.5, { ...HEAD, cast: false, noOutline: true });
      if (v !== 'back') T.stroke(side ? [[hx - 4, hy - 9], [hx + 8, hy - 8]] : [[hx - 9, hy - 8], [hx + 9, hy - 8]], 1, M.trimLine);
    }
    return;
  }
  if (kind === 'helmet' || kind === 'greathelm') {
    L.ellipse(cx, hy - 4, 13.4, 10.6, M.steel);
    L.clear((x, y) => y > hy - 1.5 && (side ? x > hx - 2 : Math.abs(x - hx) < 9.5));
    L.rect(Math.round(cx - 13), Math.round(hy - 2.5), 26, 2, M.steel);
    const T = F.layer(14.5, { ...HEAD, cast: false, noOutline: true });
    T.stroke([[cx - 12.6, hy - 2], [cx + 12.6, hy - 2]], 1, M.trimLine);
    if (v !== 'back') L.rect(Math.round(side ? hx + 7 : hx - 1), Math.round(hy - 2), 2, 6, M.steel);
    if (kind === 'greathelm') {
      const P = F.layer(v === 'back' ? 15 : -10, HEAD);
      lock(P, [cx + (side ? -2 : 0), hy - 14], [cx - 9 - fl * 4 + sw, hy - 18], 3.6, 1.6, -1, M.plume);
    }
    return;
  }
  if (kind === 'cap') {
    L.ellipse(cx - (side ? 2 : 0), hy - 9, 12.4, 5.4, M.hat);
    L.rect(Math.round(cx - 12), Math.round(hy - 6), 24, 2, M.hatBand ?? M.hat);
    return;
  }
  if (kind === 'furhat') {
    L.ellipse(cx, hy - 9.5, 12.6, 6.6, M.fur);
    for (const dx of [-9, -4, 1, 6]) L.ellipse(cx + dx + 1, hy - 4, 2.6, 2, M.fur);
    return;
  }
  if (kind === 'crown' || kind === 'darkcrown') {
    const C = kind === 'crown' ? M.trimLine : M.crown;
    const y = hy - 10;
    L.rect(Math.round(cx - 8), Math.round(y), 16, 3, C);
    for (const dx of [-7, -2.5, 2, 6.5]) L.poly([[cx + dx - 1.6, y + 0.5], [cx + dx, y - (kind === 'darkcrown' ? 6 : 3.6)], [cx + dx + 1.6, y + 0.5]], C);
    if (M.gem) L.paint(cx, y + 1.5, ['b', M.gem]);
    return;
  }
  if (kind === 'circlet') {
    F.layer(14, { ...HEAD, cast: false }).stroke(side ? [[hx - 6, hy - 8.5], [hx + 9, hy - 7]] : [[hx - 11, hy - 7], [hx, hy - 8.5], [hx + 11, hy - 7]], 1.2, M.trimLine);
  }
}

// ---------------------------------------------------------------------------------------------------------------- props
function prop(F, sk, M, kind, p) {
  if (!kind) return;
  const v = sk.view;
  if (v === 'back' && kind !== 'spear' && kind !== 'staff') return;
  const pole = ['spear', 'staff', 'icestaff'].includes(kind) && !p.weapon;
  const hand = pole ? sk.armF[2] : sk.armN[2];
  const [hx, hy] = hand;
  const z = pole ? (v === 'back' ? 22 : -32) : v === 'back' ? -31 : raised(sk) ? 8.4 : 24;
  const L = F.layer(z);
  const a = p.weapon?.a ?? (kind === 'sword' || kind === 'icesword' ? 2.75 : 0.05);
  const [dx, dy] = dirOf(a);
  if (kind === 'spear' || kind === 'staff' || kind === 'icestaff' || kind === 'rod') {
    const up = kind === 'rod' ? 22 : 28, dn = kind === 'rod' ? 4 : 14;
    const top = [hx + dx * up, hy + dy * up];
    L.stroke([[hx - dx * dn, hy - dy * dn], top], kind === 'rod' ? 1.4 : 2, M.wood);
    if (kind === 'spear') L.poly([[top[0] - dy * 1.8, top[1] + dx * 1.8], [top[0] + dx * 6, top[1] + dy * 6], [top[0] + dy * 1.8, top[1] - dx * 1.8]], M.steel);
    if (kind === 'staff') F.layer(z + 1).ellipse(top[0], top[1], 2.6, 2.6, M.wood);
    if (kind === 'icestaff') {
      const c = [top[0] + dx * 3, top[1] + dy * 3];
      F.layer(z + 1).poly([[c[0] - 2.4, c[1]], [c[0], c[1] - 5], [c[0] + 2.4, c[1]], [c[0], c[1] + 3]], M.ice);
      if (p.glow) sparkles(F, c, p.glow, '#a8f0ff');
    }
    if (kind === 'rod') {
      const line = F.layer(z + 0.5, { noOutline: true, cast: false });
      for (let t = 0; t < 14; t++) line.set(top[0] + 0.5 + t * 0.15, top[1] + t, flat('#e8e8f0'));
    }
    return;
  }
  if (kind === 'sword' || kind === 'icesword') {
    const len = kind === 'icesword' ? 24 : 18;
    const px = -dy, py = dx;
    if (p.weapon?.smear) smear(F, sk.armN[0], 12, 28, p.weapon.smear[0], p.weapon.smear[1], kind === 'icesword' ? '#e0f8ff' : '#f4f4ff', kind === 'icesword' ? '#68d8ff' : '#b8c8e8');
    L.capsule(hx - dx * 2, hy - dy * 2, hx + dx * 1.6, hy + dy * 1.6, 1, 1, M.leather);
    L.capsule(hx + dx * 2.4 - px * 3.6, hy + dy * 2.4 - py * 3.6, hx + dx * 2.4 + px * 3.6, hy + dy * 2.4 + py * 3.6, 1.1, 1.1, kind === 'icesword' ? M.crown : M.steel);
    const B = kind === 'icesword' ? M.ice : M.blade;
    L.poly([[hx + dx * 3 - px * 1.7, hy + dy * 3 - py * 1.7], [hx + dx * 3 + px * 1.7, hy + dy * 3 + py * 1.7], [hx + dx * (len - 2) + px * 1.3, hy + dy * (len - 2) + py * 1.3], [hx + dx * len, hy + dy * len], [hx + dx * (len - 2) - px * 1.3, hy + dy * (len - 2) - py * 1.3]], B);
    if (p.glow) sparkles(F, [hx + dx * len * 0.8, hy + dy * len * 0.8], p.glow, kind === 'icesword' ? '#a8f0ff' : '#ffffff');
    return;
  }
  if (kind === 'cane') {
    L.stroke([[hx, hy - 1], [hx + 1, hy + 15]], 1.6, M.wood);
    L.stroke([[hx - 2, hy - 1.5], [hx + 1, hy - 2]], 1.6, M.wood);
    return;
  }
  if (kind === 'hammer') {
    L.stroke([[hx - dx * 2, hy - dy * 2], [hx + dx * 11, hy + dy * 11]], 1.6, M.wood);
    const c = [hx + dx * 11, hy + dy * 11];
    L.poly([[c[0] - dy * 4 - dx * 2, c[1] + dx * 4 - dy * 2], [c[0] + dy * 4 - dx * 2, c[1] - dx * 4 - dy * 2], [c[0] + dy * 4 + dx * 2, c[1] - dx * 4 + dy * 2], [c[0] - dy * 4 + dx * 2, c[1] + dx * 4 + dy * 2]], M.steel);
    return;
  }
  if (kind === 'basket') {
    L.ellipse(hx + 1, hy + 4, 5, 3.6, M.wicker);
    L.clear((x, y) => y < hy + 2 && Math.abs(x - hx - 1) < 3.6 && y > hy - 3);
    L.stroke([[hx - 3.6, hy + 3], [hx + 1, hy - 3], [hx + 5.6, hy + 3]], 1, M.wicker);
    F.layer(z + 0.5).ellipse(hx + 1, hy + 2.2, 3.2, 1.4, M.goods);
    return;
  }
  if (kind === 'lantern') {
    L.stroke([[hx, hy], [hx, hy + 3]], 1, M.steel);
    L.rect(Math.round(hx - 2.5), Math.round(hy + 3), 5, 6, M.steel);
    F.layer(z + 0.5, { noOutline: true, cast: false }).rect(Math.round(hx - 1.5), Math.round(hy + 4), 3, 4, flat('#ffd870'));
    return;
  }
  if (kind === 'book') {
    L.rect(Math.round(hx - 1), Math.round(hy - 3), 6, 7, M.bookCover);
    L.paint(hx + 4, hy, ['b', M.trimLine]);
    return;
  }
  if (kind === 'mug') {
    L.rect(Math.round(hx), Math.round(hy - 3), 4, 5, M.wood);
    L.ellipse(hx + 2, hy - 3, 2, 1, flat('#fff6e0'));
    return;
  }
}

// ---------------------------------------------------------------------------------------------------------------- the design
/**
 * spec: { id, name, skin, hair, hairStyle, eye, head (headwear), beard, top, bottom, robe (long skirt), over (vest / tabard),
 *         apron, armor, cape, trim, prop, battleProp, build ('big' | 'slim'), old, scale, mouth, eyes, hero (battle sheet) }
 */
export function makeFolk(s) {
  const M = {
    skin: ramp(s.skin ?? '#f6d2b4', { band: [2, 3], shade: 0.9, deep: 0.78, deepEdge: false }),
    hair: ramp(s.hair ?? '#6a4630', { rim: true, band: [2, 2] }),
    eye: s.eye ?? '#5a8ad0',
    lash: s.lash ? ramp(s.lash).b : undefined,
    top: ramp(s.top ?? '#8a6a48', CLOTH),
    pants: ramp(s.bottom ?? '#4a4058', CLOTH),
    robe: ramp(s.robe ?? s.bottom ?? '#4a4058', CLOTH),
    over: ramp(s.over ?? '#6a4a34', CLOTH),
    apron: ramp(s.apron ?? '#efe6d2', { rim: true, shade: 0.86 }),
    cape: ramp(s.cape ?? '#3a3050', CLOTH),
    capeLining: ramp(s.capeLining ?? s.trim ?? '#c8a040', CLOTH),
    hood: ramp(s.hood ?? s.cape ?? '#4a5a3a', CLOTH),
    veil: ramp(s.veil ?? '#f4f0ea', { rim: true, shade: 0.86 }),
    hat: ramp(s.hat ?? '#5a3a6a', CLOTH),
    hatBand: ramp(s.trim ?? '#e0b040'),
    fur: ramp(s.fur ?? '#e8dcc8', { shade: 0.86 }),
    steel: ramp(s.steel ?? '#a4b2d0', METAL),
    blade: ramp('#e4eefa', METAL),
    ice: ramp('#9ee8ff', METAL),
    crown: ramp(s.crown ?? '#5a6a90', METAL),
    plume: ramp(s.plume ?? '#c42a3e', CLOTH),
    trimLine: flat(s.trim ?? '#ffd458'),
    gem: ramp(s.gemColor ?? '#ff4a5a', METAL),
    boots: ramp(s.boots ?? '#5a3a28', { rim: true }),
    cuff: ramp(s.cuff ?? s.boots ?? '#5a3a28'),
    leather: ramp('#4a3024', CLOTH),
    wood: ramp('#8e5a34', { rim: true }),
    wicker: ramp('#c89a58', { rim: true }),
    goods: ramp(s.goods ?? '#e05a3a', { rim: true }),
    bookCover: ramp('#7a2a3a', { rim: true }),
    beard: ramp(s.beardColor ?? s.hair ?? '#6a4630', { rim: true, band: [2, 2] }),
  };
  const big = s.build === 'big', slim = s.build === 'slim';
  const design = {
    id: s.id,
    name: s.name,
    M,
    scale: s.scale ?? 1,
    hero: !!s.hero,
    headScale: s.headScale,
    anim: {
      mouth: s.mouth ?? 'smile',
      pose(name, i, p) {
        let q = p;
        if (s.old && name.startsWith('idle')) q = { ...q, lean: (q.lean ?? 0) + 1.2, crouch: (q.crouch ?? 0) + 1 };
        if (s.eyes && name.startsWith('idle')) q = { ...q, face: { ...q.face, eyes: s.eyes } };
        if (!q.weapon && ['basket', 'lantern', 'book', 'mug', 'hammer', 'rod', 'cane'].includes(s.prop)) q = { ...q, arms: { ...q.arms, N: [0.4, -1.1] } };
        return q;
      },
    },
    draw(F, sk, p) {
      const v = sk.view;
      const side = v === 'side', front = v === 'front', back = v === 'back';
      const [nx, ny] = sk.neck;
      const [sx, sy] = sk.sc, [px, py] = sk.hip;
      const sw = sk.sway, fl = sk.flow;
      const flare = p.flare ?? 0;
      magicCircle(F, sk, s.circle ?? '#9ce8ff', p.circle);
      // cape behind
      if (s.cape) {
        const C = F.layer(back ? 30 : -38);
        const len = py + (s.capeLong ? 14 : 8);
        if (side) C.poly([[nx - 1, ny], [nx - 7, ny + 1], [sx - 12 - fl * 6 + sw, len - fl * 3], [sx - 3 - fl * 2 + sw, len + 2 - fl * 2], [px, py], [sx + 2, sy + 2]], M.cape);
        else C.poly([[sx - 8, sy - 1], [sx + 8, sy - 1], [px + 10 + sw + flare * 2, len], [px - 10 + sw - flare * 2, len]], back ? M.cape : M.capeLining);
        if (back || side) {
          const T = F.layer(back ? 30.5 : -37.5, { cast: false, noOutline: true });
          if (back) T.stroke([[px + 10 + sw, len - 0.5], [px - 10 + sw, len - 0.5]], 1, M.trimLine);
          else T.stroke([[sx - 12 - fl * 6 + sw, len - 0.5 - fl * 3], [sx - 3 - fl * 2 + sw, len + 1.5 - fl * 2]], 1, M.trimLine);
          if (back && s.crest) emblem(C, Math.round(px - 1 + sw * 0.5), Math.round(sy + 8), ['.h.', 'hbh', '.b.', '.b.'], M.trimLine);
        }
      }
      arm(F.layer(back ? 20 : -30), sk.armF, M, { sleeve: M.top, fore: s.armor ? M.steel : M.top, hand: 2.3, glove: s.armor ? M.steel : M.skin, cuff: s.sleeveCuff ? M.capeLining : null, bell: s.robeSleeves ? 3.2 : undefined });
      if (!s.robe) legs(F, sk, M, { bootH: s.bootH ?? 6, knee: s.armor ? M.steel : null });
      else legs(F, sk, M, { bootH: 4 });
      torso(F.layer(0), sk, M.top, { w: big ? 7.6 : slim ? 5.8 : 6.5, waist: big ? 6.6 : slim ? 4.6 : 5, hips: big ? 6.6 : slim ? 5 : 5.6 });
      if (s.robe) {
        const hem = py + (s.robeShort ? 9 : 15);
        const fx = flare * 2.4;
        const R = F.layer(2);
        R.poly([[px - 6, py - 3], [px + 6.2, py - 3], [px + 8.6 + fx + sw * 0.7, hem - flare], [px - 8.4 - fx + sw * 0.7, hem - flare]], M.robe);
        if (s.trim) R.stroke([[px - 8.4 - fx + sw * 0.7, hem - 0.7 - flare], [px + 8.6 + fx + sw * 0.7, hem - 0.7 - flare]], 1, M.trimLine);
      } else {
        F.layer(3).poly([[px - 5.8, py - 3], [px + 6, py - 3], [px + 6.6 + sw * 0.3, py + 4], [px - 6.6 + sw * 0.3, py + 4]], M.pants);
      }
      if (s.over && !back) {
        const O = F.layer(4);
        if (side) O.poly([[sx - 4.6, sy - 0.5], [sx + 3.4, sy - 0.5], [sx + 5, sy + 4], [px + 4.6, py - 2], [px + 4.6, py + (s.overLong ? 8 : 0)], [px - 5.4, py + (s.overLong ? 8 : 0)]], M.over);
        else {
          O.poly([[sx - 6, sy - 0.5], [sx - 1.6, sy - 0.5], [px - 1.6, py + (s.overLong ? 8 : -1)], [px - 6, py + (s.overLong ? 8 : -1)]], M.over);
          O.poly([[sx + 1.6, sy - 0.5], [sx + 6, sy - 0.5], [px + 6, py + (s.overLong ? 8 : -1)], [px + 1.6, py + (s.overLong ? 8 : -1)]], M.over);
        }
      }
      if (s.apron && !back) {
        const A = F.layer(5);
        const ax = side ? px + 2.4 : px;
        A.poly([[ax - 4, sy + 3], [ax + 4, sy + 3], [ax + 4.6 + sw * 0.4, py + 8], [ax - 4.6 + sw * 0.4, py + 8]], M.apron);
      }
      if (s.armor && !back) {
        const P = F.layer(4.2);
        if (side) P.poly([[sx - 3.6, sy - 0.5], [sx + 6.4, sy - 0.5], [sx + 7, sy + 3], [sx + 6, sy + 8], [sx - 2.4, sy + 8]], M.steel);
        else P.poly([[sx - 5.6, sy - 0.5], [sx + 5.6, sy - 0.5], [sx + 6, sy + 3], [sx + 4.6, sy + 8], [sx - 4.6, sy + 8], [sx - 6, sy + 3]], M.steel);
        F.layer(4.4, { cast: false, noOutline: true }).stroke(side ? [[sx - 2.4, sy + 8], [sx + 6, sy + 8]] : [[sx - 4.6, sy + 8], [sx + 4.6, sy + 8]], 1, M.trimLine);
        if (s.crest) emblem(P, Math.round(side ? sx + 1.5 : sx - 1), Math.round(sy + 2.5), ['.h.', 'hbh', '.b.'], M.trimLine);
      }
      const belt = F.layer(6);
      belt.rect(Math.round(px - 5.8), Math.round(py - 3.8), 12, 2, s.rope ? ramp('#c9a46a', CLOTH) : M.leather);
      if (!back) belt.rect(Math.round(side ? px + 2.4 : px - 1), Math.round(py - 3.8), 2, 2, M.trimLine);
      // head
      face(F, sk, M, v, p);
      if (s.beard && !back) {
        const B = F.layer(11, HEAD);
        const [hx, hy] = sk.head;
        const long = s.beard === 'long';
        if (side) B.poly([[hx - 1, hy + 4], [hx + 9, hy + 6.5], [hx + 7, hy + (long ? 16 : 12)], [hx + 1, hy + (long ? 13 : 10)]], M.beard);
        else B.poly([[hx - 8, hy + 4], [hx + 8, hy + 4], [hx + 6, hy + 10], [hx + 1, hy + (long ? 17 : 12.5)], [hx - 1, hy + (long ? 17 : 12.5)], [hx - 6, hy + 10]], M.beard);
        B.clear((x, y) => (side ? Math.abs(x - (hx + 6)) < 2 : Math.abs(x - hx) < 2.6) && Math.abs(y - (hy + 8.6)) < 1);
      }
      if (!['hood', 'veil', 'helmet', 'greathelm'].includes(s.head) || back) hair(F, sk, M, s.hairStyle ?? 'short', sw, fl);
      else if (s.head === 'veil' || s.head === 'hood') {
        // fringe under the hood
        const [hx, hy] = sk.head;
        const L = F.layer(12, HEAD);
        if (side) L.poly([[hx - 2, hy - 7], [hx + 9, hy - 6], [hx + 10, hy - 2], [hx + 4, hy - 2], [hx - 2, hy]], M.hair);
        else if (front) L.poly([[hx - 9, hy - 7], [hx + 9, hy - 7], [hx + 9, hy - 2], [hx, hy - 3.5], [hx - 9, hy - 2]], M.hair);
      }
      headwear(F, sk, M, s.head, sw, fl);
      // collar / scarf
      if (s.collar) {
        const C = F.layer(15);
        C.ellipse(nx, ny + 1.4, 6.4, 2.8, s.collar === 'fur' ? M.fur : M.capeLining);
      }
      // near arm + pauldron
      arm(F.layer(back ? -30 : raised(sk) ? 8.6 : 20), sk.armN, M, { sleeve: M.top, fore: s.armor ? M.steel : M.top, hand: 2.4, glove: s.armor ? M.steel : M.skin, cuff: s.sleeveCuff ? M.capeLining : null, bell: s.robeSleeves ? 3.2 : undefined, band: s.armor ? M.trimLine : null });
      if (s.armor) {
        const [ax, ay] = sk.armN[0];
        const pd = F.layer(back ? -29 : 21);
        pd.ellipse(ax, ay + 0.4, big ? 5.4 : 4.6, 3.8, M.steel);
        pd.ellipse(ax, ay + 3.4, big ? 5 : 4.4, 1.1, M.crown);
      }
      prop(F, sk, M, p.weapon ? s.battleProp ?? s.prop : s.prop, p);
    },
  };
  return design;
}

// ---------------------------------------------------------------------------------------------------------------- the cast
export const FOLK = [
  makeFolk({ id: 'elder', name: 'Elder Aldous', skin: '#efc8a8', hair: '#e8e4ec', hairStyle: 'bald', beard: 'long', beard2: true, eye: '#6a7aa0', robe: '#5a4a7a', top: '#5a4a7a', over: '#8a6a3a', overLong: true, trim: '#e8c060', prop: 'cane', old: true, robeSleeves: true, eyes: 'happy' }),
  makeFolk({ id: 'merchant', name: 'Hilda', hair: '#c86a3a', hairStyle: 'bun', eye: '#4a9a6a', top: '#3a7a6a', robe: '#7a4a3a', apron: '#f2e8d4', trim: '#e8c060', prop: 'basket', goods: '#e8a030', collar: 'trim' }),
  makeFolk({ id: 'smith', name: 'Bram', skin: '#d8a07a', hair: '#3a2a22', hairStyle: 'short', beard: 'short', eye: '#8a5a3a', top: '#a05a3a', bottom: '#3a3448', apron: '#5a3a28', build: 'big', prop: 'hammer', mouth: 'flat' }),
  makeFolk({ id: 'innkeeper', name: 'Marta', hair: '#7a3a2a', hairStyle: 'braid', eye: '#4a7ac0', top: '#c84a4a', robe: '#4a3a5a', apron: '#f4ecdc', prop: 'mug', collar: 'trim', trim: '#f0d080' }),
  makeFolk({ id: 'villager_m', name: 'Villager', hair: '#8a5a30', hairStyle: 'messy', eye: '#4a7a4a', top: '#6a8a4a', bottom: '#5a4a3a', over: '#8a6a3a' }),
  makeFolk({ id: 'villager_f', name: 'Villager', hair: '#e8c070', hairStyle: 'long', eye: '#5a8ad0', top: '#d87a8a', robe: '#4a5a8a', apron: '#f2ead8', head: 'circlet', trim: '#f0e0b0' }),
  makeFolk({ id: 'villager_m2', name: 'Villager', skin: '#c88a64', hair: '#2a2228', hairStyle: 'short', eye: '#6a4a3a', top: '#4a6a9a', bottom: '#3a3a48', head: 'cap', hat: '#8a5a3a', trim: '#e0c070' }),
  makeFolk({ id: 'villager_f2', name: 'Villager', hair: '#4a2a3a', hairStyle: 'bun', eye: '#8a4ab0', top: '#e8c060', robe: '#6a3a5a', collar: 'trim', trim: '#ffffff' }),
  makeFolk({ id: 'fisher', name: 'Old Corwin', skin: '#d8a07a', hair: '#c8c8d0', hairStyle: 'short', beard: 'short', eye: '#4a7aa0', top: '#3a5a7a', bottom: '#5a5048', head: 'cap', hat: '#c8a040', trim: '#8a6a3a', prop: 'rod', old: true, boots: '#3a4a3a', bootH: 8 }),
  makeFolk({ id: 'guard', name: 'Town Guard', hair: '#5a3a28', hairStyle: 'short', eye: '#5a6a8a', top: '#3a4a7a', bottom: '#3a3448', armor: true, head: 'helmet', crest: true, cape: '#3a4a7a', capeLining: '#d8b040', prop: 'spear', mouth: 'flat' }),
  makeFolk({ id: 'farmer', name: 'Gareth', skin: '#e0a880', hair: '#b07a3a', hairStyle: 'messy', beard: 'short', eye: '#4a8a4a', top: '#e8dcc0', bottom: '#5a6a3a', over: '#8a7a4a', head: 'cap', hat: '#d8b860', hatBand: '#a04a3a', prop: 'basket', goods: '#e85a3a', build: 'big' }),
  makeFolk({ id: 'priestess', name: 'Sister Ysolde', hair: '#e8c890', hairStyle: 'long', eye: '#4ab0d0', top: '#f4f0ea', robe: '#f4f0ea', over: '#4a8ab0', overLong: true, head: 'veil', veil: '#f8f6f2', trim: '#e8c060', prop: 'book', robeSleeves: true }),
  makeFolk({ id: 'witch', name: 'Morwen', skin: '#e8d0c0', hair: '#2a3a2a', hairStyle: 'long', eye: '#9ad040', top: '#3a4a3a', robe: '#2a3a30', head: 'hood', hood: '#4a6a3a', cape: '#4a6a3a', capeLining: '#a0c040', trim: '#c0e060', prop: 'staff', robeSleeves: true, mouth: 'flat' }),
  makeFolk({ id: 'lodgekeeper', name: 'Brannoc', skin: '#e0b090', hair: '#8a4a2a', hairStyle: 'short', beard: 'long', eye: '#4a6a9a', top: '#7a3a2a', bottom: '#4a4a5a', over: '#a07a4a', head: 'furhat', fur: '#e8dcc4', collar: 'fur', build: 'big', prop: 'lantern', boots: '#4a3428', bootH: 8 }),
  makeFolk({ id: 'child', name: 'Pip', hair: '#d88a3a', hairStyle: 'messy', eye: '#4a9ad0', top: '#4a8a5a', bottom: '#8a6a3a', scale: 0.8, headScale: 0.95, eyes: 'open' }),
  // humanoid foes (battle sheets)
  makeFolk({ id: 'regent_knight', name: 'Regent Knight', hair: '#3a3a4a', eye: '#8ad0ff', top: '#2a3050', bottom: '#23263a', armor: true, steel: '#7a88a8', crown: '#4a5a80', head: 'greathelm', plume: '#4ab0e0', cape: '#2a3a6a', capeLining: '#6ac0e0', trim: '#9ad8f0', crest: true, prop: null, battleProp: 'sword', hero: true, mouth: 'flat' }),
  makeFolk({ id: 'frost_mage', name: 'Frost Mage', skin: '#d8dcec', hair: '#c8d8f0', hairStyle: 'long', eye: '#5ad8ff', top: '#3a4a8a', robe: '#2a3a6a', head: 'hood', hood: '#5a7ab8', cape: '#5a7ab8', capeLining: '#9ae0ff', trim: '#bff0ff', battleProp: 'icestaff', prop: null, robeSleeves: true, hero: true, mouth: 'flat', circle: '#9ae8ff' }),
];

/** The final boss: Malachar, the Frostbound Regent — a tall armoured sorcerer-king with a crown of ice and a rime greatsword. */
export const MALACHAR = makeFolk({
  id: 'malachar',
  name: 'Malachar',
  skin: '#c8ccdc',
  hair: '#1e1e2e',
  hairStyle: 'long',
  eye: '#ff3048',
  lash: '#2a0a14',
  top: '#262036',
  robe: '#1c1828',
  armor: true,
  steel: '#5a5a7a',
  crown: '#7ac8f0',
  head: 'darkcrown',
  gemColor: '#ff3048',
  cape: '#3a1630',
  capeLining: '#8a1a3a',
  capeLong: true,
  trim: '#9ae0ff',
  crest: true,
  collar: 'fur',
  fur: '#d8e0f0',
  battleProp: 'icesword',
  prop: 'icesword',
  boots: '#2a2438',
  build: 'big',
  robeShort: true,
  hero: true,
  scale: 1.3,
  headScale: 0.8,
  mouth: 'flat',
  eyes: 'focus',
  circle: '#ff5a78',
});
