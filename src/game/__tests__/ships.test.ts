import { describe, expect, it } from 'vitest';
import { applyPassiveAbilities, applyShipBonus, applyShopStats, createInitialState } from '../engine';
import { SHIP_BONUS, shipBonusText } from '../ships';
import { SHIPS } from '../../ui/catalog';
import type { ShipType } from '../types';

describe('bonus delle navi', () => {
  it('ogni nave tranne la prima ha un bonus, spiegato in tutte le lingue', () => {
    for (const ship of SHIPS) {
      const type = ship.type as ShipType;
      if (type === 'starter') { expect(SHIP_BONUS[type]).toBeUndefined(); continue; }
      const n = Object.keys(SHIP_BONUS[type] || {}).length;
      expect(n, type).toBeGreaterThan(0);
      for (const lang of ['it', 'en', 'es', 'fr', 'zh', 'pl']) { const lines = shipBonusText(type, lang); expect(lines.length, `${type} ${lang}`).toBe(n); for (const l of lines) expect(l).toMatch(/^[+−]\d/); }
    }
  });

  it('si applica una volta sola, anche dopo tanti level up', () => {
    const s = createInitialState('asteroid_ship', 'normal'); applyShopStats(s, { maxHp: 200, shipSpeed: 220, critChance: 5 }); applyShipBonus(s);
    const hp = s.player.maxHp; expect(hp).toBeCloseTo(200 * (1 + SHIP_BONUS.asteroid_ship!.hp!)); expect(s.player.hp).toBeCloseTo(hp);
    for (let i = 0; i < 20; i++) { applyPassiveAbilities(s.player); applyShipBonus(s); }
    expect(s.player.maxHp).toBeCloseTo(hp); expect(s.player.critChance).toBe(5);
  });

  it('vale anche nella Boss Rush, sui 300 di vita di partenza', () => {
    const s = createInitialState('asteroid_ship', 'boss_rush'); s.player.maxHp = s.player.hp = 300; applyShipBonus(s);
    expect(s.player.maxHp).toBeCloseTo(300 * (1 + SHIP_BONUS.asteroid_ship!.hp!));
  });

  it('critico, potenza e ricarica arrivano davvero alla nave', () => {
    const v = createInitialState('viper_ship', 'normal'); applyShopStats(v, { critChance: 5 }); applyShipBonus(v); applyShipBonus(v);
    expect(v.player.critChance).toBe(5 + SHIP_BONUS.viper_ship!.crit! * 100);
    const f = createInitialState('fire_ship', 'normal'); applyShipBonus(f); expect(f.player.weaponPower).toBeCloseTo(1 + SHIP_BONUS.fire_ship!.power!);
    const e = createInitialState('electric_ship', 'normal'); applyShipBonus(e); expect(e.player.cooldownReduction).toBeCloseTo(SHIP_BONUS.electric_ship!.cooldown!);
  });
});
