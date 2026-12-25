// Pagina con le strategie dell'IA. Ogni frase con un numero lo legge da modelli/scoperte.json (npm run scoperte).
import dati from '../../modelli/scoperte.json';
import { casellaDi, gioca, statoIniziale } from '../gioco/regole.ts';
import { CENTRI, disegna } from './isola.ts';

interface Esito { partite: number; quota: number; da: number; a: number }
export interface Scoperte {
  gen: number;
  vietate: (Esito & { tipo: string })[];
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

/** Barra con la linea del 50%, cioè la forza di prima del divieto. */
function barra(e: Esito): string {
  return `<div class="barra" role="img" aria-label="${pct(e.quota)} di vittorie, da ${pct(e.da)} a ${pct(e.a)}"><i style="width:${100 * e.quota}%"></i><b style="left:${100 * e.da}%;width:${100 * (e.a - e.da)}%"></b></div>`;
}

function scheda(e: Esito & { tipo: string }): string {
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
    <p class="misura">Senza questa mossa l'IA vince il <strong>${pct(e.quota)}</strong></p>${barra(e)}
    <p class="nota">Quando può farla, la sceglie il ${pct(dopo.scelta)} delle volte. Prima dell'allenamento il ${pct(prima.scelta)}, a caso sarebbe il ${pct(dopo.caso)}.</p></div></article>`;
}

function gruppo(titolo: string, testo: string, quali: (Esito & { tipo: string })[]): string {
  return quali.length ? `<h2>${titolo}</h2><p class="intro">${testo}</p><div class="schede">${quali.map(scheda).join('')}</div>` : '';
}

export function mostraStrategie(dove: HTMLElement): void {
  if (dove.childElementCount) return;
  const ordinate = [...x.vietate].sort((a, b) => a.quota - b.quota);
  const f = x.finale;
  dove.innerHTML = `
    <h2>Le strategie che ha trovato da sola</h2>
    <p class="intro">La rete dell'IA non sa spiegarsi: davanti a una posizione risponde solo con un numero. Per capire cosa ha imparato si fanno esperimenti. Il principale: due copie identiche giocano fra loro, ma a una si vieta un tipo di mossa. Se resta al 50% quella mossa non serviva, se crolla era importante.</p>
    ${gruppo('Cosa conta', 'Vietando queste mosse l\'IA perde chiaramente più spesso. Le più importanti sono in alto.', ordinate.filter((e) => e.a < 0.5))}
    ${gruppo('Cosa conta poco', 'Qui la differenza è troppo piccola per distinguerla dal caso.', ordinate.filter((e) => e.a >= 0.5 && e.da <= 0.5))}
    ${gruppo('Cosa conviene evitare', 'Vietando queste mosse l\'IA vince più spesso: quando le sceglie, di solito sbaglia.', ordinate.filter((e) => e.da > 0.5))}
    <h2>Le ricette semplici non bastano</h2>
    <p class="intro">Tre piani fissi, facili da seguire, contro chi scava a caso e contro l'IA.</p>
    <div class="scorri"><table><thead><tr><th scope="col">Piano</th><th scope="col">Contro mosse a caso</th><th scope="col">Contro l'IA</th></tr></thead>
      <tbody>${x.piani.map((p) => `<tr><th scope="row">${PIANI[p.piano]}</th><td>${pct(p.caso.quota)}</td><td>${pct(p.ia.quota)}</td></tr>`).join('')}</tbody></table></div>
    <h2>Dove cominciare</h2>
    <p class="intro">Vittorie di chi comincia quando la prima mossa è obbligata in una zona e poi entrambi giocano come l'IA.</p>
    <div class="aperture">${x.aperture.map((a) => `<div><span>${a.zona[0].toUpperCase()}${a.zona.slice(1)}</span><strong>${pct(a.quota)}</strong>${barra({ ...a, da: a.quota - a.errore, a: a.quota + a.errore })}</div>`).join('')}</div>
    <h2>Come finisce una partita fra IA</h2>
    <p class="intro">In media ${f.fiumi.toFixed(1).replace('.', ',')} fiumi, di cui ${f.grandi.toFixed(1).replace('.', ',')} da almeno tre canali. Di questi, il ${pct(f.diMisura / f.grandi)} è vinto con non più di due canali di margine.</p>
    <p class="nota">Esperimenti sulla generazione ${x.gen}, che qui guarda una sola mossa avanti: ${x.vietate[0].partite} partite per ogni divieto, a colori scambiati. La fascia è l'intervallo di confidenza al 95%. Valgono per come gioca questa IA: contro una persona o con una ricerca più profonda qualcosa può cambiare. Un divieto dice che una mossa serve, non che vada fatta sempre.</p>`;
}
