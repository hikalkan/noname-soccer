import { lang, onLang } from './core/lang.ts';

/** the page itself says which language it is in: screen readers, the browser's own translation and the name of the tab go by it */
const TITLE = { tr: 'Noname Soccer — Arcade Futbol', en: 'Noname Soccer — Arcade Football' }, tell = () => { document.documentElement.lang = lang(); document.title = TITLE[lang()]; };
tell(); onLang(tell);

const q = new URLSearchParams(location.search);
if (q.has('dev')) import('./dev.ts');
else import('./app.ts');
