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
  it('non tiene in memoria piu\' di 14 fogli', () => { const c = ctx2d(), paint = vi.fn(); for (let i = 0; i < 15; i++) drawTurned(c, 'star_fish', 40 + i, 0, paint); drawTurned(c, 'star_fish', 40, 0, paint); expect(paint).toHaveBeenCalledTimes(16); drawTurned(c, 'star_fish', 54, 0, paint); expect(paint).toHaveBeenCalledTimes(16); });
  it('se il disegno e\' gia\' ruotato rinuncia, e chi chiama fa nel modo normale', () => { expect(drawTurned(ctx2d({ a: 0.9, b: 0.4, c: -0.4, d: 0.9, e: 0, f: 0 }), 'star_fish', 50, 0, () => {})).toBe(false); });
});
