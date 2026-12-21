import { describe, expect, it } from 'vitest';
import { createInitialState, renderGame, updateGame, applyLevelUpChoice } from '../engine';
import type { GameState } from '../types';

// Contesto 2D finto: registra ogni chiamata e ogni proprieta' impostata, con i numeri arrotondati
function fakeCtx(log: string[]): CanvasRenderingContext2D {
  const gradient = { addColorStop() { /* niente */ } };
  const target: Record<string, unknown> = { canvas: { width: 1280, height: 720 } };
  const fmt = (v: unknown) => (typeof v === 'number' ? v.toFixed(3) : typeof v === 'string' ? v : typeof v);
  return new Proxy(target, {
    get(t, prop) {
      if (prop in t) return t[prop as string];
      if (prop === 'measureText') return () => ({ width: 10, actualBoundingBoxAscent: 8, actualBoundingBoxDescent: 2 });
      if (prop === 'createRadialGradient' || prop === 'createLinearGradient' || prop === 'createConicGradient' || prop === 'createPattern') return () => gradient;
      if (prop === 'getTransform') return () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 });
      if (prop === 'getImageData') return () => ({ data: new Uint8ClampedArray(4) });
      if (prop === 'getLineDash') return () => [];
      return (...args: unknown[]) => { log.push(`${String(prop)}(${args.map(fmt).join(',')})`); };
    },
    set(t, prop, v) { t[prop as string] = v; log.push(`${String(prop)}=${fmt(v)}`); return true; },
  }) as unknown as CanvasRenderingContext2D;
}

function frame(state: GameState): string[] {
  const log: string[] = [];
  renderGame(fakeCtx(log), state, 1280, 720, 'en', true);
  return log;
}

function busyState(mode: GameState['gameMode']): GameState {
  const s = createInitialState('starter', mode);
  for (let i = 0; i < 60 * 40 && !s.gameOver; i++) {
    if (s.levelUpPending && s.levelUpChoices.length) applyLevelUpChoice(s, s.levelUpChoices[0]);
    if (s.chestPending) s.chestPending = null;
    s.player.hp = s.player.maxHp; // resta in vita: serve una scena piena
    updateGame(s, 1 / 60);
  }
  return s;
}

describe('immagine ferma in pausa', () => {
  for (const mode of ['normal', 'christmas'] as const) {
    it(`a tempo di gioco fermo ogni fotogramma e' identico, anche con lo schermo che trema (${mode})`, () => {
      const s = busyState(mode);
      s.screenShake = 0.5;
      for (let i = 0; i < 120; i++) frame(s); // le barre dell'interfaccia scorrono verso il valore giusto e si fermano
      const a = frame(s);
      const b = frame(s);
      expect(a.length).toBeGreaterThan(100);
      expect(b).toEqual(a);
    });
  }

  it('il tremolio dello schermo cambia quando la partita avanza', () => {
    const s = busyState('normal');
    s.screenShake = 0.5;
    const first = frame(s).find(c => c.startsWith('translate('));
    s.time += 1 / 60;
    const next = frame(s).find(c => c.startsWith('translate('));
    expect(first).toBeDefined();
    expect(next).not.toEqual(first);
  });

  it('dopo il disegno Math.random torna quello vero', () => {
    const real = Math.random;
    frame(busyState('normal'));
    expect(Math.random).toBe(real);
  });
});
