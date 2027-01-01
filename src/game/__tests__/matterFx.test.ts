import { describe, expect, it } from 'vitest';
import { arcBand, bolt, burrow, chunk, coal, crescent, crownArt, drop, fireTrail, flames, giftBox, glob, icicle, jackBox, jaw, ribbon, rock, sawBlade, slashWave, snowball, softBurst, spike, spikeMine, stinger, sweepTrail, tentacle } from '../matterFx';
import { bomb, chest, coin, coinBag, gem, heart, hourglass, lightRays, magnet } from '../lootFx';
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
      tentacle(ctx, 1400 * k, 46, '#b45cff', t, 12, i % 3 ? 0 : 0.9, i % 2 ? 100 : 0); burrow(ctx, 40 * k + 1, '#b45cff'); snowball(ctx, 1 + 40 * k, t); icicle(ctx, 1 + 40 * k, 8, '#9fdcff'); arcBand(ctx, 0, 0, 300 * k, -1, 1, 20, '#5dffb0');
      bolt(ctx, 40 * k, 20, 6, '#ffa51e'); slashWave(ctx, 1 + 90 * k, '#6ee7ff'); chunk(ctx, 1 + 12 * k, i - 20.5, '#a4754a', '#ffb765'); sawBlade(ctx, 1 + 30 * k, '#ffc247'); glob(ctx, 0.6 + 9 * k, '#ff5d73'); spikeMine(ctx, 1 + 12 * k, '#ffc247', i % 2 > 0); crownArt(ctx, 25, 20, '#d08cff'); sweepTrail(ctx, 1 + 300 * k, k * 0.9, 0.8, '#3dff6e');
      ribbon(ctx, Array.from({ length: i }, (_, n) => ({ x: n * k * 9, y: (n % 5) * k })), '#5ecbff', 10, 0.6);
      heart(ctx, 13); coin(ctx, 9, Math.cos(t)); coinBag(ctx, 15); bomb(ctx, 12, t); hourglass(ctx, 15); magnet(ctx, 13); chest(ctx, 25); lightRays(ctx, 78, '#ffdc78', t); gem(ctx, 5 + 8 * k, '#a3e635', '150, 240, 90');
      expect(log.bad, `istante ${k}`).toEqual([]); expect(log.depth).toBe(0); expect(ctx.globalAlpha).toBe(1);
    }
  });

  it('i bastoncini di zucchero restano a strisce: con le punte tonde il rosso copriva il bianco', () => {
    const { ctx, log } = fake();
    drawXmasProjectile(ctx, { id: 'c', pos: { x: 0, y: 0 }, vel: { x: 1, y: 0 }, radius: 14, shape: 'candycane', color: '#ff2d3d' } as Projectile, 1);
    const stripes = log.strokes.filter(s => s.dash > 0); expect(stripes.length).toBeGreaterThan(0); expect(stripes.every(s => s.cap === 'butt')).toBe(true);
  });
});
