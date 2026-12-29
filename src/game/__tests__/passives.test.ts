import { describe, expect, it } from 'vitest';
import { applyLevelUpChoice, createAbility, createInitialState, abilityMaxLevel, renderGame, spawnEnemy, updateGame, upgradeAbility, barTop, applyPassiveAbilities } from '../engine';
import { evolveAbility } from '../progression';
import { PASSIVE_ABILITIES } from '../../ui/catalog';
import type { AbilityType, GameState, Player } from '../types';
import { DT, fakeCtx, withSeed } from './helpers';

/** Partita con un'arma (livello 6) e un potere passivo al livello chiesto. */
function setup(weapon: AbilityType | null, passive: AbilityType | null, level = 5, evolved = false): GameState {
  const s = createInitialState('starter', 'normal');
  s.player.abilities = [];
  if (weapon) { let a = createAbility(weapon); for (let i = 0; i < (evolved ? 9 : 5); i++) a = upgradeAbility(a); if (evolved) evolveAbility(a); s.player.abilities.push(a); }
  if (passive) { let a = createAbility(passive); for (let i = 1; i < level; i++) a = upgradeAbility(a); s.player.abilities.push(a); }
  applyPassiveAbilities(s.player);
  s.enemies = []; s.crates = [];
  return s;
}
function target(s: GameState, x = 220, y = 0) { const e = spawnEnemy(s, 'void_spider'); e.pos = { x: s.player.pos.x + x, y: s.player.pos.y + y }; e.hp = e.maxHp = 1e7; e.speed = 0; e.damage = 0; s.enemies.push(e); return e; }
/** Primo attacco dell'arma: si va avanti finche' `look` trova qualcosa. */
function first<T>(s: GameState, look: (s: GameState) => T[]): T[] {
  for (let i = 0; i < 60 * 8; i++) { s.waveTimer = 0; updateGame(s, DT); const r = look(s); if (r.length) return r; }
  return [];
}
const shots = (type: string) => (s: GameState) => s.projectiles.filter(p => p.type === type && p.fromPlayer);

describe('poteri passivi: a ogni livello danno quello che dicono', () => {
  const RULES: [AbilityType, (p: Player) => number, number, number][] = [
    // potere, valore letto, valore senza potere, quanto aggiunge ogni livello
    ['passive_fusion_core', p => p.weaponPower, 1, 0.1], ['passive_plating', p => p.armor, 0, 3], ['passive_neutronium_heart', p => p.maxHealthBonus, 0, 0.2],
    ['passive_regen_core', p => p.regenPerSecond, 0, 1], ['passive_void_tome', p => p.cooldownReduction, 0, 0.1], ['passive_stellar_candelabrum', p => p.areaBonus, 0, 0.1],
    ['passive_kinetic_accelerator', p => p.projectileSpeedBonus, 0, 0.1], ['passive_quantum_binder', p => p.durationBonus, 0, 0.1], ['passive_molecular_replicator', p => p.projectileCountBonus, 0, 0.2],
    ['passive_ionic_thrusters', p => p.moveSpeedBonus, 0, 0.1], ['passive_gravity_field', p => p.pickupRangeBonus, 0, 0.1], ['passive_stellar_fortune', p => p.luckBonus, 0, 0.1],
    ['passive_galactic_crown', p => p.expBonus, 0, 0.1], ['passive_quantum_reactor', p => p.areaBonus, 0, 0.08], ['passive_pulsar_heart', p => p.expBonus, 0, 0.12], ['passive_galactic_coin', p => p.coinBonus, 0, 0.1],
  ];
  it('tutti i 17 poteri sono controllati', () => { expect(new Set([...RULES.map(r => r[0]), 'passive_cosmic_dust'])).toEqual(new Set(PASSIVE_ABILITIES)); });
  for (const [type, read, , step] of RULES) it(type, () => {
    const base = read(setup(null, null).player);
    for (let l = 1; l <= abilityMaxLevel(type); l++) expect(read(setup(null, type, l).player) - base, `livello ${l}`).toBeCloseTo(step * l, 5);
  });
});

describe('livelli', () => {
  it('una scelta rimasta aperta non porta l\'arma oltre il massimo (scrigno raddoppiato durante il passaggio di livello)', () => {
    for (const type of ['photon_gun', 'passive_plating'] as const) {
      const s = setup(null, null); let a = createAbility(type); while (a.level < a.maxLevel) a = upgradeAbility(a); s.player.abilities = [a]; const before = { ...a };
      s.levelUpPending = true; applyLevelUpChoice(s, { type: 'upgrade', abilityType: type, name: '', description: '', icon: '', color: '#fff' });
      expect(s.player.abilities[0].level, type).toBe(before.maxLevel); expect(s.player.abilities[0].damage, type).toBe(before.damage); expect(s.levelUpPending, type).toBe(false);
    }
  });
});

describe('i poteri valgono per ogni arma che spara', () => {
  const FIRES: [AbilityType, (s: GameState) => unknown[]][] = [
    ['asteroid_fragment', shots('asteroid_frag')], ['meteor', shots('meteor_proj')], ['cryo_lance', shots('cryo_beam')], ['neutronium_boomerang', shots('boomerang_proj')], ['drone_swarm', s => s.drones],
    ['photon_gun', shots('photon_shot')], ['ion_gun', shots('ion_shot')], ['homing_laser', shots('homing_laser_beam')], ['kinetic_darts', shots('kinetic_dart')], ['void_lance', shots('void_lance')], ['quantum_bounce', shots('quantum_bounce_proj')], ['prism_ray', shots('prism_ray')],
  ];
  for (const [w, look] of FIRES) it(`Replicatore: ${w} al massimo raddoppia i colpi`, () => withSeed(5, () => {
    const count = (p: AbilityType | null) => { const s = setup(w, p); target(s); return first(s, look).length; };
    const base = count(null); expect(base).toBeGreaterThan(0); expect(count('passive_molecular_replicator')).toBe(base * 2);
  }));
  it('le copie non partono una sopra l\'altra', () => withSeed(5, () => {
    for (const [w, look] of FIRES.slice(0, 5)) { const s = setup(w, 'passive_molecular_replicator'); target(s); const l = first(s, look) as { pos: { x: number; y: number }; vel: { x: number; y: number } }[]; expect(new Set(l.map(p => [p.pos.x, p.pos.y, p.vel.x, p.vel.y].map(v => v.toFixed(1)).join())).size, w).toBe(l.length); }
  }));
  it('Replicatore: lo sciame tiene in volo piu\' droni, i nuovi non cancellano quelli ancora utili', () => {
    const most = (p: AbilityType | null) => withSeed(3, () => { const s = setup('drone_swarm', p, 5, true); let m = 0; for (let i = 0; i < 60 * 12; i++) { s.waveTimer = 0; s.enemies = []; const e = target(s, 700); s.enemies = [e]; updateGame(s, DT); m = Math.max(m, s.drones.length); } return m; });
    const base = most(null); expect(base).toBeLessThanOrEqual(15); expect(most('passive_molecular_replicator')).toBe(base * 2);
  });
  it('Replicatore: i fulmini in piu\' della tempesta non cancellano i primi', () => withSeed(4, () => {
    const s = setup('ion_storm', 'passive_molecular_replicator', 5, true); target(s); expect(first(s, q => q.stormHitboxes).length).toBe((2 + 10) * 2);
  }));
  it('la nebulosa non fa sparire bombe e buchi neri prima del tempo', () => withSeed(4, () => {
    const s = setup('corrosive_nebula', 'passive_void_tome', 5, true); for (const w of ['antimatter_bomb', 'stellar_blackhole'] as const) { let a = createAbility(w); for (let i = 0; i < 9; i++) a = upgradeAbility(a); s.player.abilities.push(a); }
    applyPassiveAbilities(s.player); const early: string[] = []; let live = new Map<string, { t: number; max: number; src: string }>();
    for (let i = 0; i < 60 * 25; i++) {
      s.waveTimer = 0; if (!s.enemies.length) target(s); updateGame(s, DT); const now = new Map<string, { t: number; max: number; src: string }>();
      for (const q of s.nebulaPools) if (q.source) now.set(q.id, { t: q.lifetime, max: q.maxLifetime, src: q.source });
      for (const [id, q] of live) if (!now.has(id) && q.t < q.max - 0.1) early.push(q.src);
      live = now;
    }
    expect(early).toEqual([]);
  }));
  it('Acceleratore: anche i frammenti d\'asteroide volano piu\' veloci', () => {
    const speed = (p: AbilityType | null) => { const s = setup('asteroid_fragment', p); target(s); const v = shots('asteroid_frag'); const q = first(s, v)[0]; return Math.hypot(q.vel.x, q.vel.y); };
    expect(speed('passive_kinetic_accelerator')).toBeCloseTo(speed(null) * 1.5, 0);
  });
  it('Candelabro: cresce l\'esplosione di meteora e lancia criogenica e la grandezza dei frammenti', () => {
    const read = (w: AbilityType, t: string, k: 'aoeRadius' | 'radius', p: AbilityType | null) => { const s = setup(w, p); target(s); return first(s, shots(t))[0][k]!; };
    for (const [w, t, k] of [['meteor', 'meteor_proj', 'aoeRadius'], ['cryo_lance', 'cryo_beam', 'aoeRadius'], ['asteroid_fragment', 'asteroid_frag', 'radius']] as const) expect(read(w, t, k, 'passive_stellar_candelabrum'), w).toBeCloseTo(read(w, t, k, null) * 1.5, 3);
  });
});

describe('aspetto: difetti corretti', () => {
  const paint = (s: GameState) => { const log: string[] = []; renderGame(fakeCtx(log), s, 1280, 720, 'en', true); return log; };
  it('la meteora evoluta segna a terra dove cadra\'', () => {
    const s = setup('meteor', null, 1, true); target(s); expect(first(s, shots('meteor_proj')).length).toBeGreaterThan(0);
    const m = shots('meteor_proj')(s)[0], R = (m.aoeRadius || 0) * 1.5; expect(paint(s).some(l => { const n = /^ellipse\(([^)]*)\)/.exec(l); if (!n) return false; const v = n[1].split(',').map(Number); return v[2] > (m.aoeRadius || 0) * 0.95 && v[2] <= R + 1; })).toBe(true);
  });
  it('la barra della vita sta sopra la testa di boss e mini boss, non davanti', () => {
    const s = setup(null, null);
    for (const type of ['boss_krampus', 'boss_santa', 'boss_cthulhu', 'boss_death_star', 'mini_nutcracker', 'mini_warden', 'mini_dark_tree'] as const) { const e = spawnEnemy(s, type); expect(barTop(e), type).toBeLessThan(-e.radius * 1.1 - 6); }
  });
  it('nuvole, bombe, buchi neri e squarci stanno a terra: non coprono nemici e numeri dei danni', () => {
    for (const w of ['corrosive_nebula', 'antimatter_bomb', 'stellar_blackhole'] as const) {
      const s = setup(w, null); target(s); first(s, q => q.nebulaPools); s.nebulaPools = s.nebulaPools.slice(0, 1); s.nebulaPools[0].lifetime = 0.5; s.nebulaPools[0].pos = { x: s.player.pos.x + 60, y: s.player.pos.y + 7.25 };
      const y = (s.player.pos.y + 7.25).toFixed(3), log = paint(s), pool = log.findIndex(l => l.startsWith('arc(') && l.includes(`,${y},`) || l.startsWith('translate(') && l.includes(`,${y})`)), shadow = log.findIndex(l => l === 'fillStyle=rgba(0, 0, 8, 0.38)');
      expect(shadow, w).toBeGreaterThan(-1);
      const late = log.slice(shadow).filter(l => l.startsWith('arc(') && l.includes(`,${y},`)).length; expect(pool >= 0 ? pool : 0, w).toBeLessThan(shadow); expect(late, `${w}: disegnato anche sopra`).toBe(0);
    }
  });
});
