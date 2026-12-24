import { describe, expect, it } from 'vitest';
import { renderGame, spawnEnemy, updateGame } from '../engine';
import { enemyPose, frontGuard, steerEnemy } from '../enemyAI';
import { enemyPool, isVeteran, VETERAN_EXP, VETERAN_HP } from '../waves';
import type { EnemyType } from '../types';
import { DT, emptyState, fakeCtx, place, run, withFixedRandom } from './helpers';

const NORMAL: EnemyType[] = ['asteroid_small', 'asteroid_medium', 'asteroid_large', 'drone_sentinel', 'star_raider', 'void_crawler', 'nebula_wraith', 'cosmic_leech', 'star_jelly', 'void_worm', 'star_beetle', 'cosmic_moth', 'void_stinger', 'star_scorpion', 'cosmic_crab', 'void_spider', 'star_fish', 'cosmic_squid', 'kamikaze', 'parasite'];

/** Distanza percorsa dal nemico in un secondo di gioco, a partire da adesso. */
const travel = (s: ReturnType<typeof emptyState>, e: { pos: { x: number; y: number } }) => { let d = 0; for (let i = 0; i < 60; i++) { const x = e.pos.x, y = e.pos.y; updateGame(s, DT); d += Math.hypot(e.pos.x - x, e.pos.y - y); } return d; };

describe('movimento dei nemici', () => {
  it('ognuno raggiunge un giocatore fermo in un tempo simile a prima', () => {
    for (const type of NORMAL) for (let rep = 0; rep < 3; rep++) {
      const s = emptyState(); s.player.hp = s.player.maxHp = 1e9; s.eventWave = 1;
      const e = place(s, type, 700, 0, { hp: 1e9, maxHp: 1e9 });
      const old = (700 - e.radius - s.player.radius) / (e.speed * (e.pattern === 'kamikaze' ? 1.5 : 1));
      let t = 0; const hp = s.player.hp;
      while (t < old * 3 && s.player.hp >= hp) { s.waveTimer = 0; s.enemies = [e]; updateGame(s, DT); t += DT; }
      expect(t / old, `${type} lento`).toBeLessThan(1.6);
      expect(t / old, `${type} veloce`).toBeGreaterThan(0.6);
    }
  });

  it('le famiglie si muovono in modo diverso tra loro', () => withFixedRandom(() => {
    const paths = new Map<string, string>();
    for (const type of ['void_worm', 'cosmic_moth', 'void_spider', 'cosmic_squid', 'star_raider', 'star_scorpion', 'cosmic_crab', 'void_crawler'] as EnemyType[]) {
      const s = emptyState(); s.eventWave = 1; const e = place(s, type, 300, 0, { speed: 60, hp: 1e9 });
      const path: string[] = []; for (let i = 0; i < 150; i++) { s.player.pos.y += 1.5; updateGame(s, DT); // il giocatore si sposta: chi vira lentamente resta indietro
        if (i % 15 === 0) path.push(`${Math.round(e.pos.x / 6)},${Math.round(e.pos.y / 6)}`); }
      paths.set(path.join(' '), type);
    }
    expect(paths.size).toBe(8);
  }));

  it('congelati o in stasi restano fermi, anche a meta\' di un balzo', () => {
    for (const type of NORMAL) for (const how of ['freeze', 'stasis'] as const) {
      const s = emptyState(); s.eventWave = 1; s.player.hp = s.player.maxHp = 1e9;
      const e = place(s, type, 260, 0, { hp: 1e9, maxHp: 1e9 });
      run(s, 0.9); // alcuni stanno gia' caricando il balzo
      if (how === 'freeze') { e.baseSpeed = e.speed; e.speed = 0; e.freezeTimer = 5; } else s.stasisTimer = 5;
      updateGame(s, DT); e.vel = { x: 0, y: 0 };
      expect(travel(s, e), `${type} ${how}`).toBeLessThan(2);
    }
  });

  it('uno spettro congelato o in stasi mentre e\' trasparente si puo\' colpire', () => {
    for (const how of ['freeze', 'stasis'] as const) {
      const s = emptyState(); s.eventWave = 1; s.player.hp = s.player.maxHp = 1e9;
      const e = place(s, 'nebula_wraith', 500, 0, { hp: 1e9, maxHp: 1e9 }) as ReturnType<typeof place> & { __intangible?: boolean };
      for (let i = 0; i < 300 && !e.__intangible; i++) updateGame(s, DT);
      expect(e.__intangible).toBe(true);
      if (how === 'freeze') { e.baseSpeed = e.speed; e.speed = 0; e.freezeTimer = 5; } else s.stasisTimer = 5;
      updateGame(s, DT);
      expect(e.__intangible, how).toBe(false);
    }
  });

  it('i nemici di Natale si muovono come prima', () => {
    const s = emptyState('christmas');
    for (const type of ['xmas_snowman', 'xmas_gingerbread', 'xmas_bauble', 'xmas_elf_fighter', 'xmas_candy_swarm', 'xmas_reindeer'] as EnemyType[]) {
      const e = spawnEnemy(s, type);
      expect(steerEnemy(s, e, DT, { x: 1, y: 0 }), type).toBe(false);
      expect(enemyPose(e, 1), type).toBeNull();
    }
  });

  it('il granchio in guardia para i colpi di fronte, non quelli alle spalle', () => {
    const s = emptyState(); s.eventWave = 1; const e = place(s, 'cosmic_crab', 300, 0, { hp: 1e9, maxHp: 1e9 });
    const seen = new Set<number>();
    for (let i = 0; i < 60 * 5; i++) { updateGame(s, DT); const a = Math.atan2(-e.pos.y, -e.pos.x); seen.add(frontGuard(e, -Math.cos(a), -Math.sin(a))); expect(frontGuard(e, Math.cos(a), Math.sin(a))).toBe(1); }
    expect([...seen].sort()).toEqual([0.35, 1]); // a volte in guardia, a volte scoperto
    expect(frontGuard(spawnEnemy(s, 'star_raider'), 1, 0)).toBe(1);
  });

  it('tutti si disegnano senza errori mentre si muovono', () => {
    const s = emptyState(); s.eventWave = 1; s.player.hp = s.player.maxHp = 1e9;
    NORMAL.concat('star_destroyer', 'imperial_probe', 'guardian', 'swarm').forEach((t, i) => place(s, t, Math.cos(i) * 280, Math.sin(i) * 280, { hp: 1e9, maxHp: 1e9 }));
    for (let i = 0; i < 300; i++) { updateGame(s, DT); if (i % 6 === 0) renderGame(fakeCtx(), s, 1280, 720, 'it', true); }
  });
});

describe('gruppi di ondata', () => {
  const LATE: EnemyType[] = ['asteroid_large', 'void_worm', 'cosmic_squid', 'void_spider', 'star_destroyer', 'imperial_probe', 'kamikaze', 'guardian', 'parasite']; // unico gruppo dal minuto 3, prima della modifica

  it('nei primi 3 minuti sono sempre piu\' vari, poi cambiano ogni 2 ondate', () => {
    expect(enemyPool(10, 1)).toContain('swarm');
    const late = [7, 9, 11, 13].map(w => enemyPool(w * 30, w).slice().sort().join());
    expect(new Set(late).size).toBe(4);
    for (const w of [7, 9, 11, 13]) expect(enemyPool(w * 30, w)).toEqual(enemyPool(w * 30, w + 1));
    expect(enemyPool(15 * 30, 15)).toEqual(enemyPool(7 * 30, 7)); // poi si ricomincia
  });

  it('vita ed esperienza medie restano vicine a prima', () => {
    const avg = (types: EnemyType[], wave: number, veterans: boolean) => {
      const s = emptyState(); s.wave = wave; let hp = 0, exp = 0;
      for (const t of types) { const e = spawnEnemy(s, t), v = veterans && isVeteran(t, wave * 30); hp += e.maxHp * (v ? VETERAN_HP : 1); exp += e.expValue * (v ? VETERAN_EXP : 1); }
      return { hp: hp / types.length, exp: exp / types.length };
    };
    for (const wave of [7, 9, 11, 13, 21, 23, 25, 27, 35]) {
      const now = avg(enemyPool(wave * 30, wave), wave, true), was = avg(LATE, wave, false);
      expect(now.hp / was.hp, `vita, ondata ${wave}`).toBeGreaterThan(0.75); expect(now.hp / was.hp, `vita, ondata ${wave}`).toBeLessThan(1.25);
      expect(now.exp / was.exp, `esperienza, ondata ${wave}`).toBeGreaterThan(0.75); expect(now.exp / was.exp, `esperienza, ondata ${wave}`).toBeLessThan(1.25);
    }
  });

  it('ogni tipo di nemico normale compare in almeno un gruppo', () => {
    const all = new Set<EnemyType>(); for (let w = 1; w <= 20; w++) for (const t of enemyPool(w * 30 - 20, w)) all.add(t);
    for (const t of NORMAL) expect([...all], t).toContain(t);
  });
});
