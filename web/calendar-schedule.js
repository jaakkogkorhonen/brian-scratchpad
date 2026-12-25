((root, factory) => {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.CalendarSchedule = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, () => {
  'use strict';

  function createCalendarSchedule(options) {
    const now = options.now || Date.now;
    const schedule = options.setInterval || setInterval;
    const cancel = options.clearInterval || clearInterval;
    const period = options.periodMs ?? 30_000;
    const refreshAfter = options.refreshAfterMs ?? 5 * 60_000;
    let timer = null;
    let disposed = false;
    let running = false;
    let lastTriggeredAt = 0;

    const due = () => now() - Math.max(Number(options.getLastAttemptAt?.() || 0), lastTriggeredAt) >= refreshAfter;
    const requestRefresh = () => {
      if (disposed || running || !options.isAttached() || !options.isVisible() || !due()) return false;
      running = true;
      lastTriggeredAt = now();
      try {
        Promise.resolve(options.refresh()).catch(() => {}).finally(() => { running = false; });
      } catch (_) {
        running = false;
      }
      return true;
    };
    const tick = () => {
      if (disposed) return;
      if (!options.isAttached()) { dispose(); return; }
      requestRefresh();
    };
    const onVisibilityChange = () => {
      if (disposed) return;
      if (!options.isAttached()) { dispose(); return; }
      requestRefresh();
    };
    const start = () => {
      if (disposed || timer) return;
      if (!options.isAttached()) return;
      timer = schedule(tick, period);
    };
    const dispose = () => {
      if (disposed) return;
      disposed = true;
      if (timer !== null) cancel(timer);
      timer = null;
    };

    return { start, tick, onVisibilityChange, dispose, get disposed() { return disposed; } };
  }

  return { createCalendarSchedule };
});
