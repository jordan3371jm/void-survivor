// Bonus proprio di ogni nave: piccolo, sempre attivo, sommato a passive e potenziamenti del negozio.
// Prima le navi erano diverse solo per l'arma iniziale. Il prezzo non cambia: le piu' care hanno un bonus piu' ricco.
import type { ShipType } from './types';

/** Valori in frazione (0,1 = +10%), tranne armor (punti di difesa) e regen (vita al secondo). */
export interface ShipBonus { hp?: number; armor?: number; regen?: number; speed?: number; power?: number; crit?: number; area?: number; cooldown?: number; duration?: number; projSpeed?: number; magnet?: number; exp?: number; coin?: number }

export const SHIP_BONUS: Partial<Record<ShipType, ShipBonus>> = {
  shield_ship: { hp: 0.15 },
  cryo_ship: { duration: 0.2 },
  mechanical_ship: { armor: 2 },
  bio_ship: { regen: 0.6 },
  photon_ship: { projSpeed: 0.2 },
  ion_ship: { area: 0.12 },
  drone_ship: { duration: 0.25 },
  gravity_ship: { magnet: 0.5 },
  probe_x_ship: { exp: 0.08 },
  probe_y_ship: { crit: 0.06 },
  asteroid_ship: { hp: 0.25 },
  quantum_ship: { speed: 0.1 },
  boomerang_ship: { projSpeed: 0.25 },
  kinetic_ship: { projSpeed: 0.15, power: 0.05 },
  electric_ship: { cooldown: 0.08 },
  meteor_ship: { area: 0.18 },
  fire_ship: { power: 0.1 },
  viper_ship: { crit: 0.1 },
  tie_fighter_ship: { speed: 0.15 },
  nuclear_ship: { power: 0.08, area: 0.1 },
  shadow_ship: { speed: 0.08, armor: 3 },
  federation_ship: { hp: 0.25, cooldown: 0.06 },
  laser_ship: { power: 0.12, crit: 0.06 },
  void_ship: { power: 0.15, area: 0.12 },
  blackhole_ship: { area: 0.15 },
  sleigh_ship: { exp: 0.1, coin: 0.15 },
};

type Names = [it: string, en: string, es: string, fr: string, zh: string, pl: string];
const LABEL: Record<keyof ShipBonus, Names> = {
  hp: ['vita', 'health', 'vida', 'vie', '生命', 'życia'],
  armor: ['difesa', 'defense', 'defensa', 'défense', '防御', 'obrony'],
  regen: ['vita al secondo', 'health per second', 'vida por segundo', 'vie par seconde', '生命/秒', 'życia na sekundę'],
  speed: ['velocità', 'speed', 'velocidad', 'vitesse', '移动速度', 'prędkości'],
  power: ['danni', 'damage', 'daño', 'dégâts', '伤害', 'obrażeń'],
  crit: ['colpi critici', 'critical chance', 'golpes críticos', 'coups critiques', '暴击率', 'trafień krytycznych'],
  area: ['area dei colpi', 'attack area', 'área de ataque', 'zone d’effet', '攻击范围', 'obszaru ataku'],
  cooldown: ['tempo di ricarica', 'cooldown', 'recarga', 'recharge', '冷却时间', 'czasu odnowienia'],
  duration: ['durata effetti', 'effect duration', 'duración de efectos', 'durée des effets', '效果持续时间', 'czasu trwania efektów'],
  projSpeed: ['velocità dei colpi', 'projectile speed', 'velocidad de disparo', 'vitesse des tirs', '弹速', 'prędkości pocisków'],
  magnet: ['raggio di raccolta', 'pickup range', 'radio de recogida', 'rayon de collecte', '拾取范围', 'zasięgu zbierania'],
  exp: ['esperienza', 'experience', 'experiencia', 'expérience', '经验', 'doświadczenia'],
  coin: ['monete', 'coins', 'monedas', 'pièces', '金币', 'monet'],
};
const LANG = ['it', 'en', 'es', 'fr', 'zh', 'pl'];

/** Righe da mostrare nella scheda, es. ['+15% vita']. Il tempo di ricarica si riduce, quindi ha il segno meno. */
export function shipBonusText(type: string, lang: string): string[] {
  const b = SHIP_BONUS[type as ShipType]; if (!b) return [];
  const i = Math.max(0, LANG.indexOf(lang)), comma = lang === 'it' || lang === 'es' || lang === 'fr' || lang === 'pl';
  return (Object.keys(b) as (keyof ShipBonus)[]).map(k => {
    const v = b[k]!, flat = k === 'armor' || k === 'regen', n = flat ? String(v) : `${Math.round(v * 100)}%`;
    return `${k === 'cooldown' ? '−' : '+'}${comma ? n.replace('.', ',') : n} ${LABEL[k][i]}`;
  });
}
