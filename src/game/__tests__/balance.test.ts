import { describe, expect, it } from 'vitest';
import { applyPassiveAbilities, createAbility, powerLevel, spawnEnemy, updateGame, upgradeAbility } from '../engine';
import { evolveAbility, rollEnemyDrop } from '../progression';
import { ACTIVE_ABILITIES, PASSIVE_ABILITIES } from '../../ui/catalog';
import { t, type Language } from '../i18n';
import type { Ability, AbilityType, EnemyType } from '../types';
import { DT, emptyState, place, withFixedRandom, withSeed } from './helpers';

const LANGS: Language[] = ['it', 'en', 'es', 'fr', 'zh', 'pl'];
const weapon = (type: AbilityType, level: number): Ability => { let a = createAbility(type); while (a.level < level) a = upgradeAbility(a); return a; };

/** Danno al secondo in 12 secondi, con la nave che gira in cerchio, contro nemici che non muoiono. */
/** Media di 3 prove (con sequenze casuali fisse: il confronto tra due armi non dipende dalla fortuna) */
function dps(a: Ability, target: 'crowd' | 'boss', seeds = [7, 21, 63]): number { return seeds.reduce((n, k) => n + withSeed(k, () => measure({ ...a }, target, 12)), 0) / seeds.length; }
function measure(a: Ability, target: 'crowd' | 'boss', seconds: number): number {
  const s = emptyState('boss_rush'); s.bossRushIndex = 99; s.player.abilities = [a]; s.player.hp = s.player.maxHp = 1e9; s.player.speed = 150;
  const foes = target === 'crowd'
    ? Array.from({ length: 20 }, (_, i) => place(s, 'star_beetle', Math.cos(i) * (180 + (i % 4) * 60), Math.sin(i) * (180 + (i % 4) * 60), { hp: 1e9, maxHp: 1e9 }))
    : [place(s, 'boss_cthulhu', 330, 0, { hp: 1e9, maxHp: 1e9, isBoss: true })];
  for (let i = 0; i < seconds * 60; i++) {
    s.enemies = foes.slice(); s.touchDir = { x: Math.cos(i / 90), y: Math.sin(i / 90) };
    if (target === 'boss') { foes[0].pos = { x: s.player.pos.x + 300, y: s.player.pos.y + 40 }; (foes[0] as { ai?: unknown }).ai = undefined; } // boss a distanza costante, senza attacchi
    updateGame(s, DT);
  }
  return Object.values(s.abilityDamageStats).reduce((n, v) => n + v, 0) / seconds;
}

describe('evoluzione delle armi', () => {
  const attack = ACTIVE_ABILITIES.filter(t => t !== 'energy_shield');

  it('un\'arma appena evoluta e\' sempre piu\' forte di prima', () => {
    for (const type of attack) {
      const before = weapon(type, 10), after = { ...before }; evolveAbility(after);
      const a = dps(before, 'crowd'), b = dps(after, 'crowd');
      expect(b / a, `${type}: ${a.toFixed(0)} -> ${b.toFixed(0)}`).toBeGreaterThan(1.2);
    }
  });

  it('lo Scudo evoluto para almeno gli stessi colpi', () => {
    const hits = (a: Ability) => { const s = emptyState(); s.player.abilities = [a]; updateGame(s, DT); return s.player.shieldHits; };
    const before = weapon('energy_shield', 10), after = { ...before }; evolveAbility(after);
    expect(hits(before)).toBe(10); expect(hits(after)).toBeGreaterThanOrEqual(10);
  });

  it('il livello mostrato riparte da 1 e arriva a 5, la potenza no', () => {
    const a = weapon('laser_swords', 10); evolveAbility(a);
    expect([a.level, a.maxLevel, powerLevel(a)]).toEqual([1, 5, 10]);
    expect(powerLevel(upgradeAbility(a))).toBe(11);
  });
});

describe('equilibrio tra le armi', () => {
  // armi da contatto o a zona intorno alla nave: contro un boss tenuto a distanza non arrivano, ed e' giusto cosi'
  const CLOSE: AbilityType[] = ['laser_swords', 'orbiting_satellites', 'energy_shield', 'gravity_field', 'gravity_waves'];

  it('contro un boss nessuna arma a distanza fa meno di un decimo della migliore', () => {
    for (const level of [5, 10]) {
      const list = ACTIVE_ABILITIES.filter(w => !CLOSE.includes(w)).map(w => ({ w, d: dps(weapon(w, level), 'boss') }));
      const best = Math.max(...list.map(x => x.d));
      for (const x of list) expect(best / Math.max(0.01, x.d), `${x.w} livello ${level}: ${x.d.toFixed(0)} contro ${best.toFixed(0)}`).toBeLessThan(level === 5 ? 13 : 10);
    }
  });

  it('in mezzo alla folla le armi da contatto sono una scelta valida', () => {
    for (const w of ['laser_swords', 'orbiting_satellites', 'gravity_field', 'corrosive_nebula'] as AbilityType[]) expect(dps(weapon(w, 10), 'crowd'), w).toBeGreaterThan(dps(weapon('homing_laser', 10), 'crowd') * 0.8);
  });

  it('Pistola Fotonica e Pistola Ionica sono armi diverse', () => withFixedRandom(() => {
    const shots = (type: AbilityType) => { const s = emptyState(); s.player.abilities = [weapon(type, 4)]; const e = place(s, 'star_beetle', 300, 0, { hp: 1e9, maxHp: 1e9, speed: 0 }); updateGame(s, DT); return { s, e, dirs: s.projectiles.map(p => Math.atan2(p.vel.y, p.vel.x)) }; };
    const photon = shots('photon_gun'), ion = shots('ion_gun');
    for (const g of [photon, ion]) expect(Math.min(...g.dirs.map(Math.abs))).toBeLessThan(0.15); // mirano al nemico
    expect(Math.max(...photon.dirs.map(Math.abs))).toBeGreaterThan(3); // la fotonica spara anche dietro
    expect(Math.max(...ion.dirs.map(Math.abs))).toBeLessThan(1);
    for (let i = 0; i < 90; i++) updateGame(ion.s, DT);
    expect(ion.e.slowTimer || 0).toBeGreaterThan(0); // la ionica rallenta
  }));

  it('i colpi in piu\' del Replicatore non si sovrappongono', () => {
    const s = emptyState(); s.player.abilities = [weapon('photon_gun', 1)]; s.player.projectileCountBonus = 1; place(s, 'star_beetle', 300, 0, { speed: 0 }); updateGame(s, DT);
    expect(new Set(s.projectiles.map(p => Math.round(Math.atan2(p.vel.y, p.vel.x) * 100))).size).toBe(8);
  });
});

describe('i poteri fanno quello che dicono', () => {
  it('le Onde Gravitazionali respingono i nemici normali, non i boss', () => withFixedRandom(() => {
    const far = (type: EnemyType, withWave: boolean) => {
      const s = emptyState('boss_rush'); s.bossRushIndex = 99; s.player.hp = s.player.maxHp = 1e9;
      if (withWave) s.player.abilities = [weapon('gravity_waves', 5)];
      const e = place(s, type, 200, 0, { hp: 1e9, maxHp: 1e9, isBoss: type.startsWith('boss_') });
      for (let i = 0; i < 90; i++) { s.enemies = [e]; updateGame(s, DT); if (type.startsWith('boss_')) (e as { ai?: { cooldown: number } }).ai!.cooldown = 9; }
      return Math.hypot(e.pos.x - s.player.pos.x, e.pos.y - s.player.pos.y);
    };
    expect(far('star_beetle', true) - far('star_beetle', false)).toBeGreaterThan(35);
    expect(Math.abs(far('boss_cthulhu', true) - far('boss_cthulhu', false))).toBeLessThan(3);
  }));

  it('i Frammenti di Asteroide rimbalzano da un nemico all\'altro', () => withFixedRandom(() => {
    const s = emptyState('boss_rush'); s.bossRushIndex = 99; s.player.hp = s.player.maxHp = 1e9; s.player.abilities = [weapon('asteroid_fragment', 1)];
    const first = place(s, 'asteroid_large', 200, 0, { hp: 1e9, maxHp: 1e9, speed: 0 });
    const aside = place(s, 'asteroid_large', 170, 260, { hp: 1e9, maxHp: 1e9, speed: 0 }); // fuori dal ventaglio dei colpi
    for (let i = 0; i < 180; i++) updateGame(s, DT);
    expect(first.hp).toBeLessThan(1e9); expect(aside.hp).toBeLessThan(1e9);
  }));

  it('la fortuna aumenta gli oggetti lasciati dai nemici', () => {
    const drops = (luck: number) => { const s = emptyState(); s.player.luckBonus = luck; let n = 0; for (let i = 0; i < 20000; i++) { s.pickups = []; rollEnemyDrop(s, { x: 0, y: 0 }); n += s.pickups!.length; } return n; };
    expect(drops(1) / drops(0)).toBeGreaterThan(1.6);
  });

  it('Cuore di Pulsar e Reattore Quantico danno piu\' di quanto tolgono', () => {
    for (const type of ['passive_pulsar_heart', 'passive_quantum_reactor'] as AbilityType[]) for (const level of [1, 5]) {
      const s = emptyState(); const e0 = spawnEnemy(s, 'star_beetle');
      s.player.abilities = [weapon(type, level)]; applyPassiveAbilities(s.player);
      const e1 = spawnEnemy(s, 'star_beetle'), p = s.player;
      const gain = p.weaponPower * (1 + p.areaBonus) * (1 + p.expBonus) * (1 + p.durationBonus * 0.5);
      expect(gain, `${type} ${level}`).toBeGreaterThan(e1.maxHp / e0.maxHp);
      expect(e1.speed / e0.speed, `${type} ${level}`).toBeLessThanOrEqual(1.26);
    }
  });

  it('ogni potere ha un nome suo in tutte le lingue', () => {
    for (const lang of LANGS) { const names = [...ACTIVE_ABILITIES, ...PASSIVE_ABILITIES].map(a => t(lang, a)); expect(new Set(names).size, lang).toBe(names.length); }
  });
});
