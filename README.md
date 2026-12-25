# Spartiacque

Su un’isola di maiolica, ogni canale può cambiare il destino di un fiume. Sfida l’IA su cinque livelli o invita un amico con un link.

**[Gioca nel browser](https://albytoniolo-byte.github.io/spartiacque/)** · [Sfida un amico](https://albytoniolo-byte.github.io/spartiacque/#amico) · [Guarda una partita](https://albytoniolo-byte.github.io/spartiacque/#diretta)

[![Una partita di Spartiacque con i canali cobalto e miele e le frecce per scegliere dove far scorrere l’acqua](docs/partita.jpg)](https://albytoniolo-byte.github.io/spartiacque/#gioca)

## Come si gioca

1. **Scava** in una casella libera e scegli una direzione. L’acqua scorre verso una casella vicina o, dalla costa, in mare.
2. **Conquista i fiumi.** I canali che arrivano alla stessa foce formano un fiume. Se ne scavi tre e l’avversario due, prendi tutti e cinque i punti. In parità decide chi ha scavato la foce.
3. **Vinci ai punti.** Quando nessuno può più scavare, si contano i canali conquistati. Il cobalto inizia e vince a parità di punti. Il miele parte con due punti di vantaggio.

Un fiume può avere al massimo 12 canali. L’acqua non può girare in tondo. Una casella senza uscite diventa un lago e, in parità, non assegna punti.

Per giocare con un amico tenete entrambi aperta la pagina. Condividi il link solo con persone di fiducia perché il collegamento diretto può rendere visibili i vostri indirizzi IP.

## Come ha imparato l’IA

L’IA ha giocato **57.600 partite contro se stessa** in 64 generazioni. I cinque livelli, da Rivolo a Delta, combinano diverse fasi dell’allenamento con il numero di posizioni esaminate per mossa.

[![Percentuale di vittorie per generazione contro tre avversari di riferimento](docs/progressi.jpg)](https://albytoniolo-byte.github.io/spartiacque/#crescita)

[Esplora i risultati](https://albytoniolo-byte.github.io/spartiacque/#crescita) · [Scopri le strategie](https://albytoniolo-byte.github.io/spartiacque/#strategie)

## Avvio locale

Con Node.js 24 o successivo, dalla radice del repository esegui

```sh
npm ci
npm run dev -- --port 5188
```

Apri [localhost:5188](http://localhost:5188). I modelli sono inclusi. Usa `npm test` per i test e `npm run build` per compilare il gioco.

Il progetto è scritto in TypeScript e usa Three.js per l’isola 3D e PeerJS per le partite tra browser. Leggi [Dentro Spartiacque](docs/progetto.md) per architettura, bilanciamento delle regole, allenamento e tornei riproducibili.
