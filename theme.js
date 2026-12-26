// Apply the preference before loading the stylesheet or the image engine.
// Keep it independent of the project snapshot and its storage version.
(() => {
  const key = 'puzzle-locator.theme';
  const root = document.documentElement;
  try {
    if (localStorage.getItem(key) === 'blue') root.dataset.theme = 'blue';
  } catch {
    // Storage may be unavailable in a private browsing session.
  }
  document.addEventListener('DOMContentLoaded', () => {
    const button = document.getElementById('appearance');
    function describe() {
      const classic = root.dataset.theme === 'classic';
      button.title = classic ? '经典蓝 · 切换到清爽蓝' : '清爽蓝 · 切换到经典蓝';
      button.setAttribute('aria-label', '换肤，' + button.title);
    }
    describe();
    button.addEventListener('click', () => {
      root.dataset.theme = root.dataset.theme === 'classic' ? 'blue' : 'classic';
      describe();
      try {
        localStorage.setItem(key, root.dataset.theme);
      } catch {
        // Switching still works in memory.
      }
    });
  });
})();
