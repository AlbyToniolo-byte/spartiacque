# Spartiacque

Gioco strategico a turni per due, su un'isola di 37 esagoni. Si gioca nel browser contro un'IA che ha imparato solo giocando contro se stessa, oppure con un amico tramite un link. Regole, IA, allenamento e interfaccia sono in TypeScript, senza librerie di gioco o di machine learning. Il sito usa due librerie: three.js per il disegno in 3D e PeerJS per collegare due browser.

## Avvio

Serve Node 24 o successivo (provato con la 26).

```bash
npm install
```

```bash
npm run dev -- --port 5188
```

Poi apri <http://localhost:5188>.

## Regole

1. A turno si scava un canale in una casella libera e si sceglie dove scorre l'acqua: in una casella vicina oppure, dalla costa, in mare. Il monte al centro non si scava.
2. I canali che arrivano alla stessa foce sono un solo fiume. Chi ne ha scavati di più prende **tutto** il fiume. In parità lo prende chi ha scavato la foce.
3. Un fiume ha al massimo 12 canali e l'acqua non può girare in tondo. Una casella senza uscite resta un lago, che raccoglie ciò che ci scorre dentro. Un lago in parità non vale per nessuno.
4. Quando non si può più scavare, ogni fiume vale i suoi canali. Chi gioca secondo (il miele) parte con 2 punti. A pari punti vince chi ha cominciato (il cobalto).

La partita finisce sempre: ogni mossa occupa una casella, quindi le mosse sono al massimo 36.

### Perché le regole sono così

La prima versione non aveva il limite di 12 e lasciava senza padrone i fiumi in parità. Le partite automatiche hanno mostrato i difetti e guidato le correzioni:

| Problema misurato | Correzione |
|---|---|
| Quasi tutto finiva in un solo fiume (1,9 per partita tra giocatori avidi e tra MCTS) e il 40-45% delle partite era patta | Limite di 12 canali e foce che decide le parità: circa 6-9 fiumi per partita |
| Chi cominciava vinceva il 60-70% tra giocatori con ricerca | Le stesse due correzioni |
| Tra IA allenate il 19% delle partite finiva a pari punti. Dandole al secondo, chi cominciava vinceva solo il 34% (1000 partite) | A pari punti vince chi ha cominciato |
| Con quella sola correzione, tra due IA allenate chi cominciava vinceva il 79% (400 partite) | Chi gioca secondo parte con 2 punti; allenamento rifatto da zero |

@@EQUILIBRIO@@

## Comandi

| Comando | Cosa fa |
|---|---|
| `npm test` | Test di regole, ricerca e rete |
| `npm run build` | Controllo dei tipi e versione da pubblicare in `dist/` |
| `npm run equilibrio` | Rimisura l'equilibrio delle regole (circa un minuto) |
| `npm run torneo` | Rigioca il torneo e riscrive `modelli/torneo.json` con gli stessi numeri |
| `npm run allena -- --seme 3 --generazioni 64` | Allena da zero o riprende da `allenamento/stato-3.json` |

I programmi usano 3 processi. Si cambia con `PROCESSI=2 npm run torneo`: i risultati restano uguali, perché il seme dipende dalla partita e non dal processo.

## Architettura

```
src/gioco/regole.ts    regole pure: stato, mosse legali, fiumi, punteggio
src/ia/ricerca.ts      alpha-beta, uguale per la valutazione a mano e per quella appresa
src/ia/rete.ts         la rete: ingressi, calcolo del valore, gradiente scritto a mano
src/ia/mcts.ts         avversario di base indipendente, con partite casuali
src/ia/avversari.ts    casuale, avido, alpha-beta, MCTS con la stessa firma
scripts/allena.ts      self-play e aggiornamento della rete
scripts/partite.ts     partite automatiche in parallelo e intervalli di confidenza
scripts/torneo.ts      torneo; scripts/equilibrio.ts misura le regole
src/ui/amico.ts        collega due browser; intesa.ts controlla ogni stato ricevuto
src/ui/                pagina iniziale, plastico 3D, partita, diretta, revisione, pagina della crescita, Web Worker
modelli/               generazioni salvate e risultati del torneo
```

Browser, allenamento, torneo e test importano lo stesso `regole.ts`: non può esserci differenza tra il gioco allenato e quello giocato.

L'isola 3D (`src/ui/plastico.ts`) è tutta generata dal codice: mattonelle, cipressi, case, monte e pittura del piatto. Sopra c'è un SVG trasparente con le caselle proiettate sullo schermo, che riceve mouse, tastiera e lettori di schermo. Si ridisegna solo quando qualcosa si muove. Senza WebGL compare il disegno piatto di `isola.ts`.

La pagina «Allenamento» legge ogni 5 secondi `allenamento/diretta.json`, che l'allenamento riscrive a ogni generazione con una partita appena giocata e una misura rapida della forza. Sono processi separati: guardare non rallenta, e con lo stesso seme i pesi restano identici.

Nella versione pubblicata quel file non c'è: si vede l'ultimo allenamento concluso, copiato in `modelli/diretta.json`.

### Partita con un amico

Chi crea il link sceglie un nome casuale per la stanza. Il server pubblico di PeerJS serve solo a far incontrare i due browser, poi le mosse passano direttamente fra loro (WebRTC). Ogni messaggio contiene lo stato intero, cioè numero della partita e mosse: dopo una caduta basta rimandarlo. Chi riceve rigioca tutto con `regole.ts` e scarta mosse vietate, stati vecchi e mosse fatte al posto suo.

Limiti: tutti e due devono tenere aperta la pagina, ciascuno può vedere l'indirizzo IP dell'altro e su alcune reti molto chiuse (aziende, università) il collegamento può non riuscire. Il servizio di PeerJS è gratuito e senza garanzie. In questa modalità non si può annullare una mossa.

Per leggere il codice conviene partire da `regole.ts`, poi `ricerca.ts`, `rete.ts` e `allena.ts`. L'idea che regge tutto è la funzione `foce`: segue l'acqua fino in fondo, e due canali con la stessa foce sono lo stesso fiume.

## Come ha imparato

**La rete.** Riceve una posizione e risponde con un numero fra -1 (sconfitta sicura) e 1 (vittoria sicura). Ha circa 2100 pesi. Ogni fiume e ogni casella libera passano per gli stessi neuroni e i risultati si sommano, quindi una posizione ruotata riceve lo stesso valore senza doverlo imparare. Riceve descrizioni utili (margine, foce, spazio rimasto) ma nessun consiglio su cosa sia buono.

**Il ciclo.** Ogni generazione gioca contro se stessa, con qualche mossa a caso per esplorare. Poi ogni posizione riceve un bersaglio con il metodo TD(λ), λ = 0,8: una media fra il risultato della partita e le stime delle posizioni successive. La rete viene corretta con Adam verso quei bersagli.

- Generazioni 1-32: 1200 partite ciascuna, scegliendo con una mossa di anticipo.
- Generazioni 33-64: 600 partite ciascuna, con una ricerca da 600 posizioni per mossa. Costano di più ma danno bersagli migliori.

**La ricerca.** Al momento di giocare, l'alpha-beta usa la rete per valutare le posizioni e per scegliere quali approfondire: le 16 mosse migliori alla radice, 8 nei livelli sotto, tutte quando ne restano al massimo 20. Nel finale il risultato diventa esatto. Il limite è in posizioni e non in secondi, così la forza non dipende dal computer.

**Checkpoint.** Dopo ogni generazione pesi e stato di Adam vengono salvati in `allenamento/`. Con lo stesso seme, lo stesso numero di partite e di generazioni si ottiene la stessa sequenza, anche dopo un'interruzione. In `modelli/` restano le generazioni 0, 1, 2, 4, 8, 16, 32 e 64.

@@RISULTATI@@
