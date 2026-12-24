import { describe, expect, it } from 'vitest';
import { renderGame, updateGame } from '../engine';
import { SCENERIES, sceneryIndex } from '../scenery';
import { getAbilityInfo } from '../abilityInfo';
import { getEvolutionColor } from '../evolutions';
import { ACTIVE_ABILITIES, PASSIVE_ABILITIES } from '../../ui/catalog';
import { rgb } from '../glow';
import { DT, emptyState, fakeCtx, place } from './helpers';

const lum = (hex: string) => { const [r, g, b] = rgb(hex).map(v => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const hueSat = (hex: string) => { const [r, g, b] = rgb(hex).map(v => v / 255), M = Math.max(r, g, b), m = Math.min(r, g, b), d = M - m; const h = d === 0 ? 0 : M === r ? ((g - b) / d + 6) % 6 : M === g ? (b - r) / d + 2 : (r - g) / d + 4; return { h: h * 60, s: M === 0 ? 0 : d / M }; };

describe('folla di nemici', () => {
  const still = () => { const s = emptyState(); s.eventWave = 1; s.player.hp = s.player.maxHp = 1e9; return s; };

  it('30 nemici nati nello stesso punto si allargano entro 2 secondi', () => {
    const s = still(); const es = Array.from({ length: 30 }, () => place(s, 'star_beetle', 500, 0, { hp: 1e9, maxHp: 1e9 }));
    for (let i = 0; i < 120; i++) updateGame(s, DT);
    let close = 0; for (const a of es) for (const b of es) if (a !== b && Math.hypot(a.pos.x - b.pos.x, a.pos.y - b.pos.y) < a.radius * 0.9) close++;
    expect(close / 30).toBeLessThan(1);
    for (const e of es) expect(Number.isFinite(e.pos.x + e.pos.y)).toBe(true);
  });

  it('boss, mini boss e nemici congelati non vengono spostati', () => {
    const run = (crowd: boolean) => {
      const s = still(); const frozen = place(s, 'star_beetle', 400, 0, { hp: 1e9, maxHp: 1e9, speed: 0, baseSpeed: 60, freezeTimer: 9 });
      if (crowd) for (let i = 0; i < 12; i++) place(s, 'star_fish', 400, i, { hp: 1e9, maxHp: 1e9, speed: 0, baseSpeed: 1, freezeTimer: 9 });
      for (let i = 0; i < 60; i++) updateGame(s, DT); return frozen.pos;
    };
    expect(run(true)).toEqual(run(false));
    const s = still(); const mini = place(s, 'mini_hunter', 300, 0, { isMini: true, hp: 1e9, maxHp: 1e9 }); updateGame(s, DT); (mini as unknown as { ai: { cooldown: number } }).ai.cooldown = 99;
    const alone = still(); const m2 = place(alone, 'mini_hunter', 300, 0, { isMini: true, hp: 1e9, maxHp: 1e9 }); updateGame(alone, DT); (m2 as unknown as { ai: { cooldown: number } }).ai.cooldown = 99;
    for (let i = 0; i < 10; i++) place(s, 'star_fish', 300 + i, 2, { hp: 1e9, maxHp: 1e9 });
    for (let i = 0; i < 30; i++) { updateGame(s, DT); updateGame(alone, DT); }
    expect(mini.pos.x).toBeCloseTo(m2.pos.x, 5); expect(mini.pos.y).toBeCloseTo(m2.pos.y, 5);
  });
});

describe('segnali al giocatore', () => {
  it('un colpo accende l\'avviso rosso, che poi si spegne; una cura no', () => {
    const s = emptyState(); s.eventWave = 1; s.player.hp = 90;
    updateGame(s, DT); expect(s.hurt || 0).toBe(0);
    const e = place(s, 'asteroid_medium', 0, 0, { damage: 20, hp: 1e9, maxHp: 1e9, speed: 0 }); updateGame(s, DT); expect(s.hurt).toBeGreaterThan(0.4);
    s.enemies = s.enemies.filter(x => x !== e); for (let i = 0; i < 90; i++) updateGame(s, DT); expect(s.hurt).toBe(0);
    s.player.hp += 20; updateGame(s, DT); expect(s.hurt).toBe(0);
  });

  it('i colpi del giocatore non sono rossi come quelli dei nemici', () => {
    for (const w of ACTIVE_ABILITIES) for (const c of [getAbilityInfo(w).color, getEvolutionColor(w)!]) {
      const { h, s } = hueSat(c); if (s < 0.35) continue;
      expect(Math.min(h, 360 - h), `${w} ${c}`).toBeGreaterThan(18);
    }
  });

  it('i nomi dei poteri si leggono sulle schede scure', () => {
    const bg = lum('#0b0d1c');
    for (const a of [...ACTIVE_ABILITIES, ...PASSIVE_ABILITIES]) expect((lum(getAbilityInfo(a).color) + 0.05) / (bg + 0.05), a).toBeGreaterThan(4.5);
  });
});

describe('scenari', () => {
  it('cambiano a ogni boss sconfitto e nella Boss Rush; a Natale restano quelli dell\'evento', () => {
    const s = emptyState(); const seen = new Set<number>();
    for (let b = 0; b < SCENERIES.length; b++) { s.bossesDefeated = b; seen.add(sceneryIndex(s)!); }
    expect(seen.size).toBe(SCENERIES.length); expect(SCENERIES.length).toBeGreaterThanOrEqual(8);
    const r = emptyState('boss_rush'); r.bossRushIndex = 3; expect(sceneryIndex(r)).toBe(3);
    expect(sceneryIndex(emptyState('christmas'))).toBeNull();
  });

  it('il passaggio e\' graduale e in pausa l\'immagine resta ferma', () => {
    const s = emptyState(); s.eventWave = 1; updateGame(s, DT); s.bossesDefeated = 1; updateGame(s, DT);
    expect(s.scenery).toMatchObject({ from: 0, to: 1 }); expect(s.scenery!.k).toBeLessThan(0.1);
    const frame = () => { const log: string[] = []; renderGame(fakeCtx(log), s, 1280, 720, 'it', true); return log; };
    for (let i = 0; i < 120; i++) frame(); expect(frame()).toEqual(frame());
    for (let i = 0; i < 300; i++) updateGame(s, DT); expect(s.scenery!.k).toBe(1);
  });
});
