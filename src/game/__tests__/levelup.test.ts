import { describe, it, expect } from 'vitest';
import { createInitialState, updateGame, skipLevelUp, banishLevelUpChoice, rerollLevelUp } from '../engine';

function levelUp() {
  const s = createInitialState('starter', 'normal');
  s.player.hp = s.player.maxHp = 1e9;
  s.player.exp = s.player.expToNext;
  updateGame(s, 1 / 60);
  return s;
}

describe('level up: salta ed escludi', () => {
  it('salta: chiude la scelta e da\' monete', () => {
    const s = levelUp();
    expect(s.levelUpPending).toBe(true);
    const c0 = s.coinsEarned;
    expect(skipLevelUp(s)).toBeGreaterThan(0);
    expect(s.levelUpPending).toBe(false);
    expect(s.coinsEarned).toBeGreaterThan(c0);
  });

  it('escludi: la carta viene sostituita e quel potere non torna piu\'', () => {
    const s = levelUp();
    const idx = s.levelUpChoices.findIndex(c => !!c.abilityType);
    const banned = s.levelUpChoices[idx].abilityType!;
    expect(banishLevelUpChoice(s, idx)).toBe(true);
    expect(s.banishes).toBe(1);
    expect(s.levelUpChoices).toHaveLength(3);
    for (let k = 0; k < 40; k++) {
      expect(s.levelUpChoices.some(c => c.abilityType === banned)).toBe(false);
      s.rerolls = 5; rerollLevelUp(s);
    }
    // finiti gli "escludi" non si puo' piu'
    banishLevelUpChoice(s, 0);
    expect(banishLevelUpChoice(s, 0)).toBe(false);
  });
});
