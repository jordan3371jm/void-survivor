import { describe, it, expect } from 'vitest';
import { createInitialState, updateGame, applyLevelUpChoice, spawnEnemy } from '../engine';
import type { GameState } from '../types';

const DT = 1 / 60;
function run(s: GameState, seconds: number, each?: (s: GameState) => void) {
  for (let i = 0; i < seconds / DT && !s.gameOver; i++) {
    if (s.levelUpPending && s.levelUpChoices.length) applyLevelUpChoice(s, s.levelUpChoices[0]);
    if (s.chestPending) s.chestPending = null;
    each?.(s);
    updateGame(s, DT);
  }
}

describe('contenitori e nuovi oggetti', () => {
  it('compaiono nel mondo e passandoci sopra lasciano un oggetto', () => {
    const s = createInitialState('starter', 'normal');
    s.player.hp = s.player.maxHp = 1e9;
    let seen = 0;
    run(s, 40, st => { seen = Math.max(seen, st.crates?.length || 0); });
    expect(seen).toBeGreaterThan(0);
    // un contenitore proprio sotto la nave si rompe subito
    s.crates = [{ id: 'cx', kind: 'capsule', pos: { ...s.player.pos }, hp: 30, maxHp: 30, t: 0, hit: 0 }];
    s.pickups = []; // un solo passo: l'oggetto e' appena caduto e la nave non l'ha ancora raccolto
    run(s, DT);
    expect(s.crates.find(c => c.id === 'cx')).toBeUndefined();
    expect(s.pickups!.length).toBeGreaterThan(0);
  });

  it('la bomba elimina i nemici normali vicini e lascia i boss vivi', () => {
    const s = createInitialState('starter', 'normal');
    s.player.hp = s.player.maxHp = 1e9;
    for (let i = 0; i < 12; i++) { const e = spawnEnemy(s, 'star_beetle'); e.pos = { x: s.player.pos.x + 200 + i * 10, y: s.player.pos.y }; s.enemies.push(e); }
    const boss = spawnEnemy(s, 'boss_death_star'); boss.pos = { x: s.player.pos.x - 300, y: s.player.pos.y }; s.enemies.push(boss);
    const kills = s.kills;
    s.pickups = [{ id: 'b', type: 'bomb', pos: { ...s.player.pos }, t: 0 }];
    run(s, 0.05);
    expect(s.kills - kills).toBeGreaterThanOrEqual(12);
    expect(s.enemies.some(e => e.isBoss && e.hp > 0)).toBe(true);
    expect(s.bombFlash).toBeGreaterThan(0);
  });

  it('la stasi blocca i nemici normali e finisce da sola', () => {
    const s = createInitialState('starter', 'normal');
    s.player.hp = s.player.maxHp = 1e9;
    const e = spawnEnemy(s, 'star_beetle'); e.pos = { x: s.player.pos.x + 300, y: s.player.pos.y }; s.enemies.push(e);
    s.pickups = [{ id: 'f', type: 'freeze', pos: { ...s.player.pos }, t: 0 }];
    run(s, 0.05);
    expect(s.stasisTimer).toBeGreaterThan(5);
    const x0 = e.pos.x;
    run(s, 2);
    expect(Math.abs(e.pos.x - x0)).toBeLessThan(1);
    run(s, 5);
    expect(s.stasisTimer).toBe(0);
  });

  it('le monete raccolte si aggiungono a quelle della partita', () => {
    const s = createInitialState('starter', 'normal');
    const c0 = s.coinsEarned;
    s.pickups = [{ id: 'm', type: 'coinbag', pos: { ...s.player.pos }, t: 0, value: 50 }];
    run(s, 0.05);
    expect(s.coinsEarned - c0).toBeGreaterThanOrEqual(50);
  });

  it('niente contenitori nella Boss Rush', () => {
    const s = createInitialState('starter', 'boss_rush');
    s.player.hp = s.player.maxHp = 1e9;
    run(s, 30);
    expect(s.crates?.length || 0).toBe(0);
  });
});
