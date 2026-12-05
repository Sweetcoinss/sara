import * as THREE from 'three';

/* ==================== إعدادات اللعبة ==================== */
const WORLD_RADIUS = 17;
const TOTAL_CRYSTALS = 9;
const MAX_HEARTS = 3;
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
const endOverlay = document.getElementById('endOverlay');
const endTitle = document.getElementById('endTitle');
const endText = document.getElementById('endText');
const startBtn = document.getElementById('startBtn');
const restartBtn = document.getElementById('restartBtn');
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
scene.background = new THREE.Color(0x0b0620);
scene.fog = new THREE.Fog(0x0b0620, 18, 46);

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

/* ==================== الأرضية ==================== */
const ground = new THREE.Mesh(
  new THREE.CircleGeometry(21, 64),
  new THREE.MeshStandardMaterial({ color: 0x140b2e, roughness: 0.85, metalness: 0.35 })
);
ground.rotation.x = -Math.PI / 2;
scene.add(ground);

const grid = new THREE.GridHelper(42, 42, 0x6a4dff, 0x2a1f55);
grid.position.y = 0.02;
grid.material.opacity = 0.5;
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
  new THREE.PointsMaterial({ color: 0xb9a6ff, size: 0.18, transparent: true, opacity: 0.8 })
);
scene.add(stars);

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

/* ==================== سارة ==================== */
const sara = new THREE.Group();
{
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xffdcc2, roughness: 0.75 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0xffa8d5, roughness: 0.75 });
  const hairDarkMat = new THREE.MeshStandardMaterial({ color: 0xe57ab8, roughness: 0.75 });
  const dressMat = new THREE.MeshStandardMaterial({ color: 0xa78bfa, roughness: 0.75 });
  const dressDarkMat = new THREE.MeshStandardMaterial({ color: 0x8b6ae8, roughness: 0.75 });
  const cyanMat = new THREE.MeshStandardMaterial({ color: 0x5ee7ff, roughness: 0.6 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x4a3b73, roughness: 0.8 });
  const glowMat = new THREE.MeshBasicMaterial({ color: 0x00e5ff });

  const mkBox = (w, h, d, m, x = 0, y = 0, z = 0) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    b.position.set(x, y, z);
    return b;
  };

  /* وجه بكسل: عيون كبيرة لامعة + خدود + ابتسامة */
  const faceCanvas = document.createElement('canvas');
  faceCanvas.width = faceCanvas.height = 64;
  const fx = faceCanvas.getContext('2d');
  fx.fillStyle = '#ffdcc2';
  fx.fillRect(0, 0, 64, 64);
  fx.fillStyle = '#2a1f3d';
  fx.fillRect(13, 24, 12, 14);
  fx.fillRect(39, 24, 12, 14);
  fx.fillStyle = '#ffffff';
  fx.fillRect(16, 27, 5, 5);
  fx.fillRect(42, 27, 5, 5);
  fx.fillStyle = '#b388ff';
  fx.fillRect(20, 33, 3, 3);
  fx.fillRect(46, 33, 3, 3);
  fx.fillStyle = 'rgba(255, 110, 160, 0.55)';
  fx.fillRect(5, 42, 11, 6);
  fx.fillRect(48, 42, 11, 6);
  fx.fillStyle = '#a34b6b';
  fx.fillRect(27, 44, 10, 3);
  fx.fillStyle = '#ff9ec8';
  fx.fillRect(29, 47, 6, 2);
  const faceTex = new THREE.CanvasTexture(faceCanvas);
  faceTex.magFilter = THREE.NearestFilter;
  faceTex.minFilter = THREE.NearestFilter;
  faceTex.colorSpace = THREE.SRGBColorSpace;
  const faceMat = new THREE.MeshStandardMaterial({ map: faceTex, roughness: 0.7 });

  /* الأرجل */
  const legL = new THREE.Group();
  legL.position.set(0.08, 0.5, 0);
  legL.add(mkBox(0.11, 0.38, 0.11, whiteMat, 0, -0.19, 0));
  legL.add(mkBox(0.13, 0.08, 0.16, shoeMat, 0, -0.42, 0.02));

  const legR = new THREE.Group();
  legR.position.set(-0.08, 0.5, 0);
  legR.add(mkBox(0.11, 0.38, 0.11, whiteMat, 0, -0.19, 0));
  legR.add(mkBox(0.13, 0.08, 0.16, shoeMat, 0, -0.42, 0.02));
  sara.add(legL, legR);

  /* الثوب */
  sara.add(mkBox(0.32, 0.34, 0.18, dressMat, 0, 0.67, 0));
  sara.add(mkBox(0.3, 0.06, 0.19, cyanMat, 0, 0.6, 0));
  sara.add(mkBox(0.42, 0.14, 0.24, dressDarkMat, 0, 0.5, 0));
  sara.add(mkBox(0.46, 0.05, 0.26, cyanMat, 0, 0.44, 0));

  /* الذراعين */
  const armL = new THREE.Group();
  armL.position.set(0.21, 0.82, 0);
  armL.add(mkBox(0.11, 0.1, 0.13, dressMat, -0.01, -0.02, 0));
  armL.add(mkBox(0.07, 0.26, 0.07, skinMat, 0, -0.2, 0));

  const armR = new THREE.Group();
  armR.position.set(-0.21, 0.82, 0);
  armR.add(mkBox(0.11, 0.1, 0.13, dressMat, 0.01, -0.02, 0));
  armR.add(mkBox(0.07, 0.26, 0.07, skinMat, 0, -0.2, 0));
  sara.add(armL, armR);

  /* الرأس */
  const head = new THREE.Group();
  head.position.set(0, 0.86, 0);

  const headMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.5, 0.5, 0.5),
    [skinMat, skinMat, skinMat, skinMat, faceMat, skinMat]
  );
  headMesh.position.y = 0.3;
  head.add(headMesh);

  /* الشعر */
  head.add(mkBox(0.56, 0.16, 0.56, hairMat, 0, 0.6, 0));
  head.add(mkBox(0.56, 0.44, 0.14, hairMat, 0, 0.38, -0.26));
  head.add(mkBox(0.46, 0.55, 0.1, hairDarkMat, 0, 0.13, -0.3));
  head.add(mkBox(0.08, 0.5, 0.5, hairMat, 0.29, 0.32, -0.02));
  head.add(mkBox(0.08, 0.5, 0.5, hairMat, -0.29, 0.32, -0.02));
  head.add(mkBox(0.12, 0.2, 0.05, hairMat, 0.15, 0.42, 0.27));
  head.add(mkBox(0.1, 0.14, 0.05, hairMat, -0.13, 0.44, 0.27));

  /* القوسة */
  const bowL = mkBox(0.11, 0.08, 0.04, cyanMat, 0.13, 0.62, 0.22);
  bowL.rotation.z = 0.5;
  const bowR = mkBox(0.11, 0.08, 0.04, cyanMat, 0.23, 0.62, 0.22);
  bowR.rotation.z = -0.5;
  head.add(bowL, bowR, mkBox(0.05, 0.05, 0.05, whiteMat, 0.18, 0.62, 0.22));

  sara.add(head);

  /* الهالة المتوهجة تحت القدمين */
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.02, 8, 48), glowMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.06;
  sara.add(ring);
  sara.userData.ring = ring;
  sara.userData.parts = { head, armL, armR, legL, legR };
}
scene.add(sara);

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

/* منع قائمة الضغط الطويل على الهاتف */
if (window.matchMedia('(pointer: coarse)').matches) {
  window.addEventListener('contextmenu', (e) => e.preventDefault());
}

/* زر القفز على الهاتف */
const jumpBtn = document.getElementById('jumpBtn');
jumpBtn.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  jumpQueued = 0.15;
});

/* عصا التحكم اللمسية */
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

/* ==================== البلورات (رموز البرمجة) ==================== */
const crystals = [];
const crystalGroup = new THREE.Group();
scene.add(crystalGroup);

for (let i = 0; i < TOTAL_CRYSTALS; i++) {
  const color = CRYSTAL_COLORS[i % CRYSTAL_COLORS.length];
  const g = new THREE.Group();

  const mesh = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.42, 0),
    new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.8, roughness: 0.2, metalness: 0.4 })
  );
  g.add(mesh);

  const halo = new THREE.Mesh(
    new THREE.TorusGeometry(0.7, 0.015, 6, 40),
    new THREE.MeshBasicMaterial({ color })
  );
  halo.rotation.x = Math.PI / 2;
  g.add(halo);

  const label = makeTextSprite(SYMBOLS[i], '#' + new THREE.Color(color).getHexString(), 0.55);
  label.position.y = 0.85;
  g.add(label);

  const a = (i / TOTAL_CRYSTALS) * Math.PI * 2 + 0.4;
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
      sara.position.x + (Math.random() - 0.5) * 0.6,
      0.06,
      sara.position.z + (Math.random() - 0.5) * 0.6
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
const state = { mode: 'menu', score: 0, hearts: MAX_HEARTS, invuln: 0, time: 0 };
const vel = new THREE.Vector3();
let vy = 0;
let height = 0;
let onGround = true;
let jumpQueued = 0;
let jumpSquash = 0;
let walkPhase = 0;
let giggleTimer = 3;
let giggleTime = 0;

function updateHUD() {
  scoreEl.textContent = `${state.score} / ${TOTAL_CRYSTALS}`;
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
  crystals.forEach((c) => {
    c.userData.collected = false;
    c.visible = true;
  });
  bugs.forEach(placeBug);
  sara.position.set(0, 0, 0);
  sara.rotation.y = 0;
  sara.scale.set(1, 1, 1);
  sara.visible = true;
  vel.set(0, 0, 0);
  vy = 0;
  height = 0;
  onGround = true;
  jumpQueued = 0;
  jumpSquash = 0;
  walkPhase = 0;
  giggleTimer = 3;
  giggleTime = 0;
  updateHUD();
}

function startGame() {
  initAudio();
  /* على الهاتف: ملء الشاشة + قفل الوضع العمودي */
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
  endOverlay.classList.add('hidden');
  resetGame();
  state.mode = 'playing';
  showToast('🕹️ العصا للحركة • ⤴ زر القفز');
  beep(523, 0.1, 'triangle', 0.12);
  beep(784, 0.14, 'triangle', 0.12, 0.1);
}

function win() {
  state.mode = 'won';
  sara.visible = true;
  endTitle.textContent = 'أحسنتِ يا سارة! 🎉';
  endText.textContent = `جمعتِ كل رموز البرمجة في ${state.time.toFixed(1)} ثانية! أنتِ مبرمجة حقيقية.`;
  endOverlay.classList.remove('hidden');
  vibrate([60, 60, 120]);
  [523, 659, 784, 1047].forEach((f, i) => beep(f, 0.18, 'triangle', 0.15, i * 0.12));
}

function lose() {
  state.mode = 'lost';
  sara.visible = true;
  endTitle.textContent = 'أوبس! الأخطاء انتصرت 😅';
  endText.textContent = `جمعتِ ${state.score} من ${TOTAL_CRYSTALS} رموز. حاولي مرة أخرى!`;
  endOverlay.classList.remove('hidden');
  vibrate(200);
  [392, 330, 262, 196].forEach((f, i) => beep(f, 0.2, 'sawtooth', 0.12, i * 0.15));
}

startBtn.addEventListener('click', startGame);
restartBtn.addEventListener('click', startGame);

/* ==================== الحركة ==================== */
function dampAngle(current, target, lambda, dt) {
  let diff = (((target - current + Math.PI) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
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

  sara.position.x += vel.x * dt;
  sara.position.z += vel.z * dt;

  const d = Math.hypot(sara.position.x, sara.position.z);
  if (d > WORLD_RADIUS) {
    sara.position.x *= WORLD_RADIUS / d;
    sara.position.z *= WORLD_RADIUS / d;
  }

  if (vel.lengthSq() > 0.05) {
    sara.rotation.y = dampAngle(sara.rotation.y, Math.atan2(vel.x, vel.z), 14, dt);
  }

  /* ===== الفيزياء: الجاذبية والقفز ===== */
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

  /* الحركة الظاهرية: ارتفاع القفزة + اهتزاز المشي */
  const bob =
    onGround && vel.length() > 0.5
      ? Math.abs(Math.sin(performance.now() * 0.012)) * 0.1 * Math.min(1, vel.length() / SPEED)
      : 0;
  sara.position.y = height + bob;

  /* ===== أنيميشن الأطراف: مشي / قفز / ضحكة ===== */
  const parts = sara.userData.parts;
  const speed = Math.hypot(vel.x, vel.z);
  let giggleFactor = 0;

  if (!onGround) {
    /* وضعية القفز: أذرع مرفوعة ورجلين مطويتين */
    parts.armL.rotation.z = 2.3;
    parts.armR.rotation.z = -2.3;
    parts.armL.rotation.x = 0;
    parts.armR.rotation.x = 0;
    parts.legL.rotation.x = 0.4;
    parts.legR.rotation.x = -0.3;
    parts.head.rotation.z = 0;
    parts.head.rotation.x = 0;
  } else if (speed > 0.6) {
    /* المشي: أرجل تتبادل وأذرع تتأرجح */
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
    /* الوقوف: تنفس + ضحكة كيوت كل فترة */
    giggleTimer -= dt;
    if (giggleTimer <= 0) {
      giggleTimer = 4.5;
      giggleTime = 0.9;
      beep(900, 0.07, 'triangle', 0.07);
      beep(1200, 0.07, 'triangle', 0.07, 0.09);
      beep(1000, 0.09, 'triangle', 0.06, 0.18);
      beep(1300, 0.08, 'triangle', 0.05, 0.28);
      burst(new THREE.Vector3(sara.position.x, 1.3, sara.position.z), 0xff6ec0, 8);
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
  sara.scale.set(sx, sy, sx);
}

function updateBugs(dt) {
  for (const b of bugs) {
    const u = b.userData;
    u.timer -= dt;
    if (u.timer <= 0) {
      u.timer = 1.5 + Math.random() * 2;
      u.dir.set(Math.random() - 0.5, 0, Math.random() - 0.5).normalize();
    }
    b.position.addScaledVector(u.dir, u.speed * dt);

    const d = Math.hypot(b.position.x, b.position.z);
    if (d > WORLD_RADIUS - 1) {
      b.position.x *= (WORLD_RADIUS - 1) / d;
      b.position.z *= (WORLD_RADIUS - 1) / d;
      u.dir.set(-b.position.x + (Math.random() - 0.5) * 4, 0, -b.position.z + (Math.random() - 0.5) * 4).normalize();
    }

    b.position.y = 0.7 + Math.sin(performance.now() * 0.006 + u.speed * 3) * 0.12;
    b.rotation.x += dt * 2;
    b.rotation.y += dt * 3;
  }
}

function checkCollisions() {
  for (const c of crystals) {
    if (c.userData.collected) continue;
    const dx = c.position.x - sara.position.x;
    const dz = c.position.z - sara.position.z;
    if (dx * dx + dz * dz < 1.4 * 1.4) {
      c.userData.collected = true;
      c.visible = false;
      state.score++;
      burst(c.position, c.children[0].material.color.getHex(), 14);
      beep(660, 0.1);
      beep(990, 0.14, 'sine', 0.12, 0.07);
      vibrate(30);
      updateHUD();
      if (state.score >= TOTAL_CRYSTALS) win();
    }
  }

  if (state.invuln <= 0) {
    for (const b of bugs) {
      const dx = b.position.x - sara.position.x;
      const dz = b.position.z - sara.position.z;
      if (dx * dx + dz * dz < 1.1 * 1.1 && height < 1.1) {
        state.hearts--;
        state.invuln = 2;
        beep(140, 0.3, 'sawtooth', 0.2);
        burst(sara.position.clone().setY(1), 0xff3b5c, 16);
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
  });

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
    if (state.invuln > 0) {
      state.invuln -= dt;
      sara.visible = Math.floor(t * 14) % 2 === 0;
      if (state.invuln <= 0) sara.visible = true;
    }
  } else if (state.mode === 'menu') {
    sara.rotation.y += dt * 0.5;
  }

  sara.userData.ring.scale.setScalar(1 + Math.sin(t * 4) * 0.08);
  sara.userData.ring.rotation.z += dt * 2;

  updateParticles(dt);

  const camTarget = new THREE.Vector3(sara.position.x, camOffset.y + height * 0.35, sara.position.z + camOffset.z);
  camera.position.lerp(camTarget, 1 - Math.pow(0.0015, dt));
  camera.lookAt(sara.position.x, 1.2 + height * 0.5, sara.position.z);

  renderer.render(scene, camera);
}

updateCameraFraming();
updateHUD();
animate();
