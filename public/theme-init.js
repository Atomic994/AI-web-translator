(() => {
  const modes = { classic: 'light', system: 'system', lavender: 'light', dark: 'dark', sage: 'light', sand: 'light', midnight: 'dark' };
  let palette = 'system';
  try {
    if (/^\/(?:login|register|reset-password)\/?$/.test(location.pathname)) {
      const saved = localStorage.getItem('translator.appearance.guest');
      const legacy = localStorage.getItem('theme-mode');
      if (Object.hasOwn(modes, saved)) palette = saved;
      else if (legacy === 'light') palette = 'lavender';
      else if (legacy === 'dark') palette = 'dark';
    } else {
      palette = 'classic';
      const saved = sessionStorage.getItem('translator.appearance.session');
      if (Object.hasOwn(modes, saved)) palette = saved;
    }
  } catch { /* Use the route default when storage is unavailable. */ }
  const root = document.documentElement;
  root.dataset.palette = palette;
  root.classList.toggle('dark', modes[palette] === 'dark'
    || (modes[palette] === 'system' && matchMedia('(prefers-color-scheme: dark)').matches));
})();
