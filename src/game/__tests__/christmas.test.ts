import { describe, it, expect } from 'vitest';
import { createInitialState, updateGame, applyLevelUpChoice, spawnEnemy } from '../engine';
import { isChristmasEventActive, CHRISTMAS_BOSSES, CHRISTMAS_MINIS } from '../christmas';
import { bossMoveIds, forceBossMove } from '../bosses';
import type { GameState, EnemyType } from '../types';

const DT = 1 / 60;

function run(s: GameState, seconds: number, each?: (s: GameState) => void) {
  for (let i = 0; i < seconds / DT && !s.gameOver; i++) {
    if (s.levelUpPending && s.levelUpChoices.length) applyLevelUpChoice(s, s.levelUpChoices[0]);
    if (s.chestPending) s.chestPending = null;
    each?.(s);
    updateGame(s, DT);
  }
}

describe('evento di Natale', () => {
  it('dura fino al 10 gennaio 2027 compreso', () => {
    expect(isChristmasEventActive(new Date(2026, 11, 15, 12))).toBe(true);
    expect(isChristmasEventActive(new Date(2027, 0, 10, 23, 59))).toBe(true);
    expect(isChristmasEventActive(new Date(2027, 0, 11, 0, 1))).toBe(false);
    expect(isChristmasEventActive(new Date(2026, 10, 20))).toBe(false);
  });

  it('solo nemici natalizi, 3 mini boss, 3 boss in ordine e vittoria su Babbo Natale', () => {
    const s = createInitialState('starter', 'christmas');
    s.player.hp = s.player.maxHp = 1e9;
    const seen = new Set<EnemyType>(); const bosses: EnemyType[] = []; const minis: EnemyType[] = [];
    run(s, 900, st => {
      for (const e of st.enemies) {
        if (!seen.has(e.type)) { seen.add(e.type); if (e.isBoss) bosses.push(e.type); else if (e.isMini) minis.push(e.type); }
        if (e.isBoss && e.hp > 0 && (e.fightTime || 0) > 1) e.hp = 0; // il boss cade dopo un secondo di scontro
        if (e.isMini && e.hp > 0) e.hp = 0;
      }
      expect(Number.isFinite(st.player.pos.x)).toBe(true);
    });
    for (const t of seen) expect(t.startsWith('xmas_') || t.startsWith('mini_') || t.startsWith('boss_')).toBe(true);
    expect(minis).toEqual(CHRISTMAS_MINIS);
    expect(bosses).toEqual(CHRISTMAS_BOSSES);
    expect(s.gameOver).toBe(true);
    expect(s.victory).toBe(true);
  });

  it('boss e mini boss usano tutte le loro mosse senza errori (anche nella seconda fase)', () => {
    for (const type of [...CHRISTMAS_MINIS, ...CHRISTMAS_BOSSES]) {
      const s = createInitialState('starter', 'christmas');
      s.player.hp = s.player.maxHp = 1e9;
      s.wave = 15; s.eventWave = 15; s.nextBossWave = 999; s.bossSpawnCount = 3; s.time = 400;
      const b = spawnEnemy(s, type);
      if (type.startsWith('mini_')) b.isMini = true; else s.bossActive = true;
      b.hp = b.maxHp = 1e9; // non muore: si provano le mosse per 60 secondi
      s.enemies.push(b);
      updateGame(s, DT);
      b.hp = b.maxHp * 0.4; // seconda fase
      const moves = new Set<string>();
      run(s, 60, () => { const ai = (b as any).ai; if (ai?.lastMove) moves.add(ai.lastMove); expect(Number.isFinite(b.pos.x) && Number.isFinite(b.pos.y)).toBe(true); });
      expect(moves.size).toBeGreaterThanOrEqual(3);
    }
  });

  it('ogni mossa dei boss di Natale funziona: niente errori, giocatore e boss sempre in posizioni valide', () => {
    const warn = console.warn; const warnings: unknown[] = [];
    console.warn = (...a: unknown[]) => { warnings.push(a); };
    try {
      for (const type of [...CHRISTMAS_MINIS, ...CHRISTMAS_BOSSES]) {
        const ids = bossMoveIds(type);
        expect(ids.length).toBeGreaterThanOrEqual(3);
        for (const id of ids) {
          const s = createInitialState('starter', 'christmas');
          s.player.hp = s.player.maxHp = 1e9;
          s.wave = 15; s.eventWave = 15; s.nextBossWave = 999; s.bossSpawnCount = 3; s.time = 400;
          const b = spawnEnemy(s, type);
          if (type.startsWith('mini_')) b.isMini = true; else s.bossActive = true;
          b.hp = b.maxHp = 1e9;
          b.pos = { x: s.player.pos.x + 400, y: s.player.pos.y };
          s.enemies.push(b);
          updateGame(s, DT);
          b.hp = b.maxHp * 0.4; // anche le mosse della seconda fase
          forceBossMove(b, id);
          let used = false; let projs = 0;
          run(s, 7, st => {
            if ((b as any).ai?.lastMove === id) { used = true; (b as any).ai.cooldown = 100; } // dopo questa mossa, nessun'altra
            projs = Math.max(projs, st.projectiles.filter(p => !p.fromPlayer).length);
            expect(Number.isFinite(b.pos.x) && Number.isFinite(b.pos.y)).toBe(true);
            expect(Number.isFinite(st.player.pos.x) && Number.isFinite(st.player.pos.y)).toBe(true);
          });
          expect(used, `${type}: ${id}`).toBe(true);
          expect(projs, `${type}: ${id} troppi proiettili`).toBeLessThan(400);
          expect((b as any).__intangible ?? false, `${type}: ${id} resta intoccabile`).toBe(false);
        }
      }
    } finally { console.warn = warn; }
    expect(warnings).toEqual([]);
  });

  it('se un mini boss muore a meta\' salto, il suo atterraggio non colpisce piu\'', () => {
    const s = createInitialState('starter', 'christmas');
    s.wave = 3; s.eventWave = 3; s.nextBossWave = 999; s.time = 100; s.enemies = [];
    const m = spawnEnemy(s, 'mini_nutcracker'); m.isMini = true; m.hp = m.maxHp = 1e6;
    m.pos = { x: s.player.pos.x + 300, y: s.player.pos.y };
    s.enemies.push(m);
    updateGame(s, DT);
    forceBossMove(m, 'nut_leap');
    run(s, 0.5);
    expect((s.bossHazards as any[]).some(h => h.style === 'land')).toBe(true);
    m.hp = 0; // muore in volo
    run(s, 0.05);
    expect((s.bossHazards as any[]).some(h => h.style === 'land')).toBe(false);
  });
});
