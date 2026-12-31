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
      glow(all, (c, x, y) => 0.25 + 0.55 * sin(TAU * 0.75 * c.t - Math.hypot(x - 256, y - 235) * 0.05) + 0.5 * c.up),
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
};

/** Lato della rete: 56 caselle da 9 pixel circa, abbastanza fitta per occhi e catene. */
export const GRID = 56, VERTS = (GRID + 1) ** 2;
interface Bound { f: Part['f']; at: { i: number; x: number; y: number; p: number[] }[] }
const bound = new Map<string, Bound[]>();
function bind(type: EnemyType): Bound[] | null {
  const old = bound.get(type); if (old) return old;
  const rig = RIGS[type]; if (!rig) return null;
  const made = rig.map(q => ({ f: q.f, at: Array.from({ length: VERTS }, (_, i) => { const x = i % (GRID + 1) * 512 / GRID, y = Math.floor(i / (GRID + 1)) * 512 / GRID, w = q.at(x, y); return { i, x, y, p: typeof w === 'number' ? [w] : w }; }).filter(v => v.p[0] > 0.004) }));
  bound.set(type, made); return made;
}
export const hasRig = (type: EnemyType): boolean => !!RIGS[type];

/** Riempie `out` con x, y (coordinate dell'immagine) e luce di ogni punto della rete; `keep` salta i punti dove non c'e' niente di disegnato. */
export function rigMesh(type: EnemyType, c: RigClock, out: Float32Array, keep?: Uint8Array): boolean {
  const parts = bind(type); if (!parts) return false;
  for (let i = 0; i < VERTS; i++) { out[i * 3] = i % (GRID + 1) * 512 / GRID; out[i * 3 + 1] = Math.floor(i / (GRID + 1)) * 512 / GRID; out[i * 3 + 2] = 0.12 * c.rage; }
  const o: Out = { x: 0, y: 0, g: 0 };
  for (const q of parts) for (const v of q.at) { if (keep && !keep[v.i]) continue; o.x = o.y = o.g = 0; q.f(o, c, v.x, v.y, v.p); const k = v.i * 3; out[k] += o.x; out[k + 1] += o.y; out[k + 2] += o.g; }
  return true;
}

// --- Collegamento con quello che il boss sta facendo ---
const clocks = new Map<string, RigClock & { last: number }>();
interface Zone { owner?: string; t: number; telegraph: number; harmless?: boolean }
interface Moves { ai?: { pose?: { kind: string; t: number; dur: number } | null; dash?: unknown } }
/** Carica e colpo letti dalle zone di pericolo e dalle pose del boss (solo lettura). */
export function bossSignals(boss: Enemy, state: GameState): { up: number; hit: number } {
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
    else if (pose.kind === 'recoil' || pose.kind === 'squash' || pose.kind === 'swing' || pose.kind === 'lunge') hit = Math.max(hit, 1 - k);
  }
  if (dash) hit = Math.max(hit, 0.6);
  return { up: clamp(up), hit: clamp(hit) };
}
/** Orologio del boss: scorre con il gioco (fermo in pausa), corre un po' di piu' quando e' infuriato e ammorbidisce carica e colpo. */
export function bossClock(boss: Enemy, state: GameState): RigClock {
  let c = clocks.get(boss.id);
  if (!c || state.time < c.last - 0.001) { if (clocks.size > 12) clocks.clear(); c = { t: state.time, up: 0, hit: 0, rage: 0, last: state.time }; clocks.set(boss.id, c); }
  const dt = Math.min(0.1, state.time - c.last); if (dt <= 0) return c;
  const { up, hit } = bossSignals(boss, state), rage = (boss as { enraged?: boolean }).enraged ? 1 : 0;
  c.last = state.time; c.rage += (rage - c.rage) * Math.min(1, dt * 3); c.t += dt * (1 + 0.35 * c.rage + 0.3 * c.up);
  c.hit += (hit - c.hit) * Math.min(1, dt * (hit > c.hit ? 32 : 9)); const load = up * (1 - c.hit); c.up += (load - c.up) * Math.min(1, dt * (load > c.up ? 9 : 16));
  return c;
}
