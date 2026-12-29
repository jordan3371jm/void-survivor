import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DIRECTIONS, directionOf, drawTurned, resetSpriteSheets } from '../spriteSheet';

const TAU = Math.PI * 2;
/** Contesto finto che registra drawImage e tiene la trasformazione (senza rotazioni). */
function ctx2d(m = { a: 1, b: 0, c: 0, d: 1, e: 300.4, f: 200.7 }) {
  const calls: number[][] = []; const c: any = { calls, getTransform: () => m, isContextLost: () => c.lost, lost: false };
  for (const k of ['save', 'restore', 'beginPath', 'rect', 'clip', 'translate', 'rotate', 'setTransform']) c[k] = () => {};
  c.drawImage = (...a: any[]) => { calls.push(a.slice(1)); }; return c;
}
describe('nemici gia\' ruotati', () => {
  let made: any[];
  beforeEach(() => { made = []; resetSpriteSheets(); vi.stubGlobal('document', { createElement: () => { const x = ctx2d(); const k = { width: 0, height: 0, getContext: () => x, x }; made.push(k); return k; } }); });
  afterEach(() => { vi.unstubAllGlobals(); resetSpriteSheets(); });

  it('ogni angolo finisce nella direzione piu\' vicina', () => {
    expect(directionOf(0)).toBe(0); expect(directionOf(TAU)).toBe(0); expect(directionOf(-TAU / DIRECTIONS)).toBe(DIRECTIONS - 1);
    for (let i = 0; i < 200; i++) { const a = (i - 100) * 0.37, d = directionOf(a); expect(d).toBeGreaterThanOrEqual(0); expect(d).toBeLessThan(DIRECTIONS); const diff = Math.abs(((a - d / DIRECTIONS * TAU) % TAU + TAU * 1.5) % TAU - Math.PI); expect(diff).toBeLessThanOrEqual(TAU / DIRECTIONS / 2 + 1e-9); }
  });
  it('disegna ogni direzione una volta sola e poi copia la casella su pixel interi', () => {
    const c = ctx2d(), paint = vi.fn();
    for (let i = 0; i < 5; i++) expect(drawTurned(c, 'star_beetle', 60, 0.5, paint)).toBe(true);
    expect(paint).toHaveBeenCalledTimes(1); expect(made.length).toBe(1); drawTurned(c, 'star_beetle', 60, 2, paint); expect(paint).toHaveBeenCalledTimes(2); expect(made.length).toBe(1);
    for (const [, , w, h, x, y, dw, dh] of c.calls) { expect(Number.isInteger(x) && Number.isInteger(y)).toBe(true); expect([dw, dh]).toEqual([w, h]); }
    const [, , w, , x] = c.calls[0]; expect(Math.abs(x + w / 2 - 300.4)).toBeLessThanOrEqual(1);
  });
  it('se il telefono butta via il foglio, lo ridisegna', () => { const c = ctx2d(), paint = vi.fn(); drawTurned(c, 'star_fish', 50, 0, paint); made[0].x.lost = true; drawTurned(c, 'star_fish', 50, 0, paint); expect(paint).toHaveBeenCalledTimes(2); expect(made.length).toBe(2); });
  /** Alcuni fotogrammi con `types` tipi di nemici e `each` nemici per tipo. Ritorna quanti disegni sono stati rifatti nell'ultimo. */
  const frames = (types: number, each: number, size: number, n = 6) => {
    const c = ctx2d(), paint = vi.fn(); let last = 0, plain = 0;
    for (let f = 0; f < n; f++) { paint.mockClear(); plain = 0; for (let i = 0; i < types * each; i++) if (!drawTurned(c, 'star_fish', size + (i % types), 0, paint)) plain++; last = paint.mock.calls.length; }
    return { last, plain };
  };
  it('con 18 tipi di nemici insieme non rifa\' niente (prima, oltre 14, ridisegnava tutto a ogni fotogramma)', () => { expect(frames(18, 10, 40)).toEqual({ last: 0, plain: 0 }); });
  it('se i tipi non ci stanno tutti, quelli in piu\' si disegnano nel modo normale invece di scacciarsi a vicenda', () => { const r = frames(30, 8, 40); expect(r.last).toBe(0); expect(r.plain).toBeGreaterThan(0); expect(r.plain).toBeLessThan(30 * 8 / 2); });
  it('la memoria ha un tetto anche con immagini grandi', () => { frames(30, 8, 300); const kept = made.filter(k => k.width * k.height > 4).reduce((a, k) => a + k.width * k.height, 0); expect(kept).toBeLessThan(26e6); });
  it('un tipo che non si vede piu\' lascia il posto ai nuovi', () => { frames(18, 10, 40); const c = ctx2d(); let ok = 0; for (let f = 0; f < 40; f++) for (let i = 0; i < 180; i++) if (drawTurned(c, 'void_worm', 70 + (i % 12), 0, () => {})) ok++; expect(ok / (40 * 180)).toBeGreaterThan(0.75); });
  it('se il disegno e\' gia\' ruotato rinuncia, e chi chiama fa nel modo normale', () => { expect(drawTurned(ctx2d({ a: 0.9, b: 0.4, c: -0.4, d: 0.9, e: 0, f: 0 }), 'star_fish', 50, 0, () => {})).toBe(false); });
});
