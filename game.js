'use strict';

// ================= WebGL2 renderer (one batched draw call per frame) =================
const canvas = document.getElementById('game');
const gl = canvas.getContext('webgl2');
const msg = document.getElementById('msg');
const hud = document.getElementById('hud');
const $ = id => document.getElementById(id);
const info = $('info');
if (!gl) {
  msg.textContent = 'WebGL2 is not supported in this browser.';
  throw new Error('WebGL2 unavailable');
}
const W = 800, H = 600;

const VS = `#version 300 es
layout(location = 0) in vec2 aPos;
layout(location = 1) in vec4 aColor;
layout(location = 2) in vec2 aUv;
uniform vec2 uResolution;
out vec4 vColor;
out vec2 vUv;
void main() {
  vColor = aColor;
  vUv = aUv;
  vec2 clip = aPos / uResolution * 2.0 - 1.0;
  gl_Position = vec4(clip.x, -clip.y, 0.0, 1.0);
}`;
const FS = `#version 300 es
precision mediump float;
in vec4 vColor;
in vec2 vUv;
out vec4 outColor;
void main() {
  float a = 1.0 - smoothstep(0.8, 1.0, length(vUv));  // rectangles use uv (0,0)
  outColor = vec4(vColor.rgb, vColor.a * a);
}`;

function compile(type, source) {
  const s = gl.createShader(type);
  gl.shaderSource(s, source);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
  return s;
}
const program = gl.createProgram();
gl.attachShader(program, compile(gl.VERTEX_SHADER, VS));
gl.attachShader(program, compile(gl.FRAGMENT_SHADER, FS));
gl.linkProgram(program);
if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
gl.useProgram(program);
gl.uniform2f(gl.getUniformLocation(program, 'uResolution'), W, H);

gl.bindVertexArray(gl.createVertexArray());
gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
const STRIDE = 8 * 4; // x, y, r, g, b, a, u, v
[[2, 0], [4, 2], [2, 6]].forEach(([size, offset], i) => {
  gl.enableVertexAttribArray(i);
  gl.vertexAttribPointer(i, size, gl.FLOAT, false, STRIDE, offset * 4);
});
gl.enable(gl.BLEND);
gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

let verts = [];
function quad(points, color, a = 1, round = false) {
  const uv = round ? [[-1, -1], [1, -1], [-1, 1], [1, 1]] : [[0, 0], [0, 0], [0, 0], [0, 0]];
  for (const i of [0, 1, 2, 2, 1, 3]) verts.push(points[i][0], points[i][1], color[0], color[1], color[2], a, uv[i][0], uv[i][1]);
}
const rect = (x, y, w, h, c, a, round) => quad([[x, y], [x + w, y], [x, y + h], [x + w, y + h]], c, a, round);
const circle = (x, y, r, c, a) => rect(x - r, y - r, r * 2, r * 2, c, a, true);
function line(x, y, angle, length, width, c, a = 1) {
  const dx = Math.cos(angle), dy = Math.sin(angle), nx = -dy * width / 2, ny = dx * width / 2;
  const ex = x + dx * length, ey = y + dy * length;
  quad([[x + nx, y + ny], [ex + nx, ey + ny], [x - nx, y - ny], [ex - nx, ey - ny]], c, a);
}
function flush() {
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.DYNAMIC_DRAW);
  gl.drawArrays(gl.TRIANGLES, 0, verts.length / 8);
  verts = [];
}

// ================= Pixel-art sprites =================
const PALETTE = {
  k: [0.08, 0.06, 0.12], w: [1, 1, 1], o: [1.0, 0.55, 0.15], y: [1.0, 0.85, 0.3], s: [0.96, 0.76, 0.6],
  b: [0.25, 0.4, 0.75], g: [0.4, 0.8, 0.35], p: [0.65, 0.35, 0.85], r: [0.85, 0.2, 0.3], n: [0.55, 0.35, 0.2],
  a: [0.55, 0.6, 0.68], d: [0.3, 0.33, 0.4], e: [0.9, 0.88, 0.76], t: [0.2, 0.75, 0.65], c: [0.4, 0.85, 1]
};
const SPRITES = {
  hero:  ['...o....', '..oyo...', '.bbbbbb.', '.bsksks.', '.bssssb.', 'bbbyybbb', '.bbbbbb.', '.nn..nn.'],
  knight: ['....rr....', '...aaaa...', '..aaaaaa..', '..akkkka..', '..akrkra..', '.daaaaaad.', 'ddaddddadd', '.d.aaaa.d.', '...dddd...', '..dd..dd..'],
  archer: ['...eeee...', '..eeeeee.n', '..ekeeke.n', '..eeeeee.n', '...ekek..n', '.n..ee...n', '.neeeeeeen', '.n..ee...n', '...e..e..n', '..ee..ee..'],
  sorcerer: ['....tt....', '...tttt...', '..tttttt..', '.tttttttt.', '..keeeek..', '..ktektk..', '..tteett..', '.ttttytty.', '.tttttttt.', 'tttttttttt'],
  deathKnight: ['y........y', 'yy.dddd.yy', '.yddddddy', '..dkkkkd..', '..drkkrd..', 'rddddddddr', 'rrddyyddrr', 'r.dddddd.r', '..dd..dd..', '.kkk..kkk.']
};
function sprite(name, x, y, size, flip, flash) {
  const art = SPRITES[name], n = art.length, px = size / n;
  circle(x, y + size / 2, size * 0.4, PALETTE.k, 0.5); // shadow
  art.forEach((row, j) => [...row].forEach((ch, i) => {
    if (PALETTE[ch]) rect(x - size / 2 + (flip ? n - 1 - i : i) * px, y - size / 2 + j * px, px, px, flash ? PALETTE.w : PALETTE[ch]);
  }));
}

// ================= Gun art =================
const GUNS = {
  pistol:  ['..aaaaaaaaaa..', '..ayyyyyyyaaa.', '..ddddddddd...', '..nnddd.......', '.nnn..........', '.nnn..........'],
  scatter: ['nn..aaaaaaaaaa', 'nnnnddddddddda', 'nnnnaaaaaaaaaa', 'nn..ooood.....', 'n.....d.......'],
  smg:     ['....dddd......', '..aaaaaaaa....', 'aaaggggggaaaaa', 'd.aaaaaaaa....', '...nn..gg.....', '...nn..gg.....', '.......gg.....'],
  cannon:  ['.....cccc.....', '..aaaaaaaaaccc', '.accwcccccacwc', '.accccccccacwc', '..aaaaaaaaaccc', '...nn..dd.....', '...nn.........']
};
// Draws a gun centred on (cx, cy), rotated to the aim angle and mirrored when aiming left.
function gun(name, cx, cy, angle, px, alpha = 1) {
  const art = GUNS[name], cos = Math.cos(angle), sin = Math.sin(angle), flip = cos < 0 ? -1 : 1;
  const at = (x, y) => [cx + x * cos - y * flip * sin, cy + x * sin + y * flip * cos];
  for (const outline of [true, false]) {
    const g = outline ? px * 0.6 : 0; // dark border first, then the colours
    art.forEach((row, j) => [...row].forEach((ch, i) => {
      if (!PALETTE[ch]) return;
      const x = (i - row.length / 2) * px - g, y = (j - art.length / 2) * px - g, w = px + g * 2;
      quad([at(x, y), at(x + w, y), at(x, y + w), at(x + w, y + w)], outline ? PALETTE.k : PALETTE[ch], alpha);
    }));
  }
}

// ================= Game data =================
const WEAPONS = [
  { name: 'Spark Pistol', cost: 0, delay: 0.28, damage: 2, speed: 520, pellets: 1, spread: 0.04, color: PALETTE.y, art: 'pistol' },
  { name: 'Scatter Gun',  cost: 4, delay: 0.55, damage: 2, speed: 460, pellets: 5, spread: 0.5,  color: PALETTE.o, art: 'scatter' },
  { name: 'Needle SMG',   cost: 1, delay: 0.09, damage: 1, speed: 620, pellets: 1, spread: 0.18, color: PALETTE.g, art: 'smg' },
  { name: 'Frost Cannon', cost: 6, delay: 0.7,  damage: 9, speed: 380, pellets: 1, spread: 0,    color: [0.4, 0.85, 1], art: 'cannon' }
];
const ENEMIES = {
  knight:      { hp: 8,   speed: 75, size: 36, delay: 0 },
  archer:      { hp: 7,   speed: 45, size: 36, delay: 1.8 },
  sorcerer:    { hp: 6,   speed: 30, size: 40, delay: 3.0 },
  deathKnight: { hp: 30,  speed: 45, size: 48, delay: 0 },
  boneKnight:    { hp: 180, speed: 70, size: 96, delay: 0, boss: true, art: 'knight',   title: 'Bone Champion' },
  boneArcher:    { hp: 220, speed: 50, size: 96, delay: 0, boss: true, art: 'archer',   title: 'Grave Marksman' },
  archSorcerer:  { hp: 300, speed: 35, size: 96, delay: 0, boss: true, art: 'sorcerer', title: 'Arch Sorcerer' }
};
const WALL = 40;
const BLOCK = 40;
const BOSSES = ['boneKnight', 'boneArcher', 'archSorcerer']; // floors 3, 6 and 9
const FINAL_FLOOR = 9;
// The 9 floors are shown as 3 stages of 3 rounds: 1-1, 1-2, 1-3 ... 3-3.
const roundName = () => `${Math.ceil(floor / 3)}-${(floor - 1) % 3 + 1}`;
const BOSS_LAYOUT = { pillars: [[160, 120]], crates: [[80, 80], [80, 200]] };
// Each layout lists the top-left quarter of a room; it is mirrored into the other three.
const LAYOUTS = [
  { pillars: [[200, 160], [240, 160]], crates: [[80, 80], [200, 200]] },
  { pillars: [[160, 120], [160, 160]], crates: [[280, 200], [320, 80]] },
  { pillars: [[280, 180]],             crates: [[120, 160], [160, 160], [120, 120]] },
  { pillars: [[120, 120], [240, 220]], crates: [[240, 80], [80, 200]] },
  // L-shaped corners
  { pillars: [[160, 120], [200, 120], [240, 120], [160, 160]], crates: [[80, 200], [320, 80]] },
  // diagonal line
  { pillars: [[120, 80], [200, 140], [280, 200]], crates: [[120, 200], [280, 80]] },
  // long walls
  { pillars: [[280, 100], [280, 140], [280, 180]], crates: [[120, 160], [160, 160]] }
];
function makeBlocks(fixed) {
  const layout = fixed || LAYOUTS[Math.floor(Math.random() * LAYOUTS.length)];
  const mirror = ([x, y]) => [[x, y], [W - x - BLOCK, y], [x, H - y - BLOCK], [W - x - BLOCK, H - y - BLOCK]];
  return [
    ...layout.pillars.flatMap(mirror).map(([x, y]) => ({ x, y, hp: Infinity })),
    ...layout.crates.flatMap(mirror).map(([x, y]) => ({ x, y, hp: 4 }))
  ];
}
// Returns the block overlapping a square of half-width r centred on (x, y), if any.
const blockAt = (x, y, r) => room.blocks.find(b => x + r > b.x && x - r < b.x + BLOCK && y + r > b.y && y - r < b.y + BLOCK);

let player, floor, rooms, room, enemies, bullets, pickups, state = 'title', score = 0, banner = 0;
const keys = {}, mouse = { x: W / 2, y: H / 2, down: false };
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const rand = (lo, hi) => lo + Math.random() * (hi - lo);

// ================= Settings and sound (synthesised, no audio files) =================
const settings = { music: 50, sfx: 70, sensitivity: 100 };
try { Object.assign(settings, JSON.parse(localStorage.getItem('emberDelver'))); } catch {}
let audio, musicOut, sfxOut, nextNote = 0, noteIndex = 0;
function applyVolume() {
  if (!audio) return;
  musicOut.gain.value = settings.music / 100 * 0.5;
  sfxOut.gain.value = settings.sfx / 100 * 0.6;
}
function initAudio() { // browsers only allow sound after a click or key press
  if (audio) { audio.resume(); return; }
  if (!window.AudioContext) return;
  audio = new AudioContext();
  musicOut = audio.createGain();
  sfxOut = audio.createGain();
  musicOut.connect(audio.destination);
  sfxOut.connect(audio.destination);
  applyVolume();
  setInterval(playMusic, 100);
}
function tone(out, freq, length, type, volume, when = audio.currentTime, endFreq = freq) {
  const osc = audio.createOscillator(), gain = audio.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, when);
  osc.frequency.exponentialRampToValueAtTime(endFreq, when + length);
  gain.gain.setValueAtTime(volume, when);
  gain.gain.exponentialRampToValueAtTime(0.001, when + length);
  osc.connect(gain).connect(out);
  osc.start(when);
  osc.stop(when + length);
}
// A looping minor-key tune: melody over a slow bass line (0 = rest).
const MELODY = [440, 0, 523, 494, 440, 0, 330, 0, 392, 0, 440, 392, 349, 0, 330, 0,
                440, 0, 523, 587, 659, 0, 523, 0, 494, 0, 440, 415, 440, 0, 0, 0];
const BASS = [110, 82, 87, 82, 110, 131, 98, 110];
function playMusic() {
  nextNote = Math.max(nextNote, audio.currentTime);
  while (nextNote < audio.currentTime + 0.3) {
    const i = noteIndex++ % MELODY.length;
    if (MELODY[i]) tone(musicOut, MELODY[i], 0.32, 'square', 0.08, nextNote);
    if (i % 4 === 0) tone(musicOut, BASS[i / 4], 0.9, 'triangle', 0.3, nextNote);
    nextNote += 0.24;
  }
}
const SOUNDS = { // start pitch, end pitch, length, wave, volume
  pistol: [700, 240, 0.09, 'square', 0.12], scatter: [260, 60, 0.18, 'sawtooth', 0.3],
  smg: [900, 420, 0.05, 'square', 0.08], cannon: [200, 45, 0.35, 'sawtooth', 0.35],
  hit: [180, 120, 0.05, 'triangle', 0.25], hurt: [220, 55, 0.3, 'sawtooth', 0.4],
  pickup: [660, 1320, 0.12, 'sine', 0.3], crate: [120, 40, 0.15, 'square', 0.25],
  dash: [300, 900, 0.14, 'sine', 0.25], warn: [520, 780, 0.3, 'square', 0.18], click: [500, 700, 0.06, 'sine', 0.3]
};
function sfx(name) {
  if (!audio) return;
  const [from, to, length, type, volume] = SOUNDS[name];
  tone(sfxOut, from, length, type, volume, audio.currentTime, to);
}

// ================= Dungeon generation: a random walk on a grid =================
function buildFloor() {
  rooms = new Map();
  let x = 0, y = 0, lastRoom;
  const add = () => { lastRoom = { x, y, cleared: false, seen: false, type: 'fight' }; rooms.set(`${x},${y}`, lastRoom); };
  add();
  lastRoom.type = 'start';
  lastRoom.cleared = true;
  const count = 5 + Math.min(floor, 4);
  while (rooms.size < count) {
    const [dx, dy] = [[1, 0], [-1, 0], [0, 1], [0, -1]][Math.floor(Math.random() * 4)];
    x = clamp(x + dx, -2, 2);
    y = clamp(y + dy, -2, 2);
    if (!rooms.has(`${x},${y}`)) add();
  }
  lastRoom.type = floor % 3 === 0 ? 'boss' : 'exit';
  const middle = [...rooms.values()].filter(r => r.type === 'fight');
  middle[Math.floor(Math.random() * middle.length)].type = 'chest';
  enterRoom(rooms.get('0,0'), W / 2, H / 2);
  banner = 2;
}

function enterRoom(next, px, py) {
  room = next;
  room.seen = true;
  player.x = px;
  player.y = py;
  bullets = [];
  enemies = [];
  pickups = room.pickups || (room.pickups = []);
  room.blocks = room.blocks || (room.type === 'start' ? [] : makeBlocks(room.type === 'boss' && BOSS_LAYOUT));
  if (room.cleared) return;
  if (room.type === 'chest') {
    room.cleared = true;
    const choices = WEAPONS.filter(w => !player.weapons.includes(w));
    const list = choices.length ? choices : WEAPONS.slice(1);
    pickups.push({ kind: 'weapon', weapon: list[Math.floor(Math.random() * list.length)], x: W / 2, y: H / 2 });
  } else if (room.type === 'boss') {
    spawn(BOSSES[floor / 3 - 1], W / 2, H / 2);
  } else {
    const count = (lo, hi) => lo + Math.floor(Math.random() * (hi - lo + 1));
    const types = [
      ...Array(count(1, 3)).fill('knight'),
      ...Array(count(1, 3)).fill('archer'),
      ...Array(count(1, 2)).fill('sorcerer')
    ];
    if (floor % 3 === 2) types.push('deathKnight'); // floors 2, 5, 8... come before a boss floor
    for (const type of types) {
      let x, y;
      do { x = rand(WALL + 50, W - WALL - 50); y = rand(WALL + 50, H - WALL - 50); } while (Math.hypot(x - px, y - py) < 230 || blockAt(x, y, ENEMIES[type].size / 2));
      spawn(type, x, y);
    }
  }
}

function spawn(type, x, y) {
  const base = ENEMIES[type];
  const hp = base.boss ? base.hp : base.hp * (1 + (floor - 1) * 0.2); // boss health is fixed
  enemies.push({ type, x, y, hp, maxHp: hp, size: base.size, speed: base.speed, delay: base.delay, cool: rand(1, 2), flash: 0, wake: base.boss ? 1.2 : 0.6, boss: base.boss, art: base.art || type, title: base.title, attack: null, special: 5 });
}

function newGame() {
  player = { x: 0, y: 0, hp: 6, maxHp: 6, shield: 4, maxShield: 4, energy: 120, maxEnergy: 120,
             weapons: [WEAPONS[0]], current: 0, cool: 0, hurt: 0, safe: 0, dash: 0, dashCool: 0, dx: 1, dy: 0 };
  floor = 1;
  score = 0;
  buildFloor();
  state = 'playing';
}

// ================= Actions =================
function shoot(x, y, angle, speed, damage, color, friendly, r = 6, extra = {}) {
  bullets.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, damage, color, friendly, r, ...extra });
}
function fire() {
  let w = player.weapons[player.current];
  if (player.energy < w.cost) w = WEAPONS[0]; // out of energy: weak free shot
  player.energy -= w.cost;
  player.cool = w.delay;
  sfx(w.art);
  const aim = Math.atan2(mouse.y - player.y, mouse.x - player.x);
  for (let i = 0; i < w.pellets; i++) {
    const offset = w.pellets > 1 ? (i / (w.pellets - 1) - 0.5) * w.spread : rand(-w.spread, w.spread);
    shoot(player.x, player.y, aim + offset, w.speed, w.damage, w.color, true, w.damage > 5 ? 12 : 5);
  }
}
function damagePlayer(amount) {
  if (player.safe > 0) return;
  player.safe = 0.8;
  sfx('hurt');
  player.hurt = 4; // shield starts recharging after this many seconds
  const absorbed = Math.min(player.shield, amount);
  player.shield -= absorbed;
  player.hp -= amount - absorbed;
  if (player.hp <= 0) state = 'over';
}
function swapWeapon() {
  player.current = (player.current + 1) % player.weapons.length;
}
function dash() {
  if (player.dashCool > 0) return;
  player.dash = 0.16;
  sfx('dash');
  player.dashCool = 1.2;
  player.safe = Math.max(player.safe, 0.3);
}

// ================= Update =================
const hasDoor = (dx, dy) => rooms.has(`${room.x + dx},${room.y + dy}`);
function move(o, vx, vy, dt) {
  const half = o.size / 2, r = half * 0.75, speed = Math.hypot(vx, vy);
  const nx = clamp(o.x + vx * dt, WALL + half, W - WALL - half);
  const xFree = !blockAt(nx, o.y, r);
  if (xFree) o.x = nx;
  const ny = clamp(o.y + vy * dt, WALL + half, H - WALL - half);
  const yFree = !blockAt(o.x, ny, r);
  if (yFree) o.y = ny;
  // Enemies that hit a block slide around it instead of getting stuck.
  if (o === player || (xFree && yFree)) return;
  const slide = speed * dt;
  if (!xFree) {
    const y = clamp(o.y + (vy < 0 ? -slide : slide), WALL + half, H - WALL - half);
    if (!blockAt(o.x, y, r)) o.y = y;
  } else {
    const x = clamp(o.x + (vx < 0 ? -slide : slide), WALL + half, W - WALL - half);
    if (!blockAt(x, o.y, r)) o.x = x;
  }
}

// Death knight: walk, lock on to the player's tile, pause as a warning, then charge in a straight line.
const WINDUP = 0.9, CHARGE_SPEED = 560;
function updateCharger(e, dt) {
  const p = player;
  if (e.target && e.windup > 0) { e.windup -= dt; return; } // standing still: time to get out of the way
  if (e.target) {
    const d = dist(e, e.target), step = Math.min(d, CHARGE_SPEED * dt);
    const x = d ? e.x + (e.target.x - e.x) / d * step : e.x;
    const y = d ? e.y + (e.target.y - e.y) / d * step : e.y;
    const blocked = smash(x, y, e.size * 0.375);
    if (!blocked) { e.x = x; e.y = y; }
    if (dist(e, p) < e.size / 2 + 12) damagePlayer(2);
    if (blocked || d <= step) { e.target = null; e.cool = 1.6; } // rest after the charge
    return;
  }
  const a = Math.atan2(p.y - e.y, p.x - e.x);
  move(e, Math.cos(a) * e.speed, Math.sin(a) * e.speed, dt);
  if (dist(e, p) < e.size / 2 + 12) damagePlayer(1);
  if ((e.cool -= dt) <= 0) {
    // Centre of the floor tile the player is standing on right now.
    const tile = v => WALL + Math.floor((v - WALL) / BLOCK) * BLOCK + BLOCK / 2;
    const half = e.size / 2;
    e.target = { x: clamp(tile(p.x), WALL + half, W - WALL - half), y: clamp(tile(p.y), WALL + half, H - WALL - half), tileX: tile(p.x), tileY: tile(p.y) };
    e.windup = WINDUP;
    sfx('warn');
  }
}

// ----- Bosses -----
function updateBoss(e, dt) {
  const p = player;
  const aim = Math.atan2(p.y - e.y, p.x - e.x), d = dist(e, p), atk = e.attack;
  if (d < e.size * 0.4 + 12) damagePlayer(atk && atk.kind === 'lunge' && atk.t <= 0 ? 2 : 1);

  if (atk && atk.kind === 'lunge') { // warning first, then a fast dash in the locked direction
    if (atk.t > 0) { atk.t -= dt; return; }
    const step = 800 * dt, half = e.size / 2;
    const x = e.x + Math.cos(atk.angle) * step, y = e.y + Math.sin(atk.angle) * step;
    const stopped = x < WALL + half || x > W - WALL - half || y < WALL + half || y > H - WALL - half || smash(x, y, half * 0.75);
    if (!stopped) { e.x = x; e.y = y; }
    else { e.attack = null; e.cool = 1.0; } // only a wall or pillar ends the lunge
    return;
  }
  if (atk && atk.kind === 'volley') { // three patterns in a row: aim lines follow, lock, then fire
    atk.t -= dt;
    if (atk.t > LOCK_TIME) atk.angle = aim;
    if (atk.t <= 0) {
      for (const off of VOLLEYS[atk.step]) shoot(e.x, e.y, atk.angle + off, 650, 2, PALETTE.e, false, 13, { arrow: true, big: true });
      sfx('cannon');
      if (++atk.step < VOLLEYS.length) atk.t = 0.8;
      else { e.attack = null; e.special = 5.5; e.cool = 0.8; }
    }
    return;
  }
  if (atk && atk.kind === 'raise') { // Bone Champion calls 2-3 undead knights, never more than 8 at once
    if ((atk.t -= dt) <= 0) {
      const space = MAX_MOBS - enemies.filter(o => !o.boss && o.hp > 0).length;
      const n = Math.min(space, 3 + Math.floor(Math.random() * 3)); // 3-5
      for (let i = 0; i < n; i++) {
        let x, y, tries = 0;
        do { x = rand(WALL + 40, W - WALL - 40); y = rand(WALL + 40, H - WALL - 40); }
        while (++tries < 200 && (Math.hypot(x - p.x, y - p.y) < 200 || blockAt(x, y, ENEMIES.knight.size / 2)));
        spawn('knight', x, y);
      }
      e.attack = null; e.cool = 1.0;
    }
    return;
  }
  if (atk && atk.kind === 'summon') {
    if ((atk.t -= dt) <= 0) {
      for (const off of [-1.3, 0, 1.3]) shoot(e.x, e.y, aim + off, 195, 1, PALETTE.t, false, 12, { homing: true, gate: true, life: 6 });
      e.attack = null; e.special = 7.5; e.cool = 1.5;
    }
    return;
  }

  const dir = e.type !== 'boneKnight' && d < 220 ? -1 : 1; // ranged bosses keep their distance
  move(e, Math.cos(aim) * e.speed * dir, Math.sin(aim) * e.speed * dir, dt);
  e.cool -= dt;
  e.special -= dt;

  if (e.type === 'boneKnight') { // melee only: no projectiles
    if (e.cool <= 0) { // every 4th attack is a summon, unless the room already has 10 mobs
      e.attacks = (e.attacks || 0) + 1;
      const full = enemies.filter(o => !o.boss).length >= MAX_MOBS;
      e.attack = e.attacks % 4 === 0 && !full ? { kind: 'raise', t: 0.7 } : { kind: 'lunge', t: 0.65, angle: aim };
      sfx('warn');
    }
  } else if (e.type === 'boneArcher') {
    if (e.special <= 0) { e.attack = { kind: 'volley', t: 1.15, angle: aim, step: 0 }; sfx('warn'); }
    else if (e.cool <= 0) { e.cool = 0.2; shoot(e.x, e.y, aim + rand(-0.08, 0.08), 360, 1, PALETTE.e, false, 5, { arrow: true }); }
  } else {
    if (e.special <= 0) { e.attack = { kind: 'summon', t: 0.7 }; sfx('warn'); }
    else if (e.cool <= 0) { // alternates between a ring and an aimed burst
      e.cool = 1.1;
      e.ring = !e.ring;
      const turn = Math.random();
      if (e.ring) for (let i = 0; i < 14; i++) shoot(e.x, e.y, turn + i * Math.PI * 2 / 14, 180, 1, PALETTE.r, false, 8);
      else for (let i = -1; i <= 1; i++) shoot(e.x, e.y, aim + i * 0.25, 290, 1, PALETTE.o, false, 9);
    }
  }
}
const VOLLEYS = [[-0.3, 0, 0.3], [-0.48, -0.16, 0.16, 0.48], [-0.14, 0, 0.14]]; // spread, wide fan, tight
const LOCK_TIME = 0.45, MAX_MOBS = 10; // most non-boss enemies the Bone Champion allows

// How far a shot travels from (x, y) before hitting a wall or block.
function rayLength(x, y, angle, r, throughCrates) {
  let n = 0;
  for (; n < 1000; n += 8) {
    const px = x + Math.cos(angle) * n, py = y + Math.sin(angle) * n;
    if (px < WALL || px > W - WALL || py < WALL || py > H - WALL || (b => b && !(throughCrates && b.hp !== Infinity))(blockAt(px, py, r))) break;
  }
  return n;
}

// A broken crate may leave energy or a heart behind.
function breakCrate(crate, byPlayer) {
  room.blocks.splice(room.blocks.indexOf(crate), 1);
  sfx('crate');
  const x = crate.x + BLOCK / 2, y = crate.y + BLOCK / 2, roll = Math.random();
  if (roll < 0.55) pickups.push({ kind: 'energy', amount: 20, x, y });
  else if (roll < 0.8) pickups.push({ kind: 'heart', x, y });
  if (byPlayer) score += 5;
}

// A charging enemy smashes crates in its way. Returns the pillar that stops it, if any.
function smash(x, y, r) {
  let block;
  while ((block = blockAt(x, y, r)) && block.hp !== Infinity) breakCrate(block, false);
  return block;
}

function update(dt) {
  if (state !== 'playing') return;
  const p = player;
  banner -= dt;
  p.cool -= dt; p.hurt -= dt; p.safe -= dt; p.dash -= dt; p.dashCool -= dt;
  if (p.hurt <= 0 && p.shield < p.maxShield) p.shield = Math.min(p.maxShield, p.shield + dt);

  let mx = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
  let my = (keys.KeyS || keys.ArrowDown ? 1 : 0) - (keys.KeyW || keys.ArrowUp ? 1 : 0);
  const len = Math.hypot(mx, my);
  if (len) { p.dx = mx / len; p.dy = my / len; mx = p.dx; my = p.dy; }
  p.size = 30;
  if (p.dash > 0) move(p, p.dx * 700, p.dy * 700, dt);
  else move(p, mx * 220, my * 220, dt);
  if (mouse.down && p.cool <= 0) fire();

  for (const e of enemies) {
    e.flash -= dt;
    if ((e.wake -= dt) > 0) continue;
    if (e.boss) { updateBoss(e, dt); continue; }
    if (e.type === 'deathKnight') { updateCharger(e, dt); continue; }
    const a = Math.atan2(p.y - e.y, p.x - e.x), d = dist(e, p);
    const ranged = e.type === 'archer' || e.type === 'sorcerer';
    const dir = ranged && d < 220 ? -1 : 1; // ranged enemies keep their distance
    move(e, Math.cos(a) * e.speed * dir, Math.sin(a) * e.speed * dir, dt);
    if (d < e.size / 2 + 12) damagePlayer(1);
    if (e.delay && (e.cool -= dt) <= 0) {
      e.cool = e.delay;
      if (e.type === 'archer') shoot(e.x, e.y, a, 260, 1, PALETTE.e, false, 5, { arrow: true });
      else if (e.type === 'sorcerer') { // each sorcerer may only have one homing orb at a time
        if (!bullets.some(b => b.owner === e)) shoot(e.x, e.y, a, 140, 1, PALETTE.t, false, 11, { homing: true, life: 5, owner: e });
      }
    }
  }

  for (const b of bullets) {
    if (b.homing) { // turn gradually towards the player, then fizzle out
      const current = Math.atan2(b.vy, b.vx), target = Math.atan2(p.y - b.y, p.x - b.x);
      const diff = Math.atan2(Math.sin(target - current), Math.cos(target - current));
      const angle = current + clamp(diff, -1.8 * dt, 1.8 * dt), speed = Math.hypot(b.vx, b.vy);
      b.vx = Math.cos(angle) * speed;
      b.vy = Math.sin(angle) * speed;
      if ((b.life -= dt) <= 0) b.dead = true;
    }
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    const block = blockAt(b.x, b.y, b.r);
    if (b.x < WALL || b.x > W - WALL || b.y < WALL || b.y > H - WALL) b.dead = true;
    else if (block) {
      b.dead = true;
      // Any projectile damages crates (pillars have infinite health). Giant arrows smash them outright.
      if ((block.hp -= b.big ? 4 : b.damage) <= 0) breakCrate(block, b.friendly);
    } else if (b.friendly) {
      const e = enemies.find(e => e.hp > 0 && dist(e, b) < e.size / 2 + b.r);
      if (e) { e.hp -= b.damage; e.flash = 0.08; b.dead = true; sfx('hit'); }
    } else if (dist(p, b) < 11 + b.r) { damagePlayer(b.damage); b.dead = true; }
  }
  bullets = bullets.filter(b => !b.dead);

  for (const e of enemies.filter(e => e.hp <= 0)) {
    score += e.boss ? 500 : 20;
    if (e.boss && floor === FINAL_FLOOR) state = 'won';
    pickups.push({ kind: 'energy', x: e.x, y: e.y });
    if (Math.random() < 0.12) pickups.push({ kind: 'heart', x: e.x + 14, y: e.y });
  }
  enemies = enemies.filter(e => e.hp > 0);
  if (!room.cleared && enemies.length === 0) {
    room.cleared = true;
    bullets = [];
    score += 50;
  }

  for (const item of pickups) {
    if (item.kind === 'weapon') continue; // taken with E
    const d = dist(p, item);
    if (d > 1 && (room.cleared || d <= BLOCK * 2)) { // pulled in within 2 tiles, or from anywhere once the room is safe
      item.x += (p.x - item.x) / d * Math.min(d, 420 * dt);
      item.y += (p.y - item.y) / d * Math.min(d, 420 * dt);
    }
    if (d < 24) {
      item.dead = true;
      sfx('pickup');
      if (item.kind === 'energy') p.energy = Math.min(p.maxEnergy, p.energy + (item.amount || 8));
      else p.hp = Math.min(p.maxHp, p.hp + 1);
    }
  }
  room.pickups = pickups = pickups.filter(i => !i.dead);

  if (!room.cleared) return;
  // Portal to the next floor.
  if ((room.type === 'exit' || room.type === 'boss') && Math.hypot(p.x - W / 2, p.y - H / 2) < 28) {
    floor++;
    p.hp = Math.min(p.maxHp, p.hp + 1);
    buildFloor();
    return;
  }
  // Doors.
  const midX = Math.abs(p.x - W / 2) < 40, midY = Math.abs(p.y - H / 2) < 40;
  const edge = WALL + p.size / 2 + 1;
  const go = (dx, dy, x, y) => enterRoom(rooms.get(`${room.x + dx},${room.y + dy}`), x, y);
  if (midY && p.x <= edge && mx < 0 && hasDoor(-1, 0)) go(-1, 0, W - edge - 8, H / 2);
  else if (midY && p.x >= W - edge && mx > 0 && hasDoor(1, 0)) go(1, 0, edge + 8, H / 2);
  else if (midX && p.y <= edge && my < 0 && hasDoor(0, -1)) go(0, -1, W / 2, H - edge - 8);
  else if (midX && p.y >= H - edge && my > 0 && hasDoor(0, 1)) go(0, 1, W / 2, edge + 8);
}

function interact() {
  const i = pickups.findIndex(it => it.kind === 'weapon' && dist(player, it) < 45);
  if (i < 0) return swapWeapon();
  const found = pickups[i].weapon;
  if (player.weapons.length < 2) {
    player.weapons.push(found);
    player.current = 1;
    pickups.splice(i, 1);
  } else {
    pickups[i].weapon = player.weapons[player.current]; // trade with the floor
    player.weapons[player.current] = found;
  }
}

// ================= Render =================
function drawRoom() {
  const stone = [0.27, 0.23, 0.36];
  rect(0, 0, W, H, stone);
  for (let y = WALL; y < H - WALL; y += 40)
    for (let x = WALL; x < W - WALL; x += 40)
      rect(x, y, 40, 40, (x + y) % 80 ? [0.14, 0.12, 0.2] : [0.16, 0.14, 0.23]);
  const door = room.cleared ? [0.14, 0.12, 0.2] : [0.6, 0.2, 0.2];
  if (hasDoor(-1, 0)) rect(0, H / 2 - 45, WALL, 90, door);
  if (hasDoor(1, 0))  rect(W - WALL, H / 2 - 45, WALL, 90, door);
  if (hasDoor(0, -1)) rect(W / 2 - 45, 0, 90, WALL, door);
  if (hasDoor(0, 1))  rect(W / 2 - 45, H - WALL, 90, WALL, door);
  if (room.cleared && (room.type === 'exit' || room.type === 'boss')) {
    const pulse = Math.sin(performance.now() / 200) * 4;
    circle(W / 2, H / 2, 32 + pulse, [0.3, 0.9, 0.9], 0.8);
    circle(W / 2, H / 2, 18 - pulse, [0.9, 1, 1]);
  }
}

function drawBlocks() {
  for (const { x, y, hp } of room.blocks) {
    rect(x + 3, y + 5, BLOCK, BLOCK, PALETTE.k, 0.45); // shadow
    if (hp === Infinity) { // stone pillar
      rect(x, y, BLOCK, BLOCK, [0.42, 0.4, 0.5]);
      rect(x + 4, y + 4, BLOCK - 8, BLOCK - 14, [0.62, 0.6, 0.7]);
    } else { // wooden crate, darker once damaged
      rect(x + 2, y + 2, 36, 36, hp < 4 ? [0.42, 0.26, 0.14] : PALETTE.n);
      for (const dy of [6, 30]) rect(x + 4, y + dy, 32, 4, [0.8, 0.58, 0.3]);
      line(x + 7, y + 31, -Math.PI / 4, 37, 4, [0.8, 0.58, 0.3]);
    }
  }
}

// half = half the length, wide = half the width. Curved back, two curved sides meeting at a point.
function orGate(x, y, angle, half, wide, color) {
  const cos = Math.cos(angle), sin = Math.sin(angle);
  const at = (u, v) => [x + u * cos - v * sin, y + u * sin + v * cos];
  const slice = t => {
    const v = wide * (1 - t * t);
    const front = -half * (1 - t) ** 2 + 2 * (1 - t) * t * half * 0.55 + half * t * t;
    const back = -half + half * 0.35 * (1 - (v / wide) ** 2);
    return { v, front, back };
  };
  for (let i = 0; i < 8; i++) {
    const a = slice(i / 8), b = slice((i + 1) / 8);
    for (const side of [1, -1]) quad([at(a.back, a.v * side), at(a.front, a.v * side), at(b.back, b.v * side), at(b.front, b.v * side)], color);
  }
}

function drawMinimap() {
  for (const r of rooms.values()) {
    const x = W - 90 + r.x * 14, y = 74 + r.y * 14;
    const color = r === room ? PALETTE.w : r.type === 'chest' ? PALETTE.y :
      r.type === 'exit' || r.type === 'boss' ? PALETTE.r : r.seen ? PALETTE.b : [0.4, 0.4, 0.45];
    rect(x, y, 11, 11, color, 0.85);
  }
}

function render() {
  if (rooms) {
    drawRoom();
    const p = player;
    drawBlocks();
    for (const i of pickups) {
      if (i.kind === 'weapon') {
        rect(i.x - 26, i.y + 4, 52, 20, PALETTE.n); // chest
        rect(i.x - 26, i.y + 10, 52, 3, PALETTE.y);
        circle(i.x, i.y - 12, 24, i.weapon.color, 0.25);
        gun(i.weapon.art, i.x, i.y - 12 + Math.sin(performance.now() / 250) * 3, 0, 3);
      } else circle(i.x, i.y, 6, i.kind === 'energy' ? [0.3, 0.7, 1] : PALETTE.r);
    }
    for (const e of enemies) { // warning: the targeted tile and the charge path
      if (!e.target || e.windup <= 0) continue;
      const { x, y, tileX, tileY } = e.target;
      rect(tileX - 20, tileY - 20, 40, 40, PALETTE.r, 0.35 + 0.45 * (1 - e.windup / WINDUP));
      line(e.x, e.y, Math.atan2(y - e.y, x - e.x), Math.hypot(x - e.x, y - e.y), 4, PALETTE.r);
    }
    for (const e of enemies) { // boss attack warnings on the floor
      const atk = e.attack;
      if (!atk) continue;
      if (atk.kind === 'lunge' && atk.t > 0) {
        line(e.x, e.y, atk.angle, rayLength(e.x, e.y, atk.angle, e.size * 0.375, true), e.size * 0.75, PALETTE.r, 0.35);
      } else if (atk.kind === 'volley') {
        const locked = atk.t <= LOCK_TIME;
        for (const off of VOLLEYS[atk.step]) line(e.x, e.y, atk.angle + off, rayLength(e.x, e.y, atk.angle + off, 13),
          locked ? 44 : 4, locked ? PALETTE.r : PALETTE.y, locked ? 0.45 : 0.8);
      }
    }
    for (const e of enemies) {
      if (e.wake > 0) circle(e.x, e.y, e.size / 2, PALETTE.r, 0.4); // spawn warning
      else sprite(e.art, e.x, e.y, e.size, p.x < e.x, e.flash > 0);
    }
    if (state !== 'title') {
    sprite('hero', p.x, p.y, 34, mouse.x < p.x, p.safe > 0 && Math.floor(p.safe * 12) % 2 === 0);
    const aim = Math.atan2(mouse.y - p.y, mouse.x - p.x);
    gun(p.weapons[p.current].art, p.x + Math.cos(aim) * 16, p.y + 6 + Math.sin(aim) * 16, aim, 2);
    }
    for (const b of bullets) {
      if (b.gate) { // OR-gate shape with its point towards the player
        orGate(b.x, b.y, Math.atan2(p.y - b.y, p.x - b.x), 20, 16, PALETTE.k);
        orGate(b.x, b.y, Math.atan2(p.y - b.y, p.x - b.x), 17, 13, b.color);
      } else if (b.arrow) {
        const angle = Math.atan2(b.vy, b.vx), back = angle + Math.PI;
        const k = b.big ? 3 : 1;
        line(b.x, b.y, back, 22 * k, 3 * k, PALETTE.n);
        line(b.x, b.y, back - 0.5, 9 * k, 3 * k, PALETTE.e); // arrowhead
        line(b.x, b.y, back + 0.5, 9 * k, 3 * k, PALETTE.e);
      } else {
        circle(b.x, b.y, b.r * 1.7, b.color, 0.3);
        circle(b.x, b.y, b.r, b.color);
        if (b.homing) circle(b.x, b.y, b.r * 0.45, PALETTE.w);
      }
    }
    for (const e of enemies) { // "!" above a boss that is about to use its special
      const atk = e.attack;
      if (!atk || (atk.kind === 'lunge' && atk.t <= 0)) continue;
      const top = Math.max(4, e.y - e.size / 2 - 34);
      rect(e.x - 7, top - 3, 14, 36, PALETTE.k);
      rect(e.x - 4, top, 8, 19, PALETTE.y);
      rect(e.x - 4, top + 23, 8, 8, PALETTE.y);
    }
    const boss = enemies.find(e => e.boss);
    if (boss) { rect(200, H - 26, 400, 12, PALETTE.k); rect(200, H - 26, 400 * boss.hp / boss.maxHp, 12, PALETTE.r); }
    if (state !== 'title') drawMinimap();
    for (let i = 0; i < 2 && state !== 'title'; i++) { // weapon slots, bottom left
      const x = 6 + i * 70, y = 550, w = p.weapons[i];
      rect(x, y, 66, 44, i === p.current ? PALETTE.y : [0.45, 0.42, 0.55]);
      rect(x + 3, y + 3, 60, 38, PALETTE.k, 0.92);
      if (w) gun(w.art, x + 33, y + 22, 0, 3.6, p.energy < w.cost ? 0.35 : 1);
    }
    if (state === 'playing') { // crosshair
      for (let i = 0; i < 4; i++) line(mouse.x + Math.cos(i * Math.PI / 2) * 5, mouse.y + Math.sin(i * Math.PI / 2) * 5, i * Math.PI / 2, 8, 3, PALETTE.w);
    }
    flush();
  } else {
    gl.clearColor(0.1, 0.08, 0.16, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
  }

  hud.hidden = !rooms || state === 'title';
  if (rooms) {
    const p = player, w = p.weapons[p.current];
    setBar('hp', Math.max(0, p.hp), p.maxHp);
    setBar('armour', Math.floor(p.shield), p.maxShield);
    setBar('mana', Math.floor(p.energy), p.maxEnergy);
    info.textContent = `Stage ${roundName()}  ·  Score ${score}  ·  ${w.name}${p.dashCool > 0 ? '' : '  ·  Dash ready'}`;
  }
  const near = rooms && pickups.find(i => i.kind === 'weapon' && dist(player, i) < 45);
  msg.textContent = state !== 'playing' ? '' :
    near ? `E: take ${near.weapon.name}` : banner > 0 ? `Stage ${roundName()}` :
    enemies.find(e => e.boss && e.wake > 0)?.title || '';
  if (state !== shownState) showMenu();
}

function setBar(id, value, max) {
  const bar = $(id);
  bar.firstElementChild.style.width = `${value / max * 100}%`;
  bar.lastElementChild.textContent = `${value}/${max}`;
}

// ----- Menus -----
let shownState;
function showMenu() {
  shownState = state;
  $('menu').hidden = state === 'playing';
  openSettings(false);
  if (state !== 'playing' && document.pointerLockElement) document.exitPointerLock();
  $('menuTitle').textContent = { title: 'DUNGEON DIVER', paused: 'Paused', over: 'You fell', won: 'Victory!' }[state] || '';
  $('menuText').textContent = state === 'over' ? `Stage ${roundName()}  ·  Score ${score}` :
    state === 'won' ? `The Arch Sorcerer is defeated. Score ${score}` : '';
  $('play').textContent = { title: 'Start', paused: 'Resume', over: 'Try again', won: 'Play again' }[state] || '';
  $('toMenu').hidden = state === 'title';
}
function openSettings(open) {
  $('settings').hidden = !open;
  $('buttons').hidden = open;
}
// Locking the pointer lets the sensitivity setting control the crosshair.
function lockPointer() {
  try { canvas.requestPointerLock()?.catch(() => {}); } catch {}
}
function resume() {
  state = 'playing';
  lockPointer();
}
function onClick(id, action) {
  $(id).addEventListener('click', () => {
    initAudio();
    sfx('click');
    $(id).blur();
    action();
  });
}
onClick('play', () => {
  if (state !== 'paused') {
    newGame();
    mouse.x = W / 2 + 100;
    mouse.y = H / 2;
  }
  resume();
});
onClick('settingsButton', () => openSettings(true));
onClick('back', () => openSettings(false));
onClick('toMenu', () => { makeMenuScene(); });
for (const key of ['music', 'sfx', 'sensitivity']) {
  const slider = $(`${key}Slider`), label = $(`${key}Value`);
  slider.value = settings[key];
  label.textContent = `${slider.value}%`;
  slider.addEventListener('input', () => {
    settings[key] = Number(slider.value);
    label.textContent = `${slider.value}%`;
    initAudio();
    applyVolume();
    try { localStorage.setItem('emberDelver', JSON.stringify(settings)); } catch {}
  });
  slider.addEventListener('change', () => { if (key === 'sfx') sfx('pickup'); });
}

// ================= Input =================
function aimAt(e) {
  const box = canvas.getBoundingClientRect();
  if (document.pointerLockElement === canvas) {
    const scale = W / box.width * settings.sensitivity / 100;
    mouse.x = clamp(mouse.x + e.movementX * scale, 0, W);
    mouse.y = clamp(mouse.y + e.movementY * scale, 0, H);
  } else {
    mouse.x = (e.clientX - box.left) * W / box.width;
    mouse.y = (e.clientY - box.top) * H / box.height;
  }
}
canvas.addEventListener('pointermove', aimAt);
canvas.addEventListener('pointerdown', e => {
  if (state !== 'playing' || e.button !== 0) return;
  if (document.pointerLockElement !== canvas) { aimAt(e); lockPointer(); }
  mouse.down = true;
});
addEventListener('pointerup', () => { mouse.down = false; });
// Pressing Esc releases the locked pointer, so treat that as pause.
document.addEventListener('pointerlockchange', () => {
  if (!document.pointerLockElement && state === 'playing') { mouse.down = false; state = 'paused'; }
});
addEventListener('keydown', e => {
  if (state === 'playing' && (e.code === 'Space' || e.code.startsWith('Arrow'))) e.preventDefault();
  keys[e.code] = true;
  if (e.repeat) return;
  if (e.code === 'KeyP' || e.code === 'Escape') {
    if (state === 'playing') state = 'paused';
    else if (state === 'paused' && e.code === 'KeyP') resume();
    return;
  }
  if (state !== 'playing') return;
  if (e.code === 'Space') dash();
  if (e.code === 'KeyE') interact();
});
addEventListener('keyup', e => { keys[e.code] = false; });
addEventListener('blur', () => {
  for (const k in keys) keys[k] = false;
  mouse.down = false;
  if (state === 'playing') state = 'paused';
});

// ================= Menu background: a random room with frozen enemies =================
function makeMenuScene() {
  newGame();
  floor = 1 + Math.floor(Math.random() * FINAL_FLOOR);
  const fights = [...rooms.values()].filter(r => r.type === 'fight');
  enterRoom(fights[Math.floor(Math.random() * fights.length)], W / 2, H / 2);
  enemies.forEach(e => { e.wake = 0; });
  state = 'title'; // update() does nothing on the title screen, so everything stays still
  shownState = undefined;
}

// ================= Main loop (fixed time step) =================
const STEP = 1 / 120;
let last = performance.now(), pending = 0;
function frame(now) {
  pending += Math.min((now - last) / 1000, 0.1);
  last = now;
  while (pending >= STEP) { update(STEP); pending -= STEP; }
  render();
  requestAnimationFrame(frame);
}
makeMenuScene();
requestAnimationFrame(frame);
