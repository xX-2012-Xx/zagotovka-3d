const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const assert = require('assert');
const { pathToFileURL } = require('url');

const os = require('os');
const edgeCandidates = [process.argv[2], process.env.EDGE_PATH, process.env.CHROME_PATH,
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'].filter(Boolean);
const edgePath = edgeCandidates.find(p => fs.existsSync(p));
if(!edgePath){ console.error('Браузер (Edge/Chrome) не найден: укажите путь 1-м аргументом или EDGE_PATH / CHROME_PATH'); process.exit(1); }
const root = process.argv[3] || path.join(__dirname, '..');
const profile = process.argv[4] || path.join(os.tmpdir(), 'zag-3d-ui-profile');
const port = 9342;
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  fs.rmSync(profile, { recursive: true, force: true });
  const browserArgs = [
    '--headless=new', '--disable-gpu', '--hide-scrollbars',
    '--remote-debugging-port=' + port,
    '--user-data-dir=' + profile,
    '--window-size=1500,980'
  ];
  if(process.platform === 'linux') browserArgs.push('--no-sandbox', '--disable-dev-shm-usage');
  browserArgs.push('about:blank');
  const proc = spawn(edgePath, browserArgs, { stdio: ['ignore', 'ignore', 'pipe'] });

  let stderr = '';
  proc.stderr.on('data', d => { stderr += String(d); });

  let target = null;
  for (let i = 0; i < 60; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
      target = list.find(t => t.type === 'page');
      if (target) break;
    } catch (_) {}
    await sleep(200);
  }
  if (!target) { console.error('No CDP target', stderr.slice(0, 2000)); proc.kill(); process.exit(1); }

  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });

  let nextId = 1;
  const pending = new Map();
  const exceptions = [];
  ws.onmessage = ev => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(msg.error.message)); else resolve(msg.result);
    } else if (msg.method === 'Runtime.exceptionThrown') {
      exceptions.push(msg.params.exceptionDetails.text + ' ' + (msg.params.exceptionDetails.exception && msg.params.exceptionDetails.exception.description || ''));
    }
  };
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = nextId++;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
  const evaluate = async expression => {
    const res = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (res.exceptionDetails) throw new Error('JS: ' + (res.exceptionDetails.exception && res.exceptionDetails.exception.description || res.exceptionDetails.text));
    return res.result.value;
  };

  await send('Runtime.enable');
  await send('Page.enable');
  await send('Page.navigate', { url: pathToFileURL(path.join(root, 'app.html')).href });
  for (let i = 0; i < 50; i++) {
    const ready = await evaluate('document.readyState === "complete" && !!document.querySelector("#ops")');
    if (ready) break;
    await sleep(150);
  }
  await sleep(500);
  if(await evaluate('!document.getElementById("projectStart").classList.contains("hidden")')){
    await evaluate('document.getElementById("newProject").click()');
    await sleep(180);
    await evaluate(`(() => { const b = document.querySelector('#projectOverview [data-po="stock-edit"]'); if(b) b.click(); })()`);
    await sleep(220);
  }

  let passed = 0;
  const test = async (name, fn) => {
    try { await fn(); passed++; console.log('PASS', name); }
    catch (e) { console.log('FAIL', name, '::', e.message); process.exitCode = 1; }
  };
  const cards = () => evaluate('document.querySelectorAll("#ops .op-card").length');
  const shCards = () => evaluate('document.querySelectorAll("#stockHoles .op-card").length');
  const summary = () => evaluate('document.getElementById("summary").textContent');
  const warn = () => evaluate('document.getElementById("warn").textContent');
  const warnHidden = () => evaluate('document.getElementById("warn").classList.contains("hidden")');
  const hidden = sel => evaluate(`document.querySelector(${JSON.stringify(sel)}).classList.contains("hidden")`);
  const text = sel => evaluate(`document.querySelector(${JSON.stringify(sel)}).textContent`);
  const setVal = (id, value, evt = 'input') => evaluate(`(() => { const el = document.getElementById(${JSON.stringify(id)}); el.value = ${JSON.stringify(String(value))}; el.dispatchEvent(new Event(${JSON.stringify(evt)}, { bubbles:true })); return el.value; })()`);
  const setCheck = (id, checked) => evaluate(`(() => { const el = document.getElementById(${JSON.stringify(id)}); el.checked = ${checked ? 'true' : 'false'}; el.dispatchEvent(new Event('change', { bubbles:true })); return el.checked; })()`);
  const click = sel => evaluate(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if(!el) throw new Error(${JSON.stringify('Нет элемента: ' + sel)}); el.click(); })()`);
  const enterProject = async () => {
    const onStart = await evaluate('!document.getElementById("projectStart").classList.contains("hidden")');
    if(!onStart) return;
    const opened = await evaluate(`(() => { const b = document.querySelector('#projectList [data-project-open]'); if(!b) return false; b.click(); return true; })()`);
    if(!opened) await evaluate('document.getElementById("newProject").click()');
    await sleep(220);
    await evaluate(`(() => { const b = document.querySelector('#projectOverview [data-po="stock-edit"]'); if(b && !document.getElementById('projectOverview').classList.contains('hidden')) b.click(); })()`);
    await sleep(220);
  };
  const opSet = (i, k, value) => evaluate(`(() => {
    const card = document.querySelectorAll('#ops .op-card')[${i}];
    const el = card.querySelector('[data-k="${k}"]');
    if(!el) return 'NO_EL';
    if(${JSON.stringify(k)} === 'toolId' && ![...el.options].some(o => o.value === ${JSON.stringify(String(value))})){
      const o = document.createElement('option'); o.value = ${JSON.stringify(String(value))}; o.dataset.magkey = ''; el.appendChild(o);
    }
    if(el.type === 'checkbox'){ el.checked = ${value ? 'true' : 'false'}; el.dispatchEvent(new Event('change', { bubbles:true })); }
    else if(el.tagName === 'SELECT'){ el.value = ${JSON.stringify(String(value))}; el.dispatchEvent(new Event('change', { bubbles:true })); }
    else { el.value = ${JSON.stringify(String(value))}; el.dispatchEvent(new Event('input', { bubbles:true })); }
    return el.value;
  })()`);
  const shSet = (j, k, value) => evaluate(`(() => {
    const card = document.querySelectorAll('#stockHoles .op-card')[${j}];
    const el = card.querySelector('[data-k="${k}"]');
    if(!el) return 'NO_EL';
    if(el.type === 'checkbox'){ el.checked = ${value ? 'true' : 'false'}; el.dispatchEvent(new Event('change', { bubbles:true })); }
    else { el.value = ${JSON.stringify(String(value))}; el.dispatchEvent(new Event('input', { bubbles:true })); }
    return el.value;
  })()`);
  const canvasInk = id => evaluate(`(() => {
    const c = document.getElementById('${id}');
    const data = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let n = 0;
    for(let i = 3; i < data.length; i += 4 * 53) if(data[i] > 0) n++;
    return n;
  })()`);
  const elSet = (i, k, value) => evaluate(`(() => {
    const card = document.querySelectorAll('#stockElements .op-card')[${i}];
    if(!card) return 'NO_CARD';
    const el = card.querySelector('[data-k="${k}"]');
    if(!el) return 'NO_EL';
    if(el.type === 'checkbox'){ el.checked = ${value ? 'true' : 'false'}; el.dispatchEvent(new Event('change', { bubbles:true })); }
    else if(el.tagName === 'SELECT'){ el.value = ${JSON.stringify(String(value))}; el.dispatchEvent(new Event('change', { bubbles:true })); }
    else { el.value = ${JSON.stringify(String(value))}; el.dispatchEvent(new Event('input', { bubbles:true })); }
    return el.value;
  })()`);
  const elCards = () => evaluate('document.querySelectorAll("#stockElements .op-card").length');
  const menuTitle = () => evaluate('(() => { const t = document.querySelector("#faceMenu .fm-title"); return t ? t.textContent : null; })()');
  const menuText = () => evaluate('document.getElementById("faceMenu").innerText');
  const menuClick = label => evaluate(`(() => {
    const b = [...document.querySelectorAll('#faceMenu .fm-item')].find(x => x.innerText.includes(${JSON.stringify(label)}));
    if(!b) return null;
    if(b.disabled) return 'DISABLED';
    b.click();
    return 'OK';
  })()`);
  const dblAt = (id, dx, dy) => evaluate(`(() => {
    const c = document.getElementById(${JSON.stringify(id)});
    const r = c.getBoundingClientRect();
    c.dispatchEvent(new MouseEvent('dblclick', { bubbles:true, clientX: r.left + r.width / 2 + ${dx}, clientY: r.top + r.height / 2 + ${dy} }));
  })()`);
  const sketchClick = async (wx, wy) => {
    const pos = await evaluate(`(() => {
      const c = document.getElementById('ctop');
      const r = c.getBoundingClientRect();
      const scale = Math.max(0.8, Math.min(r.width, r.height) / 220);
      return { x: r.left + r.width / 2 + ${wx} * scale, y: r.top + r.height / 2 - ${wy} * scale };
    })()`);
    await send('Input.dispatchMouseEvent', { type:'mouseMoved', x: pos.x, y: pos.y, button:'none' });
    await send('Input.dispatchMouseEvent', { type:'mousePressed', x: pos.x, y: pos.y, button:'left', clickCount: 1 });
    await send('Input.dispatchMouseEvent', { type:'mouseReleased', x: pos.x, y: pos.y, button:'left', clickCount: 1 });
    await sleep(40);
  };
  const appUrl = pathToFileURL(path.join(root, 'app.html')).href;
  const toolsUrl = pathToFileURL(path.join(root, 'tools.html')).href;
  const waitReady = async sel => {
    for(let i = 0; i < 80; i++){
      try{
        const ok = await evaluate(`document.readyState === "complete" && !!document.querySelector(${JSON.stringify(sel)})`);
        if(ok) return true;
      }catch(_){}
      await sleep(100);
    }
    return false;
  };
  const clearMag = () => evaluate(`(() => { const k = 'zagotovka3d-v4'; const s = JSON.parse(localStorage.getItem(k)); s.magazine = Array(24).fill(null); localStorage.setItem(k, JSON.stringify(s)); })()`);
  const gotoApp = async () => { await send('Page.navigate', { url: appUrl }); await waitReady('#ops'); await sleep(400); await enterProject(); };
  const gotoTools = async () => { await send('Page.navigate', { url: toolsUrl }); await waitReady('#magDrum'); await sleep(400); };
  /* мини-окно магазина: добавить новый инструмент в выбранную пустую ячейку / изменить параметры занятой */
  const addMagTool = async (group, subtype, fields) => {
    await click('#magAddTool'); await sleep(90);
    assert.strictEqual(await hidden('#magDialog'), false, 'мини-окно добавления открыто');
    await evaluate(`document.querySelector('#magDlgBody [data-dlg-group="${group}"]').click()`); await sleep(60);
    await evaluate(`document.querySelector('#magDlgBody [data-dlg-sub="${subtype}"]').click()`); await sleep(60);
    for(const [k, v] of Object.entries(fields || {})) await setVal('dlg_' + k, v, 'input');
    await click('[data-dlg-save]'); await sleep(160);
  };
  const editMagTool = async (fields) => {
    await click('#magEditTool'); await sleep(90);
    assert.strictEqual(await hidden('#magDialog'), false, 'мини-окно изменения открыто');
    for(const [k, v] of Object.entries(fields || {})) await setVal('dlg_' + k, v, 'input');
    await click('[data-dlg-save]'); await sleep(160);
  };

  await test('пустой старт: нет заготовки и координат, видны только варианты создания', async () => {
    assert.strictEqual(await hidden('#empty3d'), false);
    assert.strictEqual(await hidden('#empty2d'), false);
    assert.strictEqual(await hidden('#startHint'), false);
    assert.strictEqual(await hidden('#cardCoords'), true);
    assert.strictEqual(await hidden('#cardOps'), true);
    assert.strictEqual(await hidden('#cardTools'), true);
    assert.strictEqual(await hidden('#cardSummary'), true);
    assert.strictEqual(await hidden('#cardStock'), false);
    assert.strictEqual(await text('#stockSum'), 'не создана');
    assert.strictEqual(await evaluate('[...document.querySelectorAll(".shape-tiles .tile")].every(b => b.getAttribute("aria-pressed") === "false")'), true);
    assert.strictEqual(await evaluate('document.getElementById("clear").disabled'), true);
    assert.strictEqual(await hidden('#viewBtn'), true);
    assert.strictEqual(await hidden('#emptyBadge'), false);
    assert.strictEqual(await canvasInk('c3d'), 0);
    assert.strictEqual(await canvasInk('ctop'), 0);
    assert((await evaluate('document.getElementById("empty3d").textContent')).includes('не создана'));
  });

  await test('создание примитивов: брусок → цилиндр → шестигранник, поля и нули', async () => {
    await click('.shape-tiles .tile[data-shape="box"]');
    assert.strictEqual(await hidden('#boxFields'), false);
    assert.strictEqual(await hidden('#startHint'), true);
    assert.strictEqual(await hidden('#cardCoords'), false);
    assert.strictEqual(await hidden('#cardOps'), false);
    assert.strictEqual(await hidden('#cardTools'), false);
    assert.strictEqual(await hidden('#cardSummary'), false);
    assert.strictEqual(await hidden('#empty3d'), true);
    assert.strictEqual(await hidden('#viewBtn'), false);
    assert.strictEqual(await text('#stockSum'), 'Брусок 100×60×12, R6');
    assert.strictEqual(await evaluate('document.getElementById("clear").disabled'), false);
    assert((await summary()).includes('Заготовка: 100 × 60 × 12 мм (прямоугольник, R6)'));
    assert((await summary()).includes('Готовые отверстия в заготовке: нет'));
    assert((await canvasInk('c3d')) > 20);
    assert((await canvasInk('ctop')) > 20);
    assert.strictEqual(await cards(), 0);

    await click('.shape-tiles .tile[data-shape="cyl"]');
    assert.strictEqual(await hidden('#cylFields'), false);
    assert.strictEqual(await text('#stockSum'), 'Цилиндр Ø60×40');
    assert.strictEqual(await evaluate('[...document.getElementById("oxy").options].map(o => o.value).join(",")'), 'center,edge');
    assert.strictEqual(await evaluate('document.getElementById("oxy").value'), 'center');
    await setVal('sdia', '80');
    await setVal('shz', '20');
    await setVal('oxy', 'edge', 'change');
    let s = await summary();
    assert(s.includes('цилиндр Ø80 × H20'));
    assert(s.includes('X 0…80 | Y -40…40'));

    await click('.shape-tiles .tile[data-shape="hex"]');
    assert.strictEqual(await hidden('#hexFields'), false);
    assert.strictEqual(await evaluate('[...document.getElementById("oxy").options].map(o => o.value).join(",")'), 'center,flat');
    assert.strictEqual(await evaluate('document.getElementById("oxy").value'), 'center');
    await setVal('ss', '40');
    await setVal('shzHex', '30');
    await setVal('oxy', 'flat', 'change');
    s = await summary();
    assert(s.includes('шестигранник S40 (под ключ) × H30'));
    assert(s.includes('нижняя грань (Y=0), X по центру'));
    assert.strictEqual(await text('#stockSum'), 'Шестигранник S40×30');
    assert((await canvasInk('c3d')) > 20);
    assert((await canvasInk('ctop')) > 20);
  });

  await test('«Удалить заготовку» возвращает пустой старт', async () => {
    await click('#removeStock');
    assert.strictEqual(await hidden('#empty3d'), false);
    assert.strictEqual(await hidden('#cardCoords'), true);
    assert.strictEqual(await hidden('#cardSummary'), true);
    assert.strictEqual(await text('#stockSum'), 'не создана');
    assert.strictEqual(await evaluate('document.getElementById("clear").disabled'), true);
    assert.strictEqual(await hidden('#removeStockWrap'), true);
  });

  await test('эскиз → вытяжка: рисование контура, создание, редактирование', async () => {
    await click('.shape-tiles .tile[data-shape="prism"]');
    assert.strictEqual(await hidden('#sketchPanel'), false);
    assert.strictEqual(await hidden('#stockNormal'), true);
    assert.strictEqual(await hidden('#sketchBadge'), false);
    assert.strictEqual(await hidden('#viewBtn'), true);
    assert.strictEqual(await hidden('#emptyBadge'), true);
    assert.strictEqual(await hidden('#empty2d'), true);
    assert.strictEqual(await hidden('#empty3d'), false);
    assert((await evaluate('document.getElementById("empty3d").textContent')).includes('Режим эскиза'));
    assert((await text('#viewHint2d')).includes('Клик'));
    assert.strictEqual(await evaluate('document.getElementById("sketchCreate").disabled'), true);

    await sketchClick(0, 0);
    assert.strictEqual(await hidden('#sketchMsg'), false);
    assert((await text('#sketchMsg')).includes('Точек пока 1'));
    await sketchClick(60, 0);
    await sketchClick(60, 20);
    assert.strictEqual(await evaluate('document.getElementById("sketchCreate").disabled'), false);
    assert.strictEqual(await hidden('#sketchMsg'), true);
    await sketchClick(30, 20);
    await sketchClick(30, 40);
    await sketchClick(0, 40);
    await setVal('sketchH', '15');
    await click('#sketchCreate');

    assert.strictEqual(await hidden('#sketchPanel'), true);
    assert.strictEqual(await hidden('#stockNormal'), false);
    assert.strictEqual(await hidden('#prismFields'), false);
    assert.strictEqual(await hidden('#empty3d'), true);
    assert.strictEqual(await hidden('#viewBtn'), false);
    assert.strictEqual(await evaluate('document.getElementById("prismH").value'), '15');
    assert.strictEqual(await evaluate('document.getElementById("prismPts").value'), '6');
    let s = await summary();
    assert(s.includes('Заготовка: вытяжка по эскизу (6 точек) × H15 мм'), s.slice(0, 160));
    assert.strictEqual(await text('#stockSum'), 'Вытяжка · H15 · 6 точек');
    assert.strictEqual(await evaluate('[...document.getElementById("oxy").options].map(o => o.value).join(",")'), 'sketch,bl,br,tl,tr,center');
    assert.strictEqual(await evaluate('document.getElementById("oxy").value'), 'sketch');
    assert.strictEqual(await evaluate('[...document.getElementById("oz").options].map(o => o.value).join(",")'), 'top,bottom');
    assert((await canvasInk('c3d')) > 20);
    assert((await canvasInk('ctop')) > 20);

    await setVal('oxy', 'center', 'change');
    s = await summary();
    assert(s.includes('X -30…30 | Y -20…20'), 'габарит после центра: ' + s.split('\n')[3]);
    await setVal('oxy', 'sketch', 'change');

    // изменение высоты
    await setVal('prismH', '20');
    s = await summary();
    assert(s.includes('вытяжка по эскизу (6 точек) × H20 мм'));
    assert(s.includes('Z -20…0'));

    // перерисовать и отменить — заготовка не портится
    await click('#redrawPrism');
    assert.strictEqual(await hidden('#sketchPanel'), false);
    assert.strictEqual(await evaluate('document.getElementById("sketchCreate").disabled'), false);
    await click('#sketchCancel');
    assert.strictEqual(await hidden('#sketchPanel'), true);
    assert.strictEqual(await evaluate('document.getElementById("prismPts").value'), '6');
    assert((await summary()).includes('вытяжка по эскизу (6 точек) × H20 мм'));
    // виды
    for(const label of ['Вид спереди', 'Вид слева', 'Вид сверху']){
      await click('#viewBtn');
      assert.strictEqual(await text('#viewBtnLabel'), label);
      assert((await canvasInk('ctop')) > 20, 'пустой вид ' + label);
    }
  });

  await test('эскиз: прямоугольник, таблица точек, перетаскивание, круг, масштаб', async () => {
    await click('#removeStock');
    await click('.shape-tiles .tile[data-shape="prism"]');
    // инструмент «Прямоугольник»: два клика
    await setVal('sketchTool', 'rect', 'change');
    await sketchClick(0, 0);
    assert.strictEqual(await evaluate('document.getElementById("sketchCreate").disabled'), true);
    assert((await text('#sketchMsg')).includes('Завершите фигуру'), 'нет подсказки про второй клик: ' + await text('#sketchMsg'));
    await sketchClick(80, 40);
    assert.strictEqual(await evaluate('document.getElementById("sketchTool").value'), 'poly');
    assert.strictEqual(await text('#sketchPtsCount'), '4');
    let rows = await evaluate(`[...document.querySelectorAll('#sketchPoints .pt-row')].map(r => [r.querySelector('[data-px="x"]').value, r.querySelector('[data-px="y"]').value].join(','))`);
    assert.deepStrictEqual(rows, ['0,0', '80,0', '80,40', '0,40']);
    assert.strictEqual(await evaluate('document.getElementById("sketchCreate").disabled'), false);

    // правка координаты точки в таблице
    const edited = await evaluate(`(() => {
      const row = document.querySelectorAll('#sketchPoints .pt-row')[2];
      const inp = row.querySelector('[data-px="x"]');
      inp.focus();
      inp.value = '70'; inp.dispatchEvent(new Event('input', { bubbles:true }));
      return inp.value;
    })()`);
    assert.strictEqual(edited, '70');
    assert.strictEqual(await evaluate('document.getElementById("sketchCreate").disabled'), false);

    // перетаскивание точки 4 (0,40) → (10,45)
    const drag = await evaluate(`(() => {
      const c = document.getElementById('ctop'); const r = c.getBoundingClientRect();
      const scale = Math.max(0.8, Math.min(r.width, r.height) / 220);
      const p = (x, y) => ({ x: r.left + r.width / 2 + x * scale, y: r.top + r.height / 2 - y * scale });
      return { from: p(0, 40), to: p(10, 45) };
    })()`);
    await send('Input.dispatchMouseEvent', { type:'mouseMoved', x: drag.from.x, y: drag.from.y, button:'none' });
    await send('Input.dispatchMouseEvent', { type:'mousePressed', x: drag.from.x, y: drag.from.y, button:'left', clickCount: 1 });
    await send('Input.dispatchMouseEvent', { type:'mouseMoved', x: drag.to.x, y: drag.to.y, button:'left', buttons: 1 });
    await send('Input.dispatchMouseEvent', { type:'mouseReleased', x: drag.to.x, y: drag.to.y, button:'left', clickCount: 1 });
    await sleep(80);
    rows = await evaluate(`[...document.querySelectorAll('#sketchPoints .pt-row')].map(r => [r.querySelector('[data-px="x"]').value, r.querySelector('[data-px="y"]').value].join(','))`);
    assert.deepStrictEqual(rows, ['0,0', '80,0', '70,40', '10,45'], 'после перетаскивания: ' + rows.join(' | '));

    // масштаб: кнопки, колесо и «вписать»
    await click('#sketchZoomIn');
    await click('#sketchZoomOut');
    const center = await evaluate(`(() => { const r = document.getElementById('ctop').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
    await send('Input.dispatchMouseEvent', { type:'mouseWheel', x: center.x, y: center.y, deltaX: 0, deltaY: -240 });
    await sleep(60);
    await click('#sketchZoomFit');
    await sleep(60);
    assert((await canvasInk('ctop')) > 20, 'после масштабирования эскиз не виден');
    assert.strictEqual(await text('#sketchPtsCount'), '4');

    // инструмент «Круг»: центр + радиус
    await setVal('sketchTool', 'circle', 'change');
    await sketchClick(40, 20);
    assert((await text('#sketchMsg')).includes('Завершите фигуру'));
    await sketchClick(60, 20);
    assert.strictEqual(await evaluate('document.getElementById("sketchTool").value'), 'poly');
    assert.strictEqual(await text('#sketchPtsCount'), '48');
    // после «вписать» центр вида сместился — клики выше всё равно сработали, т.к. экран пересчитан по новой проекции
    assert.strictEqual(await evaluate('document.getElementById("sketchCreate").disabled'), false);
    await click('#sketchCancel');
    assert.strictEqual(await hidden('#empty2d'), false);
  });

  await test('эскиз → вращение: проверка стороны оси, создание тела вращения', async () => {
    await click('#removeStock');
    await click('.shape-tiles .tile[data-shape="revolve"]');
    assert.strictEqual(await hidden('#sketchRevolveOpts'), false);
    assert.strictEqual(await hidden('#sketchPrismOpts'), true);
    assert.strictEqual(await text('#sketchTitle'), 'Эскиз → вращение');
    assert.strictEqual(await evaluate('document.getElementById("sketchAxis").value'), 'x');

    // контур не с той стороны оси X
    await sketchClick(0, -10);
    await sketchClick(20, -10);
    await sketchClick(20, 10);
    assert.strictEqual(await evaluate('document.getElementById("sketchCreate").disabled'), true);
    assert((await text('#sketchMsg')).includes('выше оси'), 'нет предупреждения про сторону оси: ' + await text('#sketchMsg'));
    // убрать 3 точки
    for(let k = 0; k < 3; k++) await click('#sketchUndo');
    assert.strictEqual(await hidden('#sketchMsg'), true);
    assert.strictEqual(await evaluate('document.getElementById("sketchUndo").disabled'), true);

    // корректный профиль ступенчатого вала
    for(const p of [[0,0],[60,0],[60,12],[30,12],[30,20],[0,20]]) await sketchClick(p[0], p[1]);
    assert.strictEqual(await evaluate('document.getElementById("sketchCreate").disabled'), false);
    await click('#sketchCreate');

    assert.strictEqual(await hidden('#sketchPanel'), true);
    assert.strictEqual(await hidden('#revolveFields'), false);
    let s = await summary();
    assert(s.includes('Заготовка: вращение по эскизу вокруг оси X (6 точек), R20 мм, Z ±20 мм'), s.slice(0, 160));
    assert(s.includes('Z=0 на оси вращения'));
    assert.strictEqual(await text('#stockSum'), 'Вращение (X) · R20');
    assert.strictEqual(await evaluate('document.getElementById("revolveAxis").value'), 'X');
    assert.strictEqual(await evaluate('document.getElementById("revolveR").value'), '20');
    assert.strictEqual(await evaluate('[...document.getElementById("oxy").options].map(o => o.value).join(",")'), 'sketch,center');
    assert.strictEqual(await evaluate('[...document.getElementById("oz").options].map(o => o.value).join(",")'), 'axis');
    assert.strictEqual(await evaluate('document.getElementById("oz").value'), 'axis');
    assert((await canvasInk('c3d')) > 20, '3D вращения пустой');
    assert((await canvasInk('ctop')) > 20, 'вид сверху вращения пустой');
    for(const label of ['Вид спереди', 'Вид слева', 'Вид сверху']){
      await click('#viewBtn');
      assert.strictEqual(await text('#viewBtnLabel'), label);
      assert((await canvasInk('ctop')) > 20, 'пустой вид вращения ' + label);
    }
  });

  await test('эскиз: размеры и связи (КОМПАС-стиль)', async () => {
    await click('#preset'); await click('#clear');
    await click('#projectSteps button[data-step="stock"]');
    await click('.shape-tiles .tile[data-shape="prism"]'); await sleep(120);
    await setVal('sketchTool', 'rect', 'change');
    await sketchClick(0, 0); await sketchClick(80, 40); await sleep(100);
    assert.strictEqual(await evaluate('document.querySelectorAll("#sketchPoints .pt-row").length'), 4);
    await click('#skDimTool'); await sleep(60);
    assert.strictEqual(await evaluate('document.getElementById("skDimTool").classList.contains("active")'), true);
    /* тянем вниз от нижней линии (мир 40;0) — горизонтальный размер 80 */
    const drag = await evaluate(`(() => {
      const c = document.getElementById('ctop'); const r = c.getBoundingClientRect();
      const scale = Math.max(0.8, Math.min(r.width, r.height) / 220);
      return { x: r.left + r.width / 2 + 40 * scale, y: r.top + r.height / 2, dy: 34 };
    })()`);
    await send('Input.dispatchMouseEvent', { type:'mouseMoved', x: drag.x, y: drag.y, button:'none' });
    await send('Input.dispatchMouseEvent', { type:'mousePressed', x: drag.x, y: drag.y, button:'left', clickCount:1 });
    await send('Input.dispatchMouseEvent', { type:'mouseMoved', x: drag.x, y: drag.y + drag.dy, button:'left', buttons:1 });
    await send('Input.dispatchMouseEvent', { type:'mouseReleased', x: drag.x, y: drag.y + drag.dy, button:'left', clickCount:1 });
    await sleep(120);
    assert((await text('#skDimList')).includes('Гориз. размер'), await text('#skDimList'));
    assert.strictEqual(await evaluate('document.querySelector("#skDimList .sk-dim-val").value'), '80');
    assert((await text('#skDefined')).includes('Недостаточно связей'), await text('#skDefined'));
    /* применяем размер 100 — точка 2 сдвигается по X */
    await evaluate(`(() => { const el = document.querySelector('#skDimList .sk-dim-val'); el.value = '100'; el.dispatchEvent(new Event('input', { bubbles: true })); })()`);
    await sleep(100);
    const xs = await evaluate('[...document.querySelectorAll("#sketchPoints .pt-row input[data-px=x]")].map(i => i.value)');
    assert.strictEqual(xs[1], '100', 'горизонтальный размер должен менять X: ' + xs.join(','));
    /* связь «вертикально» для левой линии: клик по линии, затем кнопка */
    await sketchClick(0, 20); await sleep(60);
    await click('#skConsV'); await sleep(80);
    assert((await text('#skDimList')).includes('Вертикально'), await text('#skDimList'));
    /* угол между нижней и левой линиями: два клика без перетаскивания */
    await sketchClick(40, 0); await sleep(60);
    await sketchClick(0, 20); await sleep(80);
    assert((await text('#skDimList')).includes('Угол'), await text('#skDimList'));
    /* очистка связей и размеров */
    await click('#skClearCons'); await sleep(80);
    assert.strictEqual(await evaluate('document.querySelectorAll("#skDimList .sk-dim-row").length'), 0);
    assert((await text('#skDefined')).includes('0 из 8'), await text('#skDefined'));
    await click('#sketchCancel'); await sleep(80);
    await click('#preset');
  });

  await test('Пример и Очистить: заготовка и готовые отверстия остаются', async () => {
    await click('#preset');
    assert.strictEqual(await cards(), 5);
    assert.strictEqual(await shCards(), 1);
    assert(await warnHidden(), 'неожиданные предупреждения: ' + await warn());
    let s = await summary();
    assert(s.includes('Заготовка: 100 × 60 × 12'));
    assert(s.includes('Г1. X 50  Y 30  Ø20  сквозное'));
    assert(s.includes('Обработка:'));
    assert.strictEqual(await text('#stockSum'), 'Брусок 100×60×12, R6');
    assert.strictEqual(await text('#opsSum'), 'операций: 5');

    await click('.shape-tiles .tile[data-shape="cyl"]');
    await setVal('sdia', '77');
    await setVal('shz', '25');
    await setVal('wcs', 'G56', 'change');
    await click('#clear');
    assert.strictEqual(await cards(), 0);
    assert.strictEqual(await shCards(), 1, 'готовое отверстие заготовки должно остаться');
    s = await summary();
    assert(s.includes('цилиндр Ø77 × H25'), s);
    assert(s.includes('Система координат: G56'));
    assert(s.includes('Готовые отверстия в заготовке (уже есть):'));
    assert(s.includes('Операции: нет'));
    assert.strictEqual(await text('#opsSum'), 'операций: 0');
    await click('#preset');
    assert.strictEqual(await cards(), 5);
    assert(await warnHidden());
  });

  await test('готовые отверстия: добавить, изменить, пересечения с обработкой', async () => {
    await click('#preset');
    await click('#addStockHole');
    assert.strictEqual(await shCards(), 2);
    assert((await warn()).includes('Готовые отверстия Г1 и Г2 пересекаются'));
    await shSet(1, 'x', '30');
    await shSet(1, 'd', '10');
    assert(await warnHidden(), 'после разнесения отверстий остались предупреждения: ' + await warn());
    assert((await summary()).includes('Г2. X 30  Y 30  Ø10  сквозное'));

    await click('#addHole');
    assert.strictEqual(await cards(), 6);
    const w = await warn();
    assert(w.includes('Операция 6:') && w.includes('уже есть в готовом отверстии Г1'), 'нет предупреждения о готовом отверстии: ' + w);
    assert.strictEqual(await evaluate('document.querySelectorAll("#ops .op-card")[5].classList.contains("bad")'), true);
    await opSet(5, 'x', '70');
    await opSet(5, 'y', '45');
    assert(await warnHidden(), 'после переноса операции остались предупреждения: ' + await warn());
    await click('#preset');
  });

  await test('сверление и «свой инструмент»; карман и проверки', async () => {
    await click('#preset');
    await click('#addHole');
    await opSet(5, 'x', '70');
    await opSet(5, 'y', '45');
    assert(await warnHidden(), 'лишние предупреждения: ' + await warn());
    let s = await summary();
    assert(s.includes('6. Сверление: X 70  Y 45'));
    assert.strictEqual(await opSet(5, 'toolId', 'custom'), 'custom');
    await opSet(5, 'toolD', '5');
    assert((await warn()).includes('не совпадает'));
    await opSet(5, 'd', '5');
    assert(await warnHidden(), 'после синхронизации Ø предупреждение осталось: ' + await warn());
    assert((await summary()).includes('Свой инструмент Ø5'));

    await click('#preset');
    await opSet(4, 'toolId', 'mill-10');
    assert((await warn()).includes('меньше радиуса фрезы'));
    await opSet(4, 'r', '5');
    assert(await warnHidden());
    await opSet(4, 'depth', '50');
    assert((await warn()).includes('больше высоты заготовки'));
    await opSet(4, 'depth', '4');
    assert(await warnHidden());
    await click('#preset');
  });

  await test('невалидный ввод не расходится с моделью (blur восстанавливает)', async () => {
    await click('#preset');
    const r = await evaluate(`(() => {
      const card = document.querySelectorAll('#ops .op-card')[4];
      const el = card.querySelector('[data-k="w"]');
      el.value = '0'; el.dispatchEvent(new Event('input', { bubbles:true }));
      const midField = el.value;
      const midSummary = document.getElementById('summary').textContent.includes('30×12');
      el.dispatchEvent(new Event('blur'));
      return { midField, midSummary, after: el.value };
    })()`);
    assert.strictEqual(r.midField, '0');
    assert.strictEqual(r.midSummary, true);
    assert.strictEqual(r.after, '30');

    const s = await evaluate(`(() => {
      const el = document.getElementById('sx');
      el.value = '1e20'; el.dispatchEvent(new Event('input', { bubbles:true }));
      el.dispatchEvent(new Event('blur'));
      return { after: el.value, summary: document.getElementById('summary').textContent };
    })()`);
    assert.strictEqual(s.after, '100');
    assert(s.summary.includes('Заготовка: 100 × 60 × 12'));

    const r3 = await evaluate(`(() => {
      const card = document.querySelectorAll('#stockHoles .op-card')[0];
      const el = card.querySelector('[data-k="x"]');
      el.value = '1e20'; el.dispatchEvent(new Event('input', { bubbles:true }));
      el.dispatchEvent(new Event('blur'));
      return el.value;
    })()`);
    assert.strictEqual(r3, '50');
  });

  await test('аккордеоны «Заготовка» и «Обработка» сворачиваются и разворачиваются', async () => {
    await click('#preset');
    await click('#cardStock .acc-head');
    assert.strictEqual(await evaluate('document.getElementById("cardStock").classList.contains("open")'), false);
    assert.strictEqual(await evaluate('document.getElementById("stockBody").offsetHeight'), 0);
    await click('#cardStock .acc-head');
    assert.strictEqual(await evaluate('document.getElementById("cardStock").classList.contains("open")'), true);
    assert(await evaluate('document.getElementById("stockBody").offsetHeight') > 0);
    await click('#projectSteps button[data-step="machining"]');
    await click('#cardOps .acc-head');
    assert.strictEqual(await evaluate('document.getElementById("cardOps").classList.contains("open")'), false);
    assert.strictEqual(await evaluate('document.getElementById("opsBody").offsetHeight'), 0);
    await click('#cardOps .acc-head');
    assert.strictEqual(await evaluate('document.getElementById("cardOps").classList.contains("open")'), true);
    assert(await evaluate('document.getElementById("opsBody").offsetHeight') > 0);
    assert.strictEqual(await cards(), 5);
    await click('#projectSteps button[data-step="stock"]');
  });

  await test('подсказки на виде сверху: операция, карман, готовое отверстие', async () => {
    await click('#preset');
    await sleep(250);
    const point = await evaluate(`(() => {
      const c = document.getElementById('ctop').getBoundingClientRect();
      const M = window.ZagModel;
      const s = M.defaultState(); const g = M.geom(s);
      const padL=58, padR=70, padT=64, padB=46;
      const availW=Math.max(40, c.width-padL-padR), availH=Math.max(40, c.height-padT-padB);
      const bw=g.x1-g.x0, bh=g.y1-g.y0;
      const scale=Math.min(availW/bw, availH/bh);
      const x0s=padL+(availW-bw*scale)/2, yTopS=padT+(availH-bh*scale)/2;
      const ox=x0s-g.x0*scale, oy=yTopS+g.y1*scale;
      const P=(x,y)=>({ x:c.left+ox+x*scale, y:c.top+oy-y*scale });
      return { hole:P(s.ops[0].x, s.ops[0].y), pocket:P(s.ops[4].x, s.ops[4].y), stockHole:P(s.stock.holes[0].x, s.stock.holes[0].y) };
    })()`);
    await send('Input.dispatchMouseEvent', { type:'mouseMoved', x: point.hole.x, y: point.hole.y, button:'none' });
    await sleep(150);
    let tip = await evaluate('document.getElementById("tip").style.display === "block" ? document.getElementById("tip").textContent : ""');
    assert(tip.includes('Операция 1 · Сверление') && tip.includes('T1'), 'тултип отверстия: ' + tip);
    await send('Input.dispatchMouseEvent', { type:'mouseMoved', x: point.pocket.x, y: point.pocket.y, button:'none' });
    await sleep(150);
    tip = await evaluate('document.getElementById("tip").style.display === "block" ? document.getElementById("tip").textContent : ""');
    assert(tip.includes('Операция 5 · Карман') && tip.includes('Концевая фреза Ø8'), 'тултип кармана: ' + tip);
    await send('Input.dispatchMouseEvent', { type:'mouseMoved', x: point.stockHole.x, y: point.stockHole.y, button:'none' });
    await sleep(150);
    tip = await evaluate('document.getElementById("tip").style.display === "block" ? document.getElementById("tip").textContent : ""');
    assert(tip.includes('Готовое отверстие Г1') && tip.includes('часть заготовки'), 'тултип готового отверстия: ' + tip);
    await send('Input.dispatchMouseEvent', { type:'mouseMoved', x: 10, y: 10, button:'none' });
    await sleep(150);
    assert.strictEqual(await evaluate('document.getElementById("tip").style.display'), 'none');
  });

  await test('резьба (метчик) и выгрузка модели STEP', async () => {
    await click('#preset');
    assert.strictEqual(await hidden('#exportStep'), false);
    assert.strictEqual(await evaluate('!!document.getElementById("exportDxf")'), false, 'DXF в интерфейсе не нужен');
    await click('#addThread');
    assert.strictEqual(await cards(), 6);
    assert((await warn()).includes('уже есть в готовом отверстии Г1'), 'резьба в центре должна ловить готовое отверстие: ' + await warn());
    await opSet(5, 'x', '70');
    await opSet(5, 'y', '45');
    assert(await warnHidden(), 'после переноса резьбы остались предупреждения: ' + await warn());
    let s = await summary();
    assert(s.includes('6. Резьба: X 70  Y 45  Ø6  сквозное  [T3]'), s);
    assert(s.includes('Метчик M6×1,0 (TOTIME TAJ) · Ø6 · шаг 1 · вылет 55 · держ. Ø45×65 — операций: 1'), s.split('\n').filter(l => l.includes('M6')).join('\n'));
    assert.strictEqual(await evaluate('document.querySelectorAll("#ops .op-card")[5].querySelector(".op-name").textContent'), 'Резьба');
    await opSet(5, 'toolId', 'tap-m10');
    assert((await warn()).includes('Ø резьбы'), 'нет предупреждения о диаметре резьбы: ' + await warn());
    await opSet(5, 'd', '10');
    assert(await warnHidden(), 'предупреждение о резьбе не ушло: ' + await warn());
    assert((await summary()).includes('Метчик M10×1,5'));

    const exp = await evaluate(`(() => {
      const M = window.ZagModel, E = window.ZagExport;
      const st = M.defaultState();
      const info = E.checkSTEP(st);
      const stp = E.buildSTEP(st);
      const dxf = E.dxfText(st);
      return { ok: info.ok, errors: info.errors, skipped: info.skipped.length,
        iso: stp.text.startsWith('ISO-10303-21;'), ends: stp.text.includes('END-ISO-10303-21;'),
        dxfOk: dxf.text.includes('OPERATIONS') && dxf.text.trim().endsWith('EOF') };
    })()`);
    assert.strictEqual(exp.ok, true, 'checkSTEP: ' + exp.errors.join('; '));
    assert.strictEqual(exp.skipped, 0, 'в примере не должно быть пропущенных элементов');
    assert(exp.iso && exp.ends && exp.dxfOk);

    const clicks = await evaluate(`(() => {
      const origClick = HTMLAnchorElement.prototype.click;
      const origAlert = window.alert;
      let n = 0; const alerts = [];
      HTMLAnchorElement.prototype.click = function(){ n++; };
      window.alert = msg => alerts.push(String(msg));
      try {
        document.getElementById('exportStep').click();
      } finally {
        HTMLAnchorElement.prototype.click = origClick;
        window.alert = origAlert;
      }
      return { n, alerts };
    })()`);
    assert.strictEqual(clicks.n, 1, 'выгрузка модели должна инициировать 1 скачивание');
    assert.deepStrictEqual(clicks.alerts, []);
    await click('#preset');
  });
  await test('localStorage v4: пустой старт и состояние после перезагрузки', async () => {
    await click('#removeStock');
    await send('Page.reload'); await sleep(900); await enterProject();
    assert.strictEqual(await hidden('#startHint'), false, 'пустой старт должен сохраниться');
    assert.strictEqual(await hidden('#cardCoords'), true);
    await click('#preset');
    await setVal('wcs', 'G58', 'change');
    await click('.shape-tiles .tile[data-shape="hex"]');
    await setVal('ss', '44');
    const beforeOps = await cards();
    await send('Page.reload'); await sleep(900); await enterProject();
    assert.strictEqual(await cards(), beforeOps);
    const s = await summary();
    assert(s.includes('Система координат: G58'));
    assert(s.includes('шестигранник S44'));
  });

  await test('загрузка JSON старого формата через input', async () => {
    const tmp = path.join(require('os').tmpdir(), 'zag-load-test.json');
    fs.writeFileSync(tmp, JSON.stringify({
      tool: 'zagotovka-3d',
      stock: { x: 120, y: 80, z: 10 },
      origin: { xy: 'center', z: 'bottom' },
      activeWcs: 'G56',
      holes: [{ x: 0, y: 0, d: 8.5, depth: 0, through: true }],
      pockets: [{ x: 20, y: -10, w: 30, h: 20, depth: 3 }]
    }), 'utf8');
    await send('DOM.enable');
    const doc = await send('DOM.getDocument', { depth: 1 });
    const node = await send('DOM.querySelector', { nodeId: doc.root.nodeId, selector: '#load' });
    await send('DOM.setFileInputFiles', { nodeId: node.nodeId, files: [tmp] });
    await sleep(500);
    const s = await summary();
    assert(s.includes('Заготовка: 120 × 80 × 10'), 'загрузка: ' + s.slice(0, 160));
    assert(s.includes('Система координат: G56'));
    assert(s.includes('центр заготовки'));
    assert(s.includes('Готовые отверстия в заготовке: нет'));
    assert.strictEqual(await cards(), 2, 'ожидалось 2 операции: ' + await cards());
    assert.strictEqual(await shCards(), 0);
    assert(!(await warnHidden()), 'ожидалось предупреждение о скруглении кармана');
  });

  await test('CAM: карточка, материал, генерация УП Fanuc и скачивание', async () => {
    await click('#preset');
    await sleep(100);
    assert.strictEqual(await hidden('#cardCam'), false);
    const opts = await evaluate('({ mats: [...document.querySelectorAll("#material option")].map(o => o.value), posts: [...document.querySelectorAll("#post option")].map(o => o.value) })');
    assert(opts.mats.length >= 10 && opts.mats.includes('steel3') && opts.mats.includes('al6061') && opts.mats.includes('ss304'));
    assert.deepStrictEqual(opts.posts, ['fanuc-0i-mf']);
    assert.strictEqual(await hidden('#camMsg'), true);
    assert.strictEqual(await hidden('#gcodePreview'), true);
    assert.strictEqual(await evaluate('document.getElementById("camDownload").disabled'), true);

    await click('#camGenerate');
    assert.strictEqual(await hidden('#gcodePreview'), false);
    assert.strictEqual(await evaluate('document.getElementById("camDownload").disabled'), false);
    const code = await text('#gcodePreview');
    assert(code.includes('O0001 (ZAGOTOVKA 3D)'));
    assert(code.includes('G21 G17 G40 G49 G80 G90 G94'));
    assert(code.includes('T1 M6') && code.includes('T2 M6'));
    assert(code.includes('G54 G0 X0.000 Y0.000'));
    assert(code.includes('G98 G81 X18.000 Y18.000 Z-13.000 R2.000 F'));
    assert(code.includes('M30'));
    assert(!code.includes('M29'));
    assert(!/\b[AB]\b/.test(code.replace(/\([^)]*\)/g, '')));
    assert.strictEqual(await hidden('#camMsg'), false);
    const msg = await text('#camMsg');
    assert(msg.includes('врезание вертикальное'), 'должно быть предупреждение о врезании: ' + msg);
    assert(!msg.includes('✖'));

    /* смена материала сбрасывает устаревшую УП и меняет авторежимы */
    const hintBefore = await evaluate('document.querySelector("#ops .op-card details.tune .tune-hint").textContent');
    await setVal('material', 'al6061', 'change');
    assert.strictEqual(await hidden('#gcodePreview'), true);
    assert.strictEqual(await evaluate('document.getElementById("camDownload").disabled'), true);
    const hintAfter = await evaluate('document.querySelector("#ops .op-card details.tune .tune-hint").textContent');
    assert(hintBefore.includes('Ст3') && hintAfter.includes('Алюминий 6061'), hintBefore + ' / ' + hintAfter);
    assert.notStrictEqual(hintBefore, hintAfter);
    assert((await text('#camSum')).includes('Алюминий 6061'));
    await click('#camGenerate');
    const code2 = await text('#gcodePreview');
    assert.notStrictEqual(code, code2);
    assert(code2.includes('T1 M6'));

    /* скачивание .nc через подменённый anchor */
    const dl = await evaluate(`(() => {
      const origClick = HTMLAnchorElement.prototype.click;
      let name = null;
      HTMLAnchorElement.prototype.click = function(){ name = this.download; };
      try { document.getElementById('camDownload').click(); } finally { HTMLAnchorElement.prototype.click = origClick; }
      return name;
    })()`);
    assert.strictEqual(dl, 'O0001.nc');
    await setVal('material', 'steel3', 'change');
  });

  await test('CAM: новые операции (торцевание, паз, фаски) — карточки, сводка, УП', async () => {
    await click('#preset');
    await click('#clear');
    assert.strictEqual(await cards(), 0);
    await click('#addFace');
    await click('#addSlot');
    await click('#addChamferOuter');
    await click('#addChamferHole');
    assert.strictEqual(await cards(), 4);
    const names = await evaluate('[...document.querySelectorAll("#ops .op-card .op-name")].map(e => e.textContent)');
    assert.deepStrictEqual(names, ['Торцевание', 'Паз', 'Фаска цилиндра', 'Фаска отверстия']);
    const sm = await summary();
    assert(sm.includes('Торцевание'));
    assert(sm.includes('Паз: Y 30'));
    assert(sm.includes('Фаска цилиндра'));
    assert(sm.includes('Фаска отверстия'));
    /* паз по умолчанию по центру заготовки (Y=30), фаска отверстия — по готовому отверстию Г1 */
    const vals = await evaluate('(() => { const cs = document.querySelectorAll("#ops .op-card"); return { slotY: cs[1].querySelector("[data-k=y]").value, chX: cs[3].querySelector("[data-k=x]").value, chD: cs[3].querySelector("[data-k=edgeD]").value }; })()');
    assert.deepStrictEqual(vals, { slotY: '30', chX: '50', chD: '20' });
    await click('#camGenerate');
    const code = await text('#gcodePreview');
    const msg = await text('#camMsg');
    assert(!msg.includes('✖'), 'ошибки CAM: ' + msg);
    assert.strictEqual(await evaluate('document.getElementById("camDownload").disabled'), false);
    assert(code.includes('(OP 1 FACE D63.00)'));
    assert(code.includes('(OP 2 SLOT D10.00)'));
    assert(code.includes('(OP 3 CHAMFER_OUTER D10.00)'));
    assert(code.includes('(OP 4 CHAMFER_HOLE D10.00)'));
    assert(code.includes('G0 X-36.500'), 'торцевание: заход от края заготовки');
    assert(code.includes('G1 X136.500'), 'торцевание: проход на всю ширину');
    assert(code.includes('G0 X-10.000 Y30.000'), 'паз: заход слева от заготовки');
    assert(code.includes('G1 X110.000'), 'паз: проход слева направо');
    /* на бруске наружная фаска идёт по контуру; дуги: торцевание (развороты) + фаска отверстия Ø20 */
    assert.strictEqual((code.match(/^G2 X.* R\d+\.\d{3}/gm) || []).length, 2, 'две дуги фаски отверстия');
    assert((code.match(/^G3 X.* R\d+\.\d{3}/gm) || []).length >= 1, 'дуга G3 разворота торцевания');
    assert(code.includes('R10.000'));
    assert.strictEqual((code.match(/^T\d+ M6$/gm) || []).length, 2, 'торцевая T1 + концевая T2');
    /* превью траектории отрисовано */
    assert((await canvasInk('ctop')) > 25);
    assert((await canvasInk('c3d')) > 25);
  });

  await test('CAM: прижимы — добавление, столкновение, удаление, подкладки', async () => {
    await click('#preset');
    await click('#clear');
    await click('#addSlot');
    await click('#addClamp');
    assert.strictEqual(await evaluate('document.querySelectorAll("#clamps .clamp-row").length'), 1);
    await click('#camGenerate');
    let msg = await text('#camMsg');
    assert(!msg.includes('✖'), 'штатный прижим не должен мешать: ' + msg);
    assert.strictEqual(await evaluate('document.getElementById("camDownload").disabled'), false);
    assert.strictEqual(await evaluate('document.querySelector("#clamps .clamp-row input[data-ck=x]").value'), '90');

    /* переносим прижим на линию паза */
    const setClamp = (k, v) => evaluate(`(() => { const el = document.querySelector('#clamps .clamp-row input[data-ck="${k}"]'); el.value = ${JSON.stringify(String(v))}; el.dispatchEvent(new Event('input', { bubbles: true })); return el.value; })()`);
    await setClamp('x', 50);
    await setClamp('y', 30);
    await setClamp('zTop', 5);
    assert.strictEqual(await hidden('#gcodePreview'), true, 'правка прижима должна сбрасывать УП');
    await click('#camGenerate');
    msg = await text('#camMsg');
    assert(msg.includes('задевает прижим/оснастку №1'), 'ожидалась коллизия с прижимом: ' + msg);
    assert.strictEqual(await evaluate('document.getElementById("camDownload").disabled'), true);
    assert.strictEqual(await hidden('#gcodePreview'), false, 'превью с ошибкой показывается для разбора');

    /* удаляем прижим */
    await evaluate('document.querySelector("#clamps [data-cdel]").click()');
    assert.strictEqual(await evaluate('document.querySelectorAll("#clamps .clamp-row").length'), 0);
    await click('#camGenerate');
    msg = await text('#camMsg');
    assert(!msg.includes('✖') && !msg.includes('прижим'), msg);
    assert.strictEqual(await evaluate('document.getElementById("camDownload").disabled'), false);

    /* подкладки: высота и снятие */
    await click('#addClamp');
    await setVal('parallelH', '0');
    await click('#camGenerate');
    assert.strictEqual(await hidden('#gcodePreview'), false);
    await setCheck('onParallels', false);
    assert.strictEqual(await evaluate('document.getElementById("parallelH").disabled'), true);
    assert.strictEqual(await hidden('#gcodePreview'), true);
    await setCheck('onParallels', true);
  });

  await test('CAM: подкладки-зоны, мощность шпинделя и показ результата обработки', async () => {
    await click('#preset');
    await click('#clear');
    await click('#addHole');
    await opSet(0, 'y', '10');
    /* подкладка по умолчанию — полоса у края; сквозное отверстие над ней блокируется */
    assert.strictEqual(await evaluate('document.querySelectorAll("#parallels .clamp-row").length'), 0);
    assert((await evaluate('document.getElementById("parallels").textContent')).includes('не заданы'));
    await click('#addParallel');
    assert.strictEqual(await evaluate('document.querySelectorAll("#parallels .clamp-row").length'), 1);
    const parVals = await evaluate('(() => { const r = document.querySelector("#parallels .clamp-row"); return { x: r.querySelector("[data-pk=x]").value, y: r.querySelector("[data-pk=y]").value, w: r.querySelector("[data-pk=w]").value, d: r.querySelector("[data-pk=d]").value }; })()');
    assert(parVals.w === '100' && parVals.y === '10' && parVals.d === '12', JSON.stringify(parVals));
    await click('#camGenerate');
    let msg = await text('#camMsg');
    assert(msg.includes('подкладку №1'), 'сквозное отверстие над подкладкой должно блокироваться: ' + msg);
    assert(msg.includes('Операция 1') && msg.includes('подкладкой №1'), 'подсказка модели: ' + msg);
    assert.strictEqual(await evaluate('document.getElementById("camDownload").disabled'), true);
    /* высота подкладки не важна: даже при нулевой высоте зазор считается ≥1.5 мм и зона всё равно ловится */
    await setVal('parallelH', '0');
    await click('#camGenerate');
    msg = await text('#camMsg');
    assert(msg.includes('подкладку №1'), 'высота подкладки не должна влиять: ' + msg);
    /* зона переносится в сторону от отверстия — ошибка уходит */
    const setPar = (k, v) => evaluate(`(() => { const el = document.querySelector('#parallels .clamp-row input[data-pk="${k}"]'); el.value = ${JSON.stringify(String(v))}; el.dispatchEvent(new Event('input', { bubbles: true })); return el.value; })()`);
    await setPar('y', 45);
    await click('#camGenerate');
    msg = await text('#camMsg');
    assert(!msg.includes('подкладк'), 'подкладка в стороне не мешает: ' + msg);
    assert.strictEqual(await hidden('#gcodePreview'), false);
    /* удаление подкладки */
    await evaluate('document.querySelector("#parallels [data-pdel]").click()');
    assert.strictEqual(await evaluate('document.querySelectorAll("#parallels .clamp-row").length'), 0);
    await setVal('parallelH', '10');
    /* режим результата: торцевание опускает верх, подсказка и виды обновляются */
    await click('#addFace');
    await click('#camGenerate');
    msg = await text('#camMsg');
    assert(!msg.includes('✖'), msg);
    const note = await text('#resultNote');
    assert(note.includes('снимает 1.00 мм') && note.includes('Z -1.00'), 'подсказка результата: ' + note);
    await setCheck('showResult', true);
    await sleep(100);
    assert((await canvasInk('c3d')) > 10, '3D-вид результата должен рисоваться');
    await click('#viewBtn'); await sleep(150);
    assert((await canvasInk('ctop')) > 10, 'вид спереди в режиме результата');
    await click('#viewBtn'); await sleep(150);
    assert((await canvasInk('ctop')) > 10, 'вид слева в режиме результата');
    await click('#viewBtn'); await sleep(150);
    assert((await canvasInk('ctop')) > 10, 'вид сверху в режиме результата');
    await setCheck('showResult', false);
    /* мощность шпинделя: поле в лимитах, превышение блокирует УП */
    const ml = (k, v) => evaluate(`(() => { const el = document.querySelector('#machineLimits [data-ml="${k}"]'); el.value = ${JSON.stringify(String(v))}; el.dispatchEvent(new Event('input', { bubbles: true })); return el.value; })()`);
    await click('#preset');
    assert.strictEqual(await evaluate('document.querySelector("#machineLimits [data-ml=powerKw]").placeholder'), '11');
    await ml('powerKw', '0.1');
    await click('#camGenerate');
    msg = await text('#camMsg');
    assert(msg.includes('выше мощности шпинделя 0.10'), 'должна ловиться нехватка мощности: ' + msg);
    assert.strictEqual(await evaluate('document.getElementById("camDownload").disabled'), true);
    await ml('powerKw', '');
    assert.strictEqual(await evaluate('document.getElementById("camDownload").disabled'), true, 'правка лимита сбрасывает УП');
    await click('#camGenerate');
    msg = await text('#camMsg');
    assert(!msg.includes('мощности шпинделя') && !msg.includes('✖'), msg);
    await click('#preset');
  });

  await test('CAM: ручные S/F, глубина и число проходов; лимит F', async () => {
    await click('#preset');
    await click('#clear');
    await click('#addSlot');
    await opSet(0, 's', '1500');
    await opSet(0, 'f', '300');
    await opSet(0, 'ap', '2');
    await opSet(0, 'passes', '2');
    await click('#camGenerate');
    let code = await text('#gcodePreview');
    let msg = await text('#camMsg');
    assert(!msg.includes('✖'), msg);
    assert(code.includes('S1500 M3'));
    assert(code.includes('F300.0'));
    assert.strictEqual((code.match(/^G1 X110\.000/gm) || []).length, 2, 'два прохода паза');
    /* ручной F выше лимита — ошибка */
    await opSet(0, 'f', '9000');
    await click('#camGenerate');
    msg = await text('#camMsg');
    assert(msg.includes('выше максимума 6000'), msg);
    assert.strictEqual(await evaluate('document.getElementById("camDownload").disabled'), true);
    await click('#preset');
  });

  await test('CAM: сквозное отверстие без подкладок — ошибка перебега', async () => {
    await click('#preset');
    await setCheck('onParallels', false);
    await click('#camGenerate');
    const msg = await text('#camMsg');
    assert(msg.includes('перебег невозможен'), msg);
    assert.strictEqual(await evaluate('document.getElementById("camDownload").disabled'), true);
    assert.strictEqual(await evaluate('document.querySelectorAll("#ops .op-card .tname, #ops .op-card .tbadge")[0].textContent'), 'T1');
    await click('#preset');
  });

  await test('CAM: лимиты станка редактируются и проверяются', async () => {
    await click('#preset');
    const ml = (k, v) => evaluate(`(() => { const el = document.querySelector('#machineLimits [data-ml="${k}"]'); el.value = ${JSON.stringify(String(v))}; el.dispatchEvent(new Event('input', { bubbles: true })); return el.value; })()`);
    assert.strictEqual(await evaluate('document.querySelector("#machineLimits [data-ml=xMax]").value'), '');
    assert.strictEqual(await evaluate('document.querySelector("#machineLimits [data-ml=xMax]").placeholder'), '1100');
    await ml('xMax', '50');
    await click('#camGenerate');
    let msg = await text('#camMsg');
    assert(msg.includes('выход за лимиты ходов'), msg);
    assert.strictEqual(await evaluate('document.getElementById("camDownload").disabled'), true);
    await ml('xMax', '');
    /* предел оборотов: авто S упирается в лимит, а не превышает его */
    await ml('sMax', '500');
    await click('#camGenerate');
    let code = await text('#gcodePreview');
    msg = await text('#camMsg');
    assert(!msg.includes('✖'), msg);
    assert(code.includes('S500 M3'), 'S должна ограничиться 500');
    assert.strictEqual(await evaluate('document.getElementById("camDownload").disabled'), false);
    assert.deepStrictEqual(await evaluate('JSON.parse(localStorage.getItem("zagotovka3d-v4")).machine'), { sMax: 500 });
    await click('#preset');
    assert.deepStrictEqual(await evaluate('JSON.parse(localStorage.getItem("zagotovka3d-v4")).machine'), {});
  });

  await test('инструменты: карточка, страница магазина и мини-окно добавления/правки', async () => {
    await click('#preset');
    await sleep(150);
    assert.strictEqual(await hidden('#cardTools'), false);
    assert((await text('#toolsSum')).includes('2 в программе'));
    assert.strictEqual(await evaluate('document.querySelectorAll("#toolsList .tool-row").length'), 2);
    assert((await text('#toolsList')).includes('Сверло Ø8,5'));
    assert((await text('#toolsList')).includes('Концевая фреза Ø8'));
    assert((await text('#toolsList')).includes('H1 / D1'));
    /* «Магазин станка» — отдельная страница tools.html, а не окно поверх app.html */
    assert.strictEqual(await evaluate('document.getElementById("openToolWindow").tagName'), 'A');
    assert.strictEqual(await evaluate('document.getElementById("openToolWindow").getAttribute("href")'), 'tools.html');
    assert.strictEqual(await evaluate('document.getElementById("toolOverlay") === null'), true);

    await clearMag();
    await gotoTools();
    assert((await text('#toolsSummary')).includes('В программе: 2'));
    assert.strictEqual(await evaluate('document.querySelector(".site-nav a.active").textContent'), 'Магазин станка');
    /* старого каталога и «Моих инструментов» на странице нет — только магазин */
    assert.strictEqual(await evaluate('document.getElementById("cardCatalog") === null && document.getElementById("cardLibrary") === null'), true);
    assert.strictEqual(await hidden('#cardMagazine'), false);
    /* мини-окно: шаг 1 — тип, шаг 2 — подтип, шаг 3 — параметры по типу */
    await click('#magAddTool'); await sleep(100);
    assert.strictEqual(await hidden('#magDialog'), false);
    const dlgGroups = await evaluate('[...document.querySelectorAll("#magDlgBody [data-dlg-group]")].map(b => b.textContent)');
    assert(dlgGroups.some(x => x.includes('Метчик')) && dlgGroups.some(x => x.includes('Сверло')) && dlgGroups.some(x => x.includes('Фреза')) && dlgGroups.some(x => x.includes('Резьбофреза')), dlgGroups.join(' | '));
    await evaluate('document.querySelector("#magDlgBody [data-dlg-group=\\"mill\\"]").click()'); await sleep(80);
    const dlgSubs = await evaluate('[...document.querySelectorAll("#magDlgBody [data-dlg-sub]")].map(b => b.textContent)');
    assert(dlgSubs.some(x => x.includes('Концевая монолитная')) && dlgSubs.some(x => x.includes('Фасочная 90°')) && dlgSubs.some(x => x.includes('Торцевая корпусная')), dlgSubs.join(' | '));
    await evaluate('document.querySelector("#magDlgBody [data-dlg-sub=\\"mill-end-solid\\"]").click()'); await sleep(80);
    /* параметры фрезы: Ø, длина режущей части, зубья, R угла, вылет/державка */
    assert((await text('#magDlgBody')).includes('Длина режущей части'));
    assert.strictEqual(await evaluate('document.getElementById("dlg_d").value'), '10');
    assert.strictEqual(await evaluate('document.getElementById("dlg_cutLen").value'), '25');
    assert.strictEqual(await evaluate('document.getElementById("dlg_flutes").value'), '4');
    assert.strictEqual(await evaluate('document.getElementById("dlg_rc").value'), '0.5');
    assert.strictEqual(await evaluate('document.getElementById("dlg_pitch") === null'), true, 'у фрезы нет шага резьбы');
    /* невалидный диаметр — сообщение, инструмент не добавляется */
    await setVal('dlg_name', 'Фреза Ø12 R1 черновая', 'input');
    await setVal('dlg_d', '0', 'input');
    await click('[data-dlg-save]'); await sleep(80);
    assert((await text('#dlgMsg')).includes('Ø должен быть'), await text('#dlgMsg'));
    assert.strictEqual(await evaluate('JSON.parse(localStorage.getItem("zagotovka3d-v4")).tools.length'), 0);
    assert.strictEqual(await hidden('#magDialog'), false);
    /* корректные параметры: сохраняется в библиотеку и встаёт в ячейку 1 */
    await setVal('dlg_d', '12', 'input');
    await setVal('dlg_cutLen', '30', 'input');
    await setVal('dlg_rc', '1', 'input');
    await setVal('dlg_flutes', '3', 'input');
    await setVal('dlg_stickout', '70', 'input');
    await setVal('dlg_holderD', '40', 'input');
    await setVal('dlg_holderLen', '45', 'input');
    await click('[data-dlg-save]'); await sleep(160);
    assert.strictEqual(await hidden('#magDialog'), true);
    const st0 = await evaluate('JSON.parse(localStorage.getItem("zagotovka3d-v4"))');
    assert.strictEqual(st0.magazine[0], 'lib:u1');
    assert.deepStrictEqual(st0.tools, [{ id: 'u1', kind: 'endmill', subtype: 'mill-end-solid', name: 'Фреза Ø12 R1 черновая', d: 12, flutes: 3, cutLen: 30, toolMat: 'carbide', stickout: 70, holderD: 40, holderLen: 45, rc: 1 }]);
    assert((await text('#magInfo')).includes('L реж. 30') && (await text('#magInfo')).includes('не используется в программе'), await text('#magInfo'));
    assert.strictEqual(await evaluate('document.querySelector("#magBody .mag-tools [data-mg=\\"0\\"]").getAttribute("data-kind")'), 'endmill');
    assert.strictEqual(await evaluate('document.getElementById("magAddTool") === null'), true, 'у занятой ячейки нет «Добавить»');
    assert.strictEqual(await evaluate('document.getElementById("magEditTool") !== null && document.getElementById("magMoveTool") !== null'), true);
    /* правка параметров в мини-окне: диаметр применяется, невалидный — нет */
    await editMagTool({ d: '12.5' });
    assert.strictEqual(await evaluate('JSON.parse(localStorage.getItem("zagotovka3d-v4")).tools[0].d'), 12.5);
    await click('#magEditTool'); await sleep(80);
    await setVal('dlg_d', '0', 'input');
    await click('[data-dlg-save]'); await sleep(80);
    assert((await text('#dlgMsg')).includes('Ø должен быть'), await text('#dlgMsg'));
    await click('[data-dlg-cancel]'); await sleep(60);
    assert.strictEqual(await evaluate('JSON.parse(localStorage.getItem("zagotovka3d-v4")).tools[0].d'), 12.5);
    /* «Удалить из ячейки»: ячейка свободна, инструмент остаётся в библиотеке */
    await click('#magEditTool'); await sleep(80);
    await click('[data-dlg-remove]'); await sleep(140);
    const st1 = await evaluate('JSON.parse(localStorage.getItem("zagotovka3d-v4"))');
    assert.strictEqual(st1.magazine[0], null);
    assert.strictEqual(st1.tools.length, 1);
    assert.strictEqual(await evaluate('document.getElementById("magAddTool") !== null'), true);
    await gotoApp();
    assert((await text('#toolsSum')).includes('2 в программе'));
  });

  await test('свой инструмент в операции: выбор, УП, правка библиотеки, блокировка удаления', async () => {
    await click('#preset');
    await click('#clear');
    await click('#addPocket');
    await opSet(0, 'x', '25'); await opSet(0, 'y', '42');
    await opSet(0, 'w', '30'); await opSet(0, 'h', '16'); await opSet(0, 'r', '6');
    await clearMag();
    await gotoTools();
    await addMagTool('mill', 'mill-end-solid', { name: 'Фреза Ø12 R1', d: 12, rc: 1, flutes: 3, stickout: 70, holderD: 40, holderLen: 45 });
    assert.strictEqual(await evaluate('JSON.parse(localStorage.getItem("zagotovka3d-v4")).magazine[0]'), 'lib:u1');
    await gotoApp();
    const opt = await evaluate('[...document.querySelectorAll("#ops .op-card select[data-k=toolId] option")].map(o => o.value)');
    assert(opt.includes('u1'), 'нет своего инструмента в списке: ' + opt.join(','));
    assert.strictEqual(await opSet(0, 'toolId', 'u1'), 'u1');
    await sleep(120);
    assert.strictEqual(await evaluate('document.querySelector("#ops .op-card .tbadge").textContent'), 'T1');
    let meta = await evaluate('document.querySelector("#ops .op-card .tool-meta").textContent');
    assert(meta.includes('T1') && meta.includes('Ø12') && meta.includes('вылет 70') && meta.includes('держ. Ø40×45'), meta);
    let s = await summary();
    assert(s.includes('Фреза Ø12 R1') && s.includes('Ø12') && s.includes('держ. Ø40×45'), s);
    assert((await text('#toolsList')).includes('Фреза Ø12 R1'));

    await click('#camGenerate');
    await sleep(150);
    let code = await text('#gcodePreview');
    let msg = await text('#camMsg');
    assert(!msg.includes('✖'), msg);
    assert(code.includes('(OP 1 POCKET D12.00)'), code.slice(0, 400));
    assert(code.includes('T1 M6'));
    assert((await text('#toolsList')).includes('траектория: резание'), await text('#toolsList'));
    assert((await text('#cardOps')).includes('Траектория: ходов'), 'нет статистики операции');
    let dot = await evaluate('document.querySelector("#ops .op-card .op-dot").className');
    assert(dot.includes('warn'), 'ожидалось предупреждение о врезании: ' + dot);

    /* правка диаметра в мини-окне магазина: вернувшись, получаем сброшенную УП;
       при Ø16 и R5 карман невалиден — УП блокируется */
    await gotoTools();
    await editMagTool({ d: 16 });
    await sleep(120);
    await gotoApp();
    assert.strictEqual(await hidden('#gcodePreview'), true);
    assert.strictEqual(await evaluate('JSON.parse(localStorage.getItem("zagotovka3d-v4")).ops[0].toolId'), 'u1');
    assert.strictEqual(await evaluate('document.querySelector("#ops .op-card").classList.contains("bad")'), true, 'карточка операции должна стать красной');
    await click('#camGenerate');
    await sleep(150);
    msg = await text('#camMsg');
    assert(msg.includes('меньше радиуса фрезы Ø16'), msg);
    assert.strictEqual(await evaluate('document.getElementById("camDownload").disabled'), true);
    assert.strictEqual(await hidden('#gcodePreview'), false);
    /* вернули Ø12 — снова можно */
    await gotoTools();
    await editMagTool({ d: 12 });
    await sleep(120);
    await gotoApp();
    await click('#camGenerate');
    await sleep(150);
    msg = await text('#camMsg');
    assert(!msg.includes('✖'), msg);
    code = await text('#gcodePreview');
    assert(code.includes('(OP 1 POCKET D12.00)'));
    assert.strictEqual(await evaluate('document.getElementById("camDownload").disabled'), false);

    /* перезагрузка сохраняет библиотеку и назначение */
    await send('Page.reload'); await sleep(900); await enterProject();
    assert.deepStrictEqual(await evaluate('JSON.parse(localStorage.getItem("zagotovka3d-v4")).tools.map(t => t.id)'), ['u1']);
    assert.strictEqual(await evaluate('document.querySelector("#ops .op-card select[data-k=toolId]").value'), 'u1');
    meta = await evaluate('document.querySelector("#ops .op-card .tool-meta").textContent');
    assert(meta.includes('Ø12'), meta);
    await click('#preset');
  });

  await test('порядок операций: ↑ ↓ меняют порядок, номера T и смену инструмента в УП', async () => {
    await click('#preset');
    await click('#clear');
    await click('#addHole');
    await opSet(0, 'x', '20'); await opSet(0, 'y', '15');
    await click('#addSlot');
    await click('#addHole');
    await opSet(2, 'x', '80'); await opSet(2, 'y', '45');
    assert.strictEqual(await cards(), 3);
    let badges = await evaluate('[...document.querySelectorAll("#ops .op-card .tbadge")].map(e => e.textContent)');
    assert.deepStrictEqual(badges, ['T1', 'T2', 'T1']);
    assert.strictEqual(await evaluate('document.querySelectorAll("#ops .op-card")[0].querySelector("[data-up]").disabled'), true);
    assert.strictEqual(await evaluate('document.querySelectorAll("#ops .op-card")[2].querySelector("[data-down]").disabled'), true);
    /* поднимаем паз на первое место */
    await evaluate('document.querySelectorAll("#ops .op-card")[1].querySelector("[data-up]").click()');
    await sleep(150);
    badges = await evaluate('[...document.querySelectorAll("#ops .op-card .tbadge")].map(e => e.textContent)');
    assert.deepStrictEqual(badges, ['T1', 'T2', 'T2'], 'после перестановки паз стал T1: ' + badges.join(','));
    const names = await evaluate('[...document.querySelectorAll("#ops .op-card .op-name")].map(e => e.textContent)');
    assert.deepStrictEqual(names, ['Паз', 'Сверление', 'Сверление']);
    const order = await evaluate('JSON.parse(localStorage.getItem("zagotovka3d-v4")).ops.map(o => o.type)');
    assert.deepStrictEqual(order, ['slot', 'hole', 'hole']);
    /* УП: паз первым (T1), затем сверление (T2) */
    await click('#camGenerate');
    await sleep(150);
    const msg = await text('#camMsg');
    assert(!msg.includes('✖'), msg);
    const code = await text('#gcodePreview');
    assert(code.includes('(OP 1 SLOT D10.00)'), code.slice(0, 300));
    assert(code.includes('(OP 2 DRILL D8.50)'), code.slice(0, 500));
    assert(code.indexOf('(OP 1 SLOT D10.00)') < code.indexOf('(OP 2 DRILL D8.50)'));
    assert.strictEqual((code.match(/^T\d+ M6$/gm) || []).length, 2, 'две загрузки: паз T1, сверление T2');
    await click('#preset');
  });

  await test('прогон траектории: пуск/пауза, шаг, скорость, слайдер, область', async () => {
    await click('#preset');
    await sleep(150);
    assert.strictEqual(await hidden('#camStats'), true);
    assert.strictEqual(await hidden('#replayBox'), true);
    assert.strictEqual(await hidden('#camLegend'), true);
    await click('#camGenerate');
    await sleep(200);
    assert.strictEqual(await hidden('#camStats'), false);
    assert.strictEqual(await hidden('#replayBox'), false);
    assert.strictEqual(await hidden('#camLegend'), false);
    let info = await text('#replayInfo');
    assert(info.includes('Вся программа') && info.includes('Оп 1') && info.includes('T1') && info.includes('ход 1/'), info);
    const stats = await text('#camStats');
    assert(stats.includes('УП рассчитана') && stats.includes('инструментов: 2') && stats.includes('смен инструмента: 1'), stats);
    /* шаг вперёд/назад меняет ход */
    await click('#replayNext');
    const info2 = await text('#replayInfo');
    assert.notStrictEqual(info, info2);
    assert(info2.includes('ход 2/'), info2);
    await click('#replayPrev');
    assert.strictEqual(await text('#replayInfo'), info);

    /* выбор операции: только карман */
    await setVal('replayScope', '4', 'change');
    await sleep(100);
    info = await text('#replayInfo');
    assert(info.startsWith('Оп 5 · Карман'), info);
    assert(info.includes('T2 Ø8'), info);
    assert(!info.includes('Вся программа'), info);

    /* пуск → пауза */
    await click('#replayPlay');
    await sleep(380);
    assert.strictEqual(await evaluate('document.getElementById("replayPlay").textContent'), '⏸ Пауза');
    const moving = await text('#replayInfo');
    assert.notStrictEqual(moving, info, 'во время прогона позиция должна меняться');
    await click('#replayPlay');
    const paused = await text('#replayInfo');
    assert.strictEqual(await evaluate('document.getElementById("replayPlay").textContent'), '▶ Пуск');
    await sleep(250);
    assert.strictEqual(await text('#replayInfo'), paused, 'на паузе позиция не меняется');

    /* слайдер */
    await setVal('replayPos', '500', 'input');
    await sleep(80);
    const mid = await text('#replayInfo');
    assert.notStrictEqual(mid, paused);
    assert(mid.includes('ход '), mid);
    assert.strictEqual(await evaluate('document.getElementById("replayPlay").textContent'), '▶ Пуск');

    /* показ инструмента и скорость */
    await setCheck('replayTool', false);
    assert((await canvasInk('c3d')) > 25);
    assert((await canvasInk('ctop')) > 25);
    await setCheck('replayTool', true);
    await setVal('replaySpeed', '4', 'change');
    assert.strictEqual(await evaluate('document.getElementById("replaySpeed").value'), '4');
    await setVal('replayScope', 'all', 'change');
    await sleep(100);
    assert((await text('#replayInfo')).includes('Вся программа'));
    /* правка состояния сбрасывает прогон и УП */
    await setVal('replayScope', '4', 'change');
    await setVal('material', 'steel45', 'change');
    assert.strictEqual(await hidden('#replayBox'), true);
    assert.strictEqual(await hidden('#camStats'), true);
    await setVal('material', 'steel3', 'change');
    await click('#preset');
  });

  await test('CAM: жёсткое нарезание — M29 S… перед G84 только при включённой опции', async () => {
    await click('#preset');
    await click('#clear');
    await click('#addHole');
    await opSet(0, 'x', '20'); await opSet(0, 'y', '15'); await opSet(0, 'd', '5'); await opSet(0, 'toolId', 'drill-5');
    await click('#addThread');
    await opSet(1, 'x', '20'); await opSet(1, 'y', '15');
    await click('#camGenerate');
    await sleep(150);
    let msg = await text('#camMsg');
    assert(!msg.includes('✖'), msg);
    let code = await text('#gcodePreview');
    assert(code.includes('G98 G84 X20.000 Y15.000'), 'нет G84: ' + code.split('\n').filter(l => l.includes('G84')).join(' | '));
    assert(!code.includes('M29'), 'по умолчанию M29 не должен выводиться (патрон с компенсацией)');
    assert.strictEqual(await evaluate('document.getElementById("rigidTap").checked'), false);
    /* включаем жёсткое нарезание в блоке лимитов станка */
    await setCheck('rigidTap', true);
    assert.strictEqual(await hidden('#gcodePreview'), true, 'смена настройки сбрасывает УП');
    assert.strictEqual(await evaluate('JSON.parse(localStorage.getItem("zagotovka3d-v4")).machine.tapRigid'), true);
    await click('#camGenerate');
    await sleep(150);
    msg = await text('#camMsg');
    assert(!msg.includes('✖'), msg);
    code = await text('#gcodePreview');
    const lines = code.split('\n');
    const gi = lines.findIndex(l => l.startsWith('G98 G84 '));
    assert(gi > 0 && lines[gi - 1].startsWith('M29 S'), 'перед G84 должен быть M29 S: ' + JSON.stringify(lines.slice(Math.max(0, gi - 3), gi + 1)));
    assert.strictEqual(lines.filter(l => l.startsWith('M29 ')).length, 1);
    /* выключаем — снова без M29 и без tapRigid в состоянии */
    await setCheck('rigidTap', false);
    assert.strictEqual(await evaluate('JSON.parse(localStorage.getItem("zagotovka3d-v4")).machine.tapRigid === undefined'), true);
    await click('#camGenerate');
    await sleep(120);
    assert(!(await text('#gcodePreview')).includes('M29'));
    await click('#preset');
  });

  await test('ступени готового отверстия и фаска по ссылке на источник', async () => {
    await click('#preset');
    await click('#clear');
    await sleep(120);
    assert.strictEqual(await shCards(), 1);
    /* добавляем две ступени в готовое отверстие Г1 (Ø20, X50 Y30) */
    await evaluate('document.querySelector("#stockHoles .op-card [data-add-step]").click()');
    await sleep(100);
    let steps = await evaluate('JSON.parse(localStorage.getItem("zagotovka3d-v4")).stock.holes[0].steps');
    assert.deepStrictEqual(steps, [{ d: 24, depth: 2 }], JSON.stringify(steps));
    const stepSet = (k, key, v) => evaluate(`(() => { const inp = document.querySelectorAll('#stockHoles .hole-step-row')[${k}].querySelector('[data-sk="${key}"]'); inp.value = ${JSON.stringify(String(v))}; inp.dispatchEvent(new Event('input', { bubbles: true })); return inp.value; })()`);
    await stepSet(0, 'd', '30');
    await stepSet(0, 'depth', '3');
    steps = await evaluate('JSON.parse(localStorage.getItem("zagotovka3d-v4")).stock.holes[0].steps');
    assert.deepStrictEqual(steps, [{ d: 30, depth: 3 }]);
    await evaluate('document.querySelector("#stockHoles .op-card [data-add-step]").click()');
    await sleep(100);
    steps = await evaluate('JSON.parse(localStorage.getItem("zagotovka3d-v4")).stock.holes[0].steps');
    assert.deepStrictEqual(steps, [{ d: 30, depth: 3 }, { d: 27, depth: 5 }], JSON.stringify(steps));
    assert((await summary()).includes('ступени: Ø30×3, Ø27×5'), await summary());
    assert.strictEqual(await warnHidden(), true, 'валидные ступени не должны давать предупреждений: ' + await warn());

    /* фаска отверстия: по умолчанию берёт последнее отверстие-источник (Г1) и верхний Ø ступени 30 */
    await click('#addChamferHole');
    await sleep(150);
    assert.strictEqual(await evaluate('document.querySelector("#ops .op-card select[data-k=holeRef]").value'), 'stock:0');
    assert.strictEqual(await evaluate('document.querySelector("#ops .op-card [data-k=x]").disabled'), true);
    assert.strictEqual(await evaluate('document.querySelector("#ops .op-card [data-k=edgeD]").value'), '30');
    assert.strictEqual(await evaluate('document.querySelector("#ops .op-card select[data-k=toolId]").value'), 'mill-10');
    let s = await summary();
    assert(s.includes('Фаска отверстия: X 50  Y 30  Ø30 (Г1)'), s);
    await click('#camGenerate');
    await sleep(150);
    let msg = await text('#camMsg');
    assert(!msg.includes('✖'), msg);
    let code = await text('#gcodePreview');
    assert(code.includes('(OP 1 CHAMFER_HOLE D10.00)'));
    assert(code.includes('R15.000'), 'фаска по верхней ступени Ø30: ' + code.split('\n').filter(l => l.includes('G2')).join(' | '));

    /* двигаем отверстие и расширяем верхнюю ступень — фаска следует автоматически */
    await shSet(0, 'x', '45');
    await shSet(0, 'y', '22');
    await stepSet(0, 'd', '32');
    await sleep(140);
    assert.strictEqual(await hidden('#gcodePreview'), true, 'правка источника сбрасывает УП');
    assert.strictEqual(await evaluate('document.querySelector("#ops .op-card [data-k=x]").value'), '45');
    assert.strictEqual(await evaluate('document.querySelector("#ops .op-card [data-k=edgeD]").value'), '32');
    s = await summary();
    assert(s.includes('Фаска отверстия: X 45  Y 22  Ø32 (Г1)'), s);
    await click('#camGenerate');
    await sleep(150);
    msg = await text('#camMsg');
    assert(!msg.includes('✖'), msg);
    code = await text('#gcodePreview');
    assert(code.includes('R16.000'));
    assert(code.includes('X55.400 Y22.000'), 'фаска должна перейти к отверстию X45 Y22: ' + code.split('\n').filter(l => l.startsWith('G0 X')).join(' | '));

    /* удаляем верхнюю ступень — фаска переходит на Ø27 */
    await evaluate('document.querySelectorAll("#stockHoles .hole-step-row [data-sdel]")[0].click()');
    await sleep(120);
    assert.strictEqual(await evaluate('document.querySelector("#ops .op-card [data-k=edgeD]").value'), '27');
    /* удаляем все ступени — фаска на основное Ø20 */
    await evaluate('document.querySelector("#stockHoles .hole-step-row [data-sdel]").click()');
    await sleep(120);
    assert.strictEqual(await evaluate('document.querySelector("#ops .op-card [data-k=edgeD]").value'), '20');
    await click('#camGenerate');
    await sleep(120);
    msg = await text('#camMsg');
    assert(!msg.includes('✖'), msg);
    assert((await text('#gcodePreview')).includes('R10.000'));

    /* удаляем готовое отверстие: источник пропадает, операция остаётся ручной и ругается при расчёте */
    await evaluate('document.querySelector("#stockHoles .op-card [data-del]").click()');
    await sleep(120);
    assert.strictEqual(await evaluate('document.querySelector("#ops .op-card select[data-k=holeRef]").value'), '');
    assert.strictEqual(await evaluate('document.querySelector("#ops .op-card [data-k=x]").disabled'), false);
    await click('#camGenerate');
    await sleep(120);
    msg = await text('#camMsg');
    assert(msg.includes('не найдено среди готовых или предыдущих операций'), msg);
    await click('#preset');
  });

  await test('ступень в отверстии: источник, инструмент, УП, порядок и перезагрузка', async () => {
    await click('#preset');
    await click('#clear');
    await sleep(100);
    /* по готовому отверстию Г1 (Ø20, X50 Y30) */
    await click('#addStep');
    await sleep(150);
    assert.strictEqual(await cards(), 1);
    assert.strictEqual(await evaluate('document.querySelector("#ops .op-card .op-name").textContent'), 'Ступень отверстия');
    assert.strictEqual(await evaluate('document.querySelector("#ops .op-card select[data-k=holeRef]").value'), 'stock:0');
    assert.strictEqual(await evaluate('document.querySelector("#ops .op-card [data-k=x]").disabled'), true);
    assert.strictEqual(await evaluate('document.querySelector("#ops .op-card [data-k=pilotD]").value'), '20');
    assert.strictEqual(await evaluate('document.querySelector("#ops .op-card [data-k=stepD]").value'), '25');
    assert.strictEqual(await evaluate('document.querySelector("#ops .op-card [data-k=depth]").value'), '3');
    assert.strictEqual(await evaluate('document.querySelector("#ops .op-card select[data-k=toolId]").value'), 'mill-18');
    await click('#camGenerate');
    await sleep(150);
    let msg = await text('#camMsg');
    assert(!msg.includes('✖'), msg);
    let code = await text('#gcodePreview');
    assert(code.includes('(OP 1 STEP D18.00)'), code.slice(0, 200));
    assert(code.includes('R1.000') && code.includes('R3.500'), 'орбиты Ø18→Ø25: ' + code.split('\n').filter(l => l.includes('G2')).join(' | '));
    assert((await text('#toolsList')).includes('Концевая фреза Ø18'));
    assert((await text('#cardOps')).includes('Траектория: ходов'));

    /* инструмент больше исходного отверстия — ошибка и блокировка УП */
    await opSet(0, 'toolId', 'mill-20');
    await sleep(120);
    await click('#camGenerate');
    await sleep(150);
    msg = await text('#camMsg');
    assert(msg.includes('не проходит в исходное отверстие Ø20'), msg);
    assert.strictEqual(await evaluate('document.getElementById("camDownload").disabled'), true);
    assert.strictEqual(await evaluate('document.querySelector("#ops .op-card").classList.contains("bad")'), true);

    /* возвращаем Ø18 и пробуем Ø ступени меньше исходного — ошибка валидации */
    await opSet(0, 'toolId', 'mill-18');
    await opSet(0, 'stepD', '18');
    await click('#camGenerate');
    await sleep(120);
    msg = await text('#camMsg');
    assert(msg.includes('должен быть больше Ø исходного отверстия'), msg);
    await opSet(0, 'stepD', '25');
    await click('#camGenerate');
    await sleep(120);
    msg = await text('#camMsg');
    assert(!msg.includes('✖'), msg);

    /* второй сценарий: отверстие просверлено операцией, ступень ссылается на него */
    await click('#clear');
    await click('#addHole');
    await opSet(0, 'x', '25'); await opSet(0, 'y', '20'); await opSet(0, 'd', '5'); await opSet(0, 'toolId', 'drill-5');
    await opSet(0, 'through', false); await opSet(0, 'depth', '10');
    await sleep(100);
    await click('#addStep');
    await sleep(150);
    assert.strictEqual(await cards(), 2);
    assert.strictEqual(await evaluate('document.querySelectorAll("#ops .op-card")[1].querySelector("select[data-k=holeRef]").value'), 'op:0');
    assert.strictEqual(await evaluate('document.querySelectorAll("#ops .op-card")[1].querySelector("[data-k=pilotD]").value'), '5');
    assert.strictEqual(await evaluate('document.querySelectorAll("#ops .op-card")[1].querySelector("[data-k=stepD]").value'), '10');
    /* теперь в каталоге есть типовая концевая Ø4: она проходит в отверстие Ø5 с зазором 1 мм */
    assert.strictEqual(await evaluate('document.querySelectorAll("#ops .op-card")[1].querySelector("select[data-k=toolId]").value'), 'mill-4');
    assert.strictEqual(await evaluate('document.querySelectorAll("#ops .op-card")[1].querySelector("[data-k=toolD]") === null'), true);
    await click('#camGenerate');
    await sleep(150);
    msg = await text('#camMsg');
    assert(!msg.includes('✖'), msg);
    code = await text('#gcodePreview');
    assert(code.includes('(OP 2 STEP D4.00)'), code.split('\n').filter(l => l.includes('STEP')).join(' | '));
    assert.strictEqual(await evaluate('document.getElementById("camDownload").disabled'), false);

    /* поднимаем ступень выше сверления: ссылка переезжает на отверстие (op:1), но источник теперь позже — ошибка */
    await evaluate('document.querySelectorAll("#ops .op-card")[1].querySelector("[data-up]").click()');
    await sleep(150);
    assert.strictEqual(await evaluate('document.querySelectorAll("#ops .op-card")[0].querySelector("select[data-k=holeRef]").value'), 'op:1');
    await click('#camGenerate');
    await sleep(150);
    msg = await text('#camMsg');
    assert(msg.includes('не найдено среди готовых или предыдущих операций'), msg);
    assert.strictEqual(await evaluate('document.getElementById("camDownload").disabled'), true);
    /* возвращаем ступень вниз — снова считается */
    await evaluate('document.querySelectorAll("#ops .op-card")[0].querySelector("[data-down]").click()');
    await sleep(120);
    await click('#camGenerate');
    await sleep(150);
    msg = await text('#camMsg');
    assert(!msg.includes('✖'), msg);

    /* перезагрузка сохраняет ссылку */
    await send('Page.reload'); await sleep(900); await enterProject();
    assert.strictEqual(await cards(), 2);
    assert.strictEqual(await evaluate('document.querySelectorAll("#ops .op-card")[1].querySelector("select[data-k=holeRef]").value'), 'op:0');
    assert.strictEqual(await evaluate('document.querySelectorAll("#ops .op-card")[1].querySelector("[data-k=pilotD]").value'), '5');
    await click('#preset');
  });

  await test('удаление своего инструмента из ячейки: в программе он остаётся', async () => {
    await click('#preset');
    await click('#clear');
    await click('#addPocket');
    await opSet(0, 'x', '25'); await opSet(0, 'y', '42');
    await opSet(0, 'w', '30'); await opSet(0, 'h', '16'); await opSet(0, 'r', '6');
    await clearMag();
    await gotoTools();
    await addMagTool('mill', 'mill-end-solid', { name: 'Фреза Ø10 своя', d: 10, rc: 1 });
    await gotoApp();
    await opSet(0, 'toolId', 'u1');
    await sleep(120);
    assert.strictEqual(await evaluate('document.querySelector("#ops .op-card .tbadge").textContent'), 'T1');
    /* «Удалить из ячейки»: ячейка свободна, инструмент остаётся в библиотеке и в операции */
    await gotoTools();
    await click('#magEditTool'); await sleep(80);
    await click('[data-dlg-remove]'); await sleep(140);
    const st = await evaluate('JSON.parse(localStorage.getItem("zagotovka3d-v4"))');
    assert.strictEqual(st.magazine[0], null);
    assert.strictEqual(st.tools.length, 1);
    assert.strictEqual(st.ops[0].toolId, 'u1');
    assert.strictEqual(await evaluate('document.getElementById("magAddTool") !== null'), true);
    await gotoApp();
    assert.strictEqual(await evaluate('document.querySelector("#ops .op-card select[data-k=toolId]").value'), 'u1');
    await click('#camGenerate');
    await sleep(150);
    const msg = await text('#camMsg');
    assert(!msg.includes('✖'), msg);
    assert((await text('#gcodePreview')).includes('(OP 1 POCKET D10.00)'));
    await click('#preset');
  });

  await test('«Сделать своим», смена типа своего инструмента и ручной номер T (1–24)', async () => {
    await click('#preset');
    await click('#clear');
    await sleep(100);
    /* каталожное сверло из операции копируем в свои */
    await click('#addHole');
    await opSet(0, 'x', '20'); await opSet(0, 'y', '15');
    assert.strictEqual(await evaluate('document.querySelectorAll("#toolsList .tool-row").length'), 1);
    assert((await text('#toolsList')).includes('Сделать своим'));
    await evaluate('document.querySelector("#toolsList [data-toown]").click()');
    await sleep(150);
    let st = await evaluate('JSON.parse(localStorage.getItem("zagotovka3d-v4"))');
    assert.strictEqual(st.tools.length, 1);
    assert.strictEqual(st.tools[0].id, 'u1');
    assert.strictEqual(st.tools[0].kind, 'drill');
    assert.strictEqual(st.tools[0].d, 8.5);
    assert.strictEqual(st.ops[0].toolId, 'u1');
    assert.strictEqual(await evaluate('document.querySelector("#ops .op-card select[data-k=toolId]").value'), 'u1');
    assert.strictEqual(await evaluate('document.querySelector("#ops .op-card .tbadge").textContent'), 'T1');
    assert.strictEqual(await evaluate('document.querySelector("#toolsList .tool-own-btn") === null'), true, 'у своего инструмента кнопки «сделать своим» нет');

    /* копия появилась в библиотеке; ставим её в ячейку 1 и меняем тип в мини-окне: сверло → метчик
       (операция сверления несовместима → «свой по диаметру») */
    await evaluate('(() => { const k = "zagotovka3d-v4"; const s = JSON.parse(localStorage.getItem(k)); s.magazine[0] = "lib:u1"; localStorage.setItem(k, JSON.stringify(s)); })()');
    await gotoTools();
    assert((await text('#magInfo')).includes('Сверло Ø8,5'), await text('#magInfo'));
    await click('#magEditTool'); await sleep(100);
    assert((await text('#magDlgBody')).includes('Монолитное'));
    await evaluate('document.querySelector("#magDlgBody [data-dlg-back]").click()'); await sleep(70);
    await evaluate('document.querySelector("#magDlgBody [data-dlg-back]").click()'); await sleep(70);
    await evaluate('document.querySelector("#magDlgBody [data-dlg-group=\\"tap\\"]").click()'); await sleep(70);
    await evaluate('document.querySelector("#magDlgBody [data-dlg-sub=\\"tap-machine\\"]").click()'); await sleep(70);
    await click('[data-dlg-save]'); await sleep(160);
    st = await evaluate('JSON.parse(localStorage.getItem("zagotovka3d-v4"))');
    assert.strictEqual(st.tools[0].kind, 'tap');
    assert.strictEqual(st.tools[0].subtype, 'tap-machine');
    assert.strictEqual(st.tools[0].pitch, 1);
    assert.strictEqual(st.tools[0].cutLen, 25);
    assert.strictEqual(st.tools[0].rc, undefined);
    assert.strictEqual(st.ops[0].toolId, 'custom', 'сверление не может использовать метчик — переведено на свой по диаметру');
    assert.strictEqual(st.ops[0].toolD, 8.5);
    /* тип обратно на сверло и возвращаем инструмент в операцию (уже на странице обработки) */
    await click('#magEditTool'); await sleep(100);
    await evaluate('document.querySelector("#magDlgBody [data-dlg-back]").click()'); await sleep(70);
    await evaluate('document.querySelector("#magDlgBody [data-dlg-back]").click()'); await sleep(70);
    await evaluate('document.querySelector("#magDlgBody [data-dlg-group=\\"drill\\"]").click()'); await sleep(70);
    await evaluate('document.querySelector("#magDlgBody [data-dlg-sub=\\"drill-solid\\"]").click()'); await sleep(70);
    await click('[data-dlg-save]'); await sleep(160);
    st = await evaluate('JSON.parse(localStorage.getItem("zagotovka3d-v4"))');
    assert.strictEqual(st.tools[0].kind, 'drill');
    assert.strictEqual(st.tools[0].subtype, 'drill-solid');
    await gotoApp();
    await opSet(0, 'toolId', 'u1');
    await sleep(120);
    await click('#camGenerate'); await sleep(150);
    let msg = await text('#camMsg');
    assert(!msg.includes('✖'), msg);

    /* ручной номер T: ставим 7 — в УП и подписях T7 */
    const setTno = (key, v) => evaluate(`(() => { const inp = document.querySelector('#toolsList [data-tno="${key}"]'); inp.value = ${JSON.stringify(String(v))}; inp.dispatchEvent(new Event('change', { bubbles: true })); return inp.value; })()`);
    await setTno('lib:u1', '7');
    await sleep(120);
    assert.deepStrictEqual(await evaluate('JSON.parse(localStorage.getItem("zagotovka3d-v4")).toolTno'), { 'lib:u1': 7 });
    assert.strictEqual(await evaluate('document.querySelector("#ops .op-card .tbadge").textContent'), 'T7');
    assert((await summary()).includes('[T7]'), await summary());
    assert.strictEqual(await evaluate('document.querySelector("#toolsList [data-tno]").value'), '7');
    await click('#camGenerate'); await sleep(150);
    let code = await text('#gcodePreview');
    msg = await text('#camMsg');
    assert(!msg.includes('✖'), msg);
    assert(code.includes('T7 M6') && code.includes('G43 H7 Z'), code.split('\n').filter(l => /T7|H7/.test(l)).join(' | '));

    /* второй инструмент: авто-номер не занимает 7 */
    await click('#addPocket');
    await opSet(1, 'x', '25'); await opSet(1, 'y', '42'); await opSet(1, 'w', '30'); await opSet(1, 'h', '16'); await opSet(1, 'r', '6');
    await sleep(100);
    const tvals = await evaluate('[...document.querySelectorAll("#toolsList [data-tno]")].map(i => i.value)');
    assert.deepStrictEqual(tvals, ['7', '1'], 'второй инструмент получает свободный T1: ' + tvals.join(','));

    /* занятый номер и недопустимый — отклоняются с сообщением, значение возвращается */
    const alertRes = await evaluate(`(() => {
      const orig = window.alert, msgs = [];
      window.alert = m => msgs.push(String(m));
      try {
        const rows = [...document.querySelectorAll('#toolsList .tool-row')];
        const inps = rows.map(r => r.querySelector('[data-tno]'));
        inps[1].value = '7'; inps[1].dispatchEvent(new Event('change', { bubbles: true }));
        const afterDup = rows[1].querySelector('[data-tno]').value;
        const inp0 = rows[0].querySelector('[data-tno]');
        inp0.value = '30'; inp0.dispatchEvent(new Event('change', { bubbles: true }));
        const afterRange = rows[0].querySelector('[data-tno]').value;
        return { msgs, afterDup, afterRange, toolTno: JSON.parse(localStorage.getItem('zagotovka3d-v4')).toolTno };
      } finally { window.alert = orig; }
    })()`);
    assert(alertRes.msgs.some(m => m.includes('уже занят') && m.includes('T7')), JSON.stringify(alertRes.msgs));
    assert(alertRes.msgs.some(m => m.includes('от 1 до 24')), JSON.stringify(alertRes.msgs));
    assert.strictEqual(alertRes.afterDup, '1');
    assert.strictEqual(alertRes.afterRange, '7');
    assert.deepStrictEqual(alertRes.toolTno, { 'lib:u1': 7 });

    /* очистка ручного номера — снова авто; перезагрузка сохраняет ручной номер */
    await setTno('lib:u1', '');
    await sleep(120);
    assert.deepStrictEqual(await evaluate('JSON.parse(localStorage.getItem("zagotovka3d-v4")).toolTno'), {});
    assert.strictEqual(await evaluate('document.querySelector("#ops .op-card .tbadge").textContent'), 'T1');
    await setTno('lib:u1', '5');
    await sleep(120);
    await send('Page.reload'); await sleep(900); await enterProject();
    assert.strictEqual(await evaluate(`document.querySelector('#toolsList [data-tno="lib:u1"]').value`), '5');
    assert.deepStrictEqual(await evaluate('JSON.parse(localStorage.getItem("zagotovka3d-v4")).toolTno'), { 'lib:u1': 5 });
    await click('#preset');
  });

  await test('элементы заготовки: + Выступ/+ Вырез, редактирование, проверки, виды и перезагрузка', async () => {
    await click('#preset'); await click('#clear'); await sleep(100);
    await evaluate('document.querySelector("#stockHoles [data-del]").click()'); await sleep(150);
    assert.strictEqual(await shCards(), 0);
    await click('#addBoss'); await sleep(200);
    assert.strictEqual(await elCards(), 1);
    let cardText = await text('#stockElements');
    assert(cardText.includes('В1') && cardText.includes('Выступ'));
    let st = await evaluate('JSON.parse(localStorage.getItem("zagotovka3d-v4"))');
    assert.deepStrictEqual(st.stock.elements[0], { kind:'boss', shape:'cyl', depth:5, through:false, d:15, x:50, y:30 });
    /* редактируем выступ */
    await elSet(0, 'x', '25'); await elSet(0, 'y', '20'); await elSet(0, 'd', '16'); await elSet(0, 'depth', '6');
    await sleep(120);
    st = await evaluate('JSON.parse(localStorage.getItem("zagotovka3d-v4"))');
    assert.deepStrictEqual(st.stock.elements[0], { kind:'boss', shape:'cyl', depth:6, through:false, d:16, x:25, y:20 });
    let s = await summary();
    assert(s.includes('Элементы заготовки (выступы и вырезы):') && s.includes('В1. Выступ: X 25  Y 20  Ø16  высота 6'), s);
    assert(s.includes('(с выступами до Z6)'), s);
    /* добавляем вырез бруском, ставим в (75; 30) */
    await click('#addCutout'); await sleep(200);
    assert.strictEqual(await elCards(), 2);
    await elSet(1, 'x', '75'); await sleep(120);
    st = await evaluate('JSON.parse(localStorage.getItem("zagotovka3d-v4"))');
    assert.deepStrictEqual(st.stock.elements[1], { kind:'cut', shape:'box', depth:3, through:false, w:24, h:16, r:2, x:75, y:30 });
    assert.strictEqual(await warnHidden(), true);
    /* пересечение с выступом → предупреждение и красная карточка */
    await elSet(1, 'x', '25'); await sleep(150);
    let w = await warn();
    assert(w.includes('Элемент заготовки У1: пересекается с элементом В1'), w);
    assert.strictEqual(await evaluate('document.querySelectorAll("#stockElements .op-card")[1].classList.contains("bad")'), true);
    /* глубже высоты заготовки */
    await elSet(1, 'x', '75'); await elSet(1, 'depth', '13'); await sleep(150);
    w = await warn();
    assert(w.includes('Элемент заготовки У1: глубина 13 мм больше высоты заготовки 12 мм'), w);
    /* сквозной — глубина блокируется, предупреждение уходит */
    await elSet(1, 'through', true); await sleep(150);
    assert.strictEqual(await evaluate('document.querySelectorAll("#stockElements .op-card")[1].querySelector(\'[data-k="depth"]\').disabled'), true);
    assert.strictEqual(await warnHidden(), true);
    st = await evaluate('JSON.parse(localStorage.getItem("zagotovka3d-v4"))');
    assert.strictEqual(st.stock.elements[1].through, true);
    /* смена формы выступа цилиндр → брусок */
    assert.strictEqual(await elSet(0, 'shape', 'box'), 'box'); await sleep(150);
    st = await evaluate('JSON.parse(localStorage.getItem("zagotovka3d-v4"))');
    assert.strictEqual(st.stock.elements[0].shape, 'box');
    assert(st.stock.elements[0].w > 0 && st.stock.elements[0].h > 0 && st.stock.elements[0].r >= 0);
    assert.strictEqual(st.stock.elements[0].d, undefined);
    assert((await text('#stockElements')).includes('Дл, мм'));
    /* виды спереди/слева рисуются с элементами */
    await click('#viewBtn'); await sleep(150);
    assert((await canvasInk('ctop')) > 10, 'вид спереди с элементами');
    await click('#viewBtn'); await sleep(150);
    assert((await canvasInk('ctop')) > 10, 'вид слева с элементами');
    await click('#viewBtn'); await sleep(100);
    /* перезагрузка сохраняет элементы */
    await send('Page.reload'); await sleep(900); await enterProject();
    assert.strictEqual(await elCards(), 2);
    const afterReload = await text('#stockElements');
    assert(afterReload.includes('В1') && afterReload.includes('У1'));
    await click('#preset');
  });

  await test('двойной клик по грани: меню отверстия и верхней грани, фаска, ступень, элемент, УП', async () => {
    await click('#preset'); await click('#clear'); await sleep(120);
    /* 1) вид сверху: центр = готовое отверстие Г1 → фаска по ссылке */
    await dblAt('ctop', 0, 0); await sleep(150);
    assert.strictEqual(await hidden('#faceMenu'), false);
    assert((await menuTitle()).includes('Готовое отверстие Г1'), await menuTitle());
    assert.strictEqual(await menuClick('Фаска по отверстию (Г1)'), 'OK');
    await sleep(200);
    assert.strictEqual(await hidden('#faceMenu'), true);
    assert.strictEqual(await cards(), 1);
    let st = await evaluate('JSON.parse(localStorage.getItem("zagotovka3d-v4"))');
    assert.strictEqual(st.ops[0].type, 'chamfer_hole');
    assert.deepStrictEqual(st.ops[0].holeRef, { kind:'stock', index:0 });
    assert.strictEqual(st.ops[0].edgeD, 20);
    assert.strictEqual(st.ops[0].toolId, 'mill-10');

    /* 2) 3D-вид: центр = то же отверстие → ступень по ссылке */
    await dblAt('c3d', 0, 0); await sleep(150);
    assert((await menuTitle()).includes('Г1'), await menuTitle());
    assert.strictEqual(await menuClick('Ступень в отверстии'), 'OK');
    await sleep(200);
    st = await evaluate('JSON.parse(localStorage.getItem("zagotovka3d-v4"))');
    assert.strictEqual(st.ops.length, 2);
    assert.strictEqual(st.ops[1].type, 'step');
    assert.deepStrictEqual(st.ops[1].holeRef, { kind:'stock', index:0 });
    assert.strictEqual(st.ops[1].pilotD, 20);
    assert.strictEqual(st.ops[1].stepD, 25);
    assert.strictEqual(st.ops[1].toolId, 'mill-18');

    /* 3) верхняя грань вдали от отверстия (вид сверху): выступ цилиндром */
    await dblAt('ctop', -135, 8); await sleep(150);
    assert.strictEqual(await menuTitle(), 'Верхняя грань заготовки');
    assert((await menuText()).includes('Выступ цилиндром'));
    assert.strictEqual(await menuClick('Выступ цилиндром'), 'OK');
    await sleep(250);
    st = await evaluate('JSON.parse(localStorage.getItem("zagotovka3d-v4"))');
    assert.strictEqual(st.stock.elements.length, 1);
    assert.strictEqual(st.stock.elements[0].kind, 'boss');
    assert(st.stock.elements[0].x < 20, 'выступ слева от отверстия: ' + st.stock.elements[0].x);
    assert.strictEqual(await hidden('#faceMenu'), true);

    /* 4) выступ блокирует торцевание; сверление в другой точке добавляет операцию */
    await dblAt('ctop', 80, 20); await sleep(150);
    assert.strictEqual(await menuTitle(), 'Верхняя грань заготовки');
    assert.strictEqual(await menuClick('Торцевание верхней грани'), 'DISABLED');
    assert.strictEqual(await menuClick('Сверление Ø8.5 здесь'), 'OK');
    await sleep(200);
    st = await evaluate('JSON.parse(localStorage.getItem("zagotovka3d-v4"))');
    assert.strictEqual(st.ops.length, 3);
    assert.strictEqual(st.ops[2].type, 'hole');
    assert.strictEqual(st.ops[2].d, 8.5);
    assert(st.ops[2].x > 60 && st.ops[2].y < 30, 'сверление справа: ' + st.ops[2].x + ',' + st.ops[2].y);

    /* 5) УП считается: безопасная высота поднята выступом (Z25), ошибок нет */
    await click('#camGenerate'); await sleep(350);
    const msg = await text('#camMsg');
    assert(!msg.includes('✖'), msg);
    const code = await text('#gcodePreview');
    assert(code.includes('G0 Z25.000') && code.includes('G43 H'), 'безопасная высота с выступом: ' + code.split('\n').filter(l => /Z25|G43/.test(l)).join(' | '));

    /* 6) Escape закрывает меню */
    await dblAt('ctop', 0, 0); await sleep(150);
    assert.strictEqual(await hidden('#faceMenu'), false);
    await evaluate('window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }))'); await sleep(100);
    assert.strictEqual(await hidden('#faceMenu'), true);
    await click('#preset');
  });

  await test('магазин 24 ячейки: мини-окно тип → подтип → параметры, геометрия, поворот, правка, перестановка', async () => {
    await click('#preset'); await click('#clear'); await sleep(120);
    await clearMag();
    /* «Магазин станка» — полноценная страница tools.html; ссылка есть в карточке «Инструменты» и в шапке */
    assert.strictEqual(await evaluate('document.querySelector(".site-nav a[href=\\"tools.html\\"]") !== null'), true);
    assert.strictEqual(await evaluate('document.getElementById("openToolWindow").getAttribute("href")'), 'tools.html');
    await gotoTools();
    assert.strictEqual(await evaluate('document.querySelector(".site-nav a.active").textContent'), 'Магазин станка');
    assert.strictEqual(await hidden('#cardMagazine'), false);
    /* старого каталога и «Моих инструментов» нет */
    assert.strictEqual(await evaluate('document.getElementById("cardCatalog") === null && document.getElementById("cardLibrary") === null'), true);

    /* 24 ячейки, поворот кнопками и стрелками, выбранная ячейка на станции смены внизу */
    assert.strictEqual(await evaluate('document.querySelectorAll("#magDrum .mag-slot").length'), 24);
    assert.strictEqual(await text('#magSlotLabel'), 'Ячейка 1');
    const magAngle = () => evaluate('document.getElementById("magBody").dataset.angle');
    const magPocketT = k => evaluate(`document.querySelector("#magBody .mag-pockets [data-mg=\\"${k}\\"]").getAttribute("transform")`);
    const magT0 = await magPocketT(0);
    assert.strictEqual(await magAngle(), '180.0');
    await click('#magNext'); await sleep(600);
    assert.strictEqual(await text('#magSlotLabel'), 'Ячейка 2');
    const magT1 = await magPocketT(0);
    assert(magT1 !== magT0 && (await magAngle()) === '165.0', 'кольцо пазов должно повернуться вокруг оси цилиндра: ' + magT0 + ' -> ' + magT1 + ', угол ' + await magAngle());
    assert.strictEqual(await evaluate('document.querySelector("#magDrum .mag-slot.selected").dataset.slot'), '1');
    assert.strictEqual(await evaluate('document.querySelector("#magBody .mag-sel").getAttribute("data-mgsel")'), '1', 'подсветка выбранного паза');
    await click('#magPrev'); await sleep(600);
    assert.strictEqual(await text('#magSlotLabel'), 'Ячейка 1');
    await evaluate('window.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }))'); await sleep(600);
    assert.strictEqual(await text('#magSlotLabel'), 'Ячейка 2');
    await evaluate('window.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true }))'); await sleep(600);
    assert.strictEqual(await text('#magSlotLabel'), 'Ячейка 1');

    /* геометрия: цилиндр Ø300 × 100 в прямоугольной диметрии, торец к зрителю, отверстие Ø100, 24 паза 22×22 */
    assert.strictEqual(await evaluate('document.querySelector("#magBody svg").getAttribute("viewBox")'), '150 60 600 600');
    assert.strictEqual(await evaluate('document.querySelectorAll("#magBody .mag-cyl").length'), 1, 'корпус цилиндра');
    assert.strictEqual(await evaluate('document.querySelectorAll("#magBody .mag-hole").length'), 1, 'центральное отверстие Ø100 в середине торца');
    assert.strictEqual(await evaluate('document.querySelectorAll("#magBody .mag-pockets [data-mg]").length'), 24, '24 паза на торце');
    assert.strictEqual(await evaluate('document.querySelectorAll("#magBody .mag-tools [data-mg]").length'), 0, 'на пустом магазине инструментов нет');
    const magPos = await evaluate('(() => { const s = k => { const b = document.querySelector("#magDrum .mag-slot[data-slot=\\"" + k + "\\"]"); return { l: parseFloat(b.style.left), t: parseFloat(b.style.top) }; }; return { s0: s(0), s6: s(6), s12: s(12), s18: s(18) }; })()');
    assert(magPos.s0.t > 70 && magPos.s12.t < 30 && magPos.s6.l < 40 && magPos.s18.l > 60, 'паз 1 — снизу на станции смены, 7 слева, 13 сверху, 19 справа: ' + JSON.stringify(magPos));

    const magSelect = async slot => {
      await evaluate(`document.querySelector('#magDrum .mag-slot[data-slot="${slot}"]').click()`);
      await sleep(600);
    };

    /* тип → подтип → параметры: порядок групп в мини-окне и отмена */
    await click('#magAddTool'); await sleep(90);
    const dlgGroups = await evaluate('[...document.querySelectorAll("#magDlgBody [data-dlg-group] b")].map(b => b.textContent)');
    assert.deepStrictEqual(dlgGroups, ['Метчик', 'Сверло', 'Фреза', 'Резьбофреза']);
    await click('#magDlgBody [data-dlg-cancel]'); await sleep(60);
    assert.strictEqual(await hidden('#magDialog'), true);
    assert.strictEqual(await evaluate('JSON.parse(localStorage.getItem("zagotovka3d-v4")).tools.length'), 0);

    /* 1) фреза: подтипы по порядку; торцевая корпусная — Ø63, длина реж. части, пластины и R пластины */
    await click('#magAddTool'); await sleep(90);
    await evaluate('document.querySelector("#magDlgBody [data-dlg-group=\\"mill\\"]").click()'); await sleep(70);
    const millSubs = await evaluate('[...document.querySelectorAll("#magDlgBody [data-dlg-sub] b")].map(b => b.textContent)');
    assert.deepStrictEqual(millSubs, ['Концевая монолитная', 'Концевая корпусная', 'Фасочная 90°', 'Торцевая корпусная']);
    await evaluate('document.querySelector("#magDlgBody [data-dlg-sub=\\"mill-face-index\\"]").click()'); await sleep(70);
    assert((await text('#magDlgBody')).includes('Длина режущей части, мм'));
    assert.strictEqual(await evaluate('document.getElementById("dlg_d").value'), '63');
    assert.strictEqual(await evaluate('document.getElementById("dlg_cutLen").value'), '12');
    assert.strictEqual(await evaluate('document.querySelector("#magDlgBody label[for=dlg_rc]").textContent'), 'R пластины при вершине, мм');
    assert.strictEqual(await evaluate('document.getElementById("dlg_toolMat").value'), 'carbide', 'у пластинчатой фрезы по умолчанию твёрдый сплав');
    assert.deepStrictEqual(await evaluate('[...document.querySelectorAll("#dlg_toolMat option")].map(o => o.textContent)'), ['Твёрдый сплав', 'Быстрорежущая сталь']);
    assert.strictEqual(await evaluate('document.querySelector("#magDlgBody details.adv-params").open'), false, 'вылет и державка свёрнуты');
    await setVal('dlg_name', 'Фреза торцевая Ø50 своя', 'input');
    await setVal('dlg_d', '50', 'input');
    await setVal('dlg_cutLen', '14', 'input');
    await setVal('dlg_flutes', '5', 'input');
    await setVal('dlg_rc', '0.8', 'input');
    await click('[data-dlg-save]'); await sleep(160);
    let st = await evaluate('JSON.parse(localStorage.getItem("zagotovka3d-v4"))');
    assert.strictEqual(st.magazine[0], 'lib:u1');
    assert.strictEqual(st.tools.length, 1);
    assert.strictEqual(st.tools[0].kind, 'facemill');
    assert.strictEqual(st.tools[0].subtype, 'mill-face-index');
    assert.strictEqual(st.tools[0].name, 'Фреза торцевая Ø50 своя');
    assert.strictEqual(st.tools[0].d, 50);
    assert.strictEqual(st.tools[0].cutLen, 14);
    assert.strictEqual(st.tools[0].flutes, 5);
    assert.strictEqual(st.tools[0].rc, 0.8);
    assert.strictEqual(await evaluate('document.querySelector("#magBody .mag-tools [data-mg=\\"0\\"]").getAttribute("data-kind")'), 'facemill', 'торцевая нарисована телом вращения в пазу');
    assert((await text('#magInfo')).includes('L реж. 14') && (await text('#magInfo')).includes('Ø50'), await text('#magInfo'));
    assert.strictEqual(await evaluate('document.getElementById("magAddTool") === null'), true, 'у занятой ячейки нет «Добавить»');
    assert.strictEqual(await evaluate('document.getElementById("magEditTool") !== null && document.getElementById("magMoveTool") !== null'), true, 'у занятой ячейки — «Изменить инструмент» и «Переставить»');

    /* 2) сверло: подтипы; центровочное — угол 60° и радиус кончика 0.2 */
    await magSelect(4);
    await click('#magAddTool'); await sleep(90);
    await evaluate('document.querySelector("#magDlgBody [data-dlg-group=\\"drill\\"]").click()'); await sleep(70);
    const drillSubs = await evaluate('[...document.querySelectorAll("#magDlgBody [data-dlg-sub] b")].map(b => b.textContent)');
    assert.deepStrictEqual(drillSubs, ['Монолитное', 'Корпусное со сменными пластинами', 'Центровочное']);
    await evaluate('document.querySelector("#magDlgBody [data-dlg-sub=\\"drill-center\\"]").click()'); await sleep(70);
    assert.strictEqual(await evaluate('document.getElementById("dlg_d").value'), '5');
    assert.strictEqual(await evaluate('document.getElementById("dlg_cutLen").value'), '10');
    assert.strictEqual(await evaluate('document.getElementById("dlg_tipAngle").value'), '60');
    assert.strictEqual(await evaluate('document.getElementById("dlg_tipR").value'), '0.2');
    assert.strictEqual(await evaluate('document.querySelector("#magDlgBody label[for=dlg_tipR]").textContent'), 'Радиус на кончике, мм');
    assert.strictEqual(await evaluate('document.getElementById("dlg_pitch") === null'), true);
    assert.strictEqual(await evaluate('document.getElementById("dlg_toolMat").value'), 'hss', 'у центровочного сверла по умолчанию HSS');
    await setVal('dlg_name', 'Центровочное Ø5', 'input');
    await setVal('dlg_tipR', '0.35', 'input');
    await setVal('dlg_toolMat', 'carbide', 'change');
    await click('[data-dlg-save]'); await sleep(160);
    st = await evaluate('JSON.parse(localStorage.getItem("zagotovka3d-v4"))');
    assert.strictEqual(st.magazine[4], 'lib:u2');
    assert.strictEqual(st.tools[1].kind, 'drill');
    assert.strictEqual(st.tools[1].subtype, 'drill-center');
    assert.strictEqual(st.tools[1].toolMat, 'carbide', 'выбранный материал сохранился');
    assert.strictEqual(st.tools[1].tipAngle, 60);
    assert.strictEqual(st.tools[1].tipR, 0.35);
    assert.strictEqual(st.tools[1].cutLen, 10);
    assert.strictEqual(await evaluate('document.querySelector("#magBody .mag-tools [data-mg=\\"4\\"]").getAttribute("data-kind")'), 'drill');

    /* 3) метчик: подтипы и поле шага (без зубьев/радиуса); фасочная — угол фаски */
    await magSelect(6);
    await click('#magAddTool'); await sleep(90);
    await evaluate('document.querySelector("#magDlgBody [data-dlg-group=\\"tap\\"]").click()'); await sleep(70);
    const tapSubs = await evaluate('[...document.querySelectorAll("#magDlgBody [data-dlg-sub] b")].map(b => b.textContent)');
    assert.deepStrictEqual(tapSubs, ['Машинный', 'Машинный, спиральная канавка']);
    await evaluate('document.querySelector("#magDlgBody [data-dlg-sub=\\"tap-machine\\"]").click()'); await sleep(70);
    assert.strictEqual(await evaluate('document.getElementById("dlg_d").value'), '6');
    assert.strictEqual(await evaluate('document.getElementById("dlg_pitch").value'), '1');
    assert.strictEqual(await evaluate('document.getElementById("dlg_flutes") === null'), true, 'у метчика нет поля зубьев');
    await setVal('dlg_pitch', '1.25', 'input');
    await setVal('dlg_cutLen', '28', 'input');
    await click('[data-dlg-save]'); await sleep(160);
    st = await evaluate('JSON.parse(localStorage.getItem("zagotovka3d-v4"))');
    assert.strictEqual(st.magazine[6], 'lib:u3');
    assert.strictEqual(st.tools[2].kind, 'tap');
    assert.strictEqual(st.tools[2].pitch, 1.25);
    assert.strictEqual(st.tools[2].cutLen, 28);
    assert.strictEqual(st.tools[2].name, 'Метчик M6×1.25', 'имя по умолчанию для метчика: ' + st.tools[2].name);
    await magSelect(8);
    await addMagTool('mill', 'mill-chamfer-90', { angle: 60, d: 12, name: 'Фаска 60° Ø12' });
    st = await evaluate('JSON.parse(localStorage.getItem("zagotovka3d-v4"))');
    assert.strictEqual(st.tools[3].kind, 'chamfer');
    assert.strictEqual(st.tools[3].angle, 60);
    assert.strictEqual(st.tools[3].d, 12);
    assert((await text('#magTopSum')).includes('4 из 24'), await text('#magTopSum'));

    /* «Изменить инструмент»: ячейка 1 — меняем Ø/длину реж. части, затем удаляем из ячейки */
    await magSelect(0);
    await click('#magEditTool'); await sleep(100);
    assert.strictEqual(await hidden('#magDialog'), false);
    assert.strictEqual(await evaluate('document.getElementById("dlg_d").value'), '50');
    await setVal('dlg_d', '40', 'input');
    await setVal('dlg_cutLen', '12', 'input');
    await click('[data-dlg-save]'); await sleep(160);
    st = await evaluate('JSON.parse(localStorage.getItem("zagotovka3d-v4"))');
    assert.strictEqual(st.tools[0].d, 40);
    assert.strictEqual(st.tools[0].cutLen, 12);
    await click('#magEditTool'); await sleep(90);
    await click('[data-dlg-remove]'); await sleep(160);
    st = await evaluate('JSON.parse(localStorage.getItem("zagotovka3d-v4"))');
    assert.strictEqual(st.magazine[0], null);
    assert((st.tools || []).some(t => t.id === 'u1'), 'инструмент остался в библиотеке');
    assert.strictEqual(await evaluate('document.getElementById("magAddTool") !== null'), true);
    assert((await text('#magTopSum')).includes('3 из 24'), await text('#magTopSum'));

    /* «Переставить»: ячейка 5 → свободная ячейка 3, затем обратно */
    await magSelect(4);
    await click('#magMoveTool'); await sleep(80);
    assert.strictEqual(await evaluate('document.getElementById("magMoveCancel") !== null && document.getElementById("magActions").textContent.includes("Переставить")'), true, 'режим перестановки');
    await evaluate('document.querySelector("#magDrum .mag-slot[data-slot=\\"2\\"]").click()'); await sleep(600);
    st = await evaluate('JSON.parse(localStorage.getItem("zagotovka3d-v4"))');
    assert.strictEqual(st.magazine[2], 'lib:u2');
    assert.strictEqual(st.magazine[4], null);
    assert.strictEqual(await text('#magSlotLabel'), 'Ячейка 3');
    await click('#magMoveTool'); await sleep(60);
    await evaluate('document.querySelector("#magDrum .mag-slot[data-slot=\\"4\\"]").click()'); await sleep(600);
    st = await evaluate('JSON.parse(localStorage.getItem("zagotovka3d-v4"))');
    assert.strictEqual(st.magazine[4], 'lib:u2');
    assert.strictEqual(st.magazine[2], null);

    /* «Переставить» на занятую ячейку: подтверждение и обмен местами */
    await magSelect(4);
    await click('#magMoveTool'); await sleep(60);
    let sw = await evaluate(`(() => {
      const orig = window.confirm; let msg = null;
      window.confirm = m => { msg = m; return false; };
      try { document.querySelector('#magDrum .mag-slot[data-slot="6"]').click(); } finally { window.confirm = orig; }
      const s = JSON.parse(localStorage.getItem('zagotovka3d-v4'));
      return { msg, s4: s.magazine[4], s6: s.magazine[6], move: document.getElementById('magMoveCancel') !== null };
    })()`);
    assert(sw.msg && sw.msg.includes('Ячейка 7 занята') && sw.msg.includes('Поменять инструменты местами'), JSON.stringify(sw));
    assert.strictEqual(sw.s4, 'lib:u2');
    assert.strictEqual(sw.s6, 'lib:u3');
    assert.strictEqual(sw.move, true, 'после отмены режим перестановки остаётся');
    sw = await evaluate(`(() => {
      const orig = window.confirm; window.confirm = () => true;
      try { document.querySelector('#magDrum .mag-slot[data-slot="6"]').click(); } finally { window.confirm = orig; }
      const s = JSON.parse(localStorage.getItem('zagotovka3d-v4'));
      return { s4: s.magazine[4], s6: s.magazine[6], label: document.getElementById('magSlotLabel').textContent };
    })()`);
    assert.strictEqual(sw.s4, 'lib:u3');
    assert.strictEqual(sw.s6, 'lib:u2');
    assert.strictEqual(sw.label, 'Ячейка 7');

    /* каталожный инструмент в ячейке при правке становится своей копией */
    await evaluate('(() => { const k = "zagotovka3d-v4"; const s = JSON.parse(localStorage.getItem(k)); s.magazine[10] = "cat:tap-m6"; localStorage.setItem(k, JSON.stringify(s)); })()');
    await send('Page.reload'); await sleep(900);
    await magSelect(10);
    await click('#magEditTool'); await sleep(100);
    assert.strictEqual(await evaluate('document.getElementById("dlg_pitch").value'), '1');
    await setVal('dlg_name', 'Метчик M6 изменённый', 'input');
    await setVal('dlg_cutLen', '26', 'input');
    await click('[data-dlg-save]'); await sleep(160);
    st = await evaluate('JSON.parse(localStorage.getItem("zagotovka3d-v4"))');
    assert(st.magazine[10] && st.magazine[10].startsWith('lib:'), 'каталожный инструмент после правки стал своей копией: ' + st.magazine[10]);
    const editedId = st.magazine[10].slice(4);
    const editedTool = (st.tools || []).find(t => t.id === editedId);
    assert(editedTool && editedTool.kind === 'tap' && editedTool.cutLen === 26 && editedTool.name === 'Метчик M6 изменённый', JSON.stringify(editedTool));

    /* всё сохраняется после перезагрузки; страница магазина пишет в то же хранилище, что и обработка */
    await send('Page.reload'); await sleep(900);
    st = await evaluate('JSON.parse(localStorage.getItem("zagotovka3d-v4"))');
    assert.strictEqual(st.magazine[10], 'lib:' + editedId);
    assert.strictEqual(st.magazine[8], 'lib:u4');
    await gotoApp();
    assert((await text('#toolsMagSum')).includes('4/24'), await text('#toolsMagSum'));
    await click('#preset');
  });

  await test('шапка УП: имя программы, сводка переходов/инструментов, ячейки магазина, минимальный Z', async () => {
    await click('#preset'); await sleep(150);
    const setTno = (key, v) => evaluate(`(() => { const inp = document.querySelector('#toolsList [data-tno="${key}"]'); inp.value = ${JSON.stringify(String(v))}; inp.dispatchEvent(new Event('change', { bubbles: true })); return inp.value; })()`);
    await setTno('cat:mill-8', '10'); await sleep(150);
    await evaluate('(() => { const k = "zagotovka3d-v4"; const s = JSON.parse(localStorage.getItem(k)); s.magazine = Array(24).fill(null); s.magazine[0] = "cat:mill-8"; s.magazine[4] = "cat:drill-8.5"; localStorage.setItem(k, JSON.stringify(s)); })()');
    await send('Page.reload'); await sleep(900); await enterProject();
    await setVal('progNo', '7', 'input');
    await setVal('progName', 'Плита 12', 'input');
    await sleep(150);
    await click('#camGenerate'); await sleep(250);
    const msg = await text('#camMsg');
    assert(!msg.includes('✖'), msg);
    const code = await text('#gcodePreview');
    const head = code.split('\n').slice(0, 10).join('\n');
    assert(code.includes('O0007 (PLITA 12)'), head);
    assert(code.includes('(FANUC 0I-MF PLUS WCS G54 MM/MIN)'), head);
    assert(code.includes('(OPS 1 DRILL T1; 2 DRILL T1; 3 DRILL T1)'), head);
    assert(code.includes('(OPS 4 DRILL T1; 5 POCKET T10)'), head);
    assert(code.includes('(TOOLS T1/S5 DRILL D8.50)'), head);
    assert(code.includes('(TOOLS T10/S1 ENDMILL D8.00)'), head);
    assert(code.includes('(MIN Z -13.000)'), head);
    assert(code.split('\n').filter(l => l.startsWith('(') && l.endsWith(')')).every(l => l.length <= 40), 'комментарии Fanuc не длиннее 40 знаков: ' + head);
    assert(code.includes('G21 G17 G40 G49 G80 G90 G94'));
    /* магазин и шапка сохраняются после перезагрузки */
    await send('Page.reload'); await sleep(900); await enterProject();
    const st = await evaluate('JSON.parse(localStorage.getItem("zagotovka3d-v4"))');
    assert.strictEqual(st.magazine[0], 'cat:mill-8');
    assert.strictEqual(st.magazine[4], 'cat:drill-8.5');
    assert.strictEqual(st.programNo, 7);
    assert.strictEqual(st.programName, 'Плита 12');
    assert.strictEqual(await evaluate('document.getElementById("progNo").value'), '7');
    assert.strictEqual(await evaluate('document.getElementById("progName").value'), 'Плита 12');
    await click('#preset');
  });

  await test('аудит: фокус в источнике, срез ступени на всю глубину, сохранение отверстий в эскизе', async () => {
    await click('#preset'); await click('#clear'); await sleep(100);
    /* отверстие-операция + фаска по ссылке на неё */
    await click('#addHole');
    await opSet(0, 'x', '20'); await opSet(0, 'y', '15');
    await click('#addChamferHole'); await sleep(150);
    await click('#projectSteps button[data-step="machining"]');
    assert.strictEqual(await cards(), 2);
    assert.strictEqual(await evaluate('document.querySelectorAll("#ops .op-card")[1].querySelector("select[data-k=holeRef]").value'), 'op:0');
    /* правка X отверстия-источника не должна пересоздавать карточки и терять фокус */
    const res = await evaluate(`(() => {
      const src = document.querySelectorAll('#ops .op-card')[0].querySelector('[data-k="x"]');
      src.focus();
      src.value = '13'; src.dispatchEvent(new Event('input', { bubbles: true }));
      const active1 = document.activeElement === src;
      const sameNode = document.querySelectorAll('#ops .op-card')[0].querySelector('[data-k="x"]') === src;
      const linked1 = document.querySelectorAll('#ops .op-card')[1].querySelector('[data-k="x"]').value;
      src.value = '35'; src.dispatchEvent(new Event('input', { bubbles: true }));
      const active2 = document.activeElement === src;
      const linked2 = document.querySelectorAll('#ops .op-card')[1].querySelector('[data-k="x"]').value;
      return { active1, active2, sameNode, linked1, linked2, cards: document.querySelectorAll('#ops .op-card').length };
    })()`);
    assert.deepStrictEqual(res, { active1: true, active2: true, sameNode: true, linked1: '13', linked2: '35', cards: 2 });
    assert((await summary()).includes('Фаска отверстия: X 35  Y 15  Ø8.5 (Оп 1'), await summary());

    /* ступень на всю глубину отверстия рисуется как ступень (верхний Ø не теряется) */
    const secs = await evaluate(`(() => window.ZagViews.holeSections({ x:0, y:0, d:10, depth:5, through:false, steps:[{ d:14, depth:5 }] }, { z0:-12, z1:0 }))()`);
    assert.deepStrictEqual(secs, [{ d:14, zTop:0, zBot:-5 }]);
    const secsThr = await evaluate(`(() => window.ZagViews.holeSections({ x:0, y:0, d:10, depth:5, through:true, steps:[{ d:14, depth:12 }] }, { z0:-12, z1:0 }))()`);
    assert.deepStrictEqual(secsThr, [{ d:14, zTop:0, zBot:-12 }]);

    /* перерисовка заготовки по эскизу сохраняет готовые отверстия */
    await click('#projectSteps button[data-step="stock"]');
    await click('#preset'); await click('#clear'); await sleep(100);
    await click('.shape-tiles .tile[data-shape="prism"]'); await sleep(120);
    await setVal('sketchTool', 'rect', 'change');
    await sketchClick(0, 0); await sketchClick(80, 40); await sleep(60);
    assert.strictEqual(await evaluate('document.getElementById("sketchCreate").disabled'), false);
    await click('#sketchCreate'); await sleep(200);
    const st = await evaluate('JSON.parse(localStorage.getItem("zagotovka3d-v4"))');
    assert.strictEqual(st.stock.shape, 'prism');
    assert.strictEqual(st.stock.holes.length, 1, 'готовое отверстие должно сохраниться');
    assert.strictEqual(st.stock.holes[0].d, 20);
    assert.strictEqual(await shCards(), 1);
    assert(await warnHidden(), 'новая заготовка 80×40 с отверстием в (50; 30) валидна: ' + await warn());
    await click('#preset');
  });

  await test('виды спереди/слева с новыми операциями не ломаются', async () => {
    await click('#preset');
    await click('#clear');
    for (const id of ['#addFace', '#addSlot', '#addChamferOuter', '#addChamferHole']) await click(id);
    await click('#camGenerate');
    assert.strictEqual(await evaluate('document.getElementById("viewBtnLabel").textContent'), 'Вид сверху');
    await click('#viewBtn'); await sleep(150);
    assert.strictEqual(await evaluate('document.getElementById("viewBtnLabel").textContent'), 'Вид спереди');
    assert((await canvasInk('ctop')) > 10);
    await click('#viewBtn'); await sleep(150);
    assert.strictEqual(await evaluate('document.getElementById("viewBtnLabel").textContent'), 'Вид слева');
    assert((await canvasInk('ctop')) > 10);
    await click('#viewBtn'); await sleep(150);
    assert.strictEqual(await evaluate('document.getElementById("viewBtnLabel").textContent'), 'Вид сверху');
    await click('#preset');
  });

  await test('безопасность: HTML в именах/программе из состояния экранируется (нет XSS)', async () => {
    await click('#preset'); await sleep(120);
    const payload = '<img src=x onerror="window.__xss=1">';
    await evaluate(`(() => {
      const k = 'zagotovka3d-v4';
      const s = JSON.parse(localStorage.getItem(k));
      s.programNo = 7;
      s.programName = ${JSON.stringify(payload)};
      s.tools = [{ id: 'u1', kind: 'endmill', subtype: 'mill-end-solid', name: ${JSON.stringify(payload)}, d: 10, flutes: 4, cutLen: 25, stickout: 60, holderD: 42, holderLen: 50, rc: 0.5, code: ${JSON.stringify(payload)} }];
      s.ops[4].toolId = 'u1'; s.ops[4].toolD = 10;
      s.magazine = Array(24).fill(null); s.magazine[0] = 'lib:u1';
      localStorage.setItem(k, JSON.stringify(s));
    })()`);
    await send('Page.reload'); await sleep(900); await enterProject();
    assert.strictEqual(await evaluate('window.__xss === undefined'), true, 'скрипт из имени не выполнился на странице обработки');
    assert((await text('#toolsList')).includes('<img src=x'), 'имя показано текстом: ' + await text('#toolsList'));
    assert.strictEqual(await evaluate('document.querySelectorAll("#toolsList img").length'), 0, 'в списке инструментов не появилось img из имени');
    await click('#camGenerate'); await sleep(200);
    assert.strictEqual(await evaluate('window.__xss === undefined'), true, 'скрипт не выполнился после генерации УП');
    assert((await text('#gcodePreview')).includes('O0007'), 'шапка УП собрана: ' + (await text('#gcodePreview')).slice(0, 120));

    await gotoTools();
    assert.strictEqual(await evaluate('window.__xss === undefined'), true, 'скрипт из имени не выполнился в магазине');
    assert.strictEqual(await evaluate('document.querySelectorAll("#cardMagazine img").length'), 0, 'в магазине не появилось img из имени');
    const slotTxt = await text('#magDrum .mag-slot[data-slot="0"]');
    assert(slotTxt.includes('<img src=x'), 'имя в ячейке — текст: ' + slotTxt);
    await click('#magEditTool'); await sleep(100);
    assert.strictEqual(await evaluate('window.__xss === undefined'), true, 'скрипт не выполнился в мини-окне');
    assert.strictEqual(await evaluate('document.querySelectorAll("#magDlgBody img").length'), 0, 'в мини-окне не появилось img из имени');
    assert((await evaluate('document.getElementById("dlg_name").value')).includes('<img src=x'));
    await click('[data-dlg-cancel]'); await sleep(60);
    await gotoApp();
    await click('#preset'); await sleep(120);
  });

  await test('CAM: глухое отверстие — глубина по низу диаметра и по кончику сверла', async () => {
    await click('#preset'); await click('#clear'); await sleep(120);
    await click('#addHole'); await sleep(150);
    await opSet(0, 'x', '50'); await opSet(0, 'y', '30'); await opSet(0, 'd', '8.5');
    await opSet(0, 'through', false); await sleep(120);
    await opSet(0, 'depth', '5'); await sleep(120);
    /* по умолчанию — по низу диаметра (кончик не считаем) */
    assert.strictEqual(await evaluate('document.querySelector("#ops .op-card select[data-k=depthMode]").value'), 'cyl');
    await click('#camGenerate'); await sleep(200);
    let code = await text('#gcodePreview');
    const cone = 4.25 / Math.tan(118 * Math.PI / 360);
    const zCyl = (-5 - cone).toFixed(3);
    assert(code.includes('G98 G81 X50.000 Y30.000 Z' + zCyl), code.split('\n').filter(l => /G8[13]/.test(l)).join(' | '));
    /* переключаем на глубину по кончику сверла — сверло доходит ровно до Z-5 */
    await opSet(0, 'depthMode', 'tip'); await sleep(120);
    assert.strictEqual(await evaluate('JSON.parse(localStorage.getItem("zagotovka3d-v4")).ops[0].depthMode'), 'tip');
    await click('#camGenerate'); await sleep(200);
    code = await text('#gcodePreview');
    assert(code.includes('G98 G81 X50.000 Y30.000 Z-5.000'), code.split('\n').filter(l => /G8[13]/.test(l)).join(' | '));
    /* сквозное отверстие — выбор режима глубины недоступен */
    await opSet(0, 'through', true); await sleep(120);
    assert.strictEqual(await evaluate('document.querySelector("#ops .op-card select[data-k=depthMode]").disabled'), true);
    await click('#preset');
  });

  await test('дерево заготовки: скругление и фаска рёбер бруска', async () => {
    await click('#preset'); await click('#clear');
    await click('#projectSteps button[data-step="stock"]'); await sleep(80);
    assert.strictEqual(await hidden('#treeEdges'), false, 'поля кромок видны у бруска');
    assert.strictEqual(await evaluate('document.getElementById("treeFillet").value'), '6');
    assert.strictEqual(await evaluate('document.getElementById("treeChamfer").value'), '0');
    await setVal('treeChamfer', '5'); await sleep(100);
    let st = await evaluate('JSON.parse(localStorage.getItem("zagotovka3d-v4"))');
    assert.strictEqual(st.stock.c, 5); assert.strictEqual(st.stock.r, 0);
    assert.strictEqual(await evaluate('document.getElementById("treeFillet").value'), '0');
    assert((await text('#treeBaseLabel')).includes('C5'), await text('#treeBaseLabel'));
    assert((await text('#stockSum')).includes('C5'));
    assert((await summary()).includes(', C5'));
    await setVal('treeFillet', '4'); await sleep(100);
    st = await evaluate('JSON.parse(localStorage.getItem("zagotovka3d-v4"))');
    assert.strictEqual(st.stock.c, 0); assert.strictEqual(st.stock.r, 4);
    assert.strictEqual(await evaluate('document.getElementById("treeChamfer").value'), '0');
    assert((await text('#treeBaseLabel')).includes('R4'), await text('#treeBaseLabel'));
    assert((await canvasInk('c3d')) > 20);
    /* смена формы скрывает кромки, возврат к бруску сбрасывает их к значениям новой формы */
    await click('[data-shape="cyl"]'); await sleep(100);
    assert.strictEqual(await hidden('#treeEdges'), true);
    await click('[data-shape="box"]'); await sleep(100);
    st = await evaluate('JSON.parse(localStorage.getItem("zagotovka3d-v4"))');
    assert.strictEqual(st.stock.r, 6); assert.strictEqual(st.stock.c, 0);
    await click('#preset');
  });

  await test('дерево заготовки: основа, вырез по контуру и правка точек', async () => {
    await click('#preset'); await click('#clear');
    await click('#projectSteps button[data-step="stock"]'); await sleep(80);
    assert((await text('#modelTree')).includes('Дерево построения заготовки'));
    assert((await text('#treeBaseLabel')).includes('Брусок 100×60×12'));
    /* высота и сдвиг по Z обновляют дерево и модель */
    await setVal('sz', '20'); await sleep(80);
    assert((await text('#treeBaseLabel')).includes('×20'), await text('#treeBaseLabel'));
    await click('#projectSteps button[data-step="coords"]');
    await setVal('zShift', '10'); await sleep(100);
    let zs = await evaluate('JSON.parse(localStorage.getItem("zagotovka3d-v4"))');
    assert.strictEqual(zs.origin.zShift, 10);
    await setVal('zShift', '0'); await sleep(80);
    zs = await evaluate('JSON.parse(localStorage.getItem("zagotovka3d-v4"))');
    assert.strictEqual(zs.origin.zShift, undefined);
    await click('#projectSteps button[data-step="stock"]');
    await setVal('sz', '12'); await sleep(60);
    await click('#addContourCut'); await sleep(120);
    assert.strictEqual(await hidden('#sketchPanel'), false, 'должен открыться эскиз контура');
    assert((await text('#sketchTitle')).includes('Вырез по контуру'));
    await setVal('sketchTool', 'rect', 'change');
    /* начало координат эскиза совпадает с центром заготовки (50; 30): рисуем прямоугольник (20;20)-(60;40) */
    await sketchClick(-30, -10); await sketchClick(10, 10); await sleep(80);
    assert.strictEqual(await evaluate('document.getElementById("sketchCreate").disabled'), false);
    await setVal('sketchH', '4');
    await click('#sketchCreate'); await sleep(160);
    let st = await evaluate('JSON.parse(localStorage.getItem("zagotovka3d-v4"))');
    let el = st.stock.elements[0];
    assert(el && el.shape === 'prism' && el.kind === 'cut' && el.points.length === 4, JSON.stringify(el));
    assert.strictEqual(el.depth, 4);
    assert(el.points.some(p => p.x === 20 && p.y === 20) && el.points.some(p => p.x === 60 && p.y === 40), JSON.stringify(el.points));
    assert((await text('#stockElements')).includes('Контур: X,Y'), await text('#stockElements'));
    await evaluate(`(() => { const ta = document.querySelector('#stockElements textarea[data-k="points"]'); ta.value = '20, 20; 80, 20; 80, 40; 20, 40'; ta.dispatchEvent(new Event('change', { bubbles: true })); })()`);
    await sleep(100);
    st = await evaluate('JSON.parse(localStorage.getItem("zagotovka3d-v4"))');
    el = st.stock.elements[0];
    assert.strictEqual(el.points[2].x, 80);
    assert.strictEqual(el.points[2].y, 40);
    assert((await canvasInk('c3d')) > 20);
    /* выключение и включение элемента в дереве */
    await click('#stockElements [data-etoggle]'); await sleep(100);
    st = await evaluate('JSON.parse(localStorage.getItem("zagotovka3d-v4"))');
    assert.strictEqual(st.stock.elements[0].disabled, true);
    assert.strictEqual(await evaluate('document.querySelector("#stockElements .el-card").classList.contains("off")'), true);
    await click('#stockElements [data-etoggle]'); await sleep(100);
    st = await evaluate('JSON.parse(localStorage.getItem("zagotovka3d-v4"))');
    assert.strictEqual(st.stock.elements[0].disabled, undefined);
    await evaluate('document.querySelector("#stockElements [data-del]").click()'); await sleep(100);
    assert.strictEqual(await elCards(), 0);
    await click('#preset');
  });

  await test('боковой вырез: эскиз на грани, список в дереве, включение и удаление', async () => {
    await click('#preset'); await click('#clear');
    await click('#projectSteps button[data-step="stock"]'); await sleep(80);
    await click('#addSideCut'); await sleep(120);
    assert.strictEqual(await hidden('#sketchPanel'), false);
    assert((await text('#sketchTitle')).includes('Боковой вырез'));
    assert.strictEqual(await hidden('#sketchSideOpts'), false);
    assert.strictEqual(await evaluate('document.getElementById("sketchSide").value'), 'front');
    await setVal('sketchTool', 'rect', 'change');
    /* центр проекции переда: X 50, Z -6; рисуем (40;-11)-(60;-1) */
    await sketchClick(-10, -5); await sketchClick(10, 5); await sleep(80);
    await setVal('sketchH', '4');
    await click('#sketchCreate'); await sleep(160);
    const st = await evaluate('JSON.parse(localStorage.getItem("zagotovka3d-v4"))');
    assert(Array.isArray(st.stock.sideFeatures) && st.stock.sideFeatures.length === 1, JSON.stringify(st.stock.sideFeatures));
    const f = st.stock.sideFeatures[0];
    assert.strictEqual(f.kind, 'cut'); assert.strictEqual(f.side, 'front'); assert.strictEqual(f.depth, 4);
    assert.strictEqual(f.points.length, 4);
    assert((await text('#stockSideFeatures')).includes('Боковой вырез'));
    assert((await summary()).includes('Боковые элементы заготовки'), await summary());
    assert((await canvasInk('c3d')) > 20);
    /* правка бокового элемента прямо в дереве: глубина, профиль, грань */
    await evaluate(`(() => { const el = document.querySelector('#stockSideFeatures [data-sk="depth"]'); el.value = '6'; el.dispatchEvent(new Event('input', { bubbles: true })); })()`);
    await sleep(100);
    let sEdit = await evaluate('JSON.parse(localStorage.getItem("zagotovka3d-v4"))');
    assert.strictEqual(sEdit.stock.sideFeatures[0].depth, 6, 'глубина бокового выреза правится');
    await evaluate(`(() => { const el = document.querySelector('#stockSideFeatures textarea[data-sk="points"]'); el.value = '10, -8; 30, -8; 30, -2; 10, -2'; el.dispatchEvent(new Event('change', { bubbles: true })); })()`);
    await sleep(120);
    sEdit = await evaluate('JSON.parse(localStorage.getItem("zagotovka3d-v4"))');
    assert.strictEqual(sEdit.stock.sideFeatures[0].points.length, 4);
    assert.strictEqual(sEdit.stock.sideFeatures[0].points[0].x, 10);
    await evaluate(`(() => { const el = document.querySelector('#stockSideFeatures select[data-sk="side"]'); el.value = 'back'; el.dispatchEvent(new Event('change', { bubbles: true })); })()`);
    await sleep(120);
    sEdit = await evaluate('JSON.parse(localStorage.getItem("zagotovka3d-v4"))');
    assert.strictEqual(sEdit.stock.sideFeatures[0].side, 'back', 'грань бокового элемента правится');
    await click('#stockSideFeatures [data-stoggle]'); await sleep(100);
    let s2 = await evaluate('JSON.parse(localStorage.getItem("zagotovka3d-v4"))');
    assert.strictEqual(s2.stock.sideFeatures[0].disabled, true);
    assert(!(await summary()).includes('Боковые элементы заготовки'));
    await click('#stockSideFeatures [data-sdel]'); await sleep(100);
    s2 = await evaluate('JSON.parse(localStorage.getItem("zagotovka3d-v4"))');
    assert(!s2.stock.sideFeatures || s2.stock.sideFeatures.length === 0);
    await click('#preset');
  });

  await test('зажим: отдельный экран, диметрия тисков, поворот X/Y/Z и рисование прижимов', async () => {
    await click('#preset'); await click('#clear');
    await click('#projectSteps button[data-step="fixture"]'); await sleep(120);
    assert.strictEqual(await evaluate('document.getElementById("cardStock").classList.contains("step-off")'), true);
    assert.strictEqual(await evaluate('document.getElementById("cardFixture").classList.contains("step-off")'), false);
    assert((await text('#stepIntro')).includes('Шаг 2 · Зажим'));
    assert.strictEqual(await evaluate('document.getElementById("stepCount").textContent'), 'Шаг 2 из 5');
    await click('#cardFixture [data-fixture="vise"]'); await sleep(120);
    assert.strictEqual(await hidden('#fixtureVise'), false);
    assert((await canvasInk('c3d')) > 25, 'в диметрии должны быть видны стол, тиски и заготовка');
    assert((await text('#viseInfo')).includes('Безопасная высота Z'), await text('#viseInfo'));
    assert((await text('#viseInfo')).includes('губок'), await text('#viseInfo'));
    let rot = await evaluate('JSON.parse(localStorage.getItem("zagotovka3d-v4")).fixture.vise.rot');
    assert.deepStrictEqual(rot, { x: 0, y: 0, z: 0 });
    await click('#cardFixture [data-rot="x"]'); await sleep(80);
    await click('#cardFixture [data-rot="y"]'); await sleep(80);
    await click('#cardFixture [data-rot="z"]'); await sleep(80);
    rot = await evaluate('JSON.parse(localStorage.getItem("zagotovka3d-v4")).fixture.vise.rot');
    assert.deepStrictEqual(rot, { x: 90, y: 90, z: 90 });
    assert((await text('#stockRotInfo')).includes('X 90° · Y 90° · Z 90°'));
    await click('#stockRotReset'); await sleep(80);
    rot = await evaluate('JSON.parse(localStorage.getItem("zagotovka3d-v4")).fixture.vise.rot');
    assert.deepStrictEqual(rot, { x: 0, y: 0, z: 0 });

    /* рисуем прижим мышью поверх заготовки на виде сверху */
    await setVal('clampDrawH', '15');
    await click('#drawClamp'); await sleep(100);
    assert.strictEqual(await hidden('#drawClampHint'), false);
    const drag = await evaluate(`(() => {
      const c = document.getElementById('ctop'); const r = c.getBoundingClientRect();
      const s = JSON.parse(localStorage.getItem('zagotovka3d-v4')); const g = window.ZagModel.geom(s);
      const fd = window.ZagFixtureDraw.plan(s, g);
      let bx0=g.x0, bx1=g.x1, by0=g.y0, by1=g.y1;
      window.ZagFixtureDraw.topPoints(fd).forEach(p => { bx0=Math.min(bx0,p.x); bx1=Math.max(bx1,p.x); by0=Math.min(by0,p.y); by1=Math.max(by1,p.y); });
      const padL=58, padR=70, padT=64, padB=46;
      const availW=Math.max(40,r.width-padL-padR), availH=Math.max(40,r.height-padT-padB);
      const bw=bx1-bx0, bh=by1-by0; const scale=Math.min(availW/bw, availH/bh);
      const x0s=padL+(availW-bw*scale)/2, yTopS=padT+(availH-bh*scale)/2;
      const ox=x0s-bx0*scale, oy=yTopS+by1*scale;
      const P=(x,y)=>({x:r.left+ox+x*scale, y:r.top+oy-y*scale});
      return { from:P(10,10), to:P(90,50) };
    })()`);
    await send('Input.dispatchMouseEvent', { type:'mouseMoved', x: drag.from.x, y: drag.from.y, button:'none' });
    await send('Input.dispatchMouseEvent', { type:'mousePressed', x: drag.from.x, y: drag.from.y, button:'left', clickCount:1 });
    await send('Input.dispatchMouseEvent', { type:'mouseMoved', x: drag.to.x, y: drag.to.y, button:'left', buttons:1 });
    await send('Input.dispatchMouseEvent', { type:'mouseReleased', x: drag.to.x, y: drag.to.y, button:'left', clickCount:1 });
    await sleep(150);
    assert.strictEqual(await evaluate('document.querySelectorAll("#visePads .clamp-row").length'), 1);
    assert.strictEqual(await evaluate('document.querySelectorAll("#clamps .clamp-row").length'), 0, 'подкладки не должны попадать в прижимы сверху');
    let stPad = await evaluate('JSON.parse(localStorage.getItem("zagotovka3d-v4"))');
    let pad = stPad.fixture.parallels[0];
    assert(pad.w === 80 && pad.d === 40 && pad.x === 50 && pad.y === 30, JSON.stringify(pad));
    assert.strictEqual(stPad.fixture.parallelH, 15);
    assert.strictEqual(stPad.fixture.vise.gap, 15, 'высота подкладок поднимает заготовку на 15 мм');
    assert.strictEqual(await hidden('#drawClampHint'), true);
    assert.strictEqual(await evaluate('document.querySelector("#visePads input[data-pk=h]").value'), '15');
    /* поднимаем подкладки на 60 мм: заготовка 12 мм выступает над губками на 17 мм */
    await setVal('clampDrawH', '60'); await sleep(100);
    stPad = await evaluate('JSON.parse(localStorage.getItem("zagotovka3d-v4"))');
    assert.strictEqual(stPad.fixture.parallelH, 60);
    assert.strictEqual(stPad.fixture.vise.gap, 60, 'поле зазора синхронизируется с высотой подкладок');
    assert((await text('#viseInfo')).includes('Вылет заготовки над тисками'), await text('#viseInfo'));
    assert((await text('#viseInfo')).includes('17'), await text('#viseInfo'));
    /* правим высоту подкладки в списке */
    await evaluate(`(() => { const el = document.querySelector('#visePads input[data-pk="h"]'); el.value = '25'; el.dispatchEvent(new Event('input', { bubbles:true })); })()`);
    await sleep(80);
    stPad = await evaluate('JSON.parse(localStorage.getItem("zagotovka3d-v4"))');
    assert.strictEqual(stPad.fixture.parallelH, 25);
    assert.strictEqual(stPad.fixture.vise.gap, 25);
    const geomPad = await evaluate(`(() => { const s = JSON.parse(localStorage.getItem('zagotovka3d-v4')); const g = window.ZagModel.geom(s); const vis = window.ZagFixture.viseGeometry(window.ZagFixture.viseEffective(s.fixture).v, g); return { gap: vis.gap, platformTop: vis.platformTop, stockZ0: vis.stock.z0, lift: vis.stock.z0 - vis.platformTop }; })()`);
    assert.strictEqual(geomPad.lift, 25, 'заготовка поднята над платформой тисков на высоту подкладок: ' + JSON.stringify(geomPad));
    assert((await text('#viseInfo')).includes('Подкладки:'), await text('#viseInfo'));

    /* переходы между отдельными экранами */
    await click('#stepNext'); await sleep(80);
    assert((await text('#stepIntro')).includes('Шаг 3 · Координаты'));
    assert.strictEqual(await evaluate('document.getElementById("cardCoords").classList.contains("step-off")'), false);
    await click('#stepBack'); await sleep(80);
    assert((await text('#stepIntro')).includes('Шаг 2 · Зажим'));
    await click('#preset');
  });

  await test('зажим: поворот заготовки сохраняется в обработке, G53 в углу стола', async () => {
    await click('#preset'); await click('#clear');
    await click('#projectSteps button[data-step="fixture"]'); await sleep(100);
    await click('#cardFixture [data-fixture="vise"]'); await sleep(120);
    const viewInfo = await evaluate(`(() => { const s = JSON.parse(localStorage.getItem('zagotovka3d-v4')); const out = window.ZagFixtureView.draw3D(document.getElementById('c3d'), s, { az:-55, el:28, zoom:1 }); return out && { g53: out.g53, table: out.table, viseX0: out.viseX0, viseY0: out.viseY0 }; })()`);
    const g53 = viewInfo && viewInfo.g53;
    assert(g53 && isFinite(g53.x) && isFinite(g53.y) && isFinite(g53.z), 'G53 должен быть привязан к углу стола: ' + JSON.stringify(g53));
    assert(g53.sx > 0 && g53.sx < 1200 && g53.sy > 0 && g53.sy < 1000, 'угол G53 должен быть в пределах вида: ' + JSON.stringify(g53));
    assert(viewInfo.table && viewInfo.table.x === 700 && viewInfo.table.y === 400, 'стол X длиннее Y: ' + JSON.stringify(viewInfo.table));
    assert.strictEqual(viewInfo.viseX0 - viewInfo.table.x0, 50, 'тиски в 50 мм от левого края стола по X');
    assert.strictEqual(viewInfo.viseY0 - viewInfo.table.y0, 50, 'тиски в 50 мм от ближнего края стола по Y');
    /* поворот Z 90°: заготовка остаётся повёрнутой на виде сверху в обработке */
    await click('#cardFixture [data-rot="z"]'); await sleep(100);
    await click('#projectSteps button[data-step="machining"]'); await sleep(250);
    let info = await evaluate(`(() => {
      const s = JSON.parse(localStorage.getItem('zagotovka3d-v4'));
      const g = window.ZagModel.geom(s);
      const rot = window.ZagSetupView.activeRot(s);
      const out = window.ZagViews.drawTop(document.getElementById('ctop'), s, null, null, null, false);
      const q = window.ZagSetupView.rotPoint(g, rot, { x: 10, y: 20, z: g.z0 });
      const back = out.inv ? out.inv(q.x, q.y) : null;
      return { rot, inv: !!out.inv, back, locked: !!out.locked };
    })()`);
    assert.deepStrictEqual(info.rot, { x: 0, y: 0, z: 90 });
    assert.strictEqual(info.inv, true, 'для поворота вокруг Z вид сверху должен уметь обратное преобразование');
    assert(Math.abs(info.back.x - 10) < 1e-6 && Math.abs(info.back.y - 20) < 1e-6, JSON.stringify(info.back));
    assert((await canvasInk('c3d')) > 20);
    assert((await canvasInk('ctop')) > 20);
    /* поворот X 90°: заготовка ложится на бок, вид сверху — проекция повёрнутой заготовки */
    await click('#projectSteps button[data-step="fixture"]'); await sleep(80);
    await click('#stockRotReset'); await sleep(80);
    await click('#cardFixture [data-rot="x"]'); await sleep(80);
    await click('#projectSteps button[data-step="machining"]'); await sleep(250);
    info = await evaluate(`(() => {
      const s = JSON.parse(localStorage.getItem('zagotovka3d-v4'));
      const g = window.ZagModel.geom(s);
      const rot = window.ZagSetupView.activeRot(s);
      const out = window.ZagViews.drawTop(document.getElementById('ctop'), s, null, null, null, false);
      const pts = [];
      for(const x of [g.x0, g.x1]) for(const y of [g.y0, g.y1]) for(const z of [g.z0, g.z1]) pts.push(window.ZagSetupView.rotPoint(g, rot, { x, y, z }));
      const ys = pts.map(p => p.y);
      return { rot, locked: !!out.locked, spanY: Math.max(...ys) - Math.min(...ys) };
    })()`);
    assert.deepStrictEqual(info.rot, { x: 90, y: 0, z: 0 });
    assert.strictEqual(info.locked, true, 'после поворота вокруг X вид сверху — проекция');
    assert(Math.abs(info.spanY - 12) < 1e-6, 'толщина 12 мм после поворота X 90° должна стать размером по Y: ' + info.spanY);
    assert((await canvasInk('c3d')) > 20);
    assert((await canvasInk('ctop')) > 20);
    await click('#preset');
  });

  await test('смена нуля G54–G59 сдвигает подкладки и прижимы вместе с заготовкой', async () => {
    await click('#preset'); await click('#clear');
    await click('#projectSteps button[data-step="fixture"]'); await sleep(80);
    await click('#cardFixture [data-fixture="clamps"]'); await sleep(80);
    await click('#addParallel'); await sleep(80);
    await click('#addClamp'); await sleep(80);
    let st = await evaluate('JSON.parse(localStorage.getItem("zagotovka3d-v4"))');
    assert.strictEqual(st.fixture.parallels.length, 1);
    assert.strictEqual(st.fixture.clamps.length, 1);
    assert.strictEqual(st.fixture.parallels[0].x, 50);
    assert.strictEqual(st.fixture.parallels[0].y, 10);
    assert.strictEqual(st.fixture.clamps[0].zTop, 10);
    await click('#projectSteps button[data-step="coords"]'); await sleep(80);
    await setVal('oxy', 'center', 'change'); await sleep(100);
    st = await evaluate('JSON.parse(localStorage.getItem("zagotovka3d-v4"))');
    assert.strictEqual(st.origin.xy, 'center');
    assert.strictEqual(st.fixture.parallels[0].x, 0, 'подкладка едет за центром заготовки по X');
    assert.strictEqual(st.fixture.parallels[0].y, -20, 'подкладка едет за центром заготовки по Y');
    assert.strictEqual(st.fixture.clamps[0].x, 40);
    assert.strictEqual(st.fixture.clamps[0].y, -78);
    const geomBefore = await evaluate('JSON.stringify(window.ZagModel.geom(JSON.parse(localStorage.getItem("zagotovka3d-v4"))))');
    await setVal('wcs', 'G55', 'change'); await sleep(80);
    const afterWcs = await evaluate('JSON.parse(localStorage.getItem("zagotovka3d-v4"))');
    assert.strictEqual(afterWcs.wcs, 'G55');
    assert.strictEqual(afterWcs.fixture.parallels[0].x, 0, 'выбор WCS G55 не двигает подкладки');
    assert.strictEqual(afterWcs.fixture.clamps[0].x, 40);
    const geomAfterWcs = await evaluate('JSON.stringify(window.ZagModel.geom(JSON.parse(localStorage.getItem("zagotovka3d-v4"))))');
    assert.strictEqual(geomAfterWcs, geomBefore, 'выбор WCS G54–G59 не двигает заготовку');
    await setVal('wcs', 'G54', 'change'); await sleep(60);
    await setVal('oz', 'bottom', 'change'); await sleep(100);
    st = await evaluate('JSON.parse(localStorage.getItem("zagotovka3d-v4"))');
    assert.strictEqual(st.fixture.clamps[0].zTop, 22, 'при нуле по низу прижим поднимается вместе с верхом заготовки');
    await setVal('zShift', '5'); await sleep(100);
    st = await evaluate('JSON.parse(localStorage.getItem("zagotovka3d-v4"))');
    assert.strictEqual(st.fixture.clamps[0].zTop, 27, 'сдвиг заготовки по Z тянет прижим за собой');
    assert.strictEqual(st.fixture.parallels[0].x, 0);
    assert(geomBefore.includes('"x0":-50'), geomBefore);
    await click('#preset');
  });

  await test('установы: перенос обработки в поверхности, переключение и привязка координат', async () => {
    await click('#preset'); await click('#clear');
    await click('#preset'); await sleep(150);
    assert.strictEqual(await hidden('#setupBar'), false, 'панель установов видна');
    assert.strictEqual(await evaluate('document.querySelectorAll("#setupTabs .setup-tab").length'), 1);
    assert((await text('#setupTabs')).includes('Установ 1'));
    assert((await text('#addSetup')).includes('Установ 2'));
    /* координаты обработки и отверстий привязаны к заготовке: при смене нуля едут вместе с ней */
    await click('#projectSteps button[data-step="coords"]'); await sleep(80);
    await setVal('oxy', 'center', 'change'); await sleep(100);
    let st = await evaluate('JSON.parse(localStorage.getItem("zagotovka3d-v4"))');
    assert.strictEqual(st.origin.xy, 'center');
    assert.strictEqual(st.ops[0].x, -32);
    assert.strictEqual(st.ops[0].y, -12);
    assert.strictEqual(st.stock.holes[0].x, 0);
    assert.strictEqual(st.stock.holes[0].y, 0);
    await click('#preset'); await sleep(120);
    /* + Установ 2: обработка установа 1 становится реальными поверхностями заготовки */
    await click('#addSetup'); await sleep(200);
    st = await evaluate('JSON.parse(localStorage.getItem("zagotovka3d-v4"))');
    assert.strictEqual(st.setups.length, 2);
    assert.strictEqual(st.activeSetup, 1);
    assert.strictEqual(st.ops.length, 0);
    assert.strictEqual(st.stock.holes.length, 5);
    assert.strictEqual(st.stock.elements.length, 1);
    assert.strictEqual(await evaluate('document.querySelectorAll("#setupTabs .setup-tab").length'), 2);
    assert.strictEqual(await evaluate('document.body.dataset.window'), 'setups', 'после добавления установа окно не меняется');
    assert((await text('#windowTitle')).includes('Установы'));
    /* переключение установов туда-обратно */
    await click('#setupTabs [data-setup="0"]'); await sleep(150);
    st = await evaluate('JSON.parse(localStorage.getItem("zagotovka3d-v4"))');
    assert.strictEqual(st.activeSetup, 0);
    assert.strictEqual(st.ops.length, 5);
    assert.strictEqual(st.stock.holes.length, 1);
    await click('#setupTabs [data-setup="1"]'); await sleep(150);
    st = await evaluate('JSON.parse(localStorage.getItem("zagotovka3d-v4"))');
    assert.strictEqual(st.activeSetup, 1);
    assert.strictEqual(st.ops.length, 0);
    /* новая обработка во втором установе и общая УП с M00 */
    await click('#projectSteps button[data-step="machining"]'); await sleep(120);
    await click('#addHole'); await sleep(150);
    await opSet(0, 'x', '30'); await opSet(0, 'y', '25'); await opSet(0, 'd', '8.5'); await opSet(0, 'through', false); await sleep(80);
    await opSet(0, 'depth', '3'); await sleep(120);
    await click('#projectSteps button[data-step="program"]'); await click('#camGenerate'); await sleep(250);
    const code = await text('#gcodePreview');
    assert(code.includes('(SETUP 1 WCS G54)'), code.slice(0, 500));
    assert(code.includes('M00') && code.includes('(REZERO G54 FOR SETUP 2)'), code.split('\n').filter(l => /M00|REZERO|SETUP/.test(l)).join(' | '));
    assert((await text('#camStats')).includes('УП рассчитана'), await text('#camStats'));
    await click('#preset');
  });

  await test('зажим: отдельное окно размеров и положения тисков и патрона', async () => {
    const setFk = (key, val) => evaluate(`(() => { const el = document.querySelector('[data-fk="${key}"]'); el.value = ${JSON.stringify(String(val))}; el.dispatchEvent(new Event('input', { bubbles:true })); })()`);
    await click('#preset'); await click('#clear'); await click('#preset'); await sleep(120);
    await click('#projectSteps button[data-step="fixture"]'); await sleep(80);
    await click('#cardFixture [data-fixture="vise"]'); await sleep(100);
    assert.strictEqual(await hidden('#fixtureDlg'), true);
    await click('#fixtureDlgOpen'); await sleep(100);
    assert.strictEqual(await hidden('#fixtureDlg'), false, 'окно настройки зажима открылось');
    assert.strictEqual(await hidden('#fixtureDlgVise'), false);
    assert.strictEqual(await hidden('#fixtureDlgChuck'), true);
    assert.strictEqual(await evaluate('document.querySelector(\'[data-fdlg-tab="clamps"]\').disabled'), true, 'прижимы — позже');
    await setFk('vise.jawW', '40'); await setFk('vise.offsetX', '80'); await sleep(100);
    let st = await evaluate('JSON.parse(localStorage.getItem("zagotovka3d-v4"))');
    assert.strictEqual(st.fixture.vise.jawW, 40);
    assert.strictEqual(st.fixture.vise.offsetX, 80);
    /* вкладка «Патрон» включает патрон и даёт настроить его размеры и положение */
    await click('[data-fdlg-tab="chuck"]'); await sleep(120);
    assert.strictEqual(await hidden('#fixtureDlgChuck'), false);
    assert.strictEqual(await hidden('#fixtureDlgVise'), true);
    st = await evaluate('JSON.parse(localStorage.getItem("zagotovka3d-v4"))');
    assert.strictEqual(st.fixture.type, 'chuck');
    await setFk('chuck.dia', '200'); await setFk('chuck.height', '80'); await setFk('chuck.posX', '120'); await setFk('chuck.posY', '150'); await sleep(120);
    st = await evaluate('JSON.parse(localStorage.getItem("zagotovka3d-v4"))');
    assert.strictEqual(st.fixture.chuck.dia, 200);
    assert.strictEqual(st.fixture.chuck.height, 80);
    assert.strictEqual(st.fixture.chuck.posX, 120);
    assert.strictEqual(st.fixture.chuck.posY, 150);
    const view = await evaluate(`(() => { const s = JSON.parse(localStorage.getItem('zagotovka3d-v4')); const out = window.ZagFixtureView.draw3D(document.getElementById('c3d'), s, { az:-55, el:28, zoom:1 }); return { table: out.table, chuck: out.chuck }; })()`);
    assert(view.chuck && view.chuck.dia === 200 && view.chuck.posX === 120 && view.chuck.posY === 150, JSON.stringify(view));
    await click('#fixtureDlgOk'); await sleep(80);
    assert.strictEqual(await hidden('#fixtureDlg'), true);
    assert.strictEqual(await hidden('#fixtureChuck'), false, 'блок патрона виден в карточке');
    assert.strictEqual(await hidden('#fixtureVise'), true);
    assert((await text('#chuckInfo')).includes('Ø200'), await text('#chuckInfo'));
    assert((await text('#chuckInfo')).includes('120'), await text('#chuckInfo'));
    assert((await canvasInk('c3d')) > 20);
    /* обратно на тиски: их размеры сохранились */
    await click('#cardFixture [data-fixture="vise"]'); await sleep(100);
    st = await evaluate('JSON.parse(localStorage.getItem("zagotovka3d-v4"))');
    assert.strictEqual(st.fixture.type, 'vise');
    assert.strictEqual(st.fixture.vise.jawW, 40);
    assert.strictEqual(st.fixture.vise.offsetX, 80);
    assert.strictEqual(await hidden('#fixtureChuck'), true);
    assert.strictEqual(await hidden('#fixtureVise'), false);
    await click('#fixtureDlgOpen'); await sleep(80);
    assert.strictEqual(await hidden('#fixtureDlgVise'), false, 'окно открывается на активном зажиме');
    await click('#fixtureDlgClose'); await sleep(60);
    await click('#preset');
  });

  await test('окна: проекты — отдельный экран, заготовка / зажимы / установы разделены', async () => {
    await click('#toProjects'); await sleep(120);
    assert.strictEqual(await hidden('#projectStart'), false, 'экран проектов виден');
    assert.strictEqual(await hidden('#appShell'), true);
    assert.strictEqual(await hidden('#projectOverview'), true);
    assert.notStrictEqual(await evaluate('getComputedStyle(document.getElementById("projectStart")).position'), 'fixed', 'экран проектов не всплывающая рамка');
    await click('#newProject'); await sleep(220);
    assert.strictEqual(await hidden('#projectOverview'), false);
    /* окно «Заготовка»: только параметры заготовки */
    await click('#poStockEmpty [data-po="stock-edit"]'); await sleep(180);
    assert.strictEqual(await evaluate('document.body.dataset.window'), 'stock');
    assert((await text('#windowTitle')).includes('Заготовка'));
    assert((await text('#windowNote')).toLowerCase().includes('заготовк'));
    assert.strictEqual(await evaluate('document.getElementById("cardStock").classList.contains("step-off")'), false);
    assert.strictEqual(await evaluate('document.getElementById("cardFixture").classList.contains("step-off")'), true);
    assert.strictEqual(await evaluate('document.getElementById("cardCoords").classList.contains("step-off")'), true);
    assert.strictEqual(await evaluate('document.getElementById("cardOps").classList.contains("step-off")'), true);
    await click('.shape-tiles .tile[data-shape="box"]'); await sleep(140);
    await click('#toProjectOverview'); await sleep(160);
    /* окно «Зажимы»: только зажимы */
    await click('#poFixtureEmptyBtn'); await sleep(180);
    assert.strictEqual(await evaluate('document.body.dataset.window'), 'fixture');
    assert((await text('#windowTitle')).includes('Зажимы'));
    assert.strictEqual(await evaluate('document.getElementById("cardFixture").classList.contains("step-off")'), false);
    assert.strictEqual(await evaluate('document.getElementById("cardStock").classList.contains("step-off")'), true);
    assert.strictEqual(await evaluate('document.getElementById("cardOps").classList.contains("step-off")'), true);
    await click('#cardFixture [data-fixture="vise"]'); await sleep(120);
    await click('#toProjectOverview'); await sleep(160);
    /* окно «Установы»: координаты, обработка и программа вместе, без заготовки/зажимов */
    await click('#poAddSetup'); await sleep(180);
    assert.strictEqual(await evaluate('document.getElementById("poOpenSetups").disabled'), false);
    await click('#poOpenSetups'); await sleep(200);
    assert.strictEqual(await evaluate('document.body.dataset.window'), 'setups');
    assert((await text('#windowTitle')).includes('Установы'));
    assert.strictEqual(await hidden('#setupBar'), false, 'панель установов в окне установов');
    assert.strictEqual(await evaluate('document.getElementById("cardCoords").classList.contains("step-off")'), false);
    assert.strictEqual(await evaluate('document.getElementById("cardTools").classList.contains("step-off")'), false);
    assert.strictEqual(await evaluate('document.getElementById("cardOps").classList.contains("step-off")'), false);
    assert.strictEqual(await evaluate('document.getElementById("cardCam").classList.contains("step-off")'), false);
    assert.strictEqual(await evaluate('document.getElementById("cardSummary").classList.contains("step-off")'), false);
    assert.strictEqual(await evaluate('document.getElementById("cardStock").classList.contains("step-off")'), true);
    assert.strictEqual(await evaluate('document.getElementById("cardFixture").classList.contains("step-off")'), true);
    assert((await text('#cardCam')).includes('Создать программу'));
    assert((await text('#cardCam')).includes('из первых строк файла'));
    await click('#toProjectOverview'); await sleep(160);
    assert.strictEqual(await hidden('#projectOverview'), false);
  });

  await test('окно проекта: заготовка, зажимы, установы и создание программы', async () => {
    await click('#toProjects'); await sleep(100);
    await click('#newProject'); await sleep(220);
    assert.strictEqual(await hidden('#projectOverview'), false, 'открылось окно проекта');
    assert.strictEqual(await hidden('#appShell'), true, 'редактор скрыт в окне проекта');
    assert.strictEqual(await hidden('#projectStart'), true);
    assert((await text('#projectOverview')).includes('Проекты'), 'в окне проекта есть путь');
    assert.strictEqual(await hidden('#poStockEmpty'), false);
    assert.strictEqual(await hidden('#poStockPresent'), true);
    assert((await text('#poStockEmpty')).includes('Задать заготовку'));
    assert.strictEqual(await hidden('#poFixtureEmpty'), false);
    assert.strictEqual(await evaluate('document.getElementById("poFixtureEmptyBtn").disabled'), true, 'без заготовки зажимы задать нельзя');
    assert((await text('#poSetups')).includes('Установов пока нет'));
    assert.strictEqual(await evaluate('document.getElementById("poAddSetup").disabled'), true);
    assert.strictEqual(await evaluate('document.getElementById("poAddSetup").textContent'), 'Создать установ');
    /* задать заготовку → окно «Заготовка» → назад в проект */
    await click('#poStockEmpty [data-po="stock-edit"]'); await sleep(160);
    assert.strictEqual(await hidden('#appShell'), false);
    assert.strictEqual(await hidden('#projectOverview'), true);
    assert.strictEqual(await evaluate('document.body.dataset.window'), 'stock');
    await click('.shape-tiles .tile[data-shape="box"]'); await sleep(140);
    await click('#toProjectOverview'); await sleep(160);
    assert.strictEqual(await hidden('#projectOverview'), false);
    assert.strictEqual(await hidden('#poStockPresent'), false);
    assert((await text('#poStockName')).includes('Брусок'), await text('#poStockName'));
    assert((await canvasInk('poStockCanvas')) > 0, '3D-модель заготовки должна рисоваться');
    /* задать зажимы → окно «Зажимы» → назад в проект */
    assert.strictEqual(await evaluate('document.getElementById("poFixtureEmptyBtn").disabled'), false);
    await click('#poFixtureEmptyBtn'); await sleep(160);
    assert.strictEqual(await evaluate('document.body.dataset.window'), 'fixture');
    await click('#cardFixture [data-fixture="vise"]'); await sleep(120);
    await click('#toProjectOverview'); await sleep(160);
    assert.strictEqual(await hidden('#poFixturePresent'), false);
    assert.strictEqual(await text('#poFixtureName'), 'Тиски');
    assert((await canvasInk('poFixtureCanvas')) > 0, '3D-модель зажимов должна рисоваться');
    /* создать установ 1, затем установ 2 */
    assert.strictEqual(await evaluate('document.getElementById("poAddSetup").textContent'), 'Создать установ');
    await click('#poAddSetup'); await sleep(160);
    assert.strictEqual(await evaluate('document.querySelectorAll("#poSetups .po-setup").length'), 1);
    assert((await text('#poSetups')).includes('Установ 1'));
    assert.strictEqual(await evaluate('document.getElementById("poAddSetup").textContent'), '+ Создать установ 2');
    const orderOk = await evaluate(`(() => { const s = document.getElementById('poSetups'); const b = document.getElementById('poAddSetup'); return !!(s.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING); })()`);
    assert.strictEqual(orderOk, true, 'кнопка следующего установа ниже списка');
    await click('#poAddSetup'); await sleep(200);
    assert.strictEqual(await evaluate('document.querySelectorAll("#poSetups .po-setup").length'), 2);
    assert.strictEqual(await evaluate('document.getElementById("poAddSetup").textContent'), '+ Создать установ 3');
    let st = await evaluate('JSON.parse(localStorage.getItem("zagotovka3d-v4"))');
    assert.strictEqual(st.setups.length, 2); assert.strictEqual(st.activeSetup, 1);
    /* открыть установ 1 в окне «Установы» и вернуться */
    await click('#poSetups [data-po-setup-machining="0"]'); await sleep(180);
    assert.strictEqual(await hidden('#appShell'), false);
    assert.strictEqual(await evaluate('document.body.dataset.window'), 'setups');
    assert.strictEqual(await evaluate('document.getElementById("projectSteps").querySelector("button.active").dataset.step'), 'machining');
    /* программа внизу окна установов: имя и номер читаются из первых строк файла */
    await setVal('progNo', '7'); await setVal('progName', 'DETAIL TEST'); await sleep(120);
    await click('#camGenerate'); await sleep(250);
    assert.strictEqual(await evaluate('document.getElementById("camDownload").disabled'), false, await text('#camMsg'));
    const code = await text('#gcodePreview');
    const lines = code.split('\n');
    assert.strictEqual(lines[0], '%');
    assert(lines[1].startsWith('O0007 (DETAIL TEST)'), lines.slice(0, 4).join(' | '));
    const dname = await evaluate(`(() => {
      const orig = HTMLAnchorElement.prototype.click; let name = null;
      HTMLAnchorElement.prototype.click = function(){ name = this.download; };
      try { document.getElementById('camDownload').click(); } finally { HTMLAnchorElement.prototype.click = orig; }
      return name;
    })()`);
    assert.strictEqual(dname, 'O0007.nc', 'скачивание программы инициирует файл O0007.nc');
    /* смена номера программы сбрасывает готовую программу */
    await setVal('progNo', '8'); await sleep(120);
    assert.strictEqual(await evaluate('document.getElementById("camDownload").disabled'), true);
    await click('#toProjectOverview'); await sleep(160);
    assert.strictEqual(await hidden('#projectOverview'), false, 'возврат в окно проекта');
    await click('#poBackProjects'); await sleep(120);
    assert.strictEqual(await hidden('#projectStart'), false);
    await click('#newProject'); await sleep(180);
    await click('#projectOverview [data-po="stock-edit"]'); await sleep(180);
    await click('#preset');
  });

  await test('окно проектов показывается всегда, старое состояние попадает в список', async () => {
    await evaluate(`(() => {
      const k = 'zagotovka3d-v4';
      const s = JSON.parse(localStorage.getItem(k));
      localStorage.removeItem('zagotovka3d-projects-v5');
      localStorage.setItem(k, JSON.stringify(s));
    })()`);
    await send('Page.reload'); await sleep(900);
    assert.strictEqual(await hidden('#projectStart'), false, 'окно выбора проектов должно быть видно даже при сохранённом состоянии');
    assert((await evaluate('document.querySelectorAll("#projectList .project-row").length')) >= 1, 'старый проект должен быть в списке');
    assert((await text('#projectList')).includes('заготовка есть'));
    await enterProject();
    assert.strictEqual(await hidden('#projectStart'), true);
    await click('#preset');
  });

  await test('обработка: инструменты из магазина, траектория и движение инструмента', async () => {
    await click('#preset'); await click('#clear'); await sleep(100);
    await click('#addFace'); await sleep(120);
    const optInfo = await evaluate(`(() => {
      const sel = document.querySelector('#ops .op-card select[data-k="toolId"]');
      return { texts: [...sel.options].map(o => o.textContent), groups: [...sel.querySelectorAll('optgroup')].map(g => g.label) };
    })()`);
    assert(optInfo.texts.some(t => t.includes('Ячейка')), 'в списке инструментов должны быть ячейки магазина: ' + optInfo.texts.join(' | '));
    assert(optInfo.texts.some(t => t.includes('Ø63')), optInfo.texts.join(' | '));
    assert(!optInfo.groups.some(g => g.includes('Каталог VMC1160') || g.includes('Мои инструменты')), 'старой библиотеки в списке быть не должно: ' + optInfo.groups.join(' | '));
    await click('#projectSteps button[data-step="machining"]'); await sleep(220);
    assert.strictEqual(await evaluate('document.getElementById("cardOps").classList.contains("step-off")'), false);
    assert.strictEqual(await evaluate('document.getElementById("opsPlay").disabled'), false);
    assert((await text('#cardOps')).includes('Траектория: ходов'), 'траектория должна считаться в шаге «Обработка»: ' + await text('#cardOps').then(t => t.slice(-300)));
    assert((await canvasInk('c3d')) > 20, 'в 3D должны быть видны траектория и инструмент');
    await click('#opsPlay'); await sleep(120);
    assert((await text('#opsPlay')).includes('Пауза'), 'кнопка должна запускать движение инструмента: ' + await text('#opsPlay'));
    await click('#opsPlay'); await sleep(60);
    assert((await text('#opsPlay')).includes('Движение'), 'повторный клик останавливает движение: ' + await text('#opsPlay'));
    await click('#projectSteps button[data-step="program"]');
    await click('#camGenerate'); await sleep(150);
    const code = await text('#gcodePreview');
    assert((code.match(/^G3 X.* R\d+\.\d{3}/gm) || []).length >= 1, 'торцевание должно содержать дугу разворота G3: ' + code.split('\n').filter(l => /^G[23]/.test(l)).join(' | '));
    await click('#preset');
  });

  await test('проекты, шаги и тиски: список, файл проекта, поворот и зазор', async () => {
    await click('#preset');
    const clicks = await evaluate(`(() => {
      const orig = HTMLAnchorElement.prototype.click; let n = 0;
      HTMLAnchorElement.prototype.click = function(){ n++; };
      try { document.getElementById('save').click(); } finally { HTMLAnchorElement.prototype.click = orig; }
      return n;
    })()`);
    assert.strictEqual(clicks, 1, 'сохранение проекта файлом должно инициировать скачивание');
    await click('#toProjects'); await sleep(100);
    assert.strictEqual(await hidden('#projectStart'), false);
    assert((await evaluate('document.querySelectorAll(".project-row").length')) >= 1);
    await click('#newProject'); await sleep(150);
    assert.strictEqual(await hidden('#projectStart'), true);
    assert.strictEqual(await hidden('#cardFixture'), true, 'без заготовки шаг зажима скрыт');
    await click('.shape-tiles .tile[data-shape="box"]'); await sleep(120);
    assert.strictEqual(await hidden('#cardFixture'), false);
    await click('#projectSteps button[data-step="fixture"]'); await sleep(80);
    assert.strictEqual(await evaluate('document.getElementById("cardStock").classList.contains("step-off")'), true);
    assert.strictEqual(await evaluate('document.getElementById("cardFixture").classList.contains("step-off")'), false);
    assert.strictEqual(await hidden('#fixtureVise'), true);
    assert.strictEqual(await hidden('#fixtureClamps'), false);
    await click('#cardFixture [data-fixture="vise"]'); await sleep(100);
    assert.strictEqual(await hidden('#fixtureVise'), false);
    assert.strictEqual(await hidden('#fixtureClamps'), true);
    const pv = await evaluate('document.getElementById("visePreview").textContent');
    assert(pv.includes('Стол 700 × 400') && pv.includes('зажим вдоль X'), 'схема тисков: ' + pv);
    await click('#viseRotate'); await sleep(80);
    assert.strictEqual(await evaluate('JSON.parse(localStorage.getItem("zagotovka3d-v4")).fixture.vise.orientation'), 'y');
    assert((await evaluate('document.getElementById("visePreview").textContent')).includes('зажим вдоль Y'));
    await setVal('viseGap', '15'); await sleep(80);
    assert.strictEqual(await evaluate('JSON.parse(localStorage.getItem("zagotovka3d-v4")).fixture.vise.gap'), 15);
    assert((await evaluate('document.getElementById("visePreview").textContent')).includes('15'));
    await setVal('projectName', 'Тиски тест'); await sleep(80);
    await click('#toProjects'); await sleep(100);
    const opened = await evaluate(`(() => {
      const row = [...document.querySelectorAll('.project-row')].find(r => r.textContent.includes('Тиски тест'));
      if(!row) return false;
      row.querySelector('[data-project-open]').click();
      return true;
    })()`);
    assert.strictEqual(opened, true, 'новый проект должен быть в списке');
    await sleep(150);
    assert.strictEqual(await hidden('#projectStart'), true);
    assert.strictEqual(await evaluate('document.getElementById("projectName").value'), 'Тиски тест');
    await click('#projectSteps button[data-step="program"]'); await sleep(80);
    assert.strictEqual(await evaluate('document.getElementById("cardSummary").classList.contains("step-off")'), false);
    assert.strictEqual(await evaluate('document.getElementById("cardCam").classList.contains("step-off")'), false);
    assert.strictEqual(await evaluate('document.getElementById("cardStock").classList.contains("step-off")'), true);
    await send('Page.reload'); await sleep(900);
    assert.strictEqual(await hidden('#projectStart'), false, 'при открытии снова показывается окно выбора проектов');
    assert((await evaluate('document.getElementById("projectList").textContent')).includes('Тиски тест'), 'проект должен быть в списке');
    await enterProject();
    assert.strictEqual(await hidden('#projectStart'), true);
    assert.strictEqual(await evaluate('document.getElementById("projectName").value'), 'Тиски тест');
    assert.strictEqual(await evaluate('JSON.parse(localStorage.getItem("zagotovka3d-v4")).fixture.vise.gap'), 15);
    await click('#preset');
  });

  await test('фаска/скругление по граням: выбор граней (Ctrl), размер и угол 0–180°, радиус, наращивание', async () => {
    await click('#toProjects'); await sleep(100);
    await click('#newProject'); await sleep(200);
    await click('#projectOverview [data-po="stock-edit"]'); await sleep(180);
    await click('.shape-tiles .tile[data-shape="box"]'); await sleep(180);
    assert.strictEqual(await hidden('#faceToolbar'), false, 'панель граней видна в окне «Заготовка»');
    assert((await text('#ftTarget')).includes('форма заготовки'));
    /* клик по верхней грани в 3D + Ctrl-клик снимает выбор */
    const r = await evaluate('(() => { const b = document.getElementById("c3d").getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; })()');
    await click('#ftChamfer'); await sleep(100);
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: r.x, y: r.y, button: 'left', clickCount: 1 });
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: r.x, y: r.y, button: 'left', clickCount: 1 });
    await sleep(180);
    let sel = await evaluate('ZagFaceTools.getSelection()');
    assert.deepStrictEqual(sel, ['stock:top'], 'клик по верхней грани выбирает её: ' + JSON.stringify(sel));
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: r.x, y: r.y, button: 'left', clickCount: 1, modifiers: 2 });
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: r.x, y: r.y, button: 'left', clickCount: 1, modifiers: 2 });
    await sleep(180);
    assert.deepStrictEqual(await evaluate('ZagFaceTools.getSelection()'), [], 'Ctrl-клик по выбранной грани убирает её');
    /* несколько граней: верх + отверстие */
    await click('#addStockHole'); await sleep(150);
    await shSet(0, 'x', 85); await shSet(0, 'y', 15); await sleep(100);
    await evaluate("ZagFaceTools.selectFace('stock:top', false)"); await sleep(80);
    await evaluate("ZagFaceTools.selectFace('hole:0', true)"); await sleep(120);
    assert.deepStrictEqual(await evaluate('ZagFaceTools.getSelection()'), ['stock:top', 'hole:0']);
    assert((await text('#ftSel')).includes('Верхняя грань') && (await text('#ftSel')).includes('Отверстие Г1'));
    /* фаска: размер и угол 0–180 */
    assert.strictEqual(await hidden('#ftSizeFld'), false);
    assert.strictEqual(await hidden('#ftAngleFld'), false);
    assert.strictEqual(await hidden('#ftRadiusFld'), true);
    await setVal('ftSize', '3'); await setVal('ftAngle', '60'); await sleep(60);
    await click('#ftApply'); await sleep(220);
    let st = await evaluate('JSON.parse(localStorage.getItem("zagotovka3d-v4"))');
    assert.deepStrictEqual(st.stock.faceOps[0], { type: 'chamfer', faces: ['stock:top', 'hole:0'], size: 3, angle: 60 });
    assert.deepStrictEqual(await evaluate('ZagFaceTools.getSelection()'), []);
    assert((await text('#stockFaceOps')).includes('Фаска по грани') && (await text('#stockFaceOps')).includes('Угол'));
    /* угол 0 и 180 не снимают материал — не применяется */
    await evaluate("ZagFaceTools.selectFace('stock:top', false)"); await sleep(80);
    await setVal('ftAngle', '180'); await sleep(60);
    await click('#ftApply'); await sleep(150);
    assert.strictEqual(await evaluate('JSON.parse(localStorage.getItem("zagotovka3d-v4")).stock.faceOps.length'), 1, 'угол 180° не создаёт фаску');
    assert((await text('#ftMsg')).includes('0° или 180°'));
    /* правка угла и режима в списке */
    await evaluate(`(() => { const el = document.querySelector('#stockFaceOps .face-mod[data-fi="0"] [data-fi-k="angle"]'); el.value = '120'; el.dispatchEvent(new Event('change', { bubbles: true })); })()`);
    await sleep(180);
    st = await evaluate('JSON.parse(localStorage.getItem("zagotovka3d-v4"))');
    assert.strictEqual(st.stock.faceOps[0].angle, 120);
    assert((await canvasInk('c3d')) > 50, 'заготовка с фаской рисуется');
    /* отключение и удаление модификатора */
    await evaluate(`(() => { const el = document.querySelector('#stockFaceOps [data-fi-use]'); el.checked = false; el.dispatchEvent(new Event('change', { bubbles: true })); })()`);
    await sleep(150);
    assert.strictEqual(await evaluate('JSON.parse(localStorage.getItem("zagotovka3d-v4")).stock.faceOps[0].disabled'), true, 'модификатор можно отключить');
    /* скругление: только радиус; наращивание у основания выступа */
    await click('#addBoss'); await sleep(200);
    await click('#ftFillet'); await sleep(100);
    assert.strictEqual(await hidden('#ftSizeFld'), true, 'у скругления нет размера фаски');
    assert.strictEqual(await hidden('#ftAngleFld'), true, 'у скругления нет угла');
    assert.strictEqual(await hidden('#ftRadiusFld'), false);
    assert.strictEqual(await hidden('#ftAddFld'), false);
    await setVal('ftRadius', '2');
    await evaluate('document.getElementById("ftAdd").checked = true');
    await evaluate("ZagFaceTools.selectFace('el:0:top', false)"); await sleep(100);
    await click('#ftApply'); await sleep(220);
    st = await evaluate('JSON.parse(localStorage.getItem("zagotovka3d-v4"))');
    assert.deepStrictEqual(st.stock.faceOps[1], { type: 'fillet', faces: ['el:0:top'], radius: 2, mode: 'add' });
    assert((await text('#stockFaceOps')).includes('Скругление по грани') && (await text('#stockFaceOps')).includes('наращивать'));
    assert.strictEqual(await evaluate('!!document.querySelector(\'#stockFaceOps .face-mod[data-fi="1"] [data-fi-k="angle"]\')'), false, 'в карточке скругления только радиус');
    assert((await canvasInk('c3d')) > 50);
  });

  await test('фаска/скругление по граням в обработке: операция edge_finish, карточка и УП', async () => {
    await click('#toProjectOverview'); await sleep(160);
    /* зажимы: панель граней скрыта */
    await click('#poFixtureEmptyBtn'); await sleep(180);
    assert.strictEqual(await hidden('#faceToolbar'), true, 'в окне «Зажимы» панель граней скрыта');
    await click('#toProjectOverview'); await sleep(160);
    await click('#poAddSetup'); await sleep(180);
    await click('#poOpenSetups'); await sleep(220);
    assert.strictEqual(await hidden('#faceToolbar'), false, 'панель граней видна в окне «Установы»');
    assert((await text('#ftTarget')).includes('операция обработки'));
    /* фаска по верхней грани как операция */
    await click('#ftChamfer'); await sleep(80);
    await setVal('ftSize', '2'); await setVal('ftAngle', '45'); await sleep(60);
    await evaluate("ZagFaceTools.selectFace('stock:top', false)"); await sleep(100);
    await click('#ftApply'); await sleep(250);
    let st = await evaluate('JSON.parse(localStorage.getItem("zagotovka3d-v4"))');
    assert.strictEqual(st.ops.length, 1);
    assert.strictEqual(st.ops[0].type, 'edge_finish');
    assert.strictEqual(st.ops[0].kind, 'chamfer');
    assert.deepStrictEqual(st.ops[0].faces, ['stock:top']);
    assert.strictEqual(st.ops[0].size, 2); assert.strictEqual(st.ops[0].angle, 45);
    const cardTxt = await text('#ops .op-card');
    assert(cardTxt.includes('Фаска по грани') && cardTxt.includes('Верхняя грань заготовки'), cardTxt.slice(0, 200));
    await evaluate(`(() => { const el = document.querySelector('#ops .op-card [data-k="angle"]'); el.value = '60'; el.dispatchEvent(new Event('input', { bubbles: true })); })()`);
    await sleep(150);
    st = await evaluate('JSON.parse(localStorage.getItem("zagotovka3d-v4"))');
    assert.strictEqual(st.ops[0].angle, 60);
    /* скругление по грани как вторая операция */
    await click('#ftFillet'); await sleep(80);
    await setVal('ftRadius', '1.5'); await sleep(60);
    await evaluate("ZagFaceTools.selectFace('stock:top', false)"); await sleep(100);
    await click('#ftApply'); await sleep(250);
    st = await evaluate('JSON.parse(localStorage.getItem("zagotovka3d-v4"))');
    assert.strictEqual(st.ops.length, 2);
    assert.strictEqual(st.ops[1].type, 'edge_finish'); assert.strictEqual(st.ops[1].kind, 'fillet');
    assert.strictEqual(st.ops[1].radius, 1.5);
    assert((await text('#ops .op-card:nth-child(2)')).includes('Скругление по грани'));
    /* УП: обе операции edge_finish в коде, без ошибок */
    await click('#camGenerate'); await sleep(350);
    const code = await text('#gcodePreview');
    assert(code.includes('EDGE_FINISH'), code.slice(0, 300));
    assert((await text('#camMsg')).indexOf('✖') < 0, await text('#camMsg'));
    assert((await text('#camStats')).includes('УП рассчитана'), await text('#camStats'));
    /* удаление операции */
    await evaluate("document.querySelectorAll('#ops .op-card')[1].querySelector('[data-del]').click()");
    await sleep(180);
    st = await evaluate('JSON.parse(localStorage.getItem("zagotovka3d-v4"))');
    assert.strictEqual(st.ops.length, 1);
    await click('#preset');
  });

  await test('дерево построений заготовки: группы сворачиваются, счётчики, правка и порядок фасок, панель в дереве', async () => {
    await click('#toProjects'); await sleep(100);
    await click('#newProject'); await sleep(200);
    await click('#projectOverview [data-po="stock-edit"]'); await sleep(180);
    await click('.shape-tiles .tile[data-shape="box"]'); await sleep(180);
    /* панель фасок/скруглений — в дереве, а не поверх 3D-вида */
    assert.strictEqual(await evaluate('document.getElementById("faceToolbar").parentElement.id'), 'stockFaceToolsHost');
    assert.strictEqual(await evaluate('document.getElementById("faceToolbar").classList.contains("face-toolbar--inline")'), true);
    assert.strictEqual(await evaluate('getComputedStyle(document.getElementById("faceToolbar")).position'), 'static', 'панель в дереве не плавает поверх 3D');
    assert.strictEqual(await hidden('#stockFaceToolsHost'), false);
    /* счётчики дерева */
    assert.strictEqual(await evaluate('document.querySelector(\'[data-tree-count="holes"]\').textContent'), '0');
    await click('#addStockHole'); await sleep(120);
    await click('#addBoss'); await sleep(150);
    assert.strictEqual(await evaluate('document.querySelector(\'[data-tree-count="holes"]\').textContent'), '1');
    assert.strictEqual(await evaluate('document.querySelector(\'[data-tree-count="elements"]\').textContent'), '1');
    /* сворачивание и разворачивание группы */
    await click('[data-tree-toggle="holes"]'); await sleep(100);
    assert.strictEqual(await evaluate('document.getElementById("stockHolesBlock").classList.contains("collapsed")'), true);
    assert.strictEqual(await evaluate('getComputedStyle(document.querySelector("#stockHolesBlock .tree-group-body")).display'), 'none');
    await click('[data-tree-toggle="holes"]'); await sleep(100);
    assert.strictEqual(await evaluate('document.getElementById("stockHolesBlock").classList.contains("collapsed")'), false);
    /* две фаски/скругления и их порядок ↑/↓ */
    await evaluate("ZagFaceTools.selectFace('stock:top', false)"); await sleep(80);
    await evaluate("document.getElementById('ftChamfer').click()"); await sleep(80);
    await evaluate("ZagFaceTools.selectFace('stock:top', false)"); await sleep(80);
    await click('#ftApply'); await sleep(180);
    await evaluate("document.getElementById('ftFillet').click()"); await sleep(80);
    await evaluate("ZagFaceTools.selectFace('el:0:top', false)"); await sleep(80);
    await click('#ftApply'); await sleep(180);
    let st = await evaluate('JSON.parse(localStorage.getItem("zagotovka3d-v4"))');
    assert.strictEqual(st.stock.faceOps.length, 2);
    assert.deepStrictEqual(st.stock.faceOps.map(m => m.type), ['chamfer', 'fillet']);
    assert.strictEqual(await evaluate('document.querySelector(\'[data-tree-count="faces"]\').textContent'), '2');
    await evaluate("document.querySelector('#stockFaceOps [data-fi-down]').click()"); await sleep(150);
    st = await evaluate('JSON.parse(localStorage.getItem("zagotovka3d-v4"))');
    assert.deepStrictEqual(st.stock.faceOps.map(m => m.type), ['fillet', 'chamfer'], 'порядок фасок/скруглений меняется ↑/↓');
    assert((await text('#stockFaceOps .face-mod')).includes('Скругление по грани'));
    await click('[data-tree-toggle="faces"]'); await sleep(100);
    assert.strictEqual(await evaluate('document.getElementById("stockFaceOpsBlock").classList.contains("collapsed")'), true);
    await click('[data-tree-toggle="faces"]'); await sleep(100);
    /* в окне «Установы» панель снова над 3D-видом (компактный выбор граней для операции) */
    await click('#toProjectOverview'); await sleep(150);
    await click('#poAddSetup'); await sleep(150);
    await click('#poOpenSetups'); await sleep(200);
    assert.strictEqual(await evaluate('document.getElementById("faceToolbar").parentElement.id'), 'view3d');
    assert.strictEqual(await evaluate('document.getElementById("faceToolbar").classList.contains("face-toolbar--inline")'), false);
    await click('#preset');
  });

  await test('фаска на отдельное ребро: клик по ребру в 3D, Ctrl — несколько рёбер, остальные не тронуты', async () => {
    await click('#toProjects'); await sleep(100);
    await click('#newProject'); await sleep(200);
    await click('#projectOverview [data-po="stock-edit"]'); await sleep(180);
    await click('.shape-tiles .tile[data-shape="box"]'); await sleep(180);
    const pts = await evaluate(`(() => {
      const cv = document.getElementById('c3d');
      const s = JSON.parse(localStorage.getItem('zagotovka3d-v4'));
      const out = ZagViews.draw3D(cv, s, { az: -55, el: 28, zoom: 1 }, null, null, false);
      const found = {};
      for(let y = 0; y < out.H; y += 3){
        for(let x = 0; x < out.W; x += 3){
          const k = out.pickEdge(x, y);
          if(k && !found[k]) found[k] = { x, y };
        }
      }
      return found;
    })()`);
    assert(pts['stock:edge:front'] && pts['stock:edge:right'], 'рёбра должны находиться пиком: ' + JSON.stringify(pts));
    const rect = await evaluate('(() => { const r = document.getElementById("c3d").getBoundingClientRect(); return { x: r.left, y: r.top }; })()');
    await click('#ftChamfer'); await sleep(100);
    await setVal('ftSize', '4'); await setVal('ftAngle', '45');
    const clickAt = async (p, mod) => {
      await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: rect.x + p.x, y: rect.y + p.y, button: 'left', clickCount: 1, modifiers: mod || 0 });
      await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: rect.x + p.x, y: rect.y + p.y, button: 'left', clickCount: 1, modifiers: mod || 0 });
      await sleep(160);
    };
    await clickAt(pts['stock:edge:front']);
    assert.deepStrictEqual(await evaluate('ZagFaceTools.getSelection()'), ['stock:edge:front'], 'клик по ребру выбирает ребро');
    assert((await text('#ftSel')).includes('Ребро: верх заготовки'), await text('#ftSel'));
    await clickAt(pts['stock:edge:right'], 2);
    assert.deepStrictEqual(await evaluate('ZagFaceTools.getSelection()'), ['stock:edge:front', 'stock:edge:right'], 'Ctrl — несколько рёбер');
    await click('#ftApply'); await sleep(220);
    const st = await evaluate('JSON.parse(localStorage.getItem("zagotovka3d-v4"))');
    assert.deepStrictEqual(st.stock.faceOps[0].faces, ['stock:edge:front', 'stock:edge:right']);
    const geo = await evaluate(`(() => {
      const s = JSON.parse(localStorage.getItem('zagotovka3d-v4'));
      const g = ZagModel.geom(s);
      const geo = ZagFaceCore.stockTopGeo(s, g, g);
      return geo.verts.map(v => ({ x: v.x, y: v.y, depth: v.depth, dx: v.dx, dy: v.dy }));
    })()`);
    assert(geo.some(v => v.depth === 0), 'остальные рёбра/углы не тронуты: ' + JSON.stringify(geo));
    assert(geo.some(v => v.depth > 0 && Math.abs(v.dy) > 1), 'переднее ребро скошено');
    assert(geo.some(v => v.depth > 0 && Math.abs(v.dx) > 1), 'правое ребро скошено');
    assert((await canvasInk('c3d')) > 20);
    await click('#preset');
  });

  await test('начало координат: плоскости и оси в дереве, переключение видимости и активной плоскости', async () => {
    if(await evaluate('document.body.dataset.window') !== 'stock'){
      await click('#windowNav [data-win-tab="stock"]'); await sleep(200);
    }
    assert.strictEqual(await evaluate('document.body.dataset.window'), 'stock');
    assert((await text('#treeDatum')).includes('Начало координат'));
    assert((await text('#treeDatum')).includes('Стандартные плоскости'));
    assert((await text('#treeDatum')).includes('Оси модели'));
    assert.deepStrictEqual(await evaluate('ZagDatum.config().planes'), { xy: true, xz: true, yz: true });
    assert((await canvasInk('c3d')) > 20);
    assert((await canvasInk('ctop')) > 20);
    await evaluate('document.querySelector(\'[data-datum-plane="xz"]\').click()');
    await sleep(160);
    assert.strictEqual(await evaluate('ZagDatum.config().planes.xz'), false);
    assert.strictEqual(await evaluate('JSON.parse(localStorage.getItem("zagotovka3d-datum-v1")).planes.xz'), false);
    await click('[data-datum-active="yz"]');
    await sleep(160);
    assert.strictEqual(await evaluate('ZagDatum.config().active'), 'yz');
    assert((await text('#datumActiveLabel')).includes('YZ'));
    await evaluate('document.querySelector(\'[data-datum-point]\').click()');
    await sleep(160);
    assert.strictEqual(await evaluate('ZagDatum.config().point'), false);
    assert((await canvasInk('c3d')) > 20);
    await click('[data-datum-active="xy"]');
    await evaluate('document.querySelector(\'[data-datum-plane="xz"]\').click(); document.querySelector(\'[data-datum-point]\').click()');
    await sleep(160);
    const cfg = await evaluate('ZagDatum.config()');
    assert.strictEqual(cfg.planes.xz, true);
    assert.strictEqual(cfg.point, true);
    assert.strictEqual(cfg.active, 'xy');
  });

  await test('эскиз на плоскости: XZ/YZ, вид в нормаль, привязка, сохранение и дерево', async () => {
    if(await evaluate('document.body.dataset.window') !== 'stock'){
      await click('#windowNav [data-win-tab="stock"]'); await sleep(200);
    }
    const planeClick = async (plane, u, v) => {
      const pos = await evaluate(`(() => {
        const plane = ${JSON.stringify(plane)};
        const s = JSON.parse(localStorage.getItem('zagotovka3d-v4'));
        const g = ZagModel.geom(s);
        const c = document.getElementById('ctop'), r = c.getBoundingClientRect();
        const scale = Math.max(0.8, Math.min(r.width, r.height) / 220);
        const pan = plane === 'xy' ? { x: (g.x0 + g.x1) / 2, y: (g.y0 + g.y1) / 2 }
          : plane === 'xz' ? { x: (g.x0 + g.x1) / 2, y: (g.z0 + g.z1) / 2 }
          : { x: (g.y0 + g.y1) / 2, y: (g.z0 + g.z1) / 2 };
        return { x: r.left + r.width / 2 + (${u} - pan.x) * scale, y: r.top + r.height / 2 - (${v} - pan.y) * scale };
      })()`);
      await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: pos.x, y: pos.y, button: 'none' });
      await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: pos.x, y: pos.y, button: 'left', clickCount: 1 });
      await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: pos.x, y: pos.y, button: 'left', clickCount: 1 });
      await sleep(60);
    };
    assert((await text('#stockSketches')).includes('Эскизов пока нет'));
    await click('[data-datum-active="xz"]'); await sleep(150);
    assert((await text('#addSketchPlane')).includes('XZ'));
    await click('#addSketchPlane'); await sleep(200);
    assert((await text('#sketchTitle')).includes('Эскиз на плоскости XZ'));
    assert((await text('#sketchBadge')).includes('XZ'));
    assert.strictEqual(await text('#sketchCreate'), 'Сохранить эскиз');
    assert.strictEqual(await hidden('#sketchPrismOpts'), true);
    await setVal('sketchTool', 'rect', 'change');
    await planeClick('xz', 10, -8); await planeClick('xz', 70, 0); await sleep(140);
    assert.strictEqual(await text('#sketchPtsCount'), '4');
    assert((await canvasInk('ctop')) > 20);
    await click('#sketchCreate'); await sleep(220);
    assert.strictEqual(await hidden('#sketchPanel'), true);
    const st1 = await evaluate('JSON.parse(localStorage.getItem("zagotovka3d-v4"))');
    assert.strictEqual(st1.sketches.length, 1);
    assert.strictEqual(st1.sketches[0].plane, 'xz');
    assert.deepStrictEqual(st1.sketches[0].points, [{ x: 10, y: -8 }, { x: 70, y: -8 }, { x: 70, y: 0 }, { x: 10, y: 0 }]);
    assert((await text('#stockSketches')).includes('Эскиз 1'));
    assert((await text('#stockSketches')).includes('XZ'));
    assert.strictEqual(await text('#sketchesCount'), '1');
    assert((await canvasInk('c3d')) > 20);
    assert((await canvasInk('ctop')) > 20);
    await click('[data-sk-toggle="0"]'); await sleep(180);
    assert.strictEqual(await evaluate('JSON.parse(localStorage.getItem("zagotovka3d-v4")).sketches[0].visible'), false);
    await click('[data-sk-toggle="0"]'); await sleep(180);
    assert.strictEqual(await evaluate('JSON.parse(localStorage.getItem("zagotovka3d-v4")).sketches[0].visible'), true);
    await click('[data-sk-edit="0"]'); await sleep(200);
    assert.strictEqual(await hidden('#sketchPanel'), false);
    assert((await text('#sketchTitle')).includes('XZ'));
    assert.strictEqual(await text('#sketchPtsCount'), '4');
    assert.strictEqual(await text('#sketchCreate'), 'Обновить эскиз');
    await click('#sketchCancel'); await sleep(150);
    await click('[data-datum-active="yz"]'); await sleep(150);
    await click('#addSketchPlane'); await sleep(200);
    assert((await text('#sketchTitle')).includes('YZ'));
    await planeClick('yz', 0.2, -0.2);
    await planeClick('yz', 30, 0);
    await planeClick('yz', 30, 20);
    await sleep(120);
    assert.strictEqual(await text('#sketchPtsCount'), '3');
    const firstPt = await evaluate(`document.querySelector('#sketchPoints .pt-row [data-px="x"]').value + ',' + document.querySelector('#sketchPoints .pt-row [data-px="y"]').value`);
    assert.strictEqual(firstPt, '0,0');
    await click('#sketchCreate'); await sleep(220);
    const st2 = await evaluate('JSON.parse(localStorage.getItem("zagotovka3d-v4"))');
    assert.strictEqual(st2.sketches.length, 2);
    assert.strictEqual(st2.sketches[1].plane, 'yz');
    assert.deepStrictEqual(st2.sketches[1].points[0], { x: 0, y: 0 });
    await click('[data-sk-del="1"]'); await sleep(180);
    assert.strictEqual(await evaluate('JSON.parse(localStorage.getItem("zagotovka3d-v4")).sketches.length'), 1);
    await click('[data-sk-del="0"]'); await sleep(180);
    assert.strictEqual(await evaluate('JSON.parse(localStorage.getItem("zagotovka3d-v4")).sketches.length'), 0);
    assert((await text('#stockSketches')).includes('Эскизов пока нет'));
    await click('[data-datum-active="xy"]'); await sleep(150);
  });

  await test('эскиз на грани: двойной клик по верхней грани, меню и запуск выреза по эскизу', async () => {
    if(await evaluate('document.body.dataset.window') !== 'stock'){
      await click('#windowNav [data-win-tab="stock"]'); await sleep(200);
    }
    await dblAt('ctop', -80, 0); await sleep(180);
    assert.strictEqual(await hidden('#faceMenu'), false);
    assert((await menuTitle()).includes('Верхняя грань'), String(await menuTitle()));
    assert((await menuText()).toLowerCase().includes('эскиз на верхней грани'));
    assert.strictEqual(await menuClick('Вырез по эскизу на грани'), 'OK');
    await sleep(200);
    assert.strictEqual(await hidden('#sketchPanel'), false);
    assert((await text('#sketchTitle')).includes('Вырез по контуру'));
    assert((await text('#sketchNote')).includes('замкнутый контур'));
    await click('#sketchCancel'); await sleep(150);
    assert.strictEqual(await hidden('#sketchPanel'), true);
  });

  await test('3D-вид: колесо мыши приближает к курсору, точка под курсором остаётся на месте', async () => {
    if(await evaluate('document.body.dataset.window') !== 'stock'){
      await click('#windowNav [data-win-tab="stock"]'); await sleep(200);
    }
    await evaluate(`(() => {
      window.__origDraw3D = ZagViews.draw3D;
      ZagViews.draw3D = function(cv, st, vw){ window.__capView = vw; return window.__origDraw3D.apply(this, arguments); };
      document.getElementById('c3d').dispatchEvent(new KeyboardEvent('keydown', { key: '0', bubbles: true }));
    })()`);
    await sleep(180);
    const rect = await evaluate(`(() => { const r = document.getElementById('c3d').getBoundingClientRect(); return { left: r.left, top: r.top, width: r.width, height: r.height }; })()`);
    const mx = rect.width * 0.25, my = rect.height * 0.3;
    const sx = rect.left + mx, sy = rect.top + my;
    await send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: sx, y: sy, deltaX: 0, deltaY: -240 });
    await sleep(240);
    const v1 = await evaluate('JSON.parse(JSON.stringify(window.__capView))');
    assert(v1.zoom > 1.2 && v1.zoom < 1.5, 'zoom1=' + v1.zoom);
    const ex = (mx - rect.width / 2) * (1 - v1.zoom);
    const ey = (my - rect.height / 2) * (1 - v1.zoom);
    assert(Math.abs(v1.panX - ex) < 0.6 && Math.abs(v1.panY - ey) < 0.6, 'pan1=' + v1.panX + ',' + v1.panY + ' expected=' + ex + ',' + ey);
    const zoomBefore2 = v1.zoom, panXBefore2 = v1.panX, panYBefore2 = v1.panY;
    await send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: sx, y: sy, deltaX: 0, deltaY: -240 });
    await sleep(240);
    const v2 = await evaluate('JSON.parse(JSON.stringify(window.__capView))');
    const ratio2 = v2.zoom / zoomBefore2;
    const ex2 = (mx - rect.width / 2) - ((mx - rect.width / 2) - panXBefore2) * ratio2;
    const ey2 = (my - rect.height / 2) - ((my - rect.height / 2) - panYBefore2) * ratio2;
    assert(Math.abs(v2.panX - ex2) < 0.6 && Math.abs(v2.panY - ey2) < 0.6, 'pan2=' + v2.panX + ',' + v2.panY + ' expected=' + ex2 + ',' + ey2);
    await send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: sx, y: sy, deltaX: 0, deltaY: 240 });
    await send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: sx, y: sy, deltaX: 0, deltaY: 240 });
    await sleep(240);
    const v3 = await evaluate('JSON.parse(JSON.stringify(window.__capView))');
    assert(Math.abs(v3.zoom - 1) < 1e-6 && Math.abs(v3.panX) < 0.01 && Math.abs(v3.panY) < 0.01, 'restore=' + JSON.stringify(v3));
    await evaluate(`(() => { ZagViews.draw3D = window.__origDraw3D; delete window.__origDraw3D; delete window.__capView; })()`);
    assert((await canvasInk('c3d')) > 20);
  });

  await test('нет JS-исключений за весь прогон', async () => {
    assert.deepStrictEqual(exceptions, []);
  });

  console.log(passed + ' UI tests passed');
  ws.close();
  proc.kill();
  await sleep(200);
  process.exit(process.exitCode || 0);
})().catch(e => { console.error(e); process.exit(1); });
