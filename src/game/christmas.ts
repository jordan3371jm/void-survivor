// ---------------------------------------------------------------------------
// EVENTO DI NATALE (fino al 10 gennaio 2027 compreso)
// Modalita' a tempo con nemici, 3 mini boss e 3 boss a tema natalizio:
//   ondata 3  mini boss Schiaccianoci      ondata 5  boss Colosso di Ghiaccio
//   ondata 8  mini boss Regalo Mimic       ondata 10 boss Krampus
//   ondata 13 mini boss Albero Corrotto    ondata 15 boss finale Babbo Natale (sconfitto = vittoria)
// Nel negozio: Pacchetto di Natale con la Slitta Cometa.
// ---------------------------------------------------------------------------
import type { EnemyType } from './types';

/** Inizio e fine dell'evento (ora locale). La fine e' esclusa: l'evento vale tutto il 10 gennaio 2027. */
export const CHRISTMAS_START = new Date(2026, 11, 1, 0, 0, 0);
export const CHRISTMAS_END = new Date(2027, 0, 11, 0, 0, 0);

export function isChristmasEventActive(now: Date = new Date()): boolean {
  return now >= CHRISTMAS_START && now < CHRISTMAS_END;
}

/** Millisecondi alla fine dell'evento (0 se finito). */
export function msUntilChristmasEnd(now: Date = new Date()): number {
  return Math.max(0, CHRISTMAS_END.getTime() - now.getTime());
}

/** Boss dell'evento, in ordine (ondate 5, 10, 15). L'ultimo e' il boss finale. */
export const CHRISTMAS_BOSSES: EnemyType[] = ['boss_frost_titan', 'boss_krampus', 'boss_santa'];
/** Mini boss dell'evento, in ordine (ondate 3, 8, 13). */
export const CHRISTMAS_MINIS: EnemyType[] = ['mini_nutcracker', 'mini_gift_mimic', 'mini_dark_tree'];

/** Nemici normali dell'evento, sempre piu' vari col passare del tempo. */
export function christmasEnemyPool(time: number): EnemyType[] {
  if (time < 30) return ['xmas_snowman', 'xmas_candy_swarm', 'xmas_gingerbread'];
  if (time < 90) return ['xmas_snowman', 'xmas_gingerbread', 'xmas_bauble', 'xmas_candy_swarm'];
  if (time < 180) return ['xmas_snowman', 'xmas_gingerbread', 'xmas_bauble', 'xmas_elf_fighter', 'xmas_reindeer'];
  return ['xmas_snowman', 'xmas_gingerbread', 'xmas_bauble', 'xmas_elf_fighter', 'xmas_reindeer', 'xmas_reindeer'];
}

/** Premio per la prima vittoria contro Babbo Natale (una volta sola). */
export const CHRISTMAS_FIRST_WIN_REWARD = { coins: 50000, diamonds: 100 };

/** Prezzo in diamanti del Pacchetto di Natale dove non ci sono acquisti con denaro reale. */
export const CHRISTMAS_PACK_DIAMONDS = 300;

type L6 = Record<'it' | 'en' | 'es' | 'fr' | 'zh' | 'pl', string>;
const pick = (t: L6, lang: string) => (t as Record<string, string>)[lang] || t.en;

const NAMES: Record<string, L6> = {
  boss_frost_titan: { it: 'COLOSSO DI GHIACCIO', en: 'FROST TITAN', es: 'COLOSO DE HIELO', fr: 'COLOSSE DE GLACE', zh: '冰霜巨像', pl: 'LODOWY KOLOS' },
  boss_krampus: { it: 'KRAMPUS', en: 'KRAMPUS', es: 'KRAMPUS', fr: 'KRAMPUS', zh: '坎卜斯', pl: 'KRAMPUS' },
  boss_santa: { it: 'BABBO NATALE OSCURO', en: 'DARK SANTA', es: 'PAPÁ NOEL OSCURO', fr: 'PÈRE NOËL OBSCUR', zh: '暗黑圣诞老人', pl: 'MROCZNY MIKOŁAJ' },
  mini_nutcracker: { it: 'SCHIACCIANOCI CORAZZATO', en: 'ARMORED NUTCRACKER', es: 'CASCANUECES BLINDADO', fr: 'CASSE-NOISETTE BLINDÉ', zh: '装甲胡桃夹子', pl: 'PANCERNY DZIADEK DO ORZECHÓW' },
  mini_gift_mimic: { it: 'REGALO MIMIC', en: 'GIFT MIMIC', es: 'REGALO MIMIC', fr: 'CADEAU MIMIC', zh: '礼物拟态怪', pl: 'PREZENT MIMIK' },
  mini_dark_tree: { it: 'ALBERO CORROTTO', en: 'CORRUPTED TREE', es: 'ÁRBOL CORRUPTO', fr: 'SAPIN CORROMPU', zh: '腐化圣诞树', pl: 'SKAŻONA CHOINKA' },
};

const SUBTITLES: Record<string, L6> = {
  boss_frost_titan: { it: "IL GELO DELL'INVERNO ETERNO", en: 'THE ETERNAL WINTER', es: 'EL INVIERNO ETERNO', fr: "L'HIVER ÉTERNEL", zh: '永恒寒冬', pl: 'WIECZNA ZIMA' },
  boss_krampus: { it: 'IL FLAGELLO DEI CATTIVI', en: 'SCOURGE OF THE NAUGHTY', es: 'EL AZOTE DE LOS TRAVIESOS', fr: 'LE FLÉAU DES VILAINS', zh: '顽童之灾', pl: 'BICZ NA NIEGRZECZNYCH' },
  boss_santa: { it: 'HAI FATTO IL CATTIVO QUEST’ANNO', en: "YOU'VE BEEN NAUGHTY THIS YEAR", es: 'ESTE AÑO TE HAS PORTADO MAL', fr: 'TU AS ÉTÉ VILAIN CETTE ANNÉE', zh: '你今年可不乖', pl: 'W TYM ROKU BYŁEŚ NIEGRZECZNY' },
};

export function christmasName(type: string, lang: string): string | null {
  return NAMES[type] ? pick(NAMES[type], lang) : null;
}
export function christmasSubtitle(type: string, lang: string): string | null {
  return SUBTITLES[type] ? pick(SUBTITLES[type], lang) : null;
}
export function isChristmasType(type: string): boolean {
  return type.startsWith('xmas_') || !!NAMES[type];
}
