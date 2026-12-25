// ---------------------------------------------------------------------------
// Titolo dei boss (fascia di 3 secondi all'arrivo): nome, sottotitolo tradotto e un motivo diverso per ogni boss.
// Il nome si adatta allo spazio tra le due immagini; se diventerebbe troppo piccolo va su due righe.
// I boss di Natale hanno la loro fascia (vedi drawChristmasBossIntro in engine.ts) ma usano la stessa scritta.
// ---------------------------------------------------------------------------
type L6 = Record<'it' | 'en' | 'es' | 'fr' | 'zh' | 'pl', string>;
type Motif = 'scan' | 'drops' | 'rings' | 'grid' | 'waves' | 'spiral' | 'crown' | 'eyes';
interface Intro { color: string; glow: string; /** centro e lati della fascia (r, g, b) */ mid: string; side: string; motif: Motif; sub: L6; }

const INTRO: Record<string, Intro> = {
  boss_death_star: { color: '#ffcf5a', glow: '#ff4a2a', mid: '70, 12, 6', side: '24, 20, 38', motif: 'scan',
    sub: { it: 'LA TIRANNIA DI FERRO', en: 'THE IRON TYRANNY', es: 'LA TIRANÍA DE HIERRO', fr: 'LA TYRANNIE DE FER', zh: '钢铁暴政', pl: 'ŻELAZNA TYRANIA' } },
  boss_xenomorph: { color: '#7dff8a', glow: '#1fdc4a', mid: '4, 52, 18', side: '2, 22, 12', motif: 'drops',
    sub: { it: 'MADRE DELLO SCIAME', en: 'MOTHER OF THE SWARM', es: 'MADRE DEL ENJAMBRE', fr: "MÈRE DE L'ESSAIM", zh: '虫群之母', pl: 'MATKA ROJU' } },
  boss_cthulhu: { color: '#a5ffcb', glow: '#00d98a', mid: '4, 58, 44', side: '10, 28, 26', motif: 'rings',
    sub: { it: 'IL SOGNATORE SI È SVEGLIATO', en: 'THE DREAMER HAS AWOKEN', es: 'EL SOÑADOR HA DESPERTADO', fr: "LE RÊVEUR S'EST ÉVEILLÉ", zh: '沉睡者已苏醒', pl: 'ŚNIĄCY SIĘ PRZEBUDZIŁ' } },
  boss_borg_cube: { color: '#b4ff9a', glow: '#39ff5a', mid: '6, 44, 14', side: '4, 20, 10', motif: 'grid',
    sub: { it: "L'ORDINE ASSOLUTO", en: 'ABSOLUTE ORDER', es: 'EL ORDEN ABSOLUTO', fr: "L'ORDRE ABSOLU", zh: '绝对秩序', pl: 'ABSOLUTNY PORZĄDEK' } },
  boss_space_kraken: { color: '#e0a6ff', glow: '#b04dff', mid: '54, 8, 84', side: '24, 6, 48', motif: 'waves',
    sub: { it: 'TERRORE DEGLI ABISSI STELLARI', en: 'TERROR OF THE STAR DEPTHS', es: 'TERROR DEL ABISMO ESTELAR', fr: 'TERREUR DES ABYSSES STELLAIRES', zh: '星渊之恐', pl: 'POSTRACH GWIEZDNYCH GŁĘBIN' } },
  boss_galaxy_devourer: { color: '#d9c2ff', glow: '#8f5bff', mid: '40, 10, 86', side: '16, 6, 40', motif: 'spiral',
    sub: { it: 'LA FAME SENZA FINE', en: 'THE ENDLESS HUNGER', es: 'EL HAMBRE SIN FIN', fr: 'LA FAIM SANS FIN', zh: '无尽饥渴', pl: 'NIENASYCONY GŁÓD' } },
  boss_void_emperor: { color: '#ffb0f4', glow: '#ff3fe0', mid: '84, 4, 92', side: '36, 4, 52', motif: 'crown',
    sub: { it: 'IL TRONO TI ATTENDE', en: 'THE THRONE AWAITS', es: 'EL TRONO TE ESPERA', fr: "LE TRÔNE T'ATTEND", zh: '王座在等你', pl: 'TRON CZEKA' } },
  boss_cosmic_horror: { color: '#fff08a', glow: '#ffd21f', mid: '6, 36, 66', side: '4, 16, 38', motif: 'eyes',
    sub: { it: 'LA FINE DI TUTTE LE COSE', en: 'THE END OF ALL THINGS', es: 'EL FIN DE TODAS LAS COSAS', fr: 'LA FIN DE TOUTE CHOSE', zh: '万物的终结', pl: 'KONIEC WSZYSTKIEGO' } },
};
export const INTRO_BOSSES = Object.keys(INTRO);
export const bossSubtitle = (type: string, lang: string): string => { const s = INTRO[type]?.sub; return s ? (s as Record<string, string>)[lang] || s.en : ''; };

const NAME_FONT = (size: number) => `900 ${size}px Orbitron, "Exo 2", sans-serif`;
const MAX_SIZE = 44, MIN_ONE_LINE = 34, MAX_TWO_LINES = 38, MIN_SIZE = 12;

/** Dimensione e righe del nome perche' stia in `max` pixel. `measure(testo, dimensione)`: larghezza del testo. */
export function fitName(name: string, max: number, measure: (text: string, size: number) => number): { lines: string[]; size: number } {
  const fit = (lines: string[], top: number): number => {
    const w = Math.max(...lines.map(l => measure(l, top)));
    return Math.max(MIN_SIZE, Math.min(top, Math.floor(top * max / Math.max(1, w))));
  };
  const one = fit([name], MAX_SIZE);
  const words = name.split(' ');
  if (one >= MIN_ONE_LINE || words.length < 2) return { lines: [name], size: one };
  // spezza dove la riga piu' lunga e' piu' corta
  let best: string[] = [name], width = Infinity;
  for (let i = 1; i < words.length; i++) {
    const lines = [words.slice(0, i).join(' '), words.slice(i).join(' ')], w = Math.max(...lines.map(l => measure(l, MAX_TWO_LINES)));
    if (w < width) { width = w; best = lines; }
  }
  const two = fit(best, MAX_TWO_LINES);
  return two > one ? { lines: best, size: two } : { lines: [name], size: one };
}

/** Nome e sottotitolo centrati nella fascia, tra le due immagini. `scale`: riduzione gia' applicata al disegno. */
export function drawIntroText(ctx: CanvasRenderingContext2D, o: { name: string; subtitle: string; color: string; glow: string; alpha: number; x: number; y: number; w: number; h: number; iconSize: number; scale: number }): void {
  const cx = o.x + o.w / 2, max = o.w - 2 * (o.iconSize + 26);
  const { lines, size } = fitName(o.name, max, (t, s) => { ctx.font = NAME_FONT(s); return ctx.measureText(t).width; });
  // il sottotitolo non scende mai sotto 11 pixel veri sullo schermo (se ci sta)
  let sub = Math.max(16, 11 / Math.max(0.3, o.scale));
  const subFont = (s: number) => `700 ${s}px "Exo 2", sans-serif`;
  ctx.font = subFont(sub); sub = Math.max(10, Math.min(sub, sub * max / Math.max(1, ctx.measureText(o.subtitle).width)));
  const lineH = size * 1.08, gap = 10, total = lines.length * lineH + (o.subtitle ? gap + sub : 0);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  let y = o.y + (o.h - total) / 2 + lineH / 2;
  ctx.globalAlpha = o.alpha; ctx.fillStyle = o.color; ctx.shadowColor = o.glow; ctx.shadowBlur = 26; ctx.font = NAME_FONT(size);
  for (const l of lines) { ctx.fillText(l, cx, y); y += lineH; }
  if (o.subtitle) {
    ctx.shadowBlur = 8; ctx.font = subFont(sub); ctx.fillStyle = '#ffffff'; ctx.globalAlpha = o.alpha * 0.88;
    ctx.fillText(o.subtitle, cx, y - lineH / 2 + gap + sub / 2);
  }
  ctx.globalAlpha = o.alpha; ctx.shadowBlur = 0; ctx.textBaseline = 'alphabetic';
}

function drawMotif(ctx: CanvasRenderingContext2D, m: Motif, time: number, x: number, y: number, w: number, h: number): void {
  const cx = x + w / 2, cy = y + h / 2, TAU = Math.PI * 2;
  const line = (...p: number[]) => { ctx.beginPath(); ctx.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]); ctx.stroke(); };
  if (m === 'scan') { const s = (time * 0.5 % 1) * w; line(x, y + 26, x + w, y + 26); line(x, y + h - 26, x + w, y + h - 26); ctx.fillRect(x + s - 60, y + 24, 120, 4); ctx.fillRect(x + w - s - 60, y + h - 28, 120, 4); }
  else if (m === 'drops') for (let i = 0; i < 16; i++) { const px = x + ((i * 0.618) % 1) * w, py = y + ((i * 0.37 + time * 0.35) % 1) * h; ctx.beginPath(); ctx.ellipse(px, py, 2 + i % 3, 4 + (i % 3) * 2, 0, 0, TAU); ctx.fill(); }
  else if (m === 'rings') for (let i = 0; i < 5; i++) { const r = 24 + ((time * 40 + i * 60) % 300); ctx.beginPath(); ctx.ellipse(cx, cy, r * 1.6, r * 0.5, 0, 0, TAU); ctx.stroke(); }
  else if (m === 'grid') { const step = 34, off = (time * 20) % step; for (let gx = x + off; gx < x + w; gx += step) line(gx, y, gx, y + h); for (let gy = y; gy <= y + h; gy += step) line(x, gy, x + w, gy); }
  else if (m === 'waves') for (let k = 0; k < 4; k++) { ctx.beginPath(); for (let i = 0; i <= 36; i++) { const px = x + (i / 36) * w, py = y + h * (0.2 + k * 0.2) + Math.sin(i * 0.55 + time * 2.4 + k * 1.3) * 12; if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py); } ctx.stroke(); }
  else if (m === 'spiral') for (let a = 0; a < 3; a++) { ctx.beginPath(); for (let i = 0; i <= 50; i++) { const r = i * w * 0.0105, t = i * 0.16 + a * TAU / 3 - time * 0.9, px = cx + Math.cos(t) * r, py = cy + Math.sin(t) * r * 0.3; if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py); } ctx.stroke(); }
  else if (m === 'crown') for (let i = 0; i < 15; i++) { const px = x + (i + 0.5) * w / 15, up = 9 + 8 * Math.abs(Math.sin(time * 1.6 + i)); line(px - 14, y + 26, px, y + 26 - up, px + 14, y + 26); line(px - 14, y + h - 26, px, y + h - 26 + up, px + 14, y + h - 26); }
  else for (let i = 0; i < 12; i++) { const px = x + ((i * 0.618 + 0.1) % 1) * w, py = y + 20 + ((i * 0.43) % 1) * (h - 40), open = Math.max(0.12, Math.abs(Math.sin(time * 1.1 + i * 1.7))); ctx.beginPath(); ctx.ellipse(px, py, 10, 6 * open, 0, 0, TAU); ctx.stroke(); ctx.beginPath(); ctx.arc(px, py, 2.6 * open, 0, TAU); ctx.fill(); }
}

export interface IntroBox { type: string; name: string; subtitle: string; alpha: number; time: number; x: number; y: number; w: number; h: number; iconSize: number; scale: number; }
export function drawBossIntro(ctx: CanvasRenderingContext2D, o: IntroBox): void {
  const c = INTRO[o.type]; if (!c) return;
  const g = ctx.createLinearGradient(o.x, o.y, o.x + o.w, o.y);
  g.addColorStop(0, `rgba(${c.side}, 0)`); g.addColorStop(0.16, `rgba(${c.side}, 0.82)`); g.addColorStop(0.5, `rgba(${c.mid}, 0.92)`); g.addColorStop(0.84, `rgba(${c.side}, 0.82)`); g.addColorStop(1, `rgba(${c.side}, 0)`);
  ctx.fillStyle = g; ctx.fillRect(o.x, o.y, o.w, o.h);
  ctx.save(); ctx.beginPath(); ctx.rect(o.x + o.w * 0.04, o.y, o.w * 0.92, o.h); ctx.clip();
  ctx.globalAlpha = o.alpha * 0.26; ctx.strokeStyle = c.glow; ctx.fillStyle = c.glow; ctx.lineWidth = 2;
  drawMotif(ctx, c.motif, o.time, o.x, o.y, o.w, o.h);
  ctx.restore();
  // bordi sottili che sfumano ai lati
  const e = ctx.createLinearGradient(o.x, o.y, o.x + o.w, o.y);
  e.addColorStop(0, 'rgba(0, 0, 0, 0)'); e.addColorStop(0.5, c.glow); e.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = e; ctx.globalAlpha = o.alpha; ctx.fillRect(o.x, o.y, o.w, 2); ctx.fillRect(o.x, o.y + o.h - 2, o.w, 2);
  drawIntroText(ctx, { ...o, color: c.color, glow: c.glow });
}
