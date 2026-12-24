import { describe, expect, it } from 'vitest';
import { renderGame, spawnEnemy, updateGame } from '../engine';
import { bossMoveIds, forceBossMove, startBossEntrance, type BossHazard } from '../bosses';
import type { Enemy, EnemyType, GameMode, GameState } from '../types';
import { DT, emptyState, fakeCtx, run } from './helpers';

const BOSSES: EnemyType[] = ['boss_death_star', 'boss_xenomorph', 'boss_cthulhu', 'boss_borg_cube', 'boss_space_kraken', 'boss_galaxy_devourer', 'boss_void_emperor', 'boss_cosmic_horror'];
const MINIS: EnemyType[] = ['mini_sentinel', 'mini_hunter', 'mini_warden', 'mini_reaper'];
type AI = { lastMove?: string; cooldown: number; pose?: { kind: string } | null; dash?: unknown; leap?: unknown };
const ai = (b: Enemy) => (b as unknown as { ai?: AI }).ai;
const hazardsOf = (s: GameState) => (s.bossHazards || []) as BossHazard[];

/** Un boss a 380 unita' dal giocatore, in seconda fase, che usa soltanto la mossa indicata. */
function duel(type: EnemyType, move?: string): { s: GameState; b: Enemy } {
  const s = emptyState(); s.player.hp = s.player.maxHp = 1e9;
  s.wave = 15; s.eventWave = 1; s.waveTimer = 0; s.time = 400;
  const b = spawnEnemy(s, type);
  if (type.startsWith('mini_')) b.isMini = true; else s.bossActive = true;
  b.hp = b.maxHp = 1e9; b.pos = { x: 380, y: 0 };
  s.enemies.push(b); updateGame(s, DT);
  b.hp = b.maxHp * 0.4;
  if (move) forceBossMove(b, move);
  return { s, b };
}
const onlyBoss = (s: GameState, b: Enemy) => { s.enemies = s.enemies.filter(e => e === b); };

describe('mosse dei boss e dei mini boss della modalita\' normale', () => {
  it('i mini boss hanno almeno 4 mosse', () => {
    for (const t of MINIS) expect(bossMoveIds(t).length, t).toBeGreaterThanOrEqual(4);
  });

  it('funzionano tutte, muovono il corpo e si disegnano senza errori', () => {
    const warn = console.warn; const warnings: unknown[] = []; console.warn = (...a: unknown[]) => { warnings.push(a); };
    try {
      for (const type of [...MINIS, ...BOSSES]) for (const id of bossMoveIds(type)) {
        const { s, b } = duel(type, id);
        let used = false, moved = false, frame = 0;
        run(s, 10, st => { // gli anelli piu' lenti impiegano fino a 8 secondi per sparire
          const a = ai(b)!;
          if (a.lastMove === id) { used = true; a.cooldown = 100; if (a.pose || a.dash || a.leap) moved = true; }
          onlyBoss(st, b);
          expect(Number.isFinite(b.pos.x + b.pos.y + st.player.pos.x + st.player.pos.y)).toBe(true);
          expect(st.projectiles.length, `${type}: ${id}`).toBeLessThanOrEqual(200);
          if (frame++ % 12 === 0) renderGame(fakeCtx(), st, 1280, 720, 'it', true);
        });
        expect(used, `${type}: ${id}`).toBe(true);
        expect(moved, `${type}: ${id} resta immobile`).toBe(true);
        expect(hazardsOf(s).length, `${type}: ${id} lascia zone di pericolo`).toBe(0);
        expect((b as { __intangible?: boolean }).__intangible ?? false, `${type}: ${id} resta intoccabile`).toBe(false);
      }
    } finally { console.warn = warn; }
    expect(warnings).toEqual([]);
  });

  it('nessuno usa piu\' la scacchiera di cerchi', () => {
    for (const type of [...MINIS, ...BOSSES]) for (const id of bossMoveIds(type)) expect(['void_grid', 'meteor_grid', 'abyss_grid']).not.toContain(id);
  });

  it('le mosse nuove lasciano sempre un punto sicuro vicino al giocatore', () => {
    const NEW: [EnemyType, string][] = [['mini_reaper', 'web'], ['mini_sentinel', 'scan'], ['mini_sentinel', 'overload'], ['mini_hunter', 'sting'], ['mini_hunter', 'leap'], ['mini_warden', 'ink_lob'], ['mini_reaper', 'slash'],
      ['boss_galaxy_devourer', 'comet_lanes'], ['boss_void_emperor', 'blade_circle'], ['boss_cosmic_horror', 'eye_spiral']];
    const inside = (h: BossHazard, x: number, y: number, margin: number) => {
      if (h.harmless) return false;
      if (h.kind === 'circle') return Math.hypot(x - h.x, y - h.y) < h.radius + margin;
      if (h.kind === 'cone') { const d = Math.hypot(x - h.x, y - h.y), a = Math.atan2(y - h.y, x - h.x) - h.angle; return d < h.radius + margin && Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < h.spread / 2 + 0.1; }
      if (h.kind === 'beam') { const dx = Math.cos(h.angle), dy = Math.sin(h.angle), t = Math.max(0, Math.min(h.length, (x - h.x) * dx + (y - h.y) * dy)); return Math.hypot(x - h.x - dx * t, y - h.y - dy * t) < h.width / 2 + margin; }
      return false;
    };
    for (const [type, id] of NEW) for (let rep = 0; rep < 4; rep++) {
      const { s, b } = duel(type, id);
      expect(bossMoveIds(type)).toContain(id);
      run(s, 5, st => {
        const a = ai(b)!; if (a.lastMove === id) a.cooldown = 100;
        // zone gia' attive o che colpiscono entro 0,25 secondi
        const hot = hazardsOf(st).filter(h => h.t > h.telegraph - 0.25);
        if (!hot.length) return;
        let safe = false;
        for (let r = 0; r <= 260 && !safe; r += 20) for (let k = 0; k < 24 && !safe; k++) {
          const x = st.player.pos.x + Math.cos(k / 24 * 6.283) * r, y = st.player.pos.y + Math.sin(k / 24 * 6.283) * r;
          safe = hot.every(h => !inside(h, x, y, st.player.radius));
        }
        expect(safe, `${type}: ${id} senza via di fuga`).toBe(true);
      });
    }
  });

  it('se il boss muore mentre attacca non restano zone di pericolo', () => {
    for (const [type, id] of [['boss_xenomorph', 'pounce'], ['mini_hunter', 'leap'], ['boss_void_emperor', 'blade_circle']] as [EnemyType, string][]) {
      const { s, b } = duel(type, id);
      run(s, 0.4); expect(hazardsOf(s).length, id).toBeGreaterThan(0);
      b.hp = 0; run(s, 0.1); expect(hazardsOf(s).length, id).toBe(0);
    }
  });
});

describe('entrata del boss', () => {
  it('avviene in un punto visibile su telefono e PC, senza colpire il giocatore', () => {
    const g = globalThis as unknown as { innerWidth: number; innerHeight: number }; const w0 = g.innerWidth, h0 = g.innerHeight;
    try {
      for (const [w, h] of [[390, 844], [844, 390], [320, 568], [1280, 720], [1920, 1080]]) for (let rep = 0; rep < 6; rep++) for (const type of ['boss_death_star', 'boss_galaxy_devourer'] as EnemyType[]) {
        g.innerWidth = w; g.innerHeight = h;
        const s = emptyState(); const b = spawnEnemy(s, type); s.enemies.push(b); s.bossActive = true;
        startBossEntrance(s, b);
        const zoom = w < 768 ? 0.7 : 1;
        expect(Math.abs(b.pos.x), `${w}x${h}`).toBeLessThan(w / 2 / zoom); expect(Math.abs(b.pos.y), `${w}x${h}`).toBeLessThan(h / 2 / zoom);
        if (h > 800 && w < h) expect(h / 2 + (b.pos.y - b.radius) * zoom, 'sotto le barre in alto').toBeGreaterThan(90);
        expect(s.fx!.some(f => f.kind === 'warp')).toBe(true);
        const hp = s.player.hp;
        run(s, 1.4); expect(s.player.hp, `${w}x${h}`).toBe(hp);
        expect((b as { __intangible?: boolean }).__intangible ?? false).toBe(false);
      }
    } finally { g.innerWidth = w0; g.innerHeight = h0; }
  });

  it('i boss della modalita\' normale e della Boss Rush entrano dal varco, quelli di Natale no', () => {
    for (const [mode, warp] of [['normal', true], ['boss_rush', true], ['christmas', false]] as [GameMode, boolean][]) {
      const s = emptyState(mode); s.nextBossWave = 1; s.bossSpawnCount = 0; s.player.hp = s.player.maxHp = 1e9;
      updateGame(s, DT);
      expect(s.enemies.some(e => e.isBoss), mode).toBe(true);
      expect((s.fx || []).some(f => f.kind === 'warp'), mode).toBe(warp);
    }
  });
});

describe('vittoria', () => {
  const finals: [GameMode, EnemyType][] = [['normal', 'boss_cosmic_horror'], ['boss_rush', 'boss_cosmic_horror'], ['christmas', 'boss_santa']];
  const setup = (mode: GameMode, type: EnemyType) => {
    const s = emptyState(mode); s.bossRushIndex = 7; s.bossSpawnCount = 8;
    const b = spawnEnemy(s, type); b.pos = { x: 300, y: 0 }; b.hp = 0; s.enemies.push(b); s.bossActive = true;
    return s;
  };

  it('l\'ultimo boss esplode e poi la partita finisce, entro 3 secondi', () => {
    for (const [mode, type] of finals) {
      const s = setup(mode, type);
      updateGame(s, DT);
      expect(s.gameOver, mode).toBe(false); // prima si vede l'esplosione
      expect(s.fx!.some(f => f.kind === 'bossdeath'), mode).toBe(true);
      run(s, 3);
      expect(s.gameOver && s.victory, mode).toBe(true);
    }
  });

  it('arriva anche con un level up pronto, nemici addosso e un filo di vita', () => {
    for (const [mode, type] of finals) {
      const s = setup(mode, type);
      s.player.hp = 1; s.player.exp = 1e6;
      for (let i = 0; i < 12; i++) { const e = spawnEnemy(s, mode === 'christmas' ? 'xmas_snowman' : 'star_raider'); e.pos = { x: i * 4 - 24, y: 3 }; e.hp = e.maxHp = 1e9; e.damage = 500; s.enemies.push(e); }
      s.player.invincibleTimer = 0.1;
      run(s, 3.2);
      expect(s.gameOver && s.victory, mode).toBe(true);
      expect(s.player.hp, mode).toBeGreaterThan(0);
      expect(s.revivePending, mode).toBe(false);
    }
  });
});
