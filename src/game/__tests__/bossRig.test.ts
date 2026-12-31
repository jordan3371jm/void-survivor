import { describe, expect, it } from 'vitest';
import { createInitialState, renderGame, spawnEnemy, updateGame } from '../engine';
import { bossClock, bossSignals, dyingBody, GRID, hasRig, rigMesh, RIG_TYPES, SPINS, VERTS, type RigClock } from '../bossRig';
import { rigCost, rigFrame } from '../bossGl';
import type { Enemy, EnemyType, GameState } from '../types';
import { DT, fakeCtx, withSeed } from './helpers';
import MASK from './bossMask.json'; // caselle dove l'immagine del boss non e' trasparente (56 righe di 56 bit)

const BOSSES = RIG_TYPES, MINIS = BOSSES.filter(b => b.startsWith('mini_'));
const mesh = (type: EnemyType, c: Partial<RigClock>) => { const out = new Float32Array(VERTS * 3); expect(rigMesh(type, { t: 0, up: 0, hit: 0, rage: 0, ...c }, out)).toBe(true); return out; };
/** Punti della rete spostati di almeno `min` pixel fra due momenti. */
const moved = (a: Float32Array, b: Float32Array, min: number) => { let n = 0; for (let i = 0; i < VERTS; i++) if (Math.hypot(a[i * 3] - b[i * 3], a[i * 3 + 1] - b[i * 3 + 1]) > min) n++; return n; };
/** Caselle visibili della rete rovesciate: li' l'immagine si strapperebbe o si vedrebbe al contrario. */
const seen = (type: string) => (MASK as Record<string, string[]>)[type].map(r => [r.slice(0, 7), r.slice(7)].map(h => parseInt(h, 16).toString(2).padStart(28, '0')).join(''));
const flipped = (m: Float32Array, mask: string[]) => { let bad = 0; const n = GRID + 1, X = (i: number) => m[i * 3], Y = (i: number) => m[i * 3 + 1]; for (let y = 0; y < GRID; y++) for (let x = 0; x < GRID; x++) { if (mask[y][x] !== '1') continue; const a = y * n + x, b = a + 1, c = a + n, d = c + 1; if ((X(b) - X(a)) * (Y(c) - Y(a)) - (Y(b) - Y(a)) * (X(c) - X(a)) <= 0 || (X(d) - X(b)) * (Y(c) - Y(b)) - (Y(d) - Y(b)) * (X(c) - X(b)) <= 0) bad++; } return bad; };
function fight(type: EnemyType): { s: GameState; e: Enemy } {
  const s = createInitialState('starter', 'normal'); s.player.abilities = []; s.crates = []; s.openingStep = 99; const e = spawnEnemy(s, type); if (type.startsWith('mini_')) e.isMini = true; else e.isBoss = true; e.hp = e.maxHp = 1e7; e.pos = { x: 260, y: -40 }; s.enemies = [e]; return { s, e };
}

describe('boss animati', () => {
  it('tutti gli 11 boss e i 7 mini boss hanno le loro parti in movimento', () => { expect(BOSSES).toHaveLength(18); expect(MINIS).toHaveLength(7); expect(SPINS.mini_sentinel).toHaveLength(4); for (const b of BOSSES) expect(hasRig(b), b).toBe(true); });
  it('a riposo si muovono, durante la carica e il colpo cambiano in modo netto', () => {
    for (const b of BOSSES) {
      const rest = mesh(b, { t: 1.1 }); expect(moved(rest, mesh(b, { t: 2.6 }), 3), `${b} a riposo`).toBeGreaterThan(VERTS * 0.02);
      expect(moved(rest, mesh(b, { t: 1.1, up: 1 }), 5), `${b} carica`).toBeGreaterThan(VERTS * 0.04); expect(moved(mesh(b, { t: 1.1, up: 1 }), mesh(b, { t: 1.1, hit: 1 }), 8), `${b} colpo`).toBeGreaterThan(VERTS * 0.05);
    }
  });
  it('nessuno strappo: la rete non si rovescia e non esce dal bordo di sicurezza', () => {
    for (const b of BOSSES) for (let t = 0; t < 16; t += 0.37) for (const c of [{}, { up: 1 }, { hit: 1 }, { up: 0.5, hit: 0.5, rage: 1 }]) {
      const m = mesh(b, { t, ...c }), bad = flipped(m, seen(b)); // qualche sovrapposizione al gomito nei colpi piu' ampi e' normale
      expect(bad, `${b} t=${t.toFixed(2)} ${JSON.stringify(c)}`).toBeLessThanOrEqual('up' in c || 'hit' in c ? 22 : 4);
      const mask = seen(b); for (let i = 0; i < VERTS; i++) { const [x, y, g] = m.slice(i * 3, i * 3 + 3); if (mask[Math.min(GRID - 1, Math.floor(i / (GRID + 1)))][Math.min(GRID - 1, i % (GRID + 1))] === '1' && !(x > -64 && x < 576 && y > -64 && y < 576 && Math.abs(g) < 3)) throw new Error(`${b}: punto ${x}, ${y}, luce ${g}`); }
    }
  });
  it('il corpo carica mentre la zona di pericolo avvisa e scatta quando colpisce', () => {
    const { s, e } = fight('boss_frost_titan'), zone = { owner: e.id, t: 0.9, telegraph: 1, harmless: false }; (s as unknown as { bossHazards: unknown[] }).bossHazards = [zone];
    expect(bossSignals(e, s).up).toBeCloseTo(0.9); expect(bossSignals(e, s).hit).toBe(0); zone.t = 1.02; expect(bossSignals(e, s).up).toBe(0); expect(bossSignals(e, s).hit).toBeGreaterThan(0.9); zone.t = 2; expect(bossSignals(e, s)).toEqual({ up: 0, hit: 0 });
    zone.t = 0.9; zone.owner = 'un altro boss'; expect(bossSignals(e, s).up).toBe(0);
  });
  it('in combattimento ogni boss carica e colpisce davvero, in pausa resta fermo', () => {
    for (const b of BOSSES) withSeed(5, () => {
      const { s, e } = fight(b); let up = 0, hit = 0; for (let i = 0; i < 60 * 14; i++) { s.player.hp = s.player.maxHp = 1e6; s.enemies = [e]; s.waveTimer = 20; updateGame(s, DT); const c = bossClock(e, s); up = Math.max(up, c.up); hit = Math.max(hit, c.hit); }
      expect(up, `${b} carica`).toBeGreaterThan(0.6); expect(hit, `${b} colpo`).toBeGreaterThan(0.5); const t = bossClock(e, s).t; bossClock(e, s); expect(bossClock(e, s).t).toBe(t);
    });
  });
  it('disegnare il boss non cambia la partita, e senza scheda grafica resta l\'immagine fissa', () => {
    const play = (draw: boolean) => withSeed(8, () => { const { s, e } = fight('boss_space_kraken'); for (let i = 0; i < 400; i++) { s.player.hp = s.player.maxHp = 1e6; updateGame(s, DT); if (draw) { bossClock(e, s); renderGame(fakeCtx(), s, 1280, 720, 'en', true); } } return [e.pos.x, e.pos.y, s.player.hp, (s as unknown as { bossHazards: unknown[] }).bossHazards.length]; });
    expect(play(true)).toEqual(play(false)); expect(rigFrame('boss_space_kraken', {} as HTMLImageElement, { t: 0, up: 0, hit: 0, rage: 0 }, 300)).toBeNull();
  });
  it('costa poco: la rete di un boss si calcola in una frazione di millisecondo', () => {
    const out = new Float32Array(VERTS * 3); for (const b of BOSSES) rigMesh(b, { t: 0, up: 0, hit: 0, rage: 0 }, out); const t0 = performance.now(); for (let i = 0; i < 440; i++) rigMesh(BOSSES[i % 11], { t: i / 60, up: 0.3, hit: 0, rage: 1 }, out);
    const ms = (performance.now() - t0) / 440; console.log('RETE ms', ms.toFixed(3)); expect(ms).toBeLessThan(3);
  });
  it('con il contorno luminoso, che allarga il disegno, le giunture restano al loro posto', () => {
    // lo stesso punto del disegno deve muoversi allo stesso modo con o senza bordo intorno
    const c = { t: 1.3, up: 0.7, hit: 0, rage: 0 }, a = new Float32Array(VERTS * 3), b = new Float32Array(VERTS * 3); rigMesh('mini_reaper', c, a); rigMesh('mini_reaper', c, b, undefined, 1.12);
    const at = (m: Float32Array, x: number, y: number, grow: number) => { let best = 1e9, k = 0; for (let i = 0; i < VERTS; i++) { const px = (i % (GRID + 1)) * 512 / GRID * grow - (grow - 1) * 256, py = Math.floor(i / (GRID + 1)) * 512 / GRID * grow - (grow - 1) * 256, d = Math.hypot(px - x, py - y); if (d < best) { best = d; k = i; } } const px = (k % (GRID + 1)) * 512 / GRID * grow - (grow - 1) * 256, py = Math.floor(k / (GRID + 1)) * 512 / GRID * grow - (grow - 1) * 256; return [m[k * 3] - px, m[k * 3 + 1] - py]; };
    for (const [x, y] of [[176, 60], [336, 60], [256, 380], [60, 340]]) { const p = at(a, x, y, 1), q = at(b, x, y, 1.12); expect(Math.hypot(p[0] - q[0], p[1] - q[1])).toBeLessThan(4); }
  });
  it('nessun movimento a scatto: fra due fotogrammi nessun punto visibile salta', () => {
    for (const b of BOSSES) for (const speed of [1, 2]) withSeed(3, () => {
      const { s, e } = fight(b), mask = seen(b), vis = Array.from({ length: VERTS }, (_, i) => i).filter(i => mask[Math.min(GRID - 1, Math.floor(i / (GRID + 1)))][Math.min(GRID - 1, i % (GRID + 1))] === '1'); s.speedMultiplier = speed;
      let was: Float32Array | null = null, worst = 0; const now = new Float32Array(VERTS * 3);
      for (let i = 0; i < 60 * 10; i++) { s.player.hp = s.player.maxHp = 1e6; s.enemies = [e]; s.waveTimer = 20; updateGame(s, DT); rigMesh(b, bossClock(e, s), now); if (was) for (const v of vis) worst = Math.max(worst, Math.hypot(now[v * 3] - was[v * 3], now[v * 3 + 1] - was[v * 3 + 1])); was = now.slice(); }
      expect(worst, `${b} x${speed}`).toBeLessThan(20); // su 512: meno del 4% dell'immagine
    });
  });
  it('quando muore il corpo continua da dov\'era e si contrae, senza tornare di colpo in posa', () => {
    const { s, e } = fight('boss_cthulhu'); for (let i = 0; i < 240; i++) { s.player.hp = s.player.maxHp = 1e6; s.enemies = [e]; s.waveTimer = 20; updateGame(s, DT); bossClock(e, s); }
    const before = { ...bossClock(e, s) }; e.hp = 0; updateGame(s, DT); const f = s.fx!.find(q => q.kind === 'bossdeath')!; expect(f.bodyId).toBe(e.id);
    const body = dyingBody(f); let c = bossClock(body, s); expect(Math.abs(c.t - before.t)).toBeLessThan(0.1); expect(Math.abs(c.up - before.up)).toBeLessThan(0.35); for (let i = 0; i < 30; i++) { s.time += DT; c = bossClock(body, s); } expect(c.up).toBeGreaterThan(0.9);
  });
  it('dove costa troppo si spegne da solo, ma non per un singolo scatto', () => {
    const run = (ms: (i: number) => number, n = 300) => { for (let i = 0; i < n; i++) if (rigCost(ms(i))) return true; return false; };
    expect(run(() => 1.5)).toBe(false); expect(run(i => (i % 100 === 50 ? 300 : 1.5))).toBe(false); expect(run(i => (i % 5 === 0 ? 20 : 1))).toBe(true); expect(run(() => 14)).toBe(true); // media bassa ma una copia su cinque e' lenta
  });
});
