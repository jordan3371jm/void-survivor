// Fine partita: quanto mancava al prossimo boss e un potenziamento da comprare subito, senza passare dal negozio.
import React from 'react';
import { Coins, Target } from 'lucide-react';
import { t, type Language } from '../game/i18n';
import { appBossName } from '../game/appNames';
import type { GameStore, UpgradeStat } from '../game/store';
import { suggestUpgrade, type NextGoal, type UpgradeAdvice } from '../game/runAdvice';
import { AbilityIcon } from '../components/abilityIcon';
import { L } from './common';

const LOOK: Record<string, { nameKey: string; icon: string; color: string; step: number; unit: string }> = {
  maxHp: { nameKey: 'hp', icon: 'passive_neutronium_heart', color: '#ff738d', step: 5, unit: '' },
  shipSpeed: { nameKey: 'stat_speed', icon: 'passive_ionic_thrusters', color: '#55e8e1', step: 1, unit: '' },
  defense: { nameKey: 'stat_defense', icon: 'passive_plating', color: '#79baff', step: 0.1, unit: '' },
  critChance: { nameKey: 'stat_crit_chance', icon: 'passive_stellar_fortune', color: '#f4c879', step: 0.1, unit: '%' },
  critDamage: { nameKey: 'stat_crit_damage', icon: 'passive_fusion_core', color: '#ff8f6b', step: 1, unit: '%' },
  regeneration: { nameKey: 'stat_regeneration', icon: 'passive_regen_core', color: '#74e0b3', step: 0.01, unit: '/s' },
};
const title = (s: string) => s.charAt(0) + s.slice(1).toLocaleLowerCase();

export function goalText(goal: NextGoal, lang: Language): string {
  if (goal.kind === 'boss') {
    const n = title(appBossName(goal.boss, lang) || goal.boss), p = `${goal.left}%`;
    return lang === 'pl' ? `${n}: zostało mu tylko ${p} życia` : L(lang, `${n}: gli restava il ${p} di vita`, `${n} had only ${p} health left`, `${n}: le quedaba el ${p} de vida`, `${n} : il lui restait ${p} de vie`, `${n}：只剩${p}生命`);
  }
  const s = goal.seconds;
  return lang === 'pl' ? `Do następnego bossa brakowało ${s} s` : L(lang, `Mancavano ${s} secondi al prossimo boss`, `The next boss was ${s} seconds away`, `Faltaban ${s} segundos para el próximo jefe`, `Le prochain boss était à ${s} secondes`, `距离下一个Boss还有${s}秒`);
}

export function RunAdvice({ lang, store, goal, showUpgrade, onBuy }: { lang: Language; store: GameStore; goal: NextGoal | null; showUpgrade: boolean; onBuy: (stat: UpgradeStat, levels: number) => void }) {
  const a: UpgradeAdvice | null = showUpgrade ? suggestUpgrade(store) : null, look = a && LOOK[a.stat];
  if (!goal && !look) return null;
  return (
    <div className="vs-advice">
      {goal && <p className="vs-advice-goal"><Target size={17} aria-hidden="true" />{goalText(goal, lang)}</p>}
      {a && look && (
        <div className="vs-advice-up" style={{ ['--accent' as any]: look.color }}>
          <AbilityIcon type={look.icon} color={look.color} size={30} />
          <span className="vs-advice-text"><b>{t(lang, look.nameKey).replace(/^[A-Z ]+ \/ /, '')} +{Math.round(a.levels * look.step * 100) / 100}{look.unit}</b>
            <small>{a.missing ? (lang === 'pl' ? `Brakuje ${a.missing} monet` : L(lang, `Mancano ${a.missing} monete`, `${a.missing} coins to go`, `Faltan ${a.missing} monedas`, `Il manque ${a.missing} pièces`, `还差${a.missing}金币`)) : L(lang, 'Più forte alla prossima', 'Stronger next time', 'Más fuerte la próxima vez', 'Plus fort la prochaine fois', '下次更强')}</small></span>
          <button type="button" className={`vs-btn vs-btn--sm ${a.missing ? 'vs-btn--muted' : 'vs-btn--accent'}`} disabled={!!a.missing} onClick={() => onBuy(a.stat, a.levels)}><Coins size={15} />{a.cost.toLocaleString()}</button>
        </div>
      )}
    </div>
  );
}
