import { describe, expect, it } from 'vitest';
import { applyPassiveAbilities, createAbility, createInitialState, renderGame, spawnEnemy, updateGame, upgradeAbility } from '../engine';
import { evolveAbility } from '../progression';
import { drawStyledBeam } from '../bossFx';
import { boltGround } from '../weaponFx';
import type { AbilityType, GameState } from '../types';
import { DT, fakeCtx, withSeed } from './helpers';

// Difetti che si vedono solo guardando un fotogramma alla volta
const paint = (s: GameState) => { const log: string[] = []; renderGame(fakeCtx(log), s, 1280, 720, 'en', true); return log; };
const nums = (l: string) => (/\(([^)]*)\)/.exec(l)?.[1] || '').split(',').map(Number);
function armed(w: AbilityType, evolved: boolean): GameState {
  const s = createInitialState('starter', 'normal'); let a = createAbility(w); for (let i = 0; i < 9; i++) a = upgradeAbility(a); if (evolved) evolveAbility(a);
  s.player.abilities = [a]; applyPassiveAbilities(s.player); s.crates = []; const e = spawnEnemy(s, 'void_spider'); e.pos = { x: 200, y: 0 }; e.hp = e.maxHp = 1e7; e.speed = 0; e.damage = 0; s.enemies = [e]; return s;
}

describe('fotogramma per fotogramma', () => {
  it('dopo un colpo la nave lampeggia ma non sparisce mai', () => {
    const s = createInitialState('starter', 'normal'); s.enemies = []; s.crates = []; const seen = new Set<string>();
    for (let i = 0; i < 40; i++) { s.time = 3 + i * DT; s.player.invincibleTimer = 0.5; const log = paint(s); expect(log.some(l => l === 'strokeStyle=rgba(120, 235, 255, 0.45)'), `fotogramma ${i}`).toBe(true); for (const l of log) if (l === 'globalAlpha=0.450') seen.add('attenuata'); }
    expect(seen.has('attenuata')).toBe(true);
  });
  it('un nemico che nasce dentro lo schermo compare sfumando, uno gia\' in vista resta pieno', () => {
    const s = createInitialState('starter', 'normal'); s.crates = []; const e = spawnEnemy(s, 'void_spider'); e.pos = { x: 300, y: 0 }; s.enemies = [e];
    const alpha = () => { const log = paint(s), i = log.findIndex(l => l.startsWith('translate(300.000')); return Number((log.slice(i, i + 6).find(l => l.startsWith('globalAlpha=')) || 'globalAlpha=1').split('=')[1]); };
    s.time = 5; expect(alpha()).toBeLessThan(0.35); s.time = 5.15; const mid = alpha(); expect(mid).toBeGreaterThan(0.3); expect(mid).toBeLessThan(0.9); s.time = 6; expect(alpha()).toBe(1);
  });
  it('il fendente evoluto si apre dal centro e non forma un anello pieno appena partito', () => withSeed(2, () => {
    const s = armed('arc_slash', true); for (let i = 0; i < 300 && !s.projectiles.some(p => p.type === 'arc_slash'); i++) { s.waveTimer = 0; updateGame(s, DT); }
    const p = s.projectiles.find(q => q.type === 'arc_slash')!, arcs = (log: string[]) => log.filter(l => l.startsWith('arc(') && l.includes(',-1.160,1.160')).map(l => nums(l)[2] / 1.1); // velo piu' esterno della mezzaluna
    const first = Math.max(...arcs(paint(s))); expect(first).toBeLessThan(p.radius * 0.5); for (const q of s.projectiles) q.lifetime = q.maxLifetime * 0.5; expect(Math.max(...arcs(paint(s)))).toBeCloseTo(p.radius, 0);
  }));
  it('i raggi dei boss si aprono in un attimo invece di accendersi pieni', () => {
    const width = (t: number) => { const log: string[] = []; drawStyledBeam(fakeCtx(log), { id: 'raggio', kind: 'beam', style: 'superlaser', color: '#ff9a3c', x: 0, y: 0, angle: 0, length: 800, width: 60, radius: 0, telegraph: 1, active: 1, followBoss: 'boss', t } as never, 800, t); return Math.max(...log.filter(l => l.startsWith('fillRect(')).map(l => nums(l)[3])); };
    expect(width(1.005)).toBeLessThan(width(1.3) * 0.45); expect(width(1.13)).toBeGreaterThan(width(1.3) * 0.75);
  });
  it('quando parte un colpo a cono resta accesa tutta la zona che fa danno, non solo la lama', () => {
    for (const style of ['slash', 'sting', 'whip']) {
      const s = createInitialState('starter', 'normal'); s.enemies = []; s.crates = []; s.time = 9;
      (s as unknown as { bossHazards: unknown[] }).bossHazards = [{ id: 'cono', kind: 'cone', style, color: '#ff5a2e', x: 200, y: 40, angle: 0.5, spread: 1.2, radius: 260, length: 0, width: 0, telegraph: 1, active: 0.4, damage: 10, dps: 0, t: 1.01 }];
      const arcs = paint(s).filter(l => l.startsWith('arc(')).map(nums); // l'arco intero, da un bordo all'altro
      expect(arcs.some(a => Math.abs(a[2] - 260) < 1 && Math.abs((a[4] - a[3]) - 1.2) < 0.02), style).toBe(true);
    }
  });
  it('il fulmine della tempesta tocca terra subito, dove c\'e\' il danno, e cambia forma poche volte al secondo', () => withSeed(6, () => {
    const s = armed('ion_storm', true); for (let i = 0; i < 400 && !s.stormHitboxes.length; i++) { s.waveTimer = 0; updateGame(s, DT); }
    const b = s.projectiles.find(p => p.type === 'lightning_bolt')!; expect(Math.min(...s.stormHitboxes.map(h => Math.hypot(h.pos.x - b.pos.x, h.pos.y - boltGround(b))))).toBeLessThan(2);
    const shape = () => paint(s).filter(l => l.startsWith('lineTo(')).slice(0, 40).join(); s.time = 10.001; const a = shape(); s.time = 10.012; expect(shape()).toBe(a);
  }));
});
