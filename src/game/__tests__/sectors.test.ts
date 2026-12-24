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
  it('ha un nome in tutte le lingue', () => { for (const l of ['it', 'en', 'es', 'fr', 'zh', 'pl']) expect(new Set(SECTORS.map((_, i) => sectorName(i, l))).size).toBe(8); });
});
