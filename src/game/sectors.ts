// ---------------------------------------------------------------------------
// SETTORI: 8 missioni brevi (15 ondate, circa 8 minuti) da sbloccare una dopo l'altra.
//   0:35 primo mini boss     ondata 5  primo boss
//   ondata 8  mini boss      ondata 10 secondo boss
//   ondata 13 mini boss      ondata 15 boss finale (sconfitto = settore completato)
// Ogni settore ha il suo sfondo (stesso indice in SCENERIES), i suoi nemici e il suo boss finale.
// ---------------------------------------------------------------------------
import type { EnemyType } from './types';

type L6 = Record<'it' | 'en' | 'es' | 'fr' | 'zh' | 'pl', string>;
export interface Sector {
  name: L6;
  /** nemici leggeri dei primi 45 secondi, poi il gruppo del settore, dal minuto 3 anche i pesanti */
  early: EnemyType[]; mid: EnemyType[]; late: EnemyType[];
  minis: [EnemyType, EnemyType, EnemyType];
  bosses: [EnemyType, EnemyType, EnemyType];
  /** chi forma il cerchio delle ondate 6 e 11 */
  ring: EnemyType;
}

export const SECTORS: Sector[] = [
  { name: { it: 'Orlo della Nebulosa', en: "Nebula's Edge", es: 'Borde de la Nebulosa', fr: 'Lisière de la Nébuleuse', zh: '星云边缘', pl: 'Skraj Mgławicy' },
    early: ['asteroid_small', 'swarm', 'drone_sentinel'], mid: ['drone_sentinel', 'star_raider', 'asteroid_medium', 'swarm'], late: ['star_raider', 'drone_sentinel', 'asteroid_large', 'imperial_probe', 'void_crawler'],
    minis: ['mini_sentinel', 'mini_hunter', 'mini_warden'], bosses: ['boss_borg_cube', 'boss_xenomorph', 'boss_death_star'], ring: 'star_fish' },
  { name: { it: 'Cintura di Smeraldo', en: 'Emerald Belt', es: 'Cinturón Esmeralda', fr: "Ceinture d'Émeraude", zh: '翡翠星带', pl: 'Szmaragdowy Pas' },
    early: ['star_beetle', 'swarm', 'void_crawler'], mid: ['star_beetle', 'void_spider', 'star_scorpion', 'swarm'], late: ['void_spider', 'star_scorpion', 'cosmic_crab', 'void_stinger', 'parasite'],
    minis: ['mini_hunter', 'mini_warden', 'mini_reaper'], bosses: ['boss_death_star', 'boss_cthulhu', 'boss_xenomorph'], ring: 'star_beetle' },
  { name: { it: 'Fucina Ardente', en: 'Burning Forge', es: 'Forja Ardiente', fr: 'Forge Ardente', zh: '炽热熔炉', pl: 'Płonąca Kuźnia' },
    early: ['asteroid_small', 'swarm', 'star_scorpion'], mid: ['asteroid_medium', 'asteroid_large', 'kamikaze', 'star_scorpion'], late: ['asteroid_large', 'kamikaze', 'star_scorpion', 'guardian', 'cosmic_crab'],
    minis: ['mini_warden', 'mini_sentinel', 'mini_reaper'], bosses: ['boss_death_star', 'boss_xenomorph', 'boss_cthulhu'], ring: 'star_scorpion' },
  { name: { it: "Mare d'Ambra", en: 'Amber Sea', es: 'Mar de Ámbar', fr: "Mer d'Ambre", zh: '琥珀之海', pl: 'Bursztynowe Morze' },
    early: ['drone_sentinel', 'swarm', 'star_raider'], mid: ['star_raider', 'imperial_probe', 'drone_sentinel', 'swarm'], late: ['star_destroyer', 'imperial_probe', 'star_raider', 'kamikaze', 'guardian'],
    minis: ['mini_sentinel', 'mini_reaper', 'mini_hunter'], bosses: ['boss_death_star', 'boss_space_kraken', 'boss_borg_cube'], ring: 'star_raider' },
  { name: { it: 'Anelli di Ghiaccio', en: 'Rings of Ice', es: 'Anillos de Hielo', fr: 'Anneaux de Glace', zh: '冰霜之环', pl: 'Lodowe Pierścienie' },
    early: ['star_fish', 'swarm', 'star_jelly'], mid: ['star_jelly', 'star_fish', 'nebula_wraith', 'swarm'], late: ['cosmic_squid', 'star_jelly', 'nebula_wraith', 'cosmic_moth', 'void_worm'],
    minis: ['mini_warden', 'mini_hunter', 'mini_sentinel'], bosses: ['boss_cthulhu', 'boss_xenomorph', 'boss_space_kraken'], ring: 'star_jelly' },
  { name: { it: 'Nube Corallo', en: 'Coral Cloud', es: 'Nube de Coral', fr: 'Nuage de Corail', zh: '珊瑚星云', pl: 'Koralowa Chmura' },
    early: ['cosmic_leech', 'swarm', 'cosmic_moth'], mid: ['cosmic_moth', 'cosmic_leech', 'void_stinger', 'swarm'], late: ['cosmic_moth', 'void_stinger', 'parasite', 'cosmic_squid', 'void_spider'],
    minis: ['mini_hunter', 'mini_reaper', 'mini_warden'], bosses: ['boss_borg_cube', 'boss_void_emperor', 'boss_galaxy_devourer'], ring: 'cosmic_moth' },
  { name: { it: 'Frontiera Perduta', en: 'Lost Frontier', es: 'Frontera Perdida', fr: 'Frontière Perdue', zh: '失落边疆', pl: 'Utracona Granica' },
    early: ['void_crawler', 'swarm', 'cosmic_crab'], mid: ['cosmic_crab', 'void_crawler', 'void_worm', 'swarm'], late: ['cosmic_crab', 'void_worm', 'guardian', 'star_destroyer', 'star_beetle'],
    minis: ['mini_reaper', 'mini_sentinel', 'mini_warden'], bosses: ['boss_space_kraken', 'boss_galaxy_devourer', 'boss_void_emperor'], ring: 'cosmic_crab' },
  { name: { it: 'Cuore del Vuoto', en: 'Heart of the Void', es: 'Corazón del Vacío', fr: 'Cœur du Vide', zh: '虚空之心', pl: 'Serce Pustki' },
    early: ['nebula_wraith', 'swarm', 'void_stinger'], mid: ['nebula_wraith', 'void_worm', 'void_stinger', 'imperial_probe'], late: ['void_worm', 'nebula_wraith', 'star_destroyer', 'parasite', 'guardian', 'cosmic_squid'],
    minis: ['mini_reaper', 'mini_warden', 'mini_hunter'], bosses: ['boss_void_emperor', 'boss_galaxy_devourer', 'boss_cosmic_horror'], ring: 'nebula_wraith' },
];
export const SECTOR_COUNT = SECTORS.length;

/** Vita dei boss e dei mini boss per posizione (non per tipo: cosi' la difficolta' dipende solo dal settore). */
export const SECTOR_BOSS_HP = [850, 1900, 3300];
/** Nei Settori i boss si indeboliscono prima che nelle altre modalita': la missione deve durare circa 8 minuti. */
export const SECTOR_FATIGUE = { after: 45, rate: 0.011 };
export const SECTOR_MINI_HP = [95, 500, 1100];
/** Quanto un settore e' piu' duro del primo: vita dei nemici, danni e quantita'. */
export const sectorPower = (i: number) => ({ hp: 1 + 0.13 * i, damage: 1 + 0.08 * i, rate: 1 + 0.02 * i });

export function sectorPool(i: number, time: number): EnemyType[] {
  const s = SECTORS[i] || SECTORS[0];
  return time < 45 ? s.early : time < 180 ? s.mid : s.late;
}
/**
 * Quanti nemici arrivano insieme quando tocca allo sciame, nei primi 3 minuti: pochi nel primo settore (come nella Normale),
 * poi sempre di piu'. Con 5 per tutti il primo settore era piu' duro all'inizio della Normale.
 */
export function sectorSwarmGroup(i: number, time: number): number {
  const k = Math.max(0, Math.min(1, i / (SECTOR_COUNT - 1)));
  return time < 45 ? 2 + Math.round(3 * k) : 1 + Math.round(4 * k);
}
export const sectorName = (i: number, lang: string): string => { const n = (SECTORS[i] || SECTORS[0]).name; return (n as Record<string, string>)[lang] || n.en; };

/** `cleared`: quanti settori di fila sono stati completati (0-8). */
export const sectorUnlocked = (cleared: number, i: number): boolean => i <= cleared && i < SECTOR_COUNT;
export const winSector = (cleared: number, i: number): number => Math.min(SECTOR_COUNT, Math.max(cleared, i === cleared ? i + 1 : cleared));
