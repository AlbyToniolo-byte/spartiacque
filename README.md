# Spartiacque

Si gioca qui: <https://albytoniolo-byte.github.io/spartiacque/>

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

Con le regole attuali, misurate con `npm run equilibrio`:

| Chi gioca | Partite | Vittorie di chi comincia |
|---|---|---|
| Mosse a caso | 4000 | 49,8% ±1,5 |
| Avido | 2000 | 41,3% ±2,2 |
| Alpha-beta, 3000 posizioni | 400 | 46,3% ±4,9 |
| MCTS, 1000 partite per mossa | 120 | 45,0% ±8,9 |
| IA generazione 64, 1000 posizioni | 400 | 57,8% ±4,8 |

Un piccolo vantaggio per chi comincia resta quindi solo fra IA allenate. Una partita dura circa 35 mosse in tutto e forma 6-9 fiumi. Nessuna ricetta semplice domina: occupare subito tutte le foci vince solo il 24% contro mosse a caso, scavare sempre verso l'interno il 50%, prendere ogni volta più punti possibile il 91% ma perde contro l'alpha-beta l'83% delle volte.

## Comandi

| Comando | Cosa fa |
|---|---|
| `npm test` | Test di regole, ricerca e rete |
| `npm run build` | Controllo dei tipi e versione da pubblicare in `dist/` |
| `npm run equilibrio` | Rimisura l'equilibrio delle regole (circa un minuto) |
| `npm run torneo` | Rigioca il torneo e riscrive `modelli/torneo.json` con gli stessi numeri (circa 25 minuti) |
| `npm run scoperte` | Rifà gli esperimenti sulle strategie e riscrive `modelli/scoperte.json` (circa 5 minuti) |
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
scripts/scoperte.ts    esperimenti sulle strategie; scripts/abitudini.ts dà un nome ai tipi di mossa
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

## Quanto è forte

Torneo con seme 2026: 200 partite per sfida, stesse aperture casuali a colori scambiati. Fra parentesi l'intervallo di confidenza al 95%. Tabella completa nella pagina «Progressi» e in `modelli/torneo.json`.

Generazione 64 con 3000 posizioni per mossa:

| Contro | Vittorie |
|---|---|
| Alpha-beta senza allenamento, 3000 posizioni | 83,5% (78-89) |
| Alpha-beta senza allenamento, 30.000 posizioni | 84,5% (79-90) |
| MCTS, 1000 partite simulate per mossa | 88,5% (84-93) |

Guardando una sola mossa avanti, quindi quasi solo con ciò che ha imparato, batte l'avversario avido nel 95% dei casi, MCTS nel 77% e l'alpha-beta da 3000 posizioni nel 60% (53-67).

| Livello | Rete e posizioni | Contro il livello sotto |
|---|---|---|
| Rivolo | generazione 0, una mossa avanti | 17,5% contro mosse a caso |
| Ruscello | generazione 2, una mossa avanti | 76,5% |
| Torrente | generazione 16, una mossa avanti | 98,5% |
| Fiume | generazione 64, 1000 posizioni | 60,5% |
| Delta | generazione 64, 20.000 posizioni | 81,0% |

**Cosa non ha funzionato.** Quasi tutto il miglioramento arriva entro la generazione 16. Negli scontri diretti la 32 non batte la 16 (48,5%, 41-56) e la 64 non batte la 32 (47,5%, 41-54). Contro gli avversari di base la crescita prosegue, ma lentamente. Le partite con ricerca della seconda metà non hanno quindi dato un vantaggio dimostrato: probabilmente una rete così piccola ha raggiunto il suo limite, ma non l'ho verificato.

Non è stata misurata la forza contro persone.

## Che strategie ha trovato

La rete dà solo un numero, quindi le strategie si ricavano da esperimenti: la stessa IA gioca contro se stessa con un tipo di mossa vietato. Avere meno mosse fa perdere già di per sé, perciò il paragone è con un divieto a caso della stessa ampiezza, turno per turno. 600 partite per misura.

| Mossa vietata | Vittorie | Divieto a caso | Conclusione |
|---|---|---|---|
| Scavare dove l'acqua si raccoglie | 13% | 47% | conta molto |
| Chiudere un fiume a 12 | 25% | 50% | conta molto |
| Sorpassare | 21% | 45% | conta molto |
| Unire due fiumi | 24% | 49% | conta molto |
| Entrare in un fiume altrui | 36% | 46% | conta |
| Scavare una foce | 33% | 37% | differenza non dimostrata |
| Rinforzare un fiume sicuro | 52% | 51% | non serve |
| Aprire un fiume nuovo | 37% | 28% | vale meno delle altre mosse |

Valgono per questa IA che guarda una mossa avanti, non sono verità generali sul gioco.
