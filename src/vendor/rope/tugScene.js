// COPIED from the game (app/frontend/src/pages/room/rope/tugScene.js) by scripts/sync-rope.sh: edit it there, then sync.
/*
 * The rope scene of Tug of War rooms and of every 1v1 match (docs/tug-of-war-plan.md §3.3), pure SVG, driven imperatively by
 * RopeScene.jsx (two a side) and pages/game/duel/DuelStage.jsx (one a side). (Tuned in a sandbox, deleted 2026-12-07: see docs/tug-of-war-plan.md §9.)
 *
 * Upper body: a picture per team + skin (assets/tug/*.webp, made from FLUX art; the script is in
 * git history), swung around the fists so the hands never leave
 * the rope; one picture instead of 568 traced paths a frame keeps the A54 smooth.
 * Hips, legs (two-bone IK), sneakers and the rope are drawn in code to match the art.
 * Each puller can wear a player's round sticker above the cap (setPlayers).
 *
 *   const tug = createTug(svgElement, { travel, backGap, auto: false, game: true });
 *   tug.setPosition(v)   // -1 = blue (Team Teal, left) wins, 0 = middle, 1 = pink wins
 *   tug.jump(v)          // the same with no travel (reduced motion)
 *   tug.nudge(team)      // a lock-in's yank toward that team, easing back
 *   tug.strain(on)       // while a round runs: the rope wanders around its place, tighter as the round goes on
 *   tug.heave(team, amt) // a reveal: the rope holds taut, trembling, then lurches toward the round's winner
 *   tug.setPlayers({ blue: [front, back], pink: [front, back] })  // { name, avatarUrl, holo, look } | null
 *     a player's `look` dresses their puller (Puller.setLook; docs/pullers-plan.md)
 *   tug.finish(team)    // the match's end: a longer hold, then the loser is dragged over, pitching forward
 *   tug.setSpeed(x), tug.destroy()
 *
 * The defaults draw the team scene. For a 1v1 (DuelStage):
 *   opts.cast    who pulls (DUEL: one a side); a puller's `shirt` overrides its side's colour
 *   opts.seesaw  how hard the rope strains while the clock runs, always left, right, left…
 *                (share of the travel it reaches; unset = the rooms' small random wander)
 *   opts.tagR    the avatar sticker's radius (art px, default 110)
 *   a player's `holo` gives their sticker the KWIZ+ foil band
 */
import blueBrown from './tug/blue-brown.webp';
import blueLight from './tug/blue-light.webp';
import pinkDeep from './tug/pink-deep.webp';
import pinkTan from './tug/pink-tan.webp';

const BODIES = { 'blue-brown': blueBrown, 'blue-light': blueLight, 'pink-deep': pinkDeep, 'pink-tan': pinkTan };

const NS = 'http://www.w3.org/2000/svg';
export const HOLD = 0.25; // s: a reveal's hold before the heave snaps
const el = (tag, attrs, parent) => {
  const e = document.createElementNS(NS, tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  if (parent) parent.appendChild(e);
  return e;
};
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const f = (n) => (Math.round(n * 10) / 10).toString();
const DEG = 180 / Math.PI;

/* ---------------- the art, in its 1024 px coordinates ---------------- */
const FIST = [720, 408];
const FOOT_BOTTOM = 962;
// (the body's cut at the shirt hem is baked into the pictures)
// Legs as drawn (hip, knee, ankle) set the rest pose; lengths are fixed per leg
const LEGS = {
  back: { hip: [392, 628], ankle: [365, 888], thigh: 170, shin: 162, reach: [-1, 1], lift: 0.85, far: true },
  front: { hip: [462, 612], ankle: [660, 890], thigh: 176, shin: 166, reach: [-0.55, 0.15], lift: 0.6, far: false },
};
const LEG_R = { hip: 47, knee: 39, hem: 35 };
const OUTLINE_W = 9;

/* ---------------- looks ---------------- */
const INK = '#151722';
const DENIM = {
  near: { base: '#27344d', shade: '#1d2137', light: '#3c5179', stitch: '#56698f' },
  far: { base: '#212b41', shade: '#181b2b', light: '#33476b', stitch: '#46587d' },
};
// The trousers read CSS variables (--jn0..3 near leg, --jf0..3 far leg) so a puller's look can
// recolour them (setLook); unset, they're the denim above
const jeans = (far) => {
  const d = far ? DENIM.far : DENIM.near, k = far ? 'jf' : 'jn';
  return { base: `var(--${k}0,${d.base})`, shade: `var(--${k}1,${d.shade})`, light: `var(--${k}2,${d.light})`, stitch: `var(--${k}3,${d.stitch})` };
};
const SHIRTS = {
  blue: {},
  pink: { '--s0': '#ec4d7c', '--s1': '#f06d95', '--s2': '#c23c64', '--s3': '#a8335a', '--s4': '#c84a72' },
};
const SKINS = {
  light: {},
  tan: { '--k0': '#e0ab82', '--k1': '#d49c74', '--k2': '#b0734f', '--k3': '#9a6244' },
  brown: { '--k0': '#c58d66', '--k1': '#b47c56', '--k2': '#8f5a3c', '--k3': '#7a4a30' },
  deep: { '--k0': '#9a6440', '--k1': '#8c5836', '--k2': '#6c3f26', '--k3': '#5c341f' },
};
// back pullers first so the front ones overlap them
const CAST = [
  { team: 'blue', skin: 'brown', gap: 160, rate: 0.85, stride: 1.15, heave: 1.2, lean: 0.6 },
  { team: 'blue', skin: 'light', gap: 42, rate: 1.05, stride: 1, heave: 1, lean: 0 },
  { team: 'pink', skin: 'deep', gap: 160, rate: 0.95, stride: 0.9, heave: 0.8, lean: 0.5 },
  { team: 'pink', skin: 'tan', gap: 42, rate: 1.2, stride: 0.95, heave: 1.3, lean: 0 },
];

// One a side, for a 1v1 match: `blue` is only the left side's name here, you wear pink as in Game.jsx
export const DUEL = [
  { team: 'blue', shirt: 'pink', skin: 'tan', gap: 50, rate: 0.79, stride: 1, heave: 1, lean: 0 },
  { team: 'pink', shirt: 'blue', skin: 'brown', gap: 50, rate: 0.9, stride: 0.95, heave: 1.1, lean: 0 },
];
const shirtOf = (c) => c.shirt ?? c.team;

// the drawn body's box in the art (the body cut's bounds): x y w h
const BODY_BOX = [180, 60, 578, 552];
const XLINK = 'http://www.w3.org/1999/xlink';
// href and the older xlink:href, for phone browsers that only read the old one
const setHref = (node, url) => { node.setAttribute('href', url); node.setAttributeNS(XLINK, 'xlink:href', url); };

/* ---------------- scene ---------------- */
const SCALE = 0.205, ROPE_Y = 240, CX = 400;
let TRAVEL = 110; // set per scene by createTug(svg, { travel })
const GROUND = ROPE_Y + (FOOT_BOTTOM - FIST[1]) * SCALE;
const TEAMS = { blue: { dir: 1 }, pink: { dir: -1 } };
const ROPE = { out: '#1d2137', fill: '#c98a64', strand: '#9a5e3e', hi: '#e8b38f' };

/* ---------------- geometry ---------------- */
function ik(ax, ay, bx, by, l1, l2, bend) {
  let dx = bx - ax, dy = by - ay, d = Math.hypot(dx, dy) || 0.001;
  const max = l1 + l2 - 0.01;
  let ex = bx, ey = by;
  if (d > max) { ex = ax + (dx / d) * max; ey = ay + (dy / d) * max; d = max; }
  const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  const mx = ax + (dx / d) * a, my = ay + (dy / d) * a;
  return { kx: mx + (-dy / d) * h * bend, ky: my + (dx / d) * h * bend, ex, ey };
}
function capsule(x1, y1, r1, x2, y2, r2) {
  const dx = x2 - x1, dy = y2 - y1, d = Math.hypot(dx, dy);
  if (d <= Math.abs(r1 - r2) + 0.01) {
    const [cx, cy, r] = r1 > r2 ? [x1, y1, r1] : [x2, y2, r2];
    return `M${f(cx - r)} ${f(cy)}a${f(r)} ${f(r)} 0 1 0 ${f(2 * r)} 0a${f(r)} ${f(r)} 0 1 0 ${f(-2 * r)} 0Z`;
  }
  const base = Math.atan2(dy, dx), a = Math.acos((r1 - r2) / d);
  const P = (cx, cy, r, t) => `${f(cx + r * Math.cos(t))} ${f(cy + r * Math.sin(t))}`;
  const endLarge = 2 * a > Math.PI ? 1 : 0, startLarge = endLarge ? 0 : 1;
  return `M${P(x1, y1, r1, base + a)}L${P(x2, y2, r2, base + a)}A${f(r2)} ${f(r2)} 0 ${endLarge} 0 ${P(x2, y2, r2, base - a)}` +
    `L${P(x1, y1, r1, base - a)}A${f(r1)} ${f(r1)} 0 ${startLarge} 0 ${P(x1, y1, r1, base + a)}Z`;
}
const rotAbout = (p, c, ang) => {
  const s = Math.sin(ang), co = Math.cos(ang), x = p[0] - c[0], y = p[1] - c[1];
  return [c[0] + x * co - y * s, c[1] + x * s + y * co];
};
// offset a polyline sideways; side > 0 = the leg's front (the facing direction)
const offsetLine = (pts, dists) => pts.map((p, i) => {
  const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
  const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
  return [p[0] + (dy / l) * dists[i], p[1] - (dx / l) * dists[i]];
});
// a smooth line through hip, knee and ankle
const smooth = (a, k, b, ta = 0.15) => {
  const m1 = [lerp(a[0], k[0], 1 - ta), lerp(a[1], k[1], 1 - ta)], m2 = [lerp(k[0], b[0], ta), lerp(k[1], b[1], ta)];
  return `M${f(a[0])} ${f(a[1])}L${f(m1[0])} ${f(m1[1])}Q${f(k[0])} ${f(k[1])} ${f(m2[0])} ${f(m2[1])}L${f(b[0])} ${f(b[1])}`;
};

let uid = 0;

/* ---------------- a code-drawn jeans leg ---------------- */
function Leg(parent, L) {
  const c = jeans(L.far);
  this.L = L;
  this.g = el('g', {}, parent);
  this.shoe = null; // set by the puller
  const id = `tug-leg${++uid}`;
  this.clip = el('path', {}, el('clipPath', { id }, parent));
  this.outline = el('path', { fill: INK, stroke: INK, 'stroke-width': OUTLINE_W * 2, 'stroke-linejoin': 'round' }, this.g);
  this.base = el('path', { fill: c.base }, this.g);
  const inner = el('g', { 'clip-path': `url(#${id})` }, this.g);
  this.shade = el('path', { fill: c.shade }, inner);
  this.light = el('path', { fill: 'none', stroke: c.light, opacity: 0.75, 'stroke-width': 6, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, inner);
  this.stitch = el('path', { fill: 'none', stroke: c.stitch, 'stroke-width': 2.6, 'stroke-dasharray': '7 6', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, inner);
  this.crease = el('path', { fill: 'none', stroke: INK, 'stroke-width': 4.5, 'stroke-linecap': 'round' }, inner);
  this.hem = el('g', {}, this.g);
  // a rolled hem that flares a little where it falls over the shoe
  const r = LEG_R.hem;
  el('path', {
    d: `M${-r - 3} -14H${r + 3}L${r + 9} 9Q${r + 11} 17 ${r + 3} 17H${-r - 3}Q${-r - 11} 17 ${-r - 9} 9Z`,
    fill: c.base, stroke: INK, 'stroke-width': OUTLINE_W, 'stroke-linejoin': 'round',
  }, this.hem);
  el('path', { d: `M${-r - 1} -3H${r + 1}`, stroke: c.shade, 'stroke-width': 5, 'stroke-linecap': 'round' }, this.hem);
  el('path', { d: `M${-r + 2} 7H${r - 6}`, stroke: c.stitch, 'stroke-width': 2.4, 'stroke-dasharray': '6 5' }, this.hem);
}
Leg.prototype.draw = function (hip, knee, foot) {
  const R = LEG_R;
  // the jeans stop a little above the ankle so the sneaker shows under the hem
  const sl = Math.hypot(foot[0] - knee[0], foot[1] - knee[1]) || 1;
  const ankle = [foot[0] - ((foot[0] - knee[0]) / sl) * 30, foot[1] - ((foot[1] - knee[1]) / sl) * 30];
  const shape = capsule(hip[0], hip[1], R.hip, knee[0], knee[1], R.knee) + capsule(knee[0], knee[1], R.knee, ankle[0], ankle[1], R.hem);
  this.outline.setAttribute('d', shape);
  this.base.setAttribute('d', shape);
  this.clip.setAttribute('d', shape);
  const pts = [hip, knee, ankle];
  // the back half of the leg in shadow, a light band down the front, the outer seam stitched
  const back = offsetLine(pts, [-R.hip * 0.55, -R.knee * 0.55, -R.hem * 0.55]);
  this.shade.setAttribute('d', capsule(back[0][0], back[0][1], R.hip * 0.7, back[1][0], back[1][1], R.knee * 0.7) +
    capsule(back[1][0], back[1][1], R.knee * 0.7, back[2][0], back[2][1], R.hem * 0.7));
  const front = offsetLine(pts, [R.hip * 0.62, R.knee * 0.62, R.hem * 0.6]);
  this.light.setAttribute('d', smooth(front[0], front[1], front[2]));
  const seam = offsetLine(pts, [R.hip * 0.18, R.knee * 0.15, R.hem * 0.1]);
  this.stitch.setAttribute('d', smooth(seam[0], seam[1], seam[2]));
  // creases behind the knee, deeper the more it bends
  const t1 = Math.atan2(knee[1] - hip[1], knee[0] - hip[0]), t2 = Math.atan2(ankle[1] - knee[1], ankle[0] - knee[0]);
  let bend = t2 - t1; while (bend > Math.PI) bend -= 2 * Math.PI; while (bend < -Math.PI) bend += 2 * Math.PI;
  const depth = clamp(Math.abs(bend) / 1.2, 0, 1);
  const bx = -Math.sin((t1 + t2) / 2), by = Math.cos((t1 + t2) / 2); // towards the back of the knee
  const side = bend > 0 ? -1 : 1;
  const cx = knee[0] + side * bx * R.knee * 0.55, cy = knee[1] + side * by * R.knee * 0.55;
  const ux = Math.cos((t1 + t2) / 2), uy = Math.sin((t1 + t2) / 2);
  const l = 10 + 14 * depth;
  this.crease.setAttribute('d',
    `M${f(cx - ux * l)} ${f(cy - uy * l)}Q${f(cx + side * bx * 6)} ${f(cy + side * by * 6)} ${f(cx + ux * l)} ${f(cy + uy * l)}` +
    `M${f(cx - ux * l * 0.6 - side * bx * 12)} ${f(cy - uy * l * 0.6 - side * by * 12)}Q${f(cx - side * bx * 6)} ${f(cy - side * by * 6)} ${f(cx + ux * l * 0.6 - side * bx * 12)} ${f(cy + uy * l * 0.6 - side * by * 12)}`);
  this.crease.setAttribute('opacity', f(0.25 + 0.6 * depth));
  // the hem sits on the shoe collar and hangs closer to level than the shin, as jeans drape
  const hx = foot[0] - ((foot[0] - knee[0]) / sl) * 6, hy = foot[1] - ((foot[1] - knee[1]) / sl) * 6;
  this.hem.setAttribute('transform', `translate(${f(hx)} ${f(hy)}) rotate(${f((t2 * DEG - 90) * 0.4)})`);
};

/* ---------------- a canvas sneaker ---------------- */
// Drawn around the ankle point (0,0), toe towards +x, sole bottom 73 below: the art's
// low-top sneaker (white upper, grey heel shade, outlined sole with a stripe, toe cap,
// crossed laces). The jeans hem overlaps its collar.
const SHOE = {
  upper: 'M-40 61C-49 45-47 27-33 20Q-8 14 16 17L24 12Q35 12 39 21C62 29 92 35 112 43C128 49 133 57 127 61Z',
  sole: 'M-44 53H128Q139 53 139 63Q139 73 128 73H-44Q-55 73-55 63Q-55 53-44 53Z',
  heelShade: 'M-40 61C-49 45-47 27-33 20L-20 18C-31 30-33 46-27 61Z',
  lowerShade: 'M-40 61L-38 50C10 54 70 52 118 47C126 51 129 57 127 61Z',
};
function makeShoe(parent, far) {
  const g = el('g', {}, parent);
  const white = far ? '#dcdee3' : '#f7f7f5', grey = far ? '#c5c8cf' : '#e2e3e5', line = far ? '#aeb2bb' : '#c3c6ce';
  const sole = far ? '#bfc3cb' : '#d6d9df', soleLine = far ? '#9ca2ad' : '#b0b6c1';
  // a sliver of ankle between the hem and the collar, in the puller's skin tone
  el('path', { d: capsule(0, -8, 15, 3, 24, 14), fill: `var(--k${far ? 2 : 1})`, stroke: INK, 'stroke-width': 5 }, g);
  for (const d of [SHOE.upper, SHOE.sole]) el('path', { d, fill: INK, stroke: INK, 'stroke-width': OUTLINE_W * 2, 'stroke-linejoin': 'round' }, g);
  el('path', { d: SHOE.sole, fill: sole }, g);
  el('path', { d: 'M-50 65H134', stroke: soleLine, 'stroke-width': 4, 'stroke-linecap': 'round' }, g);
  el('path', { d: SHOE.upper, fill: white }, g);
  el('path', { d: SHOE.lowerShade, fill: grey }, g);
  el('path', { d: 'M-41 58H125', stroke: INK, 'stroke-width': 5.5, 'stroke-linecap': 'round' }, g);
  el('path', { d: SHOE.heelShade, fill: grey }, g);
  el('path', { d: 'M-30 25Q-8 20 14 22', fill: 'none', stroke: line, 'stroke-width': 3.5, 'stroke-linecap': 'round' }, g); // inside of the collar
  el('path', { d: 'M38 28C62 36 90 42 110 49', fill: 'none', stroke: line, 'stroke-width': 3, 'stroke-dasharray': '6 5' }, g);
  el('path', { d: 'M97 40Q90 49 97 58', fill: 'none', stroke: INK, 'stroke-width': 5, 'stroke-linecap': 'round' }, g);
  el('path', { d: 'M-43 35Q-49 30-45 24', fill: 'none', stroke: INK, 'stroke-width': 4.5, 'stroke-linecap': 'round' }, g); // heel tab
  const laces = [];
  for (let i = 0; i < 4; i++) {
    const x = 40 + i * 14, y = 21 + i * 4.8;
    laces.push(`M${f(x)} ${f(y - 7)}l11 12M${f(x + 11)} ${f(y - 7)}l-11 12`);
  }
  el('path', { d: laces.join(''), fill: 'none', stroke: INK, 'stroke-width': 4.8, 'stroke-linecap': 'round' }, g);
  el('path', { d: 'M98 53Q128 52 136 59', fill: 'none', stroke: INK, 'stroke-width': 4, 'stroke-linecap': 'round' }, g); // toe bumper
  return g;
}

/* ---------------- one puller ---------------- */
/* ---------------- player stickers ----------------
 * The game's round avatar sticker (components/sd Avatar): photo in an ink ring with a
 * band in the team colour, or the player's initial on a colour. It floats above the
 * puller's cap and rides the body's sway; the character itself is untouched.
 * Sizes are in art px (x SCALE = scene px): R 110 is a ~45 px sticker in the 800 px scene. */
// changeLook: the change starts `at` of the way through a face's slide; in place it takes `quick`
// ms; a flip opens again in `open` s. A walk (two teammates trading places) takes `walk` ms.
const CHANGE = { at: 0.6, quick: 220, open: 0.2, walk: 700, hop: 34 };
const ease = (u) => (u < 0.5 ? 2 * u * u : 1 - (-2 * u + 2) ** 2 / 2); // a sliding face's ease
const TAG = { head: [318, 91], R: 110, lift: 26, ink: 16, band: 12 };
const FOIL = ['#FF4D8D', '#FFE14D', '#3DDC84', '#2EC4D6', '#8B5CF6', '#FF4D8D'];
const TEAM_FILL = { blue: '#09a7a2', pink: '#ec4d7c' };
const AVATAR_FILLS = ['#FF4D8D', '#2EC4D6', '#8B5CF6', '#22A85E', '#F5A524', '#E8453C', '#3D7BF5'];
const avatarFill = (name = '') => {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  return AVATAR_FILLS[h % AVATAR_FILLS.length];
};
let tagSeq = 0;
function Sticker(parent, shirt, dir) {
  const { R, ink, band } = TAG;
  const r = R - ink / 2 - band; // the photo's radius, inside the band
  const id = `tug-tag${++tagSeq}`;
  this.g = el('g', { opacity: 0 }, parent);
  this.pop = el('g', {}, this.g); // scaled when a new face takes the cap
  const face = el('g', { transform: `scale(${dir} 1)` }, this.pop); // undo the team's mirroring
  this.key = null;
  this.timer = null;
  el('circle', { cx: 14, cy: 14, r: R, fill: INK }, face);        // hard offset shadow
  // KWIZ+ players get the foil in the band's place (components/sd Avatar's holo frame)
  const foil = el('linearGradient', { id: `${id}-foil`, x1: 0, y1: 0, x2: 1, y2: 1 }, face);
  FOIL.forEach((c, i) => el('stop', { offset: i / (FOIL.length - 1), 'stop-color': c }, foil));
  this.bandFill = TEAM_FILL[shirt];
  this.band = el('circle', { r: R, fill: this.bandFill, stroke: INK, 'stroke-width': ink }, face);
  this.foil = `url(#${id}-foil)`;
  el('circle', { r }, el('clipPath', { id }, face));
  this.fill = el('circle', { r, stroke: INK, 'stroke-width': 7 }, face);
  this.initial = el('text', {
    y: r * 0.36, 'text-anchor': 'middle', 'font-family': "'Lilita One', system-ui, sans-serif",
    'font-size': r * 1.05, fill: INK,
  }, face);
  this.img = el('image', { x: -r, y: -r, width: 2 * r, height: 2 * r, preserveAspectRatio: 'xMidYMid slice', 'clip-path': `url(#${id})` }, face);
  el('circle', { r, fill: 'none', stroke: INK, 'stroke-width': 7 }, face);
  this.img.addEventListener('error', () => this.img.setAttribute('display', 'none')); // falls back to the initial
}
// opts.pop: a new face pops onto the cap, opts.delay ms later (TugStage: on the reveal's hit)
Sticker.prototype.set = function (player, { pop = false, delay = 0 } = {}) {
  const key = player ? `${player.name ?? ''}|${player.avatarUrl ?? ''}|${player.holo ? 1 : 0}` : null;
  if (key === this.key) return;
  this.player = player;
  const was = this.key;
  this.key = key;
  clearTimeout(this.timer);
  const apply = () => {
    if (!player) { this.g.setAttribute('opacity', 0); return; }
    const name = player.name || '';
    this.fill.setAttribute('fill', avatarFill(name));
    this.band.setAttribute('fill', player.holo ? this.foil : this.bandFill);
    this.initial.textContent = name.slice(0, 1).toUpperCase();
    if (player.avatarUrl) { setHref(this.img, player.avatarUrl); this.img.removeAttribute('display'); }
    else this.img.setAttribute('display', 'none');
    this.g.setAttribute('opacity', 1);
    if (pop && was !== null && typeof this.pop.animate === 'function') {
      this.pop.animate(
        [{ transform: 'scale(.2) rotate(-12deg)' }, { transform: 'scale(1.3) rotate(5deg)', offset: 0.55 }, { transform: 'scale(1) rotate(0)' }],
        { duration: 420, easing: 'ease-out' });
    }
  };
  if (pop && delay > 0) this.timer = setTimeout(apply, delay); else apply();
};

function Puller(layer, c, scene) {
  this.c = c;
  this.scene = scene;
  this.dir = TEAMS[c.team].dir;
  this.phase = Math.random();
  this.style = Object.entries({ ...SHIRTS[shirtOf(c)], ...SKINS[c.skin] }).map(([k, v]) => `${k}:${v}`).join(';');
  this.g = el('g', { style: this.style }, layer);
  this.shadow = el('ellipse', { cx: 520, cy: FOOT_BOTTOM - 2, rx: 290, ry: 16, fill: 'rgba(29,33,55,.14)' }, this.g);
  // The upper body is a picture drawn ahead of time (assets/tug):
  // the phone moves it around instead of redrawing 568 traced paths every frame.
  const art = () => el('image', { preserveAspectRatio: 'none' }, this.g);
  // far leg, near leg, hips, then the body over the top of it all
  this.legs = {};
  for (const key of ['back', 'front']) {
    const shoe = makeShoe(this.g, LEGS[key].far);
    const leg = new Leg(this.g, LEGS[key]);
    leg.shoe = shoe;
    leg.wasLifted = false;
    this.legs[key] = leg;
  }
  this.hips = el('path', { fill: jeans(false).shade }, this.g);
  this.seat = el('path', { fill: 'none', stroke: INK, 'stroke-width': OUTLINE_W, 'stroke-linecap': 'round' }, this.g);
  this.pocket = el('path', { fill: 'none', stroke: jeans(false).stitch, 'stroke-width': 2.6, 'stroke-dasharray': '6 5', 'stroke-linecap': 'round' }, this.g);
  this.body = art('body');
  // a character change (changeLook): the new one fades in over the old (next), or the puller
  // turns like a card (flip, -1..1: closing, then opening); shift/hop: walking past a teammate
  this.next = art('next');
  this.next.setAttribute('display', 'none');
  this.swap = null;
  this.flip = null;
  this.shift = 0;
  this.hop = 0;
  this.tag = new Sticker(this.g, shirtOf(c), this.dir);
  this.look = undefined;
  this.setLook(null);
}

/**
 * Dress this puller (docs/pullers-plan.md): look = { href, box: [x, y, w, h], vars: { '--jn0': … } }
 * from the player's chosen puller, or null for the slot's own picture (its side's colour + skin).
 */
const lookKey = (look) => (look ? `${look.href}|${look.box ?? ''}|${JSON.stringify(look.vars ?? {})}` : null);
const placeImage = (img, look, c) => {
  const [x, y, width, height] = look?.box ?? BODY_BOX;
  for (const [k, v] of Object.entries({ x, y, width, height })) img.setAttribute(k, v);
  setHref(img, look?.href ?? BODIES[`${shirtOf(c)}-${c.skin}`]);
};
Puller.prototype.setLook = function (look) {
  if (this.swap) { this.swap = null; this.next.setAttribute('display', 'none'); }
  const key = lookKey(look);
  if (key === this.look) return;
  this.look = key;
  placeImage(this.body, look, this.c);
  const vars = Object.entries(look?.vars ?? {}).map(([k, v]) => `${k}:${v}`).join(';');
  this.g.setAttribute('style', vars ? `${this.style};${vars}` : this.style);
};

/**
 * A new player takes this puller while their face slides in (a team room), on the face's own clock
 * (ms, stepped in the same frame as its flight), finishing as it lands:
 *   'fade': from CHANGE.at of the way the new character fades in over the old one;
 *   'flip': from CHANGE.at the puller turns edge-on like a card, and turns back as the new one.
 * slide false (a face popping up or squeezing away in place): the same, quicker.
 */
Puller.prototype.changeLook = function (look, ms, slide = false, kind = 'fade') {
  if (lookKey(look) === this.look) { this.setLook(look); return; }
  this.swap = { look, t: 0, ms: slide ? ms : CHANGE.quick, at: slide ? CHANGE.at : 0, kind };
  if (kind === 'fade') {
    placeImage(this.next, look, this.c);
    this.next.setAttribute('opacity', 0);
    this.next.removeAttribute('display');
  }
  this.stepSwap(0);
};
Puller.prototype.stepSwap = function (dt) {
  const sw = this.swap;
  sw.t += dt * 1000;
  const u = Math.min(1, sw.t / sw.ms), k = clamp((u - sw.at) / (1 - sw.at), 0, 1);
  if (sw.kind === 'fade') this.next.setAttribute('opacity', f(k * k * (3 - 2 * k)));
  else this.flip = -k; // closing
  if (u < 1) return;
  this.setLook(sw.look);
  if (sw.kind === 'flip') this.flip = 0; // opening (pose)
};

// art coordinates -> scene coordinates (for dust)
Puller.prototype.toScene = function (p) {
  return [this.fistX + this.dir * SCALE * (p[0] - FIST[0]), (this.fistY ?? ROPE_Y) + SCALE * (p[1] - FIST[1])];
};

Puller.prototype.pose = function (fistX, dt, team) {
  const c = this.c;
  this.fistX = fistX;
  this.phase = (this.phase + dt * team.rate * c.rate) % 1;
  const ph = this.phase;

  // the body swings around the fists: negative = leaning further back (hips drop)
  const theta = (-team.lean - c.lean + c.heave * 1.6 * Math.sin(ph * Math.PI * 4)) / DEG;
  // Pitched forward (finish), the hips rise past what the legs can reach: the hands go down with
  // the rope instead, so the feet stay on the ground. drop is in art px.
  this.drop = 0;
  if (theta > 0.08) {
    for (const { L } of Object.values(this.legs)) this.drop = Math.max(this.drop, L.ankle[1] - rotAbout(L.hip, FIST, theta)[1] - (L.thigh + L.shin) * 0.97);
  }
  this.fistY = ROPE_Y + this.drop * SCALE;
  this.shadow.setAttribute('cy', f(FOOT_BOTTOM - 2 - this.drop));
  let turn = ''; // a flip: edge-on about the middle of the body
  if (this.flip != null) {
    let sx;
    if (this.flip <= 0) sx = 1 - (-this.flip) ** 2; // closing (stepSwap)
    else sx = Math.sin(Math.min(1, this.flip / CHANGE.open) * Math.PI / 2) * (1 + 0.08 * Math.sin(Math.min(1, this.flip / CHANGE.open) * Math.PI)); // opening, a touch past
    if (this.flip >= 0) { this.flip += dt; if (this.flip >= CHANGE.open) this.flip = null; }
    turn = ` translate(430 0) scale(${f(Math.max(0.02, sx))} 1) translate(-430 0)`;
  }
  this.g.setAttribute('transform', `translate(${f(fistX)} ${f(this.fistY - this.hop * SCALE)}) scale(${f(this.dir * SCALE)} ${SCALE}) translate(${-FIST[0]} ${-FIST[1]})${turn}`);
  this.body.setAttribute('transform', `rotate(${f(theta * DEG)} ${FIST[0]} ${FIST[1]})`);
  if (this.swap) this.next.setAttribute('transform', `rotate(${f(theta * DEG)} ${FIST[0]} ${FIST[1]})`);
  const head = rotAbout(TAG.head, FIST, theta); // above the cap, staying upright
  this.tag.g.setAttribute('transform', `translate(${f(head[0])} ${f(head[1] - TAG.R - TAG.lift)})`);
  this.tagAt = this.toScene([head[0], head[1] - TAG.R - TAG.lift]); // for a face sliding between pullers

  const hipPts = {};
  for (const [key, leg] of Object.entries(this.legs)) {
    const L = leg.L;
    const q = (ph + (key === 'back' ? 0.5 : 0)) % 1;
    let s, lift;
    if (q < 0.6) { s = -1 + (2 * q) / 0.6; lift = 0; } // planted: slides as the body backs off
    else { const u = (q - 0.6) / 0.4; s = 1 - 2 * u; lift = Math.sin(u * Math.PI) * team.lift * L.lift; } // stepping
    const [lo, hi] = L.reach;
    const dx = (lo + (hi - lo) * (s + 1) / 2) * team.stride * c.stride;
    const hip = rotAbout(L.hip, FIST, theta);
    hipPts[key] = hip;
    // feet follow the hips sideways: leaning deeper drops the hips instead of folding the legs
    const k = ik(hip[0], hip[1], L.ankle[0] + (hip[0] - L.hip[0]) + dx, L.ankle[1] - this.drop - lift, L.thigh, L.shin, -1);
    leg.draw(hip, [k.kx, k.ky], [k.ex, k.ey]);
    leg.shoe.setAttribute('transform', `translate(${f(k.ex)} ${f(k.ey)}) rotate(${f(-lift * 0.3)})`);
    // a puff of dust where a foot lands
    if (leg.wasLifted && lift === 0) this.scene.dust(this.toScene([k.ex + 40, FOOT_BOTTOM]), team.lift / 40);
    leg.wasLifted = lift > 0;
  }

  // hips: from under the shirt hem round the seat, joining both thigh tops
  const hb = hipPts.back, hf = hipPts.front;
  const hem = [rotAbout([322, 600], FIST, theta), rotAbout([484, 566], FIST, theta)];
  this.hips.setAttribute('d',
    `M${f(hem[0][0])} ${f(hem[0][1] - 10)}L${f(hem[1][0])} ${f(hem[1][1] - 10)}` +
    `Q${f(hf[0] + 46)} ${f(hf[1] - 18)} ${f(hf[0] + 40)} ${f(hf[1] + 8)}` +
    `L${f(hb[0])} ${f(hb[1] + 30)}` +
    `Q${f(hb[0] - 46)} ${f(hb[1] + 26)} ${f(hb[0] - 50)} ${f(hb[1] - 4)}` +
    `Q${f(hem[0][0] - 4)} ${f(hem[0][1] + 4)} ${f(hem[0][0])} ${f(hem[0][1] - 10)}Z`);
  this.seat.setAttribute('d', `M${f(hem[0][0])} ${f(hem[0][1] - 6)}Q${f(hem[0][0] - 4)} ${f(hem[0][1] + 4)} ${f(hb[0] - 50)} ${f(hb[1] - 4)}`);
  this.pocket.setAttribute('d', `M${f(hb[0] - 34)} ${f(hb[1] - 18)}Q${f(hb[0] - 30)} ${f(hb[1] + 6)} ${f(hb[0] - 6)} ${f(hb[1] + 10)}`);
};

// opts.travel: how far the rope's centre can move from the middle (scene px, default 110)
// opts.backGap: the back puller's distance behind the front one's fists (default 160)
// opts.auto: wander on its own (default true); opts.game: no winner of its own, no banner
export function createTug(svg, opts = {}) {
  TRAVEL = opts.travel ?? 110;
  TAG.R = opts.tagR ?? 110;
  const cast = opts.cast ?? CAST;
  const bg = el('g', {}, svg);
  el('line', { x1: CX, y1: 165, x2: CX, y2: GROUND + 6, stroke: '#a3acbd', 'stroke-width': 1.6, 'stroke-dasharray': '5 6' }, bg);
  for (const s of [-1, 1]) el('line', { x1: CX + s * TRAVEL, y1: GROUND - 4, x2: CX + s * TRAVEL, y2: GROUND + 6, stroke: '#c8cfdb', 'stroke-width': 1.6 }, bg);

  const ropeLayer = el('g', {}, svg);
  const fx = el('g', {}, svg);
  const bodies = el('g', {}, svg);
  const ui = el('g', {}, svg);

  // The rope is one line: left end on the ground -> left back puller's fists -> across ->
  // right back puller's fists -> right end. Behind each back puller it carries on at hand
  // height, sags to the ground under its own weight, lies there in a loose coil and ends
  // frayed. Twist: slanted strand marks laid along the line, sliding as the rope moves.
  const ropeOut = el('path', { fill: 'none', stroke: ROPE.out, 'stroke-width': 6.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, ropeLayer);
  const ropeBase = el('path', { fill: 'none', stroke: ROPE.fill, 'stroke-width': 4.4, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, ropeLayer);
  const ropeStrands = el('path', { fill: 'none', stroke: ROPE.strand, 'stroke-width': 1.25, 'stroke-linecap': 'round' }, ropeLayer);
  const ropeShine = el('path', { fill: 'none', stroke: ROPE.hi, 'stroke-width': 0.8, 'stroke-linecap': 'round', opacity: 0.8 }, ropeLayer);
  const frays = [0, 1].map(() => el('path', { fill: 'none', stroke: ROPE.strand, 'stroke-width': 1.1, 'stroke-linecap': 'round' }, ropeLayer));
  // the tail, in "behind the fists" units: x grows away from the middle, y is absolute
  const G = GROUND - 2.4;
  const TAIL = [
    [[0, ROPE_Y], [40, ROPE_Y + 0.3], [80, ROPE_Y + 0.8], [104, ROPE_Y + 1.8]],
    [[104, ROPE_Y + 1.8], [126, ROPE_Y + 3.5], [148, G - 52], [152, G - 8]],
    [[152, G - 8], [153, G - 1], [160, G], [178, G]],
    [[178, G], [200, G], [207, G - 9], [193, G - 12]],
    [[193, G - 12], [177, G - 14], [168, G - 4], [187, G - 1]],
    [[187, G - 1], [201, G + 0.5], [213, G], [224, G - 2]],
  ];
  const bez = (seg, t) => {
    const u = 1 - t, [p0, p1, p2, p3] = seg;
    return [0, 1].map((i) => u * u * u * p0[i] + 3 * u * u * t * p1[i] + 3 * u * t * t * p2[i] + t * t * t * p3[i]);
  };
  const tailPoints = (fistX, dir, drop = 0) => {
    const out = [];
    TAIL.forEach((seg, i) => { for (let k = i ? 1 : 0; k <= 14; k++) { const [x, y] = bez(seg, k / 14); out.push([fistX - dir * x, Math.min(G, y + drop * Math.max(0, 1 - x / 150))]); } });
    return out;
  };
  const frayPath = (pts) => {
    const [a, b] = [pts[pts.length - 2], pts[pts.length - 1]];
    const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, tx = dx / l, ty = dy / l;
    return [-0.5, 0, 0.5].map((k) => `M${f(b[0])} ${f(b[1])}l${f((tx * 4 - ty * k * 3))} ${f((ty * 4 + tx * k * 3))}`).join('');
  };
  function drawRope(lFist, rFist, slide, lDrop, rDrop) {
    const left = tailPoints(lFist, 1, lDrop).reverse(), right = tailPoints(rFist, -1, rDrop);
    const pts = [...left, ...right];
    const d = 'M' + pts.map((p) => `${f(p[0])} ${f(p[1])}`).join('L');
    ropeOut.setAttribute('d', d);
    ropeBase.setAttribute('d', d);
    // strands every STEP along the line, slanted across it
    const STEP = 3.4;
    let strands = '', shine = '', acc = ((slide % STEP) + STEP) % STEP;
    for (let i = 1; i < pts.length; i++) {
      const [ax, ay] = pts[i - 1], [bx, by] = pts[i];
      const segLen = Math.hypot(bx - ax, by - ay);
      if (!segLen) continue;
      const tx = (bx - ax) / segLen, ty = (by - ay) / segLen, nx = -ty, ny = tx;
      let s0 = acc;
      while (s0 <= segLen) {
        const px = ax + tx * s0, py = ay + ty * s0;
        strands += `M${f(px + nx * 1.9 - tx * 1.2)} ${f(py + ny * 1.9 - ty * 1.2)}L${f(px - nx * 1.9 + tx * 1.2)} ${f(py - ny * 1.9 + ty * 1.2)}`;
        shine += `M${f(px - nx * 1.1 + tx * 1.6)} ${f(py - ny * 1.1 + ty * 1.6)}l${f(tx * 0.9)} ${f(ty * 0.9)}`;
        s0 += STEP;
      }
      acc = s0 - segLen;
    }
    ropeStrands.setAttribute('d', strands);
    ropeShine.setAttribute('d', shine);
    frays[0].setAttribute('d', frayPath(left.slice(0, 2).reverse()));
    frays[1].setAttribute('d', frayPath(right.slice(-2)));
  }

  const marker = el('g', {}, ropeLayer);
  // the centre: a ribbon tied round the rope, two notched tails hanging that swing as it moves
  const RIBBON = '#3DDC84';
  const tails = [-1, 1].map((s) => {
    const g = el('g', {}, marker);
    el('path', { d: `M${2.6 * s} 1.5L${9.5 * s} 22L${6 * s} 18.8L${3.4 * s} 24L${-1.2 * s} 3Z`, fill: RIBBON, stroke: ROPE.out, 'stroke-width': 1.4, 'stroke-linejoin': 'round' }, g);
    return g;
  });
  el('ellipse', { cx: 0, cy: ROPE_Y, rx: 4.2, ry: 5.4, fill: RIBBON, stroke: ROPE.out, 'stroke-width': 1.5 }, marker);
  el('path', { d: `M-1.6 ${ROPE_Y - 3.4}Q0 ${ROPE_Y} -1.6 ${ROPE_Y + 3.4}`, fill: 'none', stroke: ROPE.out, 'stroke-width': 0.9, 'stroke-linecap': 'round', opacity: 0.6 }, marker);
  let tailSwing = 0, tailClock = 0;

  const banner = el('text', {
    x: CX, y: 190, 'text-anchor': 'middle', 'font-family': 'system-ui, sans-serif', 'font-size': 30, 'font-weight': 900,
    fill: ROPE.out, stroke: '#fff', 'stroke-width': 6, 'paint-order': 'stroke', opacity: 0,
  }, ui);

  // dust puffs where feet land
  const puffs = [];
  const scene = {
    dust([x, y], strength) {
      const n = 3;
      for (let i = 0; i < n; i++) {
        const e = el('circle', { cx: f(x), cy: f(y), r: 1, fill: '#d5dae3' }, fx);
        puffs.push({ e, x, y, vx: (i - 1) * (6 + 6 * Math.random()), vy: -4 - 4 * Math.random(), t: 0, life: 0.45 + 0.2 * Math.random(), r: 2.2 + 1.6 * strength });
      }
    },
  };
  const stepPuffs = (dt) => {
    for (let i = puffs.length - 1; i >= 0; i--) {
      const p = puffs[i];
      p.t += dt;
      const k = p.t / p.life;
      if (k >= 1) { p.e.remove(); puffs.splice(i, 1); continue; }
      p.e.setAttribute('cx', f(p.x + p.vx * p.t));
      p.e.setAttribute('cy', f(p.y + p.vy * p.t));
      p.e.setAttribute('r', f(p.r * (0.6 + k)));
      p.e.setAttribute('opacity', f(0.75 * (1 - k)));
    }
  };

  const pullers = cast.map((c) => new Puller(bodies, c.gap > 100 && opts.backGap ? { ...c, gap: opts.backGap } : c, scene));
  const backOf = Object.fromEntries(['blue', 'pink'].map((t) => [t, pullers.filter((p) => p.c.team === t).reduce((a, b) => (b.c.gap > a.c.gap ? b : a))]));
  // Faces moving between pullers fly here, over everyone (setPlayers with slide)
  const flyLayer = el('g', {}, svg);
  // two teammates trading places walk past each other, faces on (setPlayers)
  let walks = [];
  function stepWalks(dt, finish = false) {
    walks = walks.filter((w) => {
      w.t = finish ? CHANGE.walk : w.t + dt * 1000;
      const u = Math.min(1, w.t / CHANGE.walk), e = ease(u), d = w.back.c.gap - w.front.c.gap;
      w.front.shift = d * e; // back he goes, behind
      w.back.shift = -d * e; // up she comes, in front, with a little hop
      w.back.hop = Math.sin(Math.PI * u) * CHANGE.hop;
      if (u < 1) return true;
      // in each other's places: hand over the players and put the pullers back where they belong
      for (const [p, pl] of [[w.front, w.toFront], [w.back, w.toBack]]) { p.setLook(pl?.look ?? null); p.tag.set(pl); p.shift = 0; p.hop = 0; }
      [w.front.phase, w.back.phase] = [w.back.phase, w.front.phase];
      w.mark ? w.parent.insertBefore(w.back.g, w.mark) : w.parent.appendChild(w.back.g);
      return false;
    });
  }
  let changeKind = opts.change ?? 'walk';

  let flights = [], slideTimer = null;
  // fl: a sticker flying from one spot to another (arc: how high it hops), or squeezing away in
  // place (scale [1, 0])
  function fly(team, player, from, to, ms, done, { arc = 34, scale = null } = {}) {
    const dir = TEAMS[team].dir;
    const wrap = el('g', {}, flyLayer);
    const st = new Sticker(wrap, shirtOf(cast.find((c) => c.team === team)), dir);
    st.set(player);
    flights.push({ wrap, dir, from, to, t: 0, ms, done, arc, scale });
  }
  function stepFlights(dt) {
    flights = flights.filter((fl) => {
      fl.t += dt * 1000;
      const u = Math.min(1, fl.t / fl.ms), e = ease(u);
      const [ax, ay] = fl.from(), [bx, by] = fl.to();
      const x = ax + (bx - ax) * e, y = ay + (by - ay) * e - Math.sin(Math.PI * e) * fl.arc;
      const k = fl.scale ? fl.scale[0] + (fl.scale[1] - fl.scale[0]) * (u * u) : 1;
      fl.wrap.setAttribute('transform', `translate(${f(x)} ${f(y)}) scale(${f(fl.dir * SCALE * k)} ${f(SCALE * k)})`);
      if (u < 1) return true;
      fl.wrap.remove();
      fl.done?.();
      return false;
    });
  }

  const effort = { blue: { lean: 0, stride: 26, rate: 1, lift: 34 }, pink: { lean: 0, stride: 26, rate: 1, lift: 34 } };
  const LIMIT = 1.1; // finish() pulls a little past the mark
  let pos = 0, target = 0, vel = 0, auto = opts.auto ?? true, speed = 1, last = null, stopped = false;
  // game mode: the rope aims at home (the score) + wander (the round's strain) + kick (lock-ins)
  let home = 0, wander = 0, wanderTo = 0, wanderTimer = 0, kick = 0, straining = false;
  let seesawSide = Math.random() < 0.5 ? -1 : 1;
  let strainT = 0; // seconds the round's clock has run: the strain builds with it
  // a reveal's heave: a hold (the rope frozen taut, trembling) for HOLD s, then in fast, out slow.
  // surgeT counts from -HOLD; the snap starts at 0 (TugStage times the pull sound to it)
  let surge = 0, surgeAmp = 0, surgeT = 9, held = 0, trembleT = 0;
  let ending = null; // { team, t }: finish()
  let winner = null, winTimer = 0, autoTimer = 0;

  const api = {
    onWin: null,
    pull(team, amount = 0.15) {
      if (winner) return;
      target = clamp(target + (team === 'blue' ? -amount : amount), -1, 1);
    },
    setPosition(v) { home = target = clamp(v, -1, 1); },
    setAuto(on) { auto = !!on; },
    setSpeed(s) { speed = clamp(s, 0, 4); },
    reset() { pos = target = vel = 0; winner = null; banner.setAttribute('opacity', 0); },
    // the match is over: a longer hold, then the rope runs to the winner's end
    finish(team) { ending = { team, t: -HOLD * 2 }; held = pos; vel = 0; kick = 0; wander = wanderTo = 0; },
    jump(v) { ending = null; home = pos = target = clamp(v, -1, 1); vel = 0; wander = wanderTo = kick = 0; },
    // a lock-in: a yank toward that team (stacking with any still easing off), then back
    nudge(team, amount = 0.2) {
      kick = clamp(kick + (team === 'blue' ? -amount : amount), -0.32, 0.32);
    },
    // the round's clock is running: the rope strains back and forth; off, it settles on home
    strain(on) { straining = !!on; strainT = 0; if (!straining) wanderTo = 0; },
    // amount: 0.25 for a close round up to 0.6 for a whitewash (TugStage scales it by the margin)
    heave(team, amount = 0.45) {
      surgeAmp = team === 'blue' ? -amount : amount; surgeT = -HOLD; kick = 0;
      held = pos; vel *= 0.2; wander = wanderTo = 0;
    },
    destroy() { stopped = true; clearTimeout(slideTimer); for (const p of pullers) clearTimeout(p.tag.timer); svg.replaceChildren(); },
    get position() { return pos; },
    // players: { blue: [front, back], pink: [front, back] }, each { name, avatarUrl } or null
    // opts: { pop, delay } for a new face taking a cap (Sticker.set)
    // opts.slide: a face that changes puller slides along to its new one; a face leaving the
    // rope squeezes away where it was and the new one grows in its place. opts.delay ms later.
    setChange(kind) { changeKind = kind; }, // 'walk' | 'fade' | 'flip' (docs/pullers-plan.md)
    setPlayers(players = {}, opts = {}) {
      const want = (p) => (players[p.c.team] || [])[p.c.gap < 100 ? 0 : 1] || null;
      stepWalks(0, true); // a walk under way ends where it was going
      // each puller wears its player's look (a chosen puller); sliding, it changes as the face lands
      if (!opts.slide) { for (const p of pullers) { p.setLook(want(p)?.look ?? null); p.tag.set(want(p), opts); } return; }
      const go = () => {
        const keyOf = (pl) => (pl ? `${pl.name ?? ''}|${pl.avatarUrl ?? ''}|${pl.holo ? 1 : 0}` : null);
        const before = pullers.map((p) => ({ p, key: p.tag.key, player: p.tag.player }));
        const after = new Set(pullers.map((p) => keyOf(want(p))));
        const SQUEEZE = 200, SLIDE = 650;
        // two teammates trading places walk past each other with their faces on (changeKind 'walk')
        const walking = new Set();
        for (const t of changeKind === 'walk' ? ['blue', 'pink'] : []) {
          const [front, back] = ['front', 'back'].map((w) => pullers.find((p) => p.c.team === t && (p.c.gap < 100) === (w === 'front')));
          if (!front?.tag.key || !back?.tag.key || front.tag.key === back.tag.key) continue;
          if (keyOf(want(front)) !== back.tag.key || keyOf(want(back)) !== front.tag.key) continue;
          const parent = back.g.parentNode, mark = back.g.nextSibling;
          parent.appendChild(back.g); // the one coming up passes in front
          walks.push({ front, back, toFront: want(front), toBack: want(back), t: 0, parent, mark });
          walking.add(front).add(back);
        }
        for (const p of pullers) {
          if (walking.has(p)) continue;
          const next = want(p), key = keyOf(next);
          if (key === p.tag.key) { p.setLook(next?.look ?? null); continue; }
          const old = before.find((b) => b.p === p);
          const leaving = old.key && !after.has(old.key);
          // the old face squeezes away on its own spot
          if (leaving) fly(p.c.team, old.player, () => p.tagAt, () => p.tagAt, SQUEEZE, null, { arc: 0, scale: [1, 0] });
          const src = before.find((b) => b.key === key && b.p !== p && b.p.c.team === p.c.team);
          p.tag.set(next);
          const kind = changeKind === 'flip' ? 'flip' : 'fade';
          if (!next) { p.changeLook(null, SQUEEZE, false, kind); continue; } // the slot's own puller comes back
          p.tag.g.setAttribute('opacity', 0);
          const show = () => { if (p.tag.key === key) p.tag.g.setAttribute('opacity', 1); };
          if (src) { // straight along, no hop; the character changes on the face's clock as it lands
            fly(p.c.team, next, () => src.p.tagAt, () => p.tagAt, SLIDE, show, { arc: 0 });
            p.changeLook(next.look ?? null, SLIDE, true, kind);
            continue;
          }
          // a new face grows where the old one was
          clearTimeout(p.tag.timer);
          p.tag.timer = setTimeout(() => {
            if (p.tag.key !== key) return;
            p.tag.g.setAttribute('opacity', 1);
            p.changeLook(next.look ?? null, 300, false, kind); // as the face grows
            if (typeof p.tag.pop.animate === 'function') {
              p.tag.pop.animate([{ transform: 'scale(0)' }, { transform: 'scale(1.15)', offset: 0.65 }, { transform: 'scale(1)' }], { duration: 300, easing: 'ease-out' });
            }
          }, leaving ? SQUEEZE : 0);
        }
      };
      clearTimeout(slideTimer);
      if (opts.delay > 0) slideTimer = setTimeout(go, opts.delay); else go();
    },
  };

  function frame(now) {
    if (stopped) return;
    const raw = last == null ? 0 : (now - last) / 1000;
    last = now;
    step(Math.min(0.05, raw) * speed);
    requestAnimationFrame(frame);
  }
  function step(dt) {

    if (auto && !winner) {
      autoTimer -= dt;
      if (autoTimer <= 0) {
        autoTimer = 0.5 + Math.random() * 0.9;
        target = clamp(target + (Math.random() - 0.5) * 0.55, -1, 1);
      }
    }
    if (ending) {
      ending.t += dt;
      trembleT += dt;
      target = ending.t < 0 ? held + Math.sin(trembleT * 70) * 0.016 : ending.team === 'blue' ? -LIMIT : LIMIT;
    } else if (!auto) {
      if (straining) {
        // small and lazy at the start, tighter and quicker as the clock runs down, always well
        // under a lock-in's yank (0.2) so a yank still reads
        strainT += dt;
        const build = Math.min(1, strainT / 12);
        wanderTimer -= dt;
        if (wanderTimer <= 0) {
          wanderTimer = (0.45 + Math.random() * 0.6) * (1 - 0.45 * build);
          if (opts.seesaw) {
            // a 1v1: a heave one way, then the other, harder and quicker as the clock runs down
            seesawSide = -seesawSide;
            wanderTimer = (1.2 + Math.random() * 0.4) * (1 - 0.3 * build);
            wanderTo = seesawSide * opts.seesaw * (0.65 + 0.35 * build) * (0.85 + 0.15 * Math.random());
          } else wanderTo = (Math.random() - 0.5) * 2 * (0.04 + 0.06 * build); // ±0.04 → ±0.1 of the travel
        }
      }
      wander = lerp(wander, wanderTo, Math.min(1, dt * (opts.seesaw ? 4 : 3)));
      kick *= Math.exp(-dt * 2.2); // a yank eases off over about a second
      surgeT += dt;
      if (surgeT < 0) {
        // the hold: the rope frozen where it was, trembling under the strain
        trembleT += dt;
        target = clamp(held + Math.sin(trembleT * 70) * 0.012, -1, 1);
      } else {
        surge = surgeT < 0.22 ? surgeAmp * (surgeT / 0.22) : surgeAmp * Math.exp(-(surgeT - 0.22) * 2.6);
        // a big lead leaves the see-saw room to swing both ways
        target = opts.seesaw && straining
          ? clamp(clamp(home, -0.6, 0.6) + wander + kick + surge, -0.95, 0.95)
          : clamp(home + wander + kick + surge, -1, 1);
      }
    }
    const want = (target - pos) * (surgeT < 0.6 || ending ? 7 : opts.seesaw && straining ? 4 : 2.4); // the heave snaps; the rest drifts
    vel += (want - vel) * Math.min(1, dt * 6);
    pos = clamp(pos + vel * dt, -LIMIT, LIMIT);

    if (!opts.game && !winner && Math.abs(pos) > 0.985) {
      winner = pos < 0 ? 'blue' : 'pink';
      winTimer = 2.6;
      banner.textContent = (winner === 'blue' ? 'Blue' : 'Pink') + ' team wins!';
      banner.setAttribute('fill', winner === 'blue' ? '#09a7a2' : '#ec4d7c');
      banner.setAttribute('opacity', 1);
      if (api.onWin) api.onWin(winner);
    }
    if (winner) {
      winTimer -= dt;
      if (winTimer <= 0) api.reset();
    }

    // pull > 0 means the rope is moving toward pink
    const pull = clamp(vel * 3, -1, 1);
    for (const team of ['blue', 'pink']) {
      const w = team === 'blue' ? -pull : pull; // + = this team is gaining
      const e = effort[team], k = Math.min(1, dt * 5);
      e.lean = lerp(e.lean, 4 * w, k);                     // degrees, further back when winning
      e.stride = lerp(e.stride, 26 + 26 * Math.abs(w), k); // art px
      e.rate = lerp(e.rate, 1 + 1.2 * Math.abs(w), k);
      if (ending && ending.t >= 0) {
        // the loser pitches forward over their feet, then catches it; the winner sits back on the rope
        const lost = ending.team !== team;
        const tip = Math.min(1, ending.t / 0.3) * (1 - 0.35 * clamp((ending.t - 0.6) / 0.5, 0, 1));
        e.lean = lost ? -34 * tip : 7 * Math.min(1, ending.t / 0.25);
      }
      e.lift = lerp(e.lift, 30 + 16 * Math.abs(w), k);
    }

    const ropeCenter = CX + pos * TRAVEL;
    for (const p of pullers) p.pose(ropeCenter - p.dir * (p.c.gap + p.shift), dt, effort[p.c.team]);
    stepPuffs(dt);
    stepFlights(dt);
    for (const p of pullers) if (p.swap) p.stepSwap(dt); // after the flights: a face and its character on one clock
    stepWalks(dt);

    // the rope runs from the hindmost fists (a walking puller can be behind the back one for a moment)
    const hind = Object.fromEntries(['blue', 'pink'].map((t) => [t, walks.length ? pullers.filter((p) => p.c.team === t).reduce((a, b) => (b.c.gap + b.shift > a.c.gap + a.shift ? b : a)) : backOf[t]]));
    const dips = ['blue', 'pink'].map((t) => hind[t].drop * SCALE);
    drawRope(hind.blue.fistX, hind.pink.fistX, pos * TRAVEL, ...dips);
    marker.setAttribute('transform', `translate(${f(ropeCenter)} ${f((dips[0] + dips[1]) / 2)})`);
    // the tails trail behind the rope's motion and sway a little at rest
    tailClock += dt;
    tailSwing = lerp(tailSwing, clamp(-vel * 60, -32, 32), Math.min(1, dt * 6));
    tails.forEach((g, i) => g.setAttribute('transform', `translate(0 ${ROPE_Y}) rotate(${f(tailSwing + Math.sin(tailClock * 2.2 + i * 1.3) * 4)})`));
  }
  // drawn once now, so the scene is never painted empty (a new screen mounting it mid-game)
  api.draw = () => { if (!stopped) step(0); };
  step(0);
  requestAnimationFrame(frame);
  return api;
}
