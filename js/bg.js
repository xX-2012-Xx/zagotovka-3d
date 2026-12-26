/* Фон сайта: тёмное звёздное небо с медленным мерцанием (без планет и прочих объектов). */
(() => {
  'use strict';

  const canvas = document.getElementById('bg');
  if(!canvas) return;
  const ctx = canvas.getContext('2d');
  if(!ctx) return;

  const reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const animate = !reduce && !document.body.classList.contains('page-app');
  let W = 0, H = 0, dpr = 1;
  let stars = [];
  let raf = 0;

  function buildStars(){
    const count = Math.min(420, Math.max(140, Math.round(W * H / 9800)));
    stars = [];
    for(let i = 0; i < count; i++){
      const bright = Math.random();
      const big = Math.random() < 0.05;
      const r = big ? 1.1 + Math.random() * 1.2 : 0.35 + Math.random() * 0.75;
      const hex = bright < 0.55 ? '220,230,255' : (bright < 0.8 ? '190,176,255' : '152,210,255');
      stars.push({
        x: Math.random() * W,
        y: Math.random() * H,
        r,
        base: big ? 0.58 : 0.16 + Math.random() * 0.42,
        amp: big ? 0.14 : 0.1 + Math.random() * 0.16,
        speed: 0.25 + Math.random() * 0.8,
        phase: Math.random() * Math.PI * 2,
        col: hex,
        big
      });
    }
  }

  function paint(now){
    ctx.clearRect(0, 0, W, H);
    const t = now * 0.001;
    for(const s of stars){
      const a = reduce
        ? s.base
        : Math.max(0.06, Math.min(1, s.base + Math.sin(t * s.speed + s.phase) * s.amp));
      if(s.big){
        const g = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, s.r * 7);
        g.addColorStop(0, `rgba(${s.col},${(a * 0.85).toFixed(3)})`);
        g.addColorStop(0.35, `rgba(${s.col},${(a * 0.24).toFixed(3)})`);
        g.addColorStop(1, `rgba(${s.col},0)`);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r * 7, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = `rgba(${s.col},${a.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  let last = 0;
  function loop(now){
    if(now - last >= 40){
      last = now;
      paint(now);
    }
    raf = window.requestAnimationFrame(loop);
  }

  function resize(){
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = Math.max(1, document.documentElement.clientWidth || window.innerWidth);
    H = Math.max(1, document.documentElement.clientHeight || window.innerHeight);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    canvas.style.width = W + 'px';
    canvas.style.height = H + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    buildStars();
    paint(window.performance ? performance.now() : 0);
  }

  resize();
  window.addEventListener('resize', resize);

  if(animate){
    window.cancelAnimationFrame(raf);
    raf = window.requestAnimationFrame(loop);
  }
})();
