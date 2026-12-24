# Armi, boss e nemici piu' vivi: piano

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** armi, boss, mini boss e nemici della modalita' normale con aspetto e movimento propri, a difficolta' simile.

**Architecture:** gli effetti di breve durata diventano una lista di dati in `state.fx`, aggiornata dal motore e disegnata a parte: il disegno resta una funzione pura dello stato. L'aspetto delle armi esce da `engine.ts` in un modulo suo; movimento dei nemici e gruppi di ondata hanno ciascuno il proprio modulo. Le pose dei boss usano il sistema gia' presente per Natale.

**Tech Stack:** TypeScript, Canvas 2D, React 19, Vitest. Nessuna dipendenza nuova.

**Spec:** `docs/superpowers/specs/2026-12-24-armi-boss-nemici-design.md`

## Global Constraints
- I danni e le aree di effetto delle armi NON cambiano.
- Ogni attacco nuovo e' annunciato e schivabile (almeno un varco sicuro).
- Difficolta' complessiva simile a prima.
- Con `state.lowFx` gli effetti nuovi si riducono.
- A gioco in pausa il disegno resta identico: nessuno stato avanza nel disegno.
- Niente nomi nuovi presi da film o serie. Commenti in italiano come nel resto del codice.
- Mosse e movimenti di Natale invariati (tipi `xmas_*`, `boss_frost_titan`, `boss_krampus`, `boss_santa`, mini natalizi).
- I canvas tenuti in cache si rifanno se il contesto si perde (come `isLost` in `engine.ts`).

## Review Focus
1. Ultimo boss sconfitto: la vittoria arriva lo stesso, anche con un level up in arrivo e nemici addosso.
2. Molti nemici uccisi insieme (bomba): la lista degli effetti resta sotto il tetto e il boss che muore si vede.
3. Nemici congelati, rallentati o in stasi: non balzano e non scattano.
4. Schermo del telefono in verticale: il boss entra in un punto visibile.
5. Boss ucciso durante l'entrata, un balzo o uno scatto: niente zone di pericolo orfane.

---

### Task 1: Effetti comuni (colpi, spari, esplosioni)
**Files:** crea `src/game/glow.ts`, `src/game/fx.ts`, `src/game/__tests__/fx.test.ts`; modifica `engine.ts`, `types.ts`.

**Produces:**
- `drawGlow(ctx, x, y, r, color, alpha?)`, `resetGlowCache()`
- `Fx { kind, x, y, t, dur, size, color, angle, seed, enemyType?, matter? }`, `state.fx?: Fx[]`
- `addFx(state, kind: FxKind, x, y, o?: Partial<Fx>): void`, `updateFx(state, dt)`, `drawFx(ctx, state, layer: 'ground' | 'top', inView, drawBody)`
- `FX_CAP = 120`, `FX_CAP_LOW = 45`

- [ ] Test: aggiungere 500 `hit` lascia al massimo `FX_CAP` effetti (45 con `lowFx`); un `bossdeath` aggiunto a lista piena c'e' e resta; dopo `updateFx` oltre la durata la lista e' vuota; un nemico ucciso crea un `burst`; un colpo a segno crea un `hit`; uno sparo crea un `muzzle`.
- [ ] Implementa, collega in `updateGame`/`renderGameFrame`, prova, commit.

### Task 2: Aspetto delle armi attive
**Files:** crea `src/game/weaponFx.ts`; modifica `engine.ts` (toglie il disegno in linea); test `src/game/__tests__/weapons.test.ts`.

**Produces:** `drawBaseProjectile(ctx, proj, state): boolean`, `drawDrones`, `drawGravityWaves`, `drawPool`, `drawStormZone`, `drawSwords`, `drawSatellites`, `drawGravityField`, `drawShield`.

- [ ] Test: per ognuna delle 25 armi attive, base ed evoluta, 6 secondi di gioco e disegno a ogni decimo senza errori; il danno fatto in 6 secondi con `Math.random` fissato e' uguale a quello registrato prima della modifica (valori presi dal codice di partenza).
- [ ] Implementa, controlla con schermate prima/dopo, commit.

### Task 3: Corpo, entrata e morte dei boss
**Files:** modifica `bosses.ts`, `engine.ts`, `types.ts`; test `src/game/__tests__/bosses.test.ts`.

**Produces:** pose nuove `recoil`, `lunge`, `pulse`; `startBossEntrance(state, boss)`; `drawBossGhosts(ctx, boss, drawBody)`; `state.endTimer?: number`, `state.slowMo?: number`.

- [ ] Test: ogni mossa dei boss normali fa partire una posa o uno scatto; il boss entra a una distanza visibile su 390x844, 844x390 e 1280x720 e non tocca il giocatore; l'ultimo boss di `normal`, `boss_rush` e `christmas` porta a `gameOver` e `victory` entro 3 secondi, anche con esperienza sufficiente per un level up; durante l'attesa il giocatore non muore.
- [ ] Implementa, commit.

### Task 4: Attacchi dei boss
**Files:** modifica `bosses.ts`; crea `src/game/bossFx.ts` (disegno di raggi e zone non natalizi).

**Mosse che sostituiscono la scacchiera** (che viene tolta):
- `mini_reaper` `web`: 6 fili a raggiera dal punto del giocatore, poi altri 6 ruotati di 30 gradi.
- `boss_galaxy_devourer` `comet_lanes`: 7 corsie parallele percorse da comete, con 2 corsie vicine libere.
- `boss_void_emperor` `blade_circle`: 8 lame in cerchio puntate sul giocatore che partono una dopo l'altra.
- `boss_cosmic_horror` `eye_spiral`: occhi che si aprono lungo 2 bracci a spirale; il centro per ultimo.

- [ ] Test: ogni mossa di ogni boss e mini boss normale parte, non da' errori e lascia posizioni valide (come il test di Natale); per le 4 mosse nuove, in ogni istante esiste entro 260 unita' dal giocatore un punto fuori da tutte le zone attive.
- [ ] Implementa, schermate, commit.

### Task 5: Mini boss
**Files:** modifica `bosses.ts`; crea `src/game/miniFx.ts`.

**Produces:** `drawMiniGear(ctx, enemy, time, layer: 'back' | 'front', facing)`.
**Mosse nuove:** `mini_sentinel` `scan`, `overload`; `mini_hunter` `sting`, `leap`; `mini_warden` `ink_lob`; `mini_reaper` `slash`.

- [ ] Test: `bossMoveIds` da' almeno 4 mosse per ogni mini boss normale; tutte passano la prova del Task 4.
- [ ] Implementa, schermate, commit.

### Task 6: Nemici e ondate
**Files:** crea `src/game/enemyAI.ts`, `src/game/waves.ts`, `src/game/__tests__/enemies.test.ts`; modifica `engine.ts`.

**Produces:** `steerEnemy(state, enemy, dt, toPlayer): boolean` (false = movimento di prima), `enemyPose(enemy, time): EnemyPose | null`, `frontGuard(enemy, vx, vy): number` (moltiplicatore del danno, 1 o 0,35), `enemyPool(time, wave): EnemyType[]`, `isVeteran(type, wave): boolean`.

- [ ] Test: ogni tipo normale lasciato libero per 20 secondi raggiunge un giocatore fermo partendo da 700 unita', in un tempo tra 0,6 e 1,6 volte quello di prima; con `freezeTimer` o stasi non si sposta; i tipi `xmas_*` non passano da `steerEnemy`; dal minuto 3 i gruppi cambiano ogni 2 ondate; vita ed esperienza medie di ogni gruppo entro il 25% del gruppo di prima; granchio e pungiglione compaiono; il granchio in guardia riceve meno danno di fronte e danno pieno di spalle.
- [ ] Implementa, contorno luminoso per i nemici scuri, schermate, commit.

### Task 7: Equilibrio, prestazioni, versione
- [ ] 20 partite simulate col pilota automatico prima e dopo: ondata media entro il 15%. Se no, si ritoccano velocita' e gruppi.
- [ ] Tempo medio di disegno con 200 nemici: non oltre 1,3 volte quello di prima.
- [ ] `npm test`, `npm run typecheck`, `npm run build`; partita vera nel browser senza errori su PC e telefono.
- [ ] README (boss, mini boss, nemici, struttura), versione 1.18.0, commit e push.
