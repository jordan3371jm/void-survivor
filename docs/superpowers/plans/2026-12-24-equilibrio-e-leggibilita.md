# Equilibrio e leggibilita': piano

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** correggere i difetti di equilibrio e rendere leggibile lo schermo affollato, a difficolta' simile.

**Architecture:** il livello "vero" di un'arma evoluta diventa `powerLevel(ability)`, usato ovunque al posto di `level`. I bonus delle navi passano da `applyPassiveAbilities`, come le passive. Separazione dei nemici, avviso di danno e scenari sono moduli piccoli richiamati dal motore.

**Tech Stack:** TypeScript, Canvas 2D, React 19, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-24-equilibrio-e-leggibilita-design.md`

## Global Constraints
- Prezzi, pacchetti, premi e musica invariati. Mosse e movimenti di Natale invariati.
- Testi in it, en, es, fr, zh, pl. Commenti in italiano. Nessuna immagine nuova.
- Difficolta' simile: ondata media e danni subiti entro il 20% nelle partite simulate.

## Review Focus
1. Partita gia' iniziata con armi evolute: livelli mostrati e massimi restano E1-E5.
2. Nave con bonus e Boss Rush (300 di vita, niente negozio): il bonus vale una volta sola, anche dopo i level up.
3. Acquisto "al massimo" con poche monete, a un passo dal livello massimo, con zero monete.
4. Nemici separati: congelati, in stasi, boss e mini boss non vengono spostati; l'anello dell'accerchiamento resta chiuso.
5. Telefoni che perdono i canvas in cache: sfondo e contorni si rifanno.

### Task 1: Evoluzioni e poteri che mantengono le promesse
**Files:** `engine.ts`, `progression.ts`, `probes.ts`, `evoFx.ts`, `i18n.ts`, `pl.ts`, `achievements.ts`, `Tutorial.tsx`; test `balance.test.ts`.
**Produces:** `powerLevel(a: Ability): number` (evoluta: 9 + level); evoluzione danno x1,5 e ricarica x0,85; `Enemy.push?: Vector2`.
- [ ] Test: appena evoluta ogni arma d'attacco fa almeno 1,2 volte i danni del livello 10; lo Scudo evoluto para almeno gli stessi colpi; le Onde allontanano i nemici normali e non i boss; il Frammento colpisce un secondo nemico fuori dalla sua linea; la fortuna aumenta gli oggetti lasciati; Pulsar e Reattore danno piu' di quanto tolgono; nomi dei poteri tutti diversi in ogni lingua.

### Task 2: Armi e navi
**Files:** `abilityInfo.ts`, `engine.ts`, `ships.ts` (nuovo), `App.tsx`; test `balance.test.ts`, `ships.test.ts`.
**Produces:** `SHIP_BONUS`, `applyShipBonus(state)`, `shipBonusText(type, lang)`.
- [ ] Test: al livello 5 e 10 nessuna arma a distanza fa meno di 1/8 della migliore contro un boss; Fotonica e Ionica si comportano in modo diverso; ogni nave tranne la prima ha un bonus, applicato una sola volta, anche con 300 di vita; ogni bonus ha un testo in 6 lingue.

### Task 3: Ritmo e negozio
**Files:** `engine.ts` (`expToNext`), `store.ts`, `App.tsx`; test `shop.test.ts`.
**Produces:** `expForLevel(level): number`, `bulkBuy(store, stat, count: number | 'max'): { store, bought, cost } | null`, `bulkPrice(store, stat, count)`.
- [ ] Test: 10 acquisti in blocco costano e danno quanto 10 singoli; "max" si ferma a monete finite o livello massimo; minuti 1-3 sotto 5,5 level up al minuto nelle simulazioni.

### Task 4: Leggibilita' in partita
**Files:** `crowd.ts`, `scenery.ts` (nuovi), `engine.ts`, `abilityInfo.ts`, `evoFx.ts`, icone ricolorate, `bg_nebula.webp` ritoccata; test `readability.test.ts`.
**Produces:** `separateEnemies(state, grid, dt)`, `state.hurt?: number`, `sceneryFor(state): Scenery`.
- [ ] Test: 30 nemici nello stesso punto si allargano entro 2 secondi; congelati, boss e mini boss non si muovono per questo; un colpo accende `hurt` e poi si spegne; nessun colore delle armi del giocatore e' vicino al rosso dei colpi nemici; contrasto dei nomi almeno 4,5; lo scenario cambia a ogni boss sconfitto.

### Task 5: Verifica
- [ ] Simulazioni prima/dopo, prestazioni entro 1,3 volte, test completi, tipi, compilazione, prova nell'interfaccia. README, versione 1.19.0, commit e push.
