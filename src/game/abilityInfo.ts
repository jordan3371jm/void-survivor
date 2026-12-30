import type { AbilityType } from './types';

export interface AbilityInfo {
  name: string;
  description: string;
  color: string;
  baseCooldown: number;
  baseDamage: number;
  /** Peso nelle carte del passaggio di livello: piu' e' basso, piu' di rado compare. Segue la forza misurata delle armi (vedi rarity.test.ts). */
  rarity: number;
}

const abilities: Record<string, AbilityInfo> = {
  photon_gun: { name: 'photon_gun', description: 'photon_gun_desc', color: '#ffc93d', baseCooldown: 1.1, baseDamage: 12, rarity: 45 },
  ion_gun: { name: 'ion_gun', description: 'ion_gun_desc', color: '#7d8cff', baseCooldown: 1.6, baseDamage: 15.5, rarity: 110 },
  drone_swarm: { name: 'drone_swarm', description: 'drone_swarm_desc', color: '#ffaa00', baseCooldown: 3, baseDamage: 12, rarity: 100 },
  gravity_waves: { name: 'gravity_waves', description: 'gravity_waves_desc', color: '#c070ff', baseCooldown: 3, baseDamage: 13, rarity: 55 },
  void_lance: { name: 'void_lance', description: 'void_lance_desc', color: '#b43cff', baseCooldown: 1.4, baseDamage: 20, rarity: 20 },
  cryo_lance: { name: 'cryo_lance', description: 'cryo_lance_desc', color: '#00ffff', baseCooldown: 0.9, baseDamage: 15.5, rarity: 110 },
  energy_shield: { name: 'energy_shield', description: 'energy_shield_desc', color: '#00ff88', baseCooldown: 10, baseDamage: 0, rarity: 110 },
  asteroid_fragment: { name: 'asteroid_fragment', description: 'asteroid_fragment_desc', color: '#cf9f6a', baseCooldown: 2, baseDamage: 12, rarity: 35 },
  homing_laser: { name: 'homing_laser', description: 'homing_laser_desc', color: '#3dffc8', baseCooldown: 1.2, baseDamage: 16.5, rarity: 110 },
  laser_swords: { name: 'laser_swords', description: 'laser_swords_desc', color: '#00ff00', baseCooldown: 3, baseDamage: 66, rarity: 110 },
  plasma_flamethrower: { name: 'plasma_flamethrower', description: 'plasma_flamethrower_desc', color: '#ff8844', baseCooldown: 1.1, baseDamage: 8.5, rarity: 100 },
  gravity_field: { name: 'gravity_field', description: 'gravity_field_desc', color: '#b56bff', baseCooldown: 0.5, baseDamage: 7.7, rarity: 95 },
  ion_storm: { name: 'ion_storm', description: 'ion_storm_desc', color: '#ffff00', baseCooldown: 4, baseDamage: 20, rarity: 70 },
  antimatter_bomb: { name: 'antimatter_bomb', description: 'antimatter_bomb_desc', color: '#ff00ff', baseCooldown: 5, baseDamage: 22, rarity: 85 },
  orbiting_satellites: { name: 'orbiting_satellites', description: 'orbiting_satellites_desc', color: '#8888ff', baseCooldown: 3, baseDamage: 42, rarity: 110 },
  corrosive_nebula: { name: 'corrosive_nebula', description: 'corrosive_nebula_desc', color: '#88ff44', baseCooldown: 3, baseDamage: 11, rarity: 95 },
  kinetic_darts: { name: 'kinetic_darts', description: 'kinetic_darts_desc', color: '#ff8800', baseCooldown: 1, baseDamage: 11, rarity: 90 },
  meteor: { name: 'meteor', description: 'meteor_desc', color: '#ff6600', baseCooldown: 4, baseDamage: 25, rarity: 110 },
  neutronium_boomerang: { name: 'neutronium_boomerang', description: 'neutronium_boomerang_desc', color: '#aaaaff', baseCooldown: 2, baseDamage: 18, rarity: 100 },
  quantum_bounce: { name: 'quantum_bounce', description: 'quantum_bounce_desc', color: '#44ffff', baseCooldown: 1.6, baseDamage: 21, rarity: 110 },
  stellar_blackhole: { name: 'stellar_blackhole', description: 'stellar_blackhole_desc', color: '#9b5cff', baseCooldown: 4.5, baseDamage: 26, rarity: 22 },
  prism_ray: { name: 'prism_ray', description: 'prism_ray_desc', color: '#e8f4ff', baseCooldown: 0.85, baseDamage: 16, rarity: 22 },
  arc_slash: { name: 'arc_slash', description: 'arc_slash_desc', color: '#6ee7ff', baseCooldown: 1.2, baseDamage: 15, rarity: 40 },
  volt_arc: { name: 'volt_arc', description: 'volt_arc_desc', color: '#7fb2ff', baseCooldown: 1.3, baseDamage: 15.4, rarity: 95 },
  star_mines: { name: 'star_mines', description: 'star_mines_desc', color: '#ff9340', baseCooldown: 1.1, baseDamage: 22, rarity: 95 },
  siege_turret: { name: 'siege_turret', description: 'siege_turret_desc', color: '#4fe3ff', baseCooldown: 6.5, baseDamage: 9, rarity: 55 },
  solar_beacon: { name: 'solar_beacon', description: 'solar_beacon_desc', color: '#ffc247', baseCooldown: 0.22, baseDamage: 14, rarity: 55 },
  edge_saw: { name: 'edge_saw', description: 'edge_saw_desc', color: '#ffb13a', baseCooldown: 4.5, baseDamage: 18, rarity: 80 },
  probe_x: { name: 'probe_x', description: 'probe_x_desc', color: '#ffe9a8', baseCooldown: 2, baseDamage: 12, rarity: 75 },
  probe_y: { name: 'probe_y', description: 'probe_y_desc', color: '#a26bff', baseCooldown: 2, baseDamage: 12, rarity: 80 },
  passive_fusion_core: { name: 'passive_fusion_core', description: 'passive_fusion_core_desc', color: '#ff6600', baseCooldown: 0, baseDamage: 0, rarity: 100 },
  passive_plating: { name: 'passive_plating', description: 'passive_plating_desc', color: '#888888', baseCooldown: 0, baseDamage: 0, rarity: 100 },
  passive_neutronium_heart: { name: 'passive_neutronium_heart', description: 'passive_neutronium_heart_desc', color: '#ff0000', baseCooldown: 0, baseDamage: 0, rarity: 100 },
  passive_regen_core: { name: 'passive_regen_core', description: 'passive_regen_core_desc', color: '#00ff00', baseCooldown: 0, baseDamage: 0, rarity: 60 },
  passive_void_tome: { name: 'passive_void_tome', description: 'passive_void_tome_desc', color: '#d68bff', baseCooldown: 0, baseDamage: 0, rarity: 80 },
  passive_stellar_candelabrum: { name: 'passive_stellar_candelabrum', description: 'passive_stellar_candelabrum_desc', color: '#ffaa00', baseCooldown: 0, baseDamage: 0, rarity: 70 },
  passive_kinetic_accelerator: { name: 'passive_kinetic_accelerator', description: 'passive_kinetic_accelerator_desc', color: '#ff4400', baseCooldown: 0, baseDamage: 0, rarity: 100 },
  passive_quantum_binder: { name: 'passive_quantum_binder', description: 'passive_quantum_binder_desc', color: '#cc80ff', baseCooldown: 0, baseDamage: 0, rarity: 80 },
  passive_molecular_replicator: { name: 'passive_molecular_replicator', description: 'passive_molecular_replicator_desc', color: '#00ffaa', baseCooldown: 0, baseDamage: 0, rarity: 50 },
  passive_ionic_thrusters: { name: 'passive_ionic_thrusters', description: 'passive_ionic_thrusters_desc', color: '#00aaff', baseCooldown: 0, baseDamage: 0, rarity: 100 },
  passive_gravity_field: { name: 'passive_gravity_field', description: 'passive_gravity_field_desc', color: '#c39bff', baseCooldown: 0, baseDamage: 0, rarity: 100 },
  passive_stellar_fortune: { name: 'passive_stellar_fortune', description: 'passive_stellar_fortune_desc', color: '#ffff00', baseCooldown: 0, baseDamage: 0, rarity: 60 },
  passive_galactic_crown: { name: 'passive_galactic_crown', description: 'passive_galactic_crown_desc', color: '#ffcc00', baseCooldown: 0, baseDamage: 0, rarity: 90 },
  passive_cosmic_dust: { name: 'passive_cosmic_dust', description: 'passive_cosmic_dust_desc', color: '#ffffff', baseCooldown: 0, baseDamage: 0, rarity: 30 },
  passive_quantum_reactor: { name: 'passive_quantum_reactor', description: 'passive_quantum_reactor_desc', color: '#ff00ff', baseCooldown: 0, baseDamage: 0, rarity: 50 },
  passive_pulsar_heart: { name: 'passive_pulsar_heart', description: 'passive_pulsar_heart_desc', color: '#ff0088', baseCooldown: 0, baseDamage: 0, rarity: 70 },
  passive_galactic_coin: { name: 'passive_galactic_coin', description: 'passive_galactic_coin_desc', color: '#ffdd00', baseCooldown: 0, baseDamage: 0, rarity: 70 }
};

export function getAbilityInfo(type: AbilityType): AbilityInfo {
  return abilities[type] || { name: type, description: '', color: '#ffffff', baseCooldown: 1, baseDamage: 10, rarity: 50 };
}
