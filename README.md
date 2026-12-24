# Void Survivors

Sparatutto di sopravvivenza nello spazio (React + Canvas), giocabile su PC e telefono.

## Avvio

```bash
npm install
npm run dev       # sviluppo: http://localhost:5173
npm run build     # build di produzione nella cartella dist/
npm run preview   # prova la build
npm test          # test automatici del motore (vitest)
npm run typecheck # controllo dei tipi
```

La build usa percorsi relativi: il contenuto di `dist/` si può caricare così com'è
(Playgama, hosting statico, sottocartelle). `dist/` non è più nel repository: generala con
`npm run build` prima di pubblicare.

## itch.io

`npm run build:itch` crea la cartella `dist-itch/` e il file `void-survivors-itch.zip` (con `index.html`
alla radice), da caricare su itch.io come gioco HTML. Questa versione non carica Playgama, non ha
pubblicità né acquisti e salva i progressi nel browser; la velocità x2 si sblocca sconfiggendo gli 8 boss.
I crediti e le licenze dei materiali di terzi sono in `itch/` e finiscono nello zip.

Il gioco usa ovunque (web, Playgama, app) nomi senza marchi registrati e la musica libera CC0
(`public/audio/bgm-free.mp3`). Gli effetti sonori (`public/audio/sfx/`) vengono dai pacchetti
"Sci-Fi Sounds" e "Digital SFX" di [Kenney](https://www.kenney.nl), licenza CC0. Account e salvataggi online passano solo da Playgama Bridge;
fuori da Playgama i progressi restano sul dispositivo.

Immagini promozionali (16:9 e 9:16) nella cartella `promo/`.

## Struttura

```
index.html              pagina, schermata di caricamento, Playgama Bridge
public/                 immagini (navi, nemici, boss, abilità) e config Playgama
src/boot.ts             unico file caricato subito: Bridge di Playgama e salvataggi (ordine in src/game/startup.ts)
src/main.tsx            il gioco: caricato da boot.ts quando il Bridge è pronto
src/App.tsx             interfaccia: home, modalità, astronavi, potenziamenti, partita
src/ui/                 catalogo del negozio, componenti condivisi, schermata impostazioni
src/index.css           grafica (design system, responsive PC / telefono)
src/game/engine.ts      motore di gioco e HUD
src/game/stage.ts       scenario dell'evento di Natale (terreno innevato, decorazioni, neve)
src/game/crates.ts      contenitori da rompere e i loro oggetti
public/assets/stage/    terreno e decorazioni (create con uno script Python, nessun file esterno)
src/game/spatial.ts     griglia spaziale per le collisioni proiettili-nemici
src/game/__tests__/     test automatici (vitest)
src/game/bosses.ts      mosse e attacchi dei boss (preavvisi, pose del corpo, seconda fase, difficoltà crescente)
src/game/bossFx.ts      aspetto degli attacchi dei boss e dei mini boss (raggi, zone, fendenti, vortici)
src/game/miniFx.ts      corazze, corone e lame dei mini boss
src/game/weaponFx.ts    aspetto delle armi attive e dei proiettili nemici (evoFx.ts: armi evolute)
src/game/fx.ts          effetti brevi: scintille, spari, esplosioni, entrata e morte dei boss
src/game/glow.ts        bagliori pronti in cache (costano meno delle ombre del canvas)
src/game/enemyAI.ts     movimento e animazione dei nemici normali
src/game/waves.ts       quali nemici compaiono in ogni ondata
src/game/crowd.ts       distanza tra i nemici, perché non si ammucchino
src/game/scenery.ts     scenari di sfondo che cambiano dopo ogni boss
src/game/ships.ts       bonus proprio di ogni nave
src/game/sectors.ts     modalità Settori: nemici, boss e difficoltà di ogni missione
src/game/runAdvice.ts   consigli a fine partita (prossimo boss, potenziamento da comprare)
src/game/quality.ts     qualità automatica: prima meno risoluzione, poi modalità leggera
src/game/spriteSheet.ts nemici già ruotati, per folle e dispositivi lenti
src/game/*.ts           salvataggi, audio, traduzioni, obiettivi, sfide, Playgama
src/components/         icone di navi e abilità
src/*Modal.tsx, profile.tsx   finestre (premi, sfide, obiettivi, profilo, classifica)
```

## Avvio su Playgama

Playgama pretende un ordine preciso (SDK, «Required steps»): lo script del Bridge è il primo dell'`<head>` e non è asincrono;
finché il Bridge non è inizializzato non si carica e non si mostra niente del gioco; poi si comunica l'avanzamento e, a
home visibile, si manda `game_ready`. Per questo in `index.html` non vanno aggiunti preload, altri script o elementi
visibili prima di `boot.ts` (lo controlla `startup.test.ts`). Ogni attesa ha un tetto: una piattaforma lenta non blocca il
gioco. Le versioni itch.io e Android si compilano senza lo script (`VITE_TARGET=itch` e `VITE_TARGET=app`).

## Comandi in partita

- PC: WASD / frecce per muoversi, P per la pausa, O per il pilota automatico, 1-2-3 per scegliere il level up, R per rigenerare, S per saltare.
- Telefono: trascina il dito in un punto qualsiasi dello schermo (joystick visibile opzionale nelle impostazioni).

## Navi

Ogni nave ha un'arma iniziale e, tranne la Vedetta, un piccolo bonus sempre attivo (`src/game/ships.ts`), mostrato nella
scheda dell'hangar: vita, danni, velocità, area dei colpi, ricarica... Vale in tutte le modalità, anche nella Boss Rush.
Nella scheda Potenziamenti si possono comprare 1, 10 o tutti i livelli possibili alla volta, allo stesso prezzo.

## Scenari

Dopo ogni boss la nebulosa cambia colore e all'orizzonte compare un altro pianeta (8 scenari, `src/game/scenery.ts`);
nella Boss Rush cambia a ogni scontro e nei Settori ognuno ha il proprio. L'evento di Natale ha il suo.

## Settori

8 missioni da 15 ondate (circa 8 minuti), da sbloccare una dopo l'altra: mini boss a 0:35 e alle ondate 8 e 13, boss alle
ondate 5, 10 e 15; il terzo boss fa vincere. Ogni settore ha sfondo, nemici e boss suoi ed è un po' più duro del precedente
(vita +13%, danni +8%, nemici +2% a settore). Non danno premi extra: valgono le monete raccolte in partita.
Il calendario delle ondate è lo stesso dell'evento di Natale (`updateMissionSpawns` in `engine.ts`).

## Primi due minuti

Nemici già ai bordi dello schermo dal primo secondo, gruppi di nemici piccoli (poca esperienza), primo mini boss con meno
vita a 0:35 e uno sciame a 1:02 (`OPENING` in `waves.ts`). Vale per Normale, Endless e Settori.

## Boss

Ogni boss ha 4-5 mosse proprie, annunciate da un preavviso visivo (zone e linee che si
caricano prima del colpo), e una seconda fase più aggressiva sotto il 50% di vita.
Ogni boss successivo nella stessa partita è più forte. I boss entrano da un varco vicino alla nave, muovono il
corpo a ogni attacco e, quando cadono, esplodono con un breve rallentatore; dopo l'ultimo boss la schermata di
vittoria arriva a esplosione finita (la nave nel frattempo è al sicuro).

| Boss | Mosse |
|---|---|
| Distruttore di Pianeti | superlaser, raffiche di turbolaser, squadriglia imperiale, trincea laser (fase 2) |
| Regina dell'Alveare | sputi acidi, balzo, covata di parassiti, colpo di coda, urlo (fase 2) |
| Cthulhu Cosmico | tentacoli, onde di follia, occhi, spirale degli abissi |
| Cubo Assimilatore | raggio traente, droni, griglia laser, scudo di adattamento (fase 2) |
| Kraken Spaziale | pioggia di tentacoli, inchiostro, gorgo, tentacoli rotanti |
| Divoratore di Galassie | buco nero, braccia a spirale, raggi cosmici, pioggia di stelle, corsie di comete |
| Imperatore del Vuoto | lance del vuoto, nova oscura, giudizio a croce, teletrasporto, cerchio di lame |
| Orrore Cosmico | sguardi della follia, squarci nella realtà, tempesta di occhi, spirale di occhi, evocazioni, abisso (fase 2) |

| Mini boss (ondate 3, 8, 13, 18 e poi da capo) | Mosse |
|---|---|
| Sentinella | raffica a ventaglio, carica, raggi di scansione che si chiudono, sovraccarico |
| Cacciatore | scatto, mine, pungiglione con veleno in linea, balzo |
| Guardiano | croce di raggi, anelli, carica, bolle d'inchiostro |
| Mietitore | falce rotante, ragnatela, fendenti, carica |

## Nemici

Ogni famiglia si avvicina a modo suo, con la stessa velocità media di prima: i ragni e i pungiglioni prendono la mira
(freccia rossa) e scattano, calamari e meduse nuotano a colpi, i vermi serpeggiano, le falene vanno a zig-zag, i
caccia superano la nave e tornano indietro, gli scorpioni arrivano di lato, gli spettri diventano intangibili per un
attimo. Il granchio alterna guardia (scudo arancione: para i colpi di fronte) e attacco. Chi spara accende la bocca
del cannone mezzo secondo prima. Dal minuto 3 i gruppi cambiano ogni 2 ondate: misto, flotta, alveare, abisso.

## Evento di Natale (1 dicembre 2026 - 10 gennaio 2027)

Durante l'evento compare la modalità **Natale** nella scelta della partita e un banner nella home.
La partita si svolge su un pianeta innevato di notte: terreno che si muove con la nave, lastre di
ghiaccio, abeti (anche addobbati), cristalli di ghiaccio, lampioni a bastoncino di zucchero con luce
calda, rocce e agrifoglio, e la neve che cade su due piani. Tutti i nemici sono natalizi: pupazzi di neve, omini di pan di zenzero, palline
esplosive, caccia degli elfi (sparano), sciami di bastoncini di zucchero e renne cyborg.

Le mosse dei boss di Natale sono tutte diverse da quelle degli altri boss e hanno animazioni proprie:
i boss saltano, girano come trottole, spariscono nel camino, ridono sobbalzando; gli oggetti vengono
lanciati a parabola o cadono dall'alto con l'ombra che si stringe.

| Ondata | Avversario | Mosse |
|---|---|---|
| 3 | Mini boss: Schiaccianoci Corazzato | fila di soldatini (tappi in parallelo con un varco), salto schiaccianoci (gusci di noce), trottola di sciabole |
| 5 | Boss: Colosso di Ghiaccio | crepe di spuntoni, palla di neve gigante che cresce ed esplode, scia di ghiaccioli che cadono, gabbia di ghiaccio che si chiude, bufera con vento, pupazzi di neve; fase 2: salto del titano |
| 8 | Mini boss: Regalo Mimic | morso con il coperchio, scatole a sorpresa con pupazzo a molla, nastri boomerang |
| 10 | Boss: Krampus | catena uncinata che tira, frustate di betulla a ventaglio, mortaio di carbone (pozze di fuoco), colonne infernali a raggiera, sacco dei cattivi che risucchia, elfi di pan di zenzero; fase 2: gabbia di catene |
| 13 | Mini boss: Albero Corrotto | serpenti di luci colorate, palline che cadono e si frantumano, radici di aghi |
| 15 | Boss finale: Babbo Natale Oscuro | pioggia di regali, bastoncini boomerang, volo della slitta, agguato dal camino, «HO HO HO» con onde a strisce, lista dei cattivi che si srotola, elfi; fase 2: sacco dei giocattoli, carica delle renne, palla di neve di vetro che intrappola |

Battere Babbo Natale vince la partita; la prima vittoria regala 50.000 monete e 100 diamanti.
Nel negozio c'è il **Pacchetto di Natale** con la nave **Slitta Cometa** (parte con Zero Assoluto e
Bomba di Antimateria). Si compra con soldi veri se nel catalogo Playgama esiste il prodotto
`christmas_pack`, altrimenti con 300 diamanti. La slitta resta del giocatore anche dopo l'evento.

## Progressione in partita

- **Scrigno del tesoro**: ogni boss sconfitto lascia uno scrigno. Aprendolo si potenziano fino a
  3 abilità, si recuperano HP, si guadagnano monete e, se possibile, un'arma si evolve.
- **Evoluzione delle armi**: arma al livello massimo + scrigno di un boss o mini boss = arma **EVOLUTA**
  (danno x1,5, ricarica più rapida). I livelli mostrati ripartono da E1 fino a E5, ma numero di colpi, lame e area
  continuano dal livello 10: un'arma evoluta è sempre più forte di prima.
- **Cristalli di esperienza**: cambiano colore e misura con il valore (azzurro, verde, viola, rosso).
- **Contenitori da rompere** (capsule di rifornimenti, pacchi regalo a Natale): compaiono intorno alla nave
  e si aprono passandoci sopra o colpendoli. Dentro: monete, sacchetto di monete, cuore, magnete,
  **bomba** (elimina i nemici normali sullo schermo, toglie un po' di vita a boss e mini boss) o
  **stasi** (nemici normali congelati e innocui per 6 secondi). Non ci sono nella Boss Rush.
- **Oggetti a terra**: cuori (curano il 25%) e magneti (raccolgono tutta l'esperienza).
- **Accerchiamento**: alle ondate 7, 12, 17... (6 e 11 a Natale) un anello di nemici compare
  tutto intorno alla nave e si stringe: bisogna aprirsi un varco.
- **HUD**: barra dell'esperienza a tutta larghezza con il livello, tempo al centro, uccisioni e monete
  a destra, vita a sinistra e una piccola barra sotto la nave quando si è feriti.
- **Rigenera**: nel level up si possono cambiare le 3 scelte (2 volte per partita, +1 per ogni boss; tasto R su PC).
- **Audio**: il pulsante con l'altoparlante (home e pausa) spegne e riaccende tutto; i volumi scelti nelle impostazioni restano.
- **Salta**: si rinuncia al potere e si prendono un po' di monete (tasto S su PC).
- **Escludi**: il pulsante sulla carta toglie quel potere dalle scelte per il resto della partita (2 volte per partita).
- **Fine partita**: mostra le 3 armi che hanno fatto più danni (l'elenco completo è in «Danni totali»), quanto mancava al
  prossimo boss e un potenziamento già alla portata, comprabile da lì.
- **Boss Rush**: si parte con 300 di vita, senza potenziamenti del negozio e senza Buco Nero. I boss diventano un po' piu' forti e piu' resistenti uno dopo l'altro.
