# 1.22.0: cinque armi, cinque nemici, boss dei Settori più brevi

Approvato il 28 dicembre 2026 (proposta e bozze delle immagini mostrate prima).

## Perché
- Tutti i nemici normali ti vengono addosso o sparano: nessuno si divide, cura, evoca, mira da lontano o scappa.
- Tra le armi mancano la scarica a catena, le mine, la torretta fissa, il raggio continuo e un proiettile che rimbalza sui bordi.
- Nelle simulazioni il boss finale di un Settore dura circa 3 minuti in una missione da 8.

## Cosa cambia
1. **Boss dei Settori**: finale intorno al minuto e mezzo. Stessi attacchi, meno vita, si indebolisce prima.
2. **Armi** (subito disponibili nei level up, tutte le modalità): Arco Voltaico, Mine Stellari, Torretta d'Assedio, Faro Solare,
   Sega Rimbalzante. Ognuna ha un'evoluzione che cambia il comportamento, non solo i numeri.
3. **Nemici**: Cristallo Vivo (si spezza in tre), Riparatore (cura i vicini, non i boss), Cecchino (mira con una linea, poi spara),
   Nido (sforna sciami), Ladro di Stelle (non attacca, scappa con le monete). Arrivano a tempo, pochi per volta, sopra alle ondate normali.
4. **Dove**: nel Settore 1 solo il Ladro; gli altri dal Settore 2, in Normale e in Endless. Mai nel Natale e nella Boss Rush.
5. **Primo incontro**: una scritta di pochi secondi dice cosa fa il nemico, una volta sola per giocatore.
6. **Statistiche**: la fine partita dice chi ha dato il colpo finale.
7. **Icona** delle Lame al Plasma ridisegnata (somigliava a due spade di un film).

## Non cambia
Prezzi, premi, pacchetti, pubblicità, musica, navi, nemici e tempi del Natale, gruppi delle ondate normali.

## Approcci
- Armi: (a) subito disponibili, (b) da sbloccare vincendo i Settori. Scelta (a): pochi vincono un Settore, quasi nessuno le vedrebbe.
- Nemici: (a) dentro i gruppi delle ondate, (b) un arrivo a tempo separato con un tetto per tipo. Scelta (b): in un gruppo da nove
  arriverebbe quasi un curatore al secondo.
- Boss: (a) meno vita, (b) indebolimento anticipato, (c) entrambi. Scelta (c): chi gioca bene li sente quasi uguali, chi fatica non resta
  bloccato per minuti.

## Piano
1. `sectors.ts` / `engine.ts`: vita e fatica dei boss dei Settori. Test in `sectors.test.ts`.
2. `gadgets.ts`: stato, aggiornamento e disegno delle armi nuove; il motore passa le funzioni per colpire e suonare. Registrazione in
   tipi, `abilityInfo`, `catalog`, `progression`, `evolutions`, testi. Test in `gadgets.test.ts`, più quelli già esistenti su tutte le armi.
3. `specials.ts`: arrivo, comportamento e disegno dei nemici nuovi. Test in `specials.test.ts`.
4. Primo incontro (`seenFoes` nel salvataggio, dentro il riassunto della partita), colpo finale (`killer`), icona.
5. Equilibrio con le simulazioni, fluidità, prove nel browser in 6 lingue e su tutte le misure, versione, tre compilazioni.

## Correzioni dopo il controllo completo (28 dicembre, approvate: "Sistema tutto")
- Nemici seminati volando dritto: ricompaiono davanti alla nave, fuori dallo schermo, uno alla volta (`stragglers.ts`). Natale e Boss Rush come prima.
- Replicatore Molecolare: +20% di colpi per livello (al massimo il doppio) invece di +100%; i colpi non interi diventano una probabilità.
- Limite dei colpi in volo: spariscono solo i più vecchi del giocatore, mai quelli di nemici e boss.
- Suoni delle armi nuove rifatti da registrazioni CC0 già nel gioco (Playgama 3.3.2 non accetta suoni generati dal codice).
- Cinque nomi di evoluzioni cambiati perché ricordavano film o serie (Playgama 4.2.3).
- Nemici speciali: arrivi contati sul tempo di gioco, quindi anche a velocità x2. Tasti delle carte ignorati con lo scrigno aperto.
- Premio giornaliero alla mezzanotte del giocatore, come le missioni; i salvataggi vecchi non perdono la serie.
- Boss e mini boss seminati: accelerano finché non rientrano nello schermo (secondo controllo). Prima restavano fuori schermo per circa metà dello scontro.
