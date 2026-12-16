// MD3 Tetris - game engine
const COLS = 10, ROWS = 20, BLOCK = 30;
const COLORS = {
  I: '#00BCD4', O: '#FFEB3B', T: '#9C27B0', S: '#4CAF50',
  Z: '#F44336', J: '#2196F3', L: '#FF9800', ghost: 'rgba(255,255,255,0.15)'
};
const SHAPES = {
  I: [[1,1,1,1]],
  O: [[1,1],[1,1]],
  T: [[0,1,0],[1,1,1]],
  S: [[0,1,1],[1,1,0]],
  Z: [[1,1,0],[0,1,1]],
  J: [[1,0,0],[1,1,1]],
  L: [[0,0,1],[1,1,1]],
};

function rotate(m) {
  const R = m.length, C = m[0].length;
  const r = Array.from({length: C}, () => Array(R).fill(0));
  for (let y=0; y<R; y++) for (let x=0; x<C; x++) r[x][R-1-y] = m[y][x];
  return r;
}

class Bag {
  constructor(){ this.bag = []; }
  next() {
    if (this.bag.length === 0) {
      const pieces = Object.keys(SHAPES);
      for (let i=pieces.length-1; i>0; i--) { const j = Math.floor(Math.random()*(i+1)); [pieces[i],pieces[j]]=[pieces[j],pieces[i]]; }
      this.bag = pieces;
    }
    return this.bag.pop();
  }
}

class Game {
  constructor() {
    this.bag = new Bag();
    this.nextQueue = [];
    this.reset();
  }
  reset() {
    this.board = Array.from({length: ROWS}, () => Array(COLS).fill(null));
    this.score = 0; this.lines = 0; this.level = 1;
    this.combo = 0; this.hold = null; this.holdUsed = false;
    this.current = null; this.pos = {x:0,y:0};
    this.over = false; this.paused = false;
    this.pendingCoins = 0;
    this.nextQueue = [];
    for (let i=0;i<5;i++) this.nextQueue.push(this.bag.next());
    this.dropTimer = 0; this.dropInterval = 1000;
    this.lockDelay = 0; this.locking = false;
    this.spawn();
  }
  spawn() {
    this.locking = false;
    this.lockDelay = 0;
    const type = this.nextQueue.shift();
    this.nextQueue.push(this.bag.next());
    const shape = SHAPES[type].map(r=>r.slice());
    this.current = { type, shape };
    this.pos = { x: Math.floor((COLS - shape[0].length)/2), y: 0 };
    this.holdUsed = false;
    if (this.collide(this.pos.x, this.pos.y, shape)) {
      this.over = true;
    }
  }
  collide(x, y, shape) {
    for (let r=0; r<shape.length; r++) for (let c=0; c<shape[r].length; c++) {
      if (!shape[r][c]) continue;
      const nx = x+c, ny = y+r;
      if (nx < 0 || nx >= COLS || ny >= ROWS) return true;
      if (ny >= 0 && this.board[ny][nx]) return true;
    }
    return false;
  }
  move(dx, dy) {
    if (this.over || this.paused) return false;
    if (!this.collide(this.pos.x+dx, this.pos.y+dy, this.current.shape)) {
      this.pos.x += dx; this.pos.y += dy; this.locking = false; this.lockDelay = 0;
      return true;
    }
    return false;
  }
  rotateCW() {
    if (this.over || this.paused) return;
    const newShape = rotate(this.current.shape);
    // wall kicks
    const kicks = [0, -1, 1, -2, 2];
    for (const k of kicks) {
      if (!this.collide(this.pos.x + k, this.pos.y, newShape)) {
        this.current.shape = newShape;
        this.pos.x += k;
        this.locking = false; this.lockDelay = 0;
        return;
      }
    }
  }
  hardDrop() {
    if (this.over || this.paused) return 0;
    let dist = 0;
    while (this.move(0,1)) dist++;
    this.lock();
    return dist;
  }
  holdPiece() {
    if (this.over || this.paused || this.holdUsed) return;
    this.locking = false;
    this.lockDelay = 0;
    this.holdUsed = true;
    const prev = this.hold;
    this.hold = this.current.type;
    if (prev) {
      const shape = SHAPES[prev].map(r=>r.slice());
      this.current = { type: prev, shape };
      this.pos = { x: Math.floor((COLS - shape[0].length)/2), y: 0 };
    } else {
      this.spawn();
    }
  }
  ghostY() {
    let y = this.pos.y;
    while (!this.collide(this.pos.x, y+1, this.current.shape)) y++;
    return y;
  }
  lock() {
    const {shape} = this.current;
    for (let r=0; r<shape.length; r++) for (let c=0; c<shape[r].length; c++) {
      if (shape[r][c]) {
        const y = this.pos.y + r;
        if (y < 0) { this.over = true; this.locking = false; this.lockDelay = 0; return; }
        this.board[y][this.pos.x+c] = this.current.type;
      }
    }
    this.locking = false;
    this.lockDelay = 0;
    this.clearLines();
    this.spawn();
  }
  clearLines() {
    let cleared = 0;
    for (let y = ROWS-1; y >= 0; y--) {
      if (this.board[y].every(c => c)) {
        this.board.splice(y, 1);
        this.board.unshift(Array(COLS).fill(null));
        cleared++;
        y++;
      }
    }
    if (cleared > 0) {
      this.pendingCoins = (this.pendingCoins || 0) + cleared*5 + (this.combo>1 ? 10*(this.combo-1) : 0);
      const base = [0,100,300,500,800][cleared] || 800;
      const gain = base * this.level;
      this.score += gain;
      this.lines += cleared;
      this.combo++;
      if (this.combo > 1) this.score += 50 * (this.combo-1) * this.level;
      // level up
      const newLevel = Math.floor(this.lines / 10) + 1;
      if (newLevel > this.level) { this.level = newLevel; this.updateSpeed(); }
      return { cleared, gain, combo: this.combo };
    } else {
      this.combo = 0;
      return { cleared: 0, gain: 0, combo: 0 };
    }
  }
  updateSpeed() {
    this.dropInterval = Math.max(100, 1000 - (this.level-1)*80);
  }
  tick(dt) {
    if (this.over || this.paused) return null;
    this.dropTimer += dt;
    // lock delay handling
    if (this.locking) {
      this.lockDelay += dt;
      if (this.lockDelay > 500) { this.lock(); return { locked: true }; }
    }
    if (this.dropTimer >= this.dropInterval) {
      this.dropTimer = 0;
      if (!this.move(0,1)) {
        if (!this.locking) { this.locking = true; this.lockDelay = 0; }
      } else {
        this.locking = false; this.lockDelay = 0;
      }
    }
    return null;
  }
  isLocking() { return this.locking; }
  addGarbage(n) { /* not used */ }
}

window.TetrisGame = { Game, SHAPES, COLORS, COLS, ROWS, BLOCK };