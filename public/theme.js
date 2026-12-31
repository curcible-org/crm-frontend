// The look, set before anything is drawn, so a dark page never flashes white. Light or Dark as chosen on this device, otherwise as the device itself is.
(() => {
  const device = matchMedia('(prefers-color-scheme: dark)');
  const set = () => {
    let to = null; try { to = localStorage.getItem('theme'); } catch { /* storage is shut: follow the device */ }
    if (to !== 'light' && to !== 'dark') to = device.matches ? 'dark' : 'light';
    document.documentElement.dataset.theme = to;
    document.querySelector('meta[name=theme-color]').content = to === 'dark' ? '#221c1d' : '#f9f6f6';
  };
  set(); device.addEventListener('change', set);
  // The app's own file did not arrive: loader.css then says so, in place of dots that never end.
  addEventListener('error', (e) => { if (e.target instanceof HTMLScriptElement) document.documentElement.dataset.off = ''; }, true);
  for (const x of ['theme', 'storage']) addEventListener(x, set); // chosen here (app/theme.tsx), or in another tab
})();
