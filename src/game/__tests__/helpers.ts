// Aiuti condivisi dai test del motore.
import { updateGame, applyLevelUpChoice, createInitialState, spawnEnemy } from '../engine';
import type { Enemy, EnemyType, GameState } from '../types';

export const DT = 1 / 60;

/** Contesto 2D finto: registra ogni chiamata e ogni proprieta' impostata, con i numeri arrotondati. */
export function fakeCtx(log: string[] = []): CanvasRenderingContext2D {
  const gradient = { addColorStop(o: number, c: string) { if (!(o >= 0 && o <= 1) || !c) throw new Error(`gradiente non valido: ${o} ${c}`); } };
  const target: Record<string, unknown> = { canvas: { width: 1280, height: 720 } };
  const fmt = (v: unknown) => (typeof v === 'number' ? v.toFixed(3) : typeof v === 'string' ? v : typeof v);
  return new Proxy(target, {
    get(t, prop) {
      if (prop in t) return t[prop as string];
      if (prop === 'measureText') return () => ({ width: 10, actualBoundingBoxAscent: 8, actualBoundingBoxDescent: 2 });
      if (prop === 'createRadialGradient' || prop === 'createLinearGradient' || prop === 'createConicGradient' || prop === 'createPattern') {
        return (...args: number[]) => { if (args.some(a => !Number.isFinite(a))) throw new Error(`${String(prop)}: valore non finito`); return gradient; };
      }
      if (prop === 'getTransform') return () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 });
      if (prop === 'getImageData') return () => ({ data: new Uint8ClampedArray(4) });
      if (prop === 'getLineDash') return () => [];
      return (...args: unknown[]) => {
        // come il canvas vero: un cerchio con raggio negativo e' un errore
        if (prop === 'arc' && (args[2] as number) < 0) throw new Error('arc: raggio negativo');
        if (prop === 'ellipse' && ((args[2] as number) < 0 || (args[3] as number) < 0)) throw new Error('ellipse: raggio negativo');
        log.push(`${String(prop)}(${args.map(fmt).join(',')})`);
      };
    },
    set(t, prop, v) { t[prop as string] = v; log.push(`${String(prop)}=${fmt(v)}`); return true; },
  }) as unknown as CanvasRenderingContext2D;
}

/** Fa avanzare la partita scegliendo sempre la prima carta del level up e chiudendo gli scrigni. */
export function run(s: GameState, seconds: number, each?: (s: GameState) => void): void {
  for (let i = 0; i < seconds / DT && !s.gameOver; i++) {
    if (s.levelUpPending && s.levelUpChoices.length) applyLevelUpChoice(s, s.levelUpChoices[0]);
    if (s.chestPending) s.chestPending = null;
    each?.(s);
    updateGame(s, DT);
  }
}

/** Stato "vuoto": nessuna arma, nessun nemico e nessuna ondata in arrivo. */
export function emptyState(mode: GameState['gameMode'] = 'normal'): GameState {
  const s = createInitialState('starter', mode);
  s.player.abilities = []; s.enemies = []; s.projectiles = [];
  s.nextBossWave = 999; s.bossSpawnCount = 1; s.openingStep = 999;
  return s;
}

/** Mette in scena un nemico fermo in un punto. */
export function place(s: GameState, type: EnemyType, x: number, y: number, o: Partial<Enemy> = {}): Enemy {
  const e = spawnEnemy(s, type);
  e.pos = { x, y };
  Object.assign(e, o);
  s.enemies.push(e);
  return e;
}

/** Esegue `fn` con Math.random fisso: niente nemici casuali, niente critici, risultati ripetibili. */
export function withFixedRandom<T>(fn: () => T, value = 0.5): T {
  const real = Math.random; Math.random = () => value;
  try { return fn(); } finally { Math.random = real; }
}

/** Esegue `fn` con una sequenza casuale ripetibile (sempre la stessa per lo stesso seme). */
export function withSeed<T>(seed: number, fn: () => T): T {
  const real = Math.random; let a = seed >>> 0;
  Math.random = () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  try { return fn(); } finally { Math.random = real; }
}
