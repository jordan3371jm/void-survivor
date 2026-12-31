import type { Gadgets } from './gadgets';
import type { SpecialState } from './specials';
export interface Vector2 {
  x: number;
  y: number;
}

export interface Entity {
  id: string;
  pos: Vector2;
  vel: Vector2;
  radius: number;
  hp: number;
  maxHp: number;
  damage: number;
}

export interface Player extends Entity {
  exp: number;
  level: number;
  expToNext: number;
  speed: number;
  magnetRange: number;
  abilities: Ability[];
  fusions: Fusion[];
  invincibleTimer: number;
  armor: number;
  shootFlash: number;
  shieldHits: number;
  points: number;
  currentShip: ShipType;
  abilityAttackBonuses: Record<string, number>;
  weaponPower: number;
  maxHealthBonus: number;
  regenPerSecond: number;
  cooldownReduction: number;
  areaBonus: number;
  projectileSpeedBonus: number;
  durationBonus: number;
  projectileCountBonus: number;
  moveSpeedBonus: number;
  pickupRangeBonus: number;
  luckBonus: number;
  rarityBonus: number;
  expBonus: number;
  coinBonus: number;
  hasRevive: boolean;
  /** true dopo che la resurrezione di 'Polvere cosmica' è stata usata (una sola volta per partita) */
  dustReviveUsed?: boolean;
  curseLevel: number;
  critChance: number;
  critDamage: number;
  // Valori di base (nave + potenziamenti dello shop) catturati al primo calcolo delle passive.
  // Servono a rendere applyPassiveAbilities() ripetibile senza accumuli ne' perdite.
  base?: { maxHp: number; speed: number; magnetRange: number; armor: number; regen: number; luck: number; exp: number; crit: number };
  /** bonus proprio della nave (vedi ships.ts), sommato dalle passive */
  shipBonus?: import('./ships').ShipBonus;
}

export interface Enemy extends Entity {
  type: EnemyType;
  /** secondi di scontro con questo boss (per la fatica dopo 75 s) */
  fightTime?: number;
  /** la scritta "il boss si indebolisce" e' gia' stata mostrata */
  fatigueAnnounced?: boolean;
  /** Boss Rush: soglia di vita sotto la quale il boss perde il prossimo cristallo di esperienza */
  expDropHp?: number;
  /** mini boss: usa le mosse con preavviso dei boss, ma non ferma le ondate */
  isMini?: boolean;
  speed: number;
  expValue: number;
  color: string;
  pattern: 'chase' | 'zigzag' | 'kamikaze' | 'shoot' | 'parasite' | 'swarm' | 'boss' | 'special';
  shootTimer?: number;
  shootInterval?: number;
  zigzagTimer?: number;
  phaseTimer?: number;
  isBoss?: boolean;
  bossPhase?: number;
  freezeTimer?: number;
  slowTimer?: number;
  baseSpeed?: number;
  attackState?: 'idle' | 'charging' | 'firing' | 'cooldown';
  attackTimer?: number;
  currentAttack?: string;
  attackData?: any;
  /** spinta ricevuta (Onde Gravitazionali), in unita' al secondo: si esaurisce da sola */
  push?: Vector2;
  /** movimento proprio del tipo (vedi enemyAI.ts) */
  mv?: EnemyMove;
  /** nemici speciali: fase, mira, cure (vedi specials.ts) */
  sp?: SpecialState;
  /** uscito dal nido con questo id */
  nest?: string;
  /** boss o mini boss seminato: corre a riprendere la nave finche' non e' di nuovo sullo schermo (vedi stragglers.ts) */
  chasing?: boolean;
  /** se n'e' andato da solo (Ladro): si toglie senza premio */
  gone?: boolean;
}

/** Stato del movimento di un nemico: `t` tempo nella fase, `phase` 0 = normale, `a` direzione bloccata o rotta, `seed` 0..1. */
export interface EnemyMove { t: number; phase: number; a: number; seed: number; clock: number; }

export interface Projectile extends Entity {
  fromPlayer: boolean;
  /** sparato da un'arma evoluta (piu' grande, alone dorato) */
  evolved?: boolean;
  lifetime: number;
  maxLifetime: number;
  type: ProjectileType;
  /** nemico che l'ha sparato (per sapere chi ha dato il colpo finale) */
  by?: EnemyType;
  piercing?: number;
  /** nemici già colpiti da questo proiettile perforante (evita di colpire lo stesso nemico a ogni frame) */
  hitIds?: string[];
  homing?: boolean;
  aoeRadius?: number;
  duration?: number;
  maxBounces?: number;
  bouncesLeft?: number;
  lastHitEnemy?: string;
  /** boomerang sulla via del ritorno */
  returning?: boolean;
  color: string;
  trail?: Vector2[];
  /** aspetto disegnato a mano (proiettili dei boss di Natale) */
  shape?: ProjShape;
  /** comportamento speciale (proiettili dei boss di Natale) */
  fx?: ProjFx;
}

export type ProjShape =
  | 'snowball' | 'icicle' | 'shard' | 'snowflake' | 'cork' | 'nut' | 'ribbon' | 'bulb'
  | 'ornament' | 'gift' | 'candycane' | 'coal' | 'reindeer';

export interface ProjFx {
  /** secondi di vita trascorsi */
  t: number;
  /** rotazione del disegno (rad/s) */
  spin?: number;
  /** boomerang: dopo `turnAt` secondi torna verso il boss `homeId` (o verso il punto di partenza) */
  turnAt?: number; homeId?: string; homeX?: number; homeY?: number; speed?: number;
  /** il raggio cresce di `grow` px/s fino a `growMax` */
  grow?: number; growMax?: number;
  /** attrito: la velocita' cala del `drag` per secondo */
  drag?: number;
  /** sospeso per `hold` secondi, poi parte a `holdSpeed` (verso il giocatore se holdAim, altrimenti lungo holdAngle) */
  hold?: number; holdSpeed?: number; holdAim?: boolean; holdAngle?: number;
  /** serpeggia: ampiezza (rad) e frequenza dell'oscillazione intorno alla direzione iniziale */
  waveAmp?: number; waveFreq?: number; baseAngle?: number;
  /** quando scade si rompe in frammenti */
  split?: { count: number; speed: number; damage: number; color: string; shape?: ProjShape; drag?: number };
}

export interface Particle {
  pos: Vector2;
  vel: Vector2;
  life: number;
  maxLife: number;
  color: string;
  size: number;
  type: 'explosion' | 'spark' | 'trail' | 'exp' | 'star';
}

export interface ExpOrb {
  pos: Vector2;
  value: number;
  radius: number;
  magnetized: boolean;
}

export interface Drone {
  id: string;
  pos: Vector2;
  vel: Vector2;
  radius: number;
  damage: number;
  lifetime: number;
  maxLifetime: number;
  color: string;
  angle: number;
}

export interface LaserSword {
  id: string;
  angle: number;
  distance: number;
  length: number;
  damage: number;
  color: string;
}

export interface OrbitingProbe {
  id: string;
  type: 'probe_x' | 'probe_y';
  pos: Vector2;
  angle: number;
  distance: number;
  damage: number;
  color: string;
  shootTimer: number;
  shootInterval: number;
  bombardmentZone: {
    angle: number;
    radius: number;
    active: boolean;
    duration: number;
    maxDuration: number;
    groupCount: number;
    currentGroup: number;
    groupTimer: number;
    groupInterval: number;
  };
  moveSpeed: number;
  rotationSpeed: number;
}

export interface GravityWave {
  id: string;
  pos: Vector2;
  radius: number;
  maxRadius: number;
  damage: number;
  color: string;
  lifetime: number;
  maxLifetime: number;
  expansionSpeed: number;
  damagedEnemies: Set<string>;
}

export interface NebulaPool {
  id: string;
  /** creata da un'arma evoluta */
  evo?: boolean;
  pos: Vector2;
  radius: number;
  damage: number;
  color: string;
  lifetime: number;
  maxLifetime: number;
  source?: string; // abilita' che l'ha creata (per le statistiche dei danni)
  hostile?: boolean; // creata da un boss: danneggia il giocatore, non i nemici
  /** aspetto e comportamento speciali: singolarita' (attira i nemici) o squarcio del vuoto */
  kind?: 'singularity' | 'rift';
  /** forza con cui attira i nemici verso il centro (px/s) */
  pull?: number;
}

export interface StormHitbox {
  id: string;
  pos: Vector2;
  radius: number;
  damage: number;
  color: string;
  lifetime: number;
  maxLifetime: number;
  rotation: number;
}

export interface DamageNumber {
  id: string;
  pos: Vector2;
  value: number;
  lifetime: number;
  maxLifetime: number;
  color: string;
  isCrit: boolean;
  /** testo al posto del numero (monete del Ladro) */
  label?: string;
}

export type AbilityType = 
  | 'photon_gun' | 'ion_gun' | 'drone_swarm' | 'gravity_waves' | 'void_lance'
  | 'cryo_lance' | 'energy_shield' | 'asteroid_fragment' | 'antimatter_bomb'
  | 'laser_swords' | 'homing_laser' | 'kinetic_darts' | 'meteor'
  | 'neutronium_boomerang' | 'orbiting_satellites' | 'plasma_flamethrower'
  | 'gravity_field' | 'corrosive_nebula' | 'quantum_bounce' | 'ion_storm'
  | 'stellar_blackhole' | 'probe_x' | 'probe_y' | 'prism_ray' | 'arc_slash'
  | 'volt_arc' | 'star_mines' | 'siege_turret' | 'solar_beacon' | 'edge_saw'
  | 'passive_fusion_core' | 'passive_plating' | 'passive_neutronium_heart'
  | 'passive_regen_core' | 'passive_void_tome' | 'passive_stellar_candelabrum'
  | 'passive_kinetic_accelerator' | 'passive_quantum_binder' | 'passive_molecular_replicator'
  | 'passive_ionic_thrusters' | 'passive_gravity_field' | 'passive_stellar_fortune'
  | 'passive_galactic_crown' | 'passive_cosmic_dust' | 'passive_quantum_reactor'
  | 'passive_pulsar_heart' | 'passive_galactic_coin';

export interface Ability {
  type: AbilityType;
  level: number;
  maxLevel: number;
  timer: number;
  cooldown: number;
  damage: number;
  area: number;
  projectiles: number;
  name: string;
  description: string;
  color: string;
  rarity: number;
  evolved?: boolean; // arma evoluta (livello massimo + passiva abbinata + scrigno)
}

export interface Fusion {
  type: string;
  name: string;
  description: string;
  components: [AbilityType, AbilityType];
  color: string;
  active: boolean;
}

export interface Star {
  x: number;
  y: number;
  size: number;
  speed: number;
  brightness: number;
  layer: number;
}

export interface Nebula {
  x: number;
  y: number;
  radius: number;
  color: string;
  speed: number;
  opacity: number;
}

export type EnemyType = 
  | 'asteroid_small' | 'asteroid_medium' | 'asteroid_large'
  | 'drone_sentinel' | 'star_raider' | 'void_crawler' | 'nebula_wraith'
  | 'cosmic_leech' | 'star_jelly' | 'void_worm' | 'star_beetle'
  | 'cosmic_moth' | 'void_stinger' | 'star_scorpion' | 'cosmic_crab'
  | 'void_spider' | 'star_fish' | 'cosmic_squid' | 'star_destroyer'
  | 'imperial_probe' | 'kamikaze' | 'parasite' | 'guardian' | 'swarm'
  | 'living_crystal' | 'crystal_shard' | 'repair_drone' | 'void_sniper' | 'hive_nest' | 'star_thief'
  | 'boss_death_star' | 'boss_xenomorph' | 'boss_cthulhu' | 'boss_borg_cube'
  | 'boss_space_kraken' | 'boss_galaxy_devourer' | 'boss_void_emperor' | 'boss_cosmic_horror'
  | 'mini_sentinel' | 'mini_hunter' | 'mini_warden' | 'mini_reaper'
  // evento di Natale
  | 'xmas_snowman' | 'xmas_gingerbread' | 'xmas_bauble' | 'xmas_elf_fighter' | 'xmas_candy_swarm' | 'xmas_reindeer'
  | 'mini_nutcracker' | 'mini_gift_mimic' | 'mini_dark_tree'
  | 'boss_frost_titan' | 'boss_krampus' | 'boss_santa';

export type ShipType = 
  | 'starter' | 'fire_ship' | 'laser_ship' | 'electric_ship'
  | 'nuclear_ship' | 'shadow_ship' | 'mechanical_ship' | 'bio_ship'
  | 'photon_ship' | 'ion_ship' | 'drone_ship' | 'gravity_ship'
  | 'void_ship' | 'cryo_ship' | 'shield_ship' | 'asteroid_ship'
  | 'kinetic_ship' | 'meteor_ship' | 'boomerang_ship' | 'quantum_ship'
  | 'blackhole_ship' | 'probe_x_ship' | 'probe_y_ship'
  | 'tie_fighter_ship' | 'viper_ship' | 'federation_ship'
  | 'sleigh_ship';

export interface Ship {
  type: ShipType;
  name: string;
  description: string;
  price: number;
  color: string;
  activeAbility: string;
  owned: boolean;
}

export type ProjectileType = 
  | 'photon_shot' | 'ion_shot' | 'gravity_wave' | 'void_lance' | 'cryo_beam'
  | 'asteroid_frag' | 'antimatter_explosion' | 'antimatter_bomb_proj' | 'enemy_bullet' | 'homing_laser_beam'
  | 'kinetic_dart' | 'meteor_proj' | 'boomerang_proj' | 'plasma_ball'
  | 'nebula_pool' | 'quantum_proj' | 'quantum_bounce_proj' | 'lightning_bolt' | 'blackhole_wave'
  | 'probe_laser_red' | 'probe_laser_blue' | 'bullet'
  | 'boss_laser_big' | 'boss_laser_small' | 'acid_blob' | 'tractor_beam' | 'boss_bolt'
  | 'flame_puff' | 'prism_ray' | 'prism_shard' | 'arc_slash' | 'turret_shot' | 'sniper_shot';

export interface LevelUpChoice {
  type: 'ability' | 'upgrade' | 'stat';
  abilityType?: AbilityType;
  stat?: 'speed' | 'maxHp' | 'magnet' | 'armor' | 'damage';
  name: string;
  description: string;
  icon: string;
  color: string;
}

export type GameMode = 'normal' | 'endless' | 'boss_rush' | 'christmas' | 'sectors';

export interface GameState {
  player: Player;
  enemies: Enemy[];
  projectiles: Projectile[];
  particles: Particle[];
  expOrbs: ExpOrb[];
  drones: Drone[];
  laserSwords: LaserSword[];
  orbitingProbes: OrbitingProbe[];
  gravityWaves: GravityWave[];
  nebulaPools: NebulaPool[];
  stormHitboxes: StormHitbox[];
  damageNumbers: DamageNumber[];
  stars: Star[];
  nebulae: Nebula[];
  camera: Vector2;
  time: number;
  wave: number;
  waveTimer: number;
  gameOver: boolean;
  paused: boolean;
  levelUpPending: boolean;
  levelUpChoices: LevelUpChoice[];
  score: number;
  kills: number;
  bossActive: boolean;
  currentBossType: EnemyType | null;
  bossNameTimer: number;
  screenShake: number;
  keys: Set<string>;
  coinsEarned: number;
  diamondsEarned: number;
  reviveUsed: boolean;
  revivePending: boolean;
  abilityDamageStats: Record<string, number>;
  speedMultiplier: number;
  speedBoostTimer: number;
  gameMode: GameMode;
  bossRushIndex: number; // Indice del boss corrente in modalità Boss Rush
  bossesDefeated?: number; // boss sconfitti in questa partita
  bossSpawnCount?: number; // boss gia' comparsi (modalita' normale/endless)
  nextBossWave?: number; // ondata in cui arriva il prossimo boss
  victory?: boolean; // true se la partita e' finita con una vittoria
  bossHazards?: unknown[];
  pickups?: Pickup[]; // cuori, magneti e scrigni a terra
  crates?: Crate[]; // contenitori da rompere sparsi nel mondo
  crateTimer?: number; // secondi alla prossima comparsa di un contenitore
  stasisTimer?: number; // secondi di stasi rimasti (nemici normali bloccati e innocui)
  bombFlash?: number; // lampo bianco della bomba (1 -> 0)
  chestsOpened?: number;
  evolutionsDone?: number;
  chestPending?: ChestReward[] | null; // scrigno aperto: la partita aspetta che il giocatore veda le ricompense
  banishes?: number; // "escludi" disponibili nel level up (toglie un potere per tutta la partita)
  banished?: string[]; // poteri esclusi in questa partita
  rerolls?: number; // "rigenera" disponibili nel level up // zone di pericolo degli attacchi dei boss (vedi bosses.ts)
  touchDir?: Vector2 | null; // direzione analogica da touch/joystick (lunghezza 0..1)
  
  // Statistiche per partita singola
  currentPlayTime: number;
  currentLevel: number;
  currentWave: number;
  currentScore: number;
  currentKills: number;
  /** modalita' leggera (meno effetti) attivata da App quando gli fps calano */
  lowFx?: boolean;
  /** ultima ondata per cui si e' deciso l'evento speciale */
  eventWave?: number;
  /** sciami annunciati che entrano in scena al tempo `at` */
  pendingSwarms?: PendingSwarm[];
  /** scritta dell'evento in corso (sciame, mini boss) */
  eventBanner?: { text: string; t: number; /** durata, se diversa da 3 s */ dur?: number } | null;
  /** nemici speciali: prossimo arrivo di ciascuno e tipi gia' incontrati dal giocatore */
  foeTimers?: Partial<Record<EnemyType, number>>;
  metFoes?: EnemyType[];
  /** secondi al prossimo richiamo di un nemico rimasto lontano (vedi stragglers.ts) */
  recallTimer?: number;
  /** ultimo nemico (o boss) che ha tolto vita alla nave */
  lastHitBy?: EnemyType;
  /** effetti visivi di breve durata (colpi, esplosioni, entrata e morte dei boss) */
  fx?: Fx[];
  /** ultimo boss sconfitto: secondi che mancano alla schermata di vittoria (si vede l'esplosione) */
  endTimer?: number;
  /** modalita' Settori: indice del settore, 0-7 (vedi sectors.ts) */
  sector?: number;
  /** prossimo evento dell'apertura della partita (indice in OPENING, vedi waves.ts) */
  openingStep?: number;
  /** avviso rosso ai bordi dopo un colpo subito: 1 -> 0 */
  hurt?: number;
  /** scenario di sfondo: passaggio da `from` a `to` (k 0 -> 1) */
  scenery?: { from: number; to: number; k: number };
  /** mine, torrette, seghe, scariche e raggi delle armi della 1.22 (vedi gadgets.ts) */
  gadgets?: Gadgets;
  /** secondi di rallentatore rimasti (morte di un boss) */
  slowMo?: number;
}

/** Materia di un nemico: decide come va in pezzi. */
export type Matter = 'rock' | 'metal' | 'flesh' | 'energy';
export type FxKind = 'hit' | 'crit' | 'muzzle' | 'burst' | 'ring' | 'impact' | 'block' | 'warp' | 'bossdeath';
/** Effetto visivo di breve durata (vedi fx.ts): non influisce sul gioco. */
export interface Fx {
  kind: FxKind;
  x: number; y: number;
  t: number; dur: number;
  size: number; color: string; angle: number;
  /** fissa la forma irregolare di schegge e scintille */
  seed: number;
  matter?: Matter;
  /** morte di un boss: quale corpo disegnare e di chi era (l'animazione continua da dov'era) */
  enemyType?: EnemyType;
  bodyId?: string;
}
export interface PendingSwarm { at: number; a: number; n: number; }
export interface Pickup {
  id: string;
  /** coin/coinbag: monete; bomb: distrugge i nemici sullo schermo; freeze: stasi (nemici bloccati) */
  type: 'heart' | 'magnet' | 'chest' | 'coin' | 'coinbag' | 'bomb' | 'freeze';
  pos: Vector2;
  t: number;
  /** monete contenute (coin e coinbag) */
  value?: number;
}

/** Contenitore da rompere (pacco regalo a Natale, capsula di rifornimenti altrove): lascia un oggetto. */
export interface Crate {
  id: string;
  kind: 'gift' | 'capsule';
  pos: Vector2;
  hp: number;
  maxHp: number;
  /** tempo di vita e lampeggio quando viene colpito */
  t: number;
  hit: number;
}

export interface ChestReward {
  kind: 'evolve' | 'upgrade' | 'coins' | 'heal';
  abilityType?: AbilityType;
  level?: number;
  amount?: number;
}
