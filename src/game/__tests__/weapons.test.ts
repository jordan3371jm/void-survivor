import { describe, expect, it } from 'vitest';
import { createAbility, renderGame, updateGame, upgradeAbility } from '../engine';
import { drawBaseProjectile } from '../weaponFx';
import { ACTIVE_ABILITIES } from '../../ui/catalog';
import type { AbilityType, ProjectileType } from '../types';
import { DT, emptyState, fakeCtx, place, withFixedRandom } from './helpers';

const KEYS = ACTIVE_ABILITIES.flatMap(w => [w, `${w}+`]); // + = arma evoluta
const TARGETS = [[120, 0], [0, 150], [-170, 60], [90, -140], [260, 210], [71, 71], [30, -35]];

function scene(key: string) {
  const evolved = key.endsWith('+');
  const s = emptyState(); s.nextBossWave = undefined; s.bossSpawnCount = undefined;
  let a = createAbility(key.replace('+', '') as AbilityType);
  for (let i = 0; i < 4; i++) a = upgradeAbility(a);
  a.evolved = evolved; s.player.abilities = [a];
  for (const [x, y] of TARGETS) place(s, 'star_raider', x, y, { hp: 1e7, maxHp: 1e7, speed: 0 });
  return { s };
}

describe('armi attive', () => {
  it('si disegnano senza errori, base ed evolute, anche in modalita\' leggera', () => withFixedRandom(() => {
    for (const key of KEYS) for (const low of [false, true]) {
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
