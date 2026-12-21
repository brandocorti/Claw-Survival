(() => { let lateUntil = 0, oldW = 0, oldH = 0;
  const cw = () => document.documentElement.clientWidth, ch = () => document.documentElement.clientHeight;
  setInterval(() => { if (performance.now() > lateUntil) { oldW = cw(); oldH = ch(); } }, 50);
  window.addEventListener('orientationchange', () => { lateUntil = performance.now() + 500; }, true);
  Object.defineProperty(window, 'innerWidth', { configurable: true, get() { return performance.now() < lateUntil ? oldW : cw(); } });
  Object.defineProperty(window, 'innerHeight', { configurable: true, get() { return performance.now() < lateUntil ? oldH : ch(); } });
})();