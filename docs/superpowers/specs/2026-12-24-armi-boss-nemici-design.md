# Armi, boss e nemici piu' vivi: design

Stato: approvato il 24 dicembre 2026.

## Perche'
Partite piu' spettacolari e meno ripetitive, senza stravolgere la difficolta'. Oggi la modalita' di Natale
e' curata (pose, effetti su misura), quella normale no: armi piatte, boss rigidi, nemici tutti uguali.

## Obiettivi
1. **Armi ed effetti.** Ogni arma attiva ha un aspetto suo. Lampi di sparo, scintille sui colpi,
   esplosioni dei nemici. I danni e le aree di effetto NON cambiano.
2. **Boss e mini boss.** Il corpo si muove a ogni attacco. La scacchiera di cerchi, oggi identica in
   tre boss e un mini boss, diventa una mossa diversa per ognuno. Mini boss con aspetto proprio e 4 mosse.
   Entrata in scena e morte piu' spettacolari.
3. **Nemici.** Movimenti diversi per famiglia (balzi, scatti, serpentine, corazza frontale), animazione
   del corpo, contorno luminoso per quelli scuri, gruppi di nemici che cambiano per tutta la partita.

## Regole
- Ogni attacco nuovo e' annunciato e schivabile (almeno un varco sicuro).
- Difficolta' complessiva simile a prima.
- Sui dispositivi lenti (`lowFx`) gli effetti nuovi si riducono.
- A gioco in pausa il disegno resta identico: niente stato che avanza nel disegno, niente `Math.random` vero.
- Il gioco usa nomi senza marchi registrati: niente nomi nuovi presi da film o serie.

## Non obiettivi
Boss, mini boss e nemici di Natale (ricevono solo gli effetti comuni delle armi e delle esplosioni),
negozio, traduzioni, musica, nuove immagini.

## Approcci considerati
- **Animare le immagini attuali (scelto).** Trasformazioni dello sprite, luci e corazze disegnate dal codice.
  Nessun costo, stile coerente, nessun peso in piu' da scaricare.
- **Generare immagini nuove.** Cambiamento piu' vistoso, ma usa crediti e rischia uno stile diverso.

## Lasciato a chi costruisce
Forma esatta degli effetti, valori di velocita' e tempi, divisione in file.
