import * as THREE from 'three';
import { buildGirl, buildBoy } from './characters.js';
import { Network, checkServer } from './net.js';

/* ==================== إعدادات ==================== */
const MAX_HEARTS = 5;
const SPEED = 7;
const GRAVITY = -26;
const JUMP_VELOCITY = 9.5;
const MAX_ENERGY = 100;
const DOUBLE_JUMP_COST = 25;
const AURA_DRAIN = 16;

const SYMBOLS = ['{ }', '</>', ';', '( )', '=>', '#', '[ ]', '&&', '0/1'];
const CRYSTAL_COLORS = [0x00e5ff, 0xff4dd2, 0xffd740, 0x69f0ae, 0xb388ff, 0xff8a65, 0x40c4ff, 0xf06292, 0xccff90];

/* ==================== عناصر الواجهة ==================== */
const canvas = document.getElementById('game');
const scoreEl = document.getElementById('score');
const heartsEl = document.getElementById('hearts');
const energyBar = document.getElementById('energyBar');
const progressBar = document.getElementById('progressBar');
const waveEl = document.getElementById('wave');
const comboEl = document.getElementById('combo');
const overlay = document.getElementById('overlay');
const charOverlay = document.getElementById('charOverlay');
const serverOverlay = document.getElementById('serverOverlay');
const upgradeOverlay = document.getElementById('upgradeOverlay');
const upgradeTitle = document.getElementById('upgradeTitle');
const upgradeCards = document.getElementById('upgradeCards');
const endOverlay = document.getElementById('endOverlay');
const endTitle = document.getElementById('endTitle');
const endText = document.getElementById('endText');
const startBtn = document.getElementById('startBtn');
const restartBtn = document.getElementById('restartBtn');
const charContinue = document.getElementById('charContinue');
const serverListEl = document.getElementById('serverList');
const soloBtn = document.getElementById('soloBtn');
const backBtn = document.getElementById('backBtn');
const auraBtn = document.getElementById('auraBtn');
const jumpBtn = document.getElementById('jumpBtn');
const toast = document.getElementById('toast');

let toastTimer = 0;
function showToast(msg, ms = 2600) {
  toast.textContent = msg;
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), ms);
}

/* ==================== المشهد: داخل الآلة ==================== */
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x041a24);
scene.fog = new THREE.Fog(0x0e5a6b, 22, 70);

const camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 200);
const camOffset = new THREE.Vector3(0, 7.5, 11);
camera.position.set(0, 8, 12);

scene.add(new THREE.AmbientLight(0x88ccdd, 0.8));
const dirLight = new THREE.DirectionalLight(0xffffff, 1.5);
dirLight.position.set(6, 14, 8);
scene.add(dirLight);
const purpleLight = new THREE.PointLight(0x7c4dff, 26, 40);
purpleLight.position.set(-8, 5, -6);
scene.add(purpleLight);
const cyanLight = new THREE.PointLight(0x00e5ff, 30, 40);
cyanLight.position.set(9, 4, 7);
scene.add(cyanLight);

/* ==================== السماء ==================== */
function skyTexture() {
  const c = document.createElement('canvas');
  c.width = 16;
  c.height = 256;
  const x = c.getContext('2d');
  const gr = x.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, '#03131c');
  gr.addColorStop(0.42, '#0a3d4d');
  gr.addColorStop(0.6, '#11707f');
  gr.addColorStop(0.74, '#0a3d4d');
  gr.addColorStop(1, '#041a24');
  x.fillStyle = gr;
  x.fillRect(0, 0, 16, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const sky = new THREE.Mesh(
  new THREE.SphereGeometry(120, 32, 16),
  new THREE.MeshBasicMaterial({ map: skyTexture(), side: THREE.BackSide, fog: false })
);
scene.add(sky);

/* ==================== جبال الأفق ==================== */
const mountains = new THREE.Group();
{
  const mountainMat = new THREE.MeshStandardMaterial({ color: 0x0b3340, roughness: 1 });
  const capMat = new THREE.MeshStandardMaterial({ color: 0x14707f, roughness: 1 });
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + Math.random() * 0.3;
    const r = 58 + Math.random() * 10;
    const h = 10 + Math.random() * 12;
    const m = new THREE.Mesh(new THREE.ConeGeometry(9 + Math.random() * 7, h, 5), mountainMat);
    m.position.set(Math.cos(a) * r, h / 2 - 0.5, Math.sin(a) * r);
    m.rotation.y = Math.random() * Math.PI;
    mountains.add(m);
    const capM = new THREE.Mesh(new THREE.ConeGeometry(3 + Math.random() * 2, h * 0.25, 5), capMat);
    capM.position.set(m.position.x, h - h * 0.12, m.position.z);
    mountains.add(capM);
  }
}
scene.add(mountains);

/* ==================== الأرضية: لوحة إلكترونية ==================== */
function groundTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const x = c.getContext('2d');
  x.fillStyle = '#0f2c3f';
  x.fillRect(0, 0, 256, 256);
  const palette = ['#12354a', '#0d2838', '#153c52', '#102f44'];
  for (let ty = 0; ty < 8; ty++) {
    for (let tx = 0; tx < 8; tx++) {
      x.fillStyle = palette[Math.floor(Math.random() * palette.length)];
      x.fillRect(tx * 32, ty * 32, 32, 32);
    }
  }
  /* خطوط دوائر كهربائية */
  x.strokeStyle = 'rgba(77, 227, 255, 0.20)';
  x.lineWidth = 2;
  for (let i = 0; i < 14; i++) {
    const px = Math.floor(Math.random() * 8) * 32;
    const py = Math.floor(Math.random() * 8) * 32;
    x.beginPath();
    x.moveTo(px, py);
    if (Math.random() < 0.5) {
      x.lineTo(px + 64, py);
      x.lineTo(px + 64, py + 32);
    } else {
      x.lineTo(px, py + 64);
      x.lineTo(px + 32, py + 64);
    }
    x.stroke();
    x.fillStyle = 'rgba(77, 227, 255, 0.35)';
    x.fillRect(px - 2, py - 2, 5, 5);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(24, 24);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const ground = new THREE.Mesh(
  new THREE.CircleGeometry(90, 64),
  new THREE.MeshStandardMaterial({ map: groundTexture(), roughness: 0.9, metalness: 0.15 })
);
ground.rotation.x = -Math.PI / 2;
scene.add(ground);

const grid = new THREE.GridHelper(120, 120, 0x2bb8c9, 0x1a4a5a);
grid.position.y = 0.02;
grid.material.opacity = 0.22;
grid.material.transparent = true;
scene.add(grid);

/* ==================== نجوم ==================== */
const starGeo = new THREE.BufferGeometry();
const starCount = 300;
const starPos = new Float32Array(starCount * 3);
for (let i = 0; i < starCount; i++) {
  const r = 30 + Math.random() * 45;
  const theta = Math.random() * Math.PI * 2;
  const phi = Math.random() * Math.PI * 0.5;
  starPos[i * 3] = Math.cos(theta) * Math.cos(phi) * r;
  starPos[i * 3 + 1] = Math.sin(phi) * r + 2;
  starPos[i * 3 + 2] = Math.sin(theta) * Math.cos(phi) * r;
}
starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
const stars = new THREE.Points(
  starGeo,
  new THREE.PointsMaterial({ color: 0xaee9ff, size: 0.22, transparent: true, opacity: 0.9, fog: false })
);
scene.add(stars);

/* ==================== مطر الأرقام (0/1) ==================== */
const bitTextures = ['0', '1'].map((ch) => {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d');
  x.font = 'bold 48px monospace';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillStyle = '#4de3ff';
  x.fillText(ch, 32, 32);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
});
const bits = [];
for (let i = 0; i < 40; i++) {
  const s = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: bitTextures[i % 2], transparent: true, opacity: 0.35, depthWrite: false })
  );
  s.userData = {
    speed: 1 + Math.random() * 2,
    y: Math.random() * 12,
    x: (Math.random() - 0.5) * 40,
    z: (Math.random() - 0.5) * 40,
  };
  scene.add(s);
  bits.push(s);
}

/* ==================== نصوص طائرة ==================== */
function makeTextSprite(text, color = '#9ae6ff', size = 0.9) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.font = 'bold 74px "Courier New", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = color;
  ctx.shadowBlur = 24;
  ctx.fillStyle = color;
  ctx.fillText(text, 128, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: 0.85, depthWrite: false });
  const sp = new THREE.Sprite(mat);
  sp.scale.set(2.4 * size, 1.2 * size, 1);
  return sp;
}

const floaters = [];
const codeSymbols = ['{ }', '</>', ';', '=>', '()', '#', '[]', '&&', '||', '101', 'if', 'for'];
for (let i = 0; i < 16; i++) {
  const sp = makeTextSprite(codeSymbols[i % codeSymbols.length], i % 2 ? '#7ee8ff' : '#ff9df0', 0.7 + Math.random() * 0.6);
  const a = Math.random() * Math.PI * 2;
  const r = 12 + Math.random() * 10;
  sp.position.set(Math.cos(a) * r, 3 + Math.random() * 6, Math.sin(a) * r);
  sp.userData = { baseY: sp.position.y, phase: Math.random() * 10, speed: 0.3 + Math.random() * 0.4 };
  scene.add(sp);
  floaters.push(sp);
}

/* ==================== ديكورات العالم ==================== */
const mkBox = (w, h, d, m, x = 0, y = 0, z = 0) => {
  const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  b.position.set(x, y, z);
  return b;
};

const propColors = [0x00e5ff, 0xff4dd2, 0x69f0ae, 0xb388ff, 0xffd740];
const propGroup = new THREE.Group();
scene.add(propGroup);
const props = [];
const propCenter = new THREE.Vector3(0, 0, 0);

const towerMat = new THREE.MeshStandardMaterial({ color: 0x14384a, roughness: 0.85, metalness: 0.25 });

function makeProp(i) {
  const g = new THREE.Group();
  const c = propColors[i % propColors.length];
  const glow = new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.7, roughness: 0.4 });
  const kind = i % 3;

  if (kind === 0) {
    /* برج بيانات */
    g.add(mkBox(0.8, 2.4, 0.8, towerMat, 0, 1.2, 0));
    for (let k = 0; k < 4; k++) {
      g.add(mkBox(0.4, 0.08, 0.02, glow, 0, 0.5 + k * 0.45, 0.41));
    }
    g.add(mkBox(0.9, 0.1, 0.9, towerMat, 0, 2.45, 0));
  } else if (kind === 1) {
    /* مكعب ملف */
    const geo = new THREE.BoxGeometry(0.7, 0.7, 0.7);
    const cube = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0x0f2c3f, roughness: 0.8 }));
    cube.position.y = 0.8;
    cube.rotation.set(0.3, 0.5, 0.1);
    g.add(cube);
    const edges = new THREE.LineSegments(
      new THREE.EdgesGeometry(geo),
      new THREE.LineBasicMaterial({ color: c })
    );
    edges.position.copy(cube.position);
    edges.rotation.copy(cube.rotation);
    g.add(edges);
  } else {
    /* بوابة بيانات */
    g.add(mkBox(0.28, 2.2, 0.28, towerMat, -0.9, 1.1, 0));
    g.add(mkBox(0.28, 2.2, 0.28, towerMat, 0.9, 1.1, 0));
    g.add(mkBox(2.2, 0.26, 0.32, glow, 0, 2.25, 0));
  }
  return g;
}

for (let i = 0; i < 24; i++) {
  const p = makeProp(i);
  propGroup.add(p);
  props.push(p);
}

function layProps(center) {
  props.forEach((p, i) => {
    const a = (i / props.length) * Math.PI * 2 + Math.random() * 0.6;
    const r = 14 + Math.random() * 30;
    p.position.set(center.x + Math.cos(a) * r, 0, center.z + Math.sin(a) * r);
    p.rotation.y = Math.random() * Math.PI * 2;
    p.scale.setScalar(0.7 + Math.random() * 0.7);
  });
  propCenter.copy(center);
}
layProps(new THREE.Vector3(0, 0, 0));

/* ==================== اللاعب ==================== */
const player = new THREE.Group();
scene.add(player);

const glowMat = new THREE.MeshBasicMaterial({ color: 0x00e5ff });
const ring = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.02, 8, 48), glowMat);
ring.rotation.x = Math.PI / 2;
ring.position.y = 0.06;
player.add(ring);
player.userData.ring = ring;

let selectedChar = 'girl';
let auraKind = 'love';

function applyCharacter(kind) {
  selectedChar = kind;
  for (const child of [...player.children]) {
    if (child !== ring) player.remove(child);
  }
  const model = kind === 'boy' ? buildBoy() : buildGirl();
  player.add(model);
  player.userData.parts = model.userData.parts;
  auraKind = kind === 'boy' ? 'fire' : 'love';
  auraBtn.textContent = kind === 'boy' ? '🔥' : '💖';
  auraBtn.classList.toggle('fire', kind === 'boy');
  if (typeof previewGirl !== 'undefined') {
    previewGirl.scale.setScalar(kind === 'girl' ? 1.15 : 1);
    previewBoy.scale.setScalar(kind === 'boy' ? 1.15 : 1);
  }
}

/* معاينة الشخصيات في القائمة */
const previews = new THREE.Group();
scene.add(previews);
const previewGirl = buildGirl();
previewGirl.position.set(1.2, 0, 0.4);
const previewBoy = buildBoy();
previewBoy.position.set(-1.2, 0, 0.4);
previews.add(previewGirl, previewBoy);
applyCharacter('girl');
player.visible = false;

/* ==================== المدخلات ==================== */
const keys = {};
window.addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
  if (e.key === ' ' && !e.repeat) jumpQueued = 0.15;
  keys[e.key.toLowerCase()] = true;
});
window.addEventListener('keyup', (e) => {
  keys[e.key.toLowerCase()] = false;
});

if (window.matchMedia('(pointer: coarse)').matches) {
  window.addEventListener('contextmenu', (e) => e.preventDefault());
}

const joystick = document.getElementById('joystick');
const stick = document.getElementById('stick');
const joy = { x: 0, y: 0, active: false, pointerId: null };

function joyMove(e) {
  if (!joy.active || e.pointerId !== joy.pointerId) return;
  e.preventDefault();
  const rect = joystick.getBoundingClientRect();
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  let dx = e.clientX - cx;
  let dy = e.clientY - cy;
  const max = rect.width / 2 - 22;
  const len = Math.hypot(dx, dy);
  if (len > max) {
    dx = (dx / len) * max;
    dy = (dy / len) * max;
  }
  stick.style.transform = `translate(${dx}px, ${dy}px)`;
  joy.x = dx / max;
  joy.y = dy / max;
}
function joyEnd(e) {
  if (e.pointerId !== joy.pointerId) return;
  joy.active = false;
  joy.pointerId = null;
  joy.x = 0;
  joy.y = 0;
  stick.style.transform = 'translate(0px, 0px)';
}
joystick.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  joy.active = true;
  joy.pointerId = e.pointerId;
  joystick.setPointerCapture(e.pointerId);
  joyMove(e);
});
joystick.addEventListener('pointermove', joyMove);
joystick.addEventListener('pointerup', joyEnd);
joystick.addEventListener('pointercancel', joyEnd);

jumpBtn.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  jumpQueued = 0.15;
});

/* ==================== البلورات ==================== */
const crystals = [];
const crystalGroup = new THREE.Group();
scene.add(crystalGroup);

for (let i = 0; i < 9; i++) {
  const color = CRYSTAL_COLORS[i % CRYSTAL_COLORS.length];
  const g = new THREE.Group();

  const mesh = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.42, 0),
    new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.8, roughness: 0.2, metalness: 0.4 })
  );
  g.add(mesh);

  const halo = new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.015, 6, 40), new THREE.MeshBasicMaterial({ color }));
  halo.rotation.x = Math.PI / 2;
  g.add(halo);

  const label = makeTextSprite(SYMBOLS[i], '#' + new THREE.Color(color).getHexString(), 0.55);
  label.position.y = 0.85;
  g.add(label);

  const a = (i / 9) * Math.PI * 2 + 0.4;
  const r = 4.5 + (i % 3) * 4;
  g.position.set(Math.cos(a) * r, 1.1, Math.sin(a) * r);
  g.userData = { baseY: 1.1, phase: i * 1.3, collected: false };
  crystalGroup.add(g);
  crystals.push(g);
}

/* ==================== الأعداء (Bugs) ==================== */
const bugs = [];
const bugGroup = new THREE.Group();
scene.add(bugGroup);

const bugColors = { crawler: 0xff3b5c, jumper: 0xff8a65, thief: 0xccff90, boss: 0xd500f9 };

function makeBug(type, x, z) {
  const g = new THREE.Group();
  const color = bugColors[type];

  const bodyMat = new THREE.MeshStandardMaterial({
    color,
    emissive: color,
    emissiveIntensity: 0.5,
    roughness: 0.4,
  });
  g.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.38, 0), bodyMat));

  const eyeGeo = new THREE.SphereGeometry(0.09, 8, 8);
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const pupilMat = new THREE.MeshBasicMaterial({ color: 0x000000 });
  const pupilGeo = new THREE.SphereGeometry(0.045, 8, 8);

  const e1 = new THREE.Mesh(eyeGeo, eyeMat);
  e1.position.set(0.14, 0.12, 0.32);
  const e2 = new THREE.Mesh(eyeGeo, eyeMat);
  e2.position.set(-0.14, 0.12, 0.32);
  const p1 = new THREE.Mesh(pupilGeo, pupilMat);
  p1.position.set(0.14, 0.12, 0.39);
  const p2 = new THREE.Mesh(pupilGeo, pupilMat);
  p2.position.set(-0.14, 0.12, 0.39);
  g.add(e1, e2, p1, p2);

  if (type === 'boss') g.scale.setScalar(2.2);
  if (type === 'thief') g.add(mkBox(0.26, 0.26, 0.26, new THREE.MeshStandardMaterial({ color: 0x5a4a20, roughness: 0.8 }), 0, 0.42, -0.2));

  g.position.set(x, 0.7, z);
  g.userData = {
    type,
    hp: type === 'boss' ? 6 : 1,
    dir: new THREE.Vector3(Math.random() - 0.5, 0, Math.random() - 0.5).normalize(),
    timer: 0,
    frozen: 0,
    carry: false,
    hop: 0,
    speed: type === 'boss' ? 1.4 : 2 + Math.random() * 1.5,
  };
  bugGroup.add(g);
  bugs.push(g);
  return g;
}

function pickBugType() {
  const r = Math.random();
  if (state.wave >= 4 && r < 0.18) return 'thief';
  if (state.wave >= 2 && r < 0.45) return 'jumper';
  return 'crawler';
}

function spawnBug(type = 'crawler') {
  const a = Math.random() * Math.PI * 2;
  const r = 9 + Math.random() * 8;
  return makeBug(type, player.position.x + Math.cos(a) * r, player.position.z + Math.sin(a) * r);
}

function spawnBoss() {
  if (bugs.some((b) => b.userData.type === 'boss')) return;
  const a = Math.random() * Math.PI * 2;
  makeBug('boss', player.position.x + Math.cos(a) * 10, player.position.z + Math.sin(a) * 10);
  showToast('⚠️ وحش النواة ظهر! اهزمه!');
  beep(80, 0.5, 'sawtooth', 0.2);
}

function clearBugs() {
  for (const b of [...bugs]) bugGroup.remove(b);
  bugs.length = 0;
}

function damageBug(b, dmg = 1) {
  const u = b.userData;
  u.hp -= dmg;
  burst(b.position.clone(), u.type === 'boss' ? 0xd500f9 : 0xff3b5c, u.type === 'boss' ? 20 : 8);
  if (u.hp <= 0) {
    killBug(b);
  } else {
    beep(340, 0.08, 'square', 0.08);
    b.scale.multiplyScalar(0.94);
  }
}

function killBug(b) {
  const u = b.userData;
  state.kills++;
  state.score += u.type === 'boss' ? 10 : 1;
  popup(u.type === 'boss' ? '+10' : '+1', '#ff9df0', b.position);
  bugGroup.remove(b);
  bugs.splice(bugs.indexOf(b), 1);
  beep(700, 0.08, 'square', 0.08);
  if (u.type === 'boss') {
    shake(0.6, 0.45);
    burst(b.position.clone(), 0xd500f9, 30);
    levelComplete();
  }
  updateHUD();
}

/* ==================== القوى الخاصة (Power-ups) ==================== */
const powerups = [];
const pickupGroup = new THREE.Group();
scene.add(pickupGroup);

const POWERUPS = [
  { id: 'shield', color: 0x7ee8ff, icon: '🛡' },
  { id: 'freeze', color: 0x9ae6ff, icon: '❄' },
  { id: 'bomb', color: 0xff8a65, icon: '💥' },
];

function spawnPowerup() {
  const k = POWERUPS[Math.floor(Math.random() * POWERUPS.length)];
  const g = new THREE.Group();
  const cube = new THREE.Mesh(
    new THREE.BoxGeometry(0.5, 0.5, 0.5),
    new THREE.MeshStandardMaterial({ color: k.color, emissive: k.color, emissiveIntensity: 0.8, roughness: 0.3 })
  );
  g.add(cube);
  const label = makeTextSprite(k.icon, '#ffffff', 0.4);
  label.position.y = 0.7;
  g.add(label);
  const a = Math.random() * Math.PI * 2;
  const r = 5 + Math.random() * 7;
  g.position.set(player.position.x + Math.cos(a) * r, 1.0, player.position.z + Math.sin(a) * r);
  g.userData = { kind: k.id, phase: Math.random() * 6 };
  pickupGroup.add(g);
  powerups.push(g);
}

function applyPowerup(kind) {
  if (kind === 'shield') {
    state.invuln = Math.max(state.invuln, 6);
    showToast('🛡️ درع 6 ثواني!');
  } else if (kind === 'freeze') {
    bugs.forEach((b) => (b.userData.frozen = 4));
    showToast('❄️ تجميد الأعداء 4 ثواني!');
  } else {
    for (const b of [...bugs]) damageBug(b, 2);
    showToast('💥 تفجير!');
  }
  beep(880, 0.12, 'sine', 0.1);
  vibrate(40);
}

/* ==================== الجسيمات والنصوص الطايرة ==================== */
const particles = [];
const particleGeo = new THREE.SphereGeometry(0.06, 6, 6);

function burst(pos, color, n = 12) {
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(particleGeo, new THREE.MeshBasicMaterial({ color, transparent: true }));
    m.position.copy(pos);
    scene.add(m);
    particles.push({
      mesh: m,
      vel: new THREE.Vector3((Math.random() - 0.5) * 4, Math.random() * 3 + 1, (Math.random() - 0.5) * 4),
      life: 0.8,
    });
  }
}

function dustBurst() {
  for (let i = 0; i < 10; i++) {
    const m = new THREE.Mesh(particleGeo, new THREE.MeshBasicMaterial({ color: 0x4de3ff, transparent: true }));
    m.position.set(
      player.position.x + (Math.random() - 0.5) * 0.6,
      0.06,
      player.position.z + (Math.random() - 0.5) * 0.6
    );
    scene.add(m);
    particles.push({
      mesh: m,
      vel: new THREE.Vector3((Math.random() - 0.5) * 3, Math.random() * 1.5, (Math.random() - 0.5) * 3),
      life: 0.5,
    });
  }
}

function updateParticles(dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life -= dt;
    p.mesh.position.addScaledVector(p.vel, dt);
    p.vel.y -= 9 * dt;
    p.mesh.material.opacity = Math.max(0, p.life / 0.8);
    p.mesh.scale.setScalar(Math.max(0.001, p.life / 0.8));
    if (p.life <= 0) {
      scene.remove(p.mesh);
      p.mesh.material.dispose();
      particles.splice(i, 1);
    }
  }
}

const popups = [];
function popup(text, color, pos) {
  const sp = makeTextSprite(text, color, 0.45);
  sp.position.copy(pos).add(new THREE.Vector3(0, 1.6, 0));
  scene.add(sp);
  popups.push({ sp, life: 0.9 });
}

function updatePopups(dt) {
  for (let i = popups.length - 1; i >= 0; i--) {
    const p = popups[i];
    p.life -= dt;
    p.sp.position.y += dt * 1.4;
    p.sp.material.opacity = Math.max(0, p.life / 0.9);
    if (p.life <= 0) {
      scene.remove(p.sp);
      p.sp.material.map.dispose();
      p.sp.material.dispose();
      popups.splice(i, 1);
    }
  }
}

/* اهتزاز الكاميرا */
let shakeTime = 0;
let shakeMag = 0;
function shake(time, mag) {
  shakeTime = Math.max(shakeTime, time);
  shakeMag = Math.max(shakeMag, mag);
}

/* ==================== الصوت ==================== */
let audioCtx = null;
function initAudio() {
  if (!audioCtx) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (Ctx) audioCtx = new Ctx();
  }
  if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
}
function beep(freq, dur = 0.12, type = 'sine', vol = 0.15, delay = 0) {
  if (!audioCtx) return;
  const t = audioCtx.currentTime + delay;
  const o = audioCtx.createOscillator();
  const g = audioCtx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(audioCtx.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}
function vibrate(ms) {
  if (navigator.vibrate) navigator.vibrate(ms);
}

/* ==================== الحالة والإحصائيات ==================== */
const state = {
  mode: 'menu',
  score: 0,
  hearts: MAX_HEARTS,
  energy: MAX_ENERGY,
  combo: 0,
  comboTimer: 0,
  progress: 0,
  wave: 1,
  kills: 0,
  invuln: 0,
  time: 0,
  best: Number(localStorage.getItem('sara-best') || 0),
};

const stats = {
  speed: 1,
  magnet: 1,
  auraPower: 1,
  energyRegen: 1,
  canDoubleJump: false,
  enemySlow: 1,
};

function resetStats() {
  stats.speed = 1;
  stats.magnet = 1;
  stats.auraPower = 1;
  stats.energyRegen = 1;
  stats.canDoubleJump = false;
  stats.enemySlow = 1;
}

const meta = JSON.parse(localStorage.getItem('sara-meta') || '{"xp":0}');
function addXp(n) {
  meta.xp += n;
  localStorage.setItem('sara-meta', JSON.stringify(meta));
}
function metaLevel() {
  return Math.floor(Math.sqrt(meta.xp / 100)) + 1;
}

/* ==================== الترقيات ==================== */
const UPGRADES = [
  { icon: '⚡', name: 'سرعة الحركة', desc: '+10%', apply: () => (stats.speed *= 1.1) },
  { icon: '❤️', name: 'قلب إضافي', desc: '+1 قلب', apply: () => (state.hearts = Math.min(MAX_HEARTS, state.hearts + 1)) },
  { icon: '🧲', name: 'مغناطيس', desc: 'جذب الرموز', apply: () => (stats.magnet *= 1.6) },
  { icon: '🦘', name: 'قفزة مزدوجة', desc: 'اقفز مرتين', apply: () => (stats.canDoubleJump = true) },
  { icon: '✨', name: 'هالة أقوى', desc: '+50% قوة', apply: () => (stats.auraPower *= 1.5) },
  { icon: '🔋', name: 'طاقة أسرع', desc: '+40% تجدد', apply: () => (stats.energyRegen *= 1.4) },
  { icon: '💊', name: 'شفاء كامل', desc: 'كل القلوب', apply: () => (state.hearts = MAX_HEARTS) },
  { icon: '🕸️', name: 'تباطؤ الأعداء', desc: '-15% سرعة', apply: () => (stats.enemySlow *= 0.85) },
];

function showUpgrades() {
  state.mode = 'upgrade';
  const pool = [...UPGRADES];
  const picks = [];
  for (let i = 0; i < 3 && pool.length; i++) {
    picks.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
  }
  upgradeCards.innerHTML = '';
  for (const u of picks) {
    const btn = document.createElement('button');
    btn.className = 'upgrade-card';
    btn.innerHTML = `<span class="u-icon">${u.icon}</span><span>${u.name}</span><small>${u.desc}</small>`;
    btn.addEventListener('click', () => {
      u.apply();
      upgradeOverlay.classList.add('hidden');
      state.mode = 'playing';
      spawnWave();
      beep(880, 0.1, 'triangle', 0.1);
      beep(1320, 0.14, 'triangle', 0.1, 0.1);
      updateHUD();
    });
    upgradeCards.appendChild(btn);
  }
  upgradeTitle.textContent = `المستوى ${state.wave - 1} مكتمل! 🎉`;
  upgradeOverlay.classList.remove('hidden');
  beep(660, 0.12, 'triangle', 0.12);
  beep(990, 0.16, 'triangle', 0.12, 0.12);
}

function levelComplete() {
  state.wave++;
  state.progress = 0;
  clearBugs();
  showUpgrades();
}

function spawnWave() {
  const n = Math.min(8, 2 + state.wave);
  for (let i = 0; i < n; i++) spawnBug(pickBugType());
}

/* ==================== الشبكة ==================== */
let network = null;
let online = false;
let netAccum = 0;
const remotes = new Map();
const playerName = 'لاعب ' + Math.floor(Math.random() * 900 + 100);

function makeNameSprite(text) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const x = c.getContext('2d');
  x.font = 'bold 34px Cairo, Tahoma, sans-serif';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  const w = Math.min(240, x.measureText(text).width + 30);
  x.fillStyle = 'rgba(8, 25, 35, 0.7)';
  x.beginPath();
  x.roundRect((256 - w) / 2, 12, w, 40, 20);
  x.fill();
  x.fillStyle = '#e6dcff';
  x.fillText(text, 128, 33);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  sp.scale.set(1.5, 0.38, 1);
  return sp;
}

function addRemote(p) {
  if (!p || p.id === (network && network.id) || remotes.has(p.id)) return;
  const group = new THREE.Group();
  group.add(p.kind === 'boy' ? buildBoy() : buildGirl());
  const label = makeNameSprite(p.name || `لاعب ${p.id}`);
  label.position.y = 2.1;
  group.add(label);
  group.position.set(p.x || 0, p.y || 0, p.z || 0);
  scene.add(group);
  remotes.set(p.id, { group, target: new THREE.Vector3(p.x || 0, p.y || 0, p.z || 0), rot: p.rot || 0 });
}

function updateRemote(p) {
  if (!network || p.id === network.id) return;
  if (!remotes.has(p.id)) addRemote(p);
  const r = remotes.get(p.id);
  if (!r) return;
  r.target.set(p.x, p.y || 0, p.z);
  r.rot = p.rot;
}

function removeRemote(id) {
  const r = remotes.get(id);
  if (r) {
    scene.remove(r.group);
    remotes.delete(id);
  }
}

function setupNetworkHandlers() {
  network.on('snapshot', (msg) => (msg.players || []).forEach(addRemote));
  network.on('state', (msg) => updateRemote(msg.data));
  network.on('leave', (msg) => removeRemote(msg.id));
  network.on('close', () => {
    if (online) showToast('انقطع الاتصال بالسيرفر');
    online = false;
  });
}

/* ==================== الهالة ==================== */
let auraOn = false;
let auraTick = 0;
let loveTick = 0;
const auraGroup = new THREE.Group();
scene.add(auraGroup);

function heartTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d');
  x.fillStyle = '#ff6ec0';
  x.beginPath();
  x.moveTo(32, 56);
  x.bezierCurveTo(6, 36, 10, 12, 32, 26);
  x.bezierCurveTo(54, 12, 58, 36, 32, 56);
  x.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function flameTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d');
  const grad = x.createRadialGradient(32, 40, 4, 32, 34, 30);
  grad.addColorStop(0, '#fff3b0');
  grad.addColorStop(0.45, '#ffb347');
  grad.addColorStop(1, 'rgba(255, 60, 0, 0)');
  x.fillStyle = grad;
  x.beginPath();
  x.moveTo(32, 4);
  x.bezierCurveTo(46, 22, 52, 34, 44, 46);
  x.bezierCurveTo(40, 54, 24, 54, 20, 46);
  x.bezierCurveTo(12, 34, 18, 22, 32, 4);
  x.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const heartTex = heartTexture();
const flameTex = flameTexture();
const auraSprites = [];
for (let i = 0; i < 16; i++) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: heartTex, transparent: true, depthWrite: false }));
  s.userData = {
    phase: Math.random() * Math.PI * 2,
    speed: 0.6 + Math.random() * 0.5,
    radius: 0.45 + Math.random() * 0.35,
    offset: Math.random(),
  };
  auraGroup.add(s);
  auraSprites.push(s);
}
auraGroup.visible = false;

function updateAura(t) {
  auraGroup.visible = auraOn;
  if (!auraOn) return;
  auraGroup.position.copy(player.position);
  const tex = auraKind === 'fire' ? flameTex : heartTex;
  for (const s of auraSprites) {
    if (s.material.map !== tex) {
      s.material.map = tex;
      s.material.blending = auraKind === 'fire' ? THREE.AdditiveBlending : THREE.NormalBlending;
      s.material.needsUpdate = true;
    }
    const u = s.userData;
    const life = (t * u.speed + u.offset * 2) % 1;
    const a = u.phase + life * 3;
    s.position.set(Math.cos(a) * u.radius, 0.1 + life * 1.6, Math.sin(a) * u.radius);
    const fade = Math.sin(life * Math.PI);
    s.material.opacity = fade;
    s.scale.setScalar(0.12 + fade * 0.1);
    if (auraKind === 'fire') s.material.rotation = Math.sin(t * 8 + u.phase) * 0.2;
  }
}

auraBtn.addEventListener('click', () => {
  if (state.mode !== 'playing') return;
  if (!auraOn && state.energy < 8) {
    showToast('الطاقة فارغة — انتظر شوي');
    return;
  }
  auraOn = !auraOn;
  auraBtn.classList.toggle('active', auraOn);
  initAudio();
  if (auraOn) {
    if (auraKind === 'fire') {
      beep(220, 0.2, 'sawtooth', 0.08);
      beep(330, 0.25, 'sawtooth', 0.06, 0.08);
    } else {
      beep(880, 0.1, 'triangle', 0.08);
      beep(1174, 0.12, 'triangle', 0.08, 0.09);
    }
  }
});

/* ==================== HUD ==================== */
function updateHUD() {
  const h = Math.max(0, Math.min(MAX_HEARTS, state.hearts));
  heartsEl.textContent = '💜'.repeat(h) + '🤍'.repeat(MAX_HEARTS - h);
  scoreEl.textContent = String(state.score);
  waveEl.textContent = state.progress >= 100 ? '⚠️ اهزم وحش النواة!' : `المستوى ${state.wave}`;
  progressBar.style.width = Math.min(100, state.progress) + '%';
}

/* ==================== البدء والإعادة ==================== */
const respawnQueue = [];
const vel = new THREE.Vector3();
let vy = 0;
let height = 0;
let onGround = true;
let jumpQueued = 0;
let jumpSquash = 0;
let walkPhase = 0;
let giggleTimer = 3;
let giggleTime = 0;
let jumpsUsed = 0;
let spawnTimer = 3;
let powerupTimer = 12;

function resetGame() {
  state.score = 0;
  state.hearts = MAX_HEARTS;
  state.energy = MAX_ENERGY;
  state.combo = 0;
  state.comboTimer = 0;
  state.progress = 0;
  state.wave = 1;
  state.kills = 0;
  state.invuln = 0;
  state.time = 0;
  respawnQueue.length = 0;
  clearBugs();
  for (const p of [...powerups]) pickupGroup.remove(p);
  powerups.length = 0;
  crystals.forEach((c) => {
    c.userData.collected = false;
    c.visible = true;
  });
  player.position.set(0, 0, 0);
  player.rotation.y = 0;
  player.scale.set(1, 1, 1);
  player.visible = true;
  vel.set(0, 0, 0);
  vy = 0;
  height = 0;
  onGround = true;
  jumpQueued = 0;
  jumpSquash = 0;
  walkPhase = 0;
  giggleTimer = 3;
  giggleTime = 0;
  jumpsUsed = 0;
  spawnTimer = 2;
  powerupTimer = 12;
  auraOn = false;
  auraBtn.classList.remove('active');
  resetStats();
  updateHUD();
}

function beginPlay() {
  initAudio();
  if (window.matchMedia('(pointer: coarse)').matches) {
    const lockPortrait = () => {
      if (screen.orientation && screen.orientation.lock) screen.orientation.lock('portrait').catch(() => {});
    };
    if (document.documentElement.requestFullscreen && !document.fullscreenElement) {
      document.documentElement.requestFullscreen().then(lockPortrait).catch(() => {});
    } else {
      lockPortrait();
    }
  }
  overlay.classList.add('hidden');
  charOverlay.classList.add('hidden');
  serverOverlay.classList.add('hidden');
  upgradeOverlay.classList.add('hidden');
  endOverlay.classList.add('hidden');
  previews.visible = false;
  resetGame();
  state.mode = 'playing';
  spawnWave();
  beep(523, 0.1, 'triangle', 0.12);
  beep(784, 0.14, 'triangle', 0.12, 0.1);
  showToast('اجمع 20 شظية لتظهر النواة!', 3000);
}

function lose() {
  state.mode = 'lost';
  player.visible = true;
  auraGroup.visible = false;
  if (state.score > state.best) {
    state.best = state.score;
    localStorage.setItem('sara-best', String(state.best));
  }
  addXp(state.score * 5 + state.kills * 10);
  endTitle.textContent = 'انتهت الجولة! 😅';
  endText.textContent = `النقاط: ${state.score} • المستوى: ${state.wave} • الأعداء: ${state.kills}\nأفضل نتيجة: ${state.best} • مستواك الدائم: ${metaLevel()}`;
  endOverlay.classList.remove('hidden');
  vibrate(200);
  [392, 330, 262, 196].forEach((f, i) => beep(f, 0.2, 'sawtooth', 0.12, i * 0.15));
}

/* ==================== أزرار الواجهة ==================== */
startBtn.addEventListener('click', () => {
  initAudio();
  overlay.classList.add('hidden');
  charOverlay.classList.remove('hidden');
});
restartBtn.addEventListener('click', beginPlay);

document.querySelectorAll('.char-card').forEach((card) => {
  card.addEventListener('click', () => {
    document.querySelectorAll('.char-card').forEach((c) => c.classList.remove('selected'));
    card.classList.add('selected');
    applyCharacter(card.dataset.char);
    beep(660, 0.06, 'triangle', 0.05);
  });
});

charContinue.addEventListener('click', async () => {
  charOverlay.classList.add('hidden');
  showToast('جاري الاتصال بالسيرفر…');
  const joined = await autoJoin();
  if (!joined) openServers();
});

/* ==================== السيرفرات ==================== */
let servers = [];
let serversLoaded = false;

async function loadServers() {
  if (serversLoaded) return;
  serversLoaded = true;
  try {
    const res = await fetch('servers.json', { cache: 'no-store' });
    servers = await res.json();
  } catch {
    servers = [];
  }
  const params = new URLSearchParams(location.search);
  const custom = params.get('server');
  if (custom) {
    const base = custom.replace(/^wss?:\/\//, '').replace(/\/ws\/?$/, '');
    const secure = location.protocol === 'https:' ? 'https' : 'http';
    servers.unshift({ name: 'سيرفر الرابط', url: custom, status: `${secure}://${base}/status` });
  }
  if (location.protocol.startsWith('http') && !location.hostname.endsWith('github.io')) {
    const wsProto = location.protocol === 'https:' ? 'wss' : 'ws';
    servers.unshift({
      name: 'سيرفر هذا الجهاز',
      url: `${wsProto}://${location.host}/ws`,
      status: `${location.origin}/status`,
    });
  }
}

async function openServers() {
  serverOverlay.classList.remove('hidden');
  serverListEl.innerHTML = '<p class="muted">جاري التحقق من السيرفرات…</p>';
  await loadServers();
  const checked = await Promise.all(servers.map(async (s) => ({ ...s, info: await checkServer(s.status) })));
  serverListEl.innerHTML = '';
  if (!checked.length) serverListEl.innerHTML = '<p class="muted">لا توجد سيرفرات معرّفة</p>';
  for (const s of checked) {
    const btn = document.createElement('button');
    btn.className = 'server' + (s.info ? '' : ' offline');
    btn.innerHTML = `<span class="dot ${s.info ? 'online' : ''}"></span>
      <span class="srv-name">${s.name}</span>
      <span class="srv-info">${s.info ? `متصل • ${s.info.players || 0} لاعب` : 'غير متصل'}</span>`;
    btn.addEventListener('click', () => joinServer(s));
    serverListEl.appendChild(btn);
  }
}

async function joinServer(s) {
  try {
    network = new Network();
    setupNetworkHandlers();
    await network.connect(s.url, playerName);
    online = true;
    showToast(`انضممت: ${s.name}`);
    beginPlay();
    return true;
  } catch {
    showToast('ما قدرناش نتصل بالسيرفر');
    network = null;
    online = false;
    return false;
  }
}

async function autoJoin() {
  await loadServers();
  for (const s of servers) {
    const info = await checkServer(s.status, 2000);
    if (info) {
      const ok = await joinServer(s);
      if (ok) return true;
    }
  }
  showToast('ما لقيناش سيرفر شغّال — اختر من القائمة');
  return false;
}

soloBtn.addEventListener('click', beginPlay);
backBtn.addEventListener('click', () => {
  serverOverlay.classList.add('hidden');
  charOverlay.classList.remove('hidden');
});

/* ==================== الحركة ==================== */
function dampAngle(current, target, lambda, dt) {
  const diff = ((((target - current + Math.PI) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) - Math.PI;
  return current + diff * (1 - Math.exp(-lambda * dt));
}

function updateSara(dt, t) {
  let x = joy.x;
  let z = joy.y;
  if (keys['w'] || keys['arrowup']) z -= 1;
  if (keys['s'] || keys['arrowdown']) z += 1;
  if (keys['a'] || keys['arrowleft']) x -= 1;
  if (keys['d'] || keys['arrowright']) x += 1;

  const len = Math.hypot(x, z);
  if (len > 1) {
    x /= len;
    z /= len;
  }

  const target = new THREE.Vector3(x, 0, z).multiplyScalar(SPEED * stats.speed);
  const k = Math.min(1, dt * 12);
  vel.x += (target.x - vel.x) * k;
  vel.z += (target.z - vel.z) * k;

  player.position.x += vel.x * dt;
  player.position.z += vel.z * dt;

  if (vel.lengthSq() > 0.05) {
    player.rotation.y = dampAngle(player.rotation.y, Math.atan2(vel.x, vel.z), 14, dt);
  }

  /* القفز (مع قفزة مزدوجة) */
  jumpQueued = Math.max(0, jumpQueued - dt);
  if (jumpQueued > 0) {
    if (onGround) {
      vy = JUMP_VELOCITY;
      onGround = false;
      jumpsUsed = 1;
      jumpQueued = 0;
      beep(440, 0.08, 'square', 0.07);
      beep(660, 0.1, 'square', 0.05, 0.05);
    } else if (stats.canDoubleJump && jumpsUsed < 2 && state.energy >= DOUBLE_JUMP_COST) {
      vy = JUMP_VELOCITY * 0.9;
      jumpsUsed = 2;
      jumpQueued = 0;
      state.energy -= DOUBLE_JUMP_COST;
      beep(620, 0.1, 'triangle', 0.08);
      burst(player.position.clone().setY(0.3), 0x7ee8ff, 8);
    } else {
      jumpQueued = 0;
    }
  }

  vy += GRAVITY * dt;
  height += vy * dt;

  if (height <= 0) {
    if (!onGround && vy < -4) {
      jumpSquash = 0.18;
      dustBurst();
      vibrate(15);
      beep(120, 0.08, 'sine', 0.08);
      giggleTimer = 0.4;
    }
    height = 0;
    vy = 0;
    onGround = true;
    jumpsUsed = 0;
  } else {
    onGround = false;
  }

  const bob =
    onGround && vel.length() > 0.5
      ? Math.abs(Math.sin(performance.now() * 0.012)) * 0.1 * Math.min(1, vel.length() / SPEED)
      : 0;
  player.position.y = height + bob;

  /* أنيميشن الأطراف */
  const parts = player.userData.parts;
  const speed = Math.hypot(vel.x, vel.z);
  let giggleFactor = 0;

  if (parts) {
    if (!onGround) {
      parts.armL.rotation.z = 2.3;
      parts.armR.rotation.z = -2.3;
      parts.armL.rotation.x = 0;
      parts.armR.rotation.x = 0;
      parts.legL.rotation.x = 0.4;
      parts.legR.rotation.x = -0.3;
      parts.head.rotation.z = 0;
      parts.head.rotation.x = 0;
    } else if (speed > 0.6) {
      walkPhase += dt * (5 + speed * 1.8);
      const amp = Math.min(1, speed / SPEED) * 0.7;
      const swing = Math.sin(walkPhase) * amp;
      parts.legL.rotation.x = swing;
      parts.legR.rotation.x = -swing;
      parts.armL.rotation.x = -swing * 0.75;
      parts.armR.rotation.x = swing * 0.75;
      parts.armL.rotation.z = 0.08;
      parts.armR.rotation.z = -0.08;
      parts.head.rotation.z = Math.sin(walkPhase * 2) * 0.05;
      parts.head.rotation.x = 0;
    } else {
      giggleTimer -= dt;
      if (giggleTimer <= 0) {
        giggleTimer = 4.5;
        giggleTime = 0.9;
        beep(900, 0.07, 'triangle', 0.07);
        beep(1200, 0.07, 'triangle', 0.07, 0.09);
        beep(1000, 0.09, 'triangle', 0.06, 0.18);
        beep(1300, 0.08, 'triangle', 0.05, 0.28);
        burst(new THREE.Vector3(player.position.x, 1.3, player.position.z), 0xff6ec0, 8);
      }
      if (giggleTime > 0) {
        giggleTime -= dt;
        const p = Math.sin((0.9 - giggleTime) * 24);
        giggleFactor = Math.max(0, p);
        parts.head.rotation.z = p * 0.14;
        parts.head.rotation.x = -0.1 + p * 0.06;
        parts.armL.rotation.z = 0.6 + giggleFactor * 0.4;
        parts.armR.rotation.z = -0.6 - giggleFactor * 0.4;
        parts.armL.rotation.x = 0;
        parts.armR.rotation.x = 0;
        parts.legL.rotation.x = 0;
        parts.legR.rotation.x = 0;
      } else {
        const breathe = Math.sin(t * 2) * 0.04;
        parts.head.rotation.z = Math.sin(t * 1.3) * 0.03;
        parts.head.rotation.x = 0;
        parts.armL.rotation.x = breathe;
        parts.armR.rotation.x = -breathe;
        parts.armL.rotation.z = 0.06;
        parts.armR.rotation.z = -0.06;
        parts.legL.rotation.x = 0;
        parts.legR.rotation.x = 0;
      }
    }
  }

  /* تمطيط وانضغاط */
  jumpSquash = Math.max(0, jumpSquash - dt);
  let stretch = 0;
  if (!onGround) stretch = Math.max(-0.16, Math.min(0.22, vy * 0.022));
  let sx = 1 - stretch * 0.5;
  let sy = 1 + stretch;
  if (jumpSquash > 0) {
    const p = jumpSquash / 0.18;
    sy = 1 - 0.25 * p;
    sx = 1 + 0.2 * p;
  }
  if (giggleFactor > 0) {
    sy *= 1 + giggleFactor * 0.08;
    sx *= 1 - giggleFactor * 0.04;
  }
  player.scale.set(sx, sy, sx);
}

/* ==================== حركة الأعداء ==================== */
function updateBugs(dt) {
  const slow = stats.enemySlow;
  for (const b of bugs) {
    const u = b.userData;
    if (u.frozen > 0) {
      u.frozen -= dt;
      b.rotation.y += dt;
      continue;
    }

    const dx = player.position.x - b.position.x;
    const dz = player.position.z - b.position.z;
    const dist = Math.hypot(dx, dz) || 1;

    if (u.type === 'crawler' || u.type === 'boss') {
      const sp = (u.type === 'boss' ? 1.6 : 2.2) * slow;
      b.position.x += (dx / dist) * sp * dt;
      b.position.z += (dz / dist) * sp * dt;
      if (u.type === 'boss') {
        u.timer -= dt;
        if (u.timer <= 0) {
          u.timer = 3;
          spawnBug('crawler');
        }
      }
    } else if (u.type === 'jumper') {
      u.timer -= dt;
      if (u.timer <= 0) {
        u.timer = 1.4;
        u.hop = 1;
      }
      if (u.hop > 0) {
        u.hop -= dt * 1.6;
        b.position.x += (dx / dist) * 5 * slow * dt;
        b.position.z += (dz / dist) * 5 * slow * dt;
      }
    } else if (u.type === 'thief') {
      if (!u.carry) {
        let best = null;
        let bd = 1e9;
        for (const c of crystals) {
          if (c.userData.collected) continue;
          const d2 = c.position.distanceToSquared(b.position);
          if (d2 < bd) { bd = d2; best = c; }
        }
        if (best) {
          const ddx = best.position.x - b.position.x;
          const ddz = best.position.z - b.position.z;
          const dd = Math.hypot(ddx, ddz) || 1;
          b.position.x += (ddx / dd) * 3 * slow * dt;
          b.position.z += (ddz / dd) * 3 * slow * dt;
          if (dd < 0.8) {
            best.userData.collected = true;
            best.visible = false;
            respawnQueue.push({ group: best, at: state.time + 3 });
            u.carry = true;
            beep(300, 0.1, 'square', 0.08);
          }
        }
      } else {
        b.position.x -= (dx / dist) * 3.5 * slow * dt;
        b.position.z -= (dz / dist) * 3.5 * slow * dt;
      }
    }

    if (u.type === 'jumper' && u.hop > 0) {
      b.position.y = 0.7 + Math.sin(Math.max(0, u.hop) * Math.PI) * 0.8;
    } else if (u.type !== 'jumper') {
      b.position.y = 0.7 + Math.sin(performance.now() * 0.006 + u.speed * 3) * 0.1;
    }
    b.rotation.y += dt * 3;

    /* رجوع للاعب إذا بعد */
    const px = b.position.x - player.position.x;
    const pz = b.position.z - player.position.z;
    if (Math.hypot(px, pz) > 30) {
      const a = Math.random() * Math.PI * 2;
      const r = 9 + Math.random() * 10;
      b.position.x = player.position.x + Math.cos(a) * r;
      b.position.z = player.position.z + Math.sin(a) * r;
    }
  }
}

/* ==================== التصادمات ==================== */
function hurtPlayer() {
  if (state.invuln > 0) return;
  state.hearts--;
  state.invuln = 2;
  state.combo = 0;
  state.comboTimer = 0;
  shake(0.25, 0.2);
  beep(140, 0.3, 'sawtooth', 0.2);
  burst(player.position.clone().setY(1), 0xff3b5c, 16);
  vibrate(120);
  updateHUD();
  if (state.hearts <= 0) lose();
}

function checkCollisions() {
  const collectRadius = 1.4;

  /* البلورات */
  for (const c of crystals) {
    if (c.userData.collected) continue;
    const dx = c.position.x - player.position.x;
    const dz = c.position.z - player.position.z;
    if (dx * dx + dz * dz < collectRadius * collectRadius) {
      c.userData.collected = true;
      c.visible = false;
      state.score += Math.max(1, state.combo);
      state.combo++;
      state.comboTimer = 3;
      state.progress = Math.min(100, state.progress + 5);
      state.energy = Math.min(MAX_ENERGY, state.energy + 5);
      burst(c.position, c.children[0].material.color.getHex(), 14);
      beep(660, 0.1);
      beep(990, 0.14, 'sine', 0.12, 0.07);
      vibrate(30);
      popup('+' + Math.max(1, state.combo), '#9ae6ff', c.position);
      respawnQueue.push({ group: c, at: state.time + 1.2 });
      if (state.progress >= 100) spawnBoss();
      updateHUD();
    }
  }

  /* الأعداء: دوسة أم ضرر؟ */
  for (const b of [...bugs]) {
    const dx = b.position.x - player.position.x;
    const dz = b.position.z - player.position.z;
    const rad = b.userData.type === 'boss' ? 1.8 : 1.1;
    if (dx * dx + dz * dz < rad * rad) {
      if (height > 0.45 && vy < 0) {
        damageBug(b, 1);
        vy = 8.5;
        jumpSquash = 0.12;
        beep(760, 0.08, 'square', 0.1);
        break;
      } else if (height < 1.1) {
        hurtPlayer();
        break;
      }
    }
  }

  /* القوى الخاصة */
  for (const p of [...powerups]) {
    const dx = p.position.x - player.position.x;
    const dz = p.position.z - player.position.z;
    if (dx * dx + dz * dz < 1.2 * 1.2) {
      applyPowerup(p.userData.kind);
      pickupGroup.remove(p);
      powerups.splice(powerups.indexOf(p), 1);
    }
  }
}

/* ==================== الكاميرا ==================== */
function updateCameraFraming() {
  const portrait = window.innerHeight > window.innerWidth;
  camOffset.set(0, portrait ? 10 : 7.5, portrait ? 14 : 11);
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  updateCameraFraming();
});

/* ==================== الحلقة الرئيسية ==================== */
const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;

  /* طفو رموز الكود */
  floaters.forEach((f) => {
    f.position.y = f.userData.baseY + Math.sin(t * f.userData.speed + f.userData.phase) * 0.4;
    if (f.position.distanceTo(player.position) > 45) {
      const a = Math.random() * Math.PI * 2;
      const r = 14 + Math.random() * 14;
      f.position.set(player.position.x + Math.cos(a) * r, 3 + Math.random() * 6, player.position.z + Math.sin(a) * r);
      f.userData.baseY = f.position.y;
    }
  });

  /* مطر الأرقام */
  for (const b of bits) {
    const u = b.userData;
    u.y -= u.speed * dt;
    if (u.y < 0) {
      u.y = 10 + Math.random() * 4;
      u.x = (Math.random() - 0.5) * 40;
      u.z = (Math.random() - 0.5) * 40;
    }
    b.position.set(player.position.x + u.x, u.y, player.position.z + u.z);
  }

  /* البلورات تدور */
  crystals.forEach((c) => {
    if (c.userData.collected) return;
    c.rotation.y += dt * 1.2;
    c.children[0].rotation.x += dt * 0.8;
    c.position.y = c.userData.baseY + Math.sin(t * 2 + c.userData.phase) * 0.2;
  });

  /* القوى الخاصة تدور */
  powerups.forEach((p) => {
    p.rotation.y += dt * 2;
    p.position.y = 1.0 + Math.sin(t * 3 + p.userData.phase) * 0.15;
  });

  if (state.mode === 'playing') {
    state.time += dt;

    /* الطاقة */
    state.energy = Math.min(MAX_ENERGY, state.energy + 18 * stats.energyRegen * dt);
    if (auraOn) {
      state.energy -= AURA_DRAIN * dt;
      if (state.energy <= 0) {
        state.energy = 0;
        auraOn = false;
        auraBtn.classList.remove('active');
      }
    }
    energyBar.style.width = (state.energy / MAX_ENERGY) * 100 + '%';

    updateSara(dt, t);
    updateBugs(dt);
    checkCollisions();
    updateAura(t);

    /* تأثيرات الهالة */
    if (auraOn) {
      auraTick += dt;
      if (auraKind === 'fire' && auraTick > 0.35) {
        auraTick = 0;
        for (const b of [...bugs]) {
          if (b.position.distanceTo(player.position) < 2.2) damageBug(b, stats.auraPower);
        }
      } else if (auraKind === 'love' && auraTick > 0.5) {
        auraTick = 0;
        state.energy = Math.min(MAX_ENERGY, state.energy + 4);
        loveTick += 0.5;
        if (loveTick >= 4) {
          loveTick = 0;
          if (state.hearts < MAX_HEARTS) {
            state.hearts++;
            popup('+❤️', '#ff6ec0', player.position);
            updateHUD();
          }
        }
      }
    }

    /* magnet */
    if (stats.magnet > 1) {
      for (const c of crystals) {
        if (c.userData.collected) continue;
        const dx = player.position.x - c.position.x;
        const dz = player.position.z - c.position.z;
        const d = Math.hypot(dx, dz);
        if (d < 3 * stats.magnet && d > 0.01) {
          c.position.x += (dx / d) * dt * 4 * stats.magnet;
          c.position.z += (dz / d) * dt * 4 * stats.magnet;
        }
      }
    }

    /* إعادة توليد الرموز */
    for (let i = respawnQueue.length - 1; i >= 0; i--) {
      if (state.time >= respawnQueue[i].at) {
        const c = respawnQueue[i].group;
        const a = Math.random() * Math.PI * 2;
        const r = 4.5 + Math.random() * 8;
        c.position.set(player.position.x + Math.cos(a) * r, 1.1, player.position.z + Math.sin(a) * r);
        c.userData.baseY = 1.1;
        c.userData.collected = false;
        c.visible = true;
        respawnQueue.splice(i, 1);
      }
    }

    /* توليد أعداء جدد */
    spawnTimer -= dt;
    if (spawnTimer <= 0 && state.progress < 100) {
      spawnTimer = 2.5;
      const alive = bugs.filter((b) => b.userData.type !== 'boss').length;
      if (alive < Math.min(9, 2 + state.wave)) spawnBug(pickBugType());
    }

    /* توليد قوى خاصة */
    powerupTimer -= dt;
    if (powerupTimer <= 0) {
      powerupTimer = 14;
      if (powerups.length < 2) spawnPowerup();
    }

    /* كومبو */
    if (state.comboTimer > 0) {
      state.comboTimer -= dt;
      comboEl.textContent = `×${state.combo} كومبو!`;
      comboEl.classList.add('show');
    } else {
      state.combo = 0;
      comboEl.classList.remove('show');
    }

    /* مزامنة الشبكة */
    netAccum += dt;
    if (online && network && netAccum > 0.1) {
      netAccum = 0;
      network.sendState({
        x: +player.position.x.toFixed(2),
        y: +height.toFixed(2),
        z: +player.position.z.toFixed(2),
        rot: +player.rotation.y.toFixed(2),
        kind: selectedChar,
        aura: auraOn,
      });
    }

    if (state.invuln > 0) {
      state.invuln -= dt;
      player.visible = Math.floor(t * 14) % 2 === 0;
      if (state.invuln <= 0) player.visible = true;
    }
  } else if (state.mode === 'menu') {
    previewGirl.rotation.y += dt * 0.5;
    previewBoy.rotation.y += dt * 0.5;
  }

  /* اللاعبون البعيدون */
  for (const r of remotes.values()) {
    r.group.position.lerp(r.target, 1 - Math.pow(0.001, dt));
    r.group.rotation.y += ((((r.rot - r.group.rotation.y) % (Math.PI * 2)) + Math.PI * 3) % (Math.PI * 2) - Math.PI) * Math.min(1, dt * 8);
  }

  /* العالم اللانهائي يتبع اللاعب */
  sky.position.set(player.position.x, 0, player.position.z);
  mountains.position.set(player.position.x, 0, player.position.z);
  const tile = 7.5;
  ground.position.x = Math.round(player.position.x / tile) * tile;
  ground.position.z = Math.round(player.position.z / tile) * tile;
  grid.position.x = Math.round(player.position.x);
  grid.position.z = Math.round(player.position.z);
  stars.position.x = player.position.x;
  stars.position.z = player.position.z;

  if (player.position.distanceTo(propCenter) > 12) layProps(player.position);

  player.userData.ring.scale.setScalar(1 + Math.sin(t * 4) * 0.08);
  player.userData.ring.rotation.z += dt * 2;

  updateParticles(dt);
  updatePopups(dt);

  const camTarget = new THREE.Vector3(player.position.x, camOffset.y + height * 0.35, player.position.z + camOffset.z);
  camera.position.lerp(camTarget, 1 - Math.pow(0.0015, dt));
  camera.lookAt(player.position.x, 1.2 + height * 0.5, player.position.z);

  if (shakeTime > 0) {
    shakeTime -= dt;
    camera.position.x += (Math.random() - 0.5) * shakeMag;
    camera.position.y += (Math.random() - 0.5) * shakeMag;
    if (shakeTime <= 0) shakeMag = 0;
  }

  renderer.render(scene, camera);
}

updateCameraFraming();
updateHUD();
animate();
