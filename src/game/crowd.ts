// Distanza tra i nemici: chi si sovrappone si allontana un po'. Prima si ammucchiavano uno sull'altro e la folla
// diventava una macchia in cui non si capiva quanti erano ne' chi stava per colpire.
import type { Enemy, GameState } from './types';
import type { SpatialGrid } from './spatial';

const near: Enemy[] = [];
const isHeavy = (e: Enemy) => !!e.isBoss || !!e.isMini;
/** I nemici piu' piccoli sono disegnati piu' grandi della loro area di contatto: conta quello che si vede. */
const bodyRadius = (e: Enemy) => Math.max(e.radius, 17);
/** Distanza minima tra due nemici: gli sciami restano piu' fitti. */
const spacing = (a: Enemy, b: Enemy) => a.pattern === 'swarm' && b.pattern === 'swarm' ? 13 : (bodyRadius(a) + bodyRadius(b)) * 0.92;

let turn = 0;
/** Da chiamare dopo il movimento, con la griglia appena costruita. Ogni frame si occupa di meta' dei nemici. */
export function separateEnemies(state: GameState, grid: SpatialGrid<Enemy>, dt: number): void {
  if ((state.stasisTimer || 0) > 0) return;
  const list = state.enemies, k = 1 - Math.exp(-14 * dt * 2); turn ^= 1;
  for (let i = turn; i < list.length; i += 2) {
    const e = list[i]; if (isHeavy(e) || e.hp <= 0 || e.speed <= 0) continue; // boss e congelati non si spostano
    let px = 0, py = 0, n = 0;
    for (const o of grid.query(e.pos, bodyRadius(e) + 8, near)) {
      if (o === e || isHeavy(o) || o.hp <= 0) continue;
      let dx = e.pos.x - o.pos.x, dy = e.pos.y - o.pos.y, d = Math.hypot(dx, dy); const min = spacing(e, o); if (d >= min) continue;
      if (d < 0.01) { const a = i * 2.399; dx = Math.cos(a); dy = Math.sin(a); d = 1; } // nati nello stesso punto: ognuno va da una parte
      const w = (min - d) / d; px += dx * w; py += dy * w; if (++n >= 6) break;
    }
    if (n) { const q = k * 0.5 / Math.sqrt(n), len = Math.hypot(px, py) * q, cap = len > 6 ? 6 / len : 1; e.pos.x += px * q * cap; e.pos.y += py * q * cap; }
  }
}
