# 1.21.0: partite interrotte, primo settore, titoli dei boss, home, tema chiaro, immagini

## Perché
- Chi chiude o ricarica la pagina a metà partita perde monete, diamanti e progressi: vengono accreditati solo a fine partita.
- Il primo settore manda il doppio dei nemici della Normale fino al minuto 3: è la missione d'ingresso ed è la più dura all'inizio.
- I titoli dei boss hanno sottotitoli solo in inglese (o nessuno), caratteri diversi dal resto e nomi che finiscono sulle immagini.
- Quando l'evento di Natale finisce, la home resta senza niente in evidenza; chi inizia non sa quale modalità scegliere.
- Nel tema chiaro circa una scritta su quattro ha un contrasto sotto 3.
- Tre immagini (un boss e due navi) somigliano troppo a mezzi di film e serie noti.

## Cosa cambia
1. **Partita interrotta**: ogni 15 secondi, e quando la pagina si nasconde o si chiude, il riassunto della partita finisce nello stesso
   salvataggio delle monete (`openRun`). Alla riapertura viene accreditato con la stessa funzione della fine partita, una volta sola,
   e un avviso dice cosa è stato salvato. La partita non riprende: si salvano i guadagni.
2. **Settori**: nei primi 3 minuti gli sciami arrivano un po' alla volta: i primi settori partono come la Normale, poi crescono.
3. **Titoli dei boss**: sottotitolo in 6 lingue per tutti e 8, caratteri del gioco, nome rimpicciolito per stare tra le due immagini.
4. **Home**: senza evento la fascia mostra il prossimo settore. In «Seleziona modalità» chi non ha ancora vinto un settore vede
   «Consigliato» sui Settori.
5. **Tema chiaro**: colori d'accento scuriti dove sono testo; Obiettivi e velocità seguono il tema.
6. **Immagini**: boss Distruttore di Pianeti e navi Sciabola e Bastione, nemici incrociatore e sonda ridisegnati (approvati), raggio del boss arancione, file
   rinominati. Gli identificatori interni restano: sono nei salvataggi e nel catalogo acquisti (vedi `assetNames.ts`).

## Non cambia
Prezzi, pacchetti, premi, musica, pubblicità, evento di Natale (nemici, tempi, premi).

## Approcci
- Partita interrotta: (a) accreditare le monete mentre si gioca, (b) salvare un riassunto e accreditarlo dopo, (c) salvare tutta la partita
  e farla riprendere. Scelta (b): (a) sporcherebbe record e missioni con partite a metà, (c) richiede di salvare centinaia di oggetti.
- Il riassunto sta nella stessa chiave delle monete, così accredito e cancellazione avvengono nella stessa scrittura.
