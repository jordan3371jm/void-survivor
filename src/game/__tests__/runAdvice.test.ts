import { describe, expect, it, vi } from 'vitest';
vi.mock('../storage', () => ({ storageGetItem: () => null, storageSetItem: () => {} }));
import { nextGoal, suggestUpgrade } from '../runAdvice';
import { bulkBuy, loadStore, type GameStore } from '../store';
import { createInitialState } from '../engine';
import { place } from './helpers';

const shop = (coins: number, patch: Partial<GameStore> = {}): GameStore => ({ ...structuredClone(loadStore()), coins, ...patch });

describe('consigli a fine partita', () => {
  it('dice quanto mancava al prossimo boss', () => {
    const s = createInitialState('starter'); s.time = s.waveTimer = 95; s.wave = 4; s.nextBossWave = 5;
    expect(nextGoal(s)).toEqual({ kind: 'time', seconds: 25 });
  });
  it('se si muore contro un boss dice quanta vita gli restava', () => {
    const s = createInitialState('starter'); place(s, 'boss_death_star', 100, 0, { hp: 300, maxHp: 1000 });
    expect(nextGoal(s)).toEqual({ kind: 'boss', boss: 'boss_death_star', left: 30 });
    s.enemies[0].hp = 1; expect(nextGoal(s)).toMatchObject({ left: 1 }); // mai "0%"
  });
  it('dopo una vittoria, o se il tempo e\' gia\' passato, non dice niente', () => {
    const s = createInitialState('starter'); s.victory = true; expect(nextGoal(s)).toBeNull();
    const r = createInitialState('starter', 'boss_rush'); expect(nextGoal(r)).toBeNull();
    const f = createInitialState('starter', 'sectors', 0); f.bossSpawnCount = 3; f.nextBossWave = 20; expect(nextGoal(f)).toBeNull();
  });
  it('propone un potenziamento che si puo\' davvero comprare', () => {
    for (const coins of [120, 900, 5000, 60000]) {
      const s = shop(coins), a = suggestUpgrade(s); expect(a, String(coins)).not.toBeNull(); if (!a || a.missing) continue;
      expect(a.cost).toBeLessThanOrEqual(coins); const r = bulkBuy(s, a.stat, a.levels)!; expect(r.bought).toBe(a.levels); expect(r.cost).toBe(a.cost); expect(r.store.coins).toBeGreaterThanOrEqual(0);
    }
  });
  it('senza abbastanza monete dice quante ne mancano', () => { const a = suggestUpgrade(shop(3))!; expect(a.missing).toBeGreaterThan(0); expect(a.missing! + 3).toBe(a.cost); });
  it('non propone aumenti che non si sentono', () => { for (let c = 100; c < 9000; c += 170) { let s = shop(1e6); s = bulkBuy(s, 'maxHp', 40)!.store; s.coins = c; const a = suggestUpgrade(s)!; if (a.stat === 'critChance' || a.stat === 'regeneration') expect(a.levels).toBe(10); if (a.stat === 'shipSpeed') expect(a.levels).toBeGreaterThanOrEqual(5); } });
  it('sceglie il potenziamento rimasto piu\' indietro', () => {
    let s = shop(1e6); s = bulkBuy(s, 'maxHp', 30)!.store; s.coins = 5000; expect(suggestUpgrade(s)!.stat).not.toBe('maxHp');
  });
});
