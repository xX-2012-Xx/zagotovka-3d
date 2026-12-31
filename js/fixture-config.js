/* Окно «Настройка зажима»: размеры и положение тисков и патрона. Прижимы — позже. */
(() => {
  'use strict';
  const M = window.ZagModel;
  const $ = id => document.getElementById(id);
  const D_VISE = { orientation: 'x', gap: 0, jawW: 50, jawL: 155, jawH: 55, platformH: 10, tableX: 700, tableY: 400, offsetX: 50, offsetY: 50, rot: { x: 0, y: 0, z: 0 } };
  const D_CHUCK = { dia: 160, height: 65, jawH: 35, jawW: 22, posX: 350, posY: 200 };
  const SPEC = {
    'vise.jawW': [1, M.MAX_COORD], 'vise.jawL': [1, M.MAX_COORD], 'vise.jawH': [1, M.MAX_COORD], 'vise.platformH': [0, M.MAX_COORD],
    'vise.offsetX': [0, M.MAX_COORD], 'vise.offsetY': [0, M.MAX_COORD],
    'chuck.dia': [20, M.MAX_COORD], 'chuck.height': [1, M.MAX_COORD], 'chuck.jawH': [0, M.MAX_COORD], 'chuck.jawW': [1, M.MAX_COORD],
    'chuck.posX': [0, M.MAX_COORD], 'chuck.posY': [0, M.MAX_COORD]
  };
  let hooks = null;
  let activeTab = 'vise';

  function state(){ return hooks && hooks.getState ? hooks.getState() : null; }
  function ensureVise(s){
    if(!s.fixture) s.fixture = {};
    if(!s.fixture.vise) s.fixture.vise = JSON.parse(JSON.stringify(D_VISE));
    const v = s.fixture.vise;
    Object.keys(D_VISE).forEach(k => { if(v[k] === undefined) v[k] = typeof D_VISE[k] === 'object' ? JSON.parse(JSON.stringify(D_VISE[k])) : D_VISE[k]; });
    return v;
  }
  function ensureChuck(s){
    if(!s.fixture) s.fixture = {};
    if(!s.fixture.chuck) s.fixture.chuck = JSON.parse(JSON.stringify(D_CHUCK));
    const c = s.fixture.chuck;
    Object.keys(D_CHUCK).forEach(k => { if(c[k] === undefined) c[k] = D_CHUCK[k]; });
    return c;
  }
  function target(s, key){
    const parts = key.split('.');
    return { obj: parts[0] === 'vise' ? ensureVise(s) : ensureChuck(s), name: parts[1] };
  }
  function fillFields(){
    const s = state();
    if(!s) return;
    document.querySelectorAll('[data-fk]').forEach(inp => {
      if(document.activeElement === inp) return;
      const t = target(s, inp.dataset.fk);
      inp.value = String(Number(t.obj[t.name]) || 0);
    });
  }
  function setTab(tab, applyType){
    activeTab = tab === 'chuck' ? 'chuck' : 'vise';
    document.querySelectorAll('[data-fdlg-tab]').forEach(b => {
      const on = b.dataset.fdlgTab === activeTab;
      b.classList.toggle('active', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    const pv = $('fixtureDlgVise'), pc = $('fixtureDlgChuck');
    if(pv) pv.classList.toggle('hidden', activeTab !== 'vise');
    if(pc) pc.classList.toggle('hidden', activeTab !== 'chuck');
    const s = state();
    if(applyType && s && s.stock){
      ensureVise(s); ensureChuck(s);
      s.fixture.type = activeTab;
      if(hooks && hooks.onChange) hooks.onChange();
    }
    fillFields();
  }
  function openDialog(){
    const s = state();
    const dlg = $('fixtureDlg');
    if(!s || !dlg) return;
    ensureVise(s); ensureChuck(s);
    const tab = s.fixture && s.fixture.type === 'chuck' ? 'chuck' : 'vise';
    setTab(tab, false);
    dlg.classList.remove('hidden');
    const first = dlg.querySelector('#fixtureDlgVise:not(.hidden) [data-fk], #fixtureDlgChuck:not(.hidden) [data-fk]');
    if(first) first.focus();
  }
  function closeDialog(){
    const dlg = $('fixtureDlg');
    if(dlg) dlg.classList.add('hidden');
  }
  function bind(h){
    hooks = h;
    const dlg = $('fixtureDlg');
    if(!dlg) return;
    const openBtn = $('fixtureDlgOpen');
    if(openBtn) openBtn.addEventListener('click', openDialog);
    const closeBtn = $('fixtureDlgClose'), okBtn = $('fixtureDlgOk');
    if(closeBtn) closeBtn.addEventListener('click', closeDialog);
    if(okBtn) okBtn.addEventListener('click', closeDialog);
    dlg.addEventListener('pointerdown', e => { if(e.target === dlg) closeDialog(); });
    document.addEventListener('keydown', e => { if(e.key === 'Escape' && !dlg.classList.contains('hidden')) closeDialog(); });
    document.querySelectorAll('[data-fdlg-tab]').forEach(b => b.addEventListener('click', () => {
      if(b.disabled) return;
      setTab(b.dataset.fdlgTab, true);
    }));
    document.querySelectorAll('[data-fk]').forEach(inp => {
      const key = inp.dataset.fk;
      const sp = SPEC[key];
      if(!sp) return;
      inp.addEventListener('input', () => {
        const s = state();
        if(!s) return;
        const v = parseFloat(inp.value.replace(',', '.'));
        if(!(isFinite(v) && v >= sp[0] && v <= sp[1])) return;
        const t = target(s, key);
        t.obj[t.name] = v;
        if(hooks && hooks.onChange) hooks.onChange();
      });
      inp.addEventListener('blur', () => {
        const s = state();
        if(!s) return;
        const t = target(s, key);
        inp.value = String(Number(t.obj[t.name]) || 0);
      });
    });
  }

  window.ZagFixtureConfig = { bind, open: openDialog, close: closeDialog };
})();
