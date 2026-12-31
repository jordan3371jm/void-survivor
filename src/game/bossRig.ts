// ---------------------------------------------------------------------------
// Boss animati: ogni immagine e' stesa su una rete di punti e le sue parti (braccia, tentacoli, mantelli, occhi,
// bocche) si muovono per conto loro. Qui ci sono solo i movimenti, in coordinate dell'immagine (512x512); il disegno
// sta in bossGl.ts. Niente di tutto questo tocca il gioco: danni, tempi, aree e misura del boss restano gli stessi.
// ---------------------------------------------------------------------------
import type { Enemy, EnemyType, GameState } from './types';

/** t: secondi di animazione; up: quanto sta caricando un colpo (0..1); hit: colpo appena partito (1 che si spegne); rage: sotto meta' vita. */
export interface RigClock { t: number; up: number; hit: number; rage: number }
interface Out { x: number; y: number; g: number }
/** `at` dice quanto un punto appartiene alla parte (piu' eventuali dati del punto), `f` sposta il punto. */
interface Part { at: (x: number, y: number) => number | number[]; f: (o: Out, c: RigClock, x: number, y: number, p: number[]) => void }

const TAU = Math.PI * 2, sin = Math.sin, cos = Math.cos;
const clamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
/** gradino morbido da a verso b (anche con a > b) */
const ss = (a: number, b: number, v: number) => { const k = clamp((v - a) / (b - a)); return k * k * (3 - 2 * k); };
/** onda: n giri ogni 4 secondi */
const s = (c: RigClock, n: number, ph = 0) => sin(TAU * n * c.t / 4 + ph);
const ell = (cx: number, cy: number, rx: number, ry: number, soft = 0.35) => (x: number, y: number) => 1 - ss(1 - soft, 1 + soft, Math.hypot((x - cx) / rx, (y - cy) / ry));
type Pt = [number, number];
/** Arto lungo una spezzata: peso, posizione lungo l'arto (0..1) e direzione perpendicolare. */
const limb = (pts: Pt[], r: number, soft = 10) => {
  const len = pts.slice(1).map((q, i) => Math.hypot(q[0] - pts[i][0], q[1] - pts[i][1])), total = len.reduce((a, b) => a + b, 0);
  return (x: number, y: number): number[] => {
    let best = 1e9, at = 0, nx = 0, ny = 0, run = 0;
    for (let i = 0; i < len.length; i++) {
      const [ax, ay] = pts[i], dx = (pts[i + 1][0] - ax) / len[i], dy = (pts[i + 1][1] - ay) / len[i], k = clamp((x - ax) * dx + (y - ay) * dy, 0, len[i]), d = Math.hypot(x - ax - dx * k, y - ay - dy * k);
      if (d < best) { best = d; at = (run + k) / total; nx = -dy; ny = dx; }
      run += len[i];
    }
    return [1 - ss(r - soft, r + soft, best), at, nx, ny];
  };
};
const turn = (o: Out, w: number, x: number, y: number, px: number, py: number, deg: number) => { const a = deg * Math.PI / 180, c = cos(a) - 1, d = sin(a); o.x += w * (c * (x - px) - d * (y - py)); o.y += w * (d * (x - px) + c * (y - py)); };
const part = (at: Part['at'], f: Part['f']): Part => ({ at, f });
/** Parte che ruota intorno a una giuntura. */
const joint = (at: Part['at'], px: number, py: number, deg: (c: RigClock) => number, glow?: (c: RigClock) => number) => part(at, (o, c, x, y, p) => { turn(o, p[0], x, y, px, py, deg(c)); if (glow) o.g += p[0] * glow(c); });
const glow = (at: Part['at'], g: (c: RigClock, x: number, y: number) => number) => part(at, (o, c, x, y, p) => { o.g += p[0] * g(c, x, y); });
const all = () => 1;
/** Respiro del busto. */
const breath = (at: Part['at'], cx: number, cy: number, k = 0.016) => part(at, (o, c, x, y, p) => { const b = k * s(c, 2) + 0.022 * c.up - 0.015 * c.hit; o.x += p[0] * (x - cx) * b; o.y += p[0] * (y - cy) * b * 0.8; });
/** Chiusura di una palpebra: quasi sempre 0, un attimo a 1; a ogni occhio il suo ritmo. */
const blink = (t: number, k: number) => { const q = (t + k * 1.37) % (3.1 + k * 0.23); return q < 0.24 ? sin(q / 0.24 * Math.PI) : 0; };
const eye = (cx: number, cy: number, rx: number, ry: number, k: number) => part(ell(cx, cy, rx, ry, 0.5), (o, c, _x, y, p) => { const b = blink(c.t, k) * (1 - c.up) - 0.18 * c.up; o.y -= p[0] * (y - cy) * b * 0.85; o.g += p[0] * (0.5 * c.up + 0.3 * c.hit); });
/** Tentacoli a raggiera intorno al corpo: ondeggiano di lato, si raccolgono durante la carica e scattano fuori col colpo. */
const tentacles = (cx: number, cy: number, r0: number, r1: number, amp: number, keep: (x: number, y: number) => number, lobes = 5, pull = 28, push = 22) => part((x, y) => {
  const r = Math.hypot(x - cx, y - cy); if (r <= r0) return 0; const th = Math.atan2(y - cy, x - cx);
  return [clamp((r - r0) / (r1 - r0), 0, 1.12) ** 1.35 * keep(x, y), r, th, cos(th), sin(th)];
}, (o, c, _x, _y, p) => {
  const [w, r, th, ct, st] = p, side = w * amp * (1 + 0.2 * c.rage) * (sin(Math.PI * c.t - r * 0.028 + lobes * th) + 0.35 * sin(Math.PI * 1.5 * c.t - r * 0.02 - 3 * th)), out = w * (-pull * c.up + push * c.hit + 5 * sin(Math.PI * c.t + 2 * th));
  o.x += -st * side + ct * out; o.y += ct * side + st * out;
});

const RIGS: Partial<Record<EnemyType, Part[]>> = {
  // Kraken: tentacoli, testa che pompa, occhio che cerca e pupilla che si stringe
  boss_space_kraken: (() => {
    const head = ell(256, 135, 88, 112, 0.3);
    return [
      tentacles(256, 235, 85, 250, 20, (x, y) => 1 - head(x, y)),
      part(ell(256, 125, 95, 105, 0.5), (o, c, x, y, p) => { o.x += p[0] * (x - 256) * (0.05 * s(c, 2) + 0.1 * c.up - 0.05 * c.hit); o.y += p[0] * (y - 215) * (-0.045 * s(c, 2) - 0.08 * c.up + 0.06 * c.hit); }),
      part(ell(256, 235, 30, 30, 0.5), (o, c, _x, _y, p) => { o.x += p[0] * 7 * s(c, 1); o.y += p[0] * 3 * s(c, 2); }),
      part(ell(256, 235, 15, 24, 0.5), (o, c, x, _y, p) => { o.x += p[0] * (x - 256) * (-0.05 + 0.3 * s(c, 2) - 0.25 * c.up); }),
      glow(all, (c, x, y) => 0.12 + 0.5 * sin(TAU * 0.75 * c.t - Math.hypot(x - 256, y - 235) * 0.05) + 0.5 * c.up),
    ];
  })(),
  // Signore degli Abissi: ali che battono, tentacoli del volto, sguardo che si accende
  boss_cthulhu: (() => {
    const head = ell(256, 165, 82, 105, 0.3);
    const wingL = limb([[168, 172], [128, 120], [60, 175]], 62, 26), wingR = limb([[344, 172], [384, 120], [452, 175]], 62, 26);
    const tipL = limb([[48, 185], [10, 272]], 30, 24), tipR = limb([[464, 185], [503, 280]], 30, 24);
    const wing = (x: number, y: number) => Math.max(Math.max(wingL(x, y)[0], wingR(x, y)[0]) * ss(290, 200, y), tipL(x, y)[0], tipR(x, y)[0]) * (1 - head(x, y));
    const flap = (c: RigClock) => 4.5 * s(c, 2) + 8 * c.up - 8 * c.hit;
    return [
      tentacles(256, 245, 88, 250, 17, (x, y) => (1 - head(x, y)) * (1 - wing(x, y))),
      joint((x, y) => (x < 256 ? wing(x, y) * clamp((190 - x) / 110) : 0), 170, 175, flap),
      joint((x, y) => (x > 256 ? wing(x, y) * clamp((x - 322) / 110) : 0), 342, 175, c => -flap(c)),
      part(head, (o, c, x, y, p) => { turn(o, p[0], x, y, 256, 260, 1.6 * s(c, 1)); o.y += p[0] * (2 * s(c, 2) - 4 * c.up + 7 * c.hit); }),
      part(ell(256, 300, 70, 70, 0.5), (o, c, x, _y, p) => { o.x += p[0] * (4 * sin(TAU * 0.5 * c.t + x * 0.06) + (x - 256) * (0.12 * c.up - 0.08 * c.hit)); }),
      glow(all, (c, _x, y) => 0.12 + 0.3 * sin(TAU * 0.5 * c.t - y * 0.018) + 0.55 * c.up),
      glow(ell(228, 222, 20, 14, 0.5), c => 0.4 * s(c, 3) + 0.8 * c.up), glow(ell(285, 222, 20, 14, 0.5), c => 0.4 * s(c, 3) + 0.8 * c.up),
    ];
  })(),
  // Orrore Cosmico: tentacoli, decine di occhi che sbattono ognuno per conto suo, bocca che si apre
  boss_cosmic_horror: [
    tentacles(256, 250, 135, 255, 17, all),
    part((x, y) => { const r = Math.hypot(x - 256, y - 250), th = Math.atan2(y - 250, x - 256); return [ss(112, 66, r), r, cos(th), sin(th), th]; }, (o, c, _x, _y, p) => { const k = p[0] * p[1] * (0.06 * s(c, 2) + 0.24 * c.up - 0.2 * c.hit + 0.05 * c.hit * sin(c.t * 40)) + p[0] * 2 * sin(6 * p[4] + TAU * 0.75 * c.t); o.x += p[2] * k; o.y += p[3] * k; }),
    breath(ell(256, 250, 170, 170, 0.4), 256, 250, 0.018),
    eye(262, 140, 30, 20, 0), eye(205, 163, 22, 18, 2), eye(163, 178, 15, 18, 5), eye(330, 178, 22, 24, 3), eye(368, 222, 15, 26, 7), eye(347, 268, 14, 18, 1), eye(350, 306, 17, 19, 8), eye(163, 315, 13, 17, 4), eye(163, 272, 13, 17, 9), eye(170, 218, 14, 17, 6),
    eye(217, 126, 15, 13, 10), eye(312, 343, 15, 13, 11), eye(235, 390, 11, 17, 12), eye(295, 171, 14, 12, 13), eye(202, 345, 13, 12, 14), eye(275, 338, 13, 11, 15),
    glow(all, (c, x, y) => 0.05 + 0.22 * sin(TAU * 0.5 * c.t - Math.hypot(x - 256, y - 250) * 0.03) + 0.35 * c.up),
  ],
  // Regina dell'Alveare: falci che colpiscono, coda che scorre, cresta e mandibola
  boss_xenomorph: (() => {
    const slash = (c: RigClock, d: number, ph: number) => d * (4 * s(c, 2, ph) + 13 * c.up - 15 * c.hit);
    return [
      joint((x, y) => limb([[124, 114], [78, 132], [42, 165], [22, 215]], 27, 14)(x, y)[0], 123, 118, c => slash(c, 1, 0)),
      joint((x, y) => limb([[388, 114], [434, 132], [470, 165], [488, 215]], 27, 14)(x, y)[0], 389, 118, c => slash(c, -1, 0.5)),
      joint((x, y) => limb([[102, 206], [66, 248], [46, 305], [42, 350]], 24)(x, y)[0], 104, 210, c => slash(c, 0.7, 1.2)),
      joint((x, y) => limb([[132, 276], [96, 320], [80, 380], [76, 440]], 25)(x, y)[0], 134, 280, c => slash(c, 0.55, 2)),
      part((x, y) => { const p = limb([[285, 415], [335, 430], [395, 405], [440, 355], [452, 295], [428, 240], [375, 216], [345, 228]], 36, 16)(x, y); p[0] *= sin(Math.PI * clamp(p[1], 0.02, 0.93)) * ss(268, 310, x); return p; }, (o, c, _x, _y, p) => { const k = p[0] * (9 * sin(Math.PI * c.t - p[1] * 6.5) + 9 * c.up - 11 * c.hit); o.x += p[2] * k; o.y += p[3] * k; }),
      part(ell(256, 92, 78, 108, 0.25), (o, c, x, y, p) => { turn(o, p[0], x, y, 256, 200, 2.2 * s(c, 1) + 2 * c.hit * s(c, 8)); o.y += p[0] * (1.5 * s(c, 2) - 4 * c.up + 7 * c.hit); }),
      part(ell(256, 192, 20, 16, 0.6), (o, c, _x, _y, p) => { o.y += p[0] * (1.5 * s(c, 4) + 7 * Math.max(c.up, c.hit)); }),
      joint(ell(214, 300, 30, 45, 0.4), 206, 250, c => 4 * s(c, 2, 1) + 8 * c.up - 6 * c.hit), joint(ell(300, 300, 30, 45, 0.4), 312, 250, c => -4 * s(c, 2, 1.6) - 8 * c.up + 6 * c.hit),
      breath(ell(256, 235, 95, 70, 0.5), 256, 240),
      glow(all, (c, _x, y) => 0.1 + 0.3 * sin(TAU * 0.5 * c.t - y * 0.02) + 0.5 * c.up),
    ];
  })(),
  // Santa corazzato: artiglio, cannone rotante che rincula, barba, stelle del sacco, sole sul petto
  boss_santa: [
    joint((x, y) => limb([[118, 235], [82, 280], [62, 345]], 50, 18)(x, y)[0] * ss(148, 124, x), 130, 215, c => 4 * s(c, 2) + 9 * c.up - 8 * c.hit),
    joint(ell(95, 335, 24, 38, 0.4), 82, 305, c => 4 * s(c, 2, 1) - 9 * c.up + 12 * c.hit),
    part((x, y) => limb([[372, 262], [430, 282], [480, 308]], 46, 12)(x, y)[0] * ss(346, 372, x), (o, c, x, y, p) => { turn(o, p[0], x, y, 350, 235, 3 * s(c, 2, 0.7) - 6 * c.up + 2 * c.hit); const shake = c.hit * sin(c.t * 75) * 3; o.x += p[0] * (-10 * c.hit + shake); o.y += p[0] * (-5 * c.hit - shake * 0.5); }),
    part(ell(252, 140, 50, 66, 0.3), (o, c, x, y, p) => { turn(o, p[0], x, y, 252, 195, 2 * s(c, 1)); o.y += p[0] * (1.6 * s(c, 2) - 3 * c.up + 5 * c.hit); }),
    part(ell(250, 200, 30, 30, 0.6), (o, c, _x, _y, p) => { o.x += p[0] * 4 * s(c, 2, 0.8); o.y += p[0] * 2.5 * s(c, 4); }),
    part((_x, y) => ss(112, 78, y), (o, c, x, y, p) => { o.x += p[0] * (6 * sin(Math.PI * c.t + y * 0.07) + (x - 256) * 0.05 * s(c, 1)); o.y += p[0] * (4 * sin(Math.PI * c.t + x * 0.035) - 7 * c.up); }),
    part(ell(244, 372, 32, 58, 0.45), (o, c, _x, y, p) => { o.x += p[0] * 5 * sin(Math.PI * c.t - y * 0.035); }),
    breath(ell(250, 215, 150, 110, 0.4), 250, 260),
    part(ell(244, 288, 40, 40, 0.5), (o, c, x, y, p) => { const k = 0.06 * s(c, 4) + 0.22 * c.up; o.x += p[0] * (x - 244) * k; o.y += p[0] * (y - 288) * k; o.g += p[0] * (0.3 * s(c, 4) + 0.9 * c.up); }),
    glow(all, (c, x, y) => 0.08 + 0.22 * sin(TAU * 0.75 * c.t + x * 0.03 - y * 0.02) + 0.25 * c.up),
  ],
  // Krampus: torcia che fiammeggia e colpisce, catena che dondola, testa e lingua, mantello
  boss_krampus: (() => {
    const torch = limb([[70, 90], [100, 170], [122, 262]], 56, 26), flame = ell(75, 135, 50, 78, 0.5), head = ell(280, 95, 150, 105, 0.25);
    return [
      joint((x, y) => torch(x, y)[0] * ss(168, 140, x), 150, 215, c => 4.5 * s(c, 2) - 11 * c.up + 13 * c.hit),
      part(flame, (o, c, x, y, p) => { o.x += p[0] * 4 * sin(y * 0.13 + TAU * 2 * c.t); o.y += p[0] * 3 * sin(x * 0.15 + y * 0.08 + TAU * 1.75 * c.t); o.g += p[0] * (0.12 + 0.18 * s(c, 9) + 0.12 * s(c, 14, 1) + 0.4 * c.up); }),
      joint((x, y) => (y > 290 ? ss(422, 448, x) : ss(454, 474, x)) * ss(222, 250, y), 484, 215, c => 5.5 * s(c, 2, 0.8) + 4 * c.up - 6 * c.hit),
      joint((x, y) => limb([[405, 220], [470, 225], [482, 300], [472, 380]], 46, 14)(x, y)[0] * ss(392, 412, x), 385, 190, c => 2 * s(c, 2, 1.2) - 4 * c.up + 6 * c.hit),
      part(head, (o, c, x, y, p) => { turn(o, p[0], x, y, 280, 205, 2.2 * s(c, 2, 0.5) + 3 * (c.up - c.hit)); o.y += p[0] * (-3 * c.up + 6 * c.hit); }),
      part(ell(280, 165, 34, 34, 0.6), (o, c, _x, _y, p) => { o.y += p[0] * (9 * Math.max(c.up, c.hit) + 1.5 * s(c, 4)); }),
      part(ell(268, 190, 22, 34, 0.6), (o, c, _x, _y, p) => { o.x += p[0] * 4 * s(c, 4); }),
      part((x, y) => ss(300, 440, y) * Math.min(1, ss(185, 140, x) + ss(380, 410, x) * (1 - ss(408, 440, x))) + 0.6 * ell(283, 410, 36, 60, 0.5)(x, y), (o, c, x, y, p) => { o.x += p[0] * 6 * sin(Math.PI * c.t - y * 0.03 + x * 0.01); }),
      breath(ell(280, 270, 140, 150, 0.5), 280, 300),
      glow(ell(262, 115, 14, 11, 0.6), c => 0.4 * s(c, 3) + 0.9 * c.up), glow(ell(300, 115, 14, 11, 0.6), c => 0.4 * s(c, 3) + 0.9 * c.up),
      glow(all, c => 0.06 + 0.12 * s(c, 2) + 0.3 * c.up),
    ];
  })(),
  // Titano del Gelo: pugni, sciarpa al vento, mascella, rune
  boss_frost_titan: (() => {
    const fistL = limb([[118, 232], [92, 290], [72, 350]], 60, 22), fistR = limb([[405, 225], [412, 290], [402, 355]], 62, 22);
    const L = (x: number, y: number) => fistL(x, y)[0] * ss(170, 150, x) * ss(402, 372, y), R = (x: number, y: number) => fistR(x, y)[0] * ss(338, 358, x) * ss(414, 384, y), lift = (c: RigClock) => -10 * c.up + 9 * c.hit;
    return [
      part(L, (o, c, x, y, p) => { turn(o, p[0], x, y, 150, 165, 3.6 * s(c, 2) + 4 * c.up - 2 * c.hit); o.y += p[0] * lift(c); }),
      part(R, (o, c, x, y, p) => { turn(o, p[0], x, y, 365, 165, -3.6 * s(c, 2, 0.6) - 4 * c.up + 2 * c.hit); o.y += p[0] * lift(c); }),
      part(ell(245, 90, 62, 82, 0.3), (o, c, x, y, p) => { turn(o, p[0], x, y, 245, 150, 2 * s(c, 2, 0.4)); o.y += p[0] * (1.5 * s(c, 2) - 3 * c.up + 7 * c.hit); }),
      part(ell(238, 130, 34, 16, 0.5), (o, c, _x, _y, p) => { o.y += p[0] * 8 * Math.max(c.up, c.hit); }),
      part((x, y) => limb([[300, 168], [350, 160], [405, 135], [475, 95]], 34, 14)(x, y)[0] * ss(312, 400, x) + limb([[310, 185], [350, 200], [385, 208]], 14, 8)(x, y)[0] * ss(315, 370, x) * 0.6, (o, c, x, _y, p) => { o.x += p[0] * 4 * sin(TAU * 0.75 * c.t - x * 0.04); o.y += p[0] * (x - 300) * 0.085 * sin(TAU * 0.75 * c.t - x * 0.035); }),
      part((x, y) => ell(250, 210, 120, 130, 0.5)(x, y) * (1 - ss(330, 390, y)), (o, c, x, y, p) => { o.x += p[0] * (x - 250) * (0.016 * s(c, 2) + 0.02 * c.up); o.y += p[0] * ((y - 400) * 0.014 * s(c, 2) - 3 * c.up + 5 * c.hit); }),
      glow(all, c => 0.05 + 0.16 * s(c, 2) + 0.4 * c.up), glow(ell(246, 99, 36, 12, 0.6), c => 0.2 * s(c, 3) + 0.6 * c.up),
    ];
  })(),
  // Imperatore del Vuoto: mantello, artigli, corona
  boss_void_emperor: (() => {
    const arm = (m: (x: number) => number) => (x: number, y: number) => limb([[136, 212], [134, 290], [150, 372]], 32, 17)(m(x), y)[0] * ss(200, 226, y), aL = arm(x => x), aR = arm(x => 512 - x);
    const cape = (at: (x: number, y: number) => number, d: number) => part(at, (o, c, x, y, p) => { o.x += p[0] * (4 * sin(Math.PI * c.t + d * x * 0.03) + d * (10 * c.up - 6 * c.hit)); o.y += p[0] * (9 + 7 * c.up + 6 * c.hit) * (1 + 0.2 * c.rage) * sin(Math.PI * c.t + d * x * 0.034 + y * 0.008); });
    return [
      cape((x, y) => ss(130, 20, x) * (1 - aL(x, y)), 1), cape((x, y) => ss(385, 490, x) * (1 - aR(x, y)), -1),
      joint(aL, 140, 195, c => 3 * s(c, 2) + 5 * c.up - 3.5 * c.hit), joint(aR, 372, 195, c => -3 * s(c, 2, 0.5) - 5 * c.up + 3.5 * c.hit),
      part(ell(256, 110, 66, 76, 0.3), (o, c, x, y, p) => { turn(o, p[0], x, y, 256, 175, 1.8 * s(c, 1)); o.y += p[0] * (1.6 * s(c, 2) - 3 * c.up + 6 * c.hit); }),
      part(ell(256, 390, 28, 72, 0.5), (o, c, _x, y, p) => { o.x += p[0] * 6 * sin(Math.PI * c.t - y * 0.04); }),
      breath(ell(256, 220, 130, 120, 0.5), 256, 300),
      glow(all, (c, _x, y) => 0.1 + 0.25 * sin(Math.PI * c.t - y * 0.02) + 0.5 * c.up), glow(ell(256, 141, 28, 9, 0.6), c => 0.4 * s(c, 3) + 0.8 * c.up), glow(ell(256, 75, 42, 40, 0.5), c => 0.25 * s(c, 3)),
    ];
  })(),
  // Divoratore di Galassie: i bracci si avvitano, il bordo ondeggia, il buco si spalanca
  boss_galaxy_devourer: [
    part((x, y) => { const r = Math.hypot(x - 256, y - 252), th = Math.atan2(y - 252, x - 256); return [1, r, cos(th), sin(th), th]; }, (o, c, x, y, p) => {
      const r = p[1], arms = ss(80, 150, r), core = ss(125, 60, r);
      turn(o, arms, x, y, 256, 252, 9 * sin(Math.PI * c.t - r * 0.022) + 16 * c.up * (1 - r / 270) - 9 * c.hit);
      const k = arms * (6 * sin(3 * p[4] - Math.PI * c.t) - 16 * c.up * r / 250 + 14 * c.hit * r / 250) + core * r * (0.05 * s(c, 2) + 0.22 * c.up - 0.14 * c.hit) + ss(40, 70, r) * ss(110, 88, r) * 4 * sin(8 * p[4] + TAU * c.t);
      o.x += p[2] * k; o.y += p[3] * k; o.g += 0.08 + 0.3 * sin(Math.PI * c.t - r * 0.03) + 0.45 * c.up;
    }),
  ],
  // Stella della Distruzione: petali corazzati che si aprono, cannoni che rinculano, nucleo che pulsa
  boss_death_star: [
    part((x, y) => { const r = Math.hypot(x - 256, y - 256), th = Math.atan2(y - 256, x - 256); return [1, r, cos(th), sin(th), th]; }, (o, c, x, y, p) => {
      const r = p[1], a = Math.abs(p[4]), petal = Math.max(ss(0.33, 0.2, Math.abs(a - 1.571)), ss(0.33, 0.2, Math.abs(a - 0.6)), ss(0.33, 0.2, Math.abs(a - 2.54))), far = ss(112, 160, r), q = Math.round(p[4] / 0.785);
      const k = far * (petal * (4 * s(c, 2) + 13 * c.up - 9 * c.hit) + (1 - petal) * (-4 * s(c, 2) - 9 * c.up + 13 * c.hit + 1.5 * s(c, 3, q))) + ss(92, 30, r) * r * (0.05 * s(c, 4) + 0.22 * c.up - 0.1 * c.hit);
      o.x += p[2] * k; o.y += p[3] * k;
      turn(o, ss(30, 56, r) * ss(100, 72, r), x, y, 256, 256, 7 * s(c, 1) + 11 * c.up - 7 * c.hit); turn(o, ss(86, 98, r) * ss(126, 112, r), x, y, 256, 256, -2.5 * s(c, 1) - 3 * c.up);
      o.g += 0.1 + 0.3 * sin(Math.PI * c.t * 1.5 - r * 0.035) + 0.6 * c.up;
    }),
  ],
  // Cubo Assimilatore: coperchio che si solleva, torrette che cercano, cannoni che escono, luci che scorrono
  boss_borg_cube: (() => {
    const lid = (x: number, y: number) => { const edge = x < 246 ? 128 + (x - 20) * 0.52 : 245 - (x - 246) * 0.57; return ss(edge + 12, edge - 12, y); };
    const turret = (cx: number, cy: number, k: number) => joint(ell(cx, cy, 34, 26, 0.4), cx, cy, c => 9 * s(c, 1, k) - 8 * c.up);
    return [
      part((x, y) => [1, lid(x, y), Math.tanh((x - 246) / 14)], (o, c, _x, _y, p) => { o.y -= p[1] * (3 + 3 * s(c, 2) + 11 * c.up - 6 * c.hit); o.y += (1 - p[1]) * (1.5 * s(c, 2) + 3 * c.up); o.x += (1 - p[1]) * p[2] * (1.5 + 1.5 * s(c, 2, 0.6) + 6 * c.up - 3 * c.hit); }),
      turret(245, 168, 0), turret(95, 92, 1.4), turret(398, 96, 2.6),
      part(limb([[285, 55], [350, 25]], 26, 9), (o, c, _x, _y, p) => { const k = p[0] * p[1] * (3 * s(c, 2) + 9 * c.up - 8 * c.hit); o.x += 0.9 * k; o.y -= 0.43 * k; }), part(limb([[330, 85], [400, 52]], 26, 9), (o, c, _x, _y, p) => { const k = p[0] * p[1] * (3 * s(c, 2, 1) + 9 * c.up - 8 * c.hit); o.x += 0.9 * k; o.y -= 0.43 * k; }),
      part(limb([[425, 240], [490, 208]], 26, 9), (o, c, _x, _y, p) => { const k = p[0] * p[1] * (3 * s(c, 2, 2) + 10 * c.up - 10 * c.hit); o.x += 0.9 * k; o.y -= 0.43 * k; }), part(limb([[425, 298], [490, 265]], 26, 9), (o, c, _x, _y, p) => { const k = p[0] * p[1] * (3 * s(c, 2, 3) + 10 * c.up - 10 * c.hit); o.x += 0.9 * k; o.y -= 0.43 * k; }),
      glow(all, (c, x, y) => 0.05 + 0.6 * Math.max(0, sin(TAU * 0.5 * c.t - y * 0.022 + Math.abs(x - 246) * 0.008)) ** 3 + 0.6 * c.up),
    ];
  })(),

  // ---- Mini boss ----
  // Sentinella: eliche che girano (SPINS), bracci che ballano sull'aria, occhio che scruta
  mini_sentinel: [
    ...([[100, 100, 0], [412, 100, 1], [100, 405, 2], [412, 405, 3]] as const).map(([x0, y0, k]) => part(ell(x0, y0, 112, 112, 0.2), (o, c, x, y, p) => {
      const inX = x0 < 256 ? 1 : -1, inY = y0 < 256 ? 1 : -1; o.x += p[0] * (inX * (9 * c.up - 8 * c.hit) + 2 * s(c, 3, k)); o.y += p[0] * (inY * (9 * c.up - 8 * c.hit) + 6 * s(c, 2, k * 1.7)); turn(o, p[0], x, y, x0, y0, 3 * s(c, 2, k));
    })),
    part(ell(256, 256, 34, 34, 0.5), (o, c, x, y, p) => { const k = 0.05 * s(c, 4) + 0.28 * c.up - 0.12 * c.hit; o.x += p[0] * (13 * s(c, 1) * (1 - c.up) + (x - 256) * k); o.y += p[0] * (3 * s(c, 2) + (y - 256) * k); o.g += p[0] * (0.4 * s(c, 4) + 1.1 * c.up); }),
    breath(ell(256, 256, 120, 120, 0.3), 256, 256, 0.012), glow(all, c => 0.1 + 0.2 * s(c, 2) + 0.4 * c.up),
  ],
  // Cacciatore: coda che si inarca e punge, tenaglie che scattano, zampe che camminano
  mini_hunter: (() => {
    const spine = limb([[248, 150], [245, 90], [255, 32], [290, 14], [328, 48]], 34, 12), sting = ell(342, 108, 62, 70, 0.2);
    const tail = (x: number, y: number) => { const p = spine(x, y), w = sting(x, y) * ss(184, 164, y); return w > p[0] ? [w, 1, 0, 0] : p; };
    const claw = (m: (x: number) => number, d: number) => [
      joint((x, y) => limb([[165, 352], [122, 372], [118, 425], [165, 488]], 54, 14)(m(x), y)[0] * Math.max(ss(204, 176, m(x)), ss(392, 422, y)), m(196), 340, c => d * (3.5 * s(c, 2, d) + 9 * c.up - 8 * c.hit)),
      joint((x, y) => ell(186, 440, 22, 40, 0.6)(m(x), y), m(158), 412, c => d * (-4 * s(c, 2, 1) - 10 * c.up + 5 * c.hit)),
    ];
    const legs = (m: (x: number) => number, d: number) => ([[[204, 245], [184, 182], [146, 172], [106, 188]], [[202, 275], [164, 230], [122, 246], [76, 282]], [[202, 312], [160, 276], [124, 302], [108, 336]]] as Pt[][]).map((q, i) => part((x, y) => limb(q, 13, 6)(m(x), y), (o, c, x, y, p) => { turn(o, p[0] * p[1] ** 0.7, x, y, m(q[0][0]), q[0][1], d * (7 * s(c, 4, i * 2.1 + (d > 0 ? 0 : 1)) + (6 - 5 * i) * c.up)); }));
    const L = (x: number) => x, R = (x: number) => 512 - x;
    return [
      part(tail, (o, c, x, y, p) => { turn(o, p[0] * ss(0, 0.9, p[1]), x, y, 248, 150, 5 * s(c, 2) - 10 * c.up + 9 * c.hit); o.g += p[0] * ss(0.7, 1, p[1]) * (0.25 * s(c, 3) + 0.9 * c.up); }),
      ...legs(L, 1), ...legs(R, -1), ...claw(L, 1), ...claw(R, -1),
      breath(ell(256, 240, 60, 110, 0.4), 256, 240, 0.02), part(ell(256, 365, 34, 22, 0.5), (o, c, x, _y, p) => { o.x += p[0] * (x - 256) * (0.12 * s(c, 6) + 0.25 * c.up); }),
      glow(all, (c, _x, y) => 0.05 + 0.25 * sin(Math.PI * c.t - y * 0.025) + 0.4 * c.up),
    ];
  })(),
  // Guardiano: pinne che remano, mantello che pompa, tentacoli che scorrono
  mini_warden: [
    joint((x, y) => ell(168, 98, 42, 62, 0.35)(x, y) * ss(206, 176, x), 200, 105, c => 11 * s(c, 3) + 14 * c.up - 12 * c.hit), joint((x, y) => ell(344, 98, 42, 62, 0.35)(x, y) * ss(306, 336, x), 312, 105, c => -11 * s(c, 3) - 14 * c.up + 12 * c.hit),
    part(ell(256, 105, 72, 105, 0.3), (o, c, x, y, p) => { const k = 0.05 * s(c, 3) + 0.11 * c.up - 0.07 * c.hit; o.x += p[0] * (x - 256) * k; o.y -= p[0] * (y - 200) * k * 0.7; }),
    part((x, y) => [ss(235, 275, y), clamp((y - 250) / 240)], (o, c, x, y, p) => { const t = p[1] ** 1.3; o.x += p[0] * (t * 17 * sin(Math.PI * 1.5 * c.t - y * 0.026) + (x - 256) * (0.05 * s(c, 3, 1) - 0.24 * c.up * p[1] + 0.2 * c.hit * p[1])); o.y += p[0] * ((y - 250) * (-0.1 * c.up + 0.07 * c.hit + 0.02 * s(c, 3)) + 5 * Math.abs(x - 256) / 100 * sin(Math.PI * 1.5 * c.t - Math.abs(x - 256) * 0.05)); }),
    eye(210, 226, 14, 15, 1), eye(300, 226, 14, 15, 1), glow(all, (c, _x, y) => 0.1 + 0.3 * sin(Math.PI * 1.5 * c.t - y * 0.025) + 0.45 * c.up),
  ],
  // Mietitore: otto zampe che camminano, quelle davanti si alzano e colpiscono, addome che pulsa
  mini_reaper: (() => {
    const leg = (q: Pt[], d: number, ph: number, up: number, hit: number, wide = 20) => part(limb(q, wide, 11), (o, c, x, y, p) => { turn(o, p[0] * p[1] ** 0.75, x, y, q[0][0], q[0][1], d * (6 * s(c, 4, ph) + up * c.up + hit * c.hit)); });
    const side = (d: number) => { const m = (q: Pt[]) => q.map(([x, y]) => [d > 0 ? x : 512 - x, y] as Pt); return [
      leg(m([[204, 192], [180, 118], [173, 42], [186, 6]]), d, 0, -11, 10, 26), leg(m([[206, 228], [136, 180], [30, 126]]), d, 2.2, 6, -5, 32), // le due zampe di lato finiscono nello stesso punto: si muovono insieme
     
      leg(m([[206, 260], [128, 276], [70, 332], [28, 402]]), d, 1, -6, 5), leg(m([[216, 282], [152, 330], [124, 420], [140, 506]]), d, 3.3, -5, 5)]; };
    return [...side(1), ...side(-1), part(ell(256, 345, 58, 82, 0.35), (o, c, x, y, p) => { const k = 0.045 * s(c, 2) + 0.12 * c.up - 0.06 * c.hit; o.x += p[0] * (x - 256) * k; o.y += p[0] * ((y - 275) * k * 0.8 + 3 * s(c, 2)); }),
      part(ell(256, 145, 44, 18, 0.5), (o, c, x, _y, p) => { o.x += p[0] * (x - 256) * (0.1 * s(c, 6) + 0.3 * c.up); }), glow(all, c => 0.15 + 0.35 * s(c, 3) + 0.9 * c.up)];
  })(),
  // Schiaccianoci: baionetta che affonda, mascella che batte, passo di marcia, razzi
  mini_nutcracker: [
    joint((x, y) => limb([[196, 228], [172, 285], [122, 368], [62, 470]], 36, 16)(x, y)[0] * ss(192, 226, y), 205, 180, c => 4 * s(c, 2) + 12 * c.up - 4 * c.hit), joint((x, y) => limb([[405, 215], [426, 262], [426, 325]], 38, 17)(x, y)[0] * ss(180, 215, y), 392, 180, c => -3.5 * s(c, 2) - 5 * c.up + 3 * c.hit),
    part(ell(303, 96, 60, 96, 0.22), (o, c, x, y, p) => { turn(o, p[0], x, y, 303, 180, 2.6 * s(c, 2, 0.5)); o.y += p[0] * (1.5 * s(c, 4) - 4 * c.up + 7 * c.hit); }), part(ell(303, 174, 26, 20, 0.7), (o, c, _x, _y, p) => { o.y += p[0] * (6 * Math.max(0, s(c, 4)) ** 3 + 6 * Math.max(c.up, c.hit)); }),
    part((x, y) => limb([[250, 335], [236, 400], [218, 478]], 38, 10)(x, y)[0] * ss(318, 360, y), (o, c, _x, _y, p) => { o.y -= p[0] * 6 * Math.max(0, s(c, 4)); }), part((x, y) => limb([[352, 335], [366, 400], [384, 478]], 38, 10)(x, y)[0] * ss(318, 360, y), (o, c, _x, _y, p) => { o.y -= p[0] * 6 * Math.max(0, -s(c, 4)); }),
    ...[222, 384].map((x0, i) => part((x, y) => ell(x0, 318, 20, 52, 0.4)(x, y) * ss(268, 300, y), (o, c, _x, y, p) => { o.y += p[0] * (y - 272) * (0.16 * s(c, 13, i * 2) + 0.18 * c.up + 0.3 * c.hit); o.g += p[0] * (0.3 * s(c, 11, i) + 0.6 * c.up); })),
    breath(ell(303, 225, 95, 80, 0.4), 303, 260, 0.014), glow(all, c => 0.05 + 0.1 * s(c, 2) + 0.3 * c.up), glow(ell(303, 118, 36, 12, 0.6), c => 0.4 * s(c, 3) + 0.9 * c.up),
  ],
  // Pacco Divoratore: coperchio che si spalanca e morde, lingua che frusta, zampe meccaniche
  mini_gift_mimic: (() => {
    const lid = (x: number, y: number) => { const edge = 196 - (x - 118) * 0.27; return ss(edge + 12, edge - 20, y) * ss(80, 112, x) * ss(420, 385, x); };
    const leg = (q: Pt[], ph: number) => part(limb(q, 28, 9), (o, c, x, y, p) => { turn(o, p[0] * p[1] ** 0.6, x, y, q[0][0], q[0][1], 6 * s(c, 4, ph)); o.y -= p[0] * p[1] * 7 * Math.max(0, s(c, 4, ph + 1.5)); });
    return [
      joint(lid, 116, 196, c => -3 - 3.5 * s(c, 2) - 9 * c.up + 5 * c.hit),
      part(limb([[285, 196], [318, 206], [332, 242], [368, 264], [408, 238], [444, 208]], 25, 15), (o, c, _x, _y, p) => { const k = p[0] * p[1] ** 1.2 * (12 * sin(Math.PI * 1.5 * c.t - p[1] * 5) + 8 * c.up - 14 * c.hit); o.x += p[2] * k; o.y += p[3] * k; }),
      leg([[92, 282], [54, 345], [30, 380], [46, 440]], 0), leg([[172, 300], [152, 360], [144, 420], [162, 496]], 2.1), leg([[428, 296], [460, 350], [482, 385], [462, 450]], 4.2),
      part((x, y) => ss(205, 235, y) * ell(260, 290, 140, 105, 0.3)(x, y), (o, c, x, _y, p) => { o.y += p[0] * (3 * s(c, 2) + 5 * c.up - 4 * c.hit); o.x += p[0] * (x - 260) * (0.02 * s(c, 2) + 0.05 * c.up); }),
      glow(ell(248, 166, 20, 14, 0.6), c => 0.4 * s(c, 3) + 1.1 * c.up), glow(ell(305, 160, 18, 14, 0.6), c => 0.4 * s(c, 3) + 1.1 * c.up), glow(all, (c, x, y) => 0.05 + 0.25 * sin(Math.PI * 1.5 * c.t + x * 0.03 + y * 0.02) + 0.35 * c.up),
    ];
  })(),
  // Albero Oscuro: tronco che ondeggia, rami che si aprono, radici che strisciano, lucine a rincorsa
  mini_dark_tree: [
    part((_x, y) => ss(390, 50, y), (o, c, x, y, p) => { turn(o, p[0], x, y, 256, 370, 3.4 * s(c, 1) + 3 * c.hit * s(c, 9)); o.x += p[0] * (x - 256) * (0.1 * c.up - 0.07 * c.hit); }),
    part((x, y) => [ss(150, 200, y) * ss(372, 340, y), Math.min(1.2, Math.abs(x - 256) / 110)], (o, c, x, y, p) => { const k = p[0] * p[1]; o.y += k * (7 * sin(Math.PI * c.t + y * 0.05 + (x < 256 ? 0 : 1.6)) - 15 * c.up + 11 * c.hit); o.x += k * (x < 256 ? -1 : 1) * (2 * s(c, 2) + 7 * c.up); }),
    part((x, y) => [ss(345, 385, y), clamp((y - 350) / 140)], (o, c, x, y, p) => { o.x += p[0] * (16 * p[1] * sin(Math.PI * 1.5 * c.t - y * 0.04 + x * 0.012) + (x - 256) * (0.05 * s(c, 2) - 0.16 * c.up + 0.16 * c.hit)); o.y += p[0] * (5 * sin(Math.PI * 1.5 * c.t + x * 0.045) - (y - 350) * 0.12 * c.up); }),
    part(ell(258, 65, 44, 46, 0.4), (o, c, x, y, p) => { turn(o, p[0], x, y, 258, 67, 14 * s(c, 1)); const k = 0.08 * s(c, 4) + 0.24 * c.up; o.x += p[0] * (x - 258) * k; o.y += p[0] * (y - 67) * k; o.g += p[0] * (0.3 * s(c, 4) + c.up); }),
    eye(227, 218, 15, 13, 1), eye(300, 266, 16, 13, 4), eye(200, 309, 17, 14, 7), eye(305, 325, 18, 15, 2), eye(340, 316, 13, 12, 9),
    glow((_x, y) => ss(120, 150, y) * ss(350, 330, y), (c, x, y) => 0.15 + 0.75 * sin(Math.PI * 1.5 * c.t * 1.33 - Math.floor(x / 27) * 1.9 - Math.floor(y / 45) * 1.3) + 0.4 * c.up),
  ],
};
export const RIG_TYPES = Object.keys(RIGS) as EnemyType[];
/** Eliche: centro, raggio e verso del braccio che le regge (disegnate in rotazione da bossGl.ts). */
export const SPINS: Partial<Record<EnemyType, [number, number, number, number][]>> = { mini_sentinel: [[100, 100, 85, Math.PI / 4], [412, 100, 85, Math.PI * 0.75], [100, 405, 85, -Math.PI / 4], [412, 405, 85, -Math.PI * 0.75]] };

/** Lato della rete: 56 caselle da 9 pixel circa, abbastanza fitta per occhi e catene. */
export const GRID = 56, VERTS = (GRID + 1) ** 2;
interface Bound { f: Part['f']; at: { i: number; x: number; y: number; p: number[] }[] }
const bound = new Map<string, Bound[]>();
/** `grow`: l'immagine col contorno luminoso e' piu' larga del disegno, ma le giunture restano dove sono. */
const spot = (k: number, grow: number) => k * 512 / GRID * grow - (grow - 1) * 256;
/** Prepara (una volta sola) quanto ogni punto della rete appartiene a ogni parte; `keep` salta i punti dove non c'e' niente di disegnato. */
export function bindRig(type: EnemyType, grow = 1, keep?: Uint8Array): Bound[] | null {
  const key = type + grow, old = bound.get(key); if (old) return old;
  const rig = RIGS[type]; if (!rig) return null;
  const made = rig.map(q => { const at: Bound['at'] = []; for (let i = 0; i < VERTS; i++) { if (keep && !keep[i]) continue; const x = spot(i % (GRID + 1), grow), y = spot(Math.floor(i / (GRID + 1)), grow), w = q.at(x, y), p = typeof w === 'number' ? [w] : w; if (p[0] > 0.004) at.push({ i, x, y, p }); } return { f: q.f, at }; });
  bound.set(key, made); return made;
}
export const hasRig = (type: EnemyType): boolean => !!RIGS[type];

/** Riempie `out` con x, y (coordinate dell'immagine) e luce di ogni punto della rete. */
export function rigMesh(type: EnemyType, c: RigClock, out: Float32Array, keep?: Uint8Array, grow = 1): boolean {
  const parts = bindRig(type, grow, keep); if (!parts) return false;
  for (let i = 0; i < VERTS; i++) { out[i * 3] = spot(i % (GRID + 1), grow); out[i * 3 + 1] = spot(Math.floor(i / (GRID + 1)), grow); out[i * 3 + 2] = 0.12 * c.rage; }
  const o: Out = { x: 0, y: 0, g: 0 };
  for (const q of parts) for (const v of q.at) { o.x = o.y = o.g = 0; q.f(o, c, v.x, v.y, v.p); const k = v.i * 3; out[k] += o.x; out[k + 1] += o.y; out[k + 2] += o.g; }
  return true;
}

// --- Collegamento con quello che il boss sta facendo ---
const clocks = new Map<string, RigClock & { last: number }>();
interface Zone { owner?: string; t: number; telegraph: number; harmless?: boolean }
interface Moves { ai?: { pose?: { kind: string; t: number; dur: number } | null; dash?: unknown } }
/** Carica e colpo letti dalle zone di pericolo e dalle pose del boss (solo lettura). */
export function bossSignals(boss: Enemy, state: GameState): { up: number; hit: number } {
  if ((boss as { dying?: boolean }).dying) return { up: 1, hit: 0 }; // colpito a morte: si contrae finche' non esplode
  let up = 0, hit = 0;
  for (const h of ((state as { bossHazards?: Zone[] }).bossHazards || [])) {
    if (h.owner !== boss.id || h.harmless) continue;
    if (h.t < h.telegraph) { if (h.telegraph > 0.25) up = Math.max(up, h.t / h.telegraph); } else if (h.telegraph > 0.05) hit = Math.max(hit, 1 - (h.t - h.telegraph) / 0.35);
  }
  const { pose, dash } = (boss as unknown as Moves).ai || {};
  if (pose) {
    const k = clamp(pose.t / pose.dur);
    if (pose.kind === 'swell' || pose.kind === 'shake') up = Math.max(up, k);
    else if (pose.kind === 'pulse' || pose.kind === 'stomp') up = Math.max(up, sin(k * Math.PI) * 0.7);
    else if (pose.kind === 'chomp') { const m = Math.abs(sin(k * Math.PI * 4)); up = Math.max(up, m); hit = Math.max(hit, (1 - m) * 0.8); }
    else if (pose.kind === 'recoil' || pose.kind === 'squash' || pose.kind === 'swing' || pose.kind === 'lunge') hit = Math.max(hit, 1 - k);
  }
  if (dash) hit = Math.max(hit, 0.6);
  return { up: clamp(up), hit: clamp(hit) };
}
/** Il corpo del boss mentre esplode: stesso nome del boss vivo, cosi' l'animazione continua da dov'era. */
export function dyingBody(f: { bodyId?: string; enemyType?: EnemyType; x: number; y: number; size: number; color: string }): Enemy {
  return { id: f.bodyId || 'fx', type: f.enemyType, pos: { x: f.x, y: f.y }, radius: f.size, color: f.color, isBoss: true, hp: 1, dying: true } as unknown as Enemy;
}
/** Orologio del boss: scorre con il gioco (fermo in pausa), corre un po' di piu' quando e' infuriato e ammorbidisce carica e colpo. */
export function bossClock(boss: Enemy, state: GameState): RigClock {
  let c = clocks.get(boss.id);
  if (!c || state.time < c.last - 0.001) { if (clocks.size > 12) clocks.clear(); c = { t: state.time, up: 0, hit: 0, rage: 0, last: state.time }; clocks.set(boss.id, c); }
  const dt = Math.min(0.1, state.time - c.last); if (dt <= 0) return c;
  const { up, hit } = bossSignals(boss, state), rage = (boss as { enraged?: boolean }).enraged ? 1 : 0;
  c.last = state.time; c.rage += (rage - c.rage) * Math.min(1, dt * 3); c.t += dt * (1 + 0.35 * c.rage + 0.3 * c.up);
  c.hit += (hit - c.hit) * Math.min(1, dt * (hit > c.hit ? 15 : 8)); const load = up * (1 - c.hit); c.up += (load - c.up) * Math.min(1, dt * (load > c.up ? 9 : 11));
  return c;
}
