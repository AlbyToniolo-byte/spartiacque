// Pagina con le strategie dell'IA. Ogni frase con un numero lo legge da modelli/scoperte.json (npm run scoperte).
import dati from '../../modelli/scoperte.json';
import { casellaDi, gioca, statoIniziale } from '../gioco/regole.ts';
import { CENTRI, disegna } from './isola.ts';

interface Esito { partite: number; quota: number; da: number; a: number }
/** `controllo`: a ogni turno tolte a caso altrettante mosse. */
type Vietata = Esito & { tipo: string; controllo: Esito };
export interface Scoperte {
  gen: number;
  vietate: Vietata[];
  piani: { piano: string; caso: Esito; ia: Esito }[];
  scelte: { gen: number; partite: number; tipi: { tipo: string; scelta: number; caso: number }[] }[];
  finale: Record<string, number>;
  aperture: { zona: string; partite: number; quota: number; errore: number }[];
  esempi: Record<string, { mosse: number[] }>;
}
const x = dati as unknown as Scoperte;
const pct = (v: number) => `${Math.round(100 * v)}%`;

/** Come si chiama ogni abitudine per chi gioca. */
const MOSSE: Record<string, [titolo: string, spiegazione: string]> = {
  raccogli: ['Scavare dove l\'acqua già si raccoglie', 'Una casella vuota in cui scaricano altri canali è un nodo: chi la scava decide dove va tutta quell\'acqua.'],
  unisci: ['Unire due fiumi', 'Un solo canale collega due corsi d\'acqua e la maggioranza si riconta sul totale.'],
  sorpassa: ['Sorpassare', 'Con una mossa un fiume dell\'avversario passa a te, con tutti i suoi canali.'],
  contesta: ['Entrare in un fiume altrui senza prenderlo', 'Si riduce il vantaggio dell\'avversario per prepararsi a sorpassarlo.'],
  rinforza: ['Rinforzare un fiume già al sicuro', 'Un canale in più dove hai già almeno due canali di margine. Vale un punto, ma non sposta altro.'],
  chiudi: ['Chiudere un fiume', 'Il dodicesimo canale: da lì in poi nessuno può più cambiarne il padrone.'],
  nuovo: ['Aprire un fiume nuovo', 'Un canale isolato, che per ora non tocca nessun\'altra acqua.'],
  foce: ['Scavare una foce in mare', 'Dalla costa si porta l\'acqua fuori. La foce decide chi vince in caso di parità.'],
};
const PIANI: Record<string, string> = {
  'prima-le-foci': 'Occupare subito tutte le foci',
  'prima-l-interno': 'Scavare sempre verso l\'interno',
  greedy: 'Prendere ogni volta più punti possibile',
};

/** Quanto si perde in più rispetto al divieto a caso, e se la differenza supera l'incertezza delle due misure. */
function effetto(e: Vietata): number {
  const persi = e.controllo.quota - e.quota;
  const errore = Math.hypot((e.a - e.da) / 2, (e.controllo.a - e.controllo.da) / 2);
  return Math.abs(persi) > errore ? persi : 0;
}

/** Barra con una linea di paragone. */
function barra(e: Esito, paragone = 0.5): string {
  return `<div class="barra" role="img" aria-label="${pct(e.quota)} di vittorie, da ${pct(e.da)} a ${pct(e.a)}, paragone ${pct(paragone)}"><i style="width:${100 * e.quota}%"></i><b style="left:${100 * e.da}%;width:${100 * (e.a - e.da)}%"></b><u style="left:${100 * paragone}%"></u></div>`;
}

function scheda(e: Vietata): string {
  const [titolo, testo] = MOSSE[e.tipo];
  const mosse = x.esempi[e.tipo]?.mosse;
  // La posizione appena prima, con la mossa scelta dall'IA tratteggiata.
  let figura = '';
  if (mosse) {
    const m = mosse.at(-1)!;
    // Si inquadra la zona della mossa, spostando un po' lo sguardo verso il centro dell'isola.
    const [cx, cy] = CENTRI[casellaDi(m)].map((v) => v * 0.8 - 190);
    figura = disegna({ stato: mosse.slice(0, -1).reduce(gioca, statoIniziale()), consiglio: m, riquadro: `${cx} ${cy} 380 380` });
  }
  const [prima, dopo] = [x.scelte[0], x.scelte.at(-1)!].map((g) => g.tipi.find((t) => t.tipo === e.tipo)!);
  return `<article class="scheda">${figura}<div><h3>${titolo}</h3><p>${testo}</p>
    <p class="misura">Senza questa mossa l'IA vince il <strong>${pct(e.quota)}</strong>, togliendo mosse a caso il ${pct(e.controllo.quota)}</p>${barra(e, e.controllo.quota)}
    <p class="nota">Quando può farla, la sceglie il ${pct(dopo.scelta)} delle volte. Prima dell'allenamento il ${pct(prima.scelta)}, a caso sarebbe il ${pct(dopo.caso)}.</p></div></article>`;
}

function gruppo(titolo: string, testo: string, quali: Vietata[]): string {
  return quali.length ? `<h2>${titolo}</h2><p class="intro">${testo}</p><div class="schede">${quali.map(scheda).join('')}</div>` : '';
}

export function mostraStrategie(dove: HTMLElement): void {
  if (dove.childElementCount) return;
  const ordinate = [...x.vietate].sort((a, b) => effetto(b) - effetto(a));
  const f = x.finale;
  const senza = (tipo: string) => pct(x.vietate.find((e) => e.tipo === tipo)!.quota);
  const aCaso = (tipo: string) => pct(x.vietate.find((e) => e.tipo === tipo)!.controllo.quota);
  const ultima = x.scelte.at(-1)!;
  const sceglie = (tipo: string) => ultima.tipi.find((t) => t.tipo === tipo)!;
  const apre = (inizio: string) => pct(x.aperture.find((a) => a.zona.startsWith(inizio))!.quota);
  const piano = (nome: string) => x.piani.find((p) => p.piano === nome)!;
  dove.innerHTML = `
    <h2>Le strategie che ha trovato da sola</h2>
    <p class="intro">La rete dell'IA non sa spiegarsi: davanti a una posizione risponde solo con un numero. Per capire cosa ha imparato si fanno esperimenti. Il principale: due copie identiche giocano fra loro, ma a una si vieta un tipo di mossa. Avere meno scelta fa già perdere, quindi il paragone è con un'IA a cui si tolgono altrettante mosse a caso. Se il divieto vero fa molto più danno, quella mossa era importante.</p>
    <h2>I suoi consigli, in breve</h2>
    <ol class="sintesi">
      <li><strong>Comincia vicino al monte.</strong> Aprendo lì chi inizia vince il ${apre('attorno')}, aprendo con una foce in mare solo il ${apre('costa, verso il mare')}.</li>
      <li><strong>Cerca le caselle in cui si raccoglie l'acqua.</strong> È l'abitudine più preziosa: se gliela si vieta l'IA vince solo il ${senza('raccogli')}, togliendole altrettante mosse a caso il ${aCaso('raccogli')}.</li>
      <li><strong>Unisci e ruba, non aprire.</strong> Quando può sorpassare lo fa il ${pct(sceglie('sorpassa').scelta)} delle volte, a caso sarebbe il ${pct(sceglie('sorpassa').caso)}. I canali isolati invece li evita: ${pct(sceglie('nuovo').scelta)} contro ${pct(sceglie('nuovo').caso)}.</li>
      <li><strong>Vinci di poco.</strong> Il ${pct(f.diMisura / f.grandi)} dei fiumi da almeno tre canali è vinto con non più di due canali di margine. Rinunciare a rinforzare un fiume già al sicuro non le costa nulla.</li>
      <li><strong>Chiudi il fiume quando è tuo.</strong> Al dodicesimo canale nessuno può più rubarlo. Senza questa mossa vince il ${senza('chiudi')}, con un divieto a caso il ${aCaso('chiudi')}.</li>
      <li><strong>Non correre al mare.</strong> Occupare subito tutte le foci perde perfino contro mosse a caso (${pct(piano('prima-le-foci').caso.quota)} di vittorie), e vietare le foci all'IA non le costa molto più di un divieto qualsiasi.</li>
    </ol>
    ${gruppo('Cosa conta', 'Vietando queste mosse l\'IA perde chiaramente più spesso che togliendone altrettante a caso. Le più importanti sono in alto.', ordinate.filter((e) => effetto(e) > 0))}
    ${gruppo('Cosa conta poco', 'Qui la differenza dal divieto a caso è troppo piccola per dire qualcosa.', ordinate.filter((e) => effetto(e) === 0))}
    ${gruppo('Cosa vale meno delle altre mosse', 'Rinunciare a queste costa meno che rinunciare a mosse prese a caso. Non sono sempre sbagliate, ma di solito c\'è di meglio.', ordinate.filter((e) => effetto(e) < 0))}
    <h2>Le ricette semplici non bastano</h2>
    <p class="intro">Tre piani fissi, facili da seguire, contro chi scava a caso e contro l'IA.</p>
    <div class="scorri"><table><thead><tr><th scope="col">Piano</th><th scope="col">Contro mosse a caso</th><th scope="col">Contro l'IA</th></tr></thead>
      <tbody>${x.piani.map((p) => `<tr><th scope="row">${PIANI[p.piano]}</th><td>${pct(p.caso.quota)}</td><td>${pct(p.ia.quota)}</td></tr>`).join('')}</tbody></table></div>
    <h2>Dove cominciare</h2>
    <p class="intro">Vittorie di chi comincia quando la prima mossa è obbligata in una zona e poi entrambi giocano come l'IA.</p>
    <div class="aperture">${x.aperture.map((a) => `<div><span>${a.zona[0].toUpperCase()}${a.zona.slice(1)}</span><strong>${pct(a.quota)}</strong>${barra({ ...a, da: a.quota - a.errore, a: a.quota + a.errore })}</div>`).join('')}</div>
    <h2>Come finisce una partita fra IA</h2>
    <p class="intro">In media ${f.fiumi.toFixed(1).replace('.', ',')} fiumi, di cui ${f.grandi.toFixed(1).replace('.', ',')} da almeno tre canali. Di questi, il ${pct(f.diMisura / f.grandi)} è vinto con non più di due canali di margine.</p>
    <p class="nota">Esperimenti sulla generazione ${x.gen}, che qui guarda una sola mossa avanti: ${x.vietate[0].partite} partite per ogni divieto e altrettante per il suo paragone, a colori scambiati. Nelle barre la linea scura è il paragone e la fascia l'intervallo di confidenza al 95%. Alcuni tipi si sovrappongono: chi unisce due fiumi scava sempre dove l'acqua si raccoglie. Valgono per come gioca questa IA: contro una persona o con una ricerca più profonda qualcosa può cambiare. Un divieto dice che una mossa serve, non che vada fatta sempre.</p>`;
}
