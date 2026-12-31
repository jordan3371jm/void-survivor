import { describe, expect, it } from 'vitest';
import { coal, crescent, drop, fireTrail, flames, giftBox, jackBox, jaw, rock, softBurst, spike, stinger } from '../matterFx';
import { drawXmasProjectile } from '../xmasFx';
import type { Projectile } from '../types';

/** Tela finta: annota chi chiede misure impossibili (nel browser un raggio negativo ferma il disegno) e conta save/restore. */
function fake() {
  const log = { depth: 0, bad: [] as string[], strokes: [] as { cap: string; dash: number }[] };
  const state: Record<string, unknown> = { globalAlpha: 1, lineCap: 'butt', dash: 0 }; const stack: Record<string, unknown>[] = [];
  const ctx = new Proxy({}, {
    get: (_, k: string) => k in state ? state[k] : (...a: unknown[]) => {
      if (a.some(v => typeof v === 'number' && !Number.isFinite(v))) log.bad.push(`${k}(${a})`);
      if ((k === 'arc' && (a[2] as number) < 0) || (k === 'ellipse' && ((a[2] as number) < 0 || (a[3] as number) < 0)) || (k === 'createRadialGradient' && ((a[2] as number) < 0 || (a[5] as number) < 0))) log.bad.push(`${k}(${a})`);
      if (k === 'save') { log.depth++; stack.push({ ...state }); } if (k === 'restore') { log.depth--; Object.assign(state, stack.pop()); }
      if (k === 'setLineDash') state.dash = (a[0] as number[]).length; if (k === 'stroke') log.strokes.push({ cap: String(state.lineCap), dash: state.dash as number });
      return k.startsWith('create') ? { addColorStop: (p: number) => { if (!(p >= 0 && p <= 1)) log.bad.push(`stop ${p}`); } } : undefined;
    },
    set: (_, k: string, v) => { if (typeof v === 'number' && (!Number.isFinite(v) || (k === 'lineWidth' && v < 0))) log.bad.push(`${k}=${v}`); state[k] = v; return true; },
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, log };
}

describe('materie degli attacchi dei boss', () => {
  it('in ogni istante usa misure valide e lascia la tela come l\'ha trovata', () => {
    for (let i = 0; i <= 60; i++) {
      const k = i / 60, t = 3 + i * 0.137, { ctx, log } = fake();
      drop(ctx, 0, 0, 14, '#7dff3a', i, t, k * 6); coal(ctx, 12 * k); rock(ctx, 0, 0, 20, t, i); fireTrail(ctx, 0, 0, k * 6, 620 * k + 1, 40, '#ff8a2e', t, i);
      flames(ctx, 0, 0, 30, 120 * k, t, i); spike(ctx, 0, 0, 12, 60 * k, '#4fa9de', '#ffffff'); giftBox(ctx, 1 + 40 * k, '#ff2d3d');
      softBurst(ctx, 0, 0, 80, k, '#ff8a3d', i); jackBox(ctx, 50, '#3dff7a', k, (1 - k) * 0.25, t); crescent(ctx, 200, -1, -1 + 2 * k, '#ff4d6d'); stinger(ctx, 200 * k, '#d98432'); jaw(ctx, 200, i % 2 ? 1 : -1, '#a8306e');
      expect(log.bad, `istante ${k}`).toEqual([]); expect(log.depth).toBe(0); expect(ctx.globalAlpha).toBe(1);
    }
  });

  it('i bastoncini di zucchero restano a strisce: con le punte tonde il rosso copriva il bianco', () => {
    const { ctx, log } = fake();
    drawXmasProjectile(ctx, { id: 'c', pos: { x: 0, y: 0 }, vel: { x: 1, y: 0 }, radius: 14, shape: 'candycane', color: '#ff2d3d' } as Projectile, 1);
    const stripes = log.strokes.filter(s => s.dash > 0); expect(stripes.length).toBeGreaterThan(0); expect(stripes.every(s => s.cap === 'butt')).toBe(true);
  });
});
