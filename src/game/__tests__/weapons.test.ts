import { describe, expect, it } from 'vitest';
import { createAbility, renderGame, updateGame, upgradeAbility } from '../engine';
import { drawBaseProjectile } from '../weaponFx';
import type { AbilityType, ProjectileType } from '../types';
import { DT, emptyState, fakeCtx, place, withFixedRandom } from './helpers';

/** Danno totale in 6 secondi al livello 5 contro 7 nemici fermi, misurato prima di rifare la grafica (+ = arma evoluta). */
const DAMAGE: Record<string, number> = {"photon_gun":155.1,"ion_gun":155.1,"drone_swarm":389.4,"gravity_waves":349,"void_lance":853.1,"cryo_lance":191.9,"energy_shield":0,"asteroid_fragment":302.4,"antimatter_bomb":595.1,"laser_swords":998.5,"homing_laser":290.8,"kinetic_darts":349,"meteor":698,"neutronium_boomerang":610.7,"orbiting_satellites":297.6,"plasma_flamethrower":1153.6,"gravity_field":436.2,"corrosive_nebula":510.7,"quantum_bounce":465.3,"ion_storm":437.9,"stellar_blackhole":1025,"probe_x":213.3,"probe_y":193.9,"prism_ray":614.2,"arc_slash":407.1,"photon_gun+":155.1,"ion_gun+":155.1,"drone_swarm+":389.4,"gravity_waves+":349,"void_lance+":853.1,"cryo_lance+":191.9,"energy_shield+":0,"asteroid_fragment+":349,"antimatter_bomb+":595.1,"laser_swords+":998.5,"homing_laser+":329.6,"kinetic_darts+":372.2,"meteor+":698,"neutronium_boomerang+":610.7,"orbiting_satellites+":297.6,"plasma_flamethrower+":1180.7,"gravity_field+":436.2,"corrosive_nebula+":510.7,"quantum_bounce+":465.3,"ion_storm+":437.9,"stellar_blackhole+":1025,"probe_x+":1279.6,"probe_y+":1357.1,"prism_ray+":614.2,"arc_slash+":1686.7};
const TARGETS = [[120, 0], [0, 150], [-170, 60], [90, -140], [260, 210], [71, 71], [30, -35]];

function scene(key: string) {
  const evolved = key.endsWith('+');
  const s = emptyState(); s.nextBossWave = undefined; s.bossSpawnCount = undefined;
  let a = createAbility(key.replace('+', '') as AbilityType);
  for (let i = 0; i < 4; i++) a = upgradeAbility(a);
  a.evolved = evolved; s.player.abilities = [a];
  const enemies = TARGETS.map(([x, y]) => place(s, 'star_raider', x, y, { hp: 1e7, maxHp: 1e7, speed: 0 }));
  return { s, enemies };
}

describe('armi attive', () => {
  it('la grafica nuova non cambia i danni', () => withFixedRandom(() => {
    for (const key of Object.keys(DAMAGE)) {
      const { s, enemies } = scene(key);
      for (let i = 0; i < 360; i++) { s.player.hp = s.player.maxHp; updateGame(s, DT); }
      expect(enemies.reduce((n, e) => n + 1e7 - e.hp, 0), key).toBeCloseTo(DAMAGE[key], 0);
    }
  }));

  it('si disegnano senza errori, base ed evolute, anche in modalita\' leggera', () => withFixedRandom(() => {
    for (const key of Object.keys(DAMAGE)) for (const low of [false, true]) {
      const { s } = scene(key); s.lowFx = low; s.player.shieldHits = 3;
      for (let i = 0; i < 240; i++) { s.player.hp = s.player.maxHp; updateGame(s, DT); if (i % 8 === 0) renderGame(fakeCtx(), s, 1280, 720, 'it', true); }
    }
  }));

  it('ogni proiettile delle armi ha un disegno suo', () => {
    const types: ProjectileType[] = ['photon_shot', 'ion_shot', 'homing_laser_beam', 'kinetic_dart', 'cryo_beam', 'asteroid_frag', 'meteor_proj', 'boomerang_proj', 'quantum_bounce_proj', 'lightning_bolt', 'probe_laser_red', 'probe_laser_blue', 'enemy_bullet', 'boss_bolt'];
    const looks = types.map(type => {
      const log: string[] = [];
      const drawn = drawBaseProjectile(fakeCtx(log), { id: 'p', pos: { x: 10, y: 20 }, vel: { x: 300, y: 40 }, radius: 8, hp: 1, maxHp: 1, damage: 1, fromPlayer: true, lifetime: 1, maxLifetime: 2, type, color: '#33aaff', trail: [{ x: 0, y: 18 }, { x: 5, y: 19 }] }, emptyState());
      expect(drawn, type).toBe(true);
      return log.join('|');
    });
    // le sonde sparano lo stesso raggio in due colori, i proiettili dei nemici condividono l'aspetto "pericolo"
    expect(new Set(looks).size).toBeGreaterThanOrEqual(types.length - 2);
  });
});
