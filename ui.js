// MD3 Tetris - UI layer
const G = window.TetrisGame;
const { Game: GameCtor, SHAPES: SH, COLORS: CL, COLS: NC, ROWS: NR, BLOCK: BL } = G;

const boardCanvas = document.getElementById('boardCanvas');
const holdCanvas = document.getElementById('holdCanvas');
const nextCanvas = document.getElementById('nextCanvas');
const bctx = boardCanvas.getContext('2d');
const hctx = holdCanvas.getContext('2d');
const nctx = nextCanvas.getContext('2d');

let game = new GameCtor();
let settings = loadSettings();
let coins = loadCoins();
let best = loadBest();
let soundOn = settings.sound;
let vibrateOn = settings.vibrate;
let ghostOn = settings.ghost;
let theme = settings.theme;

let lastTime = 0;
let rafId = null;
let softDropActive = false;
let gameStarted = false;
let continueCost = 50;
let continueUsed = 0;

// ---------- persistence ----------
function loadCoins(){ try { return parseInt(localStorage.getItem('tetris_coins')||'0',10); } catch(e){ return 0; } }
function saveCoins(){ try { localStorage.setItem('tetris_coins', String(coins)); } catch(e){} }
function loadBest(){ try { return parseInt(localStorage.getItem('tetris_best')||'0',10); } catch(e){ return 0; } }
function saveBest(){ try { localStorage.setItem('tetris_best', String(best)); } catch(e){} }
function loadSettings(){
  try { return JSON.parse(localStorage.getItem('tetris_settings')||'{}'); }
  catch(e){ return {}; }
}
function saveSettings(){
  try { localStorage.setItem('tetris_settings', JSON.stringify(settings)); } catch(e){}
}
if (!settings.theme) settings = { sound:true, vibrate:true, ghost:true, theme:'dark' };
if (settings.sound === undefined) settings.sound = true;
if (settings.vibrate === undefined) settings.vibrate = true;
if (settings.ghost === undefined) settings.ghost = true;
soundOn = settings.sound; vibrateOn = settings.vibrate; ghostOn = settings.ghost; theme = settings.theme;

// ---------- audio (simple beeps) ----------
let audioCtx = null;
function beep(freq, dur=0.08, type='square', vol=0.15){
  if (!soundOn) return;
  try {
      if (!audioCtx) audioCtx = new (window.AudioContext||window.webkitAudioContext)();
    const o = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.value = vol;
    o.connect(g); g.connect(audioCtx.destination);
    o.start();
    g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + dur);
    o.stop(audioCtx.currentTime + dur);
  } catch(e){}
}
function vibrate(ms){ if (vibrateOn && navigator.vibrate) navigator.vibrate(ms); }

// ---------- theme ----------
function applyTheme(){
  document.documentElement.classList.toggle('light', theme === 'light');
  document.documentElement.classList.toggle('dark', theme !== 'light');
}
applyTheme();

// ---------- sizing ----------
function resizeBoard(){
  let w, h;
  if (window.innerWidth < 720) {
    w = Math.min(window.innerWidth * 0.86, 320);
    h = w * (NR/NC);
  } else {
    const maxH = window.innerHeight * 0.78;
    const maxW = window.innerWidth * 0.42;
    h = Math.min(maxH, 600);
    w = h * (NC/NR);
    if (w > maxW) { w = maxW; h = w * (NR/NC); }
  }
  boardCanvas.style.width = w + 'px';
  boardCanvas.style.height = h + 'px';
}
window.addEventListener('resize', resizeBoard);
resizeBoard();

// ---------- drawing ----------
function drawBlock(ctx, x, y, size, color, alpha=1){
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.fillRect(x*size, y*size, size, size);
  // highlight
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  ctx.fillRect(x*size, y*size, size, 2);
  ctx.fillRect(x*size, y*size, 2, size);
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.fillRect(x*size+size-2, y*size, 2, size);
  ctx.fillRect(x*size, y*size+size-2, size, 2);
  ctx.globalAlpha = 1;
}
function drawBoard(){
  const size = BL;
  bctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--md-sys-color-surface-container').trim() || '#211F26';
  bctx.fillRect(0,0,boardCanvas.width,boardCanvas.height);
  // grid
  bctx.strokeStyle = 'rgba(255,255,255,0.04)';
  bctx.lineWidth = 1;
  for (let x=0; x<=NC; x++){ bctx.beginPath(); bctx.moveTo(x*size,0); bctx.lineTo(x*size,NR*size); bctx.stroke(); }
  for (let y=0; y<=NR; y++){ bctx.beginPath(); bctx.moveTo(0,y*size); bctx.lineTo(NC*size,y*size); bctx.stroke(); }
  // board
  for (let y=0; y<NR; y++) for (let x=0; x<NC; x++){
    const c = game.board[y][x];
    if (c) drawBlock(bctx, x, y, size, CL[c]);
  }
  if (gameStarted && !game.over && !game.paused && game.current) {
    // ghost
    if (ghostOn) {
      const gy = game.ghostY();
      const {shape} = game.current;
      for (let r=0; r<shape.length; r++) for (let c=0; c<shape[r].length; c++){
        if (shape[r][c]) drawBlock(bctx, game.pos.x+c, gy+r, size, CL[game.current.type], 0.25);
      }
    }
    // current
    const {shape} = game.current;
    for (let r=0; r<shape.length; r++) for (let c=0; c<shape[r].length; c++){
      if (shape[r][c]) {
        const y = game.pos.y + r;
        if (y >= 0) drawBlock(bctx, game.pos.x+c, y, size, CL[game.current.type]);
      }
    }
  }
}
function drawHold(){
  const size = 20;
  hctx.clearRect(0,0,holdCanvas.width,holdCanvas.height);
  if (game.hold) {
    const shape = SH[game.hold];
    const offX = (holdCanvas.width/size - shape[0].length)/2;
    const offY = (holdCanvas.height/size - shape.length)/2;
    for (let r=0; r<shape.length; r++) for (let c=0; c<shape[r].length; c++){
      if (shape[r][c]) drawBlock(hctx, offX+c, offY+r, size, CL[game.hold]);
    }
  }
}
function drawNext(){
  const size = 20;
  nctx.clearRect(0,0,nextCanvas.width,nextCanvas.height);
  let yOff = 0;
  for (const t of game.nextQueue.slice(0,4)) {
    const shape = SH[t];
    const offX = (nextCanvas.width/size - shape[0].length)/2;
    for (let r=0; r<shape.length; r++) for (let c=0; c<shape[r].length; c++){
      if (shape[r][c]) drawBlock(nctx, offX+c, yOff+r, size, CL[t]);
    }
    yOff += shape.length + 1.5;
  }
}
function drawAll(){
  drawBoard(); drawHold(); drawNext();
  document.getElementById('score').textContent = game.score;
  document.getElementById('lines').textContent = game.lines;
  document.getElementById('level').textContent = game.level;
  document.getElementById('best').textContent = best;
  document.getElementById('coinsValue').textContent = coins;
  document.getElementById('shopCoins').textContent = coins;
}

// ---------- game flow ----------
function startGame(){
  game.reset();
  gameStarted = true;
  continueUsed = 0;
  continueCost = 50;
  updateContinueBtn();
  hideOverlay();
  lastTime = performance.now();
  if (rafId) cancelAnimationFrame(rafId);
  rafId = requestAnimationFrame(loop);
  beep(523,0.1,'square');
}
function gameOver(){
  gameStarted = false;
  if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
  // coins earned: score/100 + lines*2
  const earned = Math.floor(game.score/100) + game.lines*2 + game.level*5;
  coins += earned;
  saveCoins();
  if (game.score > best) { best = game.score; saveBest(); }
  vibrate([100,50,100]);
  beep(200,0.3,'sawtooth');
  showOverlay('Игра окончена', `Очки: ${game.score}\nЗаработано монет: ${earned}`, [
    {label:'Играть снова', action: startGame, primary:true},
    {label:'Продолжить за '+continueCost+'●', action: tryContinue, disabled: coins < continueCost},
  ]);
  drawAll();
}
function tryContinue(){
  if (coins < continueCost) { beep(150,0.1,'square'); return; }
  coins -= continueCost;
  saveCoins();
  continueUsed++;
  continueCost = 50 + continueUsed*25;
  // revive: clear top 3 rows, reset over
  for (let y=0; y<3; y++) game.board[y] = Array(NC).fill(null);
  game.over = false;
  game.paused = false;
  game.spawn();
  gameStarted = true;
  updateContinueBtn();
  hideOverlay();
  lastTime = performance.now();
  rafId = requestAnimationFrame(loop);
  beep(660,0.12,'square');
}
function updateContinueBtn(){
  const btn = document.getElementById('btnContinue');
  btn.textContent = `Продолжить (${continueCost}●)`;
  btn.disabled = !gameStarted || coins < continueCost;
}

function showOverlay(title, msg, actions){
  const o = document.getElementById('overlay');
  document.getElementById('overlayTitle').textContent = title;
  document.getElementById('overlayMsg').innerHTML = msg.replace(/\n/g,'<br>');
  const cont = document.getElementById('overlayActions');
  cont.innerHTML = '';
  for (const a of actions) {
    const b = document.createElement('button');
    b.textContent = a.label;
    b.className = a.primary ? 'filled-btn' : 'outlined-btn';
    if (a.disabled) b.disabled = true;
    b.addEventListener('click', a.action);
    cont.appendChild(b);
  }
  o.classList.remove('hidden');
}
function hideOverlay(){ document.getElementById('overlay').classList.add('hidden'); }

function loop(ts){
  const dt = ts - lastTime;
  lastTime = ts;
  if (!game.over && !game.paused) {
    game.tick(dt);
  }
  if (game.pendingCoins) {
    coins += game.pendingCoins;
    game.pendingCoins = 0;
    saveCoins();
  }
  if (game.over && gameStarted) { gameOver(); return; }
  drawAll();
  rafId = requestAnimationFrame(loop);
}

// ---------- controls ----------
function doAction(act){
  if (game.over || game.paused) {
    if (act === 'drop') {} 
    return;
  }
  switch(act){
    case 'left': if (game.move(-1,0)){ beep(330,0.04,'square'); vibrate(10);} break;
    case 'right': if (game.move(1,0)){ beep(330,0.04,'square'); vibrate(10);} break;
    case 'down': if (game.move(0,1)){ game.score += 1; beep(220,0.04,'square'); } else { /* lock soon */ } break;
    case 'rotate': game.rotateCW(); beep(440,0.05,'square'); vibrate(10); break;
    case 'drop': { const d = game.hardDrop(); game.score += d*2; beep(660,0.06,'square'); vibrate(30); break; }
    case 'hold': game.holdPiece(); beep(523,0.06,'triangle'); break;
  }
  if (game.pendingCoins) {
    coins += game.pendingCoins; game.pendingCoins = 0; saveCoins();
  }
  if (game.over) gameOver();
}

document.querySelectorAll('.tbtn').forEach(b => {
  b.addEventListener('click', () => doAction(b.dataset.act));
});

// keyboard
window.addEventListener('keydown', (e) => {
  const map = { ArrowLeft:'left', ArrowRight:'right', ArrowDown:'down', ArrowUp:'rotate', ' ':'drop', c:'hold', C:'hold', p:'pause' };
  if (map[e.key]) {
    e.preventDefault();
    if (e.key === 'p') { game.paused = !game.paused; if (!game.paused){ lastTime=performance.now(); } return; }
    doAction(map[e.key]);
  }
});

// swipe controls on board
let touchStart = null;
const boardEl = document.getElementById('boardCanvas');
boardEl.addEventListener('touchstart', (e) => {
  const t = e.changedTouches[0];
  touchStart = { x: t.clientX, y: t.clientY, time: Date.now() };
}, {passive:true});
boardEl.addEventListener('touchend', (e) => {
  if (!touchStart) return;
  const t = e.changedTouches[0];
  const dx = t.clientX - touchStart.x;
  const dy = t.clientY - touchStart.y;
  const adx = Math.abs(dx), ady = Math.abs(dy);
  const dt = Date.now() - touchStart.time;
  if (adx < 10 && ady < 10 && dt < 250) { doAction('rotate'); }
  else if (adx > ady) { doAction(dx > 0 ? 'right' : 'left'); }
  else if (ady > 30) { if (dy > 60) doAction('drop'); else doAction('down'); }
  touchStart = null;
}, {passive:true});

// ---------- shop ----------
const SHOP_ITEMS = [
  { id:'theme-neon', name:'Неоновая тема', desc:'Яркие цвета блоков', price: 100, type:'theme', value:'neon' },
  { id:'theme-pastel', name:'Пастельная тема', desc:'Мягкие оттенки', price: 100, type:'theme', value:'pastel' },
  { id:'power-slow', name:'Замедление', desc:'+3 сек медленнее падение', price: 60, type:'power', value:'slow' },
  { id:'power-bomb', name:'Бомба', desc:'Очистить нижние 3 ряда', price: 120, type:'power', value:'bomb' },
  { id:'continue-discount', name:'Скидка на продолжение', desc:'-20% к стоимости', price: 80, type:'buff', value:'discount' },
  { id:'skin-gold', name:'Золотые блоки', desc:'Премиум скин', price: 200, type:'skin', value:'gold' },
];
let owned = new Set(JSON.parse(localStorage.getItem('tetris_owned')||'[]'));
let activeTheme = localStorage.getItem('tetris_blocktheme') || 'default';
function saveOwned(){ localStorage.setItem('tetris_owned', JSON.stringify([...owned])); }

const BLOCK_THEMES = {
  default: CL,
  neon: { I:'#00E5FF', O:'#FFEA00', T:'#D500F9', S:'#00E676', Z:'#FF1744', J:'#2979FF', L:'#FF9100', ghost:'rgba(255,255,255,0.2)' },
  pastel: { I:'#80DEEA', O:'#FFF59D', T:'#CE93D8', S:'#A5D6A7', Z:'#EF9A9A', J:'#90CAF9', L:'#FFCC80', ghost:'rgba(255,255,255,0.2)' },
  gold: { I:'#FFD700', O:'#FFD700', T:'#FFD700', S:'#FFD700', Z:'#FFD700', J:'#FFD700', L:'#FFD700', ghost:'rgba(255,215,0,0.2)' },
};
function applyBlockTheme(name){
  const t = BLOCK_THEMES[name] || BLOCK_THEMES.default;
  for (const k in t) CL[k] = t[k];
  localStorage.setItem('tetris_blocktheme', name);
}

function renderShop(){
  const grid = document.getElementById('shopGrid');
  grid.innerHTML = '';
  for (const item of SHOP_ITEMS) {
    const ownedFlag = owned.has(item.id);
    const el = document.createElement('div');
    el.className = 'shop-item';
    el.innerHTML = `
      <div class="name">${item.name}</div>
      <div class="desc">${item.desc}</div>
      <div class="price">${ownedFlag ? 'Куплено' : item.price + ' ●'}</div>
      <button class="filled-btn small" ${ownedFlag?'disabled':''}>${ownedFlag?'Применить':'Купить'}</button>
    `;
    const btn = el.querySelector('button');
    btn.addEventListener('click', () => {
      if (owned.has(item.id)) {
        // apply
        if (item.type === 'theme' || item.type === 'skin') applyBlockTheme(item.value === 'gold' ? 'gold' : item.value);
        if (item.type === 'power') usePower(item.value);
        beep(660,0.08,'triangle');
        return;
      }
      if (coins < item.price) { beep(150,0.1,'square'); return; }
      coins -= item.price; saveCoins();
      owned.add(item.id); saveOwned();
      if (item.type === 'theme' || item.type === 'skin') applyBlockTheme(item.value === 'gold' ? 'gold' : item.value);
      renderShop(); drawAll();
      beep(880,0.1,'triangle'); vibrate(20);
    });
    grid.appendChild(el);
  }
}

function usePower(value){
  if (value === 'slow') {
    game.dropInterval = Math.min(2000, game.dropInterval + 3000);
    setTimeout(() => game.updateSpeed(), 3000);
    beep(440,0.1,'sine');
  } else if (value === 'bomb') {
    for (let y = NR-1, n=0; n<3 && y>=0; y--, n++) game.board[y] = Array(NC).fill(null);
    // drop down floating blocks
    // simple: leave as is
    game.score += 100;
    beep(300,0.15,'sawtooth');
    drawAll();
  }
}

// ---------- wiring ----------
document.getElementById('btnSettings').addEventListener('click', () => {
  document.getElementById('optSound').checked = soundOn;
  document.getElementById('optVibrate').checked = vibrateOn;
  document.getElementById('optGhost').checked = ghostOn;
  document.getElementById('optTheme').value = theme;
  document.getElementById('settingsDialog').showModal();
});
document.getElementById('btnCloseSettings').addEventListener('click', () => document.getElementById('settingsDialog').close());
document.getElementById('settingsDialog').addEventListener('close', () => {
  soundOn = document.getElementById('optSound').checked;
  vibrateOn = document.getElementById('optVibrate').checked;
  ghostOn = document.getElementById('optGhost').checked;
  theme = document.getElementById('optTheme').value;
  settings = { sound: soundOn, vibrate: vibrateOn, ghost: ghostOn, theme };
  saveSettings();
  applyTheme();
});
document.getElementById('btnShop').addEventListener('click', () => {
  renderShop();
  document.getElementById('shopDialog').showModal();
});
document.getElementById('btnCloseShop').addEventListener('click', () => document.getElementById('shopDialog').close());
document.getElementById('btnContinue').addEventListener('click', tryContinue);

// initial overlay
showOverlay('MD3 Tetris', 'Нажмите «Играть», чтобы начать\nЗарабатывайте монеты за очки и линии', [
  {label:'Играть', action: startGame, primary:true},
]);
// settings init reflect
document.getElementById('optSound').checked = soundOn;
document.getElementById('optVibrate').checked = vibrateOn;
document.getElementById('optGhost').checked = ghostOn;
document.getElementById('optTheme').value = theme;

drawAll();

// register service worker
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(()=>{});
}
