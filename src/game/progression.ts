// ---------------------------------------------------------------------------
// Scrigni del tesoro, evoluzione delle armi e oggetti da raccogliere.
// ---------------------------------------------------------------------------
import { getEvolutionColor } from './evolutions';
import type { Ability, AbilityType, ChestReward, GameState, Pickup, Vector2 } from './types';

/** Arma -> passiva necessaria per l'evoluzione (arma al livello massimo + passiva + scrigno di un boss). */
export const EVOLUTIONS: Partial<Record<AbilityType, AbilityType>> = {
  homing_laser: 'passive_fusion_core',
  photon_gun: 'passive_kinetic_accelerator',
  ion_gun: 'passive_void_tome',
  drone_swarm: 'passive_molecular_replicator',
  gravity_waves: 'passive_gravity_field',
  void_lance: 'passive_void_tome',
  cryo_lance: 'passive_quantum_binder',
  energy_shield: 'passive_plating',
  asteroid_fragment: 'passive_stellar_candelabrum',
  antimatter_bomb: 'passive_quantum_reactor',
  laser_swords: 'passive_fusion_core',
  kinetic_darts: 'passive_kinetic_accelerator',
  meteor: 'passive_stellar_candelabrum',
  neutronium_boomerang: 'passive_neutronium_heart',
  orbiting_satellites: 'passive_quantum_binder',
  plasma_flamethrower: 'passive_pulsar_heart',
  gravity_field: 'passive_gravity_field',
  corrosive_nebula: 'passive_regen_core',
  quantum_bounce: 'passive_quantum_binder',
  ion_storm: 'passive_ionic_thrusters',
  stellar_blackhole: 'passive_cosmic_dust',
  probe_x: 'passive_galactic_crown',
  probe_y: 'passive_galactic_coin',
  prism_ray: 'passive_molecular_replicator',
  arc_slash: 'passive_stellar_candelabrum',
  volt_arc: 'passive_ionic_thrusters',
  star_mines: 'passive_cosmic_dust',
  siege_turret: 'passive_plating',
  solar_beacon: 'passive_pulsar_heart',
  edge_saw: 'passive_kinetic_accelerator',
};

let pid = 0;

/**
 * Numero di colpi da sparare quando il conto non e' intero (1,4 colpi = uno sicuro e un secondo quattro volte su dieci).
 * Cosi' il Replicatore Molecolare serve dal primo livello anche alle armi da un colpo solo.
 */
export function copies(n: number): number { const whole = Math.floor(n + 1e-9), part = n - whole; return part > 1e-6 && Math.random() < part ? whole + 1 : whole; }

/**
 * Livello di potenza di un'arma: quello che decide numero di colpi, area e portata. Un'arma evoluta mostra di nuovo
 * i livelli da 1 a 5, ma la potenza continua dal 10 (prima ripartiva da 1 e perdeva lame, satelliti e area:
 * 8 armi su 22 diventavano piu' deboli proprio quando si evolvevano).
 */
export function powerLevel(a: Pick<Ability, 'level' | 'evolved'>): number { return a.evolved ? 9 + a.level : a.level; }

/** Trasforma un'arma al livello massimo nella sua versione evoluta, sempre piu' forte di quella di partenza. */
export function evolveAbility(a: Ability): void {
  a.evolved = true;
  a.color = getEvolutionColor(a.type) || a.color;
  a.damage *= 1.5; a.cooldown = Math.max(0.05, a.cooldown * 0.85);
  a.level = 1; a.maxLevel = 5;
}

export function spawnPickup(state: GameState, pos: Vector2, type: Pickup['type']): void {
  if (!state.pickups) state.pickups = [];
  if (type !== 'chest' && state.pickups.length > 25) return;
  state.pickups.push({ id: `p${pid++}`, type, pos: { x: pos.x, y: pos.y }, t: 0 });
}

/** Possibili oggetti lasciati da un nemico normale (la fortuna li rende piu' frequenti). */
export function rollEnemyDrop(state: GameState, pos: Vector2): void {
  const r = Math.random();
  const luck = 1 + Math.max(0, state.player.luckBonus);
  if (r < 0.012 * luck) spawnPickup(state, pos, 'heart');
  else if (r < 0.016 * luck) spawnPickup(state, pos, 'magnet');
}

/** Calcola il contenuto dello scrigno e lo applica subito. */
function openChest(state: GameState, upgradeAbility: (a: any) => any, applyPassives: () => void): ChestReward[] {
  const p = state.player;
  const rewards: ChestReward[] = [];
  // 1) evoluzione: la prima arma al livello massimo si evolve (non serve piu' la passiva abbinata)
  const evo = p.abilities.find(a => !a.type.startsWith('passive_') && !a.evolved && a.level >= a.maxLevel && EVOLUTIONS[a.type]);
  if (evo) {
    evolveAbility(evo);
    state.evolutionsDone = (state.evolutionsDone || 0) + 1;
    rewards.push({ kind: 'evolve', abilityType: evo.type });
  }
  // 2) fino a 3 potenziamenti di abilita' non al massimo
  const upgradable = p.abilities.filter(a => a.level < a.maxLevel).sort(() => Math.random() - 0.5);
  const count = evo ? 2 : 3;
  for (const a of upgradable.slice(0, count)) {
    const idx = p.abilities.indexOf(a);
    p.abilities[idx] = upgradeAbility(a);
    rewards.push({ kind: 'upgrade', abilityType: a.type, level: a.level + 1 });
  }
  if (rewards.some(r => r.kind === 'upgrade')) applyPassives();
  // 3) monete e cura
  const coins = 100 + 50 * (state.bossesDefeated || 0);
  state.coinsEarned += coins;
  rewards.push({ kind: 'coins', amount: coins });
  const heal = Math.round(p.maxHp * 0.3);
  p.hp = Math.min(p.maxHp, p.hp + heal);
  rewards.push({ kind: 'heal', amount: heal });
  return rewards;
}

/**
 * Bottino doppio (pubblicita' con premio facoltativa): di nuovo le monete dello scrigno
 * e un potenziamento in piu' per un'abilita' non ancora al massimo.
 */
export function doubleChestRewards(state: GameState, upgradeAbility: (a: any) => any, applyPassives: () => void): ChestReward[] {
  const p = state.player;
  const rewards: ChestReward[] = [];
  const upgradable = p.abilities.filter(a => a.level < a.maxLevel).sort(() => Math.random() - 0.5);
  const a = upgradable[0];
  if (a) {
    const idx = p.abilities.indexOf(a);
    p.abilities[idx] = upgradeAbility(a);
    rewards.push({ kind: 'upgrade', abilityType: a.type, level: a.level + 1 });
    applyPassives();
  }
  const coins = 100 + 50 * (state.bossesDefeated || 0);
  state.coinsEarned += coins;
  rewards.push({ kind: 'coins', amount: coins });
  return rewards;
}

/** Raccolta degli oggetti a terra (chiamata ogni frame). */
export function updatePickups(state: GameState, dt: number, upgradeAbility: (a: any) => any, applyPassives: () => void, onSfx: (t: string) => void): void {
  const list = state.pickups;
  if (!list || list.length === 0) return;
  const p = state.player;
  for (let i = list.length - 1; i >= 0; i--) {
    const it = list[i];
    it.t += dt;
    const dx = p.pos.x - it.pos.x, dy = p.pos.y - it.pos.y;
    const d = Math.hypot(dx, dy);
    // gli oggetti vicini vengono attirati verso la nave
    const attract = it.type === 'chest' ? 170 : it.type === 'coin' || it.type === 'coinbag' ? Math.max(160, p.magnetRange * 1.6) : Math.max(120, p.magnetRange * 1.3);
    if (d < attract && d > 1) { const sp = 260 * dt; it.pos.x += dx / d * Math.min(sp, d); it.pos.y += dy / d * Math.min(sp, d); }
    if (d > p.radius + 22) continue;
    list.splice(i, 1);
    if (it.type === 'heart') { p.hp = Math.min(p.maxHp, p.hp + p.maxHp * 0.25); onSfx('levelup'); }
    else if (it.type === 'magnet') { for (const o of state.expOrbs) o.magnetized = true; onSfx('energy_shield'); }
    else if (it.type === 'chest') { state.chestsOpened = (state.chestsOpened || 0) + 1; state.chestPending = openChest(state, upgradeAbility, applyPassives); onSfx('levelup'); }
    else if (it.type === 'coin' || it.type === 'coinbag') {
      const v = Math.max(1, Math.round((it.value || (it.type === 'coin' ? 10 : 60)) * (1 + (p.coinBonus || 0) + (p.luckBonus || 0))));
      state.coinsEarned += v;
      state.damageNumbers.push({ id: `cn${pid++}`, pos: { x: p.pos.x, y: p.pos.y - 34 }, value: v, lifetime: 1.1, maxLifetime: 1.1, color: '#fde047', isCrit: false });
      onSfx('energy_shield');
    }
    else if (it.type === 'bomb') {
      // spazza via i nemici normali sullo schermo; mini boss e boss perdono solo una parte della vita
      const RX = 1000, RY = 760;
      for (const e of state.enemies) {
        if (e.hp <= 0 || Math.abs(e.pos.x - p.pos.x) > RX || Math.abs(e.pos.y - p.pos.y) > RY) continue;
        if (e.isBoss) e.hp -= e.maxHp * 0.06;
        else if (e.isMini) e.hp -= e.maxHp * 0.2;
        else e.hp = 0;
      }
      state.bombFlash = 1; state.screenShake = Math.max(state.screenShake, 0.7); onSfx('antimatter_bomb');
    }
    else if (it.type === 'freeze') { state.stasisTimer = 6; onSfx('cryo_lance'); }
  }
}

export function claimChest(state: GameState): void {
  state.chestPending = null;
}

const TAU = Math.PI * 2;

/** Disegno degli oggetti a terra (coordinate del mondo). */
export function drawPickups(ctx: CanvasRenderingContext2D, state: GameState): void {
  const list = state.pickups;
  if (!list) return;
  for (const it of list) {
    const bob = Math.sin(state.time * 4 + it.pos.x) * 3;
    const x = it.pos.x, y = it.pos.y + bob;
    ctx.save();
    // alone
    ctx.globalCompositeOperation = 'lighter';
    const col = it.type === 'heart' ? '255,60,100' : it.type === 'magnet' ? '80,180,255' : it.type === 'bomb' ? '255,120,60' : it.type === 'freeze' ? '120,230,255' : '255,200,60';
    const g = ctx.createRadialGradient(x, y, 2, x, y, it.type === 'chest' ? 60 : 30);
    g.addColorStop(0, `rgba(${col},0.55)`); g.addColorStop(1, `rgba(${col},0)`);
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, it.type === 'chest' ? 60 : 30, 0, TAU); ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
    if (it.type === 'heart') {
      ctx.fillStyle = '#ff3d6e'; ctx.strokeStyle = '#ffd1dc'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x, y + 9);
      ctx.bezierCurveTo(x - 16, y - 2, x - 9, y - 15, x, y - 6);
      ctx.bezierCurveTo(x + 9, y - 15, x + 16, y - 2, x, y + 9);
      ctx.fill(); ctx.stroke();
    } else if (it.type === 'coin' || it.type === 'coinbag') {
      if (it.type === 'coin') {
        const sq = Math.abs(Math.cos(state.time * 5 + it.pos.x)); // moneta che gira
        ctx.fillStyle = '#f59e0b'; ctx.beginPath(); ctx.ellipse(x, y, 9 * Math.max(0.2, sq), 9, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = '#fde047'; ctx.beginPath(); ctx.ellipse(x, y, 6.5 * Math.max(0.15, sq), 6.5, 0, 0, TAU); ctx.fill();
      } else {
        ctx.fillStyle = '#7c4a1e'; ctx.beginPath(); ctx.ellipse(x, y + 4, 13, 11, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = '#a0632a'; ctx.beginPath(); ctx.ellipse(x - 3, y + 2, 8, 7, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = '#5b3412'; ctx.fillRect(x - 6, y - 9, 12, 4);
        ctx.fillStyle = '#fde047'; ctx.beginPath(); ctx.arc(x + 1, y + 5, 4.5, 0, TAU); ctx.fill();
        ctx.fillStyle = '#f59e0b'; ctx.font = 'bold 7px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('$', x + 1, y + 5.5);
      }
    } else if (it.type === 'bomb') {
      ctx.fillStyle = '#1f2937'; ctx.beginPath(); ctx.arc(x, y + 2, 11, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#fb923c'; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = '#4b5563'; ctx.fillRect(x - 4, y - 12, 8, 5);
      ctx.strokeStyle = '#d6d3d1'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x, y - 12); ctx.quadraticCurveTo(x + 6, y - 18, x + 9, y - 15); ctx.stroke();
      const sp = 2 + Math.sin(state.time * 20) * 1.5;
      ctx.fillStyle = '#fde047'; ctx.beginPath(); ctx.arc(x + 9, y - 15, sp + 1.5, 0, TAU); ctx.fill();
      ctx.fillStyle = '#fb923c'; ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('★', x, y + 3);
    } else if (it.type === 'freeze') {
      // clessidra di ghiaccio
      ctx.fillStyle = 'rgba(120, 230, 255, 0.9)'; ctx.strokeStyle = '#e0f7ff'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x - 9, y - 12); ctx.lineTo(x + 9, y - 12); ctx.lineTo(x + 2, y); ctx.lineTo(x + 9, y + 12); ctx.lineTo(x - 9, y + 12); ctx.lineTo(x - 2, y); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#0e7490'; ctx.fillRect(x - 11, y - 14, 22, 3); ctx.fillRect(x - 11, y + 11, 22, 3);
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.moveTo(x - 4, y + 10); ctx.lineTo(x + 4, y + 10); ctx.lineTo(x, y + 4); ctx.closePath(); ctx.fill();
    } else if (it.type === 'magnet') {
      ctx.lineWidth = 6; ctx.lineCap = 'butt';
      ctx.strokeStyle = '#ff4d5e'; ctx.beginPath(); ctx.arc(x, y, 9, Math.PI, TAU); ctx.stroke();
      ctx.strokeStyle = '#e5e7eb'; ctx.beginPath(); ctx.moveTo(x - 9, y); ctx.lineTo(x - 9, y + 8); ctx.moveTo(x + 9, y); ctx.lineTo(x + 9, y + 8); ctx.stroke();
    } else {
      // scrigno: base, coperchio, borchie dorate, raggi di luce
      const s = 1 + Math.sin(state.time * 5) * 0.05;
      ctx.translate(x, y); ctx.scale(s, s);
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = 'rgba(255,220,120,0.25)';
      for (let k = 0; k < 8; k++) { const a = state.time * 0.8 + k * TAU / 8; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a - 0.12) * 70, Math.sin(a - 0.12) * 70); ctx.lineTo(Math.cos(a + 0.12) * 70, Math.sin(a + 0.12) * 70); ctx.closePath(); ctx.fill(); }
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = '#7c3a12'; ctx.fillRect(-20, -4, 40, 22);
      ctx.fillStyle = '#a3521c'; ctx.beginPath(); ctx.moveTo(-22, -4); ctx.quadraticCurveTo(0, -24, 22, -4); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#fbbf24'; ctx.fillRect(-22, -6, 44, 4); ctx.fillRect(-3, -8, 6, 26); ctx.fillRect(-22, 14, 44, 4);
      ctx.fillStyle = '#fff3c4'; ctx.fillRect(-4, 2, 8, 7);
    }
    ctx.restore();
  }
}
