import { describe, expect, it } from 'vitest';
import { createAbility, createInitialState, updateGame, upgradeAbility } from '../engine';
import { getAbilityInfo } from '../abilityInfo';
import { ACTIVE_ABILITIES, PASSIVE_ABILITIES } from '../../ui/catalog';
import type { AbilityType } from '../types';
import { DT, withSeed } from './helpers';

// Forza misurata in partite simulate (vita tolta ai nemici a parita' di livello e di momento, piu' una sfida col boss):
// 1 = arma media. Chi aggiunge o cambia un'arma aggiorna qui il valore e la rarita'.
const STRENGTH: Partial<Record<AbilityType, number>> = {
  void_lance: 2, prism_ray: 1.78, stellar_blackhole: 1.74, asteroid_fragment: 1.56, arc_slash: 1.44, photon_gun: 1.39, gravity_waves: 1.28, solar_beacon: 1.23, siege_turret: 1.22,
  ion_storm: 1.11, probe_x: 1.08, antimatter_bomb: 1.07, edge_saw: 1.04, kinetic_darts: 1.04, probe_y: 1.02, volt_arc: 0.97, drone_swarm: 0.91, gravity_field: 0.91,
  star_mines: 0.9, corrosive_nebula: 0.88, neutronium_boomerang: 0.88, plasma_flamethrower: 0.84, quantum_bounce: 0.83, homing_laser: 0.8, ion_gun: 0.78, meteor: 0.78, orbiting_satellites: 0.62,
  cryo_lance: 0.48, laser_swords: 0.44, energy_shield: 0.41,
};
const weight = (t: AbilityType) => getAbilityInfo(t).rarity;

/** Quante volte ogni potere nuovo compare nelle carte, su n passaggi di livello di una nave appena partita. */
function offers(n: number, tweak: (s: ReturnType<typeof createInitialState>) => void = () => {}): Map<string, number> {
  const seen = new Map<string, number>();
  withSeed(11, () => {
    const s = createInitialState('starter', 'normal'); tweak(s);
    for (let i = 0; i < n; i++) {
      s.levelUpPending = false; s.levelUpChoices = []; s.player.exp = s.player.expToNext = 1; s.enemies = []; s.waveTimer = 0; updateGame(s, DT);
      for (const c of s.levelUpChoices) if (c.type === 'ability') seen.set(c.abilityType!, (seen.get(c.abilityType!) || 0) + 1);
    }
  });
  return seen;
}

describe('rarita\' delle armi: le piu\' forti escono piu\' di rado', () => {
  it('ogni arma ha una forza misurata', () => { expect(new Set(Object.keys(STRENGTH))).toEqual(new Set(ACTIVE_ABILITIES)); });
  it('un\'arma nettamente piu\' forte e\' sempre piu\' rara', () => {
    for (const a of ACTIVE_ABILITIES) for (const b of ACTIVE_ABILITIES) if (STRENGTH[a]! > STRENGTH[b]! * 1.2) expect(weight(a), `${a} contro ${b}`).toBeLessThanOrEqual(weight(b));
    const strong = ACTIVE_ABILITIES.filter(t => STRENGTH[t]! >= 1.75), weak = ACTIVE_ABILITIES.filter(t => STRENGTH[t]! <= 0.8);
    for (const a of strong) for (const b of weak) expect(weight(a) * 4, `${a} contro ${b}`).toBeLessThanOrEqual(weight(b));
  });
  it('nelle carte vere le tre armi migliori compaiono almeno 3 volte meno di un\'arma media, ma compaiono', () => {
    const seen = offers(6000), mean = ACTIVE_ABILITIES.reduce((n, t) => n + (seen.get(t) || 0), 0) / ACTIVE_ABILITIES.length;
    for (const t of ['void_lance', 'prism_ray', 'stellar_blackhole']) { expect(seen.get(t) || 0, t).toBeGreaterThan(20); expect((seen.get(t) || 0) * 3, t).toBeLessThan(mean); }
  });
  it('la quota tra armi e poteri passivi resta quella di prima (circa due armi ogni passivo)', () => {
    const sum = (l: AbilityType[]) => l.reduce((n, t) => n + weight(t), 0), share = sum(ACTIVE_ABILITIES) / (sum(ACTIVE_ABILITIES) + sum(PASSIVE_ABILITIES));
    expect(share).toBeGreaterThan(0.61); expect(share).toBeLessThan(0.67);
  });
  it('la Fortuna Stellare rende piu\' frequenti le armi rare', () => {
    const rare = (m: Map<string, number>) => ['void_lance', 'prism_ray', 'stellar_blackhole', 'asteroid_fragment'].reduce((n, t) => n + (m.get(t) || 0), 0);
    expect(rare(offers(4000, s => { let a = createAbility('passive_stellar_fortune'); for (let i = 1; i < 10; i++) a = upgradeAbility(a); s.player.abilities.push(a); }))).toBeGreaterThan(rare(offers(4000)) * 1.5);
  });
});
