/* Loaded synchronously in the bundled Android shell and reader only. */
(() => {
  'use strict';
  const key = 'sgeul-device-display-mode-v1';
  const root = document.documentElement;
  const listeners = new Set();
  let mode = 'standard';
  try { if (localStorage.getItem(key) === 'eink') mode = 'eink'; } catch {}
  root.dataset.sgeulDisplay = mode;
  function set(next) {
    if (next !== 'standard' && next !== 'eink') return false;
    if (next === mode) return true;
    mode = next;
    root.dataset.sgeulDisplay = mode;
    try { localStorage.setItem(key, mode); } catch { /* usable for this page */ }
    for (const listener of listeners) listener(mode);
    return true;
  }
  function subscribe(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }
  function mount(container, beforeChange = () => true) {
    const label = document.createElement('label');
    label.className = 'sgeul-display-selector';
    label.textContent = 'Display mode ';
    const select = document.createElement('select');
    select.setAttribute('aria-label', 'Display mode');
    for (const [value, title] of [['standard', 'Standard'], ['eink', 'E-Ink']]) {
      const option = document.createElement('option');
      option.value = value; option.textContent = title; select.append(option);
    }
    const status = document.createElement('span');
    status.setAttribute('role', 'status');
    select.value = mode;
    label.append(select, status); container.append(label);
    select.addEventListener('change', () => {
      if (!beforeChange()) {
        select.value = mode;
        status.textContent = 'Finish the current page operation before changing mode.';
        return;
      }
      status.textContent = '';
      set(select.value);
      select.value = mode;
      try { if (localStorage.getItem(key) !== mode) status.textContent = 'Preference could not be saved on this device.'; }
      catch { status.textContent = 'Preference could not be saved on this device.'; }
    });
    return subscribe(value => { select.value = value; });
  }
  function atmosphere(factory, element) {
    let instance;
    function update() {
      if (mode === 'eink') { instance?.destroy(); instance = undefined; }
      else if (!instance) instance = factory(element);
    }
    const unsubscribe = subscribe(update);
    update();
    return { refresh() { instance?.refresh(); }, destroy() { unsubscribe(); instance?.destroy(); instance = undefined; } };
  }
  window.sgeulDisplay = Object.freeze({ get mode() { return mode; },
    get eink() { return mode === 'eink'; }, set, subscribe, mount, atmosphere,
    effectiveTheme: standard => mode === 'eink' ? 'day' : standard,
    instant: (motion, reduced) => mode === 'eink' || motion === 'instant' || reduced });
})();
