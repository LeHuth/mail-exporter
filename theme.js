const preferredLight = window.matchMedia('(prefers-color-scheme: light)');
function applyTheme() {
  document.documentElement.dataset.theme = preferredLight.matches ? 'light' : 'dark';
}
applyTheme();
preferredLight.addEventListener('change', applyTheme);
