// Website only. Never load the tag on a preview or before an explicit opt-in.
(() => {
  const id = 'G-S97V2HGG4T';
  const key = 'ns.site.statistics';
  const live = ['nonamesoccer.com', 'www.nonamesoccer.com'].includes(location.hostname);
  let enabled = false;
  try { enabled = localStorage.getItem(key) === 'yes'; } catch {}
  const box = document.getElementById('analytics');
  if (box) {
    box.checked = enabled;
    box.onchange = () => {
      try { localStorage.setItem(key, box.checked ? 'yes' : 'no'); } catch {}
      if (!box.checked && live) {
        window['ga-disable-' + id] = true;
        for (const name of ['_ga', '_ga_' + id.slice(2)]) {
          for (const domain of ['', '; Domain=nonamesoccer.com']) {
            document.cookie = name + '=; Max-Age=0; Path=/' + domain;
          }
        }
      }
      location.reload();
    };
  }
  if (!live || !enabled) return;
  const script = document.createElement('script');
  script.async = true;
  script.src = 'https://www.googletagmanager.com/gtag/js?id=' + id;
  window.dataLayer = window.dataLayer || [];
  function gtag() { window.dataLayer.push(arguments); }
  gtag('js', new Date());
  gtag('config', id, { allow_google_signals: false, allow_ad_personalization_signals: false });
  document.head.appendChild(script);
})();
