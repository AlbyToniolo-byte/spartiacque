import { defineConfig } from 'vite';

// L'allenamento scrive qui mentre si gioca: senza questa riga ogni salvataggio ricaricherebbe la pagina.
// Percorsi relativi: il sito funziona anche in una sottocartella, come su GitHub Pages.
export default defineConfig({ base: './', server: { watch: { ignored: ['**/modelli/**', '**/allenamento/**'] } } });
