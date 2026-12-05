import * as THREE from 'three';
import { buildGirl, buildBoy } from './characters.js';
import { Network, checkServer } from './net.js';

/* ==================== إعدادات اللعبة ==================== */
const MAX_HEARTS = 5;
const SPEED = 7;
const GRAVITY = -26;
const JUMP_VELOCITY = 9.5;

const SYMBOLS = ['{ }', '</>', ';', '( )', '=>', '#', '[ ]', '&&', '0/1'];
const CRYSTAL_COLORS = [0x00e5ff, 0xff4dd2, 0xffd740, 0x69f0ae, 0xb388ff, 0xff8a65, 0x40c4ff, 0xf06292, 0xccff90];

/* ==================== عناصر الواجهة ==================== */
const canvas = document.getElementById('game');
const scoreEl = document.getElementById('score');
const heartsEl = document.getElementById('hearts');
const overlay = document.getElementById('overlay');
const charOverlay = document.getElementById('charOverlay');
const serverOverlay = document.getElementById('serverOverlay');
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
const toast = document.getElementById('toast');

let toastTimer = 0;
function showToast(msg, ms = 2800) {
  toast.textContent = msg;
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), ms);
}

/* ==================== المشهد ==================== */
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x2a1b44);
scene.fog = new THREE.Fog(0x7a4a7d, 22, 70);

const camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 200);
const camOffset = new THREE.Vector3(0, 7.5, 11);
camera.position.set(0, 8, 12);

scene.add(new THREE.AmbientLight(0x8a7bd8, 0.9));
const dirLight = new THREE.DirectionalLight(0xffffff, 1.6);
dirLight.position.set(6, 14, 8);
scene.add(dirLight);
const purpleLight = new THREE.PointLight(0x7c4dff, 30, 40);
purpleLight.position.set(-8, 5, -6);
scene.add(purpleLight);
const cyanLight = new THREE.PointLight(0x00e5ff, 25, 40);
cyanLight.position.set(9, 4, 7);
scene.add(cyanLight);

/* ==================== الأرضية الملوّنة ==================== */
function groundTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const x = c.getContext('2d');
  x.fillStyle = '#2d2152';
  x.fillRect(0, 0, 256, 256);
  const palette = ['#332659', '#2a1e4a', '#3a2d68', '#2f2354', '#413474'];
  for (let ty = 0; ty < 8; ty++) {
    for (let tx = 0; tx < 8; tx++) {
      x.fillStyle = palette[Math.floor(Math.random() * palette.length)];
      x.fillRect(tx * 32, ty * 32, 32, 32);
      if (Math.random() < 0.3) {
        x.fillStyle = 'rgba(126, 232, 255, 0.08)';
        x.fillRect(tx * 32 + 8, ty * 32 + 8, 16, 16);
      }
      if (Math.random() < 0.2) {
        x.fillStyle = 'rgba(255, 110, 200, 0.07)';
        x.fillRect(tx * 32 + 4, ty * 32 + 20, 10, 6);
      }
    }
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

const grid = new THREE.GridHelper(120, 120, 0x8a6dff, 0x4a3a7a);
grid.position.y = 0.02;
grid.material.opacity = 0.25;
grid.material.transparent = true;
scene.add(grid);

/* ==================== النجوم ==================== */
const starGeo = new THREE.BufferGeometry();
const starCount = 350;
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
  new THREE.PointsMaterial({ color: 0xffe9ff, size: 0.22, transparent: true, opacity: 0.9, fog: false })
);
scene.add(stars);

/* ==================== السماء المتدرجة ==================== */
function skyTexture() {
  const c = document.createElement('canvas');
  c.width = 16;
  c.height = 256;
  const x = c.getContext('2d');
  const gr = x.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, '#1b1240');
  gr.addColorStop(0.45, '#4a2a6e');
  gr.addColorStop(0.62, '#8a4d8a');
  gr.addColorStop(0.75, '#5a3a72');
  gr.addColorStop(1, '#2a1b44');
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
  const mountainMat = new THREE.MeshStandardMaterial({ color: 0x342558, roughness: 1 });
  const capMat = new THREE.MeshStandardMaterial({ color: 0x5a4480, roughness: 1 });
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

/* ==================== ديكورات العالم المفتوح ==================== */
const mkBox = (w, h, d, m, x = 0, y = 0, z = 0) => {
  const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  b.position.set(x, y, z);
  return b;
};

const propColors = [0x7c4dff, 0x00e5ff, 0xff4dd2, 0x69f0ae, 0xffd740];
const propGroup = new THREE.Group();
scene.add(propGroup);
const props = [];
const propCenter = new THREE.Vector3(0, 0, 0);

const rockMat = new THREE.MeshStandardMaterial({ color: 0x352a5e, roughness: 0.95 });
const woodMat = new THREE.MeshStandardMaterial({ color: 0x3a2a4e, roughness: 0.9 });

function makeProp(i) {
  const g = new THREE.Group();
  const c = propColors[i % propColors.length];
  const glow = new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.7, roughness: 0.4 });
  const kind = i % 3;

  if (kind === 0) {
    /* شجرة نيون */
    g.add(mkBox(0.24, 1.4, 0.24, woodMat, 0, 0.7, 0));
    const leaves = new THREE.Mesh(new THREE.IcosahedronGeometry(0.7, 0), glow);
    leaves.position.y = 1.7;
    g.add(leaves);
    const leaves2 = new THREE.Mesh(new THREE.IcosahedronGeometry(0.45, 0), glow);
    leaves2.position.set(0.35, 1.35, 0.2);
    g.add(leaves2);
  } else if (kind === 1) {
    /* صخرة بكريستال */
    const r = new THREE.Mesh(new THREE.DodecahedronGeometry(0.65 + Math.random() * 0.5, 0), rockMat);
    r.position.y = 0.4;
    r.scale.y = 0.7;
    r.rotation.y = Math.random() * Math.PI;
    g.add(r);
    const tip = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), glow);
    tip.position.set(0.2, 1.0, 0.1);
    g.add(tip);
  } else {
    /* بوابة قوس */
    g.add(mkBox(0.28, 2.2, 0.28, rockMat, -0.9, 1.1, 0));
    g.add(mkBox(0.28, 2.2, 0.28, rockMat, 0.9, 1.1, 0));
    g.add(mkBox(2.2, 0.26, 0.32, glow, 0, 2.25, 0));
    g.add(mkBox(0.2, 0.6, 0.2, rockMat, -0.9, 2.6, 0));
    g.add(mkBox(0.2, 0.6, 0.2, rockMat, 0.9, 2.6, 0));
  }
  return g;
}

for (let i = 0; i < 26; i++) {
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
    p.scale.setScalar(0.7 + Math.random() * 0.8);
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
  previewGirl.scale.setScalar(kind === 'girl' ? 1.15 : 1);
  previewBoy.scale.setScalar(kind === 'boy' ? 1.15 : 1);
}

/* ==================== معاينة الشخصيات في القائمة ==================== */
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
const jumpBtn = document.getElementById('jumpBtn');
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

/* ==================== البلورات (رموز البرمجة) ==================== */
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

/* ==================== الأخطاء (Bugs) ==================== */
const bugs = [];
const bugGroup = new THREE.Group();
scene.add(bugGroup);

for (let i = 0; i < 5; i++) {
  const g = new THREE.Group();

  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0xff3b5c,
    emissive: 0xaa0022,
    emissiveIntensity: 0.6,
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

  const a = Math.random() * Math.PI * 2;
  const r = 6 + Math.random() * 8;
  g.position.set(Math.cos(a) * r, 0.7, Math.sin(a) * r);
  g.userData = {
    dir: new THREE.Vector3(Math.random() - 0.5, 0, Math.random() - 0.5).normalize(),
    speed: 2 + Math.random() * 1.5,
    timer: 0,
  };
  bugGroup.add(g);
  bugs.push(g);
}

/* ==================== الجسيمات ==================== */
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
    const m = new THREE.Mesh(particleGeo, new THREE.MeshBasicMaterial({ color: 0x9a7dff, transparent: true }));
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

/* ==================== حالة اللعبة ==================== */
const state = {
  mode: 'menu',
  score: 0,
  hearts: MAX_HEARTS,
  invuln: 0,
  time: 0,
  best: Number(localStorage.getItem('sara-best') || 0),
};
const vel = new THREE.Vector3();
let vy = 0;
let height = 0;
let onGround = true;
let jumpQueued = 0;
let jumpSquash = 0;
let walkPhase = 0;
let giggleTimer = 3;
let giggleTime = 0;
const respawnQueue = [];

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
  x.fillStyle = 'rgba(15, 8, 40, 0.65)';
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

/* ==================== HUD والحالة ==================== */
function updateHUD() {
  scoreEl.textContent = String(state.score);
  const h = Math.max(0, Math.min(MAX_HEARTS, state.hearts));
  heartsEl.textContent = '💜'.repeat(h) + '🤍'.repeat(MAX_HEARTS - h);
}

function placeBug(b) {
  const a = Math.random() * Math.PI * 2;
  const r = 6 + Math.random() * 9;
  b.position.set(Math.cos(a) * r, 0.7, Math.sin(a) * r);
  b.userData.dir.set(Math.random() - 0.5, 0, Math.random() - 0.5).normalize();
  b.userData.timer = 0;
}

function resetGame() {
  state.score = 0;
  state.hearts = MAX_HEARTS;
  state.invuln = 0;
  state.time = 0;
  respawnQueue.length = 0;
  crystals.forEach((c) => {
    c.userData.collected = false;
    c.visible = true;
  });
  bugs.forEach(placeBug);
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
  auraOn = false;
  auraBtn.classList.remove('active');
  updateHUD();
}

function beginPlay() {
  initAudio();
  if (window.matchMedia('(pointer: coarse)').matches) {
    const lockPortrait = () => {
      if (screen.orientation && screen.orientation.lock) {
        screen.orientation.lock('portrait').catch(() => {});
      }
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
  endOverlay.classList.add('hidden');
  previews.visible = false;
  resetGame();
  state.mode = 'playing';
  beep(523, 0.1, 'triangle', 0.12);
  beep(784, 0.14, 'triangle', 0.12, 0.1);
}

function lose() {
  state.mode = 'lost';
  player.visible = true;
  auraGroup.visible = false;
  if (state.score > state.best) {
    state.best = state.score;
    localStorage.setItem('sara-best', String(state.best));
  }
  endTitle.textContent = 'انتهت الجولة! 😅';
  endText.textContent = `جمعت ${state.score} رمزاً — أفضل نتيجة لك: ${state.best}. جرّب مرة أخرى!`;
  endOverlay.classList.remove('hidden');
  vibrate(200);
  [392, 330, 262, 196].forEach((f, i) => beep(f, 0.2, 'sawtooth', 0.12, i * 0.15));
}

startBtn.addEventListener('click', () => {
  initAudio();
  overlay.classList.add('hidden');
  charOverlay.classList.remove('hidden');
});
restartBtn.addEventListener('click', beginPlay);

/* اختيار الشخصية */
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
    servers.unshift({
      name: 'سيرفر الرابط',
      url: custom,
      status: `${secure}://${base}/status`,
    });
  }
  /* نفس السيرفر إذا كانت الصفحة مفتوحة منه (محلياً أو عبر نفق) */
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
  if (!checked.length) {
    serverListEl.innerHTML = '<p class="muted">لا توجد سيرفرات معرّفة</p>';
  }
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
    showToast('ما قدرناش نتصل بالسيرفر — نلعب فردي؟');
    network = null;
    online = false;
    return false;
  }
}

/* اتصال تلقائي بأول سيرفر متاح */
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

soloBtn.addEventListener('click', () => {
  beginPlay();
});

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

  const target = new THREE.Vector3(x, 0, z).multiplyScalar(SPEED);
  const k = Math.min(1, dt * 12);
  vel.x += (target.x - vel.x) * k;
  vel.z += (target.z - vel.z) * k;

  player.position.x += vel.x * dt;
  player.position.z += vel.z * dt;

  if (vel.lengthSq() > 0.05) {
    player.rotation.y = dampAngle(player.rotation.y, Math.atan2(vel.x, vel.z), 14, dt);
  }

  /* الفيزياء */
  jumpQueued = Math.max(0, jumpQueued - dt);
  if (jumpQueued > 0 && onGround) {
    vy = JUMP_VELOCITY;
    onGround = false;
    jumpQueued = 0;
    beep(440, 0.08, 'square', 0.07);
    beep(660, 0.1, 'square', 0.05, 0.05);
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

function updateBugs(dt) {
  const mult = 1 + state.score * 0.035;
  for (const b of bugs) {
    const u = b.userData;
    u.timer -= dt;
    if (u.timer <= 0) {
      u.timer = 1.5 + Math.random() * 2;
      u.dir.set(Math.random() - 0.5, 0, Math.random() - 0.5).normalize();
    }
    b.position.addScaledVector(u.dir, u.speed * mult * dt);

    const dx = b.position.x - player.position.x;
    const dz = b.position.z - player.position.z;
    const d = Math.hypot(dx, dz);
    if (d > 26) {
      const a = Math.random() * Math.PI * 2;
      const r = 8 + Math.random() * 12;
      b.position.set(player.position.x + Math.cos(a) * r, 0.7, player.position.z + Math.sin(a) * r);
      u.dir.set(Math.random() - 0.5, 0, Math.random() - 0.5).normalize();
    }

    b.position.y = 0.7 + Math.sin(performance.now() * 0.006 + u.speed * 3) * 0.12;
    b.rotation.x += dt * 2;
    b.rotation.y += dt * 3;
  }
}

function checkCollisions() {
  for (const c of crystals) {
    if (c.userData.collected) continue;
    const dx = c.position.x - player.position.x;
    const dz = c.position.z - player.position.z;
    if (dx * dx + dz * dz < 1.4 * 1.4) {
      c.userData.collected = true;
      c.visible = false;
      state.score++;
      burst(c.position, c.children[0].material.color.getHex(), 14);
      beep(660, 0.1);
      beep(990, 0.14, 'sine', 0.12, 0.07);
      vibrate(30);
      respawnQueue.push({ group: c, at: state.time + 1.2 });
      if (state.score % 10 === 0 && state.hearts < MAX_HEARTS) {
        state.hearts++;
        showToast('+1 ❤️ مبروك!');
      }
      updateHUD();
    }
  }

  if (state.invuln <= 0) {
    for (const b of bugs) {
      const dx = b.position.x - player.position.x;
      const dz = b.position.z - player.position.z;
      if (dx * dx + dz * dz < 1.1 * 1.1 && height < 1.1) {
        state.hearts--;
        state.invuln = 2;
        beep(140, 0.3, 'sawtooth', 0.2);
        burst(player.position.clone().setY(1), 0xff3b5c, 16);
        vibrate(120);
        updateHUD();
        if (state.hearts <= 0) lose();
        break;
      }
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

  floaters.forEach((f) => {
    f.position.y = f.userData.baseY + Math.sin(t * f.userData.speed + f.userData.phase) * 0.4;
    if (f.position.distanceTo(player.position) > 45) {
      const a = Math.random() * Math.PI * 2;
      const r = 14 + Math.random() * 14;
      f.position.set(player.position.x + Math.cos(a) * r, 3 + Math.random() * 6, player.position.z + Math.sin(a) * r);
      f.userData.baseY = f.position.y;
    }
  });

  /* عالم مفتوح لا نهائي: السماء والجبال والأرض تتبع اللاعب */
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

  crystals.forEach((c) => {
    if (c.userData.collected) return;
    c.rotation.y += dt * 1.2;
    c.children[0].rotation.x += dt * 0.8;
    c.position.y = c.userData.baseY + Math.sin(t * 2 + c.userData.phase) * 0.2;
  });

  if (state.mode === 'playing') {
    state.time += dt;
    updateSara(dt, t);
    updateBugs(dt);
    checkCollisions();
    updateAura(t);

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

  player.userData.ring.scale.setScalar(1 + Math.sin(t * 4) * 0.08);
  player.userData.ring.rotation.z += dt * 2;

  updateParticles(dt);

  const camTarget = new THREE.Vector3(player.position.x, camOffset.y + height * 0.35, player.position.z + camOffset.z);
  camera.position.lerp(camTarget, 1 - Math.pow(0.0015, dt));
  camera.lookAt(player.position.x, 1.2 + height * 0.5, player.position.z);

  renderer.render(scene, camera);
}

updateCameraFraming();
updateHUD();
animate();
