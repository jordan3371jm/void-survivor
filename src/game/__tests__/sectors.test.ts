import { describe, expect, it } from 'vitest';
import * as E from '../engine';
import { SECTORS, SECTOR_COUNT, sectorName, sectorUnlocked, winSector } from '../sectors';
import { sceneryIndex, SCENERIES } from '../scenery';
import type { EnemyType, GameState } from '../types';
import { DT, withSeed } from './helpers';

const start = (sector: number): GameState => { const s = E.createInitialState('starter', 'sectors', sector); s.player.hp = s.player.maxHp = 1e9; return s; };
/** Gioca un settore intero togliendo di mezzo i boss dopo `kill` secondi e raccogliendo cosa e' comparso. */
function playThrough(sector: number, kill = 3) {
  return withSeed(sector + 1, () => {
    const s = start(sector), bosses: { type: EnemyType; at: number; hp: number }[] = [], minis: { type: EnemyType; at: number; hp: number }[] = [], types = new Set<EnemyType>(), seen = new Map<string, number>();
    for (let i = 0; i < 600 / DT && !s.gameOver; i++) {
      if (s.levelUpPending) E.applyLevelUpChoice(s, s.levelUpChoices[0]); s.chestPending = null;
      for (const e of s.enemies) {
        if (e.isBoss || e.isMini) { if (!seen.has(e.id)) { seen.set(e.id, s.time); (e.isBoss ? bosses : minis).push({ type: e.type, at: s.time, hp: e.maxHp }); } if (s.time - seen.get(e.id)! > kill) e.hp = 0; }
        else { types.add(e.type); if (i % 40 === 0) e.hp = 0; }
      }
      E.updateGame(s, DT);
    }
    return { s, bosses, minis, types };
  });
}

describe('Settori', () => {
  const all = SECTORS.map((_, i) => playThrough(i));
  it('sono 8, uno per scenario, e l\'ultimo boss e\' diverso in ognuno', () => {
    expect(SECTOR_COUNT).toBe(8); expect(SECTORS.length).toBe(SCENERIES.length);
    expect(new Set(SECTORS.map(x => x.bosses[2])).size).toBe(8);
    for (const x of SECTORS) { expect(new Set(x.bosses).size).toBe(3); expect(new Set(x.minis).size).toBe(3); }
    SECTORS.forEach((_, i) => expect(sceneryIndex(start(i))).toBe(i));
  });
  it('3 mini boss, 3 boss alle ondate 5, 10 e 15, poi vittoria in circa 8 minuti', () => {
    all.forEach(({ s, bosses, minis }, i) => {
      expect(bosses.map(b => b.type), `settore ${i + 1}`).toEqual(SECTORS[i].bosses); expect(minis.map(m => m.type)).toEqual(SECTORS[i].minis);
      expect(bosses.map(b => Math.floor(b.at / 30) + 1)).toEqual([5, 10, 15]);
      expect(s.victory).toBe(true); expect(s.gameOver).toBe(true); expect(s.time).toBeGreaterThan(415); expect(s.time).toBeLessThan(500);
    });
  });
  it('ogni settore ha i suoi nemici', () => { for (let a = 0; a < 8; a++) for (let b = a + 1; b < 8; b++) { const A = all[a].types, B = all[b].types; expect([...A].filter(t => B.has(t)).length / Math.max(A.size, B.size), `${a + 1} e ${b + 1}`).toBeLessThan(0.8); } });
  it('ogni settore e\' piu\' duro del precedente', () => { for (let i = 1; i < 8; i++) { expect(all[i].bosses[2].hp).toBeGreaterThan(all[i - 1].bosses[2].hp * 1.05); const d = (k: number) => withSeed(1, () => { const s = start(k); s.wave = 6; const e = E.spawnEnemy(s, 'star_beetle'); return [e.hp, e.damage]; }); expect(d(i)[0]).toBeGreaterThan(d(i - 1)[0]); expect(d(i)[1]).toBeGreaterThan(d(i - 1)[1]); } });
  it('vincere sblocca il successivo, una volta sola e senza tornare indietro', () => {
    expect(sectorUnlocked(0, 0)).toBe(true); expect(sectorUnlocked(0, 1)).toBe(false);
    expect(winSector(0, 0)).toBe(1); expect(sectorUnlocked(1, 1)).toBe(true); expect(winSector(3, 0)).toBe(3); expect(winSector(7, 7)).toBe(8); expect(winSector(8, 7)).toBe(8);
  });
  // Il primo settore e' la missione d'ingresso: per 3 minuti mandava il doppio dei nemici della Normale (quasi tutti sciami).
  /** Quanti nemici arrivano nei primi `secs` secondi (media di piu' partite; ogni nemico viene contato e tolto). */
  const arrivals = (mode: 'normal' | 'sectors', sector: number, secs: number): number => {
    let n = 0; const RUNS = 6;
    for (let r = 0; r < RUNS; r++) withSeed(100 + r, () => {
      const s = E.createInitialState('starter', mode, sector); s.player.hp = s.player.maxHp = 1e9; s.player.abilities = [];
      for (let i = 0; i < secs / DT; i++) { E.updateGame(s, DT); n += s.enemies.filter(e => !e.isBoss && !e.isMini).length; s.enemies = []; }
    });
    return n / RUNS;
  };
  it('il primo settore non manda piu\' nemici della Normale nei primi 3 minuti', () => {
    const normal = arrivals('normal', 0, 180), first = arrivals('sectors', 0, 180);
    expect(first).toBeLessThanOrEqual(normal * 1.05); expect(first).toBeGreaterThan(normal * 0.75);
  });
  it('gli arrivi dei primi 3 minuti crescono da un settore all\'altro', () => {
    const [a, b, c] = [0, 3, 6].map(i => arrivals('sectors', i, 180));
    expect(b).toBeGreaterThan(a * 1.05); expect(c).toBeGreaterThan(b * 1.05);
  });
  // Regina e Cthulhu, a livello 9, si battono in un caso su quattro; Cubo e Distruttore in tre su quattro (simulazioni 1.21.0)
  it('i primi quattro settori cominciano con un boss abbordabile', () => {
    for (let i = 0; i < 4; i++) expect(['boss_borg_cube', 'boss_death_star'], `settore ${i + 1}`).toContain(SECTORS[i].bosses[0]);
  });
  // Il boss finale durava circa 3 minuti: la missione ne dura 8. Dopo 45 secondi di scontro si indebolisce da solo.
  it('nei Settori un boss non colpito si indebolisce dopo 45 secondi e non dura mai piu\' di 2 minuti e mezzo', () => {
    const fight = (mode: 'sectors' | 'normal', secs: number) => withSeed(5, () => {
      const s = E.createInitialState('starter', mode, 0); s.player.hp = s.player.maxHp = 1e9; s.player.abilities = []; s.waveTimer = 125; s.wave = 5; s.nextBossWave = 5;
      let boss: GameState['enemies'][0] | undefined, t = 0;
      for (let i = 0; i < 400 / DT; i++) { s.player.hp = 1e9; s.levelUpPending = false; s.chestPending = null; E.updateGame(s, DT); boss ||= s.enemies.find(e => e.isBoss); if (boss) { t += DT; s.enemies = [boss]; if (t >= secs) break; } }
      return Math.max(0, boss!.hp / boss!.maxHp);
    });
    expect(fight('sectors', 43)).toBe(1); expect(fight('sectors', 80)).toBeLessThan(0.7); expect(fight('sectors', 155)).toBeLessThanOrEqual(0.01);
    expect(fight('normal', 95)).toBe(1); // la Normale resta com'era
  });
  it('ha un nome in tutte le lingue', () => { for (const l of ['it', 'en', 'es', 'fr', 'zh', 'pl']) expect(new Set(SECTORS.map((_, i) => sectorName(i, l))).size).toBe(8); });
});
