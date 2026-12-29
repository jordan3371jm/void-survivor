import { describe, expect, it } from 'vitest';
import { existsSync, statSync } from 'fs';
import { createAbility, getAbilityInfo, getWorldZoom, updateGame, upgradeAbility } from '../engine';
import { evolveAbility, EVOLUTIONS } from '../progression';
import { EVOLUTION_INFO } from '../evolutions';
import { ACTIVE_ABILITIES, PASSIVE_ABILITIES } from '../../ui/catalog';
import { NEW_WEAPONS } from '../gadgets';
import { t, type Language } from '../i18n';
import type { AbilityType, GameState } from '../types';
import { DT, emptyState, place, withFixedRandom, withSeed } from './helpers';

const LANGS: Language[] = ['it', 'en', 'es', 'fr', 'zh', 'pl'];
const HP = 1e7;
/** Partita vuota con una sola arma al livello indicato (+ = evoluta). */
function scene(type: AbilityType, level = 1, evolved = false): GameState {
  const s = emptyState(); s.eventWave = 1; s.player.hp = s.player.maxHp = 1e9; s.player.critChance = 0;
  let a = createAbility(type); while (a.level < (evolved ? 10 : level)) a = upgradeAbility(a);
  if (evolved) evolveAbility(a);
  s.player.abilities = [a]; return s;
}
const foe = (s: GameState, x: number, y: number) => place(s, 'star_beetle', x, y, { hp: HP, maxHp: HP, speed: 0, damage: 0 });
/** Avanza tenendo in campo solo i nemici scelti. */
function step(s: GameState, seconds: number, each?: () => void): void {
  const only = s.enemies.slice();
  for (let i = 0; i < seconds / DT; i++) { s.waveTimer = 0; s.enemies = only.filter(e => e.hp > 0); s.levelUpPending = false; each?.(); updateGame(s, DT); }
}
const hurt = (e: { hp: number }) => HP - e.hp > 0;

describe('armi nuove', () => {
  it('ci sono in tutto il gioco: elenco, evoluzione, nomi in 6 lingue, icona', () => {
    expect(NEW_WEAPONS).toHaveLength(5);
    for (const w of NEW_WEAPONS) {
      expect(ACTIVE_ABILITIES, w).toContain(w); expect(EVOLUTIONS[w], w).toBeTruthy(); expect(new Set(EVOLUTION_INFO[w]!.names).size, w).toBeGreaterThan(3);
      for (const l of LANGS) for (const k of [w, `${w}_desc`]) { expect(t(l, k), `${l} ${k}`).not.toBe(k); if (l !== 'en') expect(t(l, k), `${l} ${k}`).not.toBe(t('en', k)); }
      const icon = `public/assets/abilities/${w}.webp`; expect(existsSync(icon), icon).toBe(true); expect(statSync(icon).size).toBeLessThan(20_000);
    }
  });

  it('escono davvero nelle carte del level up', () => {
    // prima un potere con rarita' 70 o meno (Droni, Lame, Buco Nero...) non usciva praticamente mai: ora esce solo meno spesso
    const n: Record<string, number> = {}, N = 4000;
    withSeed(11, () => { for (let i = 0; i < N; i++) { const s = scene('photon_gun'); s.player.exp = s.player.expToNext; updateGame(s, DT); for (const c of s.levelUpChoices) if (c.type === 'ability') n[c.abilityType!] = (n[c.abilityType!] || 0) + 1; } });
    for (const w of [...ACTIVE_ABILITIES, ...PASSIVE_ABILITIES]) if (w !== 'photon_gun') expect((n[w] || 0) / N, w).toBeGreaterThan(0.008);
    const avg = (r: number) => { const l = [...ACTIVE_ABILITIES, ...PASSIVE_ABILITIES].filter(w => w !== 'photon_gun' && getAbilityInfo(w).rarity === r); return l.reduce((k, w) => k + n[w], 0) / l.length; };
    expect(avg(100) / avg(50)).toBeGreaterThan(1.4); expect(avg(100) / avg(50)).toBeLessThan(2.8); // le comuni restano piu' frequenti
  });

  it('Arco Voltaico: la scarica salta da un nemico all\'altro, anche fuori dalla portata della nave', () => withFixedRandom(() => {
    const s = scene('volt_arc', 2); const chain = [300, 430, 560, 690].map(x => foe(s, x, 0)), far = foe(s, 690, 700);
    step(s, 0.1); expect(chain.map(hurt)).toEqual([true, true, true, true]); expect(hurt(far)).toBe(false);
    expect(HP - chain[3].hp).toBeLessThan(HP - chain[0].hp); // a ogni salto perde un po' di forza
  }));

  it('Mine Stellari: piu\' ti muovi piu\' ne semini, ed esplodono solo vicino a un nemico', () => {
    const drop = (dir: { x: number; y: number } | null) => { const s = scene('star_mines', 3); s.touchDir = dir; step(s, 6); return s.gadgets!.mines.length; };
    const still = drop(null), moving = drop({ x: 1, y: 0 });
    expect(still).toBeGreaterThan(0); expect(moving).toBeGreaterThan(still * 1.8);
    const s = scene('star_mines', 3); step(s, 4); const n = s.gadgets!.mines.length, e = foe(s, 20, 0), away = foe(s, 900, 0); step(s, 0.8);
    expect(hurt(e)).toBe(true); expect(hurt(away)).toBe(false); expect(s.gadgets!.mines.length).toBeLessThan(n);
  });

  it('Mine Stellari evolute: una mina che scoppia fa scoppiare quelle vicine', () => {
    const s = scene('star_mines', 1, true); s.touchDir = { x: 1, y: 0 }; step(s, 5); s.touchDir = null; s.player.vel = { x: 0, y: 0 };
    const m = s.gadgets!.mines, first = m[0], before = m.length; expect(before).toBeGreaterThan(5);
    s.player.abilities = []; const e = foe(s, first.x - 10, first.y); e.hp = 1; step(s, 1.5);
    expect(s.gadgets!.mines.length).toBeLessThan(before / 2);
  });

  it('Torretta d\'Assedio: resta dov\'e\' e spara da sola, poi sparisce', () => {
    const s = scene('siege_turret', 2); const e = foe(s, 260, 0); step(s, 0.1);
    const tw = s.gadgets!.turrets[0], x = tw.x; expect(tw).toBeTruthy(); s.touchDir = { x: -1, y: 0 }; s.player.abilities[0].timer = 99;
    step(s, 4, () => { s.touchDir = { x: -1, y: 0 }; }); expect(s.player.pos.x).toBeLessThan(-500); expect(tw.x).toBe(x); expect(hurt(e)).toBe(true);
    step(s, 9); expect(s.gadgets!.turrets).toHaveLength(0); expect(s.abilityDamageStats.siege_turret).toBeGreaterThan(0);
  });

  it('Faro Solare: il raggio gira tutto intorno e colpisce a distanza, non oltre la sua lunghezza', () => {
    const s = scene('solar_beacon', 5); const near = [0, 1, 2, 3, 4, 5].map(i => foe(s, Math.cos(i) * 200, Math.sin(i) * 200)), far = foe(s, 900, 0);
    step(s, 5); expect(near.every(hurt)).toBe(true); expect(hurt(far)).toBe(false);
  });

  it('Faro Solare evoluto: due raggi opposti che bruciano i proiettili nemici', () => {
    const s = scene('solar_beacon', 1, true); foe(s, 300, 0);
    const shot = () => s.projectiles.push({ id: 'n', pos: { x: 150, y: 0 }, vel: { x: 0, y: 0 }, radius: 5, hp: 1, maxHp: 1, damage: 5, fromPlayer: false, lifetime: 9, maxLifetime: 9, type: 'enemy_bullet', color: '#ff0000' });
    shot(); step(s, 3); expect(s.projectiles.filter(p => !p.fromPlayer)).toHaveLength(0); expect(s.gadgets!.beams).toBe(2);
    const base = scene('solar_beacon', 5); foe(base, 300, 0); base.projectiles.push({ ...{ id: 'n', pos: { x: 150, y: 0 }, vel: { x: 0, y: 0 }, radius: 5, hp: 1, maxHp: 1, damage: 5, fromPlayer: false, lifetime: 9, maxLifetime: 9, type: 'enemy_bullet' as const, color: '#ff0000' } });
    step(base, 3); expect(base.projectiles.filter(p => !p.fromPlayer)).toHaveLength(1);
  });

  it('Sega Rimbalzante: rimbalza sui bordi e non esce dallo schermo', () => {
    const s = scene('edge_saw', 3); foe(s, 200, 90); step(s, 0.05); s.player.abilities[0].timer = 99;
    const saw = s.gadgets!.saws[0], z = getWorldZoom(window.innerWidth), hw = window.innerWidth / 2 / z, hh = window.innerHeight / 2 / z;
    let turns = 0, vx = saw.vx, vy = saw.vy;
    step(s, 3.5, () => { if (Math.sign(saw.vx) !== Math.sign(vx) || Math.sign(saw.vy) !== Math.sign(vy)) turns++; vx = saw.vx; vy = saw.vy; expect(Math.abs(saw.x - s.camera.x)).toBeLessThanOrEqual(hw + 12); expect(Math.abs(saw.y - s.camera.y)).toBeLessThanOrEqual(hh + 12); });
    expect(turns).toBeGreaterThanOrEqual(2);
  });

  it('non si accumulano all\'infinito, nemmeno con tutti i bonus', () => {
    for (const w of NEW_WEAPONS) {
      const s = scene(w, 1, true); Object.assign(s.player, { projectileCountBonus: 2, durationBonus: 2, cooldownReduction: 0.8, areaBonus: 1 }); s.player.base = undefined;
      foe(s, 700, 0); s.touchDir = { x: 0, y: 1 }; let top = 0;
      step(s, 20, () => { s.touchDir = { x: Math.cos(s.time), y: Math.sin(s.time) }; const g = s.gadgets; if (g) top = Math.max(top, g.arcs.length + g.mines.length + g.turrets.length + g.saws.length); });
      expect(top, w).toBeLessThanOrEqual(30); expect(s.projectiles.length, w).toBeLessThan(120);
    }
  });
});
