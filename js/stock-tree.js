/* Дерево построения заготовки: сворачивание групп и счётчики элементов. */
(() => {
  'use strict';
  const KEY = 'zagotovka3d-tree-v1';
  let open = {};
  try{
    const raw = localStorage.getItem(KEY);
    if(raw){
      const o = JSON.parse(raw);
      if(o && typeof o === 'object') open = o;
    }
  }catch(_){}

  function save(){
    try{ localStorage.setItem(KEY, JSON.stringify(open)); }catch(_){}
  }
  function apply(root){
    if(!root) return;
    root.querySelectorAll('[data-tree-group]').forEach(g => {
      const key = g.dataset.treeGroup;
      const collapsed = open[key] === false;
      g.classList.toggle('collapsed', collapsed);
      const btn = g.querySelector('[data-tree-toggle]');
      if(btn && btn.dataset.treeToggle === key) btn.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
    });
  }
  function countIn(sel, cardSel){
    const el = document.querySelector(sel);
    return el ? el.querySelectorAll(cardSel).length : 0;
  }
  function updateCounts(){
    const map = {
      holes: countIn('#stockHoles', '.op-card'),
      elements: countIn('#stockElements', '.op-card'),
      side: countIn('#stockSideFeatures', '.op-card'),
      faces: countIn('#stockFaceOps', '.face-mod')
    };
    Object.keys(map).forEach(k => {
      document.querySelectorAll('[data-tree-count="' + k + '"]').forEach(el => { el.textContent = String(map[k]); });
    });
  }
  let bound = false;
  function bind(root){
    root = root || document.getElementById('modelTree');
    if(!root || bound) return;
    bound = true;
    root.addEventListener('click', e => {
      const btn = e.target.closest('[data-tree-toggle]');
      if(!btn || !root.contains(btn)) return;
      const key = btn.dataset.treeToggle;
      open[key] = open[key] === false ? true : false;
      save();
      apply(root);
    });
    try{
      if(!window.MutationObserver) { apply(root); updateCounts(); return; }
      const mo = new window.MutationObserver(() => updateCounts());
      ['stockHoles', 'stockElements', 'stockSideFeatures', 'stockFaceOps'].forEach(id => {
        const el = document.getElementById(id);
        if(el) mo.observe(el, { childList: true });
      });
    }catch(_){}
    apply(root);
    updateCounts();
  }
  window.ZagStockTree = { bind, apply, updateCounts };
})();
