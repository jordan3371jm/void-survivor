// Aspetto delle armi evolute: ogni evoluzione ha un effetto suo, ispirato al nome e all'arma di partenza.
// Le armi normali restano disegnate come prima; qui si disegna solo cio' che cambia quando sono evolute.
import type { GameState, Projectile, AbilityType } from './types';
import { powerLevel } from './progression';
import { boltPath, drawGlow, noise, rgba } from './glow';
import { boltGround } from './weaponFx';

const TAU = Math.PI * 2;

function evolved(state: GameState, type: AbilityType): boolean {
  return state.player.abilities.some(a => a.type === type && a.evolved);
}

/** Numero stabile ricavato dall'id: stessa forma per tutta la vita dell'oggetto. */
function seedOf(id: string): number { let n = 0; for (let i = 0; i < id.length; i++) n = (n * 31 + id.charCodeAt(i)) % 9973; return n; }

function glowDot(ctx: CanvasRenderingContext2D, r: number, inner: string, outer: string) {
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
  g.addColorStop(0, '#ffffff'); g.addColorStop(0.3, inner); g.addColorStop(1, outer);
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
}

function trail(ctx: CanvasRenderingContext2D, proj: Projectile, color: string, width: number, alpha = 0.6) {
  if (!proj.trail || proj.trail.length < 2) return;
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
  for (let i = 1; i < proj.trail.length; i++) {
    const k = i / proj.trail.length;
    ctx.strokeStyle = color; ctx.globalAlpha = k * alpha; ctx.lineWidth = width * k;
    ctx.beginPath(); ctx.moveTo(proj.trail[i - 1].x, proj.trail[i - 1].y); ctx.lineTo(proj.trail[i].x, proj.trail[i].y); ctx.stroke();
  }
  ctx.restore();
}

/** Proiettili delle armi evolute. Ritorna true se il proiettile e' stato disegnato qui. */
export function drawEvolvedProjectile(ctx: CanvasRenderingContext2D, proj: Projectile, time: number): boolean {
  if (!proj.evolved) return false;
  const rot = Math.atan2(proj.vel.y, proj.vel.x);
  const r = proj.radius;
  switch (proj.type) {
    case 'homing_laser_beam': { // Fulmini Cercatori: dardo allungato con scia azzurra
      trail(ctx, proj, '#5ecbff', 8);
      ctx.save(); ctx.translate(proj.pos.x, proj.pos.y); ctx.rotate(rot); ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = 'rgba(80,190,255,0.45)'; ctx.beginPath(); ctx.ellipse(-4, 0, r * 3, r * 1.6, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#9fd8ff'; ctx.beginPath(); ctx.ellipse(0, 0, r * 2, r * 0.9, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(r * 1.2, 0, r * 0.6, 0, TAU); ctx.fill();
      ctx.restore(); return true;
    }
    case 'photon_shot': { // Raffica di Luce: sfera dorata con bagliore a stella
      ctx.save(); ctx.translate(proj.pos.x, proj.pos.y); ctx.globalCompositeOperation = 'lighter';
      glowDot(ctx, r * 1.8, '#ffd23d', 'rgba(255,140,0,0)');
      ctx.rotate(time * 4); ctx.strokeStyle = 'rgba(255,240,180,0.9)'; ctx.lineWidth = 2;
      for (let i = 0; i < 4; i++) { ctx.rotate(Math.PI / 4); ctx.beginPath(); ctx.moveTo(-r * 2.6, 0); ctx.lineTo(r * 2.6, 0); ctx.stroke(); }
      ctx.restore(); return true;
    }
    case 'ion_shot': { // sfera ionica con scariche elettriche
      ctx.save(); ctx.translate(proj.pos.x, proj.pos.y); ctx.globalCompositeOperation = 'lighter';
      glowDot(ctx, r * 1.7, '#5ee7ff', 'rgba(40,80,255,0)');
      ctx.strokeStyle = '#d6f7ff'; ctx.lineWidth = 1.6;
      for (let i = 0; i < 3; i++) { const a = time * 9 + i * 2.1; ctx.beginPath(); ctx.moveTo(Math.cos(a) * r * 0.5, Math.sin(a) * r * 0.5); ctx.lineTo(Math.cos(a + 0.4) * r * 1.3, Math.sin(a + 0.4) * r * 1.3); ctx.lineTo(Math.cos(a - 0.2) * r * 2, Math.sin(a - 0.2) * r * 2); ctx.stroke(); }
      ctx.restore(); return true;
    }
    case 'kinetic_dart': { // dardi ambrati allungati (non rossi: si confondevano con i colpi dei nemici)
      ctx.save(); ctx.translate(proj.pos.x, proj.pos.y); ctx.rotate(rot); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(255,165,30,0.6)'; ctx.lineWidth = r * 2.6; ctx.beginPath(); ctx.moveTo(-r * 6, 0); ctx.lineTo(r * 2, 0); ctx.stroke();
      ctx.strokeStyle = '#fff3d6'; ctx.lineWidth = r * 0.9; ctx.beginPath(); ctx.moveTo(-r * 5, 0); ctx.lineTo(r * 1.6, 0); ctx.stroke();
      ctx.restore(); return true;
    }
    case 'asteroid_frag': { // Campo di Asteroidi Ghiacciati: rocce di ghiaccio con scia gelida
      trail(ctx, proj, '#bfe9ff', r, 0.5);
      ctx.save(); ctx.translate(proj.pos.x, proj.pos.y); ctx.rotate(time * 3 + proj.pos.x * 0.01);
      ctx.fillStyle = '#e8f7ff'; ctx.strokeStyle = '#7cc8ff'; ctx.lineWidth = 2; ctx.beginPath();
      for (let i = 0; i < 7; i++) { const a = i / 7 * TAU; const rr = r * (0.8 + ((i * 37) % 5) / 10); ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.restore(); return true;
    }
    case 'boomerang_proj': { // stella a cinque lame dorata che gira
      ctx.save(); ctx.translate(proj.pos.x, proj.pos.y); ctx.rotate(time * 14); ctx.globalCompositeOperation = 'lighter';
      glowDot(ctx, r * 1.4, 'rgba(255,224,102,0.6)', 'rgba(255,180,0,0)');
      ctx.fillStyle = '#ffe066'; ctx.beginPath();
      for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; const rr = i % 2 ? r * 0.45 : r * 1.25; ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
      ctx.closePath(); ctx.fill(); ctx.fillStyle = '#5a3d00'; ctx.beginPath(); ctx.arc(0, 0, r * 0.25, 0, TAU); ctx.fill();
      ctx.restore(); return true;
    }
    case 'quantum_bounce_proj': { // forma che cambia colore e figura di continuo
      const hue = (time * 400 + proj.pos.x) % 360; const sides = 3 + Math.floor((time * 6 + proj.pos.y * 0.01) % 4);
      ctx.save(); ctx.translate(proj.pos.x, proj.pos.y); ctx.rotate(time * 8); ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = `hsla(${hue},100%,65%,0.9)`; ctx.beginPath();
      for (let i = 0; i < sides; i++) { const a = i / sides * TAU; ctx.lineTo(Math.cos(a) * r * 1.3, Math.sin(a) * r * 1.3); }
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = `hsla(${(hue + 180) % 360},100%,70%,0.9)`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, r * 1.9, 0, TAU); ctx.stroke();
      ctx.restore(); return true;
    }
    case 'meteor_proj': { // Colpo Spezzastelle: colonna di fuoco affusolata; a terra il segno di dove cadra'
      const left = Math.max(0, proj.lifetime - 0.5), ty = proj.pos.y + proj.vel.y * left, k = 1 - Math.min(1, left), x = proj.pos.x, y = proj.pos.y;
      const r = Math.min(proj.radius, 42); // con tanti poteri cresceva fino a coprire mezzo schermo
      const R = (proj.aoeRadius || 60) * (1.5 - 0.5 * k);
      ctx.save(); ctx.strokeStyle = '#ff5a2a'; ctx.lineWidth = 3; ctx.globalAlpha = 0.3 + 0.5 * k;
      ctx.beginPath(); ctx.ellipse(x, ty, R, R * 0.7, 0, 0, TAU); ctx.stroke();
      ctx.lineWidth = 1.5; ctx.beginPath(); ctx.ellipse(x, ty, R * 0.6, R * 0.42, 0, 0, TAU); ctx.stroke();
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 3; i++) {
        const w = r * (1.1 - i * 0.3), L = r * (15 - i * 3.5), wob = Math.sin(time * 26 + i * 2) * r * 0.3;
        const g = ctx.createLinearGradient(x, y - L, x, y); g.addColorStop(0, 'rgba(255,30,60,0)'); g.addColorStop(0.6, i === 0 ? 'rgba(255,40,40,0.28)' : 'rgba(255,110,40,0.35)'); g.addColorStop(1, i === 2 ? 'rgba(255,245,215,0.95)' : 'rgba(255,90,30,0.7)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(x - w, y); ctx.quadraticCurveTo(x - w * 0.7 + wob, y - L * 0.5, x + wob * 0.6, y - L); ctx.quadraticCurveTo(x + w * 0.7 + wob, y - L * 0.5, x + w, y); ctx.arc(x, y, w, 0, Math.PI); ctx.closePath(); ctx.fill();
      }
      ctx.translate(x, y); glowDot(ctx, r * 1.7, '#ff7a1a', 'rgba(255,0,0,0)');
      ctx.restore(); return true;
    }
    case 'cryo_beam': { // Raggio di Stasi Criogenica: grande fiocco di ghiaccio a due corone che lascia brina
      trail(ctx, proj, '#8fe6ff', r * 0.9, 0.3);
      ctx.save(); ctx.translate(proj.pos.x, proj.pos.y);
      ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.7; drawGlow(ctx, 0, 0, r * 2, '#58c8ff', false);
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.lineJoin = 'round';
      for (let ring = 0; ring < 2; ring++) {
        ctx.save(); ctx.rotate((ring ? -1 : 1) * time * 2.4 + ring * 0.52); const L = r * (ring ? 0.85 : 1.4), w = r * (ring ? 0.2 : 0.24);
        for (let i = 0; i < 6; i++) {
          ctx.rotate(TAU / 6); ctx.fillStyle = ring ? '#ffffff' : i % 2 ? '#dff8ff' : '#7fd6ff'; ctx.strokeStyle = '#2f8fd0'; ctx.lineWidth = 1;
          ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(w, L * 0.5); ctx.lineTo(0, L); ctx.lineTo(-w, L * 0.5); ctx.closePath(); ctx.fill(); ctx.stroke();
          if (!ring) { ctx.strokeStyle = '#e8fbff'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(-w * 1.5, L * 0.78); ctx.lineTo(0, L * 0.52); ctx.lineTo(w * 1.5, L * 0.78); ctx.stroke(); }
        }
        ctx.restore();
      }
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(0, 0, r * 0.26, 0, TAU); ctx.fill();
      ctx.restore(); return true;
    }
    case 'lightning_bolt': { // saetta viola frastagliata
      // la forma cambia 14 volte al secondo (prima a ogni fotogramma: era uno sfarfallio) e si spegne sfumando
      const f = Math.floor(time * 14) + seedOf(proj.id); ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineJoin = 'round'; ctx.globalAlpha = Math.min(1, proj.lifetime / (proj.maxLifetime * 0.6));
      const y = boltGround(proj); boltPath(ctx, proj.pos.x + 20, y - 300, proj.pos.x, y, 26, f, 8);
      ctx.strokeStyle = 'rgba(150,90,255,0.35)'; ctx.lineWidth = 9; ctx.stroke(); ctx.strokeStyle = '#c48bff'; ctx.lineWidth = 3.4; ctx.stroke(); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.3; ctx.stroke();
      ctx.restore(); return true;
    }
    case 'void_lance': { // due raggi gemelli rosa-arancio
      trail(ctx, proj, '#ff4fd8', 10, 0.55);
      ctx.save(); ctx.translate(proj.pos.x, proj.pos.y); ctx.rotate(rot); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
      for (const off of [-6, 6]) { ctx.strokeStyle = 'rgba(255,120,60,0.6)'; ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(-40, off); ctx.lineTo(30, off * 0.3); ctx.stroke(); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(-34, off); ctx.lineTo(30, off * 0.3); ctx.stroke(); }
      glowDot(ctx, 12, '#ff4fd8', 'rgba(255,79,216,0)');
      ctx.restore(); return true;
    }
    case 'flame_puff': { // Forgia Solare: fiamma di plasma, azzurra alla bocca e viola in punta. Trasparente: si vede chi brucia
      const k = 1 - proj.lifetime / proj.maxLifetime, tint = k < 0.3 ? '#7fe0ff' : k < 0.65 ? '#4f8dff' : '#9a4dff';
      ctx.save(); ctx.translate(proj.pos.x, proj.pos.y); ctx.rotate(rot); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = Math.max(0, 1 - k * k) * 0.38;
      const g = ctx.createRadialGradient(r * 0.25, 0, 0, 0, 0, r);
      g.addColorStop(0, k < 0.3 ? 'rgba(240,252,255,0.95)' : rgba(tint, 0.85)); g.addColorStop(0.4, rgba(tint, 0.55)); g.addColorStop(1, rgba('#3a1fd0', 0));
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
      // lingua di fuoco dentro la nuvola: da' il verso della fiamma
      const n = noise(proj.id.length * 7 + proj.id.charCodeAt(proj.id.length - 1), Math.floor(time * 18)), h = r * (0.3 + 0.15 * n);
      ctx.globalAlpha *= 0.55; ctx.fillStyle = rgba(k < 0.5 ? '#a9e8ff' : '#b07bff', 0.5); ctx.beginPath(); ctx.moveTo(-r * 0.75, 0); ctx.bezierCurveTo(-r * 0.4, -h * 1.5, r * 0.1, -h, r * (0.7 + 0.2 * n), 0); ctx.bezierCurveTo(r * 0.1, h, -r * 0.4, h * 1.5, -r * 0.75, 0); ctx.fill();
      ctx.restore(); return true;
    }
    default: return false;
  }
}

/** Effetti delle evoluzioni che non sono proiettili (aure, anelli, droni, scudi, pozze). Si disegna nello spazio di gioco. */
export function drawEvolvedOverlays(ctx: CanvasRenderingContext2D, state: GameState): void {
  const p = state.player; const time = state.time;
  if (!p.abilities.some(a => a.evolved)) return;
  ctx.save();
  // doppio anello con raggi che bloccano lo spazio
  if (evolved(state, 'gravity_waves')) for (const w of state.gravityWaves) {
    const a = 1 - w.lifetime / w.maxLifetime; ctx.globalAlpha = a * 0.8; ctx.strokeStyle = '#b07bff'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(w.pos.x, w.pos.y, w.radius, 0, TAU); ctx.stroke();
    ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(w.pos.x, w.pos.y, w.radius * 0.85, 0, TAU); ctx.stroke();
    for (let i = 0; i < 12; i++) { const an = i / 12 * TAU + time; ctx.beginPath(); ctx.moveTo(w.pos.x + Math.cos(an) * w.radius * 0.85, w.pos.y + Math.sin(an) * w.radius * 0.85); ctx.lineTo(w.pos.x + Math.cos(an) * w.radius, w.pos.y + Math.sin(an) * w.radius); ctx.stroke(); }
    ctx.globalAlpha = 1;
  }
  // Lame al Plasma: lame luminose con nucleo bianco
  if (evolved(state, 'laser_swords')) for (const sw of state.laserSwords) {
    const sx = p.pos.x + Math.cos(sw.angle) * sw.distance, sy = p.pos.y + Math.sin(sw.angle) * sw.distance;
    const ex = sx + Math.cos(sw.angle + Math.PI / 2) * sw.length, ey = sy + Math.sin(sw.angle + Math.PI / 2) * sw.length;
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(61,255,110,0.35)'; ctx.lineWidth = 14; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(ex, ey); ctx.stroke();
    ctx.strokeStyle = '#3dff6e'; ctx.lineWidth = 6; ctx.stroke();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.restore();
  }
  // un anello luminoso continuo unisce i satelliti
  const sat = p.abilities.find(a => a.type === 'orbiting_satellites' && a.evolved);
  if (sat) {
    const d = Math.min((70 + powerLevel(sat) * 10) * (1 + p.areaBonus), 200);
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = 'rgba(155,231,255,0.25)'; ctx.lineWidth = 16; ctx.beginPath(); ctx.arc(p.pos.x, p.pos.y, d, 0, TAU); ctx.stroke();
    ctx.strokeStyle = '#9be7ff'; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(p.pos.x, p.pos.y, d, d * 0.92, time * 0.5, 0, TAU); ctx.stroke();
    ctx.restore();
  }
  // Orizzonte degli Eventi: disco nero con bordo di fuoco che ruota attorno alla nave
  const gf = p.abilities.find(a => a.type === 'gravity_field' && a.evolved);
  if (gf) {
    const R = (150 + Math.min(powerLevel(gf), 10) * 20) * (1 + p.areaBonus);
    ctx.save();
    const g = ctx.createRadialGradient(p.pos.x, p.pos.y, R * 0.55, p.pos.x, p.pos.y, R);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.75, 'rgba(10,0,25,0.35)'); g.addColorStop(0.92, 'rgba(255,140,40,0.35)'); g.addColorStop(1, 'rgba(255,140,40,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.pos.x, p.pos.y, R, 0, TAU); ctx.fill();
    ctx.globalCompositeOperation = 'lighter'; ctx.lineWidth = 3;
    for (let i = 0; i < 3; i++) { const st = time * (1.2 + i * 0.4) + i * 2; ctx.strokeStyle = i === 1 ? '#8f6bff' : '#ffb36b'; ctx.globalAlpha = 0.7; ctx.beginPath(); ctx.arc(p.pos.x, p.pos.y, R * (0.88 + i * 0.04), st, st + 1.6); ctx.stroke(); }
    ctx.restore();
  }
  // Scudo Deflettore: bolla esagonale azzurra
  if (p.shieldHits > 0 && evolved(state, 'energy_shield')) {
    const R = 46 + Math.sin(time * 3) * 2;
    ctx.save(); ctx.translate(p.pos.x, p.pos.y); ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = 'rgba(124,200,255,0.12)'; ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(124,200,255,0.8)'; ctx.lineWidth = 2;
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + time * 0.3; ctx.beginPath(); for (let k = 0; k < 6; k++) { const b = k / 6 * TAU; ctx.lineTo(Math.cos(a) * R * 0.55 + Math.cos(b) * R * 0.32, Math.sin(a) * R * 0.55 + Math.sin(b) * R * 0.32); } ctx.closePath(); ctx.stroke(); }
    ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.stroke();
    ctx.restore();
  }
  // saette dalla nave verso le zone colpite
  if (evolved(state, 'ion_storm')) {
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (const h of state.stormHitboxes) {
      if (h.lifetime > 0.35) continue;
      ctx.globalAlpha = (1 - h.lifetime / 0.35) * Math.min(1, 3 / Math.sqrt(state.stormHitboxes.length)); ctx.strokeStyle = '#c48bff'; ctx.lineWidth = 2.5;
      boltPath(ctx, p.pos.x, p.pos.y, h.pos.x, h.pos.y, 15, Math.floor(time * 14) + seedOf(h.id), 7);
      ctx.stroke(); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1; ctx.stroke();
    }
    ctx.restore();
  }
  // Pozze evolute: Sangue Acido (ribolle), Ordigno Big Bang (anelli di vita), Mangialuce (disco dorato)
  for (const pool of state.nebulaPools) {
    if (!(pool as any).evo) continue;
    const a = Math.max(0, 1 - pool.lifetime / pool.maxLifetime); const { x, y } = pool.pos; const R = pool.radius;
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    if (pool.source === 'antimatter_bomb') {
      for (let i = 0; i < 3; i++) { const rr = R * (((time * 0.6 + i / 3) % 1)); ctx.globalAlpha = a * (1 - rr / R); ctx.strokeStyle = i % 2 ? '#7dffb0' : '#ff3df0'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y, rr, 0, TAU); ctx.stroke(); }
    } else if (pool.source === 'stellar_blackhole') {
      ctx.globalAlpha = a; ctx.strokeStyle = '#ffcf70'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.ellipse(x, y, R * 0.75, R * 0.16, 0, 0, TAU); ctx.stroke();
      ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, R * 0.3, 0, TAU); ctx.stroke();
    } else if (!pool.kind) {
      ctx.globalAlpha = a * 0.5; ctx.fillStyle = '#c6ff3a';
      for (let i = 0; i < 2; i++) { const an = i * 1.7 + pool.id.length; const rr = R * 0.6 * ((time * 0.8 + i * 0.21) % 1); ctx.beginPath(); ctx.arc(x + Math.cos(an) * R * 0.5, y + Math.sin(an) * R * 0.5 - rr * 0.3, 2 + rr * 0.08, 0, TAU); ctx.fill(); }
      ctx.strokeStyle = '#a6ff00'; ctx.lineWidth = 1.5; ctx.globalAlpha = a * 0.28; ctx.beginPath(); ctx.arc(x, y, R * 0.95, 0, TAU); ctx.stroke();
    }
    ctx.restore();
  }
  ctx.restore();
}
