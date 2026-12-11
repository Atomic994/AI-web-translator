(() => {
  const modes = { system: 'system', lavender: 'light', dark: 'dark', sage: 'light', sand: 'light', midnight: 'dark' };
  let palette = 'system';
  try {
    const saved = localStorage.getItem('translator.appearance.guest');
    const legacy = localStorage.getItem('theme-mode');
    if (Object.hasOwn(modes, saved)) palette = saved;
    else if (legacy === 'light') palette = 'lavender';
    else if (legacy === 'dark') palette = 'dark';
  } catch { /* Storage can be disabled. System appearance is safe on every route. */ }
  const root = document.documentElement;
  root.dataset.palette = palette;
  root.classList.toggle('dark', modes[palette] === 'dark'
    || (modes[palette] === 'system' && matchMedia('(prefers-color-scheme: dark)').matches));
})();
