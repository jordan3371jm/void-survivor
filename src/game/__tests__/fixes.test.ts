import { afterEach, describe, expect, it, vi } from 'vitest';
import { applyPassiveAbilities, createAbility, createInitialState, updateGame, upgradeAbility } from '../engine';
import { EVOLUTION_INFO } from '../evolutions';
import { choiceKeysBlocked } from '../keys';
import type { AbilityType, GameMode, GameState } from '../types';
import { DT, emptyState, place, withSeed } from './helpers';

const memory = new Map<string, string>();
vi.mock('../storage', async original => ({ ...(await original<object>()), storageGetItem: (k: string) => memory.get(k) ?? null, storageSetItem: (k: string, v: string) => { memory.set(k, v); } }));
import { claimDailyReward, getLoginRewardsState } from '../loginRewards';

const lv = (t: AbilityType, n: number) => { let a = createAbility(t); while (a.level < Math.min(n, a.maxLevel)) a = upgradeAbility(a); return a; };
/** Vola sempre a destra senza mai fermarsi. Ritorna i nemici visibili in media dopo il primo minuto e mezzo e quanti restano lontanissimi. */
function flee(mode: GameMode, sector: number, seconds: number) {
  return withSeed(9, () => {
    const s = createInitialState('starter', mode, sector); let vis = 0, far = 0, n = 0;
    for (let i = 0; i < seconds / DT && !s.gameOver; i++) {
      s.player.hp = s.player.maxHp = 1e9; s.levelUpPending = false; s.chestPending = null; s.touchDir = { x: 1, y: 0 }; updateGame(s, DT);
      if (i % 60 || s.time < 90 || s.bossActive) continue;
      n++; for (const e of s.enemies) { const dx = Math.abs(e.pos.x - s.player.pos.x), dy = Math.abs(e.pos.y - s.player.pos.y); if (dx < 640 && dy < 360) vis++; if (Math.hypot(dx, dy) > 1700) far++; }
    }
    return { vis: vis / n, far: far / n };
  });
}

describe('chi scappa sempre dritto', () => {
  it('ritrova davanti i nemici rimasti indietro', () => {
    for (const [mode, sector] of [['normal', 0], ['sectors', 1]] as const) { const r = flee(mode, sector, 210); expect(r.vis, `${mode}: visibili`).toBeGreaterThan(10); expect(r.far, `${mode}: lontanissimi`).toBeLessThan(15); }
  });
  it('tornano fuori dallo schermo, davanti alla nave, pochi per volta e con la vita che avevano', () => withSeed(2, () => {
    const s = emptyState(); s.eventWave = 1; s.player.hp = s.player.maxHp = 1e9; const list = Array.from({ length: 40 }, (_, i) => place(s, 'star_beetle', -2200 - i, i * 5, { hp: 77, maxHp: 100 }));
    s.touchDir = { x: 1, y: 0 }; let last = 0, most = 0;
    const back = new Set<string>();
    for (let i = 0; i < 90; i++) {
      s.waveTimer = 0; s.enemies = s.enemies.filter(e => list.includes(e)); updateGame(s, DT); last = back.size;
      for (const e of list) if (e.pos.x > s.player.pos.x && !back.has(e.id)) { back.add(e.id); expect(Math.abs(e.pos.x - s.player.pos.x) > 640 || Math.abs(e.pos.y - s.player.pos.y) > 360, 'appare fuori dallo schermo').toBe(true); }
      most = Math.max(most, back.size - last);
    }
    expect(back.size).toBeGreaterThan(5); expect(most).toBeLessThanOrEqual(2); for (const e of list) expect(e.hp).toBe(77);
  }));
  it('non semina nemmeno i boss e i mini boss: se escono dallo schermo lo raggiungono, senza comparire di colpo', () => {
    for (const [type, flag] of [['boss_death_star', 'isBoss'], ['boss_borg_cube', 'isBoss'], ['mini_warden', 'isMini']] as const) withSeed(6, () => {
      const s = emptyState(); s.eventWave = 1; const b = place(s, type, 300, 0, { [flag]: true, hp: 1e9, maxHp: 1e9 }); s.touchDir = { x: 1, y: 0 }; let seen = 0, n = 0, jump = 0, was = { ...b.pos };
      for (let i = 0; i < 60 / DT; i++) { s.waveTimer = 0; s.player.hp = s.player.maxHp = 1e9; b.hp = 1e9; b.fightTime = 0; s.enemies = [b]; updateGame(s, DT); const d = Math.hypot(b.pos.x - s.player.pos.x, b.pos.y - s.player.pos.y); if (d > 760) jump = Math.max(jump, Math.hypot(b.pos.x - was.x, b.pos.y - was.y)); was = { ...b.pos }; if (i % 6) continue; n++; if (Math.abs(b.pos.x - s.player.pos.x) < 640 && Math.abs(b.pos.y - s.player.pos.y) < 360) seen++; }
      expect(seen / n, `${type}: visibile`).toBeGreaterThan(0.4); expect(jump, type).toBeLessThan(25);
    });
  });
  it('un boss gia\' sullo schermo si muove come sempre', () => {
    const path = (recall: boolean) => withSeed(8, () => { const s = emptyState(recall ? 'normal' : 'christmas'); s.eventWave = 1; const b = place(s, 'boss_death_star', 420, 0, { isBoss: true, hp: 1e9, maxHp: 1e9 }); for (let i = 0; i < 2 / DT; i++) { s.waveTimer = 0; s.player.hp = 1e9; s.enemies = [b]; updateGame(s, DT); } return Math.round(Math.hypot(b.pos.x - 420, b.pos.y)); });
    expect(path(true)).toBeLessThan(140);
  });
  it('boss, mini boss e nemici di Natale non cambiano posto di colpo', () => {
    for (const [type, mode, extra] of [['boss_death_star', 'normal', { isBoss: true }], ['mini_hunter', 'normal', { isMini: true }], ['xmas_snowman', 'christmas', {}]] as const) {
      const s = emptyState(mode); s.eventWave = 1; s.player.hp = s.player.maxHp = 1e9; const e = place(s, type, -2600, 0, { ...extra, hp: 1e9, maxHp: 1e9, speed: 0 }); s.touchDir = { x: 1, y: 0 };
      for (let i = 0; i < 40; i++) { s.waveTimer = 0; updateGame(s, DT); } expect(e.pos.x, type).toBeLessThan(-1000);
    }
  });
});

describe('Replicatore Molecolare e limite dei colpi', () => {
  /** danno al secondo contro nemici che non muoiono */
  const dps = (w: AbilityType, p?: AbilityType) => [7, 21].reduce((sum, seed) => sum + withSeed(seed, () => {
    const s = emptyState('boss_rush'); s.bossRushIndex = 99; s.player.abilities = [lv(w, 6), ...(p ? [lv(p, 5)] : [])]; applyPassiveAbilities(s.player); s.player.hp = s.player.maxHp = 1e9; s.player.critChance = 0;
    const foes = Array.from({ length: 20 }, (_, i) => place(s, 'star_beetle', Math.cos(i) * (180 + (i % 4) * 60), Math.sin(i) * (180 + (i % 4) * 60), { hp: 1e9, maxHp: 1e9 }));
    for (let i = 0; i < 480; i++) { s.enemies = foes.slice(); s.touchDir = { x: Math.cos(i / 90), y: Math.sin(i / 90) }; updateGame(s, DT); }
    return Object.values(s.abilityDamageStats).reduce((n, v) => n + v, 0);
  }), 0);
  it('al massimo raddoppia circa le armi a colpi, non le moltiplica per 5 o 6', () => {
    for (const w of ['homing_laser', 'photon_gun', 'ion_gun', 'quantum_bounce', 'siege_turret', 'void_lance', 'ion_storm', 'kinetic_darts', 'solar_beacon'] as AbilityType[]) {
      const k = dps(w, 'passive_molecular_replicator') / dps(w); expect(k, `${w}: x${k.toFixed(2)}`).toBeLessThan(2.7); expect(k, `${w}: x${k.toFixed(2)}`).toBeGreaterThan(w === 'kinetic_darts' ? 1.1 : 1.35); // i dardi in piu' allargano il ventaglio
    }
  });
  it('serve gia\' dal primo livello, anche con le armi da un colpo solo', () => {
    const shots = (level: number) => withSeed(3, () => { const s = emptyState(); s.eventWave = 1; s.player.abilities = [lv('homing_laser', 1), ...(level ? [lv('passive_molecular_replicator', level)] : [])]; applyPassiveAbilities(s.player); place(s, 'star_beetle', 700, 0, { hp: 1e9, maxHp: 1e9, speed: 0 }); let n = 0; const seen = new Set<string>(); for (let i = 0; i < 40 / DT; i++) { s.waveTimer = 0; s.enemies = s.enemies.slice(0, 1); updateGame(s, DT); for (const p of s.projectiles) if (!seen.has(p.id)) { seen.add(p.id); n++; } } return n; });
    const none = shots(0); expect(shots(1) / none).toBeGreaterThan(1.05); expect(shots(1) / none).toBeLessThan(1.45); expect(shots(5) / none).toBeGreaterThan(1.7);
  });
  it('il limite dei colpi toglie solo quelli del giocatore', () => {
    const s = emptyState(); s.eventWave = 1; s.player.hp = s.player.maxHp = 1e9;
    const shot = (fromPlayer: boolean, i: number) => ({ id: `z${fromPlayer}${i}`, pos: { x: 5000 + i, y: 5000 }, vel: { x: 0, y: 0 }, radius: 5, hp: 1, maxHp: 1, damage: 1, fromPlayer, lifetime: 9, maxLifetime: 9, type: (fromPlayer ? 'photon_shot' : 'enemy_bullet') as 'photon_shot', color: '#ffffff' });
    for (let i = 0; i < 60; i++) s.projectiles.push(shot(false, i)); for (let i = 0; i < 300; i++) s.projectiles.push(shot(true, i)); updateGame(s, DT);
    const mine = s.projectiles.filter(p => p.fromPlayer); expect(s.projectiles.filter(p => !p.fromPlayer)).toHaveLength(60); expect(mine.length).toBeLessThanOrEqual(200); expect(mine.at(-1)!.id).toBe('ztrue299'); // restano i piu' recenti
  });
});

describe('difetti minori', () => {
  it('a velocita\' x2 i nemici speciali arrivano quanto a x1, ondata per ondata', () => {
    const count = (speed: number) => withSeed(4, () => { const s = createInitialState('starter', 'normal'); s.player.abilities = []; let n = 0; const seen = new Set<string>(); for (let i = 0; i < 40000 && s.wave < 12; i++) { s.speedMultiplier = speed; s.player.hp = s.player.maxHp = 1e9; s.levelUpPending = false; s.chestPending = null; updateGame(s, DT); if (i % 10) continue; for (const e of s.enemies) if (e.sp && !seen.has(e.id)) { seen.add(e.id); n++; } s.enemies = s.enemies.filter(() => Math.random() < 0.8); if (!s.enemies.some(e => e.isBoss)) s.bossActive = false; } return n; });
    const one = count(1), two = count(2); expect(one).toBeGreaterThan(8); expect(two / one).toBeGreaterThan(0.6); expect(two / one).toBeLessThan(1.6);
  });

  it('con lo scrigno aperto i tasti non scelgono le carte che ci stanno dietro', () => {
    const st = (chest: boolean, level: boolean) => ({ chestPending: chest ? [] : null, levelUpPending: level }) as unknown as GameState;
    for (const k of ['1', '2', '3', 'r', 's']) { expect(choiceKeysBlocked(st(true, true), k, 2000), k).toBe(true); expect(choiceKeysBlocked(st(false, true), k, 2000), k).toBe(false); expect(choiceKeysBlocked(st(false, true), k, 100), k).toBe(true); }
    expect(choiceKeysBlocked(st(false, false), 's', 2000)).toBe(false); expect(choiceKeysBlocked(st(true, true), 'enter', 2000)).toBe(false);
  });

  it('i nomi delle evoluzioni non ricordano film o serie, e sono tutti diversi', () => {
    const all = Object.values(EVOLUTION_INFO).flatMap(e => e!.names); for (const n of all) expect(n).not.toMatch(/photon torp|siluri foton|torpilles? à photon|torpedos? de fot|光子鱼雷|torpedy foton|proton torp|siluri proton|torpilles? à proton|torpedos? de prot|质子鱼雷|torpedy proton|gargant|卡冈图雅|phoenix sq|squadrone fen|escuadrón f|escadron ph|凤凰中队|eskadra|shadow sq|squadrone omb|暗影中队|escadron omb|escuadrón som/i);
    for (let l = 0; l < 6; l++) { const names = Object.values(EVOLUTION_INFO).map(e => e!.names[l]); expect(new Set(names).size).toBe(names.length); }
  });
});

describe('premio giornaliero', () => {
  afterEach(() => { vi.useRealTimers(); memory.clear(); vi.unstubAllEnvs(); });
  const at = (iso: string) => vi.setSystemTime(new Date(iso));
  it('si rinnova a mezzanotte del giocatore, come le missioni', () => {
    vi.stubEnv('TZ', 'Europe/Rome'); vi.useFakeTimers(); at('2026-12-28T21:00:00+01:00'); claimDailyReward(getLoginRewardsState());
    at('2026-12-28T23:59:00+01:00'); expect(getLoginRewardsState().loginStreak).toBe(1);
    at('2026-12-29T00:10:00+01:00'); const s = getLoginRewardsState(); expect(s.loginStreak).toBe(2); expect(claimDailyReward(s)!.coins).toBe(200);
  });
  it('chi ha un salvataggio con la data vecchia (ora di Greenwich) non perde la serie e non riscuote due volte', () => {
    vi.stubEnv('TZ', 'America/Los_Angeles'); vi.useFakeTimers(); at('2026-12-28T18:00:00-08:00'); // a Greenwich e' gia' il 29
    const rewards = [1, 2, 3, 4, 5, 6, 7].map(day => ({ day, coins: day * 100, diamonds: day, claimed: day <= 4 }));
    memory.set('loginRewards', JSON.stringify({ lastLoginDate: '2026-12-29', loginStreak: 4, rewards, totalClaimed: 4 }));
    const s = getLoginRewardsState(); expect(s.loginStreak).toBe(4); expect(claimDailyReward(s)).toBeNull();
    at('2026-12-30T10:00:00-08:00'); expect(getLoginRewardsState().loginStreak).toBe(5);
  });
  it('un orologio sbagliato o dati rovinati non bloccano il premio', () => {
    vi.useFakeTimers(); at('2026-12-28T12:00:00Z'); memory.set('loginRewards', JSON.stringify({ lastLoginDate: '2031-01-01', loginStreak: 3, rewards: [1, 2, 3, 4, 5, 6, 7].map(day => ({ day, coins: 1, diamonds: 1, claimed: day <= 3 })), totalClaimed: 3 }));
    expect(getLoginRewardsState().loginStreak).toBe(3); at('2026-12-29T12:00:00Z'); expect(getLoginRewardsState().loginStreak).toBe(4);
    memory.set('loginRewards', '{rotto'); expect(getLoginRewardsState().loginStreak).toBe(1);
  });
});
