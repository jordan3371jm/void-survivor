import { appBossName } from './appNames';
import { plFromEn } from './pl';
import type { NebulaPool } from './types';
import { drawEvolvedProjectile, drawEvolvedOverlays } from './evoFx';
import type { ChestReward } from './types';
import { GameState, Player, Enemy, Projectile, Particle, ExpOrb, Star, Nebula, Ability, AbilityType, LevelUpChoice, Vector2, EnemyType, ShipType, DamageNumber, GameMode } from './types';
import { playShoot, playPassiveSound, playHit } from './audio';
import { getAbilityInfo } from './abilityInfo';
import { updateBoss, updateBossHazards, clearBossHazards, drawBossHazards, drawBossAura, bossPose, drawBossPoseFx, drawBossGhosts, startBossEntrance } from './bosses';
import { updateXmasProjectile, drawXmasProjectile } from './xmasFx';
import { updatePickups, drawPickups, spawnPickup, rollEnemyDrop, doubleChestRewards, powerLevel } from './progression';
export { powerLevel } from './progression';
import { ensureProbe, updateProbes, drawProbes } from './probes';
import { SpatialGrid } from './spatial';
import { drawChristmasStage, drawSnow, preloadStage, resetStageCaches } from './stage';
import { updateCrates, drawCrates } from './crates';
import { addFx, burstColor, drawFx, matterOf, updateFx } from './fx';
import { drawDangerVignette, drawGlow, resetGlowCache } from './glow';
import { drawBaseProjectile, drawDrones, drawGravityField, drawGravityWaves, drawPool, drawSatellites, drawShield, drawStormZone, drawSwords } from './weaponFx';
import { CHRISTMAS_BOSSES, CHRISTMAS_MINIS, christmasEnemyPool, christmasName, christmasSubtitle, isChristmasType } from './christmas';
import { drawMiniGear } from './miniFx';
import { SHIP_BONUS } from './ships';
import { sectorPool, sectorPower, sectorSwarmGroup, SECTORS, SECTOR_BOSS_HP, SECTOR_MINI_HP } from './sectors';
import { separateEnemies } from './crowd';
import { drawTurned, resetSpriteSheets } from './spriteSheet';
import { drawPlanet, resetSceneryCache, SCENERIES, updateScenery } from './scenery';
import { enemyPose, frontGuard, solidify, steerEnemy } from './enemyAI';
import { enemyPool, isVeteran, VETERAN_EXP, VETERAN_HP, FIRST_MINI_HP, OPENING } from './waves';
export { getAbilityInfo } from './abilityInfo';

let idCounter = 0;
const genId = () => `e${idCounter++}`;
// griglia spaziale dei nemici, ricostruita a ogni frame per le collisioni dei proiettili
const enemyGrid = new SpatialGrid<Enemy>();
const gridHits: Enemy[] = [];

// ---------------------------------------------------------------------------
// SPRITE: immagini di nemici, boss e sfondo (public/assets). Se un'immagine non
// e' ancora caricata (o manca) il motore usa il disegno vettoriale originale.
// ---------------------------------------------------------------------------
type SpriteMode = 'up' | 'down' | 'spin' | 'fixed';
const SPRITE_DEFS: Partial<Record<EnemyType, { file: string; scale: number; mode: SpriteMode }>> = {
  asteroid_small: { file: 'asteroid', scale: 1.25, mode: 'spin' },
  asteroid_medium: { file: 'asteroid', scale: 1.25, mode: 'spin' },
  asteroid_large: { file: 'asteroid', scale: 1.25, mode: 'spin' },
  drone_sentinel: { file: 'drone_sentinel', scale: 1.35, mode: 'fixed' },
  star_raider: { file: 'star_raider', scale: 1.5, mode: 'up' },
  void_crawler: { file: 'void_crawler', scale: 1.55, mode: 'up' },
  nebula_wraith: { file: 'nebula_wraith', scale: 1.6, mode: 'fixed' },
  cosmic_leech: { file: 'cosmic_leech', scale: 2.8, mode: 'up' },
  star_jelly: { file: 'star_jelly', scale: 1.6, mode: 'fixed' },
  void_worm: { file: 'void_worm', scale: 1.8, mode: 'up' },
  star_beetle: { file: 'star_beetle', scale: 1.55, mode: 'up' },
  cosmic_moth: { file: 'cosmic_moth', scale: 1.7, mode: 'fixed' },
  void_stinger: { file: 'void_stinger', scale: 1.55, mode: 'up' },
  star_scorpion: { file: 'star_scorpion', scale: 1.55, mode: 'down' },
  cosmic_crab: { file: 'cosmic_crab', scale: 1.5, mode: 'fixed' },
  void_spider: { file: 'void_spider', scale: 1.6, mode: 'up' },
  star_fish: { file: 'star_fish', scale: 1.45, mode: 'spin' },
  cosmic_squid: { file: 'cosmic_squid', scale: 1.7, mode: 'up' },
  star_destroyer: { file: 'star_destroyer', scale: 1.5, mode: 'up' },
  imperial_probe: { file: 'imperial_probe', scale: 1.5, mode: 'fixed' },
  kamikaze: { file: 'kamikaze', scale: 1.55, mode: 'up' },
  parasite: { file: 'parasite', scale: 1.35, mode: 'spin' },
  swarm: { file: 'swarm', scale: 1.7, mode: 'up' },
  guardian: { file: 'guardian.svg', scale: 1.5, mode: 'fixed' },
  mini_sentinel: { file: 'drone_sentinel', scale: 1.7, mode: 'fixed' },
  mini_hunter: { file: 'star_scorpion', scale: 1.8, mode: 'down' },
  mini_warden: { file: 'cosmic_squid', scale: 1.9, mode: 'up' },
  mini_reaper: { file: 'void_spider', scale: 1.9, mode: 'up' },
  boss_death_star: { file: 'boss_death_star', scale: 1.1, mode: 'fixed' },
  boss_xenomorph: { file: 'boss_xenomorph', scale: 1.25, mode: 'fixed' },
  boss_cthulhu: { file: 'boss_cthulhu', scale: 1.25, mode: 'fixed' },
  boss_borg_cube: { file: 'boss_borg_cube', scale: 1.2, mode: 'fixed' },
  boss_space_kraken: { file: 'boss_space_kraken', scale: 1.25, mode: 'fixed' },
  boss_galaxy_devourer: { file: 'boss_galaxy_devourer', scale: 1.2, mode: 'spin' },
  boss_void_emperor: { file: 'boss_void_emperor', scale: 1.25, mode: 'fixed' },
  boss_cosmic_horror: { file: 'boss_cosmic_horror', scale: 1.25, mode: 'fixed' },
  // evento di Natale
  xmas_snowman: { file: 'xmas_snowman', scale: 1.6, mode: 'fixed' },
  xmas_gingerbread: { file: 'xmas_gingerbread', scale: 1.6, mode: 'fixed' },
  xmas_bauble: { file: 'xmas_bauble', scale: 1.55, mode: 'spin' },
  xmas_elf_fighter: { file: 'xmas_elf_fighter', scale: 1.6, mode: 'up' },
  xmas_candy_swarm: { file: 'xmas_candy_swarm', scale: 1.9, mode: 'up' },
  xmas_reindeer: { file: 'xmas_reindeer', scale: 1.75, mode: 'up' },
  mini_nutcracker: { file: 'xmas_mini_nutcracker', scale: 1.7, mode: 'fixed' },
  mini_gift_mimic: { file: 'xmas_mini_gift_mimic', scale: 1.7, mode: 'fixed' },
  mini_dark_tree: { file: 'xmas_mini_dark_tree', scale: 1.8, mode: 'fixed' },
  boss_frost_titan: { file: 'boss_frost_titan', scale: 1.3, mode: 'fixed' },
  boss_krampus: { file: 'boss_krampus', scale: 1.3, mode: 'fixed' },
  boss_santa: { file: 'boss_santa', scale: 1.3, mode: 'fixed' },
};

const ASSET_BASE: string = import.meta.env.BASE_URL || '/';
const spriteCache: Record<string, HTMLImageElement> = {};

function loadImage(path: string): HTMLImageElement | null {
  if (typeof Image === 'undefined') return null;
  let img = spriteCache[path];
  if (!img) {
    img = new Image();
    img.decoding = 'async';
    img.src = `${ASSET_BASE}assets/${path}`;
    spriteCache[path] = img;
  }
  return img.complete && img.naturalWidth > 0 ? img : null;
}

/** Avvia subito il download di tutte le immagini (chiamata una volta all'avvio). */
export function preloadSprites(): void {
  // Subito: sfondo e nemici normali (servono nei primi secondi di partita).
  loadImage('bg_nebula.webp');
  for (const d of Object.values(SPRITE_DEFS)) {
    if (!d || d.file.startsWith('boss_')) continue;
    loadImage(`enemies/${d.file}${d.file.endsWith('.svg') ? '' : '.webp'}`);
  }
  // Dopo: boss, icone e abilita' (arrivano molto piu' tardi in partita), cosi' non rallentano l'avvio.
  setTimeout(() => {
    for (const d of Object.values(SPRITE_DEFS)) if (d && d.file.startsWith('boss_')) loadImage(`bosses/${d.file}.webp`);
    for (const t of BOSS_ICON_TYPES) loadImage(`icons/${t}.webp`);
    for (const t of ABILITY_SPRITE_TYPES) loadImage(`abilities/${t}.webp`);
  }, 2500);
}

/** Zoom del mondo di gioco: sugli schermi piccoli si vede un'area piu' ampia. */
export function getWorldZoom(width: number): number {
  return width < 768 ? 0.7 : 1.0;
}

/** Immagini delle astronavi (public/assets/ships/<tipo>.webp, 256x256, sfondo trasparente). */
export function getShipSprite(shipType: string): HTMLImageElement | null {
  return loadImage(`ships/${shipType}.webp`);
}

/** Icone delle abilità (public/assets/abilities/<tipo>.webp, 128x128, tonde). */
export function getAbilitySprite(type: string): HTMLImageElement | null {
  return loadImage(`abilities/${type}.webp`);
}

const ABILITY_SPRITE_TYPES = ['photon_gun', 'ion_gun', 'drone_swarm', 'gravity_waves', 'void_lance', 'cryo_lance', 'energy_shield', 'asteroid_fragment', 'antimatter_bomb', 'laser_swords', 'homing_laser', 'kinetic_darts', 'meteor', 'neutronium_boomerang', 'orbiting_satellites', 'plasma_flamethrower', 'gravity_field', 'corrosive_nebula', 'quantum_bounce', 'ion_storm', 'stellar_blackhole', 'prism_ray', 'arc_slash', 'probe_x', 'probe_y', 'passive_fusion_core', 'passive_plating', 'passive_neutronium_heart', 'passive_regen_core', 'passive_void_tome', 'passive_stellar_candelabrum', 'passive_kinetic_accelerator', 'passive_quantum_binder', 'passive_molecular_replicator', 'passive_ionic_thrusters', 'passive_gravity_field', 'passive_stellar_fortune', 'passive_galactic_crown', 'passive_cosmic_dust', 'passive_quantum_reactor', 'passive_pulsar_heart', 'passive_galactic_coin'];

const BOSS_ICON_TYPES: EnemyType[] = ['boss_death_star', 'boss_xenomorph', 'boss_cthulhu', 'boss_borg_cube', 'boss_space_kraken', 'boss_galaxy_devourer', 'boss_void_emperor', 'boss_cosmic_horror', 'boss_frost_titan', 'boss_krampus', 'boss_santa'];

/** Icona del boss (128x128, sfondo trasparente) oppure null se non ancora caricata. */
export function getBossIcon(type: string): HTMLImageElement | null {
  return loadImage(`icons/${type}.webp`);
}

// ---------------------------------------------------------------------------
// Cache delle immagini ridotte. Ridurre a ogni frame uno sprite da 256 px a ~50 px (o lo sfondo da
// 2048 px) era la parte piu' lenta del disegno: ora ogni immagine si riduce una volta sola, in copie
// dimezzate (256, 128, 64, 32 px...), e a ogni frame si usa la copia piu' vicina alla misura sullo schermo.
// ---------------------------------------------------------------------------
type Drawable = HTMLImageElement | HTMLCanvasElement;
let mipCache = new WeakMap<Drawable, HTMLCanvasElement[]>();

function makeCanvas(w: number, h: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h));
  return c;
}

/** Scala del canvas in pixel reali (densita' dello schermo x eventuale zoom del mondo). */
function deviceScale(ctx: CanvasRenderingContext2D): number {
  const m = ctx.getTransform();
  return Math.hypot(m.a, m.b) || 1;
}

/** La copia dell'immagine piu' piccola che sia ancora almeno grande quanto `px` pixel reali. */
/**
 * Su Android (e a volte su iOS) il browser puo' buttare via il contenuto dei canvas quando manca memoria
 * o l'app va in secondo piano ("context lost"): le copie in cache restano canvas vuoti e trasparenti.
 * Senza questo controllo la nave e le icone delle abilita' sparivano e lo sfondo smetteva di coprire il
 * frame precedente (scie e schermo bianco). Qui si riconosce la copia persa e la si rifa'.
 */
const cacheCtx = new WeakMap<HTMLCanvasElement, CanvasRenderingContext2D>();
function isLost(c: HTMLCanvasElement): boolean {
  const cx = cacheCtx.get(c) as (CanvasRenderingContext2D & { isContextLost?: () => boolean }) | undefined;
  return !!cx && typeof cx.isContextLost === 'function' && cx.isContextLost();
}

/** Svuota le cache delle immagini ridotte (da chiamare quando il canvas principale perde o riprende il contesto). */
export function resetRenderCaches(): void {
  mipCache = new WeakMap();
  rimCache.clear();
  bgTiles.clear();
  resetSceneryCache();
  resetSpriteSheets();
  resetStageCaches();
  resetGlowCache();
}

const widthOf = (d: Drawable) => ('naturalWidth' in d ? d.naturalWidth : d.width);
const heightOf = (d: Drawable) => ('naturalHeight' in d ? d.naturalHeight : d.height);

function mipFor(img: Drawable, px: number): Drawable {
  let levels = mipCache.get(img);
  if (levels && levels.some(isLost)) levels = undefined;
  if (!levels) {
    levels = [];
    let src: Drawable = img, w = widthOf(img), h = heightOf(img);
    while (w >= 64 && h >= 64) {
      const c = makeCanvas(w / 2, h / 2);
      const cx = c?.getContext('2d');
      if (!c || !cx) break;
      cx.imageSmoothingQuality = 'high';
      cx.drawImage(src, 0, 0, c.width, c.height);
      cacheCtx.set(c, cx);
      levels.push(c); src = c; w = c.width; h = c.height;
    }
    mipCache.set(img, levels);
  }
  let best: Drawable = img;
  for (const c of levels) { if (c.width >= px) best = c; else break; }
  return best;
}

/** drawImage con la copia ridotta adatta alla misura finale (stesso risultato, molto meno lavoro). */
function drawSprite(ctx: CanvasRenderingContext2D, img: Drawable, x: number, y: number, w: number, h: number): void {
  ctx.drawImage(mipFor(img, Math.max(w, h) * deviceScale(ctx)), x, y, w, h);
}

/**
 * Contorno luminoso per i nemici scuri, che si perdevano sullo sfondo: la sagoma colorata si disegna una volta
 * sola intorno all'immagine (in un canvas un po' piu' grande) e a ogni frame costa come un'immagine normale.
 */
const RIM: Partial<Record<EnemyType, string>> = {
  void_spider: '#b06bff', drone_sentinel: '#7ab8ff', imperial_probe: '#ff7a6b', void_crawler: '#9a7bff', parasite: '#a6ff5c', star_beetle: '#6bffb0',
  void_worm: '#ff7ad0', star_destroyer: '#8fc8ff', void_stinger: '#ff6b9a', kamikaze: '#ff9a4d', star_raider: '#ff8a6b', cosmic_leech: '#ff7ac0',
  mini_reaper: '#ff5577', mini_sentinel: '#7ad7ff',
};
/** margine intorno all'immagine, in parti della sua larghezza */
const RIM_PAD = 0.06;
const rimCache = new Map<string, HTMLCanvasElement>();
function rimmed(img: HTMLImageElement, color: string): Drawable | null {
  const key = img.src + color; const old = rimCache.get(key);
  if (old && !isLost(old)) return old;
  const w = img.naturalWidth, pad = Math.round(w * RIM_PAD), c = makeCanvas(w + pad * 2, w + pad * 2), glow = makeCanvas(w + pad * 2, w + pad * 2);
  const cx = c?.getContext('2d'), gx = glow?.getContext('2d');
  if (!c || !cx || !glow || !gx) return null;
  // sagoma allargata in 16 direzioni: un alone largo e tenue piu' un filo sottile (di piu' riempirebbe le zampe)
  for (const [r, a] of [[pad * 0.8, 0.045], [pad * 0.45, 0.06], [pad * 0.16, 0.5]]) {
    gx.globalAlpha = a; for (let i = 0; i < 16; i++) gx.drawImage(img, pad + Math.cos(i / 16 * Math.PI * 2) * r, pad + Math.sin(i / 16 * Math.PI * 2) * r, w, w);
  }
  gx.globalAlpha = 1; gx.globalCompositeOperation = 'source-in'; gx.fillStyle = color; gx.fillRect(0, 0, glow.width, glow.height);
  cx.globalAlpha = 0.9; cx.drawImage(glow, 0, 0); cx.globalAlpha = 1; cx.drawImage(img, pad, pad, w, w);
  cacheCtx.set(c, cx); rimCache.set(key, c);
  return c;
}

/** Sfondi gia' ridotti alla misura del tile, colorati e con il velo scuro incluso: uno per scenario, due al massimo (il vecchio e il nuovo durante il passaggio). */
const bgTiles = new Map<number, { w: number; h: number; canvas: HTMLCanvasElement }>();
function nebulaTile(bg: HTMLImageElement, w: number, h: number, scenery: number): Drawable | null {
  const pw = Math.round(w), ph = Math.round(h);
  const old = bgTiles.get(scenery);
  if (old && old.w === pw && old.h === ph && !isLost(old.canvas)) return old.canvas;
  const c = makeCanvas(pw, ph);
  const cx = c?.getContext('2d');
  if (!c || !cx) return null;
  cx.imageSmoothingQuality = 'high';
  cx.drawImage(bg, 0, 0, pw, ph);
  const { tint, strength } = SCENERIES[scenery];
  if (tint) { cx.globalCompositeOperation = 'color'; cx.globalAlpha = strength; cx.fillStyle = tint; cx.fillRect(0, 0, pw, ph); cx.globalCompositeOperation = 'source-over'; cx.globalAlpha = 1; }
  // velo scuro: lo sfondo resta bello ma non compete con nemici e proiettili
  cx.fillStyle = 'rgba(4, 5, 14, 0.28)';
  cx.fillRect(0, 0, pw, ph);
  cacheCtx.set(c, cx);
  bgTiles.delete(scenery); while (bgTiles.size >= 2) bgTiles.delete(bgTiles.keys().next().value!);
  bgTiles.set(scenery, { w: pw, h: ph, canvas: c });
  return c;
}

/** Disegna lo sprite di un nemico/boss centrato sull'origine corrente. Ritorna false se va usato il disegno vettoriale. */
/** Oltre questo numero di nemici si usano le rotazioni gia' pronte (vedi spriteSheet.ts): nella folla non si nota. */
const CROWD = 80;
/** Lampo bianco quando il nemico viene colpito: true finche' dura. */
function hitFlash(enemy: Enemy): boolean {
  const ee = enemy as any;
  if (ee.__lastHp !== undefined && enemy.hp < ee.__lastHp - 0.5) ee.__flash = 0.09;
  ee.__lastHp = enemy.hp;
  if (!(ee.__flash > 0)) return false;
  ee.__flash -= 1 / 60; return true;
}
function drawEnemySprite(ctx: CanvasRenderingContext2D, enemy: Enemy, state: GameState): boolean {
  const def = SPRITE_DEFS[enemy.type];
  if (!def) return false;
  const extension = def.file.endsWith('.svg') ? '' : '.webp';
  const img = loadImage(`${enemy.isBoss ? 'bosses' : 'enemies'}/${def.file}${extension}`);
  if (!img) return false;
  const size = Math.max(enemy.radius * 2 * def.scale, enemy.isBoss ? 0 : 44);
  let seed = 0;
  for (let i = 0; i < enemy.id.length; i++) seed = (seed * 31 + enemy.id.charCodeAt(i)) % 997;
  const pose = enemy.isBoss || enemy.isMini ? null : enemyPose(enemy, state.time);
  ctx.save();
  let turn = 0;
  if (def.mode === 'up' || def.mode === 'down') turn = (pose?.face ?? Math.atan2(state.player.pos.y - enemy.pos.y, state.player.pos.x - enemy.pos.x)) + (def.mode === 'up' ? Math.PI / 2 : -Math.PI / 2);
  else if (def.mode === 'spin') turn = seed + state.time * (enemy.isBoss ? 0.25 : 0.6);
  // modalita' leggera, o folla su uno schermo a densita' normale: nemico gia' ruotato, copiato cosi' com'e'.
  // Chi si schiaccia o si allunga (sta per saltare) resta animato
  if ((state.lowFx || (state.enemies.length > CROWD && deviceScale(ctx) <= 1.3)) && !enemy.isBoss && !enemy.isMini && (!pose || (Math.abs(pose.sx - 1) < 0.13 && Math.abs(pose.sy - 1) < 0.13))) {
    const rim = RIM[enemy.type] ? rimmed(img, RIM[enemy.type]!) : null, grow = rim ? 1 + RIM_PAD * 2 : 1;
    const paint = (cx: CanvasRenderingContext2D, px: number) => { cx.imageSmoothingQuality = 'high'; cx.drawImage(mipFor(rim || img, px), -px / 2, -px / 2, px, px); };
    if (pose) ctx.globalAlpha *= pose.alpha;
    if (drawTurned(ctx, enemy.type, size * grow, turn + (pose?.rot || 0), paint)) {
      if (hitFlash(enemy)) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha *= 0.65; drawTurned(ctx, enemy.type, size * grow, turn + (pose?.rot || 0), paint); }
      ctx.restore(); return true;
    }
    if (pose) ctx.globalAlpha /= pose.alpha || 1;
  }
  if (turn) ctx.rotate(turn);
  // leggero "respiro" per dare vita agli sprite statici
  const pulse = 1 + Math.sin(state.time * (enemy.isBoss ? 1.5 : 3) + seed) * (enemy.isBoss ? 0.02 : 0.04);
  ctx.scale(pulse, pulse);
  if (pose) { ctx.rotate(pose.rot); ctx.scale(pose.sx, pose.sy); ctx.globalAlpha *= pose.alpha; }
  if (enemy.isBoss) { ctx.shadowColor = enemy.color; ctx.shadowBlur = 25; }
  const rim = RIM[enemy.type] ? rimmed(img, RIM[enemy.type]!) : null, rs = size * (1 + RIM_PAD * 2);
  if (rim) drawSprite(ctx, rim, -rs / 2, -rs / 2, rs, rs); else drawSprite(ctx, img, -size / 2, -size / 2, size, size);
  if (hitFlash(enemy)) {
    ctx.shadowBlur = 0;
    ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha *= 0.65;
    drawSprite(ctx, img, -size / 2, -size / 2, size, size);
  }
  ctx.restore();
  return true;
}

/** Sfondo nebulosa: immagine ripetibile senza cuciture, con parallasse lenta e velo scuro per far risaltare il gioco. */
function drawNebulaBackground(ctx: CanvasRenderingContext2D, camera: { x: number; y: number }, width: number, height: number, scenery: number): boolean {
  const bg = loadImage('bg_nebula.webp');
  if (!bg) return false;
  const s = Math.max(0.75, Math.min(width, height) / 1100);
  const tw = bg.naturalWidth * s, th = bg.naturalHeight * s;
  const offX = ((camera.x * 0.08) % tw + tw) % tw, offY = ((camera.y * 0.08) % th + th) % th;
  const ds = deviceScale(ctx);
  const tile = nebulaTile(bg, (tw + 1) * ds, (th + 1) * ds, scenery);
  if (!tile) return false;
  for (let y = -offY; y < height; y += th) {
    for (let x = -offX; x < width; x += tw) ctx.drawImage(tile, Math.round(x * ds) / ds, Math.round(y * ds) / ds, tile.width / ds, tile.height / ds);
  }
  return true;
}

preloadSprites();

/**
 * Seconda arma iniziale di alcune navi (la scheda nell'hangar la mostra: campo extra in ui/catalog.ts).
 * Slitta Cometa: il gelo e le bombe-regalo. Nave Scudo: lo scudo da solo non fa danni, quindi senza
 * un'arma la nave non uccideva nessuno se non si faceva colpire e in Boss Rush restava ferma al livello 1.
 */
export const EXTRA_START_ABILITY: Partial<Record<ShipType, AbilityType>> = { sleigh_ship: 'antimatter_bomb', shield_ship: 'photon_gun' };

export function createInitialState(shipType: ShipType = 'starter', gameMode: GameMode = 'normal', sector = 0): GameState {
  getShipSprite(shipType); // subito: altrimenti nei primi istanti si vede il disegno di riserva
  preloadStage(gameMode === 'christmas');
  const stars: Star[] = [];
  for (let i = 0; i < 100; i++) {
    stars.push({ x: Math.random() * 2000 - 1000, y: Math.random() * 2000 - 1000, size: Math.random() * 2 + 0.5, speed: Math.random() * 0.3 + 0.1, brightness: Math.random(), layer: Math.floor(Math.random() * 3) });
  }
  const nebulae: Nebula[] = [];
  for (let i = 0; i < 5; i++) {
    nebulae.push({ x: Math.random() * 4000 - 2000, y: Math.random() * 4000 - 2000, radius: Math.random() * 300 + 100, color: ['#4a0080', '#003366', '#006644'][Math.floor(Math.random() * 3)], speed: Math.random() * 0.2 + 0.05, opacity: Math.random() * 0.3 + 0.1 });
  }
  let initialAbility: AbilityType = 'homing_laser';
  switch (shipType) {
    case 'fire_ship': initialAbility = 'plasma_flamethrower'; break;
    case 'laser_ship': initialAbility = 'laser_swords'; break;
    case 'electric_ship': initialAbility = 'ion_storm'; break;
    case 'nuclear_ship': initialAbility = 'antimatter_bomb'; break;
    case 'shadow_ship': initialAbility = 'gravity_field'; break;
    case 'mechanical_ship': initialAbility = 'orbiting_satellites'; break;
    case 'bio_ship': initialAbility = 'corrosive_nebula'; break;
    case 'photon_ship': initialAbility = 'photon_gun'; break;
    case 'ion_ship': initialAbility = 'ion_gun'; break;
    case 'drone_ship': initialAbility = 'drone_swarm'; break;
    case 'gravity_ship': initialAbility = 'gravity_waves'; break;
    case 'void_ship': initialAbility = 'stellar_blackhole'; break;
    case 'cryo_ship': initialAbility = 'cryo_lance'; break;
    case 'shield_ship': initialAbility = 'energy_shield'; break;
    case 'asteroid_ship': initialAbility = 'asteroid_fragment'; break;
    case 'kinetic_ship': initialAbility = 'kinetic_darts'; break;
    case 'meteor_ship': initialAbility = 'meteor'; break;
    case 'boomerang_ship': initialAbility = 'neutronium_boomerang'; break;
    case 'quantum_ship': initialAbility = 'quantum_bounce'; break;
    case 'blackhole_ship': initialAbility = 'stellar_blackhole'; break;
    case 'probe_x_ship': initialAbility = 'probe_x'; break;
    case 'probe_y_ship': initialAbility = 'probe_y'; break;
    case 'tie_fighter_ship': initialAbility = 'arc_slash'; break;
    case 'viper_ship': initialAbility = 'prism_ray'; break;
    case 'federation_ship': initialAbility = 'void_lance'; break;
    case 'sleigh_ship': initialAbility = 'cryo_lance'; break;
  }
  const player: Player = {
    id: 'player', pos: { x: 0, y: 0 }, vel: { x: 0, y: 0 }, radius: 15, hp: 100, maxHp: 100, damage: 10,
    exp: 0, level: 1, expToNext: 10, speed: 200, magnetRange: 80,
    // Alcune navi partono con due armi (vedi EXTRA_START_ABILITY)
    abilities: [createAbility(initialAbility), ...(EXTRA_START_ABILITY[shipType] ? [createAbility(EXTRA_START_ABILITY[shipType]!)] : [])], fusions: [],
    invincibleTimer: 0, armor: 0, shootFlash: 0, shieldHits: 0, points: 0,
    currentShip: shipType, shipBonus: SHIP_BONUS[shipType], abilityAttackBonuses: {},
    weaponPower: 1.0, maxHealthBonus: 0, regenPerSecond: 0, cooldownReduction: 0,
    areaBonus: 0, projectileSpeedBonus: 0, durationBonus: 0, projectileCountBonus: 0,
    moveSpeedBonus: 0, pickupRangeBonus: 0, luckBonus: 0, rarityBonus: 0,
    expBonus: 0, coinBonus: 0, hasRevive: false, curseLevel: 0, critChance: 0, critDamage: 150
  };
  return {
    player, enemies: [], projectiles: [], particles: [], expOrbs: [], drones: [],
    laserSwords: [], orbitingProbes: [], gravityWaves: [], nebulaPools: [], stormHitboxes: [], damageNumbers: [], stars, nebulae,
    camera: { x: 0, y: 0 }, time: 0, wave: 1, waveTimer: 0, gameOver: false,
    paused: false, levelUpPending: false, levelUpChoices: [], score: 0, kills: 0,
    bossActive: false, currentBossType: null, bossNameTimer: 0, screenShake: 0, keys: new Set(), coinsEarned: 0, diamondsEarned: 0,
    reviveUsed: false, revivePending: false, abilityDamageStats: {},
    speedMultiplier: 1.0, speedBoostTimer: 0,
    currentPlayTime: 0, currentLevel: 1, currentWave: 1, currentScore: 0, currentKills: 0,
    gameMode, sector: gameMode === 'sectors' ? sector : undefined, bossRushIndex: 0, bossesDefeated: 0, victory: false, pickups: [], chestPending: null, rerolls: 2, banishes: 2
  };
}

// Livelli massimi: armi attive fino a 10; passive fino a 10 solo queste, le altre fino a 5;
// le armi evolute ripartono da 1 e arrivano a 5 (vedi progression.ts).
const PASSIVES_TO_10 = new Set<string>(['passive_fusion_core', 'passive_neutronium_heart', 'passive_kinetic_accelerator', 'passive_ionic_thrusters', 'passive_gravity_field', 'passive_stellar_fortune', 'passive_galactic_crown', 'passive_galactic_coin']);
/** Statistiche comprate nel negozio (salute, difesa, critico, rigenerazione, velocita', fortuna, esperienza). */
export interface ShopStats { maxHp?: number; attack?: number; shipSpeed?: number; defense?: number; regeneration?: number; luck?: number; expBonus?: number; critChance?: number; critDamage?: number; }

/**
 * Applica i potenziamenti del negozio alla nave. Valgono pienamente: la partita base e' dura
 * (senza potenziamenti ci si ferma intorno al 3o-4o boss) e sono i potenziamenti a portare avanti.
 */
export function applyShopStats(state: GameState, st: ShopStats): void {
  const p = state.player;
  p.maxHp = st.maxHp || 100; p.hp = p.maxHp;
  p.damage = st.attack || 10;
  p.speed = st.shipSpeed || 200;
  p.armor = st.defense || 0;
  p.regenPerSecond = st.regeneration || 0;
  p.luckBonus = (st.luck || 0) / 100;
  p.expBonus = (st.expBonus || 0) / 100;
  p.critChance = st.critChance || 0;
  p.critDamage = st.critDamage || 150;
}

/** Attiva il bonus della nave. Si chiama a inizio partita, dopo i potenziamenti del negozio (o i 300 di vita della Boss Rush). */
export function applyShipBonus(state: GameState): void { applyPassiveAbilities(state.player); }

export function abilityMaxLevel(type: AbilityType): number {
  if (!type.startsWith('passive_')) return 10;
  return PASSIVES_TO_10.has(type) ? 10 : 5;
}

export function createAbility(type: AbilityType): Ability {
  const info = getAbilityInfo(type);
  return { type, level: 1, maxLevel: abilityMaxLevel(type), timer: 0, cooldown: info.baseCooldown, damage: info.baseDamage, area: 50, projectiles: 1, name: info.name, description: info.description, color: info.color, rarity: info.rarity };
}

export function upgradeAbility(ability: Ability): Ability {
  const newLevel = ability.level + 1;
  // Crescita piu' dolce di prima (le armi ora arrivano al livello 10): un proiettile in piu' ogni 3 livelli
  return { ...ability, level: newLevel, damage: ability.damage * 1.18, area: ability.area * 1.08, projectiles: Math.min(ability.projectiles + (newLevel % 3 === 0 ? 1 : 0), 8), cooldown: Math.max(ability.cooldown * 0.94, 0.05) };
}

export function applySinglePassiveAbility(abilityType: string): void {
  if (abilityType.startsWith('passive_')) playPassiveSound(abilityType);
}

export function applyPassiveAbilities(player: Player): void {
  // Valori di base (nave + shop): catturati UNA volta, prima che le passive li modifichino.
  // Prima: armatura/rigenerazione/fortuna/EXP/salute/velocita venivano accumulate o azzerate
  // a ogni level-up e i potenziamenti permanenti dello shop andavano persi.
  if (!player.base) {
    player.base = { maxHp: player.maxHp, speed: player.speed, magnetRange: player.magnetRange, armor: player.armor, regen: player.regenPerSecond, luck: player.luckBonus, exp: player.expBonus, crit: player.critChance };
  }
  const b = player.base;
  player.weaponPower = 1.0; player.maxHealthBonus = 0; player.regenPerSecond = 0;
  player.cooldownReduction = 0; player.areaBonus = 0; player.projectileSpeedBonus = 0;
  player.durationBonus = 0; player.projectileCountBonus = 0; player.moveSpeedBonus = 0;
  player.pickupRangeBonus = 0; player.luckBonus = 0; player.rarityBonus = 0;
  player.expBonus = 0; player.coinBonus = 0; player.hasRevive = false; player.curseLevel = 0;
  let passiveArmor = 0;
  // bonus della nave: rientra nello stesso calcolo delle passive, quindi non si somma mai due volte
  const sb = player.shipBonus || {};
  player.weaponPower += sb.power || 0; player.maxHealthBonus += sb.hp || 0; player.regenPerSecond += sb.regen || 0; passiveArmor += sb.armor || 0;
  player.cooldownReduction += sb.cooldown || 0; player.areaBonus += sb.area || 0; player.projectileSpeedBonus += sb.projSpeed || 0; player.durationBonus += sb.duration || 0;
  player.moveSpeedBonus += sb.speed || 0; player.pickupRangeBonus += sb.magnet || 0; player.expBonus += sb.exp || 0; player.coinBonus += sb.coin || 0;
  player.critChance = b.crit + (sb.crit || 0) * 100;
  for (const ability of player.abilities) {
    if (!ability.type.startsWith('passive_')) continue;
    const level = ability.level;
    switch (ability.type) {
      case 'passive_fusion_core': player.weaponPower += 0.10 * level; break;
      case 'passive_plating': passiveArmor += 3 * level; break;
      case 'passive_neutronium_heart': player.maxHealthBonus += 0.20 * level; break;
      case 'passive_regen_core': player.regenPerSecond += 1 * level; break;
      case 'passive_void_tome': player.cooldownReduction += 0.10 * level; break;
      case 'passive_stellar_candelabrum': player.areaBonus += 0.10 * level; break;
      case 'passive_kinetic_accelerator': player.projectileSpeedBonus += 0.10 * level; break;
      case 'passive_quantum_binder': player.durationBonus += 0.10 * level; break;
      case 'passive_molecular_replicator': player.projectileCountBonus += 1 * level; break;
      case 'passive_ionic_thrusters': player.moveSpeedBonus += 0.10 * level; break;
      case 'passive_gravity_field': player.pickupRangeBonus += 0.10 * level; break;
      case 'passive_stellar_fortune': player.luckBonus += 0.10 * level; player.rarityBonus += 10 * level; break;
      case 'passive_galactic_crown': player.expBonus += 0.10 * level; break;
      case 'passive_cosmic_dust': player.hasRevive = !player.dustReviveUsed; break;
      case 'passive_quantum_reactor': player.weaponPower += 0.08 * level; player.projectileSpeedBonus += 0.08 * level; player.durationBonus += 0.08 * level; player.areaBonus += 0.08 * level; player.curseLevel += 10 * level; break;
      // Maledizione: +10% per livello (liv.5 = +50%). Rende i nemici piu' forti, veloci, numerosi e frequenti,
      // ma in cambio da' danno ed esperienza (prima toglieva soltanto).
      case 'passive_pulsar_heart': player.curseLevel += 10 * level; player.weaponPower += 0.08 * level; player.expBonus += 0.12 * level; break;
      case 'passive_galactic_coin': player.coinBonus += 0.10 * level; break;
    }
  }
  // Ricombina con i valori di base (shop/nave)
  player.armor = b.armor + passiveArmor;
  player.regenPerSecond += b.regen;
  player.luckBonus += b.luck;
  player.expBonus += b.exp;
  const newMaxHp = b.maxHp * (1 + player.maxHealthBonus);
  const hpDelta = newMaxHp - player.maxHp;
  player.maxHp = newMaxHp;
  if (hpDelta > 0) player.hp += hpDelta; else if (player.hp > player.maxHp) player.hp = player.maxHp;
  player.speed = b.speed * (1 + player.moveSpeedBonus);
  player.magnetRange = b.magnetRange * (1 + player.pickupRangeBonus);
}

/** Toglie dall'array, sul posto, gli elementi che non rispettano la condizione (mantiene l'ordine). */
function keepWhere<T>(arr: T[], keep: (x: T) => boolean): void {
  let w = 0;
  for (let i = 0; i < arr.length; i++) { const x = arr[i]; if (keep(x)) arr[w++] = x; }
  arr.length = w;
}

function dist(a: Vector2, b: Vector2): number { const dx = a.x - b.x; const dy = a.y - b.y; return Math.sqrt(dx * dx + dy * dy); }
function normalize(v: Vector2): Vector2 { const d = Math.sqrt(v.x * v.x + v.y * v.y); if (d === 0) return { x: 0, y: 0 }; return { x: v.x / d, y: v.y / d }; }
function angle(from: Vector2, to: Vector2): number { return Math.atan2(to.y - from.y, to.x - from.x); }
// Impulso dello Scudo Energetico: quando il scudo assorbe un colpo danneggia i nemici vicini.
// Prima lo scudo non faceva alcun danno: le navi con Scudo non potevano uccidere nessuno
// ne' guadagnare esperienza, quindi non potevano mai sbloccare un'arma.
function shieldPulse(state: GameState): void {
  const p = state.player;
  const sh = p.abilities.find(a => a.type === 'energy_shield');
  if (!sh) return;
  const pulseDmg = (10 + 8 * powerLevel(sh)) * p.weaponPower * (1 + (p.damage - 10) * 0.05);
  const radius = (110 + 10 * powerLevel(sh)) * (1 + p.areaBonus);
  for (const e of state.enemies) {
    if (dist(p.pos, e.pos) < radius + e.radius) {
      e.hp -= pulseDmg;
      spawnDamageNumber(state, e.pos, pulseDmg, sh.color, false, 'energy_shield');
      spawnParticles(state, e.pos, sh.color, 3);
    }
  }
  spawnParticles(state, p.pos, sh.color, 10);
}
// Numero di satelliti: 3 di base + 1 per livello (max 5) + 1 per ogni punto di bonus quantita'.
// Prima il bonus MOLTIPLICAVA il numero (fino a 30 satelliti con il Replicatore Molecolare) e ogni
// satellite faceva danno pieno sullo stesso nemico: l'abilita' diventava la piu' forte del gioco.
function getSatelliteCount(player: Player, level: number): number {
  return Math.min(level, 5) + 3 + Math.floor(Math.max(0, player.projectileCountBonus));
}
function getNearestEnemy(state: GameState, pos: Vector2, maxDist: number = 1000): Enemy | null { let nearest: Enemy | null = null; let minDist = maxDist; for (const enemy of state.enemies) { const d = dist(pos, enemy.pos); if (d < minDist) { minDist = d; nearest = enemy; } } return nearest; }

export function spawnEnemy(state: GameState, type: EnemyType): Enemy {
  const screenWidth = window.innerWidth; const screenHeight = window.innerHeight;
  const screenDiagonal = Math.sqrt(screenWidth * screenWidth + screenHeight * screenHeight) / getWorldZoom(screenWidth);
  const spawnDist = Math.max(screenDiagonal * 0.6, 400) + Math.random() * 200;
  const spawnAngle = Math.random() * Math.PI * 2;
  const pos = { x: state.player.pos.x + Math.cos(spawnAngle) * spawnDist, y: state.player.pos.y + Math.sin(spawnAngle) * spawnDist };
  
  // Calcola il moltiplicatore di difficoltà
  // Forza dei nemici legata all'ONDATA: all'inizio sono deboli, poi ogni ondata hanno piu' vita
  // (crescita che accelera nelle ondate avanzate: per questo servono i potenziamenti del negozio)
  const waveIdx = Math.max(0, state.wave - 1);
  let timeMultiplier = 1 + waveIdx * 0.22 + waveIdx * waveIdx * 0.004;
  
  // Modalità Endless: dopo l'onda 40, aumenta la difficoltà del 10% per ogni ondata
  if (state.gameMode === 'endless' && state.wave > 40) {
    const endlessMultiplier = 1 + (state.wave - 40) * 0.1;
    timeMultiplier *= endlessMultiplier;
  }
  const baseEnemies: Record<string, any> = {
    asteroid_small: { radius: 15, hp: 5 * timeMultiplier, speed: 40, expValue: 2, color: '#886644', pattern: 'chase' },
    asteroid_medium: { radius: 30, hp: 8 * timeMultiplier, speed: 25, expValue: 5, color: '#775533', pattern: 'chase' },
    asteroid_large: { radius: 50, hp: 15 * timeMultiplier, speed: 15, expValue: 10, color: '#664422', pattern: 'chase' },
    drone_sentinel: { radius: 16, hp: 6 * timeMultiplier, speed: 50, expValue: 3, color: '#6688ff', pattern: 'chase' },
    star_raider: { radius: 20, hp: 8 * timeMultiplier, speed: 65, expValue: 4, color: '#ff6644', pattern: 'chase' },
    void_crawler: { radius: 18, hp: 7 * timeMultiplier, speed: 55, expValue: 3, color: '#8844ff', pattern: 'chase' },
    nebula_wraith: { radius: 22, hp: 9 * timeMultiplier, speed: 70, expValue: 5, color: '#44ffff', pattern: 'chase' },
    cosmic_leech: { radius: 14, hp: 6 * timeMultiplier, speed: 75, expValue: 3, color: '#ff44aa', pattern: 'chase' },
    star_jelly: { radius: 24, hp: 10 * timeMultiplier, speed: 45, expValue: 5, color: '#aaffff', pattern: 'chase' },
    void_worm: { radius: 26, hp: 12 * timeMultiplier, speed: 60, expValue: 6, color: '#aa44ff', pattern: 'chase' },
    star_beetle: { radius: 17, hp: 7 * timeMultiplier, speed: 65, expValue: 3, color: '#ffaa44', pattern: 'chase' },
    cosmic_moth: { radius: 20, hp: 8 * timeMultiplier, speed: 70, expValue: 4, color: '#ff88ff', pattern: 'chase' },
    void_stinger: { radius: 15, hp: 7 * timeMultiplier, speed: 80, expValue: 3, color: '#ff4488', pattern: 'chase' },
    star_scorpion: { radius: 22, hp: 9 * timeMultiplier, speed: 55, expValue: 4, color: '#ffcc44', pattern: 'chase' },
    cosmic_crab: { radius: 20, hp: 8 * timeMultiplier, speed: 50, expValue: 4, color: '#ff8844', pattern: 'chase' },
    void_spider: { radius: 19, hp: 8 * timeMultiplier, speed: 75, expValue: 4, color: '#aa00ff', pattern: 'chase' },
    star_fish: { radius: 18, hp: 7 * timeMultiplier, speed: 60, expValue: 3, color: '#44aaff', pattern: 'chase' },
    cosmic_squid: { radius: 23, hp: 10 * timeMultiplier, speed: 55, expValue: 5, color: '#ff44ff', pattern: 'chase' },
    star_destroyer: { radius: 25, hp: 20 * timeMultiplier, speed: 40, expValue: 8, color: '#888888', pattern: 'shoot', shootTimer: 0, shootInterval: 2.5 },
    imperial_probe: { radius: 18, hp: 15 * timeMultiplier, speed: 50, expValue: 6, color: '#666666', pattern: 'shoot', shootTimer: 0, shootInterval: 3 },
    kamikaze: { radius: 12, hp: 8 * timeMultiplier, speed: 180, expValue: 3, color: '#ff8800', pattern: 'kamikaze' },
    parasite: { radius: 10, hp: 10 * timeMultiplier, speed: 80, expValue: 5, color: '#ff00ff', pattern: 'parasite' },
    guardian: { radius: 40, hp: 50 * timeMultiplier, speed: 30, expValue: 15, color: '#ffcc00', pattern: 'shoot', shootTimer: 0, shootInterval: 1.5 },
    swarm: { radius: 8, hp: 3 * timeMultiplier, speed: 150, expValue: 1, color: '#88ff88', pattern: 'swarm' },
    // mini boss (la vita reale e' calcolata sotto)
    mini_sentinel: { radius: 34, hp: 150, speed: 55, expValue: 40, color: '#7ad7ff', pattern: 'boss' },
    mini_hunter: { radius: 36, hp: 500, speed: 70, expValue: 60, color: '#ffb347', pattern: 'boss' },
    mini_warden: { radius: 40, hp: 1100, speed: 45, expValue: 80, color: '#d08cff', pattern: 'boss' },
    mini_reaper: { radius: 40, hp: 2000, speed: 65, expValue: 100, color: '#ff5577', pattern: 'boss' },
    boss_death_star: { radius: 80, hp: 1000 * timeMultiplier, speed: 30, expValue: 150, color: '#aaaaaa', pattern: 'boss', isBoss: true, bossPhase: 0, phaseTimer: 0, shootTimer: 0, shootInterval: 1.5 },
    boss_xenomorph: { radius: 70, hp: 2200 * timeMultiplier, speed: 62, expValue: 140, color: '#222222', pattern: 'boss', isBoss: true, bossPhase: 0, phaseTimer: 0, shootTimer: 0, shootInterval: 1.2 },
    boss_cthulhu: { radius: 90, hp: 5000 * timeMultiplier, speed: 35, expValue: 160, color: '#006644', pattern: 'boss', isBoss: true, bossPhase: 0, phaseTimer: 0, shootTimer: 0, shootInterval: 1.8 },
    boss_borg_cube: { radius: 85, hp: 8500 * timeMultiplier, speed: 25, expValue: 170, color: '#004400', pattern: 'boss', isBoss: true, bossPhase: 0, phaseTimer: 0, shootTimer: 0, shootInterval: 2 },
    boss_space_kraken: { radius: 95, hp: 12000 * timeMultiplier, speed: 40, expValue: 165, color: '#440066', pattern: 'boss', isBoss: true, bossPhase: 0, phaseTimer: 0, shootTimer: 0, shootInterval: 1.6 },
    boss_galaxy_devourer: { radius: 100, hp: 16000 * timeMultiplier, speed: 20, expValue: 200, color: '#220044', pattern: 'boss', isBoss: true, bossPhase: 0, phaseTimer: 0, shootTimer: 0, shootInterval: 2.2 },
    boss_void_emperor: { radius: 88, hp: 21000 * timeMultiplier, speed: 45, expValue: 180, color: '#440088', pattern: 'boss', isBoss: true, bossPhase: 0, phaseTimer: 0, shootTimer: 0, shootInterval: 1.4 },
    boss_cosmic_horror: { radius: 92, hp: 27000 * timeMultiplier, speed: 38, expValue: 190, color: '#002244', pattern: 'boss', isBoss: true, bossPhase: 0, phaseTimer: 0, shootTimer: 0, shootInterval: 1.7 },
    // ===== evento di Natale =====
    xmas_snowman: { radius: 22, hp: 10 * timeMultiplier, speed: 45, expValue: 4, color: '#bfe9ff', pattern: 'chase' },
    xmas_gingerbread: { radius: 19, hp: 7 * timeMultiplier, speed: 75, expValue: 3, color: '#d9874a', pattern: 'chase' },
    xmas_bauble: { radius: 14, hp: 7 * timeMultiplier, speed: 170, expValue: 3, color: '#ff4040', pattern: 'kamikaze' },
    xmas_elf_fighter: { radius: 20, hp: 16 * timeMultiplier, speed: 55, expValue: 6, color: '#3dff7a', pattern: 'shoot', shootTimer: 0, shootInterval: 2.6 },
    xmas_candy_swarm: { radius: 9, hp: 3 * timeMultiplier, speed: 150, expValue: 1, color: '#ff7fa8', pattern: 'swarm' },
    xmas_reindeer: { radius: 24, hp: 14 * timeMultiplier, speed: 85, expValue: 6, color: '#8fd8ff', pattern: 'chase' },
    mini_nutcracker: { radius: 38, hp: 260, speed: 60, expValue: 50, color: '#ff4d5e', pattern: 'boss' },
    mini_gift_mimic: { radius: 40, hp: 800, speed: 70, expValue: 70, color: '#c45cff', pattern: 'boss' },
    mini_dark_tree: { radius: 42, hp: 1500, speed: 45, expValue: 90, color: '#3dff9a', pattern: 'boss' },
    boss_frost_titan: { radius: 90, hp: 1600 * timeMultiplier, speed: 32, expValue: 160, color: '#7fdcff', pattern: 'boss', isBoss: true, bossPhase: 0, phaseTimer: 0, shootTimer: 0, shootInterval: 1.6 },
    boss_krampus: { radius: 88, hp: 3600 * timeMultiplier, speed: 50, expValue: 180, color: '#ff5a1f', pattern: 'boss', isBoss: true, bossPhase: 0, phaseTimer: 0, shootTimer: 0, shootInterval: 1.4 },
    boss_santa: { radius: 96, hp: 7500 * timeMultiplier, speed: 40, expValue: 220, color: '#ff2d3d', pattern: 'boss', isBoss: true, bossPhase: 0, phaseTimer: 0, shootTimer: 0, shootInterval: 1.5 }
  };
  const base = { ...(baseEnemies[type] || baseEnemies['asteroid_small']) };
  // I boss crescono piu' lentamente dei nemici normali (prima a 20 minuti avevano 11 volte la salute).
  // Vita di base: 1.000 -> 27.000. Dal terzo boss servono i potenziamenti del negozio (critico) per non andare per le lunghe
  if (type.startsWith('boss_')) { const endlessMul = timeMultiplier / (1 + waveIdx * 0.22 + waveIdx * waveIdx * 0.004); base.hp = (base.hp / timeMultiplier) * (1 + waveIdx * 0.12) * endlessMul; }
  // Boss Rush: la vita cresce sempre, boss dopo boss, fino all'ultimo (1400 -> ~9000)
  // Boss Rush: stessa vita della modalita' normale (senza la crescita col tempo), un po' piu' bassa
  // (cresce un po' a ogni boss: senza nemici normali si sale di livello molto in fretta e gli ultimi boss duravano pochi secondi)
  if (type.startsWith('boss_') && state.gameMode === 'boss_rush') base.hp = (baseEnemies[type]?.hp || base.hp) / timeMultiplier * (0.8 + 0.12 * (state.bossRushIndex || 0));
  // Mini boss: crescono come i boss; dal secondo giro (ondata 23 in poi) sono molto piu' forti
  if (type.startsWith('mini_')) { const cycle = Math.floor(Math.max(0, state.wave - 3) / 20); base.hp = base.hp * (1 + waveIdx * 0.12) * (1 + cycle * 2.5); }
  // Sciami: tantissimi ma con pochissima vita (non seguono la crescita normale)
  else if (type === 'swarm' || type === 'xmas_candy_swarm') base.hp = 1 + state.wave * 0.6;
  // Dall'ondata 5 in poi i nemici normali diventano sempre piu' resistenti (chi spara resta fragile)
  else if (!type.startsWith('boss_') && base.pattern !== 'shoot' && state.wave >= 5) { const k = state.wave - 4; base.hp *= 1 + k * 0.1 + k * k * 0.012; }
  // Maledizione: nemici normali con piu' salute e velocita' (i boss non vengono modificati)
  const curseMul = type.startsWith('boss_') ? 1 : 1 + Math.max(0, state.player.curseLevel) / 100;
  // I danni dei nemici crescono col tempo (prima restavano 10 per tutta la partita: con un po' di armatura si era invincibili)
  // Danni: bassi all'inizio (meta' di prima), +12% per ogni ondata
  // Boss Rush: le ondate passano poche, quindi i danni dei boss crescono anche con il numero del boss
  // (prima l'ultimo boss colpiva un terzo di quanto colpisce in modalita' normale e non faceva quasi danni)
  const dmgIdx = type.startsWith('boss_') && state.gameMode === 'boss_rush' ? Math.max(waveIdx, 4 * (state.bossRushIndex || 0)) : waveIdx;
  let dmgMul = 0.5 * (1 + dmgIdx * 0.12) * (state.gameMode === 'endless' && state.wave > 40 ? 1 + (state.wave - 40) * 0.05 : 1);
  // Dal 3o boss sconfitto in poi i nemici normali hanno sempre piu' vita e danno (e arrivano piu' numerosi, vedi spawn)
  const bossStep = postBossStep(state);
  if (bossStep > 0 && !type.startsWith('boss_')) { base.hp *= 1 + bossStep * 0.3; dmgMul *= 1 + bossStep * 0.4; }
  // Settori: ognuno e' piu' duro del precedente (la vita dei boss si decide quando compaiono)
  if (state.gameMode === 'sectors') { const p = sectorPower(state.sector || 0); base.hp *= p.hp; dmgMul *= p.damage; }
  // Endless: finito il giro degli 8 boss, quelli successivi tornano sempre piu' forti
  if (type.startsWith('boss_') && state.gameMode === 'endless') { const cycle = Math.floor(Math.max(0, (state.bossSpawnCount || 1) - 1) / 8); if (cycle > 0) { base.hp *= 1 + cycle * 0.8; dmgMul *= 1 + cycle * 0.3; } }
  return { id: genId(), pos, vel: { x: 0, y: 0 }, radius: base.radius, hp: base.hp * curseMul, maxHp: base.hp * curseMul, damage: (type.startsWith('boss_') ? 48 : type.includes('asteroid') ? 15 : 10) * dmgMul, type, speed: base.speed * (1 + (curseMul - 1) / 2), expValue: base.expValue, color: base.color, pattern: base.pattern, shootTimer: base.shootTimer, shootInterval: base.shootInterval, isBoss: base.isBoss, bossPhase: base.bossPhase, phaseTimer: base.phaseTimer };
}

// Modalita' leggera (dispositivi lenti, vedi App.tsx): meno particelle e niente bagliori
function spawnParticles(state: GameState, pos: Vector2, color: string, count: number) {
  if (state.lowFx) { count = Math.ceil(count / 2); if (state.particles.length > 220) return; }
  else if (state.particles.length > 600) return;
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2; const speed = Math.random() * 200 + 50;
    state.particles.push({ pos: { ...pos }, vel: { x: Math.cos(a) * speed, y: Math.sin(a) * speed }, life: Math.random() * 0.5 + 0.2, maxLife: 0.7, color, size: Math.random() * 4 + 2, type: 'explosion' });
  }
}

// Danni continui (spade, satelliti, nebulose, campi...): arrivano a piccole frazioni ogni frame.
// Si sommano per nemico e si mostrano ogni 0,3 s, invece di una pioggia di "0".
const continuousDamage = new WeakMap<Vector2, { value: number; shownAt: number }>();

function spawnDamageNumber(state: GameState, pos: Vector2, damage: number, color: string, isCrit: boolean = false, abilityType?: string) {
  // Traccia i danni per abilità (senza arrotondare: i danni per frame valevano sempre 0)
  if (abilityType && damage > 0) {
    state.abilityDamageStats[abilityType] = (state.abilityDamageStats[abilityType] || 0) + damage;
  }
  if (abilityType && damage > 0) playHit(abilityType);
  if (damage < 2 && !isCrit) {
    const acc = continuousDamage.get(pos) || { value: 0, shownAt: -1 };
    acc.value += damage;
    continuousDamage.set(pos, acc);
    if (state.time - acc.shownAt < 0.3 || acc.value < 1) return;
    damage = acc.value; acc.value = 0; acc.shownAt = state.time;
  }
  state.damageNumbers.push({ id: genId(), pos: { x: pos.x + (Math.random() - 0.5) * 20, y: pos.y - 10 }, value: Math.floor(damage), lifetime: 1.0, maxLifetime: 1.0, color: isCrit ? '#ffff00' : color, isCrit });
}

function spawnExpOrb(state: GameState, pos: Vector2, value: number) {
  state.expOrbs.push({ pos: { x: pos.x + (Math.random() - 0.5) * 20, y: pos.y + (Math.random() - 0.5) * 20 }, value, radius: Math.min(4 + value, 10), magnetized: false });
}

function getAbilityTypeFromProjectile(projType: string): string | undefined {
  const mapping: Record<string, string> = {
    'photon_shot': 'photon_gun',
    'ion_shot': 'ion_gun',
    'void_lance': 'void_lance',
    'homing_laser_beam': 'homing_laser',
    'asteroid_frag': 'asteroid_fragment',
    'kinetic_dart': 'kinetic_darts',
    'boomerang_proj': 'neutronium_boomerang',
    'plasma_ball': 'plasma_flamethrower',
    'quantum_bounce_proj': 'quantum_bounce',
    'meteor_proj': 'meteor',
    'antimatter_bomb_proj': 'antimatter_bomb',
    'probe_laser_red': 'probe_x',
    'probe_laser_blue': 'probe_y',
    'cryo_beam': 'cryo_lance',
    'flame_puff': 'plasma_flamethrower',
    'prism_ray': 'prism_ray',
    'prism_shard': 'prism_ray',
    'arc_slash': 'arc_slash'
  };
  return mapping[projType];
}

/** Velocita' iniziale della spinta delle Onde Gravitazionali: sposta un nemico normale di circa 65 unita'. */
const WAVE_PUSH = 330;

function processAbilities(state: GameState, dt: number): void {
  const { player } = state;
  for (let i = state.drones.length - 1; i >= 0; i--) {
    const drone = state.drones[i]; drone.lifetime -= dt;
    if (drone.lifetime <= 0) { state.drones.splice(i, 1); continue; }
    // i droni inseguono il nemico piu' vicino (prima vagavano a caso e colpivano raramente)
    const droneTarget = getNearestEnemy(state, drone.pos, 350);
    if (droneTarget) { const want = angle(drone.pos, droneTarget.pos); const diff = Math.atan2(Math.sin(want - drone.angle), Math.cos(want - drone.angle)); drone.angle += diff * Math.min(1, 6 * dt); }
    else drone.angle += (Math.random() - 0.5) * 2 * dt;
    drone.vel.x = Math.cos(drone.angle) * 170; drone.vel.y = Math.sin(drone.angle) * 170;
    drone.pos.x += drone.vel.x * dt; drone.pos.y += drone.vel.y * dt;
    for (const enemy of state.enemies) { if (dist(drone.pos, enemy.pos) < drone.radius + enemy.radius) { enemy.hp -= drone.damage * dt; spawnDamageNumber(state, enemy.pos, drone.damage * dt, drone.color, false, 'drone_swarm'); spawnParticles(state, enemy.pos, drone.color, 1); } }
  }
  for (const sword of state.laserSwords) sword.angle += 3 * dt;
  for (let i = state.gravityWaves.length - 1; i >= 0; i--) {
    const wave = state.gravityWaves[i]; wave.lifetime += dt; wave.radius += wave.expansionSpeed * dt;
    for (const enemy of state.enemies) { const d = dist(wave.pos, enemy.pos); if (d <= wave.radius + enemy.radius && d >= wave.radius - 20 && !wave.damagedEnemies.has(enemy.id)) { enemy.hp -= wave.damage; wave.damagedEnemies.add(enemy.id); if (!enemy.isBoss && !enemy.isMini && d > 0) enemy.push = { x: (enemy.pos.x - wave.pos.x) / d * WAVE_PUSH, y: (enemy.pos.y - wave.pos.y) / d * WAVE_PUSH }; spawnDamageNumber(state, enemy.pos, wave.damage, wave.color, false, 'gravity_waves'); spawnParticles(state, enemy.pos, wave.color, 2); } }
    if (wave.lifetime >= wave.maxLifetime || wave.radius >= wave.maxRadius) state.gravityWaves.splice(i, 1);
  }
  for (let i = state.nebulaPools.length - 1; i >= 0; i--) {
    const nebula = state.nebulaPools[i]; nebula.lifetime += dt;
    // Nube d'inchiostro del Kraken: prima danneggiava i nemici (e il boss stesso) invece del giocatore
    if (nebula.hostile) {
      if (player.invincibleTimer <= 0 && dist(nebula.pos, player.pos) < nebula.radius + player.radius) {
        player.hp -= Math.max(0, nebula.damage - player.armor * 0.1) * dt;
        if (player.hp <= 0 && player.hasRevive) { player.hp = player.maxHp * 0.5; player.hasRevive = false; player.dustReviveUsed = true; player.invincibleTimer = 2; }
      }
      if (nebula.lifetime >= nebula.maxLifetime) state.nebulaPools.splice(i, 1);
      continue;
    }
    if (nebula.pull) { const fade = 1 - nebula.lifetime / nebula.maxLifetime; for (const enemy of state.enemies) { if (enemy.isBoss) continue; const d = dist(nebula.pos, enemy.pos); if (d < nebula.radius * 1.15 && d > 6) { const k = nebula.pull * dt * fade * (0.35 + 0.65 * (1 - d / (nebula.radius * 1.15))); enemy.pos.x += (nebula.pos.x - enemy.pos.x) / d * k; enemy.pos.y += (nebula.pos.y - enemy.pos.y) / d * k; } } }
    for (const enemy of state.enemies) { const d = dist(nebula.pos, enemy.pos); if (d < nebula.radius + enemy.radius) { enemy.hp -= nebula.damage * dt; spawnDamageNumber(state, enemy.pos, nebula.damage * dt, nebula.color, false, nebula.source || 'corrosive_nebula'); spawnParticles(state, enemy.pos, nebula.color, 1); } }
    if (nebula.lifetime >= nebula.maxLifetime) state.nebulaPools.splice(i, 1);
  }
  for (let i = state.stormHitboxes.length - 1; i >= 0; i--) {
    const hitbox = state.stormHitboxes[i]; hitbox.lifetime += dt; hitbox.rotation += dt * 2;
    for (const enemy of state.enemies) { const d = dist(hitbox.pos, enemy.pos); if (d < hitbox.radius + enemy.radius) { enemy.hp -= hitbox.damage * dt; spawnDamageNumber(state, enemy.pos, hitbox.damage * dt, hitbox.color, false, 'ion_storm'); spawnParticles(state, enemy.pos, hitbox.color, 1); } }
    if (hitbox.lifetime >= hitbox.maxLifetime) state.stormHitboxes.splice(i, 1);
  }
  // Satelliti orbitanti: il danno e' CONTINUO (ogni frame), non solo nel frame in cui scade la ricarica.
  // Prima il danno veniva applicato per un solo frame ogni 3 secondi (praticamente zero).
  const satAbility = player.abilities.find(a => a.type === 'orbiting_satellites');
  if (satAbility) {
    const sLvl = powerLevel(satAbility);
    const sDmg = (satAbility.damage + (player.abilityAttackBonuses['orbiting_satellites'] || 0)) * (1 + (player.damage - 10) * 0.05) * player.weaponPower;
    const satCount = getSatelliteCount(player, sLvl);
    const rotationSpeed = 2 * (1 + player.projectileSpeedBonus);
    const satDistance = Math.min((70 + sLvl * 10) * (1 + player.areaBonus), 200);
    const satRadius = 25 * (1 + player.areaBonus); // area di contatto (come le Spade Laser)
    const satPositions: Vector2[] = [];
    for (let i = 0; i < satCount; i++) {
      const ang = (state.time * rotationSpeed) + (i * Math.PI * 2 / satCount);
      satPositions.push({ x: player.pos.x + Math.cos(ang) * satDistance, y: player.pos.y + Math.sin(ang) * satDistance });
    }
    // Ogni nemico subisce al massimo un colpo per frame, anche se tocca piu' satelliti:
    // piu' satelliti = piu' copertura dell'orbita, non piu' danno sullo stesso bersaglio.
    for (const enemy of state.enemies) {
      if (satPositions.some(sp => dist(sp, enemy.pos) < satRadius + enemy.radius)) {
        enemy.hp -= sDmg * dt;
        spawnDamageNumber(state, enemy.pos, sDmg * dt, satAbility.color, false, 'orbiting_satellites');
        spawnParticles(state, enemy.pos, satAbility.color, 1);
      }
    }
  }
  const cdMul = 1 - Math.min(player.cooldownReduction, 0.8);
  for (const ability of player.abilities) {
    if (ability.type.startsWith('passive_')) continue;
    ability.timer -= dt; if (ability.timer > 0) continue;
    const nearest = getNearestEnemy(state, player.pos, 800);
    // Senza bersaglio l'abilita' riprova al frame successivo (prima sprecava l'intera ricarica).
    // Il Buco Nero resta escluso: parte con la ricarica piena per non sprecarsi sul primo nemico.
    if (!nearest && ability.type !== 'energy_shield' && ability.type !== 'laser_swords') {
      ability.timer = 0;
      continue;
    }
    // Il Tomo del Vuoto (riduzione ricarica) vale per TUTTE le abilita' (prima solo per alcune)
    ability.timer = Math.max(0.05, ability.cooldown * cdMul);
    const lvl = powerLevel(ability);
    const size = Math.min(lvl, 10); // le aree piu' grandi si fermano al livello 10, per non coprire lo schermo
    const attackBonus = player.abilityAttackBonuses[ability.type] || 0;
    const dmg = (ability.damage + attackBonus) * (1 + (player.damage - 10) * 0.05) * player.weaponPower;
    const projBefore = state.projectiles.length; const poolsBefore = state.nebulaPools.length;
    switch (ability.type) {
      case 'photon_gun': {
        if (!nearest) break;
        // siluri distribuiti a raggiera, il primo verso il nemico piu' vicino (prima: 4 diagonali fisse, e i colpi in
        // piu' del Replicatore si sovrapponevano agli altri)
        const count = Math.floor(4 * (1 + player.projectileCountBonus)), speed = 500 * (1 + player.projectileSpeedBonus), aim = angle(player.pos, nearest.pos);
        for (let i = 0; i < count; i++) {
          const a = aim + (i / count) * Math.PI * 2;
          state.projectiles.push({ id: genId(), pos: { ...player.pos }, vel: { x: Math.cos(a) * speed, y: Math.sin(a) * speed }, radius: 8 + size, hp: 1, maxHp: 1, damage: dmg, fromPlayer: true, lifetime: 2, maxLifetime: 2, type: 'photon_shot', piercing: 1 + Math.floor(lvl / 3), color: ability.color, trail: [] });
        }
        player.shootFlash = 1; playShoot('photon_gun'); break;
      }
      case 'ion_gun': {
        if (!nearest) break;
        // poche sfere lente a ventaglio che esplodono: colpiscono e rallentano anche chi sta vicino (vedi ionBurst)
        const count = Math.floor((2 + Math.floor(lvl / 4)) * (1 + player.projectileCountBonus)), speed = 380 * (1 + player.projectileSpeedBonus), aim = angle(player.pos, nearest.pos);
        for (let i = 0; i < count; i++) {
          const a = aim + (i - (count - 1) / 2) * Math.min(0.24, 1.8 / count);
          state.projectiles.push({ id: genId(), pos: { ...player.pos }, vel: { x: Math.cos(a) * speed, y: Math.sin(a) * speed }, radius: 8 + size, hp: 1, maxHp: 1, damage: dmg, fromPlayer: true, lifetime: 2.2, maxLifetime: 2.2, type: 'ion_shot', aoeRadius: (60 + size * 5) * (1 + player.areaBonus), color: ability.color, trail: [] });
        }
        player.shootFlash = 1; playShoot('ion_gun'); break;
      }
      case 'void_lance': {
        if (!nearest) break;
        // Lancia del Vuoto: lance velocissime che trapassano tutto e alla fine aprono uno squarcio che risucchia
        const a = angle(player.pos, nearest.pos);
        const lances = Math.floor((1 + Math.floor(lvl / 4)) * (1 + player.projectileCountBonus));
        const sp = 950 * (1 + player.projectileSpeedBonus);
        for (let i = 0; i < lances; i++) {
          const off = (i - (lances - 1) / 2) * 0.16;
          state.projectiles.push({ id: genId(), pos: { ...player.pos }, vel: { x: Math.cos(a + off) * sp, y: Math.sin(a + off) * sp }, radius: 11, hp: 1, maxHp: 1, damage: dmg, fromPlayer: true, lifetime: 0.65, maxLifetime: 0.65, type: 'void_lance', piercing: 999, aoeRadius: (55 + lvl * 7) * (1 + player.areaBonus), duration: 1.4 * (1 + player.durationBonus), color: ability.color, trail: [] });
        }
        player.shootFlash = 1; playShoot('void_lance'); break;
      }
      case 'quantum_bounce': {
        if (!nearest) break;
        const a = angle(player.pos, nearest.pos);
        const projSpeed = 1000 * (1 + player.projectileSpeedBonus);
        const maxBounces = 5;
        const count = 1 + player.projectileCountBonus;
        for (let i = 0; i < count; i++) {
          const spread = (i - (count - 1) / 2) * 0.2;
          state.projectiles.push({ id: genId(), pos: { ...player.pos }, vel: { x: Math.cos(a + spread) * projSpeed, y: Math.sin(a + spread) * projSpeed }, radius: 10, hp: 1, maxHp: 1, damage: dmg, fromPlayer: true, lifetime: 4, maxLifetime: 4, type: 'quantum_bounce_proj', maxBounces: maxBounces, bouncesLeft: maxBounces, color: ability.color, trail: [] });
        }
        player.shootFlash = 1; playShoot('quantum_bounce'); break;
      }
      case 'homing_laser': {
        if (!nearest) break;
        const a = angle(player.pos, nearest.pos);
        const projectileCount = Math.floor(1 * (1 + player.projectileCountBonus));
        const projectileSpeed = 500 * (1 + player.projectileSpeedBonus);
        ability.timer = ability.cooldown * (1 - player.cooldownReduction);
        for (let i = 0; i < projectileCount; i++) {
          const spread = (i - Math.floor(projectileCount / 2)) * 0.1;
          state.projectiles.push({ id: genId(), pos: { ...player.pos }, vel: { x: Math.cos(a + spread) * projectileSpeed, y: Math.sin(a + spread) * projectileSpeed }, radius: 5, hp: 1, maxHp: 1, damage: dmg, fromPlayer: true, lifetime: 1.5, maxLifetime: 1.5, type: 'homing_laser_beam', homing: true, piercing: lvl, color: ability.color, trail: [] });
        }
        player.shootFlash = 1; playShoot('homing_laser'); break;
      }
      case 'drone_swarm': { const count = Math.min(lvl + 1, 5); for (let i = 0; i < count; i++) { const ang = (i / count) * Math.PI * 2; state.drones.push({ id: genId(), pos: { x: player.pos.x + Math.cos(ang) * 30, y: player.pos.y + Math.sin(ang) * 30 }, vel: { x: 0, y: 0 }, radius: 8, damage: dmg * 0.7, lifetime: 5 * (1 + player.durationBonus), maxLifetime: 5 * (1 + player.durationBonus), color: ability.color, angle: Math.random() * Math.PI * 2 }); } playShoot('drone_swarm'); break; }
      case 'gravity_waves': { const maxRadius = (150 + lvl * 30) * (1 + player.areaBonus); const expansionSpeed = 200 + lvl * 20; state.gravityWaves.push({ id: genId(), pos: { ...player.pos }, radius: 0, maxRadius, damage: dmg, color: ability.color, lifetime: 0, maxLifetime: maxRadius / expansionSpeed, expansionSpeed, damagedEnemies: new Set() }); playShoot('gravity_waves'); break; }
      case 'cryo_lance': { 
        if (!nearest) break;
        // mira al nemico piu' vicino (prima il raggio ruotava da solo e colpiva per caso); il gelo dura poco
        const beamAngle = angle(player.pos, nearest.pos);
        const beamSpeed = 400 * (1 + player.projectileSpeedBonus);
        const beamRadius = 8 + size * 2;
        const freezeDuration = 1.2 * (1 + player.durationBonus);
        state.projectiles.push({ id: genId(), pos: { ...player.pos }, vel: { x: Math.cos(beamAngle) * beamSpeed, y: Math.sin(beamAngle) * beamSpeed }, radius: beamRadius, hp: 1, maxHp: 1, damage: dmg, fromPlayer: true, lifetime: 1.5, maxLifetime: 1.5, type: 'cryo_beam', aoeRadius: 40 + size * 8, duration: freezeDuration, color: ability.color, trail: [] });
        playShoot('cryo_lance'); break; 
      }
      case 'energy_shield': { player.shieldHits = lvl; shieldPulse(state); addFx(state, 'ring', player.pos.x, player.pos.y, { color: ability.color, size: (110 + 10 * lvl) * (1 + player.areaBonus) }); playShoot('energy_shield'); break; }
      case 'laser_swords': { const swordCount = Math.min(lvl, 5); while (state.laserSwords.length > swordCount) state.laserSwords.pop(); while (state.laserSwords.length < swordCount) state.laserSwords.push({ id: genId(), angle: 0, distance: 60, length: 30, damage: dmg, color: ability.color }); const swordBase = state.laserSwords.length > 0 ? state.laserSwords[0].angle : 0; for (let i = 0; i < state.laserSwords.length; i++) { state.laserSwords[i].angle = swordBase + (i / swordCount) * Math.PI * 2; state.laserSwords[i].damage = dmg; state.laserSwords[i].length = (30 + lvl * 5) * (1 + player.areaBonus); } playShoot('laser_swords'); break; }
      case 'plasma_flamethrower': { /* getto di fiamme a cono: tante fiammate che si allargano e attraversano i nemici */ const baseAngle = nearest ? angle(player.pos, nearest.pos) : Math.random() * Math.PI * 2; const puffs = Math.floor((7 + lvl) * (1 + player.projectileCountBonus * 0.5)); const cone = 0.45 + lvl * 0.02; const reach = 1 + player.areaBonus; for (let fi = 0; fi < puffs; fi++) { const ra = baseAngle + (Math.random() - 0.5) * cone; const v = (330 + Math.random() * 140) * reach * (1 + player.projectileSpeedBonus * 0.5); const life = 0.5 + Math.random() * 0.15; state.projectiles.push({ id: genId(), pos: { x: player.pos.x + Math.cos(ra) * 14, y: player.pos.y + Math.sin(ra) * 14 }, vel: { x: Math.cos(ra) * v, y: Math.sin(ra) * v }, radius: 7 + Math.random() * 3, hp: 1, maxHp: 1, damage: dmg, fromPlayer: true, lifetime: life, maxLifetime: life, type: 'flame_puff', piercing: 999, color: ability.color }); } player.shootFlash = 1; playShoot('plasma_flamethrower'); break; }
      case 'gravity_field': { const fieldRadius = (150 + size * 20) * (1 + player.areaBonus); ability.timer = ability.cooldown * (1 - player.cooldownReduction); for (const enemy of state.enemies) { const d = dist(player.pos, enemy.pos); if (d < fieldRadius) { const damage = dmg * 0.5; enemy.hp -= damage; spawnDamageNumber(state, enemy.pos, damage, ability.color, false, 'gravity_field'); if (!(enemy.freezeTimer && enemy.freezeTimer > 0)) { if (!(enemy.slowTimer && enemy.slowTimer > 0)) enemy.baseSpeed = enemy.speed; enemy.slowTimer = Math.max(0.05, ability.cooldown * cdMul) + 0.3; enemy.speed = (enemy.baseSpeed || enemy.speed) * 0.7; } spawnParticles(state, enemy.pos, ability.color, 1); } } playShoot('gravity_field'); break; }
      case 'corrosive_nebula': { 
        const poolCount = Math.min(lvl, 3); 
        for (let i = 0; i < poolCount; i++) { 
          // la prima nuvola va sul nemico piu' vicino, le altre intorno alla nave
          const onTarget = i === 0 && nearest && dist(nearest.pos, player.pos) < 420;
          const baseX = onTarget ? nearest!.pos.x : player.pos.x + (Math.random() - 0.5) * 200;
          const baseY = onTarget ? nearest!.pos.y : player.pos.y + (Math.random() - 0.5) * 200;
          const baseRadius = (30 + lvl * 5) * (1 + player.areaBonus);
          const subPools = 3 + Math.floor(Math.random() * 3);
          for (let j = 0; j < subPools; j++) {
            const offsetX = (Math.random() - 0.5) * baseRadius * 0.8;
            const offsetY = (Math.random() - 0.5) * baseRadius * 0.8;
            const subRadius = baseRadius * (0.5 + Math.random() * 0.5);
            state.nebulaPools.push({ id: genId(), pos: { x: baseX + offsetX, y: baseY + offsetY }, radius: subRadius, damage: dmg * 0.45, color: ability.color, lifetime: 0, maxLifetime: 3 * (1 + player.durationBonus) });
          }
        } 
        playShoot('corrosive_nebula'); break; 
      }
      case 'ion_storm': { const strikeCount = Math.floor((2 + lvl) * (1 + player.projectileCountBonus)); const radius = 40 * (1 + player.areaBonus); const duration = 2 * (1 + player.durationBonus); for (let i = 0; i < strikeCount; i++) { const target = state.enemies[Math.floor(Math.random() * state.enemies.length)]; if (target) { state.projectiles.push({ id: genId(), pos: { x: target.pos.x, y: target.pos.y - 300 }, vel: { x: 0, y: 800 * (1 + player.projectileSpeedBonus) }, radius: 8, hp: 1, maxHp: 1, damage: 0, fromPlayer: true, lifetime: 0.5, maxLifetime: 0.5, type: 'lightning_bolt', aoeRadius: radius, color: ability.color, trail: [] }); state.stormHitboxes.push({ id: genId(), pos: { x: target.pos.x, y: target.pos.y }, radius, damage: dmg * 0.4, color: ability.color, lifetime: 0, maxLifetime: duration, rotation: 0 }); } } playShoot('ion_storm'); break; }
      case 'stellar_blackhole': {
        // Singolarita': un piccolo buco nero nel punto piu' affollato vicino al bersaglio, risucchia e stritola i nemici
        if (!nearest) break;
        let target = nearest.pos; let best = -1;
        for (let k = 0; k < Math.min(state.enemies.length, 30); k++) { const e = state.enemies[k]; if (dist(e.pos, player.pos) > 650) continue; let n = 0; for (const o of state.enemies) if (dist(o.pos, e.pos) < 140) n++; if (n > best) { best = n; target = e.pos; } }
        const r = (95 + lvl * 9) * (1 + player.areaBonus);
        const holes = lvl >= 7 ? 2 : 1;
        for (let h = 0; h < holes; h++) {
          const p = h === 0 ? { x: target.x, y: target.y } : { x: nearest.pos.x + (Math.random() - 0.5) * 160, y: nearest.pos.y + (Math.random() - 0.5) * 160 };
          state.nebulaPools.push({ id: genId(), pos: p, radius: r, damage: dmg, color: ability.color, lifetime: 0, maxLifetime: 2.6 * (1 + player.durationBonus), source: 'stellar_blackhole', kind: 'singularity', pull: 140 + lvl * 12 });
        }
        state.screenShake = Math.max(state.screenShake, 0.15); playShoot('stellar_blackhole'); break;
      }
      case 'prism_ray': {
        // Raggio Prismatico: un raggio di luce bianca che al primo impatto si scompone in schegge arcobaleno
        if (!nearest) break;
        const a = angle(player.pos, nearest.pos);
        const rays = Math.floor((1 + (lvl >= 6 ? 1 : 0)) * (1 + player.projectileCountBonus));
        const sp = 820 * (1 + player.projectileSpeedBonus);
        for (let i = 0; i < rays; i++) { const off = (i - (rays - 1) / 2) * 0.22; state.projectiles.push({ id: genId(), pos: { ...player.pos }, vel: { x: Math.cos(a + off) * sp, y: Math.sin(a + off) * sp }, radius: 8, hp: 1, maxHp: 1, damage: dmg, fromPlayer: true, lifetime: 1.1, maxLifetime: 1.1, type: 'prism_ray', aoeRadius: 4 + Math.floor(lvl / 2) + (ability.evolved ? 2 : 0), color: ability.color, trail: [] }); }
        player.shootFlash = 1; playShoot('prism_ray'); break;
      }
      case 'arc_slash': {
        // Fendente ad Arco: mezzelune di energia che tagliano tutto quello che incontrano
        if (!nearest) break;
        const a = angle(player.pos, nearest.pos);
        const dirs = [a];
        if (lvl >= 4) dirs.push(a + Math.PI);
        if (lvl >= 8) { dirs.push(a + Math.PI / 2); dirs.push(a - Math.PI / 2); }
        if (ability.evolved) for (const d0 of [...dirs]) dirs.push(d0 + Math.PI / 4);
        const sp = 560 * (1 + player.projectileSpeedBonus);
        const r = (40 + lvl * 3) * (1 + player.areaBonus);
        for (const d0 of dirs) state.projectiles.push({ id: genId(), pos: { x: player.pos.x + Math.cos(d0) * 20, y: player.pos.y + Math.sin(d0) * 20 }, vel: { x: Math.cos(d0) * sp, y: Math.sin(d0) * sp }, radius: r, hp: 1, maxHp: 1, damage: dmg, fromPlayer: true, lifetime: 0.55 * (1 + player.durationBonus * 0.5), maxLifetime: 0.55 * (1 + player.durationBonus * 0.5), type: 'arc_slash', piercing: 999, color: ability.color });
        player.shootFlash = 1; playShoot('arc_slash'); break;
      }
      case 'orbiting_satellites': { playShoot('orbiting_satellites'); break; }
      case 'asteroid_fragment': { if (!nearest) break; const a = angle(player.pos, nearest.pos); const fragmentCount = 3 + Math.floor(lvl / 2); for (let i = 0; i < fragmentCount; i++) { const spread = (i - Math.floor(fragmentCount / 2)) * 0.3; state.projectiles.push({ id: genId(), pos: { ...player.pos }, vel: { x: Math.cos(a + spread) * 400, y: Math.sin(a + spread) * 400 }, radius: 8, hp: 1, maxHp: 1, damage: dmg, fromPlayer: true, lifetime: 3, maxLifetime: 3, type: 'asteroid_frag', piercing: 2 + Math.floor(lvl / 4), color: ability.color, trail: [] }); } player.shootFlash = 1; playShoot('asteroid_fragment'); break; }
      case 'meteor': { const meteorSpeed = 600 * (1 + player.projectileSpeedBonus); const meteorRadius = (15 + lvl * 2) * (1 + player.areaBonus); ability.timer = ability.cooldown * (1 - player.cooldownReduction); state.projectiles.push({ id: genId(), pos: { x: nearest!.pos.x, y: nearest!.pos.y - meteorSpeed * 1.0 }, vel: { x: 0, y: meteorSpeed }, radius: meteorRadius, hp: 1, maxHp: 1, damage: dmg * 2, fromPlayer: true, lifetime: 1.5, maxLifetime: 1.5, type: 'meteor_proj', piercing: 3, aoeRadius: 60 + size * 10, color: ability.color, trail: [] }); player.shootFlash = 1; playShoot('meteor'); break; }
      case 'kinetic_darts': { if (!nearest) break; const a = angle(player.pos, nearest.pos); const dartCount = Math.floor((5 + lvl) * (1 + player.projectileCountBonus)); const dartSpeed = 700 * (1 + player.projectileSpeedBonus); ability.timer = ability.cooldown * (1 - player.cooldownReduction); for (let i = 0; i < dartCount; i++) { const spread = (i - Math.floor(dartCount / 2)) * 0.15; state.projectiles.push({ id: genId(), pos: { ...player.pos }, vel: { x: Math.cos(a + spread) * dartSpeed, y: Math.sin(a + spread) * dartSpeed }, radius: 4, hp: 1, maxHp: 1, damage: dmg * 0.6, fromPlayer: true, lifetime: 1.5, maxLifetime: 1.5, type: 'kinetic_dart', color: ability.color, trail: [] }); } player.shootFlash = 1; playShoot('kinetic_darts'); break; }
      case 'antimatter_bomb': {
        let strongestEnemy: Enemy | null = null;
        for (const enemy of state.enemies) { if (!strongestEnemy || enemy.hp > strongestEnemy.hp) { strongestEnemy = enemy; } }
        if (!strongestEnemy) break;
        const bombRadius = (150 + size * 25) * (1 + player.areaBonus);
        const bombDuration = 5 * (1 + player.durationBonus);
        state.nebulaPools.push({ id: genId(), pos: { x: strongestEnemy.pos.x, y: strongestEnemy.pos.y }, radius: bombRadius, damage: dmg * 0.4, color: ability.color, lifetime: 0, maxLifetime: bombDuration, source: 'antimatter_bomb' });
        spawnParticles(state, strongestEnemy.pos, ability.color, 8);
        playShoot('antimatter_bomb'); break;
      }
      case 'neutronium_boomerang': { if (!nearest) break; const a = angle(player.pos, nearest.pos); const boomerangSpeed = 500 * (1 + player.projectileSpeedBonus); ability.timer = ability.cooldown * (1 - player.cooldownReduction); state.projectiles.push({ id: genId(), pos: { ...player.pos }, vel: { x: Math.cos(a) * boomerangSpeed, y: Math.sin(a) * boomerangSpeed }, radius: 10 * (1 + player.areaBonus), hp: 1, maxHp: 1, damage: dmg * 1.5, fromPlayer: true, lifetime: 3, maxLifetime: 3, type: 'boomerang_proj', piercing: 100, color: ability.color, trail: [] }); player.shootFlash = 1; playShoot('neutronium_boomerang'); break; }
      case 'probe_x': case 'probe_y': { ensureProbe(state, ability.type, dmg, lvl); ability.timer = 0.5; break; }
    }
    // lampo alla bocca dell'arma: uno per direzione, al massimo 4
    for (let k = projBefore; k < Math.min(state.projectiles.length, projBefore + 4); k++) {
      const pr = state.projectiles[k];
      if (dist(pr.pos, player.pos) > 40 || (pr.vel.x === 0 && pr.vel.y === 0)) break;
      const a = Math.atan2(pr.vel.y, pr.vel.x);
      addFx(state, 'muzzle', player.pos.x + Math.cos(a) * player.radius, player.pos.y + Math.sin(a) * player.radius, { angle: a, color: pr.color, size: 11 });
      if (pr.type === 'flame_puff' || pr.type === 'kinetic_dart' || pr.type === 'asteroid_frag') break; // ventagli: basta un lampo
    }
    if (ability.evolved) { for (let k = projBefore; k < state.projectiles.length; k++) { const pr = state.projectiles[k]; pr.evolved = true; pr.radius *= 1.3; pr.color = ability.color; } for (let k = poolsBefore; k < state.nebulaPools.length; k++) state.nebulaPools[k].evo = true; }
  }
}

/** Dopo quanti secondi di scontro il boss comincia a indebolirsi, e quanta vita perde al secondo (frazione). */
const BOSS_FATIGUE_AFTER = 100;
const BOSS_FATIGUE_RATE = 0.003;

/** Ordine dei boss (Boss Rush, normale ed endless) */
const BOSS_ORDER: EnemyType[] = ['boss_death_star', 'boss_xenomorph', 'boss_cthulhu', 'boss_borg_cube', 'boss_space_kraken', 'boss_galaxy_devourer', 'boss_void_emperor', 'boss_cosmic_horror'];

/** Comparsa di boss, nemici normali ed eventi di ondata (sciami, mini boss). */
/** Spinta all'indietro dei nemici normali colpiti da un proiettile (unita' del mondo per colpo). */
const KNOCKBACK = 6;

/**
 * Accerchiamento: un anello di nemici compare tutto intorno alla nave e si stringe.
 * Bisogna aprirsi un varco (come gli eventi "a cerchio" dei giochi survivor).
 */
const MINIS: EnemyType[] = ['mini_sentinel', 'mini_hunter', 'mini_warden', 'mini_reaper'];

function spawnRing(state: GameState, type: EnemyType, n: number): void {
  const R = 640;
  const count = Math.min(n, enemyRoom(state));
  if (count < 8) return;
  const off = Math.random() * Math.PI * 2;
  for (let i = 0; i < count; i++) {
    const a = off + (i / count) * Math.PI * 2;
    const e = spawnEnemy(state, type);
    e.pos = { x: state.player.pos.x + Math.cos(a) * R, y: state.player.pos.y + Math.sin(a) * R };
    e.damage *= 0.7;
    state.enemies.push(e);
  }
  state.eventBanner = { text: 'ring', t: 3 };
  playShoot('boss_roar');
}

/** Mette in campo un mini boss con il suo annuncio. `hp`: vita fissa, altrimenti quella del tipo. */
function spawnMini(state: GameState, type: EnemyType, hp?: number): void {
  const m = spawnEnemy(state, type); m.isMini = true; if (hp) m.hp = m.maxHp = hp; state.enemies.push(m);
  state.eventBanner = { text: type, t: 3 };
  state.screenShake = Math.max(state.screenShake, 0.3);
}

/** Primi due minuti: vedi OPENING in waves.ts. */
function updateOpening(state: GameState, firstMini: EnemyType, miniHp: number): void {
  for (let step = OPENING[state.openingStep || 0]; step && state.time >= step.at; step = OPENING[state.openingStep]) {
    state.openingStep = (state.openingStep || 0) + 1;
    const a = Math.random() * Math.PI * 2;
    if (step.kind === 'mini') spawnMini(state, firstMini, miniHp);
    else if (step.kind === 'near') {
      // gia' ai bordi dello schermo: si comincia a sparare subito
      const zoom = getWorldZoom(window.innerWidth), R = Math.max(260, Math.min(430, Math.min(window.innerWidth, window.innerHeight) * 0.6 / zoom));
      const types = (state.gameMode === 'sectors' ? sectorPool(state.sector || 0, 0) : enemyPool(0, 1)).filter(t => t !== 'swarm');
      for (let i = 0; i < step.n; i++) { const e = spawnEnemy(state, types[i % types.length]), b = a + (i + Math.random() * 0.5) / step.n * Math.PI * 2; e.pos = { x: state.player.pos.x + Math.cos(b) * R, y: state.player.pos.y + Math.sin(b) * R }; state.enemies.push(e); }
    } else {
      const groups = step.kind === 'swarm' ? 3 : 1;
      for (let g = 0; g < groups; g++) state.pendingSwarms = [...(state.pendingSwarms || []), { at: state.time + g * 1.6, a: a + g * 0.9, n: Math.round(step.n / groups) }];
      if (step.kind === 'swarm') { state.eventBanner = { text: 'swarm', t: 3 }; playShoot('boss_roar'); }
    }
  }
}

/** Gli sciami arrivano a gruppi compatti da una direzione. */
function arriveSwarms(state: GameState, type: EnemyType): void {
  if (!state.pendingSwarms?.length) return;
  const ready = state.pendingSwarms.filter(s => state.time >= s.at);
  state.pendingSwarms = state.pendingSwarms.filter(s => state.time < s.at);
  for (const s of ready) {
    const dist0 = 650 + Math.random() * 100;
    const cx = state.player.pos.x + Math.cos(s.a) * dist0, cy = state.player.pos.y + Math.sin(s.a) * dist0;
    const n = Math.min(s.n, enemyRoom(state));
    for (let i = 0; i < n; i++) { const e = spawnEnemy(state, type); const r = Math.random() * 90, b = Math.random() * Math.PI * 2; e.pos = { x: cx + Math.cos(b) * r, y: cy + Math.sin(b) * r }; e.damage *= 0.6; state.enemies.push(e); }
  }
}

function updateSpawns(state: GameState, gameDt: number): void {
  // Logica spawn boss in base alla modalità di gioco
  
  if (state.gameMode === 'christmas') { updateMissionSpawns(state, gameDt, CHRISTMAS_MISSION); return; }
  if (state.gameMode === 'sectors') { updateMissionSpawns(state, gameDt, sectorMission(state.sector || 0)); return; }
  if (state.gameMode === 'boss_rush') {
    // Modalità Boss Rush: spawn solo boss in sequenza
    if (!state.bossActive && !state.enemies.some(e => e.isBoss) && state.bossRushIndex < BOSS_ORDER.length) {
      const selectedBoss = BOSS_ORDER[state.bossRushIndex];
      const boss = spawnEnemy(state, selectedBoss); state.enemies.push(boss);
      state.bossActive = true;
      state.currentBossType = selectedBoss;
      state.bossNameTimer = 3.0;
      state.screenShake = 0.5;
      startBossEntrance(state, boss);
    }
  } else {
    // Modalità normale o endless
    // Un boss ogni 5 ondate, in ordine. Se il boss precedente e' ancora vivo il successivo arriva appena
    // viene sconfitto (prima veniva saltato: ad esempio il boss finale dell'ondata 40 poteva non comparire mai).
    if (state.nextBossWave === undefined) state.nextBossWave = 5;
    // mai due boss insieme (un boss e un mini boss si')
    if (state.wave >= state.nextBossWave && !state.bossActive && !state.enemies.some(e => e.isBoss)) {
      let bossIndex = state.bossSpawnCount || 0;
      state.bossSpawnCount = bossIndex + 1;
      state.nextBossWave = Math.max(state.nextBossWave + 5, state.wave + 1);
      
      // Modalità Endless: dopo l'onda 40, i boss si ripetono con difficoltà crescente
      if (state.gameMode === 'endless' && bossIndex >= BOSS_ORDER.length) {
        bossIndex = bossIndex % BOSS_ORDER.length;
      } else {
        bossIndex = Math.min(bossIndex, BOSS_ORDER.length - 1);
      }
      
      const selectedBoss = BOSS_ORDER[bossIndex];
      const boss = spawnEnemy(state, selectedBoss); state.enemies.push(boss);
      state.bossActive = true;
      state.currentBossType = selectedBoss;
      state.bossNameTimer = 3.0;
      state.screenShake = 0.5;
      startBossEntrance(state, boss);
    }
  }
  // Spawn nemici normali (solo in modalità normale e endless, non in boss_rush)
  if (state.gameMode !== 'boss_rush') {
    // Maledizione: piu' frequenza (spawnRate) e piu' quantita' (nemici per ogni spawn)
    const curseSpawn = 1 + Math.max(0, state.player.curseLevel) / 100;
    // Durante un boss arrivano il 70% di nemici in meno: lo scontro col boss resta al centro della scena
    // piu' si va avanti di ondata piu' nemici arrivano (prima il ritmo si fermava a 8 al secondo dopo 2 minuti)
    const spawnRate = Math.min(1 + state.time / 20, 8) * (1 + Math.max(0, state.wave - 1) * 0.045) * (1 + postBossStep(state) * 0.2) * curseSpawn * (state.bossActive ? 0.3 : 1);
    if (Math.random() < spawnRate * gameDt && enemyRoom(state) > 0) {
      const types = enemyPool(state.time, state.wave);
      const type = types[Math.floor(Math.random() * types.length)];
      if (type === 'swarm') { for (let i = 0; i < Math.min(Math.round(5 * curseSpawn), enemyRoom(state)); i++) state.enemies.push(spawnEnemy(state, 'swarm')); }
      else {
        const extra = curseSpawn - 1; // quantita': 1 nemico + quota di maledizione (parte frazionaria casuale)
        const copies = 1 + Math.floor(extra) + (Math.random() < extra - Math.floor(extra) ? 1 : 0) + (state.wave >= 8 && Math.random() < Math.min(0.6, (state.wave - 7) * 0.03) ? 1 : 0);
        for (let i = 0; i < Math.min(copies, enemyRoom(state)); i++) {
          const e = spawnEnemy(state, type);
          if (isVeteran(type, state.time)) { e.hp = e.maxHp *= VETERAN_HP; e.expValue = Math.round(e.expValue * VETERAN_EXP); }
          state.enemies.push(e);
        }
      }
    }
  }
  // --- Eventi di ondata: sciami e mini boss (solo normale/endless) ---
  if (state.gameMode !== 'boss_rush' && state.wave !== state.eventWave) {
    state.eventWave = state.wave;
    const w = state.wave;
    // sciami nelle ondate 4, 6, 9, 11, 14, 16 ... 36, 39 (e oltre in endless)
    if (w >= 4 && (w % 5 === 4 || w % 5 === 1)) {
      const total = Math.min(90, 28 + w * 2);
      const dirA = Math.random() * Math.PI * 2;
      for (let g = 0; g < 3; g++) {
        const a = dirA + (g - 1) * 0.9;
        state.pendingSwarms = [ ...(state.pendingSwarms || []), { at: state.time + g * 2.2, a, n: Math.round(total / 3) } ];
      }
      state.eventBanner = { text: 'swarm', t: 3 };
      playShoot('boss_roar');
    }
    // accerchiamento nelle ondate 7, 12, 17, 22 ... (e oltre in endless)
    if (w >= 7 && w % 5 === 2) spawnRing(state, w >= 22 ? 'cosmic_squid' : 'star_jelly', Math.min(44, 26 + w));
    // mini boss nelle ondate 8, 13, 18, 23, 28, 33, 38 (e oltre in endless); il primo arriva con l'apertura, a 35 secondi
    if (w > 3 && w % 5 === 3) spawnMini(state, MINIS[Math.floor((w - 3) / 5) % MINIS.length]);
  }
  if (state.gameMode !== 'boss_rush') updateOpening(state, MINIS[0], FIRST_MINI_HP);
  arriveSwarms(state, 'swarm');
  if (state.eventBanner) { state.eventBanner.t -= gameDt; if (state.eventBanner.t <= 0) state.eventBanner = null; }

}

/** Missione a tempo: 15 ondate, 3 mini boss e 3 boss alle ondate 5, 10 e 15 (evento di Natale e Settori). */
interface Mission {
  bosses: EnemyType[]; minis: EnemyType[];
  /** ondate dei mini boss: nei Settori il primo arriva con l'apertura, a 35 secondi */
  miniWaves: number[]; firstMini: number;
  ringWaves: number[]; ring: EnemyType; swarmWaves: number[]; swarm: EnemyType;
  pool: (time: number) => EnemyType[]; rate: number;
  /** solo Settori: apertura, entrata in scena dei boss e vita decisa dal settore */
  sector?: number;
}
const CHRISTMAS_MISSION: Mission = { bosses: CHRISTMAS_BOSSES, minis: CHRISTMAS_MINIS, miniWaves: [3, 8, 13], firstMini: 0, ringWaves: [6, 11], ring: 'xmas_snowman', swarmWaves: [4, 7, 12], swarm: 'xmas_candy_swarm', pool: christmasEnemyPool, rate: 1 };
const sectorMission = (i: number): Mission => ({ bosses: SECTORS[i].bosses, minis: SECTORS[i].minis, miniWaves: [8, 13], firstMini: 1, ringWaves: [6, 11], ring: SECTORS[i].ring, swarmWaves: [4, 7, 12], swarm: 'swarm', pool: t => sectorPool(i, t), rate: sectorPower(i).rate, sector: i });

function updateMissionSpawns(state: GameState, gameDt: number, m: Mission): void {
  if (state.nextBossWave === undefined) state.nextBossWave = 5;
  const spawned = state.bossSpawnCount || 0, power = m.sector === undefined ? 1 : sectorPower(m.sector).hp;
  if (spawned < m.bosses.length && state.wave >= state.nextBossWave && !state.bossActive && !state.enemies.some(e => e.isBoss)) {
    const selectedBoss = m.bosses[spawned];
    state.bossSpawnCount = spawned + 1;
    state.nextBossWave = Math.max(state.nextBossWave + 5, state.wave + 1);
    const boss = spawnEnemy(state, selectedBoss); state.enemies.push(boss);
    state.bossActive = true;
    state.currentBossType = selectedBoss;
    state.bossNameTimer = 3.0;
    state.screenShake = 0.5;
    if (m.sector !== undefined) { boss.hp = boss.maxHp = SECTOR_BOSS_HP[spawned] * (1 + (state.wave - 1) * 0.12) * power; startBossEntrance(state, boss); }
  }
  const curseSpawn = 1 + Math.max(0, state.player.curseLevel) / 100;
  const spawnRate = Math.min(1 + state.time / 20, 8) * (1 + Math.max(0, state.wave - 1) * 0.045) * m.rate * curseSpawn * (state.bossActive ? 0.3 : 1);
  if (Math.random() < spawnRate * gameDt && enemyRoom(state) > 0) {
    const types = m.pool(state.time);
    const type = types[Math.floor(Math.random() * types.length)];
    const group = m.sector === undefined ? 5 : sectorSwarmGroup(m.sector, state.time);
    if (type === m.swarm) { for (let i = 0; i < Math.min(Math.round(group * curseSpawn), enemyRoom(state)); i++) state.enemies.push(spawnEnemy(state, type)); }
    else {
      const extra = curseSpawn - 1;
      const copies = 1 + Math.floor(extra) + (Math.random() < extra - Math.floor(extra) ? 1 : 0) + (state.wave >= 8 && Math.random() < Math.min(0.6, (state.wave - 7) * 0.03) ? 1 : 0);
      for (let i = 0; i < Math.min(copies, enemyRoom(state)); i++) state.enemies.push(spawnEnemy(state, type));
    }
  }
  if (state.wave !== state.eventWave) {
    state.eventWave = state.wave;
    const w = state.wave;
    if (m.ringWaves.includes(w)) spawnRing(state, m.ring, 24 + w);
    if (m.swarmWaves.includes(w)) {
      const total = Math.min(70, 26 + w * 2); const dirA = Math.random() * Math.PI * 2;
      for (let g = 0; g < 3; g++) state.pendingSwarms = [...(state.pendingSwarms || []), { at: state.time + g * 2.2, a: dirA + (g - 1) * 0.9, n: Math.round(total / 3) }];
      state.eventBanner = { text: 'swarm', t: 3 };
      playShoot('boss_roar');
    }
    const mi = m.miniWaves.indexOf(w), slot = mi + m.firstMini;
    if (mi >= 0) spawnMini(state, m.minis[slot], m.sector === undefined ? undefined : SECTOR_MINI_HP[slot] * (1 + (w - 1) * 0.12) * power);
  }
  if (m.sector !== undefined) updateOpening(state, m.minis[0], SECTOR_MINI_HP[0] * power);
  arriveSwarms(state, m.swarm);
  if (state.eventBanner) { state.eventBanner.t -= gameDt; if (state.eventBanner.t <= 0) state.eventBanner = null; }
}

/** Movimento della nave (tastiera o tocco/pilota automatico), rigenerazione e camera. */
function updatePlayerMovement(state: GameState, gameDt: number): void {
  const { player, keys } = state; let mx = 0, my = 0;
  if (keys.has('w') || keys.has('arrowup')) my -= 1;
  if (keys.has('s') || keys.has('arrowdown')) my += 1;
  if (keys.has('a') || keys.has('arrowleft')) mx -= 1;
  if (keys.has('d') || keys.has('arrowright')) mx += 1;
  const td = state.touchDir;
  const tdLen = td ? Math.hypot(td.x, td.y) : 0;
  if (td && tdLen > 0.15) { const k = Math.min(1, tdLen) / tdLen; player.vel.x = td.x * k * player.speed; player.vel.y = td.y * k * player.speed; }
  else if (mx !== 0 || my !== 0) { const moveDir = normalize({ x: mx, y: my }); player.vel.x = moveDir.x * player.speed; player.vel.y = moveDir.y * player.speed; }
  else { player.vel.x *= 0.85; player.vel.y *= 0.85; }
  player.pos.x += player.vel.x * gameDt; player.pos.y += player.vel.y * gameDt;
  player.invincibleTimer = Math.max(0, player.invincibleTimer - gameDt);
  player.shootFlash = Math.max(0, player.shootFlash - gameDt * 5);
  if (player.regenPerSecond > 0 && player.hp < player.maxHp) player.hp = Math.min(player.maxHp, player.hp + player.regenPerSecond * gameDt);
  state.camera.x = player.pos.x; state.camera.y = player.pos.y;
}

/** Movimento e attacchi dei nemici, danno da contatto al giocatore. */
function updateEnemies(state: GameState, gameDt: number): void {
  const { player } = state;
  for (const enemy of state.enemies) {
    if (enemy.freezeTimer && enemy.freezeTimer > 0) { enemy.freezeTimer -= gameDt; if (enemy.freezeTimer <= 0) { enemy.freezeTimer = 0; enemy.speed = enemy.baseSpeed || enemy.speed; } }
    if (enemy.slowTimer && enemy.slowTimer > 0) { enemy.slowTimer -= gameDt; if (enemy.slowTimer <= 0) { enemy.slowTimer = 0; if (!(enemy.freezeTimer && enemy.freezeTimer > 0) && enemy.baseSpeed) enemy.speed = enemy.baseSpeed; } }
    // stasi (oggetto raccolto): i nemici normali restano congelati e innocui; boss e mini boss resistono
    if ((state.stasisTimer || 0) > 0 && !enemy.isBoss && !enemy.isMini) { enemy.vel.x = 0; enemy.vel.y = 0; solidify(enemy); continue; }
    const toPlayer = normalize({ x: player.pos.x - enemy.pos.x, y: player.pos.y - enemy.pos.y });
    switch (enemy.pattern) {
      case 'chase': if (steerEnemy(state, enemy, gameDt, toPlayer)) break; enemy.vel.x = toPlayer.x * enemy.speed; enemy.vel.y = toPlayer.y * enemy.speed; break;
      case 'kamikaze': if (steerEnemy(state, enemy, gameDt, toPlayer)) break; enemy.vel.x = toPlayer.x * enemy.speed * 1.5; enemy.vel.y = toPlayer.y * enemy.speed * 1.5; break;
      case 'parasite': if (steerEnemy(state, enemy, gameDt, toPlayer)) break; enemy.vel.x = toPlayer.x * enemy.speed; enemy.vel.y = toPlayer.y * enemy.speed; break;
      case 'shoot': { 
        const d = dist(player.pos, enemy.pos); 
        if (d > 200) { enemy.vel.x = toPlayer.x * enemy.speed; enemy.vel.y = toPlayer.y * enemy.speed; } 
        else if (isChristmasType(enemy.type)) { enemy.vel.x *= 0.9; enemy.vel.y *= 0.9; }
        else { const side = enemy.id.charCodeAt(enemy.id.length - 1) % 2 ? 1 : -1; enemy.vel.x = -toPlayer.y * enemy.speed * 0.6 * side; enemy.vel.y = toPlayer.x * enemy.speed * 0.6 * side; } // a tiro: gira intorno invece di restare fermo
        if (!state.bossActive) {
          enemy.shootTimer = (enemy.shootTimer || 0) + gameDt; 
          if (enemy.shootTimer >= (enemy.shootInterval || 2)) { 
            enemy.shootTimer = 0; 
            const a = angle(enemy.pos, player.pos); 
            state.projectiles.push({ id: genId(), pos: { ...enemy.pos }, vel: { x: Math.cos(a) * 250, y: Math.sin(a) * 250 }, radius: 5, hp: 1, maxHp: 1, damage: enemy.damage, fromPlayer: false, lifetime: 3, maxLifetime: 3, type: 'enemy_bullet', color: enemy.type === 'xmas_elf_fighter' ? '#5dff8a' : '#ff4444', trail: [] }); 
          }
        }
        break; 
      }
      case 'swarm': enemy.vel.x = toPlayer.x * enemy.speed + (Math.random() - 0.5) * 50; enemy.vel.y = toPlayer.y * enemy.speed + (Math.random() - 0.5) * 50; break;
      case 'boss': {
        enemy.phaseTimer = (enemy.phaseTimer || 0) + gameDt;
        // Fatica: dopo 100 s di scontro il boss perde da solo lo 0,3% della vita al secondo,
        // cosi' nessuno scontro dura all'infinito (prima un boss poteva richiedere 10 minuti)
        if (enemy.isBoss) {
          enemy.fightTime = (enemy.fightTime || 0) + gameDt;
          if (enemy.fightTime > BOSS_FATIGUE_AFTER) {
            if (!enemy.fatigueAnnounced) { enemy.fatigueAnnounced = true; state.eventBanner = { text: 'boss_weak', t: 3 }; }
            enemy.hp -= enemy.maxHp * BOSS_FATIGUE_RATE * gameDt;
          }
        }
        updateBoss(state, enemy, gameDt, toPlayer);
        // Boss Rush: senza nemici normali non si guadagnava esperienza (si restava a livello 1 con una sola arma).
        // Ora il boss perde cristalli di esperienza ogni 5% di salute persa.
        if (state.gameMode === 'boss_rush') {
          if (enemy.expDropHp === undefined) enemy.expDropHp = enemy.maxHp;
          while (enemy.hp > 0 && enemy.hp <= enemy.expDropHp - enemy.maxHp * 0.05) {
            enemy.expDropHp -= enemy.maxHp * 0.05;
            const a = Math.random() * Math.PI * 2;
            spawnExpOrb(state, { x: enemy.pos.x + Math.cos(a) * (enemy.radius + 20), y: enemy.pos.y + Math.sin(a) * (enemy.radius + 20) }, 10 + 4 * state.bossRushIndex);
          }
        }
        break; 
      }
    }
    if (enemy.push) {
      enemy.pos.x += enemy.push.x * gameDt; enemy.pos.y += enemy.push.y * gameDt;
      const k = Math.exp(-5 * gameDt); enemy.push.x *= k; enemy.push.y *= k;
      if (Math.abs(enemy.push.x) + Math.abs(enemy.push.y) < 4) enemy.push = undefined;
    }
    enemy.pos.x += enemy.vel.x * gameDt; enemy.pos.y += enemy.vel.y * gameDt; enemy.vel.x *= 0.95; enemy.vel.y *= 0.95;
    // un nemico gia' distrutto in questo frame (da satelliti, spade, scudo...) non fa piu' danno da contatto
    if (player.invincibleTimer <= 0 && enemy.hp > 0 && !(enemy as { __intangible?: boolean }).__intangible) {
      const d = dist(player.pos, enemy.pos);
      if (d < player.radius + enemy.radius) {
        if (player.shieldHits > 0) { player.shieldHits--; player.invincibleTimer = 0.5; shieldPulse(state); } else { const enemyDmg = Math.max(1, enemy.damage - player.armor); player.hp -= enemyDmg; player.invincibleTimer = 0.5; state.screenShake = 0.2; }
        spawnParticles(state, player.pos, '#ff0000', 3); playShoot('hit');
        const laserSwordsAbility = player.abilities.find(a => a.type === 'laser_swords');
        if (laserSwordsAbility && enemy.hp > 0) {
          const counterDamage = laserSwordsAbility.damage * player.weaponPower;
          enemy.hp -= counterDamage;
          spawnDamageNumber(state, enemy.pos, counterDamage, '#00ff00', false, 'laser_swords');
          spawnParticles(state, enemy.pos, '#00ff00', 5);
          playShoot('laser_swords');
          if (enemy.hp <= 0) { spawnParticles(state, enemy.pos, enemy.color, 6); }
        }
        if (player.hp <= 0 && player.hasRevive) { player.hp = player.maxHp * 0.5; player.hasRevive = false; player.dustReviveUsed = true; player.invincibleTimer = 2; spawnParticles(state, player.pos, '#ffffff', 12); state.screenShake = 0.5; }
        if (enemy.pattern === 'kamikaze' || enemy.pattern === 'parasite') { enemy.hp = 0; spawnParticles(state, enemy.pos, enemy.color, 6); }
      }
    }
  }
}

/** Scintille nel punto in cui il colpo tocca il nemico (nessuna per i colpi senza danno, come la saetta della Tempesta Ionica). */
function hitFx(state: GameState, proj: Projectile, enemy: Enemy, isCrit: boolean): void {
  if (proj.damage <= 0) return;
  const d = dist(enemy.pos, proj.pos) || 1, k = Math.min(1, enemy.radius * 0.8 / d);
  addFx(state, isCrit ? 'crit' : 'hit', enemy.pos.x + (proj.pos.x - enemy.pos.x) * k, enemy.pos.y + (proj.pos.y - enemy.pos.y) * k, {
    color: proj.color, size: isCrit ? 16 : 8 + Math.min(proj.radius, 14) * 0.5, angle: Math.atan2(proj.vel.y, proj.vel.x) + Math.PI,
  });
}

/** La sfera ionica esplode: rallenta per un po' i nemici normali intorno (il danno ad area e' gia' nel proiettile). */
function ionBurst(state: GameState, proj: Projectile): void {
  addFx(state, 'ring', proj.pos.x, proj.pos.y, { color: proj.color, size: proj.aoeRadius || 60, dur: 0.3 });
  for (const e of state.enemies) {
    if (e.isBoss || e.isMini || e.hp <= 0 || (e.freezeTimer || 0) > 0 || dist(proj.pos, e.pos) > (proj.aoeRadius || 60)) continue;
    if (!((e.slowTimer || 0) > 0)) { e.baseSpeed = e.speed; e.speed *= 0.6; }
    e.slowTimer = 1.4;
  }
}

/** Il Frammento di Asteroide rimbalza sul nemico colpito, verso quello piu' vicino non ancora toccato (se c'e'). */
function bounceFragment(state: GameState, proj: Projectile, hit: Enemy): void {
  let next: Enemy | null = null, best = 320;
  for (const e of state.enemies) { if (e.hp <= 0 || proj.hitIds!.includes(e.id)) continue; const d = dist(proj.pos, e.pos); if (d < best) { best = d; next = e; } }
  const speed = Math.hypot(proj.vel.x, proj.vel.y), n = normalize({ x: proj.pos.x - hit.pos.x, y: proj.pos.y - hit.pos.y });
  let dir = next ? normalize({ x: next.pos.x - proj.pos.x, y: next.pos.y - proj.pos.y }) : n;
  if (!next) { const v = normalize(proj.vel), k = v.x * n.x + v.y * n.y; if (k < 0) dir = { x: v.x - 2 * k * n.x, y: v.y - 2 * k * n.y }; }
  proj.vel.x = dir.x * speed; proj.vel.y = dir.y * speed;
}

/** Movimento dei proiettili e collisioni con nemici e giocatore (usa enemyGrid, gia' costruita). */
function updateProjectiles(state: GameState, gameDt: number): void {
  const { player } = state;
  for (const proj of state.projectiles) {
    if (proj.fx && !proj.fromPlayer) updateXmasProjectile(state, proj, gameDt);
    if (proj.homing && proj.fromPlayer) { const target = getNearestEnemy(state, proj.pos, 500); if (target) { const targetAngle = angle(proj.pos, target.pos); const currentAngle = Math.atan2(proj.vel.y, proj.vel.x); const diff = targetAngle - currentAngle; const turn = Math.atan2(Math.sin(diff), Math.cos(diff)) * 3 * gameDt; const newAngle = currentAngle + turn; const speed = Math.sqrt(proj.vel.x * proj.vel.x + proj.vel.y * proj.vel.y); proj.vel.x = Math.cos(newAngle) * speed; proj.vel.y = Math.sin(newAngle) * speed; } }
    if (proj.type === 'boomerang_proj' && proj.fromPlayer) { const timeElapsed = proj.maxLifetime - proj.lifetime; if (timeElapsed > 1.0) { if (!proj.returning) { proj.returning = true; proj.hitIds = []; } const toP = normalize({ x: player.pos.x - proj.pos.x, y: player.pos.y - proj.pos.y }); const currentSpeed = Math.sqrt(proj.vel.x * proj.vel.x + proj.vel.y * proj.vel.y); proj.vel.x = toP.x * currentSpeed; proj.vel.y = toP.y * currentSpeed; } }
    proj.pos.x += proj.vel.x * gameDt; proj.pos.y += proj.vel.y * gameDt; proj.lifetime -= gameDt;
    if (proj.trail) { proj.trail.push({ ...proj.pos }); if (proj.trail.length > 10) proj.trail.shift(); }
    if (proj.type === 'flame_puff') { proj.radius += 46 * gameDt; proj.vel.x *= 1 - 1.6 * gameDt; proj.vel.y *= 1 - 1.6 * gameDt; }
    if (proj.type === 'arc_slash') { proj.radius += 30 * gameDt; }
    if (proj.type === 'void_lance' && proj.fromPlayer && proj.lifetime <= 0 && proj.aoeRadius) {
      state.nebulaPools.push({ id: genId(), pos: { x: proj.pos.x, y: proj.pos.y }, radius: proj.aoeRadius, damage: proj.damage * 0.65, color: proj.color, lifetime: 0, maxLifetime: proj.duration || 1.4, source: 'void_lance', kind: 'rift', pull: 90 });
      spawnParticles(state, proj.pos, proj.color, 8); proj.aoeRadius = 0;
    }
    if (proj.type === 'meteor_proj' && proj.lifetime <= 0.5 && proj.vel.y > 0) { for (const enemy of state.enemies) { const d = dist(proj.pos, enemy.pos); if (d < (proj.aoeRadius || 60)) { enemy.hp -= proj.damage; spawnDamageNumber(state, enemy.pos, proj.damage, proj.color, false, 'meteor'); spawnParticles(state, enemy.pos, proj.color, 3); } } spawnParticles(state, proj.pos, proj.color, 10); addFx(state, 'impact', proj.pos.x, proj.pos.y, { color: '#ff8a3d', size: proj.aoeRadius || 60 }); state.screenShake = 0.3; proj.lifetime = 0; }
    if (proj.type === 'antimatter_bomb_proj' && proj.lifetime <= 0) {
      state.nebulaPools.push({ id: genId(), pos: { x: proj.pos.x, y: proj.pos.y }, radius: proj.aoeRadius || 100, damage: proj.damage, color: proj.color, lifetime: 0, maxLifetime: proj.duration || 5 });
      spawnParticles(state, proj.pos, proj.color, 12); state.screenShake = 0.4;
    }
    if (proj.type === 'antimatter_explosion') { proj.radius += 300 * gameDt; for (const enemy of state.enemies) { const d = dist(proj.pos, enemy.pos); if (d < proj.radius && d > proj.radius - 30) { enemy.hp -= proj.damage; spawnDamageNumber(state, enemy.pos, proj.damage, proj.color, false, 'antimatter_bomb'); spawnParticles(state, enemy.pos, proj.color, 3); } } }
    if (proj.type === 'cryo_beam') { for (const enemy of state.enemies) { if (dist(proj.pos, enemy.pos) < (proj.aoeRadius || 50)) { if (!(enemy.freezeTimer && enemy.freezeTimer > 0) && !(enemy.slowTimer && enemy.slowTimer > 0)) enemy.baseSpeed = enemy.speed; enemy.freezeTimer = proj.duration || 5; enemy.slowTimer = 0; enemy.speed = 0; spawnParticles(state, enemy.pos, '#00ffff', 2); } } }
    // i nemici gia' distrutti in questo frame non assorbono piu' colpi (prima consumavano proiettili e perforazioni)
    if (proj.fromPlayer) { for (const enemy of enemyGrid.query(proj.pos, proj.radius, gridHits)) { if (enemy.hp <= 0 || (enemy as { __intangible?: boolean }).__intangible) continue; if (proj.piercing && proj.piercing > 0 && proj.hitIds && proj.hitIds.includes(enemy.id)) continue; const d = dist(proj.pos, enemy.pos); if (d < proj.radius + enemy.radius) { 
      // Boomerang contro boss: danno normale e non torna indietro
      if (proj.type === 'boomerang_proj' && enemy.isBoss) {
        const finalDamage = proj.damage / 1.5; // Danno normale (rimuovi il bonus 1.5x)
        const isCrit = Math.random() * 100 < player.critChance;
        const actualDamage = isCrit ? finalDamage * (player.critDamage / 100) : finalDamage;
        enemy.hp -= actualDamage;
        spawnDamageNumber(state, enemy.pos, actualDamage, proj.color, isCrit, 'neutronium_boomerang');
        spawnParticles(state, proj.pos, proj.color, 1);
        addFx(state, isCrit ? 'crit' : 'hit', proj.pos.x, proj.pos.y, { color: proj.color, size: 14 });
        proj.lifetime = 0; // Il boomerang viene distrutto
        break;
      }
      
      const guard = frontGuard(enemy, proj.vel.x, proj.vel.y);
      if (guard < 1) addFx(state, 'block', enemy.pos.x, enemy.pos.y, { color: '#ffb08a', size: enemy.radius * 1.5, angle: enemy.mv!.a });
      let finalDamage = proj.damage * guard; const isCrit = Math.random() * 100 < player.critChance; if (isCrit) { finalDamage *= player.critDamage / 100; spawnParticles(state, enemy.pos, '#ffff00', 2); } enemy.hp -= finalDamage; hitFx(state, proj, enemy, isCrit); if (!enemy.isBoss && !enemy.isMini && enemy.pattern !== 'swarm' && !((state.stasisTimer || 0) > 0) && !((enemy.freezeTimer || 0) > 0)) { const ksp = Math.hypot(proj.vel.x, proj.vel.y) || 1; enemy.pos.x += proj.vel.x / ksp * KNOCKBACK; enemy.pos.y += proj.vel.y / ksp * KNOCKBACK; } const abilityType = getAbilityTypeFromProjectile(proj.type); spawnDamageNumber(state, enemy.pos, finalDamage, proj.color, isCrit, abilityType); spawnParticles(state, proj.pos, proj.color, 1); if (proj.aoeRadius) { for (const e of state.enemies) { if (dist(proj.pos, e.pos) < proj.aoeRadius && e !== enemy) { let aoeDmg = proj.damage * 0.5; if (isCrit) aoeDmg *= player.critDamage / 100; e.hp -= aoeDmg; spawnDamageNumber(state, e.pos, aoeDmg, proj.color, isCrit, abilityType); } } spawnParticles(state, proj.pos, proj.color, 4); }
    if (proj.type === 'ion_shot') ionBurst(state, proj);
    if (proj.type === 'prism_ray') {
      // il raggio si scompone in schegge arcobaleno che proseguono a ventaglio
      const shards = proj.aoeRadius || 3; const base = Math.atan2(proj.vel.y, proj.vel.x); const spd = Math.hypot(proj.vel.x, proj.vel.y) * 0.8;
      const hues = ['#ff4d6d', '#ffa94d', '#ffe66d', '#69f0ae', '#4dabff', '#b388ff'];
      for (let s = 0; s < shards; s++) { const off = (s - (shards - 1) / 2) * (1.1 / Math.max(1, shards - 1)); state.projectiles.push({ id: genId(), pos: { ...proj.pos }, vel: { x: Math.cos(base + off) * spd, y: Math.sin(base + off) * spd }, radius: proj.evolved ? 7 : 5, hp: 1, maxHp: 1, damage: proj.damage * 0.6, fromPlayer: true, lifetime: 0.6, maxLifetime: 0.6, type: 'prism_shard', piercing: proj.evolved ? 3 : 1, hitIds: [enemy.id], color: hues[s % hues.length], trail: [] }); }
      spawnParticles(state, proj.pos, '#ffffff', 6); playShoot('prism_split');
    }
    if (proj.type === 'quantum_bounce_proj' && proj.bouncesLeft && proj.bouncesLeft > 0) {
      proj.bouncesLeft--; proj.lastHitEnemy = enemy.id;
      let nextTarget: Enemy | null = null; let minDist2 = Infinity;
      for (const e of state.enemies) { if (e.id === enemy.id || e.hp <= 0) continue; const distToEnemy = dist(proj.pos, e.pos); if (distToEnemy < minDist2 && distToEnemy < 500) { minDist2 = distToEnemy; nextTarget = e; } }
      if (nextTarget) { const newAngle = angle(proj.pos, nextTarget.pos); const speed = Math.hypot(proj.vel.x, proj.vel.y); proj.vel.x = Math.cos(newAngle) * speed; proj.vel.y = Math.sin(newAngle) * speed; spawnParticles(state, proj.pos, proj.color, 8); playShoot('quantum_bounce'); } else { proj.lifetime = 0; }
    } else if (proj.piercing && proj.piercing > 0) { proj.piercing--; (proj.hitIds || (proj.hitIds = [])).push(enemy.id); if (proj.type === 'asteroid_frag') bounceFragment(state, proj, enemy); } else { proj.lifetime = 0; }
    break; } } }
    if (!proj.fromPlayer && player.invincibleTimer <= 0) { const d = dist(proj.pos, player.pos); if (d < proj.radius + player.radius) { if (player.shieldHits > 0) { player.shieldHits--; proj.lifetime = 0; shieldPulse(state); } else { const projDmg = Math.max(1, proj.damage - player.armor); player.hp -= projDmg; player.invincibleTimer = 0.3; proj.lifetime = 0; spawnParticles(state, player.pos, '#ff0000', 2); if (player.hp <= 0 && player.hasRevive) { player.hp = player.maxHp * 0.5; player.hasRevive = false; player.dustReviveUsed = true; player.invincibleTimer = 2; spawnParticles(state, player.pos, '#ffffff', 12); } } } }
  }
}

/** Secondi tra la morte dell'ultimo boss e la schermata di vittoria. */
const ENDING_TIME = 2.7;

/** Il boss che, sconfitto, fa vincere la partita (Orrore Cosmico, l'ottavo della Boss Rush, Babbo Natale). */
function isFinalBoss(state: GameState, e: Enemy): boolean {
  if (state.gameMode === 'boss_rush') return state.bossRushIndex + 1 >= BOSS_ORDER.length;
  return (state.gameMode === 'normal' && e.type === 'boss_cosmic_horror') || (state.gameMode === 'christmas' && e.type === 'boss_santa') || (state.gameMode === 'sectors' && (state.bossSpawnCount || 0) >= 3);
}

/** Dopo l'ultimo boss: la nave e' al sicuro, l'onda dell'esplosione spazza via i nemici rimasti, poi la partita finisce. */
function updateEnding(state: GameState, dt: number): void {
  const p = state.player; p.hp = Math.max(1, p.hp); p.invincibleTimer = Math.max(p.invincibleTimer, 1.5);
  state.endTimer! -= dt;
  const blast = state.fx?.find(f => f.kind === 'bossdeath');
  if (blast && blast.t > blast.dur * 0.46) {
    const r = (blast.t - blast.dur * 0.46) * 900;
    for (const e of state.enemies) if (Math.hypot(e.pos.x - blast.x, e.pos.y - blast.y) < r) e.hp = 0;
  }
  if (state.endTimer! <= 0) state.gameOver = true;
}

/** Esplosione di un nemico: grande per i mini boss, con il corpo che va in pezzi per i boss. */
function deathFx(state: GameState, e: Enemy): void {
  const o = { color: burstColor(e.type, e.color), matter: matterOf(e.type), size: e.radius * 1.15, angle: (e.pos.x + e.pos.y) % 6.28 };
  if (e.isBoss) addFx(state, 'bossdeath', e.pos.x, e.pos.y, { ...o, size: e.radius, enemyType: e.type });
  else if (e.isMini) { addFx(state, 'burst', e.pos.x, e.pos.y, { ...o, size: e.radius * 1.8, dur: 0.8 }); addFx(state, 'ring', e.pos.x, e.pos.y, { ...o, size: e.radius * 5, dur: 0.6 }); }
  else addFx(state, 'burst', e.pos.x, e.pos.y, o);
}

export function updateGame(state: GameState, dt: number): void {
  // durante l'offerta "rinasci" il gioco resta fermo (lo fa gia' l'interfaccia: qui per sicurezza)
  if (state.gameOver || state.paused || state.levelUpPending || state.chestPending || state.revivePending) return;
  // Il timer del gioco accumula il tempo REALE (non influenzato dal speed multiplier)
  state.time += dt;
  // Applica speed multiplier per il gameplay
  // Rallentatore breve quando esplode un boss
  if (state.slowMo) state.slowMo = Math.max(0, state.slowMo - dt);
  const gameDt = dt * state.speedMultiplier * (state.slowMo ? 0.35 : 1);
  // Il timer speed boost viene gestito in App.tsx in tempo reale (non influenzato dal speed multiplier)
  state.waveTimer += gameDt; state.screenShake = Math.max(0, state.screenShake - gameDt);
  
  // Aggiorna statistiche per partita singola
  state.currentPlayTime = (state.currentPlayTime || 0) + dt;
  state.currentLevel = state.player.level;
  state.currentWave = state.wave;
  state.currentScore = state.score;
  if (state.bossNameTimer > 0) state.bossNameTimer -= gameDt;
  // Calcola la durata dell'ondata in base al speed multiplier
  state.wave = Math.floor(state.waveTimer / 30) + 1;
  
  const { player } = state;
  const hpBefore = player.hp;
  if (state.endTimer === undefined) updateSpawns(state, gameDt); else updateEnding(state, dt);
  updatePlayerMovement(state, gameDt);
  processAbilities(state, gameDt);
  updateProbes(state, gameDt);
  updateEnemies(state, gameDt);
  updateBossHazards(state, gameDt);
  enemyGrid.build(state.enemies);
  separateEnemies(state, enemyGrid, gameDt);
  updateProjectiles(state, gameDt);
  updateScenery(state, gameDt);
  for (const p of state.particles) { p.pos.x += p.vel.x * gameDt; p.pos.y += p.vel.y * gameDt; p.vel.x *= 0.95; p.vel.y *= 0.95; p.life -= gameDt; }
  updateFx(state, gameDt);
  for (const dmgNum of state.damageNumbers) { dmgNum.lifetime -= gameDt; dmgNum.pos.y -= 30 * gameDt; }
  keepWhere(state.damageNumbers, d => d.lifetime > 0);
  for (const orb of state.expOrbs) { const d = dist(player.pos, orb.pos); if (d < player.magnetRange) orb.magnetized = true; if (orb.magnetized) { const dir = normalize({ x: player.pos.x - orb.pos.x, y: player.pos.y - orb.pos.y }); /* prima, oltre il raggio del magnete la velocita' diventava negativa e i cristalli volavano via */ const speed = Math.max(450 + Math.max(0, player.magnetRange - d) * 3, d * 1.6); const step = Math.min(d, speed * gameDt); orb.pos.x += dir.x * step; orb.pos.y += dir.y * step; } if (dist(player.pos, orb.pos) < player.radius + orb.radius + 2) { state.score += orb.value; const expGained = Math.floor(orb.value * (1 + player.expBonus)); player.exp += expGained; orb.value = 0; } }
  // Spade laser: ogni nemico subisce al massimo un colpo per frame anche se tocca piu' spade
  // (prima con 5 spade il danno sullo stesso nemico si moltiplicava per 5: arma troppo forte)
  if (state.laserSwords.length > 0) {
    const swordTips = state.laserSwords.map(sword => ({ x: player.pos.x + Math.cos(sword.angle) * sword.distance, y: player.pos.y + Math.sin(sword.angle) * sword.distance, sword }));
    for (const enemy of state.enemies) {
      const tip = swordTips.find(tp => dist(tp, enemy.pos) < tp.sword.length + enemy.radius);
      if (tip) { enemy.hp -= tip.sword.damage * gameDt; spawnDamageNumber(state, enemy.pos, tip.sword.damage * gameDt, tip.sword.color, false, 'laser_swords'); spawnParticles(state, enemy.pos, tip.sword.color, 1); }
    }
  }
  updatePickups(state, gameDt, upgradeAbility, () => applyPassiveAbilities(player), playShoot);
  updateCrates(state, gameDt, playShoot);
  // colpo subito in questo frame: bordo rosso, piu' intenso se il colpo e' grosso
  const lost = (hpBefore - player.hp) / Math.max(1, player.maxHp);
  state.hurt = Math.max(0, (state.hurt || 0) - dt * 1.9);
  if (lost > 0) state.hurt = Math.max(state.hurt, Math.min(1, 0.5 + lost * 3));
  if (state.stasisTimer) state.stasisTimer = Math.max(0, state.stasisTimer - gameDt);
  if (state.bombFlash) state.bombFlash = Math.max(0, state.bombFlash - gameDt * 2.2);
  if (player.exp >= player.expToNext && !state.levelUpPending && state.endTimer === undefined) {
    if (player.level < 100) { 
      player.exp -= player.expToNext; 
      player.level++; 
      player.expToNext = expForLevel(player.level);
      
      playShoot('levelup');
    }
    else { player.points += Math.floor(player.exp / 10); player.exp = 0; }
    applyPassiveAbilities(player);
    state.levelUpPending = true; state.levelUpChoices = generateLevelUpChoices(state);
  }
  state.enemies = state.enemies.filter(e => {
    if (e.hp <= 0) {
      spawnParticles(state, e.pos, e.color, 4); deathFx(state, e); spawnExpOrb(state, e.pos, e.expValue); state.kills++; state.currentKills = (state.currentKills || 0) + 1; playShoot('explosion');
      let coinsReward = e.isBoss ? 75 : e.type === 'guardian' ? 15 : e.type.includes('asteroid') ? 2 : 2;
      { const rawCoins = coinsReward * (1 + Math.max(0, state.wave - 1) * 0.05) * (1 + player.luckBonus + player.coinBonus); const whole = Math.floor(rawCoins); coinsReward = whole + (Math.random() < rawCoins - whole ? 1 : 0); }
      state.coinsEarned += coinsReward;
      if (e.isBoss) { 
        state.diamondsEarned += 3; 
        state.bossActive = false; state.slowMo = 0.5;
        state.bossesDefeated = (state.bossesDefeated || 0) + 1;
        clearBossHazards(state, e.id);
        // ricompense del boss: scrigno del tesoro, un cuore e un "rigenera" in piu'
        const final = isFinalBoss(state, e);
        if (!final) { spawnPickup(state, e.pos, 'chest'); spawnPickup(state, { x: e.pos.x + 60, y: e.pos.y }, 'heart'); }
        state.rerolls = (state.rerolls || 0) + 1;
        state.screenShake = 0.8; 
        spawnParticles(state, e.pos, '#ffff00', 20); 
        
        // Modalità Boss Rush: incrementa l'indice del boss
        if (state.gameMode === 'boss_rush') {
          state.bossRushIndex++;
          state.score += 5000; // Bonus punti per ogni boss sconfitto
        }
        
        // Ultimo boss: la vittoria e' decisa subito, la schermata finale arriva dopo l'esplosione
        if (final) { clearBossHazards(state); state.victory = true; state.endTimer = ENDING_TIME; state.score += 10000; }
        
        // Assorbi tutta l'EXP presente sul campo quando muore un boss
        let totalExpFromOrbs = 0;
        for (const orb of state.expOrbs) {
          totalExpFromOrbs += orb.value;
        }
        if (totalExpFromOrbs > 0) {
          const expGained = Math.floor(totalExpFromOrbs * (1 + player.expBonus));
          player.exp += expGained;
          state.score += totalExpFromOrbs;
          spawnParticles(state, player.pos, '#00ffcc', 15);
        }
        state.expOrbs = []; // Svuota tutti gli orbs
        
        // Spawn 5 nuovi orbs per il boss
        for (let i = 0; i < 5; i++) spawnExpOrb(state, { x: e.pos.x + (Math.random() - 0.5) * 100, y: e.pos.y + (Math.random() - 0.5) * 100 }, 20); 
      }
      else if (e.isMini) {
        clearBossHazards(state, e.id, true);
        state.coinsEarned += 20 + state.wave * 2; state.diamondsEarned += 1;
        for (let i = 0; i < 4; i++) spawnExpOrb(state, { x: e.pos.x + (Math.random() - 0.5) * 80, y: e.pos.y + (Math.random() - 0.5) * 80 }, 6 + Math.floor(state.wave / 2));
        if (state.endTimer === undefined) spawnPickup(state, e.pos, 'chest'); // anche i mini boss lasciano uno scrigno (evoluzioni)
        spawnPickup(state, { x: e.pos.x + 50, y: e.pos.y }, (state.openingStep && state.wave <= 3) || Math.random() < 0.5 ? 'heart' : 'magnet'); // il primo lascia sempre un cuore: e' il momento in cui si e' piu' deboli
        state.screenShake = Math.max(state.screenShake, 0.4); spawnParticles(state, e.pos, e.color, 16);
      }
      else if (e.type === 'guardian' && Math.random() < 0.3) state.diamondsEarned += 1;
      if (!e.isBoss && !e.isMini) rollEnemyDrop(state, e.pos);
      return false;
    }
    return true;
  });
  // pulizia sul posto: niente array nuovi a ogni frame (meno lavoro per il garbage collector, meno scatti)
  keepWhere(state.projectiles, p => p.lifetime > 0);
  keepWhere(state.particles, p => p.life > 0);
  keepWhere(state.expOrbs, o => o.value > 0);
  if (state.expOrbs.length > 50) {
    const mergeDistance = 40;
    const cellSize = mergeDistance;
    // chiavi numeriche e array tipizzati: prima chiavi di testo e split() a ogni frame (la parte piu' lenta dell'aggiornamento)
    const orbs = state.expOrbs;
    const grid = new Map<number, { cx: number; cy: number; idx: number[] }>();
    const cellKey = (cx: number, cy: number) => ((cx & 0xffff) << 16) | (cy & 0xffff);
    for (let i = 0; i < orbs.length; i++) {
      const cx = Math.floor(orbs[i].pos.x / cellSize), cy = Math.floor(orbs[i].pos.y / cellSize);
      const k = cellKey(cx, cy);
      const cell = grid.get(k);
      if (cell) cell.idx.push(i); else grid.set(k, { cx, cy, idx: [i] });
    }
    const mergedOrbs: typeof state.expOrbs = [];
    const processed = new Uint8Array(orbs.length);
    for (const cell of grid.values()) {
      for (const i of cell.idx) {
        if (processed[i]) continue;
        const currentOrb = orbs[i]; // l'array vecchio viene scartato: si puo' modificare il cristallo invece di copiarlo
        processed[i] = 1;
        for (let dx = -1; dx <= 1; dx++) {
          for (let dy = -1; dy <= 1; dy++) {
            const neighbor = grid.get(cellKey(cell.cx + dx, cell.cy + dy));
            if (!neighbor || neighbor.cx !== cell.cx + dx || neighbor.cy !== cell.cy + dy) continue;
            for (const j of neighbor.idx) {
              if (processed[j] || j <= i) continue;
              const otherOrb = orbs[j];
              const ox = currentOrb.pos.x - otherOrb.pos.x, oy = currentOrb.pos.y - otherOrb.pos.y;
              if (ox * ox + oy * oy < mergeDistance * mergeDistance) {
                currentOrb.value += otherOrb.value;
                currentOrb.radius = Math.min(Math.sqrt(currentOrb.value) * 2, 15);
                currentOrb.pos.x = (currentOrb.pos.x + otherOrb.pos.x) / 2;
                currentOrb.pos.y = (currentOrb.pos.y + otherOrb.pos.y) / 2;
                processed[j] = 1;
              }
            }
          }
        }
        mergedOrbs.push(currentOrb);
      }
    }
    state.expOrbs = mergedOrbs;
  }
  // Limite di mostri: i nemici vivi non vengono MAI tolti (prima sparivano a decine all'improvviso);
  // quando si e' al limite semplicemente non ne arrivano di nuovi (vedi enemyRoom)
  if (state.projectiles.length > 200) state.projectiles.splice(0, state.projectiles.length - 200);
  if (state.particles.length > 150) state.particles.splice(0, state.particles.length - 150);
  // troppi cristalli a terra: i piu' vecchi si fondono con altri (prima venivano cancellati e l'esperienza andava persa)
  while (state.expOrbs.length > 80) { const o = state.expOrbs.shift()!; const t = state.expOrbs[Math.floor(Math.random() * state.expOrbs.length)]; t.value += o.value; t.radius = Math.min(4 + t.value, 12); if (o.magnetized) t.magnetized = true; }
  if (state.damageNumbers.length > 30) state.damageNumbers.splice(0, state.damageNumbers.length - 30);
  if (state.nebulaPools.length > 24) state.nebulaPools.splice(0, state.nebulaPools.length - 24);
  if (state.stormHitboxes.length > 20) state.stormHitboxes.splice(0, state.stormHitboxes.length - 20);
  if (state.gravityWaves.length > 5) state.gravityWaves.splice(0, state.gravityWaves.length - 5);
  if (state.drones.length > 15) state.drones.splice(0, state.drones.length - 15);
  if (state.endTimer !== undefined) player.hp = Math.max(1, player.hp);
  else if (player.hp <= 0) {
    if (!state.reviveUsed) { state.revivePending = true; player.hp = 0; }
    else { state.gameOver = true; }
  }
}

/**
 * Esperienza per passare al livello successivo. Tra il 3 e il 25 ne serve di piu' della curva di base: nei minuti 1-3
 * si saliva di livello ogni 8 secondi e la scelta interrompeva di continuo la partita. Dal 26 in poi e' come prima.
 */
export function expForLevel(level: number): number {
  const slow = level > 2 && level < 26 ? 22 * (level - 2) * (1 - level / 26) : 0;
  return Math.floor(10 + 7 * level + 0.6 * level * level + slow);
}

function generateLevelUpChoices(state: GameState): LevelUpChoice[] {
  const activeTypes: AbilityType[] = ['photon_gun', 'ion_gun', 'drone_swarm', 'gravity_waves', 'void_lance', 'cryo_lance', 'energy_shield', 'asteroid_fragment', 'antimatter_bomb', 'laser_swords', 'homing_laser', 'kinetic_darts', 'meteor', 'neutronium_boomerang', 'orbiting_satellites', 'plasma_flamethrower', 'gravity_field', 'corrosive_nebula', 'quantum_bounce', 'ion_storm', 'stellar_blackhole', 'probe_x', 'probe_y', 'prism_ray', 'arc_slash'];
  const passiveTypes: AbilityType[] = ['passive_fusion_core', 'passive_plating', 'passive_neutronium_heart', 'passive_regen_core', 'passive_void_tome', 'passive_stellar_candelabrum', 'passive_kinetic_accelerator', 'passive_quantum_binder', 'passive_molecular_replicator', 'passive_ionic_thrusters', 'passive_gravity_field', 'passive_stellar_fortune', 'passive_galactic_crown', 'passive_cosmic_dust', 'passive_quantum_reactor', 'passive_pulsar_heart', 'passive_galactic_coin'];
  const ownedAbilities = state.player.abilities;
  const activeAbilities = ownedAbilities.filter(a => !a.type.startsWith('passive_'));
  const passiveAbilities = ownedAbilities.filter(a => a.type.startsWith('passive_'));
  const MAX_ACTIVE = 6, MAX_PASSIVE = 6;
  const canOfferActive = activeAbilities.length < MAX_ACTIVE;
  const canOfferPassive = passiveAbilities.length < MAX_PASSIVE;
  const canOfferUpgrades = ownedAbilities.some(a => a.level < a.maxLevel);
  if (!canOfferActive && !canOfferPassive && !canOfferUpgrades) {
    return [
      { type: 'stat', stat: 'damage', name: 'gold_reward', description: 'gold_reward_desc', icon: '💰', color: '#ffd700' },
      { type: 'stat', stat: 'damage', name: 'gold_reward', description: 'gold_reward_desc', icon: '💰', color: '#ffd700' },
      { type: 'stat', stat: 'damage', name: 'gold_reward', description: 'gold_reward_desc', icon: '💰', color: '#ffd700' }
    ];
  }
  // Fino a 3 scelte vere: armi/passive nuove e potenziamenti. L'oro compare solo se non resta altro.
  // (prima: al massimo 2 potenziamenti e 2 nuove abilita' filtrate a caso, quindi spesso usciva l'oro anche con tanto da prendere)
  const pool: LevelUpChoice[] = [];
  const ownedTypes = ownedAbilities.map(a => a.type);
  const banned = new Set<string>(state.banished || []);
  const shuffle = <T,>(arr: T[]) => { for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; } return arr; };
  let fresh: AbilityType[] = [];
  if (canOfferActive || canOfferPassive) {
    const available = [...(canOfferActive ? activeTypes : []), ...(canOfferPassive ? passiveTypes : [])].filter(t => !ownedTypes.includes(t) && !banned.has(t));
    // la rarita' decide l'ordine (le rare escono meno spesso), ma non elimina piu' le scelte
    const luck = state.player.rarityBonus + state.player.luckBonus * 10;
    fresh = available.map(type => { const info = getAbilityInfo(type); const rarity = (type === 'passive_quantum_reactor' && ownedTypes.includes('passive_pulsar_heart')) ? 100 : info.rarity; return { type, k: Math.random() * (rarity + luck) }; }).sort((x, y) => y.k - x.k).map(x => x.type);
  }
  const upgradable = shuffle(ownedAbilities.filter(a => a.level < a.maxLevel && !banned.has(a.type)));
  const newPick = (t: AbilityType): LevelUpChoice => { const info = getAbilityInfo(t); return { type: 'ability', abilityType: t, name: info.name, description: info.description, icon: '🆕', color: info.color }; };
  const upPick = (ab: Ability): LevelUpChoice => { const info = getAbilityInfo(ab.type); return { type: 'upgrade', abilityType: ab.type, name: info.name, description: info.description, icon: '⬆️', color: ab.color }; };
  // mescola: di solito 1-2 novita' e il resto potenziamenti, poi riempie con quello che resta
  const wantNew = fresh.length ? (upgradable.length ? 1 + (Math.random() < 0.5 ? 1 : 0) : 3) : 0;
  let fi = 0, ui = 0;
  while (pool.length < 3 && fi < fresh.length && fi < wantNew) pool.push(newPick(fresh[fi++]));
  while (pool.length < 3 && ui < upgradable.length) pool.push(upPick(upgradable[ui++]));
  while (pool.length < 3 && fi < fresh.length) pool.push(newPick(fresh[fi++]));
  shuffle(pool);
  while (pool.length < 3) pool.push({ type: 'stat', stat: 'damage', name: 'gold_reward', description: 'gold_reward_desc', icon: '💰', color: '#ffd700' });
  return pool.slice(0, 3);
}

const GOLD_CHOICE: LevelUpChoice = { type: 'stat', stat: 'damage', name: 'gold_reward', description: 'gold_reward_desc', icon: '💰', color: '#ffd700' };

/** "Salta": nessun potere, in cambio un po' di monete. Ritorna le monete guadagnate. */
export function skipLevelUp(state: GameState): number {
  if (!state.levelUpPending) return 0;
  const coins = 15 + state.wave * 3;
  state.coinsEarned += coins;
  state.levelUpPending = false; state.levelUpChoices = [];
  return coins;
}

/** "Escludi": il potere della carta non verra' piu' proposto in questa partita; al suo posto arriva un'altra carta. */
export function banishLevelUpChoice(state: GameState, index: number): boolean {
  if (!state.levelUpPending || (state.banishes ?? 2) <= 0) return false;
  const c = state.levelUpChoices[index];
  if (!c || !c.abilityType) return false;
  state.banishes = (state.banishes ?? 2) - 1;
  (state.banished ||= []).push(c.abilityType);
  const others = state.levelUpChoices.filter((_, i) => i !== index);
  const fresh = generateLevelUpChoices(state).find(n => n.type === 'stat' || !others.some(o => o.abilityType === n.abilityType)) || GOLD_CHOICE;
  state.levelUpChoices = [...others.slice(0, index), fresh, ...others.slice(index)];
  return true;
}

/** "Rigenera": nuove scelte di level up (consuma un utilizzo). */
export function rerollLevelUp(state: GameState): boolean {
  if (!state.levelUpPending || (state.rerolls || 0) <= 0) return false;
  state.rerolls = (state.rerolls || 0) - 1;
  state.levelUpChoices = generateLevelUpChoices(state);
  return true;
}

export function applyLevelUpChoice(state: GameState, choice: LevelUpChoice): void {
  if (choice.type === 'ability' && choice.abilityType) { state.player.abilities.push(createAbility(choice.abilityType)); if (choice.abilityType.startsWith('passive_')) applySinglePassiveAbility(choice.abilityType); }
  else if (choice.type === 'upgrade' && choice.abilityType) { const ability = state.player.abilities.find(a => a.type === choice.abilityType); if (ability) { const idx = state.player.abilities.indexOf(ability); state.player.abilities[idx] = upgradeAbility(ability); if (choice.abilityType.startsWith('passive_')) applySinglePassiveAbility(choice.abilityType); } }
  else if (choice.type === 'stat') state.coinsEarned += 100;
  applyPassiveAbilities(state.player);
  state.levelUpPending = false; state.levelUpChoices = [];
}

/** Bottino doppio dello scrigno (dopo una pubblicita' con premio guardata fino in fondo). */
export function grantDoubleChest(state: GameState): ChestReward[] {
  return doubleChestRewards(state, upgradeAbility, () => applyPassiveAbilities(state.player));
}

export function revivePlayer(state: GameState): void {
  state.player.hp = state.player.maxHp * 0.5;
  state.player.invincibleTimer = 3;
  state.reviveUsed = true;
  state.revivePending = false;
  spawnParticles(state, state.player.pos, '#00ff00', 15);
  spawnParticles(state, state.player.pos, '#ffffff', 10);
  state.screenShake = 0.3;
}

/** Nella modalita' leggera il bagliore (shadowBlur, l'effetto piu' pesante del canvas) viene ignorato. */
function setLowFx(ctx: CanvasRenderingContext2D, on: boolean): void {
  const c = ctx as any;
  if (on === !!c.__lowFx) return;
  c.__lowFx = on;
  // prima si azzera il valore vero, poi si ignorano le scritture successive
  if (on) { ctx.shadowBlur = 0; Object.defineProperty(ctx, 'shadowBlur', { configurable: true, get: () => 0, set: () => {} }); }
  else { delete c.shadowBlur; ctx.shadowBlur = 0; }
}

/** Evento di Natale: neve che cade lentamente sullo sfondo (in coordinate dello schermo, con parallasse). */

const GEM_HALO = ['90, 240, 220', '150, 240, 90', '200, 140, 255', '255, 90, 110'];
const GEM_FILL = ['#5ef2dc', '#a3e635', '#d4a5ff', '#ff5d73'];
const GEM_SIZE = [4.6, 6, 7.4, 8.8];

/** Barra della vita sopra boss e mini boss: bordo arrotondato, sfumatura e riflesso. */
function drawEnemyBar(ctx: CanvasRenderingContext2D, w: number, y: number, h: number, frac: number, c1: string, c2: string): void {
  const f = Math.max(0, Math.min(1, frac)); const x = -w / 2; const rr = h / 2;
  if (typeof ctx.roundRect !== 'function') { ctx.fillStyle = 'rgba(8, 8, 22, 0.78)'; ctx.fillRect(x, y, w, h); ctx.fillStyle = c1; ctx.fillRect(x, y, w * f, h); return; } // browser vecchi
  ctx.save();
  ctx.fillStyle = 'rgba(8, 8, 22, 0.78)'; ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.roundRect(x - 1.5, y - 1.5, w + 3, h + 3, rr + 1.5); ctx.fill(); ctx.stroke();
  if (f > 0) {
    const g = ctx.createLinearGradient(x, 0, x + w, 0); g.addColorStop(0, c1); g.addColorStop(1, c2);
    ctx.fillStyle = g; ctx.beginPath(); ctx.roundRect(x, y, Math.max(h, w * f), h, rr); ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.28)'; ctx.fillRect(x + rr, y + 1, Math.max(0, w * f - rr * 2), h * 0.3);
  }
  ctx.restore();
}

/** Schiarisce un colore #rrggbb verso il bianco (numeri dei danni leggibili anche se l'arma e' scura). */
const lightCache = new Map<string, string>();
function lightenColor(c: string): string {
  let v = lightCache.get(c); if (v) return v;
  const m = /^#([0-9a-f]{6})$/i.exec(c || '');
  if (!m) v = '#ffffff';
  else { const n = parseInt(m[1], 16); const mix = (x: number) => Math.round(x + (255 - x) * 0.45); v = `rgb(${mix(n >> 16)}, ${mix((n >> 8) & 255)}, ${mix(n & 255)})`; }
  lightCache.set(c, v); return v;
}

// Numeri pseudo-casuali legati al tempo di gioco (mulberry32): a tempo fermo danno sempre la stessa sequenza.
function frameRandom(time: number): () => number {
  let a = (Math.floor(time * 1000) ^ 0x9e3779b9) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let x = a;
    x = Math.imul(x ^ (x >>> 15), x | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Disegna un fotogramma. In pausa (menu, pubblicita', level up, pausa chiesta dalla piattaforma) l'immagine deve
 * restare ferma: gli effetti casuali del disegno (tremolio dello schermo, scintille dei boss) usano numeri legati
 * al tempo di gioco, cosi' a tempo fermo ogni fotogramma e' identico al precedente.
 */
/** Segnali dei nemici normali: mira prima di un balzo, guardia del granchio, sparo che si carica, miccia dei kamikaze. */
function drawEnemyCues(ctx: CanvasRenderingContext2D, e: Enemy, state: GameState): void {
  const m = e.mv, R = e.radius;
  if (m && m.phase === 1 && (e.type === 'void_spider' || e.type === 'void_stinger')) {
    const k = Math.min(1, m.t / 0.4), L = R + 105;
    ctx.save(); ctx.rotate(m.a); ctx.globalAlpha = 0.25 + 0.55 * k; ctx.strokeStyle = '#ff5a7a'; ctx.lineWidth = 2.5; ctx.setLineDash([9, 7]); ctx.beginPath(); ctx.moveTo(R, 0); ctx.lineTo(R + (L - R) * k, 0); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = '#ff5a7a'; ctx.beginPath(); ctx.moveTo(R + (L - R) * k + 11, 0); ctx.lineTo(R + (L - R) * k - 3, -7); ctx.lineTo(R + (L - R) * k - 3, 7); ctx.closePath(); ctx.fill(); ctx.restore();
  } else if (m && m.phase === 1 && e.type === 'cosmic_crab') {
    ctx.save(); ctx.rotate(m.a); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(255, 150, 100, 0.35)'; ctx.lineWidth = 9; ctx.beginPath(); ctx.arc(0, 0, R * 1.5, -1.0, 1.0); ctx.stroke(); ctx.strokeStyle = '#ffd9c2'; ctx.lineWidth = 2.5; ctx.stroke(); ctx.restore();
  } else if (e.pattern === 'shoot' && !state.bossActive && !((state.stasisTimer || 0) > 0)) {
    // chi spara accende la bocca del cannone poco prima del colpo
    const k = ((e.shootTimer || 0) - (e.shootInterval || 2) + 0.5) / 0.5; if (k <= 0) return;
    const a = angle(e.pos, state.player.pos); ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = Math.min(1, k); drawGlow(ctx, Math.cos(a) * R * 0.9, Math.sin(a) * R * 0.9, 6 + 13 * k, isChristmasType(e.type) ? '#5dff8a' : '#ff4444'); ctx.restore();
  } else if (e.type === 'kamikaze') {
    const d = dist(e.pos, state.player.pos); if (d > 260) return;
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = (0.45 + 0.45 * Math.sin(state.time * (d < 130 ? 40 : 18))) * (1 - d / 300); drawGlow(ctx, 0, 0, R * 2.6, '#ff3a1a', false); ctx.restore();
  }
}

export function renderGame(ctx: CanvasRenderingContext2D, state: GameState, width: number, height: number, lang: string = 'it', showDamageNumbers: boolean = true): void {
  const realRandom = Math.random;
  Math.random = frameRandom(state.time);
  try { renderGameFrame(ctx, state, width, height, lang, showDamageNumbers); }
  finally { Math.random = realRandom; }
}

function renderGameFrame(ctx: CanvasRenderingContext2D, state: GameState, width: number, height: number, lang: string, showDamageNumbers: boolean): void {
  setLowFx(ctx, !!state.lowFx);
  const { player, camera } = state;
  const scaleFactor = getWorldZoom(width);
  const isMobile = scaleFactor !== 1;
  const shakeX = state.screenShake > 0 ? (Math.random() - 0.5) * state.screenShake * 20 : 0;
  const shakeY = state.screenShake > 0 ? (Math.random() - 0.5) * state.screenShake * 20 : 0;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'low'; // le copie sono gia' ridotte alla misura giusta (mipFor): il filtro 'high' costava 5 volte tanto a ogni immagine
  ctx.save(); ctx.translate(shakeX, shakeY);
  // Stato pulito a ogni frame: se un frame precedente si e' interrotto a meta' (o il contesto e' stato
  // ripristinato), niente fusione "lighter", trasparenze o ombre rimaste attive.
  ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; ctx.shadowBlur = 0;
  // Fondo pieno sempre (costa pochissimo): anche se lo sfondo in cache fosse vuoto, il frame precedente
  // viene coperto e non si accumulano scie fino allo schermo bianco.
  ctx.fillStyle = '#0a0a1a'; ctx.fillRect(-20, -20, width + 40, height + 40);
  const xmasStage = state.gameMode === 'christmas';
  // Evento di Natale: spazio natalizio (nebulosa rossa e verde, pianeta ghiacciato, decorazioni che fluttuano)
  if (xmasStage) drawChristmasStage(ctx, state, width, height, scaleFactor);
  else {
    // scenario attuale; subito dopo un boss quello nuovo compare in dissolvenza sopra il vecchio
    const sc = state.scenery || { from: 0, to: 0, k: 1 };
    if (sc.k < 1) { drawNebulaBackground(ctx, camera, width, height, sc.from); drawPlanet(ctx, state, sc.from, width, height, 1 - sc.k); }
    ctx.globalAlpha = sc.k; drawNebulaBackground(ctx, camera, width, height, sc.to); ctx.globalAlpha = 1;
    drawPlanet(ctx, state, sc.to, width, height, sc.k);
  }
  // stelle vicine in primo piano (parallasse piu' veloce dello sfondo = profondita')
  for (let i = 0; i < state.stars.length; i += 2) {
    const star = state.stars[i];
    const parallax = star.layer === 0 ? 0.2 : star.layer === 1 ? 0.4 : 0.7;
    const px = ((star.x - camera.x * parallax) % width + width) % width;
    const py = ((star.y - camera.y * parallax) % height + height) % height;
    ctx.globalAlpha = 0.35 + star.brightness * 0.45 * (0.75 + 0.25 * Math.sin(state.time * 2 + i));
    ctx.fillStyle = star.layer === 2 ? '#dbeafe' : '#a5b4fc';
    ctx.beginPath(); ctx.arc(px, py, star.size * (star.layer === 2 ? 0.75 : 0.5), 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  if (xmasStage) drawSnow(ctx, state, width, height, false);
  ctx.save();
  if (isMobile) { ctx.translate(width / 2, height / 2); ctx.scale(scaleFactor, scaleFactor); ctx.translate(-width / 2, -height / 2); }
  ctx.translate(width / 2 - camera.x, height / 2 - camera.y);
  // Si disegna solo cio' che e' sullo schermo: molti nemici e cristalli restano fuori campo
  // (i nemici nascono oltre il bordo) e prima venivano disegnati lo stesso.
  const viewHalfW = width / 2 / scaleFactor + 30, viewHalfH = height / 2 / scaleFactor + 30; // +30: scossa dello schermo
  const inView = (x: number, y: number, margin: number) => Math.abs(x - camera.x) < viewHalfW + margin && Math.abs(y - camera.y) < viewHalfH + margin;
  // Cristalli di esperienza: alone + rombo luminoso (niente shadowBlur, costa poco)
  const orbPulse = 1 + Math.sin(state.time * 6) * 0.12;
  for (const orb of state.expOrbs) {
    const tier = orb.value < 5 ? 0 : orb.value < 20 ? 1 : orb.value < 100 ? 2 : 3;
    const r = GEM_SIZE[tier] * orbPulse;
    if (!inView(orb.pos.x, orb.pos.y, r * 2.2)) continue;
    // colore in base al valore (come nei giochi "survivor"): azzurro, verde, viola, rosso
    const halo = GEM_HALO[tier];
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = `rgba(${halo}, 0.15)`;
    ctx.beginPath(); ctx.arc(orb.pos.x, orb.pos.y, r * 2.0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = `rgba(${halo}, 0.22)`;
    ctx.beginPath(); ctx.arc(orb.pos.x, orb.pos.y, r * 1.35, 0, Math.PI * 2); ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = GEM_FILL[tier];
    ctx.beginPath(); ctx.moveTo(orb.pos.x, orb.pos.y - r * 1.3); ctx.lineTo(orb.pos.x + r, orb.pos.y); ctx.lineTo(orb.pos.x, orb.pos.y + r * 1.3); ctx.lineTo(orb.pos.x - r, orb.pos.y); ctx.closePath(); ctx.fill();
    // lato in ombra: il cristallo sembra sfaccettato
    ctx.fillStyle = 'rgba(10, 12, 40, 0.28)';
    ctx.beginPath(); ctx.moveTo(orb.pos.x, orb.pos.y - r * 1.3); ctx.lineTo(orb.pos.x + r, orb.pos.y); ctx.lineTo(orb.pos.x, orb.pos.y + r * 1.3); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.beginPath(); ctx.moveTo(orb.pos.x, orb.pos.y - r * 0.8); ctx.lineTo(orb.pos.x + r * 0.35, orb.pos.y - r * 0.1); ctx.lineTo(orb.pos.x - r * 0.35, orb.pos.y - r * 0.1); ctx.closePath(); ctx.fill();
  }
  drawPickups(ctx, state);
  drawCrates(ctx, state);
  drawDrones(ctx, state);
  drawGravityWaves(ctx, state.gravityWaves, state.time);
  drawFx(ctx, state, 'ground', inView, () => {});
  drawBossHazards(ctx, state, 'ground');
  // Ombre morbide sotto i nemici: li "appoggiano" sulla scena invece di sembrare incollati sullo sfondo
  ctx.fillStyle = 'rgba(0, 0, 8, 0.38)';
  for (const enemy of state.enemies) {
    const pz = enemy.isBoss || enemy.isMini ? bossPose(enemy, state.time) : null;
    const r = enemy.radius * (enemy.isBoss ? 1.05 : 1.15) * (pz ? pz.shadow : 1);
    if (r < 2) continue;
    if (!inView(enemy.pos.x, enemy.pos.y, r * 1.6)) continue;
    ctx.beginPath(); ctx.ellipse(enemy.pos.x + r * 0.18, enemy.pos.y + r * 0.42, r, r * 0.55, 0, 0, Math.PI * 2); ctx.fill();
  }
  const stasisOn = (state.stasisTimer || 0) > 0;
  for (const enemy of state.enemies) {
    // i boss restano sempre disegnati (aure e attacchi grandi); per gli altri basta un margine ampio
    if (!enemy.isBoss && !inView(enemy.pos.x, enemy.pos.y, enemy.radius * 2.5 + 40)) { (enemy as { __lastHp?: number }).__lastHp = enemy.hp; continue; }
    if (enemy.isBoss || enemy.isMini) drawBossGhosts(ctx, enemy, () => drawEnemySprite(ctx, { ...enemy, __lastHp: enemy.hp, __flash: 0 } as Enemy, state));
    ctx.save(); ctx.translate(enemy.pos.x, enemy.pos.y);
    ctx.fillStyle = enemy.color;
    // pose animate dei boss (salto, giravolta, sparizione...): trasformano solo lo sprite
    const pose = enemy.isBoss || enemy.isMini ? bossPose(enemy, state.time) : null;
    if (enemy.isBoss && !(pose && pose.alpha < 0.3)) drawBossAura(ctx, enemy, state.time);
    if (enemy.isMini) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; const g = ctx.createRadialGradient(0, 0, enemy.radius * 0.4, 0, 0, enemy.radius * 1.7); g.addColorStop(0, enemy.color + '55'); g.addColorStop(1, enemy.color + '00'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, enemy.radius * 1.7, 0, Math.PI * 2); ctx.fill(); ctx.restore(); }
    const facing = enemy.isMini ? angle(enemy.pos, player.pos) : 0;
    if (pose) { ctx.save(); ctx.translate(pose.dx, -pose.lift); if (pose.ss) { ctx.rotate(pose.sa); ctx.scale(1 + pose.ss, 1 - pose.ss * 0.55); ctx.rotate(-pose.sa); } ctx.rotate(pose.rot); ctx.scale(pose.sx, pose.sy); ctx.globalAlpha = pose.alpha; }
    if (enemy.isMini) drawMiniGear(ctx, enemy, state.time, 'back', facing);
    const spriteDrawn = !pose || pose.alpha > 0.01 ? drawEnemySprite(ctx, enemy, state) : true;
    if (enemy.isMini) drawMiniGear(ctx, enemy, state.time, 'front', facing);
    if (pose) { ctx.restore(); drawBossPoseFx(ctx, enemy, state.time); }
    if (stasisOn && spriteDrawn && !enemy.isBoss && !enemy.isMini) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(110, 210, 255, 0.3)'; ctx.beginPath(); ctx.arc(0, 0, enemy.radius * 1.05, 0, Math.PI * 2); ctx.fill(); ctx.restore(); }
    if (spriteDrawn) {
      if (pose && pose.alpha < 0.3) { ctx.restore(); continue; }
      if (!enemy.isBoss && !enemy.isMini) drawEnemyCues(ctx, enemy, state);
      if (enemy.isMini) drawEnemyBar(ctx, enemy.radius * 2.2, -enemy.radius * (isChristmasType(enemy.type) ? 1 : 1.75) - 16, 6, enemy.hp / enemy.maxHp, enemy.color, enemy.color);
      if (enemy.isBoss) drawEnemyBar(ctx, enemy.radius * 2, -enemy.radius - 16, 8, enemy.hp / enemy.maxHp, '#ff2d55', '#ff9a3d');
      ctx.restore();
      continue;
    }
    if (enemy.type === 'asteroid_small') {
      ctx.beginPath(); for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2; const r = enemy.radius * (0.7 + Math.sin(i * 2.5) * 0.3); if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r); else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); } ctx.closePath(); ctx.fill(); ctx.strokeStyle = '#555555'; ctx.lineWidth = 2; ctx.stroke(); ctx.fillStyle = '#444444'; ctx.beginPath(); ctx.arc(-enemy.radius * 0.3, -enemy.radius * 0.2, enemy.radius * 0.2, 0, Math.PI * 2); ctx.fill();
    } else if (enemy.type === 'asteroid_medium') { 
      ctx.beginPath(); for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; const r = enemy.radius * (0.75 + Math.sin(i * 1.8) * 0.25); if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r); else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); } ctx.closePath(); ctx.fill(); ctx.strokeStyle = '#666666'; ctx.lineWidth = 2; ctx.stroke(); ctx.fillStyle = '#555555'; ctx.beginPath(); ctx.arc(-enemy.radius * 0.4, -enemy.radius * 0.3, enemy.radius * 0.25, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.arc(enemy.radius * 0.3, enemy.radius * 0.2, enemy.radius * 0.2, 0, Math.PI * 2); ctx.fill();
    } else if (enemy.type === 'asteroid_large') { 
      ctx.beginPath(); for (let i = 0; i < 11; i++) { const a = (i / 11) * Math.PI * 2; const r = enemy.radius * (0.8 + Math.sin(i * 1.5) * 0.2); if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r); else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); } ctx.closePath(); ctx.fill(); ctx.strokeStyle = '#777777'; ctx.lineWidth = 3; ctx.stroke(); ctx.fillStyle = '#666666'; ctx.beginPath(); ctx.arc(-enemy.radius * 0.5, -enemy.radius * 0.4, enemy.radius * 0.3, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.arc(enemy.radius * 0.4, enemy.radius * 0.3, enemy.radius * 0.25, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.arc(0, -enemy.radius * 0.5, enemy.radius * 0.2, 0, Math.PI * 2); ctx.fill();
    } else if (enemy.type === 'drone_sentinel') { 
      ctx.fillStyle = '#4466aa'; ctx.beginPath(); ctx.arc(0, 0, enemy.radius * 0.6, 0, Math.PI * 2); ctx.fill(); ctx.save(); ctx.rotate(state.time * 5); for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2; ctx.fillStyle = '#3355aa'; ctx.beginPath(); ctx.ellipse(Math.cos(a) * enemy.radius * 0.8, Math.sin(a) * enemy.radius * 0.8, enemy.radius * 0.3, enemy.radius * 0.1, a, 0, Math.PI * 2); ctx.fill(); } ctx.restore(); ctx.fillStyle = '#ff0000'; ctx.beginPath(); ctx.arc(0, 0, enemy.radius * 0.2, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#ff000066'; ctx.beginPath(); ctx.arc(0, 0, enemy.radius * 0.3, 0, Math.PI * 2); ctx.fill();
    } else if (enemy.type === 'star_raider') { 
      ctx.fillStyle = enemy.color; ctx.beginPath(); ctx.moveTo(enemy.radius, 0); ctx.lineTo(enemy.radius * 0.3, -enemy.radius * 0.8); ctx.lineTo(-enemy.radius * 0.8, -enemy.radius * 0.4); ctx.lineTo(-enemy.radius, 0); ctx.lineTo(-enemy.radius * 0.8, enemy.radius * 0.4); ctx.lineTo(enemy.radius * 0.3, enemy.radius * 0.8); ctx.closePath(); ctx.fill(); ctx.fillStyle = '#ff4400'; ctx.beginPath(); ctx.moveTo(-enemy.radius * 0.5, -enemy.radius * 0.3); ctx.lineTo(-enemy.radius * 0.9, -enemy.radius * 0.6); ctx.lineTo(-enemy.radius * 0.7, -enemy.radius * 0.2); ctx.closePath(); ctx.fill(); ctx.beginPath(); ctx.moveTo(-enemy.radius * 0.5, enemy.radius * 0.3); ctx.lineTo(-enemy.radius * 0.9, enemy.radius * 0.6); ctx.lineTo(-enemy.radius * 0.7, enemy.radius * 0.2); ctx.closePath(); ctx.fill(); ctx.fillStyle = '#ffaa00'; ctx.beginPath(); ctx.arc(enemy.radius * 0.3, 0, enemy.radius * 0.2, 0, Math.PI * 2); ctx.fill();
    } else if (enemy.type === 'void_crawler') { 
      ctx.fillStyle = enemy.color; ctx.beginPath(); ctx.ellipse(0, 0, enemy.radius * 0.8, enemy.radius * 0.6, 0, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = enemy.color; ctx.lineWidth = 3; for (let i = 0; i < 6; i++) { const side = i < 3 ? -1 : 1; const legIndex = i % 3; const legAngle = (legIndex / 3) * Math.PI * 0.6 + Math.PI * 0.2; ctx.beginPath(); ctx.moveTo(side * enemy.radius * 0.5, Math.cos(legAngle) * enemy.radius * 0.3); ctx.lineTo(side * enemy.radius * 1.2, Math.cos(legAngle + Math.sin(state.time * 3 + i) * 0.2) * enemy.radius * 0.8); ctx.stroke(); } ctx.fillStyle = '#ffff00'; ctx.beginPath(); ctx.arc(-enemy.radius * 0.2, -enemy.radius * 0.1, enemy.radius * 0.1, 0, Math.PI * 2); ctx.arc(enemy.radius * 0.2, -enemy.radius * 0.1, enemy.radius * 0.1, 0, Math.PI * 2); ctx.fill();
    } else if (enemy.type === 'nebula_wraith') { 
      ctx.fillStyle = enemy.color + '88'; ctx.beginPath(); for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; const r = enemy.radius * (0.6 + Math.sin(state.time * 2 + i * 0.5) * 0.3); if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r); else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); } ctx.closePath(); ctx.fill(); ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(-enemy.radius * 0.2, -enemy.radius * 0.1, enemy.radius * 0.15, 0, Math.PI * 2); ctx.arc(enemy.radius * 0.2, -enemy.radius * 0.1, enemy.radius * 0.15, 0, Math.PI * 2); ctx.fill();
    } else if (enemy.type === 'cosmic_leech') { 
      ctx.fillStyle = enemy.color; ctx.beginPath(); ctx.ellipse(0, 0, enemy.radius * 0.4, enemy.radius, 0, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#ff0066'; for (let i = 0; i < 4; i++) { const y = -enemy.radius * 0.6 + (i * enemy.radius * 0.4); ctx.beginPath(); ctx.arc(0, y, enemy.radius * 0.15, 0, Math.PI * 2); ctx.fill(); }
    } else if (enemy.type === 'star_jelly') { 
      ctx.fillStyle = enemy.color + 'aa'; ctx.beginPath(); for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; const r = enemy.radius * (0.7 + Math.sin(state.time * 3 + i * 0.8) * 0.25); if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r); else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); } ctx.closePath(); ctx.fill(); ctx.fillStyle = '#ffffff44'; ctx.beginPath(); ctx.arc(0, 0, enemy.radius * 0.3, 0, Math.PI * 2); ctx.fill();
    } else if (enemy.type === 'void_worm') { 
      ctx.fillStyle = enemy.color; for (let i = 0; i < 5; i++) { const segmentY = -enemy.radius * 0.8 + (i * enemy.radius * 0.4); const segmentRadius = enemy.radius * (0.5 - Math.abs(i - 2) * 0.1); ctx.beginPath(); ctx.arc(Math.sin(state.time * 2 + i) * enemy.radius * 0.2, segmentY, segmentRadius, 0, Math.PI * 2); ctx.fill(); } ctx.fillStyle = '#ff00ff'; ctx.beginPath(); ctx.arc(-enemy.radius * 0.15, -enemy.radius * 0.8, enemy.radius * 0.1, 0, Math.PI * 2); ctx.arc(enemy.radius * 0.15, -enemy.radius * 0.8, enemy.radius * 0.1, 0, Math.PI * 2); ctx.fill();
    } else if (enemy.type === 'star_beetle') { 
      ctx.fillStyle = enemy.color; ctx.beginPath(); ctx.ellipse(0, 0, enemy.radius * 0.8, enemy.radius, 0, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = '#00000066'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, -enemy.radius); ctx.lineTo(0, enemy.radius); ctx.stroke(); ctx.strokeStyle = enemy.color; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(-enemy.radius * 0.3, -enemy.radius * 0.8); ctx.lineTo(-enemy.radius * 0.6, -enemy.radius * 1.2); ctx.moveTo(enemy.radius * 0.3, -enemy.radius * 0.8); ctx.lineTo(enemy.radius * 0.6, -enemy.radius * 1.2); ctx.stroke();
    } else if (enemy.type === 'cosmic_moth') { 
      ctx.fillStyle = enemy.color; ctx.beginPath(); ctx.ellipse(0, 0, enemy.radius * 0.3, enemy.radius * 0.6, 0, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = enemy.color + 'aa'; ctx.beginPath(); ctx.ellipse(-enemy.radius * 0.7, 0, enemy.radius * 0.6, enemy.radius * 0.8, 0, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.ellipse(enemy.radius * 0.7, 0, enemy.radius * 0.6, enemy.radius * 0.8, 0, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#ffffff44'; ctx.beginPath(); ctx.arc(-enemy.radius * 0.7, 0, enemy.radius * 0.3, 0, Math.PI * 2); ctx.arc(enemy.radius * 0.7, 0, enemy.radius * 0.3, 0, Math.PI * 2); ctx.fill();
    } else if (enemy.type === 'void_stinger') { 
      ctx.fillStyle = enemy.color; ctx.beginPath(); ctx.arc(0, 0, enemy.radius * 0.6, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.moveTo(0, enemy.radius * 0.5); ctx.lineTo(-enemy.radius * 0.2, enemy.radius * 1.2); ctx.lineTo(0, enemy.radius * 1.5); ctx.lineTo(enemy.radius * 0.2, enemy.radius * 1.2); ctx.closePath(); ctx.fill(); ctx.fillStyle = '#ff0000'; ctx.beginPath(); ctx.arc(-enemy.radius * 0.2, -enemy.radius * 0.1, enemy.radius * 0.12, 0, Math.PI * 2); ctx.arc(enemy.radius * 0.2, -enemy.radius * 0.1, enemy.radius * 0.12, 0, Math.PI * 2); ctx.fill();
    } else if (enemy.type === 'star_scorpion') { 
      ctx.fillStyle = enemy.color; ctx.beginPath(); ctx.ellipse(0, 0, enemy.radius * 0.7, enemy.radius * 0.5, 0, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.arc(-enemy.radius * 0.8, -enemy.radius * 0.3, enemy.radius * 0.25, 0, Math.PI * 2); ctx.arc(enemy.radius * 0.8, -enemy.radius * 0.3, enemy.radius * 0.25, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = enemy.color; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(0, enemy.radius * 0.4); ctx.quadraticCurveTo(0, enemy.radius * 1.2, enemy.radius * 0.3, enemy.radius * 1.5); ctx.stroke();
    } else if (enemy.type === 'cosmic_crab') { 
      ctx.fillStyle = enemy.color; ctx.beginPath(); ctx.ellipse(0, 0, enemy.radius * 0.8, enemy.radius * 0.6, 0, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = enemy.color; ctx.lineWidth = 2; for (let i = 0; i < 5; i++) { const side = i < 3 ? -1 : 1; const legIndex = i % 3; ctx.beginPath(); ctx.moveTo(side * enemy.radius * 0.6, -enemy.radius * 0.2 + legIndex * enemy.radius * 0.3); ctx.lineTo(side * enemy.radius * 1.3, -enemy.radius * 0.4 + legIndex * enemy.radius * 0.3); ctx.stroke(); } ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(-enemy.radius * 0.3, -enemy.radius * 0.5, enemy.radius * 0.1, 0, Math.PI * 2); ctx.arc(enemy.radius * 0.3, -enemy.radius * 0.5, enemy.radius * 0.1, 0, Math.PI * 2); ctx.fill();
    } else if (enemy.type === 'void_spider') { 
      ctx.fillStyle = enemy.color; ctx.beginPath(); ctx.arc(0, 0, enemy.radius * 0.5, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = enemy.color; ctx.lineWidth = 1.5; for (let i = 0; i < 8; i++) { const side = i < 4 ? -1 : 1; const legIndex = i % 4; const baseAngle = (legIndex / 4) * Math.PI * 0.6 + Math.PI * 0.2; ctx.beginPath(); ctx.moveTo(side * enemy.radius * 0.4, Math.cos(baseAngle) * enemy.radius * 0.3); ctx.quadraticCurveTo(side * enemy.radius * 1.2, Math.cos(baseAngle + Math.sin(state.time * 4 + i) * 0.2) * enemy.radius * 0.8, side * enemy.radius * 1.5, Math.cos(baseAngle) * enemy.radius * 1.2); ctx.stroke(); } ctx.fillStyle = '#ff0000'; ctx.beginPath(); ctx.arc(-enemy.radius * 0.15, -enemy.radius * 0.1, enemy.radius * 0.08, 0, Math.PI * 2); ctx.arc(enemy.radius * 0.15, -enemy.radius * 0.1, enemy.radius * 0.08, 0, Math.PI * 2); ctx.fill();
    } else if (enemy.type === 'star_fish') { 
      ctx.fillStyle = enemy.color; ctx.beginPath(); for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2 - Math.PI / 2; const outerR = enemy.radius; const innerR = enemy.radius * 0.4; ctx.lineTo(Math.cos(a) * outerR, Math.sin(a) * outerR); const a2 = a + Math.PI / 5; ctx.lineTo(Math.cos(a2) * innerR, Math.sin(a2) * innerR); } ctx.closePath(); ctx.fill(); ctx.fillStyle = '#ffffff44'; ctx.beginPath(); ctx.arc(0, 0, enemy.radius * 0.2, 0, Math.PI * 2); ctx.fill();
    } else if (enemy.type === 'cosmic_squid') { 
      ctx.fillStyle = enemy.color; ctx.beginPath(); ctx.ellipse(0, -enemy.radius * 0.3, enemy.radius * 0.6, enemy.radius * 0.7, 0, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = enemy.color; ctx.lineWidth = 2; for (let i = 0; i < 6; i++) { const baseX = -enemy.radius * 0.4 + (i * enemy.radius * 0.16); ctx.beginPath(); ctx.moveTo(baseX, enemy.radius * 0.3); ctx.quadraticCurveTo(baseX + Math.sin(state.time * 3 + i) * enemy.radius * 0.3, enemy.radius * 0.8, baseX + Math.sin(state.time * 3 + i + 1) * enemy.radius * 0.4, enemy.radius * 1.3); ctx.stroke(); } ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(-enemy.radius * 0.2, -enemy.radius * 0.4, enemy.radius * 0.15, 0, Math.PI * 2); ctx.arc(enemy.radius * 0.2, -enemy.radius * 0.4, enemy.radius * 0.15, 0, Math.PI * 2); ctx.fill();
    } else if (enemy.type === 'star_destroyer') { 
      ctx.fillStyle = enemy.color; const shipAngle = Math.atan2(state.player.pos.y - enemy.pos.y, state.player.pos.x - enemy.pos.x); ctx.save(); ctx.rotate(shipAngle); ctx.beginPath(); ctx.moveTo(enemy.radius, 0); ctx.lineTo(-enemy.radius * 0.7, -enemy.radius * 0.6); ctx.lineTo(-enemy.radius * 0.4, 0); ctx.lineTo(-enemy.radius * 0.7, enemy.radius * 0.6); ctx.closePath(); ctx.fill(); ctx.strokeStyle = '#ffffff33'; ctx.lineWidth = 1; ctx.stroke(); ctx.restore();
    } else if (enemy.type === 'imperial_probe') { 
      ctx.fillStyle = enemy.color; ctx.beginPath(); ctx.arc(0, 0, enemy.radius * 0.5, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = enemy.color; ctx.lineWidth = 2; for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2 + state.time; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * enemy.radius, Math.sin(a) * enemy.radius); ctx.stroke(); } ctx.fillStyle = '#ff0000'; ctx.beginPath(); ctx.arc(0, 0, enemy.radius * 0.2, 0, Math.PI * 2); ctx.fill();
    } else if (enemy.type === 'kamikaze') { 
      ctx.save(); ctx.rotate(state.time * 8); ctx.fillStyle = enemy.color; ctx.beginPath(); ctx.moveTo(0, -enemy.radius); ctx.lineTo(-enemy.radius * 0.6, enemy.radius * 0.7); ctx.lineTo(enemy.radius * 0.6, enemy.radius * 0.7); ctx.closePath(); ctx.fill(); ctx.restore(); ctx.fillStyle = '#ff440066'; ctx.beginPath(); ctx.arc(0, enemy.radius * 0.5, enemy.radius * 0.4 + Math.sin(state.time * 10) * 3, 0, Math.PI * 2); ctx.fill();
    } else if (enemy.type === 'parasite') { 
      ctx.fillStyle = enemy.color; ctx.beginPath(); ctx.arc(0, 0, enemy.radius, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = enemy.color; ctx.lineWidth = 2; for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + state.time * 2; ctx.beginPath(); ctx.moveTo(Math.cos(a) * enemy.radius, Math.sin(a) * enemy.radius); ctx.quadraticCurveTo(Math.cos(a + 0.3) * enemy.radius * 1.8, Math.sin(a + 0.3) * enemy.radius * 1.8, Math.cos(a + 0.5) * enemy.radius * 2.2, Math.sin(a + 0.5) * enemy.radius * 2.2); ctx.stroke(); }
    } else if (enemy.type === 'guardian') { 
      ctx.fillStyle = enemy.color; ctx.beginPath(); for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + state.time * 0.5; const r = enemy.radius; if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r); else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); } ctx.closePath(); ctx.fill(); ctx.strokeStyle = '#ffffff44'; ctx.lineWidth = 2; ctx.stroke(); ctx.fillStyle = '#ff880088'; ctx.beginPath(); ctx.arc(0, 0, enemy.radius * 0.4, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#333'; ctx.fillRect(-enemy.radius, -enemy.radius - 10, enemy.radius * 2, 5); ctx.fillStyle = '#ffcc00'; ctx.fillRect(-enemy.radius, -enemy.radius - 10, enemy.radius * 2 * (enemy.hp / enemy.maxHp), 5);
    } else if (enemy.type === 'swarm') { 
      ctx.fillStyle = enemy.color; ctx.beginPath(); ctx.arc(0, 0, enemy.radius, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#ffffff66'; ctx.beginPath(); ctx.arc(-1, -1, enemy.radius * 0.3, 0, Math.PI * 2); ctx.fill();
    } else if (enemy.isBoss) {
      if (enemy.type === 'boss_death_star') {
        const r = enemy.radius;
        ctx.save(); ctx.globalAlpha = 0.3; ctx.fillStyle = '#000000'; ctx.beginPath(); ctx.arc(r * 0.1, r * 0.1, r * 1.05, 0, Math.PI * 2); ctx.fill(); ctx.restore();
        const gradient = ctx.createRadialGradient(-r * 0.3, -r * 0.3, 0, 0, 0, r); gradient.addColorStop(0, '#b8b8b8'); gradient.addColorStop(0.5, '#888888'); gradient.addColorStop(1, '#555555'); ctx.fillStyle = gradient; ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#3a3a3a'; ctx.fillRect(-r, -r * 0.08, r * 2, r * 0.16);
        ctx.strokeStyle = '#2a2a2a'; ctx.lineWidth = 1; for (let i = -r; i < r; i += r * 0.15) { ctx.beginPath(); ctx.moveTo(i, -r * 0.08); ctx.lineTo(i, r * 0.08); ctx.stroke(); }
        ctx.save(); ctx.translate(-r * 0.35, -r * 0.35); const laserGradient = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 0.25); laserGradient.addColorStop(0, '#4a4a4a'); laserGradient.addColorStop(0.7, '#3a3a3a'); laserGradient.addColorStop(1, '#2a2a2a'); ctx.fillStyle = laserGradient; ctx.beginPath(); ctx.arc(0, 0, r * 0.25, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = '#1a1a1a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, r * 0.25, 0, Math.PI * 2); ctx.stroke(); ctx.strokeStyle = '#5a5a5a'; ctx.lineWidth = 1; for (let i = 0; i < 8; i++) { const angle = (i / 8) * Math.PI * 2; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(angle) * r * 0.22, Math.sin(angle) * r * 0.22); ctx.stroke(); } ctx.fillStyle = '#6a6a6a'; ctx.beginPath(); ctx.arc(0, 0, r * 0.05, 0, Math.PI * 2); ctx.fill(); ctx.restore();
        ctx.strokeStyle = '#6a6a6a'; ctx.lineWidth = 0.5; ctx.globalAlpha = 0.3; for (let i = 0; i < 12; i++) { const angle = (i / 12) * Math.PI * 2; const x1 = Math.cos(angle) * r * 0.4; const y1 = Math.sin(angle) * r * 0.4; const x2 = Math.cos(angle) * r * 0.9; const y2 = Math.sin(angle) * r * 0.9; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); } for (let i = 1; i <= 3; i++) { ctx.beginPath(); ctx.arc(0, 0, r * (0.3 + i * 0.2), 0, Math.PI * 2); ctx.stroke(); } ctx.globalAlpha = 1;
        ctx.save(); ctx.globalAlpha = 0.2; const highlightGradient = ctx.createRadialGradient(-r * 0.4, -r * 0.4, 0, -r * 0.4, -r * 0.4, r * 0.6); highlightGradient.addColorStop(0, '#ffffff'); highlightGradient.addColorStop(1, 'transparent'); ctx.fillStyle = highlightGradient; ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill(); ctx.restore();
        ctx.strokeStyle = '#444444'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke();
      } else if (enemy.type === 'boss_xenomorph') {
        const r = enemy.radius;
        const bodyGradient = ctx.createRadialGradient(0, 0, 0, 0, 0, r); bodyGradient.addColorStop(0, '#3a3a3a'); bodyGradient.addColorStop(0.5, '#1a1a1a'); bodyGradient.addColorStop(1, '#0a0a0a'); ctx.fillStyle = bodyGradient; ctx.beginPath(); ctx.ellipse(0, 0, r * 0.7, r, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#0a0a0a'; ctx.beginPath(); ctx.ellipse(0, -r * 0.6, r * 0.5, r * 0.8, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#1a1a1a'; ctx.beginPath(); ctx.ellipse(0, -r * 0.8, r * 0.3, r * 0.5, 0, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#2a2a2a'; ctx.lineWidth = 3; for (let i = 0; i < 4; i++) { const angle = (i / 4) * Math.PI - Math.PI / 2; ctx.beginPath(); ctx.moveTo(Math.cos(angle) * r * 0.3, -r * 0.5 + Math.sin(angle) * r * 0.2); ctx.quadraticCurveTo(Math.cos(angle) * r * 0.6, -r * 0.3, Math.cos(angle) * r * 0.7, r * 0.2); ctx.stroke(); }
        ctx.strokeStyle = '#4a4a4a'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(-r * 0.2, r * 0.3); ctx.lineTo(-r * 0.4, r * 0.7); ctx.lineTo(-r * 0.3, r * 0.9); ctx.stroke(); ctx.beginPath(); ctx.moveTo(r * 0.2, r * 0.3); ctx.lineTo(r * 0.4, r * 0.7); ctx.lineTo(r * 0.3, r * 0.9); ctx.stroke();
        ctx.fillStyle = '#6a6a6a'; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(-r * 0.15 + i * r * 0.15, r * 0.4); ctx.lineTo(-r * 0.1 + i * r * 0.15, r * 0.5); ctx.lineTo(-r * 0.2 + i * r * 0.15, r * 0.5); ctx.closePath(); ctx.fill(); }
        ctx.fillStyle = '#88ff00'; ctx.globalAlpha = 0.6; ctx.beginPath(); ctx.arc(-r * 0.1, r * 0.6, r * 0.05, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.arc(r * 0.15, r * 0.7, r * 0.04, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
        ctx.strokeStyle = '#3a3a3a'; ctx.lineWidth = 1; ctx.globalAlpha = 0.4; for (let i = 0; i < 6; i++) { const y = -r * 0.3 + i * r * 0.2; ctx.beginPath(); ctx.moveTo(-r * 0.5, y); ctx.quadraticCurveTo(0, y + r * 0.1, r * 0.5, y); ctx.stroke(); } ctx.globalAlpha = 1;
        ctx.save(); ctx.globalAlpha = 0.15; const highlightGradient = ctx.createRadialGradient(-r * 0.3, -r * 0.5, 0, -r * 0.3, -r * 0.5, r * 0.5); highlightGradient.addColorStop(0, '#ffffff'); highlightGradient.addColorStop(1, 'transparent'); ctx.fillStyle = highlightGradient; ctx.beginPath(); ctx.ellipse(0, 0, r * 0.7, r, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
      } else if (enemy.type === 'boss_cthulhu') {
        const r = enemy.radius;
        const bodyGradient = ctx.createRadialGradient(0, 0, 0, 0, 0, r); bodyGradient.addColorStop(0, '#00aa66'); bodyGradient.addColorStop(0.5, '#006644'); bodyGradient.addColorStop(1, '#003322'); ctx.fillStyle = bodyGradient; ctx.beginPath(); ctx.arc(0, 0, r * 0.7, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#005533'; ctx.beginPath(); ctx.ellipse(0, -r * 0.3, r * 0.5, r * 0.6, 0, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#00aa66'; ctx.lineWidth = 4; ctx.lineCap = 'round'; for (let i = 0; i < 8; i++) { const baseAngle = (i / 8) * Math.PI + Math.PI / 2; const waveOffset = Math.sin(state.time * 2 + i) * 0.2; ctx.beginPath(); ctx.moveTo(Math.cos(baseAngle) * r * 0.4, -r * 0.1 + Math.sin(baseAngle) * r * 0.2); ctx.quadraticCurveTo(Math.cos(baseAngle + waveOffset) * r * 0.8, r * 0.3 + Math.sin(baseAngle + waveOffset) * r * 0.4, Math.cos(baseAngle + waveOffset * 2) * r * 1.2, r * 0.6 + Math.sin(baseAngle + waveOffset * 2) * r * 0.3); ctx.stroke(); }
        ctx.fillStyle = '#ff0000'; ctx.shadowColor = '#ff0000'; ctx.shadowBlur = 15; ctx.beginPath(); ctx.arc(-r * 0.25, -r * 0.4, r * 0.12, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.arc(r * 0.25, -r * 0.4, r * 0.12, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#000000'; ctx.shadowBlur = 0; ctx.beginPath(); ctx.arc(-r * 0.25, -r * 0.4, r * 0.06, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.arc(r * 0.25, -r * 0.4, r * 0.06, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffaa00'; ctx.shadowColor = '#ffaa00'; ctx.shadowBlur = 8; for (let i = 0; i < 6; i++) { const angle = (i / 6) * Math.PI * 2 + state.time * 0.5; const distance = r * 0.5; ctx.beginPath(); ctx.arc(Math.cos(angle) * distance, Math.sin(angle) * distance, r * 0.06, 0, Math.PI * 2); ctx.fill(); } ctx.shadowBlur = 0;
        ctx.strokeStyle = '#00ff88'; ctx.lineWidth = 2; ctx.globalAlpha = 0.3 + Math.sin(state.time * 3) * 0.2; ctx.beginPath(); ctx.arc(0, 0, r * 0.9, 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = 1;
        ctx.strokeStyle = '#88ffaa'; ctx.lineWidth = 2; ctx.globalAlpha = 0.5; for (let i = 0; i < 3; i++) { const symbolAngle = (i / 3) * Math.PI * 2 + state.time; const symbolX = Math.cos(symbolAngle) * r * 0.6; const symbolY = Math.sin(symbolAngle) * r * 0.6; ctx.beginPath(); for (let j = 0; j < 5; j++) { const pointAngle = (j / 5) * Math.PI * 2 - Math.PI / 2; const pointX = symbolX + Math.cos(pointAngle) * r * 0.1; const pointY = symbolY + Math.sin(pointAngle) * r * 0.1; if (j === 0) ctx.moveTo(pointX, pointY); else ctx.lineTo(pointX, pointY); } ctx.closePath(); ctx.stroke(); } ctx.globalAlpha = 1;
        ctx.strokeStyle = '#004422'; ctx.lineWidth = 1; ctx.globalAlpha = 0.4; for (let i = 0; i < 8; i++) { const angle = (i / 8) * Math.PI * 2; ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(Math.cos(angle + 0.3) * r * 0.5, Math.sin(angle + 0.3) * r * 0.5, Math.cos(angle) * r * 0.7, Math.sin(angle) * r * 0.7); ctx.stroke(); } ctx.globalAlpha = 1;
      } else if (enemy.type === 'boss_borg_cube') {
        const r = enemy.radius; const rotation = state.time * 0.3; ctx.save(); ctx.rotate(rotation);
        ctx.globalAlpha = 0.4; ctx.fillStyle = '#000000'; ctx.fillRect(-r * 0.75, -r * 0.75, r * 1.6, r * 1.6); ctx.globalAlpha = 1;
        const cubeGradient = ctx.createLinearGradient(-r * 0.8, -r * 0.8, r * 0.8, r * 0.8); cubeGradient.addColorStop(0, '#2a2a2a'); cubeGradient.addColorStop(0.5, '#1a1a1a'); cubeGradient.addColorStop(1, '#0a0a0a'); ctx.fillStyle = cubeGradient; ctx.fillRect(-r * 0.8, -r * 0.8, r * 1.6, r * 1.6);
        ctx.strokeStyle = '#00ff00'; ctx.lineWidth = 3; ctx.shadowColor = '#00ff00'; ctx.shadowBlur = 15; ctx.strokeRect(-r * 0.8, -r * 0.8, r * 1.6, r * 1.6); ctx.shadowBlur = 0;
        ctx.strokeStyle = '#004400'; ctx.lineWidth = 1; ctx.globalAlpha = 0.6; for (let i = 0; i < 8; i++) { const x = -r * 0.8 + (i / 7) * r * 1.6; ctx.beginPath(); ctx.moveTo(x, -r * 0.8); ctx.lineTo(x, r * 0.8); ctx.stroke(); } for (let i = 0; i < 8; i++) { const y = -r * 0.8 + (i / 7) * r * 1.6; ctx.beginPath(); ctx.moveTo(-r * 0.8, y); ctx.lineTo(r * 0.8, y); ctx.stroke(); } ctx.globalAlpha = 1;
        const pulseIntensity = (Math.sin(state.time * 3) + 1) / 2; ctx.fillStyle = '#00ff00'; ctx.shadowColor = '#00ff00'; ctx.shadowBlur = 10 + pulseIntensity * 10; for (let i = 0; i < 8; i++) { const angle = (i / 8) * Math.PI * 2; const distance = r * 0.6; const x = Math.cos(angle) * distance; const y = Math.sin(angle) * distance; ctx.globalAlpha = 0.5 + pulseIntensity * 0.5; ctx.beginPath(); ctx.arc(x, y, r * 0.08, 0, Math.PI * 2); ctx.fill(); } ctx.shadowBlur = 0; ctx.globalAlpha = 1;
        ctx.strokeStyle = '#006600'; ctx.lineWidth = 2; ctx.strokeRect(-r * 0.3, -r * 0.3, r * 0.6, r * 0.6); const cornerSize = r * 0.2; ctx.strokeRect(-r * 0.7, -r * 0.7, cornerSize, cornerSize); ctx.strokeRect(r * 0.5, -r * 0.7, cornerSize, cornerSize); ctx.strokeRect(-r * 0.7, r * 0.5, cornerSize, cornerSize); ctx.strokeRect(r * 0.5, r * 0.5, cornerSize, cornerSize);
        ctx.strokeStyle = '#003300'; ctx.lineWidth = 1; ctx.globalAlpha = 0.5; ctx.strokeRect(-r * 0.75, -r * 0.75, r * 1.5, r * 1.5); ctx.strokeRect(-r * 0.7, -r * 0.7, r * 1.4, r * 1.4); ctx.globalAlpha = 1;
        ctx.fillStyle = '#00ff00'; ctx.shadowColor = '#00ff00'; ctx.shadowBlur = 20; ctx.globalAlpha = 0.8; ctx.beginPath(); ctx.arc(-r * 0.6, -r * 0.6, r * 0.05, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.arc(r * 0.6, -r * 0.6, r * 0.05, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.arc(-r * 0.6, r * 0.6, r * 0.05, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.arc(r * 0.6, r * 0.6, r * 0.05, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0; ctx.globalAlpha = 1; ctx.restore();
      } else if (enemy.type === 'boss_space_kraken') {
        const r = enemy.radius;
        const bodyGradient = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 0.8); bodyGradient.addColorStop(0, '#8800aa'); bodyGradient.addColorStop(0.5, '#550077'); bodyGradient.addColorStop(1, '#330044'); ctx.fillStyle = bodyGradient; ctx.beginPath(); ctx.ellipse(0, 0, r * 0.7, r * 0.8, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#660088'; ctx.beginPath(); ctx.ellipse(0, -r * 0.2, r * 0.6, r * 0.5, 0, 0, Math.PI * 2); ctx.fill();
        ctx.lineCap = 'round'; for (let i = 0; i < 10; i++) { const baseAngle = (i / 10) * Math.PI * 2; const wave1 = Math.sin(state.time * 2 + i * 0.7) * 0.3; const wave2 = Math.sin(state.time * 1.5 + i * 0.5) * 0.2; const tentacleGradient = ctx.createLinearGradient(Math.cos(baseAngle) * r * 0.5, Math.sin(baseAngle) * r * 0.5, Math.cos(baseAngle + wave1) * r * 1.5, Math.sin(baseAngle + wave1) * r * 1.5); tentacleGradient.addColorStop(0, '#8800aa'); tentacleGradient.addColorStop(1, '#440066'); ctx.strokeStyle = tentacleGradient; ctx.lineWidth = 6 - (i % 3); ctx.beginPath(); ctx.moveTo(Math.cos(baseAngle) * r * 0.6, Math.sin(baseAngle) * r * 0.6); ctx.quadraticCurveTo(Math.cos(baseAngle + wave1) * r * 1.0, Math.sin(baseAngle + wave1) * r * 1.0, Math.cos(baseAngle + wave1 + wave2) * r * 1.4, Math.sin(baseAngle + wave1 + wave2) * r * 1.4); ctx.stroke(); ctx.fillStyle = '#aa00cc'; for (let j = 0; j < 3; j++) { const t = (j + 1) / 4; const suckX = Math.cos(baseAngle + wave1 * t) * r * (0.6 + t * 0.8); const suckY = Math.sin(baseAngle + wave1 * t) * r * (0.6 + t * 0.8); ctx.beginPath(); ctx.arc(suckX, suckY, r * 0.05, 0, Math.PI * 2); ctx.fill(); } }
        ctx.fillStyle = '#ff00ff'; ctx.shadowColor = '#ff00ff'; ctx.shadowBlur = 20; ctx.beginPath(); ctx.arc(0, -r * 0.1, r * 0.25, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#000000'; ctx.shadowBlur = 0; ctx.beginPath(); ctx.ellipse(0, -r * 0.1, r * 0.08, r * 0.2, 0, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#ffffff'; ctx.globalAlpha = 0.6; ctx.beginPath(); ctx.arc(-r * 0.08, -r * 0.18, r * 0.06, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
        ctx.fillStyle = '#550077'; ctx.globalAlpha = 0.4; for (let i = 0; i < 12; i++) { const spotAngle = (i / 12) * Math.PI * 2; const spotDistance = r * (0.3 + Math.random() * 0.3); ctx.beginPath(); ctx.arc(Math.cos(spotAngle) * spotDistance, Math.sin(spotAngle) * spotDistance, r * 0.08, 0, Math.PI * 2); ctx.fill(); } ctx.globalAlpha = 1;
        ctx.fillStyle = '#220033'; ctx.beginPath(); ctx.moveTo(-r * 0.15, r * 0.3); ctx.lineTo(0, r * 0.5); ctx.lineTo(r * 0.15, r * 0.3); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = '#aa00ff'; ctx.lineWidth = 2; ctx.globalAlpha = 0.3 + Math.sin(state.time * 2) * 0.2; ctx.beginPath(); ctx.arc(0, 0, r * 0.9, 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = 1;
      } else if (enemy.type === 'boss_galaxy_devourer') {
        const r = enemy.radius; ctx.save(); ctx.rotate(state.time * 0.2);
        const vortexGradient = ctx.createRadialGradient(0, 0, 0, 0, 0, r); vortexGradient.addColorStop(0, '#440088'); vortexGradient.addColorStop(0.3, '#220044'); vortexGradient.addColorStop(0.7, '#110022'); vortexGradient.addColorStop(1, '#000000'); ctx.fillStyle = vortexGradient; ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#8800ff'; ctx.lineWidth = 3; ctx.globalAlpha = 0.7; for (let arm = 0; arm < 4; arm++) { const armOffset = (arm / 4) * Math.PI * 2; ctx.beginPath(); for (let i = 0; i < 50; i++) { const t = i / 50; const angle = armOffset + t * Math.PI * 3; const radius = t * r * 0.9; const x = Math.cos(angle) * radius; const y = Math.sin(angle) * radius; if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); } ctx.stroke(); } ctx.globalAlpha = 1;
        ctx.fillStyle = '#ffffff'; for (let i = 0; i < 30; i++) { const starAngle = (i / 30) * Math.PI * 2 + state.time * 0.5; const starDistance = r * (0.2 + (i % 5) * 0.15); const starX = Math.cos(starAngle) * starDistance; const starY = Math.sin(starAngle) * starDistance; const starSize = r * 0.02 + Math.sin(state.time * 3 + i) * r * 0.01; ctx.globalAlpha = 0.5 + Math.sin(state.time * 2 + i) * 0.3; ctx.beginPath(); ctx.arc(starX, starY, starSize, 0, Math.PI * 2); ctx.fill(); } ctx.globalAlpha = 1;
        const blackHoleGradient = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 0.3); blackHoleGradient.addColorStop(0, '#000000'); blackHoleGradient.addColorStop(0.7, '#110022'); blackHoleGradient.addColorStop(1, '#220044'); ctx.fillStyle = blackHoleGradient; ctx.beginPath(); ctx.arc(0, 0, r * 0.3, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#ff00ff'; ctx.lineWidth = 2; ctx.globalAlpha = 0.6; ctx.beginPath(); ctx.ellipse(0, 0, r * 0.35, r * 0.15, 0, 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = 1;
        ctx.fillStyle = '#ff00ff'; ctx.shadowColor = '#ff00ff'; ctx.shadowBlur = 10; for (let i = 0; i < 12; i++) { const particleAngle = (i / 12) * Math.PI * 2 + state.time * 2; const particleDistance = r * (0.4 + Math.sin(state.time + i) * 0.2); const particleX = Math.cos(particleAngle) * particleDistance; const particleY = Math.sin(particleAngle) * particleDistance; ctx.globalAlpha = 0.7; ctx.beginPath(); ctx.arc(particleX, particleY, r * 0.03, 0, Math.PI * 2); ctx.fill(); } ctx.shadowBlur = 0; ctx.globalAlpha = 1;
        ctx.fillStyle = '#6600cc'; ctx.globalAlpha = 0.2; for (let i = 0; i < 8; i++) { const nebulaAngle = (i / 8) * Math.PI * 2; const nebulaDistance = r * 0.7; ctx.beginPath(); ctx.arc(Math.cos(nebulaAngle) * nebulaDistance, Math.sin(nebulaAngle) * nebulaDistance, r * 0.15, 0, Math.PI * 2); ctx.fill(); } ctx.globalAlpha = 1; ctx.restore();
      } else if (enemy.type === 'boss_void_emperor') {
        const r = enemy.radius;
        const auraGradient = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 1.2); auraGradient.addColorStop(0, 'rgba(68, 0, 136, 0.3)'); auraGradient.addColorStop(0.5, 'rgba(44, 0, 88, 0.2)'); auraGradient.addColorStop(1, 'rgba(0, 0, 0, 0)'); ctx.fillStyle = auraGradient; ctx.beginPath(); ctx.arc(0, 0, r * 1.2, 0, Math.PI * 2); ctx.fill();
        const bodyGradient = ctx.createLinearGradient(0, -r * 0.5, 0, r * 0.8); bodyGradient.addColorStop(0, '#550088'); bodyGradient.addColorStop(0.5, '#330066'); bodyGradient.addColorStop(1, '#220044'); ctx.fillStyle = bodyGradient; ctx.beginPath(); ctx.ellipse(0, r * 0.2, r * 0.5, r * 0.7, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#440066'; ctx.beginPath(); ctx.ellipse(-r * 0.5, r * 0.1, r * 0.2, r * 0.3, 0, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.ellipse(r * 0.5, r * 0.1, r * 0.2, r * 0.3, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#330055'; ctx.beginPath(); ctx.arc(0, -r * 0.4, r * 0.35, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#220044'; ctx.strokeStyle = '#8800ff'; ctx.lineWidth = 2; for (let i = 0; i < 5; i++) { const crownAngle = -Math.PI * 0.8 + (i / 4) * Math.PI * 0.8; const crownX = Math.cos(crownAngle) * r * 0.35; const crownY = -r * 0.5 + Math.sin(crownAngle) * r * 0.1; ctx.beginPath(); ctx.moveTo(crownX - r * 0.05, crownY); ctx.lineTo(crownX, crownY - r * 0.25); ctx.lineTo(crownX + r * 0.05, crownY); ctx.closePath(); ctx.fill(); ctx.stroke(); }
        ctx.fillStyle = '#ff00ff'; ctx.shadowColor = '#ff00ff'; ctx.shadowBlur = 10; for (let i = 0; i < 5; i++) { const gemAngle = -Math.PI * 0.8 + (i / 4) * Math.PI * 0.8; const gemX = Math.cos(gemAngle) * r * 0.35; const gemY = -r * 0.5 + Math.sin(gemAngle) * r * 0.1; ctx.beginPath(); ctx.arc(gemX, gemY - r * 0.15, r * 0.04, 0, Math.PI * 2); ctx.fill(); } ctx.shadowBlur = 0;
        ctx.fillStyle = '#ff0000'; ctx.shadowColor = '#ff0000'; ctx.shadowBlur = 15; ctx.beginPath(); ctx.arc(-r * 0.15, -r * 0.45, r * 0.08, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.arc(r * 0.15, -r * 0.45, r * 0.08, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#000000'; ctx.shadowBlur = 0; ctx.beginPath(); ctx.arc(-r * 0.15, -r * 0.45, r * 0.04, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.arc(r * 0.15, -r * 0.45, r * 0.04, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#440066'; ctx.lineWidth = 6; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(-r * 0.5, r * 0.2); ctx.quadraticCurveTo(-r * 0.7, r * 0.5, -r * 0.6, r * 0.8); ctx.stroke(); ctx.beginPath(); ctx.moveTo(r * 0.5, r * 0.2); ctx.quadraticCurveTo(r * 0.7, r * 0.5, r * 0.6, r * 0.8); ctx.stroke();
        ctx.strokeStyle = '#8800ff'; ctx.lineWidth = 3; for (let side = -1; side <= 1; side += 2) { for (let i = 0; i < 3; i++) { const clawX = side * r * 0.6; const clawY = r * 0.8; ctx.beginPath(); ctx.moveTo(clawX, clawY); ctx.lineTo(clawX + side * r * 0.1, clawY + r * 0.15); ctx.stroke(); } }
        ctx.strokeStyle = '#8800ff'; ctx.lineWidth = 2; ctx.globalAlpha = 0.5; for (let i = 0; i < 3; i++) { const symbolY = r * 0.1 + i * r * 0.2; ctx.beginPath(); ctx.arc(0, symbolY, r * 0.1, 0, Math.PI * 2); ctx.stroke(); ctx.beginPath(); ctx.moveTo(-r * 0.1, symbolY); ctx.lineTo(r * 0.1, symbolY); ctx.moveTo(0, symbolY - r * 0.1); ctx.lineTo(0, symbolY + r * 0.1); ctx.stroke(); } ctx.globalAlpha = 1;
        ctx.fillStyle = '#8800ff'; ctx.shadowColor = '#8800ff'; ctx.shadowBlur = 20; ctx.globalAlpha = 0.3 + Math.sin(state.time * 2) * 0.2; ctx.beginPath(); ctx.arc(0, r * 0.2, r * 0.15, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0; ctx.globalAlpha = 1;
      } else if (enemy.type === 'boss_cosmic_horror') {
        const r = enemy.radius;
        ctx.fillStyle = '#002244'; ctx.beginPath(); for (let i = 0; i < 12; i++) { const angle = (i / 12) * Math.PI * 2; const pulse = Math.sin(state.time * 2 + i * 0.5) * 0.15; const radius = r * (0.7 + pulse); const x = Math.cos(angle) * radius; const y = Math.sin(angle) * radius; if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); } ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#001122'; ctx.globalAlpha = 0.5; for (let i = 0; i < 15; i++) { const blobAngle = (i / 15) * Math.PI * 2 + state.time * 0.3; const blobDistance = r * (0.3 + Math.random() * 0.3); const blobX = Math.cos(blobAngle) * blobDistance; const blobY = Math.sin(blobAngle) * blobDistance; ctx.beginPath(); ctx.arc(blobX, blobY, r * 0.1, 0, Math.PI * 2); ctx.fill(); } ctx.globalAlpha = 1;
        for (let i = 0; i < 12; i++) { const eyeAngle = (i / 12) * Math.PI * 2 + state.time * 0.5; const eyeDistance = r * (0.2 + (i % 3) * 0.2); const eyeX = Math.cos(eyeAngle) * eyeDistance; const eyeY = Math.sin(eyeAngle) * eyeDistance; const eyeSize = r * 0.08 + Math.sin(state.time * 3 + i) * r * 0.02; ctx.fillStyle = '#ffff00'; ctx.shadowColor = '#ffff00'; ctx.shadowBlur = 8; ctx.beginPath(); ctx.arc(eyeX, eyeY, eyeSize, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#000000'; ctx.shadowBlur = 0; ctx.beginPath(); ctx.arc(eyeX, eyeY, eyeSize * 0.5, 0, Math.PI * 2); ctx.fill(); }
        ctx.strokeStyle = '#004488'; ctx.lineWidth = 4; ctx.lineCap = 'round'; for (let i = 0; i < 8; i++) { const tentacleAngle = (i / 8) * Math.PI * 2; const wave1 = Math.sin(state.time * 2 + i) * 0.4; const wave2 = Math.cos(state.time * 1.5 + i * 0.7) * 0.3; ctx.beginPath(); ctx.moveTo(Math.cos(tentacleAngle) * r * 0.6, Math.sin(tentacleAngle) * r * 0.6); ctx.bezierCurveTo(Math.cos(tentacleAngle + wave1) * r * 1.0, Math.sin(tentacleAngle + wave1) * r * 1.0, Math.cos(tentacleAngle + wave2) * r * 1.3, Math.sin(tentacleAngle + wave2) * r * 1.3, Math.cos(tentacleAngle + wave1 + wave2) * r * 1.5, Math.sin(tentacleAngle + wave1 + wave2) * r * 1.5); ctx.stroke(); ctx.fillStyle = '#0066aa'; for (let j = 0; j < 3; j++) { const t = (j + 1) / 4; const suckX = Math.cos(tentacleAngle + wave1 * t) * r * (0.6 + t * 0.9); const suckY = Math.sin(tentacleAngle + wave1 * t) * r * (0.6 + t * 0.9); ctx.beginPath(); ctx.arc(suckX, suckY, r * 0.04, 0, Math.PI * 2); ctx.fill(); } }
        ctx.fillStyle = '#000000'; ctx.beginPath(); ctx.arc(0, 0, r * 0.2, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffffff'; for (let i = 0; i < 8; i++) { const toothAngle = (i / 8) * Math.PI * 2; const toothX = Math.cos(toothAngle) * r * 0.2; const toothY = Math.sin(toothAngle) * r * 0.2; ctx.beginPath(); ctx.moveTo(toothX, toothY); ctx.lineTo(toothX + Math.cos(toothAngle) * r * 0.1, toothY + Math.sin(toothAngle) * r * 0.1); ctx.lineTo(toothX + Math.cos(toothAngle + 0.2) * r * 0.05, toothY + Math.sin(toothAngle + 0.2) * r * 0.05); ctx.closePath(); ctx.fill(); }
        ctx.strokeStyle = '#00aaff'; ctx.lineWidth = 2; for (let i = 0; i < 3; i++) { ctx.globalAlpha = 0.2 + Math.sin(state.time * 3 + i) * 0.1; ctx.beginPath(); ctx.arc(0, 0, r * (0.9 + i * 0.1), 0, Math.PI * 2); ctx.stroke(); } ctx.globalAlpha = 1;
        ctx.fillStyle = '#00ffff'; ctx.shadowColor = '#00ffff'; ctx.shadowBlur = 10; for (let i = 0; i < 20; i++) { const particleAngle = (i / 20) * Math.PI * 2 + state.time; const particleDistance = r * (0.8 + Math.sin(state.time * 2 + i) * 0.2); const particleX = Math.cos(particleAngle) * particleDistance; const particleY = Math.sin(particleAngle) * particleDistance; ctx.globalAlpha = 0.5 + Math.sin(state.time * 3 + i) * 0.3; ctx.beginPath(); ctx.arc(particleX, particleY, r * 0.02, 0, Math.PI * 2); ctx.fill(); } ctx.shadowBlur = 0; ctx.globalAlpha = 1;
      }
      ctx.fillStyle = '#333'; ctx.fillRect(-enemy.radius, -enemy.radius - 15, enemy.radius * 2, 8); ctx.fillStyle = '#ff0044'; ctx.fillRect(-enemy.radius, -enemy.radius - 15, enemy.radius * 2 * (enemy.hp / enemy.maxHp), 8);
    } else { ctx.beginPath(); ctx.arc(0, 0, enemy.radius, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#00000033'; ctx.beginPath(); ctx.arc(enemy.radius * 0.2, -enemy.radius * 0.2, enemy.radius * 0.4, 0, Math.PI * 2); ctx.fill(); }
    ctx.restore();
  }
  // Scie luminose dei proiettili (prima erano pallini piatti, quasi invisibili)
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const proj of state.projectiles) {
    const tr = proj.trail;
    if (!tr || tr.length < 2 || proj.type === 'lightning_bolt' || proj.type === 'meteor_proj' || !inView(proj.pos.x, proj.pos.y, 120)) continue; // saette e meteore hanno gia' la loro coda
    const w = Math.max(2, Math.min(proj.radius, 14));
    // scia affusolata: un'unica forma che si allarga dalla coda fino al proiettile
    ctx.fillStyle = proj.color; ctx.globalAlpha = proj.fromPlayer ? 0.42 : 0.34;
    const n = tr.length; let px = proj.pos.x - tr[n - 1].x, py = proj.pos.y - tr[n - 1].y;
    ctx.beginPath(); ctx.moveTo(tr[0].x, tr[0].y);
    const back: number[] = [];
    for (let k = 1; k <= n; k++) {
      const q = k < n ? tr[k] : proj.pos, o = tr[k - 1]; const dx = q.x - o.x, dy = q.y - o.y, d = Math.hypot(dx, dy);
      if (d > 0.01) { px = dx / d; py = dy / d; }
      const h = w * 0.75 * k / n; ctx.lineTo(q.x - py * h, q.y + px * h); back.push(q.x + py * h, q.y - px * h);
    }
    for (let k = back.length - 2; k >= 0; k -= 2) ctx.lineTo(back[k], back[k + 1]);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  for (const proj of state.projectiles) {
    // fuori dallo schermo non si disegna (la meteora si': la fiamma e il segno a terra arrivano lontano)
    if (proj.type !== 'meteor_proj' && !inView(proj.pos.x, proj.pos.y, proj.radius * 3 + 60)) continue;
    if (proj.shape && drawXmasProjectile(ctx, proj, state.time)) continue;
    if (!drawWeaponProjectile(ctx, proj, state)) drawBaseProjectile(ctx, proj, state);
  }
  // Particelle: scintille allungate nella direzione in cui volano
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
  for (const p of state.particles) {
    if (!inView(p.pos.x, p.pos.y, p.size + 12)) continue;
    const alpha = Math.min(1, p.life / p.maxLife);
    ctx.strokeStyle = p.color; ctx.globalAlpha = alpha; ctx.lineWidth = Math.max(0.6, p.size * alpha);
    ctx.beginPath(); ctx.moveTo(p.pos.x, p.pos.y); ctx.lineTo(p.pos.x - p.vel.x * 0.045 + 0.01, p.pos.y - p.vel.y * 0.045); ctx.stroke();
  }
  ctx.restore();
  drawFx(ctx, state, 'top', inView, f => drawEnemySprite(ctx, { id: 'fx', type: f.enemyType, pos: { x: f.x, y: f.y }, radius: f.size, color: f.color, isBoss: true, hp: 1 } as Enemy, state));
  if (showDamageNumbers) {
    ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    for (const dmgNum of state.damageNumbers) {
      const life = dmgNum.lifetime / dmgNum.maxLifetime; const age = 1 - life;
      const pop = age < 0.12 ? 1 + (0.12 - age) * 4 : 1; // compare un po' piu' grande e si assesta
      const fontSize = (dmgNum.isCrit ? 20 : 13) * pop;
      ctx.globalAlpha = Math.min(1, life * 2.2);
      ctx.font = `800 ${fontSize.toFixed(1)}px "Exo 2", system-ui, sans-serif`;
      const txt = Math.floor(dmgNum.value).toString();
      ctx.lineWidth = dmgNum.isCrit ? 4 : 3; ctx.strokeStyle = 'rgba(6, 6, 20, 0.85)';
      ctx.strokeText(txt, dmgNum.pos.x, dmgNum.pos.y);
      ctx.fillStyle = dmgNum.isCrit ? '#ffd84a' : lightenColor(dmgNum.color);
      ctx.fillText(txt, dmgNum.pos.x, dmgNum.pos.y);
      if (dmgNum.isCrit) { ctx.font = '800 9px "Exo 2", system-ui, sans-serif'; ctx.lineWidth = 3; ctx.strokeText('CRIT', dmgNum.pos.x, dmgNum.pos.y - fontSize * 0.75); ctx.fillStyle = '#ff9d3a'; ctx.fillText('CRIT', dmgNum.pos.x, dmgNum.pos.y - fontSize * 0.75); }
    }
    ctx.restore();
  }
  for (const pool of state.nebulaPools) { if (pool.kind) drawSpecialPool(ctx, pool, state); else drawPool(ctx, pool, state); }
  for (const zone of state.stormHitboxes) drawStormZone(ctx, zone, state.time);
  drawSwords(ctx, state);
  const orbitingSatellitesAbility = player.abilities.find(a => a.type === 'orbiting_satellites');
  if (orbitingSatellitesAbility) {
    const lvl = powerLevel(orbitingSatellitesAbility);
    drawSatellites(ctx, player.pos, { count: getSatelliteCount(player, lvl), speed: 2 * (1 + player.projectileSpeedBonus), distance: Math.min((70 + lvl * 10) * (1 + player.areaBonus), 200), radius: 15 * (1 + player.areaBonus), color: orbitingSatellitesAbility.color }, state.time);
  }
  drawProbes(ctx, state);
  drawEvolvedOverlays(ctx, state);
  const gravityFieldAbility = player.abilities.find(a => a.type === 'gravity_field');
  if (gravityFieldAbility) drawGravityField(ctx, player.pos, (150 + Math.min(powerLevel(gravityFieldAbility), 10) * 20) * (1 + player.areaBonus), gravityFieldAbility.color, state.time, !!state.lowFx);
  if (player.shieldHits > 0) drawShield(ctx, player.pos, player.shieldHits, player.abilities.find(a => a.type === 'energy_shield')?.color || '#00ff88', state.time);
  drawBossHazards(ctx, state, 'top');
  ctx.save(); ctx.translate(player.pos.x, player.pos.y);
  const flash = player.invincibleTimer > 0 && Math.sin(state.time * 30) > 0;
  // Alone sotto la nave: la si ritrova a colpo d'occhio anche in mezzo a tanti nemici
  if (!flash) {
    const pr = player.radius;
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const halo = ctx.createRadialGradient(0, 0, pr * 0.4, 0, 0, pr * 2.6);
    halo.addColorStop(0, 'rgba(80, 220, 255, 0.22)'); halo.addColorStop(1, 'rgba(80, 220, 255, 0)');
    ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(0, 0, pr * 2.6, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(120, 235, 255, 0.45)'; ctx.lineWidth = 1.5; ctx.setLineDash([6, 8]);
    ctx.lineDashOffset = -state.time * 18;
    ctx.beginPath(); ctx.arc(0, 0, pr * 2.15, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]); ctx.restore();
  }
  if (!flash) { 
    const speed = Math.sqrt(player.vel.x * player.vel.x + player.vel.y * player.vel.y); 
    let shipAngle = 0; 
    if (speed > 10) shipAngle = Math.atan2(player.vel.x, -player.vel.y); 
    ctx.rotate(shipAngle); 
    // Detailed ship rendering for all 26 ships
    const r = player.radius;
    const ship = player.currentShip;
    
    const shipSprite = getShipSprite(ship);
    if (shipSprite) {
      // Immagine dell'astronave (public/assets/ships). Se manca, si usa il disegno vettoriale qui sotto.
      const shipSize = r * 3.4;
      ctx.shadowColor = 'rgba(0, 200, 255, 0.35)'; ctx.shadowBlur = 12;
      // contorno chiaro: molte navi sono scure e si perdevano tra nemici ed effetti
      const rim = rimmed(shipSprite, '#a8f4ff'), rs = shipSize * (1 + RIM_PAD * 2);
      if (rim) drawSprite(ctx, rim, -rs / 2, -rs / 2, rs, rs); else drawSprite(ctx, shipSprite, -shipSize / 2, -shipSize / 2, shipSize, shipSize);
      ctx.shadowBlur = 0;
    } else if (ship === 'fire_ship') {
      // G'quan Heavy Cruiser - corpo allungato con fiamme
      ctx.fillStyle = '#cc3300'; ctx.beginPath(); ctx.ellipse(0, 0, r * 0.5, r * 1.2, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#ff4400'; ctx.lineWidth = 1.2; ctx.stroke();
      ctx.fillStyle = '#ff5500'; ctx.beginPath(); ctx.moveTo(0, -r * 1.2); ctx.lineTo(-r * 0.25, -r * 0.8); ctx.lineTo(r * 0.25, -r * 0.8); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#aa2200'; ctx.beginPath(); ctx.moveTo(-r * 0.5, -r * 0.3); ctx.lineTo(-r * 1.5, 0); ctx.lineTo(-r * 1.3, r * 0.4); ctx.lineTo(-r * 0.5, r * 0.2); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(r * 0.5, -r * 0.3); ctx.lineTo(r * 1.5, 0); ctx.lineTo(r * 1.3, r * 0.4); ctx.lineTo(r * 0.5, r * 0.2); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ff6600'; ctx.beginPath(); ctx.ellipse(0, r * 1.1, r * 0.4, r * 0.25, 0, 0, Math.PI * 2); ctx.fill();
      const flameOffset = Math.sin(state.time * 10) * r * 0.1;
      ctx.fillStyle = '#ff4400'; ctx.globalAlpha = 0.7; ctx.beginPath(); ctx.moveTo(-r * 0.3, r * 1.3); ctx.quadraticCurveTo(-r * 0.1, r * 1.6 + flameOffset, 0, r * 1.8 + flameOffset); ctx.quadraticCurveTo(r * 0.1, r * 1.6 + flameOffset, r * 0.3, r * 1.3); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffcc00'; ctx.globalAlpha = 0.8; ctx.beginPath(); ctx.moveTo(-r * 0.15, r * 1.3); ctx.quadraticCurveTo(-r * 0.05, r * 1.5 + flameOffset, 0, r * 1.6 + flameOffset); ctx.quadraticCurveTo(r * 0.05, r * 1.5 + flameOffset, r * 0.15, r * 1.3); ctx.closePath(); ctx.fill(); ctx.globalAlpha = 1;
      ctx.fillStyle = '#ffcc00'; ctx.shadowColor = '#ffcc00'; ctx.shadowBlur = 6; ctx.beginPath(); ctx.arc(0, -r * 0.3, r * 0.12, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;
    } else if (ship === 'starter') {
      // Romulan Warbird Valdore - elegante e affusolato
      ctx.fillStyle = '#2a4a2a'; ctx.beginPath(); ctx.ellipse(0, 0, r * 0.4, r * 1.0, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#1a3a1a'; ctx.lineWidth = 1.2; ctx.stroke();
      ctx.fillStyle = '#1a3a1a'; ctx.beginPath(); ctx.moveTo(-r * 0.4, -r * 0.2); ctx.quadraticCurveTo(-r * 1.2, -r * 0.5, -r * 1.5, -r * 1.0); ctx.quadraticCurveTo(-r * 1.3, -r * 1.1, -r * 1.1, -r * 0.9); ctx.quadraticCurveTo(-r * 0.8, -r * 0.5, -r * 0.3, -r * 0.1); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(r * 0.4, -r * 0.2); ctx.quadraticCurveTo(r * 1.2, -r * 0.5, r * 1.5, -r * 1.0); ctx.quadraticCurveTo(r * 1.3, -r * 1.1, r * 1.1, -r * 0.9); ctx.quadraticCurveTo(r * 0.8, -r * 0.5, r * 0.3, -r * 0.1); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#00ff00'; ctx.shadowColor = '#00ff00'; ctx.shadowBlur = 10; ctx.beginPath(); ctx.ellipse(0, r * 1.0, r * 0.18, r * 0.12, 0, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;
      ctx.fillStyle = '#88ff88'; ctx.globalAlpha = 0.6; ctx.beginPath(); ctx.ellipse(0, -r * 0.4, r * 0.15, r * 0.1, 0, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
    } else if (ship === 'laser_ship') {
      // Cylon Basestar - forma a diamante con occhio rosso
      ctx.fillStyle = '#8a1a1a'; ctx.beginPath(); ctx.moveTo(0, -r * 1.2); ctx.lineTo(r * 1.2, 0); ctx.lineTo(0, r * 1.2); ctx.lineTo(-r * 1.2, 0); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#aa2222'; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.fillStyle = '#6a0a0a'; ctx.beginPath(); ctx.moveTo(0, -r * 0.8); ctx.lineTo(r * 0.8, 0); ctx.lineTo(0, r * 0.8); ctx.lineTo(-r * 0.8, 0); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#ff3333'; ctx.lineWidth = 1; ctx.globalAlpha = 0.7; ctx.beginPath(); ctx.moveTo(0, -r * 1.2); ctx.lineTo(0, r * 1.2); ctx.stroke(); ctx.beginPath(); ctx.moveTo(-r * 1.2, 0); ctx.lineTo(r * 1.2, 0); ctx.stroke(); ctx.globalAlpha = 1;
      const corners = [{ x: 0, y: -r * 1.2 }, { x: r * 1.2, y: 0 }, { x: 0, y: r * 1.2 }, { x: -r * 1.2, y: 0 }];
      corners.forEach(c => { ctx.fillStyle = '#ff0000'; ctx.shadowColor = '#ff0000'; ctx.shadowBlur = 8; ctx.beginPath(); ctx.arc(c.x, c.y, r * 0.08, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0; });
      ctx.fillStyle = '#ff0000'; ctx.shadowColor = '#ff0000'; ctx.shadowBlur = 15; ctx.beginPath(); ctx.arc(0, 0, r * 0.25, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#ffffff'; ctx.globalAlpha = 0.6; ctx.beginPath(); ctx.arc(0, 0, r * 0.15, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1; ctx.shadowBlur = 0;
    } else if (ship === 'electric_ship') {
      // Klingon IKS Negh'Var - gobba centrale con ali a V
      ctx.fillStyle = '#5a5a5a'; ctx.beginPath(); ctx.ellipse(0, -r * 0.1, r * 0.6, r * 0.9, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#3a3a3a'; ctx.lineWidth = 1.2; ctx.stroke();
      ctx.fillStyle = '#4a4a4a'; ctx.beginPath(); ctx.moveTo(-r * 0.6, r * 0.1); ctx.lineTo(-r * 1.8, r * 0.6); ctx.lineTo(-r * 1.6, r * 1.0); ctx.lineTo(-r * 0.4, r * 0.6); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(r * 0.6, r * 0.1); ctx.lineTo(r * 1.8, r * 0.6); ctx.lineTo(r * 1.6, r * 1.0); ctx.lineTo(r * 0.4, r * 0.6); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffff00'; ctx.shadowColor = '#ffff00'; ctx.shadowBlur = 10; ctx.beginPath(); ctx.arc(-r * 0.175, r * 1.2, r * 0.12, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.arc(r * 0.175, r * 1.2, r * 0.12, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;
      ctx.fillStyle = '#ffcc00'; ctx.shadowColor = '#ffcc00'; ctx.shadowBlur = 8; ctx.beginPath(); ctx.arc(0, -r * 0.4, r * 0.15, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;
    } else if (ship === 'nuclear_ship') {
      // Breen Warship - esagonale con reattore nucleare
      ctx.fillStyle = '#2a3a4a'; ctx.beginPath(); ctx.moveTo(0, -r * 0.9); ctx.lineTo(r * 0.8, -r * 0.4); ctx.lineTo(r * 0.8, r * 0.4); ctx.lineTo(0, r * 0.9); ctx.lineTo(-r * 0.8, r * 0.4); ctx.lineTo(-r * 0.8, -r * 0.4); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#1a2a3a'; ctx.lineWidth = 1.2; ctx.stroke();
      ctx.fillStyle = '#1a2a3a'; ctx.fillRect(-r * 1.3, -r * 0.3, r * 0.5, r * 0.8); ctx.fillRect(r * 0.8, -r * 0.3, r * 0.5, r * 0.8);
      ctx.fillStyle = '#00ff00'; ctx.shadowColor = '#00ff00'; ctx.shadowBlur = 15; ctx.beginPath(); ctx.arc(0, 0, r * 0.35, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#88ff88'; ctx.beginPath(); ctx.arc(0, 0, r * 0.25, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(0, 0, r * 0.12, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;
      ctx.fillStyle = '#00ccff'; ctx.shadowColor = '#00ccff'; ctx.shadowBlur = 10; ctx.beginPath(); ctx.arc(-r * 0.25, r * 0.9, r * 0.15, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.arc(r * 0.25, r * 0.9, r * 0.15, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;
    } else if (ship === 'shadow_ship') {
      // Romulano Bird of Prey - ali a uccello da preda
      ctx.fillStyle = '#2a4a2a'; ctx.beginPath(); ctx.ellipse(0, 0, r * 0.6, r * 1.0, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#1a3a1a'; ctx.lineWidth = 1; ctx.stroke();
      ctx.fillStyle = '#1a3a1a'; ctx.beginPath(); ctx.moveTo(-r * 0.6, 0); ctx.lineTo(-r * 1.8, -r * 0.6); ctx.lineTo(-r * 1.6, r * 0.3); ctx.lineTo(-r * 0.5, r * 0.3); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(r * 0.6, 0); ctx.lineTo(r * 1.8, -r * 0.6); ctx.lineTo(r * 1.6, r * 0.3); ctx.lineTo(r * 0.5, r * 0.3); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#00ff00'; ctx.shadowColor = '#00ff00'; ctx.shadowBlur = 10; ctx.beginPath(); ctx.arc(-r * 0.2, r * 0.9, r * 0.12, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.arc(r * 0.2, r * 0.9, r * 0.12, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;
      ctx.fillStyle = '#88ff88'; ctx.globalAlpha = 0.6; ctx.beginPath(); ctx.ellipse(0, -r * 0.3, r * 0.2, r * 0.12, 0, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
    } else if (ship === 'bio_ship') {
      // Klingon Bird of Prey biologico - texture organica
      ctx.fillStyle = '#3a2a2a'; ctx.beginPath(); ctx.ellipse(0, 0, r * 0.55, r * 0.8, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#2a1a1a'; ctx.lineWidth = 1; ctx.stroke();
      ctx.strokeStyle = '#4a3a3a'; ctx.lineWidth = 0.5; ctx.globalAlpha = 0.6;
      for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(-r * 0.3, -r * 0.4 + i * r * 0.2); ctx.quadraticCurveTo(0, -r * 0.5 + i * r * 0.2, r * 0.3, -r * 0.4 + i * r * 0.2); ctx.stroke(); }
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#2a1a1a'; ctx.beginPath(); ctx.moveTo(-r * 0.5, r * 0.2); ctx.quadraticCurveTo(-r * 1.2, r * 0.3, -r * 1.5, r * 0.8); ctx.quadraticCurveTo(-r * 1.4, r * 1.0, -r * 1.3, r * 1.0); ctx.quadraticCurveTo(-r * 0.8, r * 0.7, -r * 0.3, r * 0.5); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(r * 0.5, r * 0.2); ctx.quadraticCurveTo(r * 1.2, r * 0.3, r * 1.5, r * 0.8); ctx.quadraticCurveTo(r * 1.4, r * 1.0, r * 1.3, r * 1.0); ctx.quadraticCurveTo(r * 0.8, r * 0.7, r * 0.3, r * 0.5); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ff3300'; ctx.shadowColor = '#ff3300'; ctx.shadowBlur = 8; ctx.beginPath(); ctx.arc(-r * 0.2, r * 0.85, r * 0.09, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.arc(r * 0.2, r * 0.85, r * 0.09, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;
      ctx.fillStyle = '#ff6600'; ctx.shadowColor = '#ff6600'; ctx.shadowBlur = 6; ctx.beginPath(); ctx.arc(0, -r * 0.3, r * 0.12, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;
    } else if (ship === 'tie_fighter_ship') {
      // TIE Fighter - pannelli esagonali con cabina sferica
      ctx.fillStyle = '#2a2a2a'; ctx.beginPath(); ctx.moveTo(-r * 1.5, -r * 1.2); ctx.lineTo(-r * 0.9, -r * 0.9); ctx.lineTo(-r * 0.9, r * 0.9); ctx.lineTo(-r * 1.5, r * 1.2); ctx.lineTo(-r * 2.1, r * 0.9); ctx.lineTo(-r * 2.1, -r * 0.9); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#444444'; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(r * 1.5, -r * 1.2); ctx.lineTo(r * 0.9, -r * 0.9); ctx.lineTo(r * 0.9, r * 0.9); ctx.lineTo(r * 1.5, r * 1.2); ctx.lineTo(r * 2.1, r * 0.9); ctx.lineTo(r * 2.1, -r * 0.9); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#3a3a3a'; ctx.fillRect(-r * 0.9, -r * 0.15, r * 0.6, r * 0.3); ctx.fillRect(r * 0.3, -r * 0.15, r * 0.6, r * 0.3);
      ctx.fillStyle = '#1a1a1a'; ctx.beginPath(); ctx.arc(0, 0, r * 0.5, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = '#444444'; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.fillStyle = '#00aaff'; ctx.shadowColor = '#00aaff'; ctx.shadowBlur = 8; ctx.beginPath(); ctx.arc(0, -r * 0.1, r * 0.25, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#66ccff'; ctx.beginPath(); ctx.arc(0, -r * 0.1, r * 0.15, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;
    } else if (ship === 'viper_ship') {
      // Viper - corpo allungato con ali a V e scia motore
      ctx.fillStyle = '#5a5a5a'; ctx.beginPath(); ctx.ellipse(0, 0, r * 0.35, r * 1.1, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#777777'; ctx.lineWidth = 1; ctx.stroke();
      ctx.fillStyle = '#4a4a4a'; ctx.beginPath(); ctx.moveTo(-r * 0.35, -r * 0.3); ctx.lineTo(-r * 1.5, -r * 0.7); ctx.lineTo(-r * 1.3, -r * 0.3); ctx.lineTo(-r * 0.35, r * 0.1); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(r * 0.35, -r * 0.3); ctx.lineTo(r * 1.5, -r * 0.7); ctx.lineTo(r * 1.3, -r * 0.3); ctx.lineTo(r * 0.35, r * 0.1); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#00ccff'; ctx.shadowColor = '#00ccff'; ctx.shadowBlur = 10; ctx.beginPath(); ctx.ellipse(0, r * 1.1, r * 0.25, r * 0.12, 0, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;
      const trailOffset = Math.sin(state.time * 10) * r * 0.1;
      ctx.fillStyle = '#00aaff'; ctx.globalAlpha = 0.5; ctx.beginPath(); ctx.moveTo(-r * 0.15, r * 1.2); ctx.quadraticCurveTo(0, r * 1.6 + trailOffset, r * 0.15, r * 1.2); ctx.closePath(); ctx.fill(); ctx.globalAlpha = 1;
      ctx.fillStyle = '#88ccff'; ctx.globalAlpha = 0.6; ctx.beginPath(); ctx.ellipse(0, -r * 0.4, r * 0.18, r * 0.25, 0, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
    } else if (ship === 'federation_ship') {
      // Enterprise - disco saucer con gondole warp
      ctx.fillStyle = '#cccccc'; ctx.beginPath(); ctx.ellipse(0, -r * 0.3, r * 1.1, r * 0.6, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#999999'; ctx.lineWidth = 1; ctx.stroke();
      ctx.fillStyle = '#dddddd'; ctx.beginPath(); ctx.ellipse(0, -r * 0.4, r * 0.35, r * 0.25, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#00aaff'; ctx.shadowColor = '#00aaff'; ctx.shadowBlur = 6;
      [-0.4, 0, 0.4].forEach(pos => { ctx.beginPath(); ctx.arc(r * pos, -r * 0.3, r * 0.06, 0, Math.PI * 2); ctx.fill(); });
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#bbbbbb'; ctx.fillRect(-r * 0.12, -r * 0.1, r * 0.24, r * 0.5);
      ctx.fillStyle = '#aaaaaa'; ctx.beginPath(); ctx.ellipse(0, r * 0.6, r * 0.5, r * 0.3, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#999999'; ctx.beginPath(); ctx.roundRect(-r * 1.3, r * 0.3, r * 0.7, r * 0.2, r * 0.1); ctx.fill();
      ctx.beginPath(); ctx.roundRect(r * 0.6, r * 0.3, r * 0.7, r * 0.2, r * 0.1); ctx.fill();
      ctx.fillStyle = '#ff3300'; ctx.shadowColor = '#ff3300'; ctx.shadowBlur = 8; ctx.beginPath(); ctx.arc(-r * 1.25, r * 0.4, r * 0.12, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.arc(r * 1.25, r * 0.4, r * 0.12, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;
    } else if (ship === 'mechanical_ship') {
      // Nave meccanica - forma geometrica con ingranaggi
      ctx.fillStyle = '#666666'; ctx.fillRect(-r * 0.6, -r * 0.8, r * 1.2, r * 1.6);
      ctx.strokeStyle = '#888888'; ctx.lineWidth = 2; ctx.strokeRect(-r * 0.6, -r * 0.8, r * 1.2, r * 1.6);
      ctx.fillStyle = '#ff8800'; ctx.beginPath(); ctx.arc(0, 0, r * 0.3, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#ff8800'; ctx.lineWidth = 2;
      for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + state.time * 2; ctx.beginPath(); ctx.moveTo(Math.cos(a) * r * 0.3, Math.sin(a) * r * 0.3); ctx.lineTo(Math.cos(a) * r * 0.5, Math.sin(a) * r * 0.5); ctx.stroke(); }
      ctx.fillStyle = '#ffaa00'; ctx.shadowColor = '#ffaa00'; ctx.shadowBlur = 8; ctx.beginPath(); ctx.arc(0, 0, r * 0.15, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;
    } else if (ship === 'photon_ship') {
      ctx.fillStyle = '#ff3333'; ctx.beginPath(); ctx.moveTo(0, -r * 1.2); ctx.lineTo(-r * 0.6, r * 0.2); ctx.lineTo(-r * 0.3, r * 0.8); ctx.lineTo(0, r * 0.5); ctx.lineTo(r * 0.3, r * 0.8); ctx.lineTo(r * 0.6, r * 0.2); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ff0000'; ctx.shadowColor = '#ff0000'; ctx.shadowBlur = 10; ctx.beginPath(); ctx.arc(0, -r * 0.3, r * 0.2, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;
      ctx.fillStyle = '#ff6666'; ctx.beginPath(); ctx.moveTo(-r * 0.6, r * 0.2); ctx.lineTo(-r * 1.0, r * 0.4); ctx.lineTo(-r * 0.8, r * 0.6); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(r * 0.6, r * 0.2); ctx.lineTo(r * 1.0, r * 0.4); ctx.lineTo(r * 0.8, r * 0.6); ctx.closePath(); ctx.fill();
    } else if (ship === 'ion_ship') {
      ctx.fillStyle = '#3333ff'; ctx.beginPath(); ctx.moveTo(0, -r * 1.2); ctx.lineTo(-r * 0.7, r * 0.1); ctx.lineTo(-r * 0.4, r * 0.8); ctx.lineTo(0, r * 0.5); ctx.lineTo(r * 0.4, r * 0.8); ctx.lineTo(r * 0.7, r * 0.1); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#6666ff'; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.fillStyle = '#0000ff'; ctx.shadowColor = '#4444ff'; ctx.shadowBlur = 12; ctx.beginPath(); ctx.arc(0, -r * 0.2, r * 0.2, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;
      // Effetto elettrico
      ctx.strokeStyle = '#88aaff'; ctx.lineWidth = 1; ctx.globalAlpha = 0.6;
      for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo((Math.random() - 0.5) * r, -r * 0.5); ctx.lineTo((Math.random() - 0.5) * r, r * 0.3); ctx.stroke(); }
      ctx.globalAlpha = 1;
    } else if (ship === 'drone_ship') {
      ctx.fillStyle = '#ffaa00'; ctx.fillRect(-r * 0.5, -r * 0.6, r * 1.0, r * 1.2);
      ctx.strokeStyle = '#ffcc44'; ctx.lineWidth = 1.5; ctx.strokeRect(-r * 0.5, -r * 0.6, r * 1.0, r * 1.2);
      ctx.fillStyle = '#ff8800';
      for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(-r * 0.2 + i * r * 0.2, -r * 0.2, r * 0.12, 0, Math.PI * 2); ctx.fill(); }
      ctx.fillStyle = '#ffcc00'; ctx.shadowColor = '#ffcc00'; ctx.shadowBlur = 6; ctx.beginPath(); ctx.arc(0, r * 0.2, r * 0.15, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;
    } else if (ship === 'gravity_ship') {
      ctx.fillStyle = '#aa00ff'; ctx.globalAlpha = 0.3; ctx.beginPath(); ctx.arc(0, 0, r * 1.2, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
      ctx.fillStyle = '#8800cc'; ctx.beginPath(); ctx.moveTo(0, -r * 1.0); ctx.lineTo(-r * 0.4, r * 0.2); ctx.lineTo(0, r * 1.0); ctx.lineTo(r * 0.4, r * 0.2); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#aa00ff'; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = '#cc44ff'; ctx.shadowColor = '#cc44ff'; ctx.shadowBlur = 15; ctx.beginPath(); ctx.arc(0, 0, r * 0.2, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;
      // Anelli gravitazionali rotanti
      ctx.strokeStyle = '#aa00ff'; ctx.lineWidth = 1; ctx.globalAlpha = 0.5;
      for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.ellipse(0, 0, r * (0.5 + i * 0.25), r * 0.15, state.time * 2 + i, 0, Math.PI * 2); ctx.stroke(); }
      ctx.globalAlpha = 1;
    } else if (ship === 'void_ship') {
      ctx.fillStyle = '#660066'; ctx.beginPath(); ctx.moveTo(0, -r * 1.2); ctx.lineTo(-r * 0.5, r * 0.1); ctx.lineTo(-r * 0.3, r * 0.8); ctx.lineTo(0, r * 0.5); ctx.lineTo(r * 0.3, r * 0.8); ctx.lineTo(r * 0.5, r * 0.1); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#880088'; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.fillStyle = '#ff00ff'; ctx.shadowColor = '#ff00ff'; ctx.shadowBlur = 12; ctx.beginPath(); ctx.arc(0, -r * 0.2, r * 0.15, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;
      // Effetto void
      ctx.strokeStyle = '#aa00aa'; ctx.lineWidth = 1; ctx.globalAlpha = 0.4;
      for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2 + state.time; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * r * 1.5, Math.sin(a) * r * 1.5); ctx.stroke(); }
      ctx.globalAlpha = 1;
    } else if (ship === 'cryo_ship') {
      ctx.fillStyle = '#00ffff'; ctx.beginPath(); ctx.moveTo(0, -r * 1.2); ctx.lineTo(-r * 0.6, r * 0.1); ctx.lineTo(-r * 0.3, r * 0.8); ctx.lineTo(0, r * 0.5); ctx.lineTo(r * 0.3, r * 0.8); ctx.lineTo(r * 0.6, r * 0.1); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#88ffff'; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.fillStyle = '#ffffff'; ctx.shadowColor = '#00ffff'; ctx.shadowBlur = 15; ctx.beginPath(); ctx.arc(0, -r * 0.2, r * 0.2, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;
      // Cristalli di ghiaccio
      ctx.strokeStyle = '#aaffff'; ctx.lineWidth = 1; ctx.globalAlpha = 0.6;
      for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; const d = r * 0.8; ctx.beginPath(); ctx.moveTo(Math.cos(a) * d * 0.5, Math.sin(a) * d * 0.5); ctx.lineTo(Math.cos(a) * d, Math.sin(a) * d); ctx.stroke(); }
      ctx.globalAlpha = 1;
    } else if (ship === 'shield_ship') {
      ctx.fillStyle = '#00ff88'; ctx.globalAlpha = 0.2; ctx.beginPath(); ctx.arc(0, 0, r * 1.3, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
      ctx.strokeStyle = '#00ff88'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, r * 1.3, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#00cc66'; ctx.beginPath(); ctx.moveTo(0, -r * 0.8); ctx.lineTo(-r * 0.5, r * 0.3); ctx.lineTo(0, r * 0.8); ctx.lineTo(r * 0.5, r * 0.3); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#00ff88'; ctx.shadowColor = '#00ff88'; ctx.shadowBlur = 10; ctx.beginPath(); ctx.arc(0, 0, r * 0.2, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;
    } else if (ship === 'asteroid_ship') {
      ctx.fillStyle = '#886644'; ctx.beginPath();
      for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; const rad = r * (0.8 + Math.sin(i * 3.7) * 0.2); if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad); else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad); }
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#664422'; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = '#664422'; ctx.beginPath(); ctx.arc(-r * 0.3, -r * 0.2, r * 0.15, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(r * 0.2, r * 0.3, r * 0.12, 0, Math.PI * 2); ctx.fill();
    } else if (ship === 'kinetic_ship') {
      ctx.fillStyle = '#ff8800'; ctx.beginPath(); ctx.moveTo(0, -r * 1.2); ctx.lineTo(-r * 0.4, r * 0.1); ctx.lineTo(-r * 0.6, r * 0.8); ctx.lineTo(0, r * 0.5); ctx.lineTo(r * 0.6, r * 0.8); ctx.lineTo(r * 0.4, r * 0.1); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#ffaa44'; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.fillStyle = '#ffcc00'; ctx.shadowColor = '#ffcc00'; ctx.shadowBlur = 8; ctx.beginPath(); ctx.arc(0, -r * 0.3, r * 0.12, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;
      // Scia cinetica
      ctx.fillStyle = '#ff6600'; ctx.globalAlpha = 0.4; ctx.beginPath(); ctx.moveTo(-r * 0.2, r * 0.8); ctx.lineTo(0, r * 1.5); ctx.lineTo(r * 0.2, r * 0.8); ctx.closePath(); ctx.fill(); ctx.globalAlpha = 1;
    } else if (ship === 'meteor_ship') {
      ctx.fillStyle = '#ff6600'; ctx.beginPath(); ctx.arc(0, 0, r * 0.8, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffaa00'; ctx.shadowColor = '#ff6600'; ctx.shadowBlur = 15; ctx.beginPath(); ctx.arc(0, 0, r * 0.4, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;
      // Scia di fuoco
      ctx.fillStyle = '#ff4400'; ctx.globalAlpha = 0.6;
      for (let i = 0; i < 5; i++) { const offset = Math.sin(state.time * 8 + i) * r * 0.2; ctx.beginPath(); ctx.moveTo(-r * 0.3 + i * r * 0.15, r * 0.6); ctx.lineTo(offset, r * 1.5 + i * r * 0.1); ctx.lineTo(r * 0.1 + i * r * 0.15, r * 0.6); ctx.closePath(); ctx.fill(); }
      ctx.globalAlpha = 1;
    } else if (ship === 'boomerang_ship') {
      ctx.fillStyle = '#aaaaff'; ctx.beginPath(); ctx.arc(0, 0, r * 0.8, Math.PI * 0.8, Math.PI * 2.2); ctx.lineTo(0, 0); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#ccccff'; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = '#ffffff'; ctx.shadowColor = '#aaaaff'; ctx.shadowBlur = 10; ctx.beginPath(); ctx.arc(0, 0, r * 0.2, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;
    } else if (ship === 'quantum_ship') {
      ctx.fillStyle = '#44ffff'; ctx.beginPath(); ctx.moveTo(0, -r * 1.0); ctx.lineTo(-r * 0.8, 0); ctx.lineTo(0, r * 1.0); ctx.lineTo(r * 0.8, 0); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#88ffff'; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.fillStyle = '#ffffff'; ctx.shadowColor = '#44ffff'; ctx.shadowBlur = 15; ctx.beginPath(); ctx.arc(0, 0, r * 0.2, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;
      // Effetto quantum
      ctx.strokeStyle = '#44ffff'; ctx.lineWidth = 1; ctx.globalAlpha = 0.3;
      for (let i = 0; i < 4; i++) { const scale = 0.5 + i * 0.2; ctx.beginPath(); ctx.moveTo(0, -r * scale); ctx.lineTo(-r * scale * 0.8, 0); ctx.lineTo(0, r * scale); ctx.lineTo(r * scale * 0.8, 0); ctx.closePath(); ctx.stroke(); }
      ctx.globalAlpha = 1;
    } else if (ship === 'blackhole_ship') {
      ctx.fillStyle = '#000000'; ctx.beginPath(); ctx.arc(0, 0, r * 0.9, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.globalAlpha = 0.3; ctx.beginPath(); ctx.arc(0, 0, r * 0.9, 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = 1;
      ctx.strokeStyle = '#888888'; ctx.lineWidth = 1; ctx.globalAlpha = 0.5; ctx.beginPath(); ctx.arc(0, 0, r * 0.6, 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = 1;
      // Disco di accrescimento
      ctx.strokeStyle = '#ff8800'; ctx.lineWidth = 2; ctx.globalAlpha = 0.6;
      ctx.beginPath(); ctx.ellipse(0, 0, r * 1.2, r * 0.3, state.time, 0, Math.PI * 2); ctx.stroke();
      ctx.globalAlpha = 1;
    } else if (ship === 'probe_x_ship') {
      ctx.fillStyle = '#ff2222'; ctx.beginPath(); ctx.arc(0, -r * 0.2, r * 0.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#cc0000'; ctx.fillRect(-r * 0.25, r * 0.2, r * 0.5, r * 0.6);
      ctx.fillStyle = '#ffffff'; ctx.shadowColor = '#ff0000'; ctx.shadowBlur = 8; ctx.beginPath(); ctx.arc(0, -r * 0.2, r * 0.2, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;
      ctx.fillStyle = '#ff4444'; ctx.beginPath(); ctx.moveTo(-r * 0.4, r * 0.4); ctx.lineTo(-r * 0.6, r * 0.6); ctx.lineTo(-r * 0.4, r * 0.7); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(r * 0.4, r * 0.4); ctx.lineTo(r * 0.6, r * 0.6); ctx.lineTo(r * 0.4, r * 0.7); ctx.closePath(); ctx.fill();
    } else if (ship === 'probe_y_ship') {
      ctx.fillStyle = '#2222ff'; ctx.beginPath(); ctx.arc(0, -r * 0.2, r * 0.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#0000cc'; ctx.fillRect(-r * 0.25, r * 0.2, r * 0.5, r * 0.6);
      ctx.fillStyle = '#ffffff'; ctx.shadowColor = '#0000ff'; ctx.shadowBlur = 8; ctx.beginPath(); ctx.arc(0, -r * 0.2, r * 0.2, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;
      ctx.fillStyle = '#4444ff'; ctx.beginPath(); ctx.moveTo(-r * 0.4, r * 0.4); ctx.lineTo(-r * 0.6, r * 0.6); ctx.lineTo(-r * 0.4, r * 0.7); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(r * 0.4, r * 0.4); ctx.lineTo(r * 0.6, r * 0.6); ctx.lineTo(r * 0.4, r * 0.7); ctx.closePath(); ctx.fill();
    } else {
      // Default ship - triangolo con colore specifico
      const shipColorMap: Record<string, string> = { 'starter': '#2a4a2a', 'fire_ship': '#cc3300', 'laser_ship': '#8a1a1a', 'electric_ship': '#5a5a5a', 'nuclear_ship': '#2a3a4a', 'shadow_ship': '#2a4a2a', 'mechanical_ship': '#888888', 'bio_ship': '#3a2a2a', 'photon_ship': '#ff3333', 'ion_ship': '#3333ff', 'drone_ship': '#ffaa00', 'gravity_ship': '#aa00ff', 'void_ship': '#660066', 'cryo_ship': '#00ffff', 'shield_ship': '#00ff88', 'asteroid_ship': '#886644', 'kinetic_ship': '#ff8800', 'meteor_ship': '#ff6600', 'boomerang_ship': '#aaaaff', 'quantum_ship': '#44ffff', 'blackhole_ship': '#000000', 'probe_x_ship': '#ff2222', 'probe_y_ship': '#2222ff', 'tie_fighter_ship': '#2a2a2a', 'viper_ship': '#5a5a5a', 'federation_ship': '#cccccc' };
      const shipColor = shipColorMap[player.currentShip] || '#00ccff';
      ctx.fillStyle = shipColor; ctx.beginPath(); ctx.moveTo(0, -r); ctx.lineTo(-r * 0.8, r * 0.5); ctx.lineTo(-r * 0.4, r * 0.7); ctx.lineTo(0, r * 0.4); ctx.lineTo(r * 0.4, r * 0.7); ctx.lineTo(r * 0.8, r * 0.5); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#ffffff44'; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(0, -3, 3.5, 0, Math.PI * 2); ctx.fill();
    } 
  }
  ctx.restore(); ctx.restore(); ctx.restore();
  if (xmasStage) drawSnow(ctx, state, width, height, true);
  renderUI(ctx, state, width, height, lang);
}

const HUD_FONT = '"Orbitron", "Exo 2", system-ui, sans-serif';
const HUD_BODY_FONT = '"Exo 2", system-ui, sans-serif';

function hudRoundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function hudPanel(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number, accent = 'rgba(98, 245, 207, 0.28)'): void {
  hudRoundRect(ctx, x, y, w, h, r);
  ctx.fillStyle = 'rgba(8, 10, 26, 0.72)';
  ctx.fill();
  ctx.strokeStyle = accent;
  ctx.lineWidth = 1;
  ctx.stroke();
}

function hudBar(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, ratio: number, from: string, to: string): void {
  const v = Math.max(0, Math.min(1, ratio));
  hudRoundRect(ctx, x, y, w, h, h / 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.fill();
  if (v > 0) {
    const g = ctx.createLinearGradient(x, 0, x + w, 0);
    g.addColorStop(0, from); g.addColorStop(1, to);
    hudRoundRect(ctx, x, y, Math.max(h, w * v), h, h / 2);
    ctx.fillStyle = g;
    ctx.fill();
    // riflesso
    hudRoundRect(ctx, x + 2, y + 1, Math.max(0, w * v - 4), Math.max(1, h * 0.35), h / 4);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.fill();
  }
}

function renderUI(ctx: CanvasRenderingContext2D, state: GameState, width: number, height: number, lang: string = 'it') {
  const { player } = state;
  const compact = width < 768 || height < 500;
  const s = compact ? 0.82 : 1.05;
  const m = 12 * s;
  const L = (it: string, en: string, es: string, fr: string, zh: string) => lang === 'it' ? it : lang === 'es' ? es : lang === 'fr' ? fr : lang === 'zh' ? zh : lang === 'pl' ? plFromEn(en) : en;

  // Bordo rosso quando la vita e' bassa
  const hpRatio = player.maxHp > 0 ? player.hp / player.maxHp : 0;
  if (hpRatio < 0.3) {
    const pulse = 0.35 + Math.sin(state.time * 6) * 0.15;
    const g = ctx.createRadialGradient(width / 2, height / 2, Math.min(width, height) * 0.35, width / 2, height / 2, Math.max(width, height) * 0.75);
    g.addColorStop(0, 'rgba(255, 0, 60, 0)'); g.addColorStop(1, `rgba(255, 0, 60, ${pulse})`);
    ctx.fillStyle = g; ctx.fillRect(0, 0, width, height);
  }

  if ((state.stasisTimer || 0) > 0) {
    const g = ctx.createRadialGradient(width / 2, height / 2, Math.min(width, height) * 0.4, width / 2, height / 2, Math.max(width, height) * 0.72);
    g.addColorStop(0, 'rgba(90, 200, 255, 0)'); g.addColorStop(1, `rgba(90, 200, 255, ${0.22 + 0.06 * Math.sin(state.time * 5)})`);
    ctx.fillStyle = g; ctx.fillRect(0, 0, width, height);
  }
  // bordo rosso: lampo quando si viene colpiti, battito lento sotto il 30% di vita
  const lowHp = state.player.hp > 0 && state.player.hp < state.player.maxHp * 0.3 ? 0.3 + 0.16 * Math.sin(state.time * 5.5) : 0;
  drawDangerVignette(ctx, width, height, Math.max(lowHp, (state.hurt || 0) * 0.75));
  if ((state.bombFlash || 0) > 0) { ctx.fillStyle = `rgba(255, 248, 230, ${0.8 * (state.bombFlash || 0)})`; ctx.fillRect(0, 0, width, height); }
  ctx.save();
  ctx.textBaseline = 'middle';

  // --- Barra dell'esperienza a tutta larghezza (in alto, come nei giochi "survivor") ---
  const xpH = (compact ? 13 : 15) * s;
  const xpX = m * 0.6, xpY = m * 0.5, xpW = width - xpX * 2;
  const xpRatio = player.expToNext > 0 ? Math.min(1, player.exp / player.expToNext) : 0;
  // la barra si riempie in modo morbido (solo grafica)
  const hs = state as GameState & { __xpShown?: number; __xpLevel?: number; __lvFlash?: number };
  if (hs.__xpLevel !== player.level) { if (hs.__xpLevel !== undefined) hs.__lvFlash = 1; hs.__xpLevel = player.level; hs.__xpShown = 0; }
  hs.__xpShown = (hs.__xpShown ?? xpRatio) + (xpRatio - (hs.__xpShown ?? xpRatio)) * 0.2;
  hudRoundRect(ctx, xpX - 2, xpY - 2, xpW + 4, xpH + 4, (xpH + 4) / 2);
  ctx.fillStyle = 'rgba(6, 8, 22, 0.82)'; ctx.fill();
  ctx.strokeStyle = 'rgba(125, 211, 252, 0.4)'; ctx.lineWidth = 1; ctx.stroke();
  hudBar(ctx, xpX, xpY, xpW, xpH, hs.__xpShown, '#22d3ee', '#a855f7');
  if ((hs.__lvFlash || 0) > 0) {
    hs.__lvFlash = Math.max(0, (hs.__lvFlash || 0) - 0.03);
    hudRoundRect(ctx, xpX, xpY, xpW, xpH, xpH / 2);
    ctx.fillStyle = `rgba(255, 255, 255, ${0.6 * hs.__lvFlash})`; ctx.fill();
  }
  ctx.font = `900 ${(compact ? 9.5 : 10.5) * s}px ${HUD_FONT}`; ctx.textAlign = 'right';
  ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(6, 8, 22, 0.9)'; ctx.lineJoin = 'round';
  const lvText = `LV ${player.level}`;
  ctx.strokeText(lvText, xpX + xpW - 8 * s, xpY + xpH / 2 + 0.5); ctx.fillStyle = '#ffffff'; ctx.fillText(lvText, xpX + xpW - 8 * s, xpY + xpH / 2 + 0.5);
  const topY = xpY + xpH + 8 * s;

  // --- Vita (in alto a sinistra, sotto la barra) ---
  const panelW = Math.min((compact ? 150 : 230) * s, width * 0.4);
  const panelH = (compact ? 26 : 28) * s;
  hudPanel(ctx, m, topY, panelW, panelH, panelH / 2, 'rgba(255, 90, 120, 0.3)');
  // cuore
  const hx = m + 15 * s, hy = topY + panelH / 2 + 1 * s, hr = 7 * s;
  ctx.beginPath(); ctx.moveTo(hx, hy + hr * 0.95);
  ctx.bezierCurveTo(hx - hr * 1.7, hy - hr * 0.1, hx - hr * 0.95, hy - hr * 1.5, hx, hy - hr * 0.55);
  ctx.bezierCurveTo(hx + hr * 0.95, hy - hr * 1.5, hx + hr * 1.7, hy - hr * 0.1, hx, hy + hr * 0.95);
  ctx.fillStyle = '#ff4d6d'; ctx.fill();
  const low = hpRatio < 0.3;
  const barX = hx + 13 * s, barW = m + panelW - 8 * s - barX, hpH = 14 * s, hpY = topY + (panelH - hpH) / 2;
  hudBar(ctx, barX, hpY, barW, hpH, hpRatio, low ? '#ff2d55' : '#10b981', low ? '#ff8a00' : '#6ee7b7');
  ctx.font = `800 ${9.5 * s}px ${HUD_BODY_FONT}`; ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center';
  ctx.lineWidth = 2.5; ctx.strokeStyle = 'rgba(6, 8, 22, 0.75)';
  const hpText = `${Math.max(0, Math.ceil(player.hp))} / ${Math.ceil(player.maxHp)}`;
  ctx.strokeText(hpText, barX + barW / 2, hpY + hpH / 2 + 0.5); ctx.fillText(hpText, barX + barW / 2, hpY + hpH / 2 + 0.5);
  if (player.shieldHits > 0) {
    ctx.textAlign = 'left'; ctx.fillStyle = '#67e8f9'; ctx.font = `800 ${9.5 * s}px ${HUD_BODY_FONT}`;
    ctx.fillText(`◈ ${player.shieldHits}`, m + 4 * s, topY + panelH + 10 * s);
  }

  // --- Tempo al centro, grande, con l'ondata sotto ---
  const minutes = Math.floor(state.time / 60); const seconds = Math.floor(state.time % 60);
  const timeText = `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
  const waveText = `${L('ONDATA', 'WAVE', 'OLEADA', 'VAGUE', '波次')} ${state.wave}${state.gameMode === 'sectors' ? '/15' : ''}`;
  ctx.textAlign = 'center';
  const timeSize = (compact ? 21 : 27) * s;
  ctx.font = `900 ${timeSize}px ${HUD_FONT}`;
  ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(6, 8, 22, 0.85)';
  const timeY = topY + timeSize * 0.55;
  ctx.strokeText(timeText, width / 2, timeY); ctx.fillStyle = '#ffffff'; ctx.fillText(timeText, width / 2, timeY);
  ctx.font = `800 ${(compact ? 8.5 : 9.5) * s}px ${HUD_FONT}`; ctx.lineWidth = 3;
  const waveY = timeY + timeSize * 0.62 + 4 * s;
  ctx.strokeText(waveText, width / 2, waveY); ctx.fillStyle = '#c4b5fd'; ctx.fillText(waveText, width / 2, waveY);
  let tH0 = waveY + 6 * s - topY;
  if ((state.stasisTimer || 0) > 0) {
    const stY = waveY + 14 * s;
    const stText = `${L('STASI', 'STASIS', 'ESTASIS', 'STASE', '静止')} ${Math.ceil(state.stasisTimer || 0)}`;
    ctx.strokeText(stText, width / 2, stY); ctx.fillStyle = '#7dd3fc'; ctx.fillText(stText, width / 2, stY);
    tH0 += 14 * s;
  }
  const tY = topY, tH = tH0;

  // --- Uccisioni e monete (in alto a destra, prima del pulsante pausa) ---
  const pauseSpace = 58 * s;
  const rx = width - m - pauseSpace;
  ctx.font = `800 ${(compact ? 11 : 12.5) * s}px ${HUD_FONT}`; ctx.textAlign = 'right'; ctx.lineWidth = 3;
  const statRow = (text: string, y: number, color: string, icon: 'skull' | 'coin') => {
    ctx.strokeText(text, rx, y); ctx.fillStyle = color; ctx.fillText(text, rx, y);
    const tw = ctx.measureText(text).width; const ix = rx - tw - 11 * s;
    if (icon === 'coin') {
      ctx.beginPath(); ctx.arc(ix, y, 6.5 * s, 0, Math.PI * 2); ctx.fillStyle = '#fbbf24'; ctx.fill();
      ctx.lineWidth = 1.5; ctx.strokeStyle = '#b45309'; ctx.stroke(); ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(6, 8, 22, 0.85)';
      ctx.beginPath(); ctx.arc(ix, y, 3.2 * s, 0, Math.PI * 2); ctx.fillStyle = '#fde68a'; ctx.fill();
    } else {
      ctx.fillStyle = '#e5e7eb';
      ctx.beginPath(); ctx.arc(ix, y - 1.5 * s, 6 * s, 0, Math.PI * 2); ctx.fill();
      ctx.fillRect(ix - 3.5 * s, y + 2.5 * s, 7 * s, 4 * s);
      ctx.fillStyle = '#111827';
      ctx.beginPath(); ctx.arc(ix - 2.4 * s, y - 1.5 * s, 1.7 * s, 0, Math.PI * 2); ctx.arc(ix + 2.4 * s, y - 1.5 * s, 1.7 * s, 0, Math.PI * 2); ctx.fill();
    }
  };
  statRow(String(state.kills), topY + 9 * s, '#fecaca', 'skull');
  statRow(String(state.coinsEarned), topY + 27 * s, '#fde68a', 'coin');

  // --- Vita sotto la nave (solo quando si e' feriti): lo sguardo resta sulla nave ---
  if (hpRatio < 0.999 && player.hp > 0) {
    const z = getWorldZoom(width);
    const sx = (player.pos.x - state.camera.x) * z + width / 2;
    const sy = (player.pos.y - state.camera.y) * z + height / 2 + (player.radius * 2.2 + 6) * z;
    const bw2 = 46 * s, bh2 = 5.5 * s;
    hudRoundRect(ctx, sx - bw2 / 2 - 1.5, sy - 1.5, bw2 + 3, bh2 + 3, (bh2 + 3) / 2);
    ctx.fillStyle = 'rgba(6, 8, 22, 0.8)'; ctx.fill();
    hudBar(ctx, sx - bw2 / 2, sy, bw2, bh2, hpRatio, low ? '#ff2d55' : '#ef4444', low ? '#ff8a00' : '#fb7185');
  }

  // --- Barra del boss (in alto al centro, sotto i pannelli) ---
  if (state.bossActive) {
    const boss = state.enemies.find(e => e.isBoss);
    if (boss) {
      const bw = Math.min(520 * s, width - 2 * m - (width < 768 ? 120 : 0)); // su telefono lascia libero il pulsante AUTO
      const bh = 12 * s;
      const bX = (width - bw) / 2;
      const bY = tY + tH + 16 * s;
      const name = state.currentBossType && christmasName(state.currentBossType, lang) ? christmasName(state.currentBossType, lang)!.toUpperCase() : state.currentBossType ? (lang === 'pl' ? plFromEn(getBossNameEN(state.currentBossType)) : lang === 'it' ? getBossNameIT(state.currentBossType) : lang === 'es' ? getBossNameES(state.currentBossType) : lang === 'fr' ? getBossNameFR(state.currentBossType) : lang === 'zh' ? getBossNameZH(state.currentBossType) : getBossNameEN(state.currentBossType)) : 'BOSS';
      ctx.textAlign = 'center'; ctx.font = `800 ${11 * s}px ${HUD_FONT}`;
      ctx.fillStyle = Math.sin(state.time * 5) > 0 ? '#ff5577' : '#ffb4c2';
      ctx.fillText(`! ${name} !`, width / 2, bY - 9 * s);
      hudRoundRect(ctx, bX - 3, bY - 3, bw + 6, bh + 6, (bh + 6) / 2);
      ctx.fillStyle = 'rgba(8, 10, 26, 0.75)'; ctx.fill();
      ctx.strokeStyle = 'rgba(255, 45, 85, 0.5)'; ctx.lineWidth = 1; ctx.stroke();
      hudBar(ctx, bX, bY, bw, bh, boss.maxHp > 0 ? boss.hp / boss.maxHp : 0, '#ff2d55', '#a855f7');
    }
  }

  // --- Freccia verso il boss quando e' fuori dallo schermo ---
  const bossOff = state.enemies.find(e => e.isBoss);
  if (bossOff) {
    const z = getWorldZoom(width);
    const sx = (bossOff.pos.x - state.camera.x) * z + width / 2, sy = (bossOff.pos.y - state.camera.y) * z + height / 2;
    const pad = 74 * s;
    if (sx < 0 || sx > width || sy < 0 || sy > height) {
      const a = Math.atan2(sy - height / 2, sx - width / 2);
      const hx = width / 2 - pad, hy = height / 2 - pad;
      const k = Math.min(hx / Math.max(1e-6, Math.abs(Math.cos(a))), hy / Math.max(1e-6, Math.abs(Math.sin(a))));
      const ax = width / 2 + Math.cos(a) * k, ay = height / 2 + Math.sin(a) * k;
      const pulse = 1 + Math.sin(state.time * 6) * 0.12;
      ctx.save(); ctx.translate(ax, ay); ctx.rotate(a); ctx.scale(pulse, pulse);
      ctx.fillStyle = 'rgba(255, 45, 85, 0.9)'; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(18 * s, 0); ctx.lineTo(-10 * s, -13 * s); ctx.lineTo(-4 * s, 0); ctx.lineTo(-10 * s, 13 * s); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.restore();
      const icon = state.currentBossType ? getBossIcon(state.currentBossType) : null;
      if (icon) { const isz = 30 * s; drawSprite(ctx, icon, ax - Math.cos(a) * 30 * s - isz / 2, ay - Math.sin(a) * 30 * s - isz / 2, isz, isz); }
    }
  }

  // --- Abilita' (in basso al centro) ---
  const activeAbilities = player.abilities.filter(a => !a.type.startsWith('passive_'));
  const passiveAbilities = player.abilities.filter(a => a.type.startsWith('passive_'));
  const drawRow = (list: typeof player.abilities, size: number, y: number) => {
    const gap = 6 * s;
    const total = list.length * size + (list.length - 1) * gap;
    let x = (width - total) / 2;
    for (const ability of list) {
      hudRoundRect(ctx, x, y, size, size, size * 0.26);
      ctx.fillStyle = ability.evolved ? 'rgba(60, 40, 5, 0.85)' : 'rgba(8, 10, 26, 0.8)'; ctx.fill();
      ctx.strokeStyle = ability.evolved ? '#fbbf24' : ability.color; ctx.lineWidth = ability.evolved ? 3 : 2; ctx.stroke();
      const pad = size * 0.1;
      drawAbilityIcon(ctx, ability.type, ability.color, x + pad, y + pad, size - pad * 2);
      // livello
      const lvl = ability.evolved ? 'E' + ability.level : String(ability.level);
      const lw = Math.max(13 * s, 7 * s + lvl.length * 6 * s), lh = 12 * s;
      hudRoundRect(ctx, x + size - lw + 3 * s, y + size - lh + 3 * s, lw, lh, lh / 2);
      ctx.fillStyle = ability.evolved ? '#fbbf24' : ability.level >= ability.maxLevel ? '#f59e0b' : '#111427'; ctx.fill();
      ctx.strokeStyle = ability.color; ctx.lineWidth = 1; ctx.stroke();
      ctx.fillStyle = '#ffffff'; ctx.font = `800 ${8 * s}px ${HUD_FONT}`; ctx.textAlign = 'center';
      ctx.fillText(lvl, x + size - lw / 2 + 3 * s, y + size - lh / 2 + 3.5 * s);
      x += size + gap;
    }
  };
  const activeSize = 40 * s, passiveSize = 30 * s;
  const passiveY = height - m - passiveSize - 4 * s;
  const activeY = passiveAbilities.length > 0 ? passiveY - activeSize - 8 * s : height - m - activeSize - 4 * s;
  drawRow(activeAbilities, activeSize, activeY);
  if (passiveAbilities.length > 0) drawRow(passiveAbilities, passiveSize, passiveY);

  ctx.restore();

  // Avviso di evento (sciame o mini boss)
  const ev = state.eventBanner;
  if (ev && !(state.currentBossType && state.bossNameTimer > 0)) {
    const L5 = (it: string, en: string, es: string, fr: string, zh: string) => lang === 'pl' ? plFromEn(en) : ({ it, en, es, fr, zh } as Record<string, string>)[lang] || en;
    const MINI: Record<string, string> = {
      mini_sentinel: L5('SENTINELLA', 'SENTINEL', 'CENTINELA', 'SENTINELLE', '哨兵'), mini_hunter: L5('CACCIATORE', 'HUNTER', 'CAZADOR', 'CHASSEUR', '猎手'),
      mini_warden: L5('GUARDIANO', 'WARDEN', 'GUARDIÁN', 'GARDIEN', '守望者'), mini_reaper: L5('MIETITORE', 'REAPER', 'SEGADOR', 'FAUCHEUR', '收割者'),
    };
    const isSwarm = ev.text === 'swarm';
    const isWeak = ev.text === 'boss_weak';
    const isRing = ev.text === 'ring';
    const title = isRing ? L5('ACCERCHIATO!', 'SURROUNDED!', '¡RODEADO!', 'ENCERCLÉ !', '被包围了！') : isSwarm ? L5('SCIAME IN ARRIVO!', 'SWARM INCOMING!', '¡LLEGA UN ENJAMBRE!', 'ESSAIM EN APPROCHE !', '虫群来袭！')
      : isWeak ? L5('IL BOSS SI INDEBOLISCE!', 'THE BOSS IS WEAKENING!', '¡EL JEFE SE DEBILITA!', 'LE BOSS FAIBLIT !', '头目正在衰弱！')
      : L5('MINI BOSS', 'MINI BOSS', 'MINI JEFE', 'MINI BOSS', '小头目');
    const sub = isRing ? L5('Apriti un varco prima che si chiudano', 'Break through before they close in', 'Abre un hueco antes de que se cierren', 'Perce le cercle avant qu’il se referme', '在包围圈合拢前杀出一条路') : christmasName(ev.text, lang) || (isSwarm ? L5('Tantissimi nemici deboli', 'Tons of weak enemies', 'Muchísimos enemigos débiles', "Plein d'ennemis faibles", '大量弱小敌人')
      : isWeak ? L5('Perde vita a ogni secondo', 'It loses health every second', 'Pierde vida cada segundo', 'Il perd de la vie chaque seconde', '每秒都在失去生命')
      : (MINI[ev.text] || ''));
    const a2 = Math.min(1, ev.t * 1.5, (3 - ev.t) * 4);
    ctx.save(); ctx.globalAlpha = Math.max(0, a2); ctx.textAlign = 'center';
    const cy = height * 0.28;
    ctx.font = `900 ${Math.round(Math.min(width, 900) * 0.055)}px Orbitron, sans-serif`;
    ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(0,0,0,0.75)'; ctx.fillStyle = isRing ? '#ff8a5c' : isSwarm ? '#7dff9a' : '#ffcf5a';
    ctx.shadowColor = ctx.fillStyle as string; ctx.shadowBlur = 18;
    ctx.strokeText(title, width / 2, cy); ctx.fillText(title, width / 2, cy);
    ctx.shadowBlur = 0; ctx.font = `800 ${Math.round(Math.min(width, 900) * 0.028)}px "Exo 2", sans-serif`; ctx.fillStyle = '#ffffff';
    ctx.strokeText(sub, width / 2, cy + Math.min(width, 900) * 0.045); ctx.fillText(sub, width / 2, cy + Math.min(width, 900) * 0.045);
    ctx.restore();
  }
  if (state.currentBossType && state.bossNameTimer > 0) {
    const alpha = Math.min(1, state.bossNameTimer);
    const bossName = christmasName(state.currentBossType, lang) || (lang === 'pl' ? plFromEn(getBossNameEN(state.currentBossType)) : lang === 'it' ? getBossNameIT(state.currentBossType) : lang === 'en' ? getBossNameEN(state.currentBossType) : lang === 'es' ? getBossNameES(state.currentBossType) : lang === 'fr' ? getBossNameFR(state.currentBossType) : getBossNameZH(state.currentBossType));
    ctx.save(); ctx.globalAlpha = alpha;
    // I boss normali entrano da un varco vicino alla nave: la fascia sta in alto (sotto la nave sui telefoni in
    // verticale, dove il boss arriva dall'alto) per non coprire ne' lui ne' il giocatore
    if (!isChristmasType(state.currentBossType)) {
      const k = Math.min(1, height / 560), y = height > width ? height * 0.7 : Math.max(height * 0.25, 74 + 66 * k);
      ctx.translate(width / 2, y); ctx.scale(k, k); ctx.translate(-width / 2, -(height / 2 - 50));
    }
    // su schermi stretti il titolo del boss viene rimpicciolito per non uscire dallo schermo
    const introScale = Math.min(1, width / 760);
    if (introScale < 1) { ctx.translate(width / 2, height / 2 - 50); ctx.scale(introScale, introScale); ctx.translate(-width / 2, -(height / 2 - 50)); }
    const bgWidth = width * 0.85 / introScale; const bgHeight = 140; const bgX = (width - bgWidth) / 2; const bgY = height / 2 - 110; const centerX = width / 2; const centerY = height / 2 - 50;
    if (state.currentBossType === 'boss_death_star') { const bgGrad = ctx.createLinearGradient(bgX, bgY, bgX + bgWidth, bgY); bgGrad.addColorStop(0, 'rgba(0, 0, 0, 0)'); bgGrad.addColorStop(0.2, 'rgba(20, 20, 40, 0.8)'); bgGrad.addColorStop(0.5, 'rgba(40, 0, 0, 0.9)'); bgGrad.addColorStop(0.8, 'rgba(20, 20, 40, 0.8)'); bgGrad.addColorStop(1, 'rgba(0, 0, 0, 0)'); ctx.fillStyle = bgGrad; ctx.fillRect(bgX, bgY, bgWidth, bgHeight); ctx.strokeStyle = '#ff0000'; ctx.lineWidth = 2; ctx.shadowColor = '#ff0000'; ctx.shadowBlur = 10; for (let i = 0; i < 3; i++) { const y = bgY + 30 + i * 40; ctx.globalAlpha = alpha * (0.3 + i * 0.2); ctx.beginPath(); ctx.moveTo(bgX + 30, y); ctx.lineTo(bgX + bgWidth - 30, y); ctx.stroke(); } ctx.globalAlpha = alpha; ctx.fillStyle = '#ffcc00'; ctx.font = 'bold 42px serif'; ctx.textAlign = 'center'; ctx.shadowColor = '#ffcc00'; ctx.shadowBlur = 25; ctx.fillText(bossName, centerX, centerY); ctx.shadowBlur = 40; ctx.globalAlpha = alpha * 0.4; ctx.fillText(bossName, centerX, centerY); ctx.globalAlpha = alpha * 0.7; ctx.fillStyle = '#ff4444'; ctx.font = 'bold 16px serif'; ctx.fillText('THE IRON TYRANNY', centerX, centerY + 35); }
    else if (state.currentBossType === 'boss_xenomorph') { const bgGrad = ctx.createRadialGradient(centerX, centerY, 0, centerX, centerY, bgWidth / 2); bgGrad.addColorStop(0, 'rgba(0, 40, 0, 0.8)'); bgGrad.addColorStop(0.5, 'rgba(0, 20, 0, 0.6)'); bgGrad.addColorStop(1, 'rgba(0, 0, 0, 0)'); ctx.fillStyle = bgGrad; ctx.fillRect(bgX, bgY, bgWidth, bgHeight); ctx.fillStyle = '#00ff00'; ctx.shadowColor = '#00ff00'; ctx.shadowBlur = 8; for (let i = 0; i < 12; i++) { const dx = bgX + Math.random() * bgWidth; const dy = bgY + Math.random() * bgHeight; ctx.globalAlpha = alpha * (0.2 + Math.random() * 0.3); ctx.beginPath(); ctx.arc(dx, dy, 2 + Math.random() * 4, 0, Math.PI * 2); ctx.fill(); } ctx.globalAlpha = alpha; ctx.fillStyle = '#00ff44'; ctx.font = 'bold 44px monospace'; ctx.textAlign = 'center'; ctx.shadowColor = '#00ff00'; ctx.shadowBlur = 30; ctx.fillText(bossName, centerX, centerY); ctx.globalAlpha = alpha * 0.3; ctx.fillStyle = '#44ff88'; ctx.fillText(bossName, centerX + 2, centerY + 2); }
    else if (state.currentBossType === 'boss_cthulhu') { const bgGrad = ctx.createRadialGradient(centerX, centerY, 0, centerX, centerY, bgWidth / 2); bgGrad.addColorStop(0, 'rgba(0, 60, 40, 0.9)'); bgGrad.addColorStop(0.4, 'rgba(20, 40, 30, 0.7)'); bgGrad.addColorStop(1, 'rgba(0, 0, 0, 0)'); ctx.fillStyle = bgGrad; ctx.fillRect(bgX, bgY, bgWidth, bgHeight); ctx.strokeStyle = '#00ff88'; ctx.lineWidth = 1; ctx.shadowColor = '#00ff88'; ctx.shadowBlur = 5; ctx.globalAlpha = alpha * 0.4; for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + state.time * 0.5; const r = 60 + Math.sin(state.time * 2 + i) * 20; ctx.beginPath(); ctx.arc(centerX + Math.cos(a) * r, centerY + Math.sin(a) * r, 5, 0, Math.PI * 2); ctx.stroke(); } ctx.globalAlpha = alpha; ctx.fillStyle = '#88ffaa'; ctx.font = 'bold italic 40px serif'; ctx.textAlign = 'center'; ctx.shadowColor = '#00ff88'; ctx.shadowBlur = 25; ctx.fillText(bossName, centerX, centerY); ctx.globalAlpha = alpha * 0.6; ctx.fillStyle = '#44aa66'; ctx.font = 'italic 14px serif'; ctx.fillText("Ph'nglui mglw'nafh", centerX, centerY + 35); }
    else if (state.currentBossType === 'boss_borg_cube') { const bgGrad = ctx.createLinearGradient(bgX, bgY, bgX, bgY + bgHeight); bgGrad.addColorStop(0, 'rgba(0, 0, 0, 0)'); bgGrad.addColorStop(0.3, 'rgba(0, 30, 0, 0.8)'); bgGrad.addColorStop(0.7, 'rgba(0, 30, 0, 0.8)'); bgGrad.addColorStop(1, 'rgba(0, 0, 0, 0)'); ctx.fillStyle = bgGrad; ctx.fillRect(bgX, bgY, bgWidth, bgHeight); ctx.strokeStyle = '#00ff00'; ctx.lineWidth = 1; ctx.shadowColor = '#00ff00'; ctx.shadowBlur = 3; ctx.globalAlpha = alpha * 0.3; for (let i = 0; i < 20; i++) { const x = bgX + (i / 20) * bgWidth; ctx.beginPath(); ctx.moveTo(x, bgY); ctx.lineTo(x, bgY + bgHeight); ctx.stroke(); } for (let i = 0; i < 8; i++) { const y = bgY + (i / 8) * bgHeight; ctx.beginPath(); ctx.moveTo(bgX, y); ctx.lineTo(bgX + bgWidth, y); ctx.stroke(); } ctx.globalAlpha = alpha; ctx.fillStyle = '#00ff00'; ctx.font = 'bold 38px monospace'; ctx.textAlign = 'center'; ctx.shadowColor = '#00ff00'; ctx.shadowBlur = 20; ctx.fillText(bossName, centerX, centerY); ctx.globalAlpha = alpha * 0.7; ctx.fillStyle = '#88ff88'; ctx.font = '14px monospace'; ctx.fillText('ALL WILL BE ONE', centerX, centerY + 35); }
    else if (state.currentBossType === 'boss_space_kraken') { const bgGrad = ctx.createRadialGradient(centerX, centerY, 0, centerX, centerY, bgWidth / 2); bgGrad.addColorStop(0, 'rgba(60, 0, 80, 0.8)'); bgGrad.addColorStop(0.5, 'rgba(30, 0, 60, 0.6)'); bgGrad.addColorStop(1, 'rgba(0, 0, 0, 0)'); ctx.fillStyle = bgGrad; ctx.fillRect(bgX, bgY, bgWidth, bgHeight); ctx.strokeStyle = '#aa44ff'; ctx.lineWidth = 3; ctx.shadowColor = '#aa44ff'; ctx.shadowBlur = 10; ctx.globalAlpha = alpha * 0.5; for (let i = 0; i < 6; i++) { ctx.beginPath(); const startX = bgX + (i / 6) * bgWidth; ctx.moveTo(startX, bgY + bgHeight); for (let j = 0; j < 5; j++) { const cx = startX + Math.sin(state.time * 2 + i + j) * 30; const cy = bgY + bgHeight - (j / 5) * bgHeight; ctx.lineTo(cx, cy); } ctx.stroke(); } ctx.globalAlpha = alpha; ctx.fillStyle = '#ff44ff'; ctx.font = 'bold 44px serif'; ctx.textAlign = 'center'; ctx.shadowColor = '#ff00ff'; ctx.shadowBlur = 25; ctx.fillText(bossName, centerX, centerY); }
    else if (state.currentBossType === 'boss_galaxy_devourer') { const bgGrad = ctx.createRadialGradient(centerX, centerY, 0, centerX, centerY, bgWidth / 2); bgGrad.addColorStop(0, 'rgba(40, 0, 60, 0.9)'); bgGrad.addColorStop(0.3, 'rgba(20, 0, 40, 0.7)'); bgGrad.addColorStop(0.7, 'rgba(10, 0, 20, 0.5)'); bgGrad.addColorStop(1, 'rgba(0, 0, 0, 0)'); ctx.fillStyle = bgGrad; ctx.fillRect(bgX, bgY, bgWidth, bgHeight); ctx.strokeStyle = '#8844ff'; ctx.lineWidth = 2; ctx.shadowColor = '#8844ff'; ctx.shadowBlur = 8; ctx.globalAlpha = alpha * 0.4; for (let s = 0; s < 2; s++) { ctx.beginPath(); for (let i = 0; i < 50; i++) { const a = (i / 50) * Math.PI * 4 + s * Math.PI + state.time * 0.3; const r = (i / 50) * bgWidth * 0.4; const px = centerX + Math.cos(a) * r; const py = centerY + Math.sin(a) * r * 0.4; if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py); } ctx.stroke(); } ctx.globalAlpha = alpha; ctx.fillStyle = '#cc88ff'; ctx.font = 'bold 40px serif'; ctx.textAlign = 'center'; ctx.shadowColor = '#aa44ff'; ctx.shadowBlur = 30; ctx.fillText(bossName, centerX, centerY); ctx.shadowBlur = 50; ctx.globalAlpha = alpha * 0.3; ctx.fillText(bossName, centerX, centerY); }
    else if (state.currentBossType === 'boss_void_emperor') { const bgGrad = ctx.createLinearGradient(bgX, bgY, bgX + bgWidth, bgY); bgGrad.addColorStop(0, 'rgba(0, 0, 0, 0)'); bgGrad.addColorStop(0.2, 'rgba(40, 0, 60, 0.8)'); bgGrad.addColorStop(0.5, 'rgba(80, 0, 100, 0.9)'); bgGrad.addColorStop(0.8, 'rgba(40, 0, 60, 0.8)'); bgGrad.addColorStop(1, 'rgba(0, 0, 0, 0)'); ctx.fillStyle = bgGrad; ctx.fillRect(bgX, bgY, bgWidth, bgHeight); ctx.strokeStyle = '#ff00ff'; ctx.lineWidth = 2; ctx.shadowColor = '#ff00ff'; ctx.shadowBlur = 15; ctx.globalAlpha = alpha * 0.6; for (let i = 0; i < 7; i++) { const px = bgX + 60 + (i / 6) * (bgWidth - 120); ctx.beginPath(); ctx.moveTo(px, bgY + 20); ctx.lineTo(px + 10, bgY + 5); ctx.lineTo(px + 20, bgY + 20); ctx.stroke(); } ctx.globalAlpha = alpha; ctx.fillStyle = '#ff88ff'; ctx.font = 'bold 46px serif'; ctx.textAlign = 'center'; ctx.shadowColor = '#ff00ff'; ctx.shadowBlur = 30; ctx.fillText(bossName, centerX, centerY); ctx.globalAlpha = alpha * 0.6; ctx.fillStyle = '#cc44ff'; ctx.font = 'bold 14px serif'; ctx.fillText('RULER OF THE VOID', centerX, centerY + 35); }
    else if (state.currentBossType === 'boss_cosmic_horror') { const bgGrad = ctx.createRadialGradient(centerX, centerY, 0, centerX, centerY, bgWidth / 2); bgGrad.addColorStop(0, 'rgba(0, 20, 40, 0.9)'); bgGrad.addColorStop(0.5, 'rgba(0, 10, 30, 0.7)'); bgGrad.addColorStop(1, 'rgba(0, 0, 0, 0)'); ctx.fillStyle = bgGrad; ctx.fillRect(bgX, bgY, bgWidth, bgHeight); ctx.globalAlpha = alpha * 0.5; for (let i = 0; i < 10; i++) { const ex = bgX + 40 + Math.random() * (bgWidth - 80); const ey = bgY + 20 + Math.random() * (bgHeight - 40); const er = 4 + Math.random() * 8; ctx.fillStyle = '#ffff00'; ctx.shadowColor = '#ffff00'; ctx.shadowBlur = 10; ctx.beginPath(); ctx.arc(ex, ey, er, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#000000'; ctx.beginPath(); ctx.arc(ex, ey, er * 0.4, 0, Math.PI * 2); ctx.fill(); } ctx.globalAlpha = alpha; ctx.fillStyle = '#ffff44'; ctx.font = 'bold italic 42px serif'; ctx.textAlign = 'center'; ctx.shadowColor = '#ffff00'; ctx.shadowBlur = 35; ctx.fillText(bossName, centerX, centerY); ctx.globalAlpha = alpha * 0.3; ctx.fillStyle = '#ff8800'; ctx.fillText(bossName, centerX + 3, centerY - 2); }
    else if (christmasSubtitle(state.currentBossType, lang)) { drawChristmasBossIntro(ctx, state, bossName, christmasSubtitle(state.currentBossType, lang)!, alpha, bgX, bgY, bgWidth, bgHeight, centerX, centerY); }
    else { const bgGrad = ctx.createLinearGradient(bgX, bgY, bgX, bgY + bgHeight); bgGrad.addColorStop(0, 'rgba(0, 0, 0, 0)'); bgGrad.addColorStop(0.3, 'rgba(255, 0, 68, 0.3)'); bgGrad.addColorStop(0.5, 'rgba(255, 0, 68, 0.5)'); bgGrad.addColorStop(0.7, 'rgba(255, 0, 68, 0.3)'); bgGrad.addColorStop(1, 'rgba(0, 0, 0, 0)'); ctx.fillStyle = bgGrad; ctx.fillRect(bgX, bgY, bgWidth, bgHeight); ctx.fillStyle = '#ff0044'; ctx.font = 'bold 48px monospace'; ctx.textAlign = 'center'; ctx.shadowColor = '#ff0044'; ctx.shadowBlur = 30; ctx.fillText(bossName, centerX, centerY); }
    const bossIcon = getBossIcon(state.currentBossType);
    if (bossIcon) { const iconSize = width < 768 ? 64 : 104; ctx.shadowColor = '#000000'; ctx.shadowBlur = 12; drawSprite(ctx, bossIcon, bgX + 12, bgY + (bgHeight - iconSize) / 2, iconSize, iconSize); ctx.drawImage(bossIcon, bgX + bgWidth - 12 - iconSize, bgY + (bgHeight - iconSize) / 2, iconSize, iconSize); ctx.shadowBlur = 0; }
    ctx.restore();
  }
}

/** Presentazione dei boss di Natale: fascia rossa e verde, fiocchi di neve, nome dorato e sottotitolo. */
function drawChristmasBossIntro(ctx: CanvasRenderingContext2D, state: GameState, bossName: string, subtitle: string, alpha: number, bgX: number, bgY: number, bgWidth: number, bgHeight: number, centerX: number, centerY: number) {
  const ice = state.currentBossType === 'boss_frost_titan', fire = state.currentBossType === 'boss_krampus';
  const mid = ice ? 'rgba(20, 70, 120, 0.9)' : fire ? 'rgba(90, 20, 0, 0.9)' : 'rgba(120, 0, 20, 0.9)';
  const side = ice ? 'rgba(10, 40, 80, 0.75)' : fire ? 'rgba(40, 10, 0, 0.75)' : 'rgba(0, 70, 30, 0.75)';
  const g = ctx.createLinearGradient(bgX, bgY, bgX + bgWidth, bgY);
  g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.18, side); g.addColorStop(0.5, mid); g.addColorStop(0.82, side); g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g; ctx.fillRect(bgX, bgY, bgWidth, bgHeight);
  // bordo a bastoncino di zucchero (rosso e bianco)
  for (let i = 0; i < 40; i++) {
    const x = bgX + 30 + (i / 40) * (bgWidth - 60);
    ctx.fillStyle = i % 2 ? '#ffffff' : (ice ? '#5fd0ff' : '#ff2d3d'); ctx.globalAlpha = alpha * 0.8;
    ctx.fillRect(x, bgY + 4, (bgWidth - 60) / 40 - 2, 5); ctx.fillRect(x, bgY + bgHeight - 9, (bgWidth - 60) / 40 - 2, 5);
  }
  // fiocchi di neve che cadono
  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < 26; i++) {
    const fx = bgX + 40 + ((i * 97.3) % (bgWidth - 80)); const fy = bgY + 14 + ((i * 31.7 + state.time * 40) % (bgHeight - 28));
    ctx.globalAlpha = alpha * (0.35 + 0.4 * ((i * 13) % 7) / 7); ctx.beginPath(); ctx.arc(fx, fy, 1.5 + (i % 3), 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = alpha; ctx.textAlign = 'center';
  ctx.fillStyle = ice ? '#dff6ff' : '#ffd76b'; ctx.shadowColor = ice ? '#5fd0ff' : fire ? '#ff6a1f' : '#ff2d3d'; ctx.shadowBlur = 28;
  ctx.font = '900 44px Orbitron, serif'; ctx.fillText(bossName, centerX, centerY);
  ctx.shadowBlur = 10; ctx.font = 'bold 16px "Exo 2", serif'; ctx.fillStyle = '#ffffff'; ctx.globalAlpha = alpha * 0.85;
  ctx.fillText(subtitle, centerX, centerY + 34);
  ctx.globalAlpha = alpha; ctx.shadowBlur = 0;
}

function drawAbilityIcon(ctx: CanvasRenderingContext2D, type: string, color: string, x: number, y: number, size: number) {
  const abilitySprite = getAbilitySprite(type);
  if (abilitySprite) { drawSprite(ctx, abilitySprite, x, y, size, size); return; }
  ctx.save(); ctx.translate(x, y); const scale = size / 40; ctx.scale(scale, scale); ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  switch (type) {
    case 'photon_gun': case 'ion_gun': ctx.fillRect(8, 18, 12, 6); ctx.fillRect(20, 19, 8, 4); ctx.beginPath(); ctx.moveTo(28, 21); ctx.lineTo(36, 21); ctx.stroke(); break;
    case 'drone_swarm': ctx.beginPath(); ctx.arc(12, 14, 3, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.arc(28, 14, 3, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.arc(20, 26, 3, 0, Math.PI * 2); ctx.fill(); break;
    case 'gravity_waves': for (let i = 1; i <= 3; i++) { ctx.beginPath(); ctx.arc(20, 20, i * 4, 0, Math.PI * 2); ctx.stroke(); } break;
    case 'void_lance': case 'cryo_lance': ctx.beginPath(); ctx.moveTo(8, 20); ctx.lineTo(32, 20); ctx.stroke(); ctx.beginPath(); ctx.moveTo(28, 17); ctx.lineTo(32, 20); ctx.lineTo(28, 23); ctx.stroke(); break;
    case 'energy_shield': ctx.beginPath(); ctx.arc(20, 20, 10, 0, Math.PI * 2); ctx.stroke(); ctx.beginPath(); ctx.arc(20, 20, 4, 0, Math.PI * 2); ctx.fill(); break;
    case 'asteroid_fragment': ctx.beginPath(); ctx.moveTo(20, 10); ctx.lineTo(28, 14); ctx.lineTo(30, 22); ctx.lineTo(26, 30); ctx.lineTo(18, 32); ctx.lineTo(12, 26); ctx.lineTo(10, 18); ctx.lineTo(14, 12); ctx.closePath(); ctx.fill(); break;
    case 'antimatter_bomb': ctx.beginPath(); ctx.arc(20, 22, 8, 0, Math.PI * 2); ctx.fill(); ctx.fillRect(18, 10, 4, 6); break;
    case 'laser_swords': ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(10, 10); ctx.lineTo(20, 20); ctx.stroke(); ctx.beginPath(); ctx.moveTo(30, 10); ctx.lineTo(20, 20); ctx.stroke(); ctx.beginPath(); ctx.arc(20, 20, 3, 0, Math.PI * 2); ctx.fill(); break;
    case 'homing_laser': ctx.beginPath(); ctx.moveTo(8, 20); ctx.lineTo(28, 20); ctx.stroke(); ctx.beginPath(); ctx.arc(30, 20, 4, 0, Math.PI * 2); ctx.stroke(); ctx.beginPath(); ctx.arc(30, 20, 1.5, 0, Math.PI * 2); ctx.fill(); break;
    case 'kinetic_darts': ctx.beginPath(); ctx.moveTo(8, 14); ctx.lineTo(28, 14); ctx.stroke(); ctx.beginPath(); ctx.moveTo(24, 12); ctx.lineTo(28, 14); ctx.lineTo(24, 16); ctx.fill(); ctx.beginPath(); ctx.moveTo(8, 20); ctx.lineTo(32, 20); ctx.stroke(); ctx.beginPath(); ctx.moveTo(28, 18); ctx.lineTo(32, 20); ctx.lineTo(28, 22); ctx.fill(); ctx.beginPath(); ctx.moveTo(8, 26); ctx.lineTo(28, 26); ctx.stroke(); ctx.beginPath(); ctx.moveTo(24, 24); ctx.lineTo(28, 26); ctx.lineTo(24, 28); ctx.fill(); break;
    case 'meteor': ctx.beginPath(); ctx.arc(24, 24, 8, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 0.6; ctx.beginPath(); ctx.moveTo(16, 16); ctx.lineTo(10, 10); ctx.stroke(); ctx.beginPath(); ctx.moveTo(18, 14); ctx.lineTo(14, 8); ctx.stroke(); ctx.globalAlpha = 1; break;
    case 'neutronium_boomerang': ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(20, 20, 10, Math.PI * 0.8, Math.PI * 2.2); ctx.stroke(); break;
    case 'orbiting_satellites': ctx.beginPath(); ctx.arc(20, 20, 4, 0, Math.PI * 2); ctx.globalAlpha = 0.5; ctx.fill(); ctx.globalAlpha = 1; ctx.beginPath(); ctx.arc(8, 20, 3, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.arc(32, 20, 3, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.arc(20, 14, 2.5, 0, Math.PI * 2); ctx.fill(); break;
    case 'plasma_flamethrower': ctx.globalAlpha = 0.7; ctx.beginPath(); ctx.moveTo(12, 28); ctx.quadraticCurveTo(10, 20, 14, 16); ctx.quadraticCurveTo(16, 12, 20, 10); ctx.quadraticCurveTo(24, 12, 26, 16); ctx.quadraticCurveTo(30, 20, 28, 28); ctx.closePath(); ctx.fill(); ctx.globalAlpha = 1; ctx.stroke(); break;
    case 'gravity_field': ctx.beginPath(); ctx.arc(20, 20, 12, 0, Math.PI * 2); ctx.globalAlpha = 0.2; ctx.fill(); ctx.globalAlpha = 1; ctx.stroke(); ctx.beginPath(); ctx.arc(20, 20, 8, 0, Math.PI * 2); ctx.globalAlpha = 0.5; ctx.stroke(); ctx.globalAlpha = 1; ctx.beginPath(); ctx.arc(20, 20, 4, 0, Math.PI * 2); ctx.fill(); break;
    case 'corrosive_nebula': ctx.globalAlpha = 0.6; ctx.beginPath(); ctx.arc(16, 20, 6, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.arc(24, 18, 5, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.arc(22, 24, 5, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1; break;
    case 'quantum_bounce': ctx.beginPath(); ctx.arc(12, 28, 4, 0, Math.PI * 2); ctx.fill(); ctx.setLineDash([3, 2]); ctx.beginPath(); ctx.moveTo(12, 28); ctx.lineTo(20, 12); ctx.lineTo(28, 28); ctx.stroke(); ctx.setLineDash([]); ctx.beginPath(); ctx.arc(28, 28, 4, 0, Math.PI * 2); ctx.fill(); break;
    case 'ion_storm': ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(16, 8); ctx.lineTo(14, 18); ctx.lineTo(18, 18); ctx.lineTo(16, 28); ctx.stroke(); ctx.beginPath(); ctx.moveTo(24, 10); ctx.lineTo(22, 20); ctx.lineTo(26, 20); ctx.lineTo(24, 30); ctx.stroke(); break;
    case 'stellar_blackhole': ctx.beginPath(); ctx.arc(20, 20, 10, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.arc(20, 20, 14, 0, Math.PI * 2); ctx.globalAlpha = 0.6; ctx.stroke(); ctx.globalAlpha = 1; break;
    case 'probe_x': case 'probe_y': ctx.beginPath(); ctx.arc(20, 16, 6, 0, Math.PI * 2); ctx.fill(); ctx.fillRect(18, 22, 4, 8); ctx.beginPath(); ctx.moveTo(20, 30); ctx.lineTo(20, 36); ctx.stroke(); break;
    case 'passive_fusion_core': ctx.beginPath(); ctx.arc(20, 20, 4, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.ellipse(20, 20, 12, 4, 0, 0, Math.PI * 2); ctx.stroke(); ctx.beginPath(); ctx.ellipse(20, 20, 12, 4, Math.PI / 3, 0, Math.PI * 2); ctx.stroke(); ctx.beginPath(); ctx.ellipse(20, 20, 12, 4, (Math.PI * 2) / 3, 0, Math.PI * 2); ctx.stroke(); break;
    case 'passive_plating': ctx.beginPath(); ctx.moveTo(20, 8); ctx.lineTo(30, 14); ctx.lineTo(30, 24); ctx.quadraticCurveTo(30, 32, 20, 34); ctx.quadraticCurveTo(10, 32, 10, 24); ctx.lineTo(10, 14); ctx.closePath(); ctx.globalAlpha = 0.7; ctx.fill(); ctx.globalAlpha = 1; ctx.stroke(); break;
    case 'passive_neutronium_heart': case 'passive_regen_core': case 'passive_pulsar_heart': ctx.beginPath(); ctx.moveTo(20, 30); ctx.quadraticCurveTo(10, 22, 10, 16); ctx.quadraticCurveTo(10, 10, 15, 10); ctx.quadraticCurveTo(18, 10, 20, 13); ctx.quadraticCurveTo(22, 10, 25, 10); ctx.quadraticCurveTo(30, 10, 30, 16); ctx.quadraticCurveTo(30, 22, 20, 30); ctx.closePath(); ctx.fill(); break;
    case 'passive_void_tome': ctx.globalAlpha = 0.7; ctx.fillRect(10, 8, 20, 24); ctx.globalAlpha = 1; ctx.strokeRect(10, 8, 20, 24); ctx.strokeStyle = 'white'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(15, 14); ctx.lineTo(25, 14); ctx.stroke(); ctx.beginPath(); ctx.moveTo(15, 18); ctx.lineTo(25, 18); ctx.stroke(); ctx.beginPath(); ctx.moveTo(15, 22); ctx.lineTo(22, 22); ctx.stroke(); break;
    case 'passive_stellar_candelabrum': ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(20, 32); ctx.lineTo(20, 12); ctx.stroke(); ctx.beginPath(); ctx.moveTo(12, 16); ctx.lineTo(28, 16); ctx.stroke(); ctx.beginPath(); ctx.arc(20, 10, 3, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.arc(12, 14, 2, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.arc(28, 14, 2, 0, Math.PI * 2); ctx.fill(); break;
    case 'passive_kinetic_accelerator': ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(10, 20); ctx.lineTo(28, 20); ctx.stroke(); ctx.beginPath(); ctx.moveTo(24, 16); ctx.lineTo(30, 20); ctx.lineTo(24, 24); ctx.stroke(); ctx.globalAlpha = 0.6; ctx.beginPath(); ctx.moveTo(8, 18); ctx.lineTo(14, 18); ctx.stroke(); ctx.beginPath(); ctx.moveTo(8, 22); ctx.lineTo(14, 22); ctx.stroke(); ctx.globalAlpha = 1; break;
    case 'passive_quantum_binder': ctx.beginPath(); ctx.arc(15, 20, 8, 0, Math.PI * 2); ctx.stroke(); ctx.beginPath(); ctx.arc(25, 20, 8, 0, Math.PI * 2); ctx.stroke(); ctx.beginPath(); ctx.arc(20, 20, 3, 0, Math.PI * 2); ctx.fill(); break;
    case 'passive_molecular_replicator': ctx.globalAlpha = 0.7; ctx.beginPath(); ctx.arc(14, 16, 4, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.arc(14, 24, 4, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1; ctx.beginPath(); ctx.arc(26, 16, 4, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.arc(26, 24, 4, 0, Math.PI * 2); ctx.fill(); ctx.setLineDash([2, 2]); ctx.beginPath(); ctx.moveTo(18, 20); ctx.lineTo(22, 20); ctx.stroke(); ctx.setLineDash([]); break;
    case 'passive_ionic_thrusters': ctx.beginPath(); ctx.moveTo(20, 8); ctx.lineTo(26, 16); ctx.lineTo(26, 28); ctx.lineTo(14, 28); ctx.lineTo(14, 16); ctx.closePath(); ctx.globalAlpha = 0.7; ctx.fill(); ctx.globalAlpha = 1; ctx.stroke(); ctx.beginPath(); ctx.moveTo(16, 28); ctx.lineTo(14, 34); ctx.lineTo(20, 30); ctx.lineTo(26, 34); ctx.lineTo(24, 28); ctx.globalAlpha = 0.5; ctx.fill(); ctx.globalAlpha = 1; break;
    case 'passive_gravity_field': ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(12, 12); ctx.lineTo(12, 24); ctx.quadraticCurveTo(12, 32, 20, 32); ctx.quadraticCurveTo(28, 32, 28, 24); ctx.lineTo(28, 12); ctx.stroke(); ctx.fillRect(10, 10, 4, 6); ctx.fillRect(26, 10, 4, 6); break;
    case 'passive_stellar_fortune': ctx.globalAlpha = 0.7; ctx.beginPath(); ctx.arc(20, 14, 5, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.arc(20, 26, 5, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.arc(14, 20, 5, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.arc(26, 20, 5, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1; ctx.beginPath(); ctx.arc(20, 20, 3, 0, Math.PI * 2); ctx.fill(); break;
    case 'passive_galactic_crown': ctx.beginPath(); ctx.moveTo(10, 26); ctx.lineTo(12, 16); ctx.lineTo(16, 22); ctx.lineTo(20, 14); ctx.lineTo(24, 22); ctx.lineTo(28, 16); ctx.lineTo(30, 26); ctx.closePath(); ctx.globalAlpha = 0.7; ctx.fill(); ctx.globalAlpha = 1; ctx.stroke(); ctx.fillStyle = 'white'; ctx.beginPath(); ctx.arc(20, 14, 2, 0, Math.PI * 2); ctx.fill(); break;
    case 'passive_cosmic_dust': ctx.beginPath(); ctx.arc(12, 12, 2, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.arc(28, 14, 1.5, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.arc(20, 20, 2.5, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.arc(14, 28, 1.5, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.arc(26, 26, 2, 0, Math.PI * 2); ctx.fill(); break;
    case 'passive_quantum_reactor': ctx.strokeRect(12, 12, 16, 16); ctx.beginPath(); ctx.arc(20, 20, 4, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.moveTo(20, 8); ctx.lineTo(20, 12); ctx.stroke(); ctx.beginPath(); ctx.moveTo(20, 28); ctx.lineTo(20, 32); ctx.stroke(); ctx.beginPath(); ctx.moveTo(8, 20); ctx.lineTo(12, 20); ctx.stroke(); ctx.beginPath(); ctx.moveTo(28, 20); ctx.lineTo(32, 20); ctx.stroke(); break;
    case 'passive_galactic_coin': ctx.beginPath(); ctx.arc(20, 20, 12, 0, Math.PI * 2); ctx.globalAlpha = 0.7; ctx.fill(); ctx.globalAlpha = 1; ctx.stroke(); ctx.beginPath(); ctx.arc(20, 20, 9, 0, Math.PI * 2); ctx.globalAlpha = 0.5; ctx.stroke(); ctx.globalAlpha = 1; break;
    default: ctx.beginPath(); ctx.moveTo(20, 10); ctx.lineTo(23, 17); ctx.lineTo(30, 17); ctx.lineTo(25, 22); ctx.lineTo(27, 30); ctx.lineTo(20, 25); ctx.lineTo(13, 30); ctx.lineTo(15, 22); ctx.lineTo(10, 17); ctx.lineTo(17, 17); ctx.closePath(); ctx.fill(); break;
  }
  ctx.restore();
}

function getBossNameIT(key: string): string { const app = appBossName(key, 'it'); if (app) return app; const names: Record<string, string> = { 'boss_death_star': 'MORTE NERA', 'boss_xenomorph': 'REGINA XENOMORFA', 'boss_cthulhu': 'CTHULHU COSMICO', 'boss_borg_cube': 'CUBO BORG', 'boss_space_kraken': 'KRAKEN SPAZIALE', 'boss_galaxy_devourer': 'DIVORATORE DI GALASSIE', 'boss_void_emperor': 'IMPERATORE DEL VUOTO', 'boss_cosmic_horror': 'ORRORE COSMICO' }; return names[key] || 'BOSS'; }
function getBossNameEN(key: string): string { const app = appBossName(key, 'en'); if (app) return app; const names: Record<string, string> = { 'boss_death_star': 'DEATH STAR', 'boss_xenomorph': 'XENOMORPH QUEEN', 'boss_cthulhu': 'COSMIC CTHULHU', 'boss_borg_cube': 'BORG CUBE', 'boss_space_kraken': 'SPACE KRAKEN', 'boss_galaxy_devourer': 'GALAXY DEVOURER', 'boss_void_emperor': 'VOID EMPEROR', 'boss_cosmic_horror': 'COSMIC HORROR' }; return names[key] || 'BOSS'; }
function getBossNameES(key: string): string { const app = appBossName(key, 'es'); if (app) return app; const names: Record<string, string> = { 'boss_death_star': 'ESTRELLA DE LA MUERTE', 'boss_xenomorph': 'REINA XENOMORFA', 'boss_cthulhu': 'CTHULHU CÓSMICO', 'boss_borg_cube': 'CUBO BORG', 'boss_space_kraken': 'KRAKEN ESPACIAL', 'boss_galaxy_devourer': 'DEVORADOR DE GALAXIAS', 'boss_void_emperor': 'EMPERADOR DEL VACÍO', 'boss_cosmic_horror': 'HORROR CÓSMICO' }; return names[key] || 'JEFE'; }
function getBossNameFR(key: string): string { const app = appBossName(key, 'fr'); if (app) return app; const names: Record<string, string> = { 'boss_death_star': 'ÉTOILE DE LA MORT', 'boss_xenomorph': 'REINE XÉNOMORPHE', 'boss_cthulhu': 'CTHULHU COSMIQUE', 'boss_borg_cube': 'CUBE BORG', 'boss_space_kraken': 'KRAKEN SPATIAL', 'boss_galaxy_devourer': 'DÉVOREUR DE GALAXIES', 'boss_void_emperor': 'EMPEREUR DU VIDE', 'boss_cosmic_horror': 'HORREUR COSMIQUE' }; return names[key] || 'BOSS'; }
function getBossNameZH(key: string): string { const app = appBossName(key, 'zh'); if (app) return app; const names: Record<string, string> = { 'boss_death_star': '死星', 'boss_xenomorph': '异形女王', 'boss_cthulhu': '宇宙克苏鲁', 'boss_borg_cube': '博格立方体', 'boss_space_kraken': '太空克拉肯', 'boss_galaxy_devourer': '银河吞噬者', 'boss_void_emperor': '虚空皇帝', 'boss_cosmic_horror': '宇宙恐怖' }; return names[key] || 'BOSS'; }

// Aiuti usati dal modulo dei boss
export { genId as newId, spawnParticles, shieldPulse, spawnDamageNumber };


/** Proiettili con un aspetto dedicato (Lancia del Vuoto, fiamme, prisma, fendenti). Ritorna true se disegnato. */
function drawWeaponProjectile(ctx: CanvasRenderingContext2D, proj: Projectile, state: GameState): boolean {
  if (drawEvolvedProjectile(ctx, proj, state.time)) return true;
  const t = proj.type;
  if (t !== 'void_lance' && t !== 'flame_puff' && t !== 'prism_ray' && t !== 'prism_shard' && t !== 'arc_slash') return false;
  const rot = Math.atan2(proj.vel.y, proj.vel.x);
  ctx.save();
  if (t === 'void_lance') {
    // scia viola + punta di lancia luminosa
    if (proj.trail && proj.trail.length > 1) {
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 1; i < proj.trail.length; i++) { const a = i / proj.trail.length; ctx.strokeStyle = proj.color; ctx.globalAlpha = a * 0.5; ctx.lineWidth = 2 + a * 7; ctx.beginPath(); ctx.moveTo(proj.trail[i - 1].x, proj.trail[i - 1].y); ctx.lineTo(proj.trail[i].x, proj.trail[i].y); ctx.stroke(); }
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    }
    ctx.translate(proj.pos.x, proj.pos.y); ctx.rotate(rot);
    const L = proj.evolved ? 40 : 32;
    const g = ctx.createLinearGradient(-L, 0, L, 0); g.addColorStop(0, 'rgba(60,0,90,0)'); g.addColorStop(0.45, proj.color); g.addColorStop(1, '#ffffff');
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(L, 0); ctx.lineTo(L * 0.25, -6); ctx.lineTo(-L, -2); ctx.lineTo(-L, 2); ctx.lineTo(L * 0.25, 6); ctx.closePath(); ctx.fill();
    ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.45 + Math.sin(state.time * 30) * 0.15; ctx.fillStyle = proj.color; ctx.beginPath(); ctx.ellipse(L * 0.3, 0, L * 0.8, 9, 0, 0, Math.PI * 2); ctx.fill();
  } else if (t === 'flame_puff') {
    const k = 1 - proj.lifetime / proj.maxLifetime;
    ctx.translate(proj.pos.x, proj.pos.y); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = Math.max(0, 1 - k * k) * 0.85;
    const r = proj.radius; const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
    g.addColorStop(0, k < 0.35 ? '#fffbe0' : '#ffd36b'); g.addColorStop(0.35, proj.evolved ? '#ff9a2e' : '#ffae3d'); g.addColorStop(0.7, k < 0.6 ? '#ff5a14' : '#b8260a'); g.addColorStop(1, 'rgba(120,20,0,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
  } else if (t === 'prism_ray') {
    if (proj.trail && proj.trail.length > 1) { const tail = proj.trail[0]; const g = ctx.createLinearGradient(tail.x, tail.y, proj.pos.x, proj.pos.y); g.addColorStop(0, 'rgba(255,77,109,0)'); g.addColorStop(0.3, 'rgba(255,230,109,0.6)'); g.addColorStop(0.6, 'rgba(105,240,174,0.8)'); g.addColorStop(0.85, 'rgba(77,171,255,0.9)'); g.addColorStop(1, '#ffffff'); ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = g; ctx.lineWidth = proj.evolved ? 7 : 5; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(tail.x, tail.y); ctx.lineTo(proj.pos.x, proj.pos.y); ctx.stroke(); }
    ctx.translate(proj.pos.x, proj.pos.y); ctx.rotate(rot); ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.moveTo(12, 0); ctx.lineTo(0, -6); ctx.lineTo(-8, 0); ctx.lineTo(0, 6); ctx.closePath(); ctx.fill();
    ctx.globalAlpha = 0.5; ctx.fillStyle = proj.evolved ? '#ffd86b' : '#bfe8ff'; ctx.beginPath(); ctx.arc(0, 0, 11, 0, Math.PI * 2); ctx.fill();
  } else if (t === 'prism_shard') {
    if (proj.trail && proj.trail.length > 1) { const tail = proj.trail[0]; ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = proj.color; ctx.globalAlpha = 0.6; ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(tail.x, tail.y); ctx.lineTo(proj.pos.x, proj.pos.y); ctx.stroke(); ctx.globalAlpha = 1; }
    ctx.translate(proj.pos.x, proj.pos.y); ctx.rotate(rot); ctx.fillStyle = proj.color; ctx.beginPath(); ctx.moveTo(proj.radius * 1.8, 0); ctx.lineTo(-proj.radius, -proj.radius * 0.7); ctx.lineTo(-proj.radius * 0.4, 0); ctx.lineTo(-proj.radius, proj.radius * 0.7); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(proj.radius * 0.5, 0, proj.radius * 0.35, 0, Math.PI * 2); ctx.fill();
  } else {
    // fendente a mezzaluna
    const k = proj.lifetime / proj.maxLifetime; const r = proj.radius;
    ctx.translate(proj.pos.x, proj.pos.y); ctx.rotate(rot); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = Math.min(1, k * 1.6);
    ctx.lineCap = 'round';
    ctx.strokeStyle = proj.color; ctx.globalAlpha *= 0.35; ctx.lineWidth = r * 0.55; ctx.beginPath(); ctx.arc(-r * 0.5, 0, r, -1.05, 1.05); ctx.stroke();
    ctx.globalAlpha = Math.min(1, k * 1.6); ctx.lineWidth = r * 0.22; ctx.beginPath(); ctx.arc(-r * 0.5, 0, r, -1.0, 1.0); ctx.stroke();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(2, r * 0.07); ctx.beginPath(); ctx.arc(-r * 0.5, 0, r * 1.02, -0.85, 0.85); ctx.stroke();
  }
  ctx.restore();
  return true;
}

/** Singolarita' del Buco Nero e squarci della Lancia del Vuoto. */
function drawSpecialPool(ctx: CanvasRenderingContext2D, pool: NebulaPool, state: GameState): void {
  const life = pool.lifetime / pool.maxLifetime;
  const appear = Math.min(1, pool.lifetime * 5); const fade = Math.min(1, (1 - life) * 4);
  const a = appear * fade; const r = pool.radius * (0.6 + 0.4 * appear);
  const { x, y } = pool.pos;
  ctx.save();
  if (pool.kind === 'singularity') {
    // disco di accrescimento che ruota + nucleo nero
    ctx.globalAlpha = a * 0.55; const g = ctx.createRadialGradient(x, y, r * 0.15, x, y, r); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.35, pool.color + 'aa'); g.addColorStop(0.6, '#ff9d4d55'); g.addColorStop(1, pool.color + '00');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    ctx.globalCompositeOperation = 'lighter'; ctx.lineWidth = 2.5;
    for (let i = 0; i < 5; i++) { const st = state.time * (3.2 - i * 0.35) + i * 1.3; const rr = r * (0.3 + i * 0.13); ctx.strokeStyle = i % 2 ? '#ffb36b' : pool.color; ctx.globalAlpha = a * (0.75 - i * 0.1); ctx.beginPath(); ctx.arc(x, y, rr, st, st + Math.PI * 1.1); ctx.stroke(); }
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = a;
    ctx.fillStyle = '#000000'; ctx.beginPath(); ctx.arc(x, y, r * 0.2, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#ffe2b0'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, r * 0.21, 0, Math.PI * 2); ctx.stroke();
  } else {
    // squarcio del vuoto: fenditura viola che pulsa
    ctx.translate(x, y); ctx.rotate(pool.id.length + state.time * 0.4);
    ctx.globalAlpha = a * 0.4; const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r); g.addColorStop(0, pool.color + 'cc'); g.addColorStop(1, pool.color + '00'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = a; ctx.globalCompositeOperation = 'lighter'; const w = r * 0.18 * (1 + Math.sin(state.time * 18) * 0.15);
    ctx.fillStyle = pool.color; ctx.beginPath(); ctx.ellipse(0, 0, r * 0.75, w, 0, 0, Math.PI * 2); ctx.fill();
    ctx.globalCompositeOperation = 'source-over'; ctx.fillStyle = '#12001f'; ctx.beginPath(); ctx.ellipse(0, 0, r * 0.62, w * 0.45, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}


/** Quanti boss sono stati sconfitti oltre il terzo: da li' in poi ogni boss rende le ondate piu' dure. */
function postBossStep(state: GameState): number {
  return state.gameMode === 'boss_rush' ? 0 : Math.max(0, (state.bossesDefeated || 0) - 2);
}

/** Quanti mostri normali possono ancora entrare in scena (il tetto sale un po' dopo il 4o boss). */
function enemyRoom(state: GameState): number {
  const cap = Math.min(270, 200 + postBossStep(state) * 14);
  let normal = 0; for (const e of state.enemies) if (!e.isBoss && !e.isMini) normal++;
  return Math.max(0, cap - normal);
}
