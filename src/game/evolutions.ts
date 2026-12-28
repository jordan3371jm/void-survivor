// Nomi e colori delle armi evolute. Niente nomi di film, serie o altri giochi (Playgama 4.2.3).
import type { AbilityType } from './types';
import type { Language } from './i18n';

type Names = [it: string, en: string, es: string, fr: string, zh: string, pl: string];
interface Evo { names: Names; color: string; }

export const EVOLUTION_INFO: Partial<Record<AbilityType, Evo>> = {
  homing_laser: { names: ['Siluri Protonici', 'Proton Torpedoes', 'Torpedos de Protones', 'Torpilles à Protons', '质子鱼雷', 'Torpedy protonowe'], color: '#5ecbff' },
  photon_gun: { names: ['Siluri Fotonici', 'Photon Torpedoes', 'Torpedos de Fotones', 'Torpilles à Photons', '光子鱼雷', 'Torpedy fotonowe'], color: '#ffd23d' },
  ion_gun: { names: ["Cannone d'Assedio Ionico", 'Ion Siege Cannon', 'Cañón de Asedio Iónico', 'Canon de Siège Ionique', '离子攻城炮', 'Jonowe działo oblężnicze'], color: '#5ee7ff' },
  drone_swarm: { names: ["Sciame dell'Alveare", 'Hive Swarm', 'Enjambre de la Colmena', 'Essaim de la Ruche', '虫巢蜂群', 'Rój ula'], color: '#4dff88' },
  gravity_waves: { names: ['Onda di Singolarità', 'Singularity Wave', 'Onda de Singularidad', 'Onde de Singularité', '奇点波', 'Fala osobliwości'], color: '#b07bff' },
  void_lance: { names: ['Batteria a Impulsi', 'Pulse Array', 'Batería de Pulsos', 'Batterie à Impulsions', '脉冲阵列', 'Bateria impulsowa'], color: '#ff4fd8' },
  cryo_lance: { names: ['Raggio di Stasi Criogenica', 'Cryo Stasis Ray', 'Rayo de Estasis Criogénica', 'Rayon de Stase Cryogénique', '冷冻静滞射线', 'Promień kriostazy'], color: '#a8f0ff' },
  energy_shield: { names: ['Scudo Deflettore', 'Deflector Shield', 'Escudo Deflector', 'Bouclier Déflecteur', '偏导护盾', 'Tarcza deflektora'], color: '#7cc8ff' },
  asteroid_fragment: { names: ['Campo di Asteroidi Ghiacciati', 'Frozen Asteroid Field', 'Campo de Asteroides Helados', "Champ d'Astéroïdes Gelés", '冰冻小行星带', 'Pole lodowych asteroid'], color: '#ffb36b' },
  antimatter_bomb: { names: ['Ordigno Big Bang', 'Big Bang Device', 'Dispositivo Big Bang', 'Dispositif Big Bang', '大爆炸装置', 'Urządzenie Wielkiego Wybuchu'], color: '#ff3df0' },
  laser_swords: { names: ['Lame al Plasma', 'Plasma Blades', 'Hojas de Plasma', 'Lames à Plasma', '等离子刃', 'Ostrza plazmowe'], color: '#3dff6e' },
  kinetic_darts: { names: ['Blaster Pesante', 'Heavy Blaster', 'Bláster Pesado', 'Blaster Lourd', '重型爆能枪', 'Ciężki blaster'], color: '#ffb02e' },
  meteor: { names: ['Colpo Spezzastelle', 'Star Breaker Strike', 'Golpe Rompeestrellas', 'Frappe Brise-Étoiles', '碎星打击', 'Uderzenie gwiazdołamacza'], color: '#ff7a1a' },
  neutronium_boomerang: { names: ['Glaive del Vuoto', 'Void Glaive', 'Glaive del Vacío', 'Glaive du Néant', '虚空战刃', 'Glewia pustki'], color: '#ffe066' },
  orbiting_satellites: { names: ['Anello Orbitale', 'Orbital Ring', 'Anillo Orbital', 'Anneau Orbital', '轨道之环', 'Pierścień orbitalny'], color: '#9be7ff' },
  plasma_flamethrower: { names: ['Forgia Solare', 'Sun Forge', 'Forja Solar', 'Forge Solaire', '太阳熔炉', 'Słoneczna kuźnia'], color: '#ff9a2e' },
  gravity_field: { names: ['Orizzonte degli Eventi', 'Event Horizon', 'Horizonte de Sucesos', 'Horizon des Événements', '事件视界', 'Horyzont zdarzeń'], color: '#8f6bff' },
  corrosive_nebula: { names: ['Sangue Acido', 'Acid Blood', 'Sangre Ácida', 'Sang Acide', '酸性之血', 'Kwasowa krew'], color: '#a6ff00' },
  quantum_bounce: { names: ['Motore del Caos', 'Chaos Drive', 'Motor del Caos', 'Moteur du Chaos', '混沌引擎', 'Napęd chaosu'], color: '#ff8af0' },
  ion_storm: { names: ['Fulmine del Vuoto', 'Void Lightning', 'Relámpago del Vacío', 'Éclair du Néant', '虚空闪电', 'Błyskawica pustki'], color: '#c48bff' },
  stellar_blackhole: { names: ['Gargantua', 'Gargantua', 'Gargantúa', 'Gargantua', '卡冈图雅', 'Gargantua'], color: '#ffcf70' },
  probe_x: { names: ['Squadrone Fenice', 'Phoenix Squadron', 'Escuadrón Fénix', 'Escadron Phénix', '凤凰中队', 'Eskadra feniks'], color: '#ffe9a8' },
  prism_ray: { names: ['Cascata Spettrale', 'Spectrum Cascade', 'Cascada Espectral', 'Cascade Spectrale', '光谱瀑流', 'Kaskada widma'], color: '#ffd86b' },
  arc_slash: { names: ['Tempesta di Lame', 'Blade Tempest', 'Tempestad de Filos', 'Tempête de Lames', '刃之风暴', 'Burza ostrzy'], color: '#ffe066' },
  volt_arc: { names: ['Tempesta a Catena', 'Chain Storm', 'Tormenta en Cadena', 'Tempête en Chaîne', '连锁风暴', 'Burza łańcuchowa'], color: '#b7a2ff' },
  star_mines: { names: ['Campo Nova', 'Nova Field', 'Campo Nova', 'Champ Nova', '新星雷区', 'Pole nowych'], color: '#ff8fd0' },
  siege_turret: { names: ['Doppia Fortezza', 'Twin Fortress', 'Doble Fortaleza', 'Double Forteresse', '双子要塞', 'Podwójna forteca'], color: '#7dffd0' },
  solar_beacon: { names: ['Alba Gemella', 'Twin Dawn', 'Alba Gemela', 'Aube Jumelle', '双生黎明', 'Bliźniaczy świt'], color: '#ffe27a' },
  edge_saw: { names: ['Tritastelle', 'Star Shredder', 'Trituraestrellas', 'Broyeur d\'Étoiles', '碎星锯', 'Rozdzieracz gwiazd'], color: '#ffd766' },
  probe_y: { names: ['Squadrone Ombra', 'Shadow Squadron', 'Escuadrón Sombra', 'Escadron Ombre', '暗影中队', 'Eskadra cienia'], color: '#a26bff' },
};

const IDX: Record<string, number> = { it: 0, en: 1, es: 2, fr: 3, zh: 4, pl: 5 };

export function getEvolutionName(type: AbilityType, lang: Language | string): string | null {
  const e = EVOLUTION_INFO[type];
  return e ? e.names[IDX[lang] ?? 1] : null;
}
export function getEvolutionColor(type: AbilityType): string | null {
  return EVOLUTION_INFO[type]?.color ?? null;
}
