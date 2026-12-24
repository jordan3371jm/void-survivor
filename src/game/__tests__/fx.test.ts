import { describe, expect, it } from 'vitest';
import { addFx, updateFx, drawFx, FX_CAP, FX_CAP_LOW } from '../fx';
import { createAbility, updateGame } from '../engine';
import { DT, emptyState, fakeCtx, place, withFixedRandom } from './helpers';

describe('lista degli effetti', () => {
  it('ha un tetto, piu\' basso sui dispositivi lenti', () => {
    const s = emptyState();
    for (let i = 0; i < 500; i++) addFx(s, 'hit', i, 0);
    expect(s.fx!.length).toBe(FX_CAP);
    const low = emptyState(); low.lowFx = true;
    for (let i = 0; i < 500; i++) addFx(low, 'hit', i, 0);
    expect(low.fx!.length).toBe(FX_CAP_LOW);
  });

  it('la morte di un boss trova posto anche a lista piena e non viene scacciata', () => {
    const s = emptyState();
    for (let i = 0; i < 500; i++) addFx(s, 'burst', i, 0);
    addFx(s, 'bossdeath', 0, 0);
    for (let i = 0; i < 500; i++) addFx(s, 'burst', i, 0);
    expect(s.fx!.length).toBeLessThanOrEqual(FX_CAP);
    expect(s.fx!.filter(f => f.kind === 'bossdeath').length).toBe(1);
  });

  it('finita la durata gli effetti spariscono', () => {
    const s = emptyState();
    addFx(s, 'hit', 0, 0); addFx(s, 'bossdeath', 0, 0);
    for (let i = 0; i < 60 * 5; i++) updateFx(s, DT);
    expect(s.fx!.length).toBe(0);
  });

  it('ogni effetto si disegna senza errori dall\'inizio alla fine', () => {
    const kinds = ['hit', 'crit', 'muzzle', 'burst', 'ring', 'impact', 'bossdeath', 'warp', 'block'] as const;
    const s = emptyState();
    for (const k of kinds) for (const matter of ['rock', 'metal', 'flesh', 'energy'] as const) addFx(s, k, 0, 0, { matter, size: 30 });
    while (s.fx!.length) {
      for (const layer of ['ground', 'top'] as const) drawFx(fakeCtx(), s, layer, () => true, () => {});
      updateFx(s, DT);
    }
  });
});

describe('effetti in partita', () => {
  it('un nemico distrutto esplode', () => {
    const s = emptyState();
    place(s, 'asteroid_medium', 300, 0, { hp: 0 });
    updateGame(s, DT);
    expect(s.fx!.some(f => f.kind === 'burst' && f.matter === 'rock')).toBe(true);
  });

  it('uno sparo fa il lampo e il colpo a segno fa le scintille', () => withFixedRandom(() => {
    const s = emptyState();
    place(s, 'star_raider', 160, 0, { hp: 1e6, maxHp: 1e6, speed: 0 });
    s.player.abilities = [createAbility('homing_laser')];
    const seen = new Set<string>();
    for (let i = 0; i < 90; i++) { updateGame(s, DT); for (const f of s.fx || []) seen.add(f.kind); }
    expect(seen).toContain('muzzle');
    expect(seen).toContain('hit');
  }));
});
