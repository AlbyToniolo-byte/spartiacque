import { defineConfig } from 'vite';

// L'allenamento scrive qui mentre si gioca: senza questa riga ogni salvataggio ricaricherebbe la pagina.
export default defineConfig({ server: { watch: { ignored: ['**/modelli/**', '**/allenamento/**'] } } });
