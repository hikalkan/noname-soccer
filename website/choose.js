// Allow visitors to bookmark a specific language. Only the root chooses one.
(() => {
  let saved;
  try { saved = localStorage.getItem('ns.site.language'); } catch {}
  const languages = ['tr', 'en', 'de', 'es', 'fr', 'it', 'pt-BR'];
  const preferred = navigator.language?.split('-')[0].toLowerCase();
  const target = languages.includes(saved) ? saved : languages.find(l => l.split('-')[0] === preferred) || 'en';
  location.replace('/' + target + '/' + location.search + location.hash);
})();
