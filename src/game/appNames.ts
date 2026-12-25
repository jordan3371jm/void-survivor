// ---------------------------------------------------------------------------
// Nomi dei boss e testi senza marchi altrui, usati ovunque: app, web e Playgama.
// Gli store e i portali rifiutano o rimuovono i giochi che usano marchi altrui.
// ---------------------------------------------------------------------------
import { Capacitor } from '@capacitor/core';

let native: boolean | null = null;
export function isApp(): boolean {
  if (native === null) { try { native = Capacitor.isNativePlatform(); } catch { native = false; } }
  return native;
}

type L5 = Record<'it' | 'en' | 'es' | 'fr' | 'zh' | 'pl', string>;

const BOSSES: Record<string, L5> = {
  boss_death_star: { it: 'DISTRUTTORE DI PIANETI', en: 'PLANET DESTROYER', es: 'DESTRUCTOR DE PLANETAS', fr: 'DESTRUCTEUR DE PLANÈTES', zh: '行星毁灭者', pl: 'NISZCZYCIEL PLANET' },
  boss_xenomorph: { it: "REGINA DELL'ALVEARE", en: 'HIVE QUEEN', es: 'REINA DE LA COLMENA', fr: 'REINE DE LA RUCHE', zh: '虫巢女王', pl: 'KRÓLOWA ROJU' },
  boss_borg_cube: { it: 'CUBO ASSIMILATORE', en: 'ASSIMILATOR CUBE', es: 'CUBO ASIMILADOR', fr: 'CUBE ASSIMILATEUR', zh: '同化立方体', pl: 'SZEŚCIAN ASYMILATORA' },
  boss_cthulhu: { it: 'CTHULHU COSMICO', en: 'COSMIC CTHULHU', es: 'CTHULHU CÓSMICO', fr: 'CTHULHU COSMIQUE', zh: '宇宙克苏鲁', pl: 'KOSMICZNY CTHULHU' },
  boss_space_kraken: { it: 'KRAKEN SPAZIALE', en: 'SPACE KRAKEN', es: 'KRAKEN ESPACIAL', fr: 'KRAKEN SPATIAL', zh: '太空克拉肯', pl: 'KOSMICZNY KRAKEN' },
  boss_galaxy_devourer: { it: 'DIVORATORE DI GALASSIE', en: 'GALAXY DEVOURER', es: 'DEVORADOR DE GALAXIAS', fr: 'DÉVOREUR DE GALAXIES', zh: '银河吞噬者', pl: 'POŻERACZ GALAKTYK' },
  boss_void_emperor: { it: 'IMPERATORE DEL VUOTO', en: 'VOID EMPEROR', es: 'EMPERADOR DEL VACÍO', fr: 'EMPEREUR DU VIDE', zh: '虚空皇帝', pl: 'CESARZ PUSTKI' },
  boss_cosmic_horror: { it: 'ORRORE COSMICO', en: 'COSMIC HORROR', es: 'HORROR CÓSMICO', fr: 'HORREUR COSMIQUE', zh: '宇宙恐怖', pl: 'KOSMICZNY KOSZMAR' },
};

const TEXTS: Partial<Record<keyof L5, Record<string, string>>> = {
  it: { achievement_boss_1: 'Distruttore di Pianeti', achievement_boss_1_desc: 'Sconfiggi il Distruttore di Pianeti', achievement_boss_2: "Regina dell'Alveare", achievement_boss_2_desc: "Sconfiggi la Regina dell'Alveare", achievement_boss_4: 'Cubo Assimilatore', achievement_boss_4_desc: 'Sconfiggi il Cubo Assimilatore' },
  en: { achievement_boss_2: 'Hive Queen', achievement_boss_2_desc: 'Defeat the Hive Queen', achievement_boss_4: 'Assimilator Cube', achievement_boss_4_desc: 'Defeat the Assimilator Cube' },
  es: { achievement_boss_2: 'Reina de la Colmena', achievement_boss_2_desc: 'Derrota a la Reina de la Colmena', achievement_boss_4: 'Cubo Asimilador', achievement_boss_4_desc: 'Derrota al Cubo Asimilador' },
  fr: { achievement_boss_2: 'Reine de la Ruche', achievement_boss_2_desc: 'Vainquez la Reine de la Ruche', achievement_boss_4: 'Cube Assimilateur', achievement_boss_4_desc: 'Vainquez le Cube Assimilateur' },
  pl: { achievement_boss_2: 'Królowa roju', achievement_boss_2_desc: 'Pokonaj Królową roju', achievement_boss_4: 'Sześcian asymilatora', achievement_boss_4_desc: 'Pokonaj Sześcian asymilatora' },
  zh: { achievement_boss_2: '虫巢女王', achievement_boss_2_desc: '击败虫巢女王', achievement_boss_4: '同化立方体', achievement_boss_4_desc: '击败同化立方体' },
};

const pick = (m: L5, lang: string) => (m as any)[lang] ?? m.en;
export function appBossName(key: string, lang: string): string | null { return BOSSES[key] ? pick(BOSSES[key], lang) : null; }
export function appText(key: string, lang: string): string | null { return (TEXTS as any)[lang]?.[key] ?? null; }
