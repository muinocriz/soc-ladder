// Apply the saved preference before the first paint on both mobile pages.
(() => {
  const root = document.documentElement;
  const key = 'soc-ladder-mobile-theme';
  root.dataset.theme = 'dark';
  try {
    if (localStorage.getItem(key) === 'light') root.dataset.theme = 'light';
  } catch {}

  document.addEventListener('DOMContentLoaded', () => {
    const header = document.querySelector('.titlebar');
    const actions = header.querySelector('.title-actions');
    actions.insertAdjacentHTML('beforeend', `
      <button class="theme-switch" id="theme-switch" type="button" aria-label="深色模式" aria-pressed="true" title="切换到浅色模式">
        <span class="theme-icon" aria-hidden="true">
          <svg class="theme-moon" viewBox="0 0 24 24"><path d="M20.9 13.4A9 9 0 0 1 10.6 3.1 9 9 0 1 0 20.9 13.4Z"/></svg>
          <svg class="theme-sun" viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19m0-14-1.4 1.4M6.4 17.6 5 19"/></svg>
        </span>
        <span class="theme-label" aria-hidden="true">
          <span class="dark-label">深色</span><span class="light-label">浅色</span>
        </span>
      </button>
    <a class="gh" href="https://github.com/muinocriz/soc-ladder" target="_blank" rel="noopener" title="在 GitHub 上查看项目" aria-label="在 GitHub 上查看项目">
      <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z"/></svg>
      <span class="repo-label">GitHub</span>
    </a>
    `);
    const button = document.getElementById('theme-switch');
    function sync() {
      const dark = root.dataset.theme === 'dark';
      button.setAttribute('aria-pressed', String(dark));
      button.title = dark ? '切换到浅色模式' : '切换到深色模式';
    }
    sync();
    button.onclick = () => {
      root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
      sync();
      try { localStorage.setItem(key, root.dataset.theme); } catch {}
    };
    new ResizeObserver(() => {
      root.style.setProperty('--header-height', header.offsetHeight + 'px');
    }).observe(header);
  });
})();
