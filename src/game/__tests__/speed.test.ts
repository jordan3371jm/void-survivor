import { describe, expect, it } from 'vitest';
import { applyPassiveAbilities, createAbility, createInitialState, renderGame, spawnEnemy, updateGame, upgradeAbility } from '../engine';
import type { GameMode, GameState } from '../types';
import { DT, emptyState, fakeCtx, place, withSeed } from './helpers';

/** Gioca fino a `until` secondi di TEMPO DI GIOCO a una certa velocita', con i nemici che si consumano da soli. */
function play(mode: GameMode, sector: number, speed: number, until: number, seed: number) {
  return withSeed(seed, () => {
    const s = createInitialState('starter', mode, sector); s.speedMultiplier = speed; const seen = new Set<string>(), types = new Set<string>(); let mini = 0;
    while (s.waveTimer < until) {
      s.levelUpPending = false; s.chestPending = null; s.revivePending = false; s.gameOver = false; s.player.hp = s.player.maxHp;
      for (const e of s.enemies) if (!e.isBoss) e.hp -= DT * speed * 6;
      updateGame(s, DT);
      for (const e of s.enemies) if (!seen.has(e.id)) { seen.add(e.id); types.add(e.type); if (e.isMini) mini ||= s.waveTimer; }
    }
    return { spawned: seen.size, types: types.size, mini, clock: s.time };
  });
}
const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;

describe('velocita\' x2: la stessa partita, solo piu\' veloce', () => {
  for (const [mode, sector] of [['normal', 0], ['sectors', 2]] as const) it(`${mode}: a parita' di tempo di gioco arrivano gli stessi nemici`, () => {
    const at = (speed: number) => [1, 2, 3, 4, 5, 6].map(k => play(mode, sector, speed, 150, k)); const one = at(1), two = at(2);
    const ratio = mean(two.map(r => r.spawned)) / mean(one.map(r => r.spawned)); expect(ratio).toBeGreaterThan(0.93); expect(ratio).toBeLessThan(1.07);
    expect(Math.abs(mean(two.map(r => r.mini)) - mean(one.map(r => r.mini)))).toBeLessThan(1.5);
    expect(mean(two.map(r => r.clock))).toBeLessThan(mean(one.map(r => r.clock)) * 0.56); // l'orologio mostrato resta quello vero
  }, 60000);
  it('Faro Solare e satelliti fanno lo stesso danno per secondo di gioco', () => {
    for (const w of ['solar_beacon', 'orbiting_satellites'] as const) {
      const damage = (speed: number) => withSeed(9, () => {
        const s: GameState = createInitialState('starter', 'normal'); let a = createAbility(w); for (let i = 0; i < 5; i++) a = upgradeAbility(a); s.player.abilities = [a]; applyPassiveAbilities(s.player); s.speedMultiplier = speed; s.crates = [];
        const foes = Array.from({ length: 6 }, (_, i) => { const e = spawnEnemy(s, 'star_beetle'); e.hp = e.maxHp = 1e7; e.damage = 0; return { e, x: Math.cos(i) * 110, y: Math.sin(i) * 110 }; });
        while (s.waveTimer < 12) { s.levelUpPending = false; s.enemies = foes.map(f => { f.e.pos = { x: s.player.pos.x + f.x, y: s.player.pos.y + f.y }; f.e.speed = 0; return f.e; }); updateGame(s, DT); }
        return foes.reduce((n, f) => n + 1e7 - f.e.hp, 0);
      });
      const r = damage(2) / damage(1); expect(r, w).toBeGreaterThan(0.88); expect(r, w).toBeLessThan(1.12);
    }
  });
  it('i satelliti si vedono nel punto in cui colpiscono, anche a x2', () => {
    const s = emptyState(); s.speedMultiplier = 2; s.crates = []; s.player.abilities = [createAbility('orbiting_satellites')]; applyPassiveAbilities(s.player);
    for (let i = 0; i < 71; i++) updateGame(s, DT); // qui i due orologi differiscono di mezzo passo fra un satellite e l'altro
    const { x: px, y: py } = s.player.pos, D = 80 * (1 + s.player.areaBonus); s.enemies = [];
    const ring = Array.from({ length: 48 }, (_, i) => place(s, 'parasite', px + Math.cos(i / 24 * Math.PI) * D, py + Math.sin(i / 24 * Math.PI) * D, { hp: 1e6, maxHp: 1e6, speed: 0, damage: 0, radius: 2 }));
    updateGame(s, DT); const hit = ring.filter(e => e.hp < 1e6); expect(hit.length).toBeGreaterThan(2);
    s.enemies = []; const log: string[] = []; renderGame(fakeCtx(log), s, 1280, 720, 'en', true); // solo i satelliti stanno sull'anello
    const drawn = log.filter(l => l.startsWith('translate(')).map(l => l.slice(10, -1).split(',').map(Number)).filter(([x, y]) => Math.abs(Math.hypot(x - s.player.pos.x, y - s.player.pos.y) - D) < 0.5);
    expect(drawn.length).toBe(4);
    for (const e of hit) expect(Math.min(...drawn.map(([x, y]) => Math.hypot(x - e.pos.x, y - e.pos.y)))).toBeLessThan(25 * (1 + s.player.areaBonus) + e.radius + 4);
  });
});
