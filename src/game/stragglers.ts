// ---------------------------------------------------------------------------
// NEMICI RIMASTI INDIETRO: chi volava sempre nella stessa direzione li seminava. Restavano vivi e lontanissimi,
// occupavano tutti i posti (vedi enemyRoom) e non ne arrivavano altri: lo schermo restava vuoto e si sopravviveva
// senza combattere. Ora ricompaiono davanti alla nave, fuori dallo schermo, uno alla volta e con la vita che avevano.
// I boss e i mini boss invece accelerano quando escono dallo schermo, finche' non ci rientrano: seminarli voleva dire
// aspettare che si indebolissero da soli. A Natale non succede niente di diverso da prima.
// ---------------------------------------------------------------------------
import type { GameState } from './types';
import { getWorldZoom } from './engine';

/** Quanto oltre il punto di arrivo dei nemici nuovi deve trovarsi un nemico per essere richiamato. */
const LEFT_BEHIND = 480;
/** Un richiamo ogni tanti secondi: circa il ritmo degli arrivi normali. Durante un boss si rallenta, come gli arrivi. */
const EVERY = 0.05, EVERY_BOSS = 0.25;

/** Boss e mini boss fuori dallo schermo: corrono verso la nave, piu' veloci di lei, e si fermano appena sono di nuovo in vista. */
function chaseShip(state: GameState, dt: number): void {
  const p = state.player, z = getWorldZoom(window.innerWidth), hw = window.innerWidth / 2 / z, hh = window.innerHeight / 2 / z;
  for (const e of state.enemies) {
    if (!(e.isBoss || e.isMini) || e.hp <= 0) continue;
    const dx = p.pos.x - e.pos.x, dy = p.pos.y - e.pos.y, d = Math.hypot(dx, dy) || 1, ax = Math.abs(dx), ay = Math.abs(dy);
    if (ax > hw + e.radius || ay > hh + e.radius) e.chasing = true; else if (ax < hw * 0.7 && ay < hh * 0.7) e.chasing = false;
    if (!e.chasing || (e.freezeTimer || 0) > 0) continue;
    const step = Math.min(d, (Math.hypot(p.vel.x, p.vel.y) + 260) * dt); e.pos.x += dx / d * step; e.pos.y += dy / d * step;
  }
}

export function recallStragglers(state: GameState, dt: number): void {
  if (state.gameMode === 'christmas') return;
  chaseShip(state, dt); if (state.gameMode === 'boss_rush') return;
  state.recallTimer = (state.recallTimer || 0) - dt; if (state.recallTimer > 0) return;
  const p = state.player, v = Math.hypot(p.vel.x, p.vel.y); if (v < 40) return; // da fermo ci pensano loro ad arrivare
  const near = Math.max(Math.hypot(window.innerWidth, window.innerHeight) / getWorldZoom(window.innerWidth) * 0.6, 400), far = near + LEFT_BEHIND;
  for (const e of state.enemies) {
    if (e.isBoss || e.isMini || e.hp <= 0 || (e.type === 'star_thief' && e.sp?.phase === 2)) continue;
    if (Math.hypot(e.pos.x - p.pos.x, e.pos.y - p.pos.y) < far) continue;
    const a = Math.atan2(p.vel.y, p.vel.x) + (Math.random() - 0.5) * 2, r = near + Math.random() * 160;
    e.pos = { x: p.pos.x + Math.cos(a) * r, y: p.pos.y + Math.sin(a) * r }; e.push = undefined; e.mv = undefined; // riprende la rotta da qui
    state.recallTimer = state.bossActive ? EVERY_BOSS : EVERY; return;
  }
  state.recallTimer = 0.5; // nessuno lontano: si ricontrolla con calma
}
