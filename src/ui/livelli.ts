/**
 * Ogni livello è una generazione vera dell'allenamento con un certo numero di posizioni da esaminare.
 * Il torneo misura proprio queste coppie, quindi la forza dichiarata è quella che si incontra.
 */
// Provvisorio: Fiume, Delta e la revisione passeranno alla generazione 64 a fine allenamento.
export const LIVELLI = [
  { nome: 'Rivolo', gen: 0, budget: 1 },
  { nome: 'Ruscello', gen: 2, budget: 1 },
  { nome: 'Torrente', gen: 16, budget: 1 },
  { nome: 'Fiume', gen: 32, budget: 1000 },
  { nome: 'Delta', gen: 32, budget: 20000 },
];
export const ANALISI = { gen: 32, budget: 6000 };
