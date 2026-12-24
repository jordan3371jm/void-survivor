import { describe, expect, it, vi } from 'vitest';
vi.mock('../storage', () => ({ storageGetItem: () => null, storageSetItem: () => {} })); // niente salvataggi veri
import { applyCoinUpgrade, applyDiamondUpgrade, applyUpgrade, bulkBuy, bulkPrice, getCoinUpgradeCost, getDiamondUpgradeCost, getUpgradeCost, loadStore, type GameStore, type UpgradeStat } from '../store';
import { expForLevel } from '../engine';

const rich = (coins: number, diamonds = 0): GameStore => ({ ...structuredClone(loadStore()), coins, diamonds });
const single = (s: GameStore, stat: UpgradeStat) => stat === 'maxHp' ? applyUpgrade(s, 'maxHp') : stat === 'luck' || stat === 'expBonus' ? applyDiamondUpgrade(s, stat) : applyCoinUpgrade(s, stat);

describe('acquisto in blocco dei potenziamenti', () => {
  it('10 livelli insieme costano e danno quanto 10 livelli uno alla volta', () => {
    for (const stat of ['maxHp', 'critChance', 'defense', 'shipSpeed', 'luck'] as UpgradeStat[]) {
      let one = rich(1e7, 1e5), paid = 0;
      for (let i = 0; i < 10; i++) { paid += stat === 'maxHp' ? getUpgradeCost(i) : stat === 'luck' ? getDiamondUpgradeCost(stat, i) : getCoinUpgradeCost(stat as 'critChance', i); one = single(one, stat)!; }
      const many = bulkBuy(rich(1e7, 1e5), stat, 10)!;
      expect(many.bought, stat).toBe(10); expect(many.cost, stat).toBe(paid); expect(many.store.coins, stat).toBe(one.coins); expect(many.store.diamonds, stat).toBe(one.diamonds); expect(many.store.stats, stat).toEqual(one.stats);
      expect(bulkPrice(rich(1e7, 1e5), stat, 10), stat).toEqual({ levels: 10, cost: many.cost });
    }
  });

  it('"max" spende quanto possibile e si ferma alle monete o al livello massimo', () => {
    const poor = bulkBuy(rich(5000), 'critChance', 'max')!;
    expect(poor.bought).toBeGreaterThan(10); expect(poor.store.coins).toBeGreaterThanOrEqual(0); expect(applyCoinUpgrade(poor.store, 'critChance')).toBeNull();
    const top = bulkBuy(rich(1e12), 'defense', 'max')!; expect(top.bought).toBe(100); expect(bulkBuy(top.store, 'defense', 'max')).toBeNull();
    let near = rich(1e12); near = bulkBuy(near, 'defense', 97)!.store; expect(bulkBuy(near, 'defense', 10)!.bought).toBe(3);
  });

  it('senza monete non compra nulla e mostra il prezzo del prossimo livello', () => {
    expect(bulkBuy(rich(0), 'critChance', 'max')).toBeNull(); expect(bulkBuy(rich(500), 'critChance', 10)).toBeNull();
    expect(bulkPrice(rich(0), 'critChance', 'max')).toEqual({ levels: 1, cost: 120 });
  });
});

describe('ritmo dei level up', () => {
  const old = (l: number) => Math.floor(10 + 7 * l + 0.6 * l * l);
  it('i primi livelli restano rapidi, quelli dal 5 al 12 chiedono piu\' esperienza, poi e\' come prima', () => {
    expect(expForLevel(2)).toBe(old(2));
    for (let l = 5; l <= 12; l++) expect(expForLevel(l) / old(l), `livello ${l}`).toBeGreaterThan(1.2);
    for (const l of [24, 40, 99]) expect(expForLevel(l)).toBe(old(l));
    for (let l = 2; l < 99; l++) expect(expForLevel(l + 1)).toBeGreaterThan(expForLevel(l));
  });
});
