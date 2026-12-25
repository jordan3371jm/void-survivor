// Nomi dei file delle immagini. Alcuni identificatori interni hanno nomi vecchi e non si possono cambiare: sono nei
// salvataggi dei giocatori (navi possedute) e nel catalogo degli acquisti. I file, che si vedono dal browser, hanno nomi propri.
const FILES: Record<string, string> = {
  boss_death_star: 'boss_planet_destroyer', boss_xenomorph: 'boss_hive_queen', boss_borg_cube: 'boss_assimilator_cube',
  tie_fighter_ship: 'sabre_ship', federation_ship: 'bastion_ship',
  star_destroyer: 'heavy_cruiser', imperial_probe: 'scout_probe',
};
export const assetName = (type: string): string => FILES[type] ?? type;
