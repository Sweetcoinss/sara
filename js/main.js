import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as skeletonClone } from 'three/addons/utils/SkeletonUtils.js';
import { buildGirl, buildBoy } from './characters.js';
import { Network, checkServer } from './net.js';

/* ==================== إعدادات اللعبة ==================== */
const WORLD_RADIUS = 17;
const MAX_HEARTS = 5;
const ENABLE_MONSTERS = false;
const ENABLE_CRYSTALS = false;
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
const guideEl = document.getElementById('guide');
guideEl.addEventListener('click', () => {
  if (state.mode !== 'playing') return;
  const dx = outerDoor.position.x - player.position.x;
  const dz = outerDoor.position.z - player.position.z;
  player.rotation.y = Math.atan2(dx, dz);
  showToast('🧭 الباب قدامك', 1500);
});

let toastTimer = 0;
function showToast(msg, ms = 2800) {
  toast.textContent = msg;
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), ms);
}

/* ==================== شاشة التحميل ==================== */
const loadingOverlay = document.getElementById('loadingOverlay');
const loadingBar = document.getElementById('loadingBar');
const loadingText = document.getElementById('loadingText');
const ASSET_TOTAL = 4; /* مجسمان + صورتان للمعرض */
let assetsDone = 0;
function assetDone() {
  assetsDone++;
  const pct = Math.min(100, Math.round((assetsDone / ASSET_TOTAL) * 100));
  loadingBar.style.width = pct + '%';
  loadingText.textContent = `جاري التحميل… ${pct}%`;
  if (assetsDone >= ASSET_TOTAL) {
    setTimeout(() => {
      loadingOverlay.classList.add('hidden');
      document.getElementById('overlay').classList.remove('hidden');
    }, 300);
  }
}
/* شبكة أمان: ما نخلّوش التحميل يعلّق للأبد */
setTimeout(() => {
  if (assetsDone < ASSET_TOTAL) {
    loadingOverlay.classList.add('hidden');
    document.getElementById('overlay').classList.remove('hidden');
  }
}, 60000);

/* ==================== المشهد ==================== */
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: !window.matchMedia('(pointer: coarse)').matches,
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio, window.matchMedia('(pointer: coarse)').matches ? 1.25 : 1.5));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xffffff);
scene.fog = new THREE.Fog(0xffffff, 18, 46);

const camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 200);
const camOffset = new THREE.Vector3(0, 7.5, 11);
const menuCamOffset = new THREE.Vector3(0, 5, 7);
camera.position.set(0, 8, 12);

scene.add(new THREE.AmbientLight(0xffffff, 1.0));
scene.add(new THREE.HemisphereLight(0xffffff, 0x8899bb, 0.45));
const dirLight = new THREE.DirectionalLight(0xfff1e0, 1.7);
dirLight.position.set(6, 14, 8);
scene.add(dirLight);
const purpleLight = new THREE.PointLight(0xffa8d5, 12, 40);
purpleLight.position.set(-8, 5, -6);
scene.add(purpleLight);
const cyanLight = new THREE.PointLight(0xa8ecff, 10, 40);
cyanLight.position.set(9, 4, 7);
scene.add(cyanLight);

/* ==================== الأرضية ==================== */
function groundTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const x = c.getContext('2d');
  x.fillStyle = '#f2f2fa';
  x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 900; i++) {
    x.fillStyle = Math.random() < 0.5 ? 'rgba(180, 180, 220, 0.10)' : 'rgba(255, 255, 255, 0.35)';
    const s = 1 + Math.random() * 3;
    x.fillRect(Math.random() * 256, Math.random() * 256, s, s);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(18, 18);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const ground = new THREE.Mesh(
  new THREE.CircleGeometry(21, 64),
  new THREE.MeshStandardMaterial({ map: groundTexture(), roughness: 0.9, metalness: 0.05 })
);
ground.rotation.x = -Math.PI / 2;
scene.add(ground);

/* بركة ألوان ناعمة تحت منطقة اللعب */
const poolTex = (() => {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(128, 128, 10, 128, 128, 128);
  g.addColorStop(0, 'rgba(179, 136, 255, 0.18)');
  g.addColorStop(0.6, 'rgba(126, 232, 255, 0.10)');
  g.addColorStop(1, 'rgba(255, 255, 255, 0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
})();
const pool = new THREE.Mesh(
  new THREE.CircleGeometry(18, 48),
  new THREE.MeshBasicMaterial({ map: poolTex, transparent: true, depthWrite: false })
);
pool.rotation.x = -Math.PI / 2;
pool.position.y = 0.015;
scene.add(pool);

/* غبار متلألئ */
const dustGeo = new THREE.BufferGeometry();
const dustCount = 40;
const dustPos = new Float32Array(dustCount * 3);
for (let i = 0; i < dustCount; i++) {
  dustPos[i * 3] = (Math.random() - 0.5) * 20;
  dustPos[i * 3 + 1] = Math.random() * 6 + 0.3;
  dustPos[i * 3 + 2] = (Math.random() - 0.5) * 20;
}
dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
const dust = new THREE.Points(
  dustGeo,
  new THREE.PointsMaterial({ color: 0xb9a6ff, size: 0.09, transparent: true, opacity: 0.55, depthWrite: false })
);
scene.add(dust);

/* ==================== قبة السماء ==================== */
function skyTexture() {
  const c = document.createElement('canvas');
  c.width = 16;
  c.height = 256;
  const x = c.getContext('2d');
  const gr = x.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, '#eef4ff');
  gr.addColorStop(0.5, '#ffffff');
  gr.addColorStop(0.72, '#fdf6fb');
  gr.addColorStop(1, '#f2f2f8');
  x.fillStyle = gr;
  x.fillRect(0, 0, 16, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const skyDome = new THREE.Mesh(
  new THREE.SphereGeometry(120, 24, 12),
  new THREE.MeshBasicMaterial({ map: skyTexture(), side: THREE.BackSide, fog: false })
);
scene.add(skyDome);

/* سحاب ناعم */
{
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(64, 64, 6, 64, 64, 64);
  g.addColorStop(0, 'rgba(255, 255, 255, 0.9)');
  g.addColorStop(1, 'rgba(255, 255, 255, 0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 128, 128);
  const cloudTex = new THREE.CanvasTexture(c);
  for (let i = 0; i < 7; i++) {
    const sp = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: cloudTex, transparent: true, depthWrite: false, opacity: 0.7 })
    );
    const a = (i / 7) * Math.PI * 2;
    sp.position.set(Math.cos(a) * 55, 18 + Math.random() * 12, Math.sin(a) * 55);
    sp.scale.set(18 + Math.random() * 14, 9 + Math.random() * 6, 1);
    skyDome.add(sp);
  }
}

/* ظل ناعم تحت الشخصية */
function blobShadow(radius = 0.5) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(64, 64, 8, 64, 64, 62);
  g.addColorStop(0, 'rgba(0, 0, 0, 0.35)');
  g.addColorStop(1, 'rgba(0, 0, 0, 0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(radius * 2, radius * 2),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false })
  );
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.01;
  return m;
}

const playerShadow = blobShadow();
scene.add(playerShadow);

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
stars.visible = false;
scene.add(stars);

/* ==================== باب المعرض وغرفة الصور ==================== */
const ROOM_POS = new THREE.Vector3(60, 0, 60);
const ENTER_RADIUS = 1.8;
let insideRoom = false;

const gBox = (w, h, d, m, x = 0, y = 0, z = 0) => {
  const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  b.position.set(x, y, z);
  return b;
};

const outerDoor = new THREE.Group();
outerDoor.position.set(0, 0, -6);
scene.add(outerDoor);
{
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x7a5cff, roughness: 0.5 });
  const panelMat = new THREE.MeshStandardMaterial({ color: 0x2a1b44, roughness: 0.6 });
  const knobMat = new THREE.MeshStandardMaterial({ color: 0xffd740, metalness: 0.8, roughness: 0.3 });
  outerDoor.add(gBox(1.8, 2.7, 0.24, frameMat, 0, 1.35, 0));
  outerDoor.add(gBox(1.45, 2.4, 0.12, panelMat, 0, 1.25, 0.1));
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 12), knobMat);
  knob.position.set(0.5, 1.15, 0.2);
  outerDoor.add(knob);
  const sign = makeTextSprite('🖼️ المعرض', '#7a5cff', 0.5);
  sign.position.y = 3.1;
  outerDoor.add(sign);
}

/* ==================== نفق المدخل ==================== */
{
  const tunnel = new THREE.Group();
  scene.add(tunnel);

  const wallMat = new THREE.MeshStandardMaterial({ color: 0x1a2f42, roughness: 0.85, metalness: 0.25, side: THREE.FrontSide });
  const ribMat = new THREE.MeshStandardMaterial({ color: 0x2a4a63, roughness: 0.6, metalness: 0.5 });
  const stripMat = new THREE.MeshStandardMaterial({ color: 0x4de3ff, emissive: 0x4de3ff, emissiveIntensity: 1.2, roughness: 0.4 });

  const zBack = 14;
  const zFront = -5.85;
  const len = zBack - zFront;
  const zc = (zBack + zFront) / 2;
  const W = 2.6;
  const H = 3.2;

  /* الجدران والسقف: باتجاه الداخل فقط حتى ما تحجبش الكاميرا من برّا */
  const wallL = new THREE.Mesh(new THREE.PlaneGeometry(len, H), wallMat);
  wallL.rotation.y = Math.PI / 2;
  wallL.position.set(-W, H / 2, zc);

  const wallR = new THREE.Mesh(new THREE.PlaneGeometry(len, H), wallMat);
  wallR.rotation.y = -Math.PI / 2;
  wallR.position.set(W, H / 2, zc);

  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(W * 2, len), wallMat);
  ceil.rotation.x = Math.PI / 2;
  ceil.position.set(0, H, zc);
  const backWall = new THREE.Mesh(new THREE.PlaneGeometry(W * 2, H), wallMat);
  backWall.rotation.y = Math.PI;
  backWall.position.set(0, H / 2, zBack);
  tunnel.add(wallL, wallR, ceil, backWall);

  /* جدار النهاية حول الباب */
  const endWall = (w, h, x, y) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), wallMat);
    m.position.set(x, y, zFront);
    tunnel.add(m);
  };
  endWall(1.75, H, -1.875, H / 2);
  endWall(1.75, H, 1.875, H / 2);
  endWall(2.0, H - 2.8, 0, 2.8 + (H - 2.8) / 2);

  /* الأضلاع وأشرطة الإضاءة */
  for (let z = zBack - 1; z > zFront + 0.5; z -= 2.2) {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(W * 2 + 0.4, 0.18, 0.18), ribMat);
    rib.position.set(0, H - 0.12, z);
    tunnel.add(rib);
    const stripL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, 1.2), stripMat);
    stripL.position.set(-W + 0.2, 1.6, z - 0.8);
    const stripR = stripL.clone();
    stripR.position.x = W - 0.2;
    tunnel.add(stripL, stripR);
  }

  /* إضاءة النفق (اثنان فقط للأداء) */
  const tl1 = new THREE.PointLight(0x7ee8ff, 7, 10);
  tl1.position.set(0, H - 0.6, 7);
  const tl2 = new THREE.PointLight(0x7ee8ff, 7, 10);
  tl2.position.set(0, H - 0.6, 0);
  tunnel.add(tl1, tl2);
}

/* الغرفة البيضاء */
const roomGroup = new THREE.Group();
roomGroup.position.copy(ROOM_POS);
scene.add(roomGroup);
{
  const wallMat = new THREE.MeshStandardMaterial({ color: 0xffd9e8, roughness: 0.95, side: THREE.DoubleSide });
  const ceilMat = new THREE.MeshStandardMaterial({ color: 0xfff4e6, roughness: 0.95, side: THREE.DoubleSide });
  const checkerTexture = (a, b) => {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const x = c.getContext('2d');
    x.fillStyle = a;
    x.fillRect(0, 0, 64, 64);
    x.fillStyle = b;
    x.fillRect(0, 0, 32, 32);
    x.fillRect(32, 32, 32, 32);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(7, 7);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  const floorMat = new THREE.MeshStandardMaterial({ map: checkerTexture('#ffffff', '#ffcfe0'), roughness: 0.85 });

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), floorMat);
  floor.rotation.x = -Math.PI / 2;
  roomGroup.add(floor);

  /* سجادة في المنتصف */
  const rug = new THREE.Mesh(
    new THREE.CircleGeometry(2.4, 40),
    new THREE.MeshStandardMaterial({ color: 0xff9ec8, roughness: 0.95 })
  );
  rug.rotation.x = -Math.PI / 2;
  rug.position.y = 0.01;
  roomGroup.add(rug);
  const rug2 = new THREE.Mesh(
    new THREE.CircleGeometry(1.8, 40),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 })
  );
  rug2.rotation.x = -Math.PI / 2;
  rug2.position.y = 0.02;
  roomGroup.add(rug2);

  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), ceilMat);
  ceil.rotation.x = Math.PI / 2;
  ceil.position.y = 4.2;
  roomGroup.add(ceil);

  const wall = (x, z, ry) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(14, 4.2), wallMat);
    m.position.set(x, 2.1, z);
    m.rotation.y = ry;
    roomGroup.add(m);
  };
  wall(0, -7, 0);
  wall(0, 7, Math.PI);
  wall(-7, 0, Math.PI / 2);
  wall(7, 0, -Math.PI / 2);

  const roomLight = new THREE.PointLight(0xfff6e8, 40, 20);
  roomLight.position.set(0, 3.9, 0);
  roomGroup.add(roomLight);
  const roomLight2 = new THREE.PointLight(0xffd9ec, 14, 15);
  roomLight2.position.set(-4, 3, -3);
  roomGroup.add(roomLight2);

  const texLoader = new THREE.TextureLoader();
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x2a2438, roughness: 0.55 });

  const bdayTex1 = texLoader.load('assets/gallery/sarah-birthday-1.png', () => assetDone());
  const bdayTex2 = texLoader.load('assets/gallery/sarah-birthday-2.png', () => assetDone());
  bdayTex1.colorSpace = THREE.SRGBColorSpace;
  bdayTex2.colorSpace = THREE.SRGBColorSpace;

  function addFrame(tex, x, y, z, ry, size) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = ry;
    g.add(gBox(size + 0.22, size + 0.22, 0.1, frameMat));
    const pic = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ map: tex }));
    pic.position.z = 0.06;
    g.add(pic);
    const caption = makeTextSprite('🎂 سارة', '#b06ab3', 0.3);
    caption.position.set(0, -(size / 2) - 0.4, 0.08);
    g.add(caption);
    roomGroup.add(g);
  }
  /* الجدار الخلفي */
  addFrame(bdayTex1, -2.8, 2.4, -6.9, 0, 2.6);
  addFrame(bdayTex2, 2.8, 2.4, -6.9, 0, 2.6);
  /* الجانبان */
  addFrame(bdayTex2, -6.9, 2.4, 0, Math.PI / 2, 2.2);
  addFrame(bdayTex1, 6.9, 2.4, 0, -Math.PI / 2, 2.2);
  /* الجدار الأمامي (بجانب المدخل) */
  addFrame(bdayTex1, -4.2, 2.2, 6.9, Math.PI, 1.7);
  addFrame(bdayTex2, 4.2, 2.2, 6.9, Math.PI, 1.7);
}

/* ==================== زينة عيد الميلاد ==================== */
const partyBalloons = [];
const partyConfetti = [];
const partyFlames = [];
{
  const balloonColors = [0xff9ec8, 0xffffff, 0xffd700, 0xff6ec0, 0xffe9a8];
  const stringMat = new THREE.MeshBasicMaterial({ color: 0x9999aa });

  /* البانر */
  const banner = makeTextSprite('🎉 عيد ميلاد سعيد 🎂', '#ff6ec0', 0.62);
  banner.position.set(0, 3.8, -6.8);
  roomGroup.add(banner);

  /* البالونات: حول الكعكة وعلى الجدران */
  const balloonSpots = [];
  for (const side of [-1, 1]) {
    for (let k = 0; k < 2; k++) {
      balloonSpots.push([side * (1.15 + k * 0.4), 1.9 + k * 0.55, 2 - k * 0.3]);
    }
  }
  for (let i = 0; i < 6; i++) balloonSpots.push([-5 + i * 2, 2.7 + (i % 2) * 0.5, -6.55]);
  for (let i = 0; i < 3; i++) {
    balloonSpots.push([-6.55, 2.3 + i * 0.55, -3 + i * 3]);
    balloonSpots.push([6.55, 2.3 + i * 0.55, -3 + i * 3]);
  }
  balloonSpots.forEach(([x, y, z], i) => {
    const g = new THREE.Group();
    const bMat = new THREE.MeshStandardMaterial({ color: balloonColors[i % balloonColors.length], roughness: 0.35, metalness: 0.1 });
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 16), bMat);
    b.scale.y = 1.25;
    g.add(b);
    const string = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.9, 4), stringMat);
    string.position.y = -0.75;
    g.add(string);
    g.position.set(x, y, z);
    g.userData.baseY = y;
    g.userData.phase = Math.random() * 6;
    roomGroup.add(g);
    partyBalloons.push(g);
  });

  /* الطاولة والكيكة */
  const tableMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 });
  const table = gBox(1.7, 0.75, 1.0, tableMat, 0, 0.375, 2);
  roomGroup.add(table);
  roomGroup.add(gBox(0.1, 0.75, 0.1, tableMat, -0.7, 0.375, 1.6));
  roomGroup.add(gBox(0.1, 0.75, 0.1, tableMat, 0.7, 0.375, 1.6));

  /* طبق */
  const plate = new THREE.Mesh(
    new THREE.CylinderGeometry(0.56, 0.6, 0.05, 32),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3, metalness: 0.2 })
  );
  plate.position.set(0, 0.78, 2);
  roomGroup.add(plate);

  /* الطبقة السفلية (وردية) */
  const tier1 = new THREE.Mesh(
    new THREE.CylinderGeometry(0.44, 0.48, 0.24, 32),
    new THREE.MeshStandardMaterial({ color: 0xff9ec8, roughness: 0.65 })
  );
  tier1.position.set(0, 0.93, 2);
  roomGroup.add(tier1);

  /* الطبقة العلوية (كريمية) */
  const tier2 = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.32, 0.2, 32),
    new THREE.MeshStandardMaterial({ color: 0xfff4e6, roughness: 0.6 })
  );
  tier2.position.set(0, 1.15, 2);
  roomGroup.add(tier2);

  /* كريمة متقطرة حول الحواف */
  const creamMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.45 });
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    const drip = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 10), creamMat);
    drip.position.set(Math.cos(a) * 0.45, 1.05, 2 + Math.sin(a) * 0.45);
    drip.scale.y = 1.6;
    roomGroup.add(drip);
  }
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + 0.3;
    const drip = new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 10), creamMat);
    drip.position.set(Math.cos(a) * 0.3, 1.25, 2 + Math.sin(a) * 0.3);
    drip.scale.y = 1.5;
    roomGroup.add(drip);
  }

  /* كرز فوق */
  const cherryMat = new THREE.MeshStandardMaterial({ color: 0xff2d55, roughness: 0.35 });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const cherry = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 12), cherryMat);
    cherry.position.set(Math.cos(a) * 0.2, 1.27, 2 + Math.sin(a) * 0.2);
    roomGroup.add(cherry);
  }

  /* اسم Sara على الكعكة */
  const cakeName = makeTextSprite('Sara', '#b06ab3', 0.24);
  cakeName.position.set(0, 0.98, 2.52);
  roomGroup.add(cakeName);

  /* الشموع المنوّرة */
  const flameGlowTex = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const x = c.getContext('2d');
    const gr = x.createRadialGradient(32, 32, 2, 32, 32, 30);
    gr.addColorStop(0, 'rgba(255, 220, 120, 0.95)');
    gr.addColorStop(0.4, 'rgba(255, 160, 40, 0.45)');
    gr.addColorStop(1, 'rgba(255, 120, 0, 0)');
    x.fillStyle = gr;
    x.fillRect(0, 0, 64, 64);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();

  const candleColors = [0xff6ec0, 0x7ee8ff, 0xffd740, 0xb388ff, 0x69f0ae];
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const cx = Math.cos(a) * 0.17;
    const cz = 2 + Math.sin(a) * 0.17;
    const candle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.022, 0.022, 0.2, 10),
      new THREE.MeshStandardMaterial({ color: candleColors[i], roughness: 0.6 })
    );
    candle.position.set(cx, 1.34, cz);
    roomGroup.add(candle);
    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.028, 0.09, 8),
      new THREE.MeshStandardMaterial({ color: 0xffd166, emissive: 0xff9a00, emissiveIntensity: 2 })
    );
    flame.position.set(cx, 1.48, cz);
    roomGroup.add(flame);
    const glow = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: flameGlowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })
    );
    glow.scale.setScalar(0.35);
    glow.position.set(cx, 1.5, cz);
    roomGroup.add(glow);
    partyFlames.push({ flame, glow, phase: i });
  }
  const candleLight = new THREE.PointLight(0xffb060, 8, 7);
  candleLight.position.set(0, 1.55, 2);
  roomGroup.add(candleLight);

  /* الشرائط الملونة
 */
  for (let i = 0; i < 4; i++) {
    const streamer = new THREE.Mesh(
      new THREE.CylinderGeometry(0.02, 0.02, 1.6, 6),
      new THREE.MeshStandardMaterial({ color: balloonColors[i % balloonColors.length], roughness: 0.6 })
    );
    streamer.position.set(-3.5 + i * 2.3, 2.6, -4.7);
    streamer.rotation.z = 0.25 + Math.random() * 0.3;
    roomGroup.add(streamer);
  }

  /* أعلام معلقة (bunting) على الجدار الأمامي */
  const flagGeo = new THREE.ConeGeometry(0.13, 0.26, 4);
  for (let i = 0; i <= 12; i++) {
    const p = i / 12;
    const flag = new THREE.Mesh(
      flagGeo,
      new THREE.MeshStandardMaterial({ color: balloonColors[i % balloonColors.length], roughness: 0.6 })
    );
    flag.rotation.x = Math.PI;
    flag.position.set(-5 + p * 10, 3.9 - Math.sin(p * Math.PI) * 0.35, 6.85);
    roomGroup.add(flag);
  }
  const ropeGeo = new THREE.BufferGeometry().setFromPoints(
    Array.from({ length: 25 }, (_, i) => {
      const p = i / 24;
      return new THREE.Vector3(-5 + p * 10, 3.95 - Math.sin(p * Math.PI) * 0.35, 6.86);
    })
  );
  roomGroup.add(new THREE.Line(ropeGeo, new THREE.LineBasicMaterial({ color: 0x9999aa })));

  /* هدايا تحت الطاولة */
  const giftColors = [0xff6ec0, 0x7ee8ff, 0xffd740];
  giftColors.forEach((gc, i) => {
    const size = 0.28 + i * 0.08;
    const gx = -1.1 + i * 1.1;
    roomGroup.add(gBox(size, size, size, new THREE.MeshStandardMaterial({ color: gc, roughness: 0.5 }), gx, size / 2, 2.75));
    const ribbonMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 });
    roomGroup.add(gBox(size + 0.02, 0.05, 0.05, ribbonMat, gx, size / 2, 2.75));
    roomGroup.add(gBox(0.05, size + 0.02, 0.05, ribbonMat, gx, size / 2, 2.75));
  });

  /* قصاصات ملوّنة متطايرة */
  for (let i = 0; i < 26; i++) {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(0.06, 0.09),
      new THREE.MeshBasicMaterial({ color: balloonColors[i % balloonColors.length], side: THREE.DoubleSide })
    );
    m.position.set((Math.random() - 0.5) * 12, Math.random() * 4, (Math.random() - 0.5) * 12);
    m.userData = { speed: 0.15 + Math.random() * 0.25, phase: Math.random() * 6 };
    roomGroup.add(m);
    partyConfetti.push(m);
  }

  /* ===================== زينة إضافية ===================== */
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xffd700, metalness: 0.85, roughness: 0.25 });

  /* بالونات هيليوم تطفو في السقف */
  for (let i = 0; i < 8; i++) {
    const g = new THREE.Group();
    const bMat = new THREE.MeshStandardMaterial({ color: balloonColors[i % 3], roughness: 0.3, metalness: 0.15 });
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 14), bMat);
    b.scale.y = 1.2;
    g.add(b);
    const string = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 1.1, 4), stringMat);
    string.position.y = -0.8;
    g.add(string);
    g.position.set(-4.5 + i * 1.3, 3.5 + (i % 2) * 0.25, -1 + (i % 3) * 2);
    g.userData.baseY = g.position.y;
    g.userData.phase = Math.random() * 6;
    roomGroup.add(g);
    partyBalloons.push(g);
  }

  /* بالونات على شكل قلوب */
  const heartShape = new THREE.Shape();
  heartShape.moveTo(0, 0.25);
  heartShape.bezierCurveTo(0, 0.4, 0.25, 0.55, 0.4, 0.35);
  heartShape.bezierCurveTo(0.6, 0.1, 0.25, -0.2, 0, -0.45);
  heartShape.bezierCurveTo(-0.25, -0.2, -0.6, 0.1, -0.4, 0.35);
  heartShape.bezierCurveTo(-0.25, 0.55, 0, 0.4, 0, 0.25);
  const heartGeo = new THREE.ExtrudeGeometry(heartShape, {
    depth: 0.12,
    bevelEnabled: true,
    bevelSize: 0.03,
    bevelThickness: 0.03,
    bevelSegments: 2,
  });
  heartGeo.center();
  const heartColors = [0xff6ec0, 0xff2d55, 0xffffff];
  for (let i = 0; i < 6; i++) {
    const h = new THREE.Mesh(heartGeo, new THREE.MeshStandardMaterial({ color: heartColors[i % 3], roughness: 0.35 }));
    h.position.set(-3 + i * 1.2, 2.6 + (i % 2) * 0.5, i % 2 ? -6.3 : 6.3);
    h.scale.setScalar(0.5);
    h.rotation.y = i % 2 ? 0 : Math.PI;
    roomGroup.add(h);
    const str = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.8, 3), stringMat);
    str.position.set(h.position.x, h.position.y - 0.55, h.position.z);
    roomGroup.add(str);
  }

  /* ستارة خلفية وردية لامعة */
  const backdrop = new THREE.Mesh(
    new THREE.PlaneGeometry(8, 3.8),
    new THREE.MeshPhysicalMaterial({ color: 0xff8ec2, roughness: 0.25, metalness: 0.35, clearcoat: 0.6 })
  );
  backdrop.position.set(0, 2.0, -6.95);
  roomGroup.add(backdrop);
  for (let i = 0; i < 10; i++) {
    const fold = new THREE.Mesh(
      new THREE.CylinderGeometry(0.12, 0.12, 3.8, 8, 1, true),
      new THREE.MeshPhysicalMaterial({ color: 0xffa8d0, roughness: 0.3, metalness: 0.3 })
    );
    fold.position.set(-4 + i * 0.9, 2.0, -6.85);
    roomGroup.add(fold);
  }

  /* ستائر LED مضيئة */
  const ledColors = [0xff6ec0, 0xffd700, 0x7ee8ff, 0xffffff];
  for (let i = 0; i < 26; i++) {
    const ledMat = new THREE.MeshStandardMaterial({
      color: ledColors[i % 4],
      emissive: ledColors[i % 4],
      emissiveIntensity: 1.4,
      roughness: 0.4,
    });
    const led = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 2.4, 4), ledMat);
    led.position.set(-6.2 + i * 0.5, 2.4, 6.88);
    roomGroup.add(led);
  }

  /* لافتة كبيرة HAPPY BIRTHDAY SARA */
  {
    const c = document.createElement('canvas');
    c.width = 1024;
    c.height = 160;
    const x = c.getContext('2d');
    x.font = 'bold 110px "Segoe UI", Tahoma, sans-serif';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.shadowColor = '#ffd700';
    x.shadowBlur = 30;
    x.fillStyle = '#ffd700';
    x.fillText('HAPPY BIRTHDAY SARA', 512, 80);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false }));
    sp.scale.set(7, 7 * (160 / 1024), 1);
    sp.position.set(0, 3.6, -6.5);
    roomGroup.add(sp);
  }

  /* شرائط ذهبية معلقة من السقف */
  for (let i = 0; i < 8; i++) {
    const ribbon = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.4 + Math.random(), 0.01), goldMat);
    ribbon.position.set(-5.5 + i * 1.6, 3.4 - (0.7 + Math.random() * 0.5), 5.5);
    ribbon.rotation.z = (Math.random() - 0.5) * 0.4;
    roomGroup.add(ribbon);
  }

  /* ورود حمراء ووردية في مزهرية على الطاولة */
  const vase = new THREE.Mesh(
    new THREE.CylinderGeometry(0.12, 0.09, 0.3, 12),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3, metalness: 0.3 })
  );
  vase.position.set(0.75, 0.9, 2);
  roomGroup.add(vase);
  const roseColors = [0xff2d55, 0xff6ec0];
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    const stem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.008, 0.008, 0.35, 4),
      new THREE.MeshStandardMaterial({ color: 0x2e7d4f, roughness: 0.8 })
    );
    stem.position.set(0.75 + Math.cos(a) * 0.05, 1.2, 2 + Math.sin(a) * 0.05);
    stem.rotation.z = Math.cos(a) * 0.2;
    stem.rotation.x = Math.sin(a) * 0.2;
    roomGroup.add(stem);
    const rose = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.07, 0),
      new THREE.MeshStandardMaterial({ color: roseColors[i % 2], roughness: 0.5 })
    );
    rose.position.set(0.75 + Math.cos(a) * 0.12, 1.38, 2 + Math.sin(a) * 0.12);
    roomGroup.add(rose);
  }

  /* شموع LED صغيرة على الأرض */
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const cx = Math.cos(a) * 3.5;
    const cz = Math.sin(a) * 3.5;
    roomGroup.add(gBox(0.1, 0.16, 0.1, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 }), cx, 0.08, cz));
    const led = new THREE.Mesh(
      new THREE.ConeGeometry(0.035, 0.08, 8),
      new THREE.MeshStandardMaterial({ color: 0xffd166, emissive: 0xff9a00, emissiveIntensity: 2 })
    );
    led.position.set(cx, 0.2, cz);
    roomGroup.add(led);
  }

  /* بتلات ورود على الأرض */
  for (let i = 0; i < 34; i++) {
    const petal = new THREE.Mesh(
      new THREE.CircleGeometry(0.06, 8),
      new THREE.MeshStandardMaterial({
        color: Math.random() < 0.5 ? 0xff2d55 : 0xff9ec8,
        roughness: 0.7,
        side: THREE.DoubleSide,
      })
    );
    petal.rotation.x = -Math.PI / 2;
    petal.rotation.z = Math.random() * Math.PI;
    petal.position.set((Math.random() - 0.5) * 11, 0.03, (Math.random() - 0.5) * 11);
    roomGroup.add(petal);
  }

  /* صور سارة معلقة بخيوط مضيئة */
  const hangTex1 = new THREE.TextureLoader().load('assets/gallery/sarah-birthday-1.png');
  const hangTex2 = new THREE.TextureLoader().load('assets/gallery/sarah-birthday-2.png');
  for (const side of [-1, 1]) {
    const px = side * 6.85;
    const pic = new THREE.Mesh(
      new THREE.PlaneGeometry(1.4, 1.4),
      new THREE.MeshBasicMaterial({ map: side < 0 ? hangTex1 : hangTex2 })
    );
    pic.position.set(px, 2.3, -1.5);
    pic.rotation.y = side < 0 ? Math.PI / 2 : -Math.PI / 2;
    roomGroup.add(pic);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.55, 1.55), goldMat);
    frame.position.set(px + side * 0.04, 2.3, -1.5);
    roomGroup.add(frame);
    const glowStr = new THREE.Mesh(
      new THREE.CylinderGeometry(0.01, 0.01, 1.2, 4),
      new THREE.MeshStandardMaterial({ color: 0x7ee8ff, emissive: 0x7ee8ff, emissiveIntensity: 1.5 })
    );
    glowStr.position.set(px, 3.6, -1.5);
    roomGroup.add(glowStr);
  }

  /* صندوق هدايا كبير بشريط أحمر */
  roomGroup.add(gBox(1.1, 1.1, 1.1, new THREE.MeshStandardMaterial({ color: 0xffd700, roughness: 0.5 }), -4.6, 0.55, 3.2));
  const redRibbon = new THREE.MeshStandardMaterial({ color: 0xd50000, roughness: 0.4 });
  roomGroup.add(gBox(1.14, 0.16, 1.14, redRibbon, -4.6, 0.55, 3.2));
  roomGroup.add(gBox(0.16, 1.14, 1.14, redRibbon, -4.6, 0.55, 3.2));
  const giftBow = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.05, 8, 20), redRibbon);
  giftBow.position.set(-4.6, 1.2, 3.2);
  giftBow.rotation.x = Math.PI / 2;
  roomGroup.add(giftBow);

  /* تاج ذهبي */
  {
    const crown = new THREE.Group();
    crown.position.set(-0.7, 1.06, 2);
    crown.add(new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.1, 16, 1, true), goldMat));
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.14, 6), goldMat);
      spike.position.set(Math.cos(a) * 0.15, 0.1, Math.sin(a) * 0.15);
      crown.add(spike);
    }
    roomGroup.add(crown);
  }

  /* قلوب مضيئة على الجدران */
  for (let i = 0; i < 6; i++) {
    const h = new THREE.Mesh(
      heartGeo,
      new THREE.MeshStandardMaterial({ color: 0xff6ec0, emissive: 0xff3d9e, emissiveIntensity: 0.9, roughness: 0.5 })
    );
    const side = i % 2 ? -1 : 1;
    h.position.set(side * 6.88, 1.6 + (i % 3) * 0.8, 2 - Math.floor(i / 2) * 2);
    h.rotation.y = side < 0 ? Math.PI / 2 : -Math.PI / 2;
    h.scale.setScalar(0.35);
    roomGroup.add(h);
  }

  /* مجسم الرقم 26 */
  {
    const digits = { 2: ['111', '001', '111', '100', '111'], 6: ['111', '100', '111', '101', '111'] };
    const numGroup = new THREE.Group();
    numGroup.position.set(3.6, 0, 5.4);
    numGroup.rotation.y = -0.6;
    let dx = 0;
    for (const ch of ['2', '6']) {
      const rows = digits[ch];
      for (let r = 0; r < rows.length; r++) {
        for (let k = 0; k < 3; k++) {
          if (rows[r][k] === '1') {
            const cell = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.12), goldMat);
            cell.position.set(dx + k * 0.24, 1.1 - r * 0.24, 0);
            numGroup.add(cell);
          }
        }
      }
      dx += 0.95;
    }
    numGroup.add(gBox(2.2, 0.12, 0.6, goldMat, 0, 0.06, 0));
    roomGroup.add(numGroup);
  }

  /* سجادة وردية ناعمة */
  const carpet = new THREE.Mesh(
    new THREE.CircleGeometry(3.4, 40),
    new THREE.MeshStandardMaterial({ color: 0xffc4dd, roughness: 0.95 })
  );
  carpet.rotation.x = -Math.PI / 2;
  carpet.position.y = 0.005;
  roomGroup.add(carpet);
}

function updateParty(t, dt) {
  for (const b of partyBalloons) {
    b.position.y = b.userData.baseY + Math.sin(t * 1.2 + b.userData.phase) * 0.08;
    b.rotation.z = Math.sin(t * 0.8 + b.userData.phase) * 0.05;
  }
  for (const c of partyConfetti) {
    c.position.y -= c.userData.speed * dt;
    c.rotation.z += dt * 1.5;
    c.rotation.x = Math.sin(t + c.userData.phase) * 0.5;
    if (c.position.y < 0.05) c.position.y = 4.2;
  }
  /* لهب الشموع يرتجف ويتوهج */
  for (const f of partyFlames) {
    const fl = 0.9 + Math.sin(t * 12 + f.phase * 2) * 0.1 + Math.sin(t * 23 + f.phase) * 0.05;
    f.flame.scale.set(1, fl, 1);
    f.glow.material.opacity = 0.7 + Math.sin(t * 15 + f.phase) * 0.25;
    f.glow.scale.setScalar(0.3 + Math.sin(t * 9 + f.phase) * 0.05);
  }
}

const enterBtn = document.getElementById('enterBtn');

enterBtn.addEventListener('click', () => {
  if (state.mode !== 'playing') return;
  if (insideRoom) {
    insideRoom = false;
    player.position.set(0, 0, -4.0);
    player.rotation.y = 0;
    height = 0;
    vy = 0;
    player.visible = false;
    showToast('رجعنا للنفق 🌍');
  } else {
    insideRoom = true;
    player.position.set(ROOM_POS.x, 0, ROOM_POS.z + 4.5);
    player.rotation.y = Math.PI;
    height = 0;
    vy = 0;
    player.visible = false;
    showToast('مرحباً في حفلة عيد ميلاد سارة 🎂');
  }
  enterBtn.classList.remove('show');
});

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
const glbModels = {};

function applyCharacter(kind) {
  selectedChar = kind;
  for (const child of [...player.children]) {
    if (child !== ring) player.remove(child);
  }
  let model;
  if (glbModels[kind]) model = skeletonClone(glbModels[kind]);
  else model = kind === 'boy' ? buildBoy() : buildGirl();
  player.add(model);
  player.userData.parts = model.userData.parts || null;
  player.userData.model = model;
  player.userData.rig = model.getObjectByName('legL')
    ? { legL: model.getObjectByName('legL'), legR: model.getObjectByName('legR') }
    : null;
  auraKind = kind === 'boy' || kind === 'inuyasha' ? 'fire' : 'love';
  auraBtn.textContent = auraKind === 'fire' ? '🔥' : '💖';
  auraBtn.classList.toggle('fire', auraKind === 'fire');
  for (const [k, slot] of Object.entries(previewSlots)) {
    const active = k === kind;
    slot.visible = active;
    slot.position.x = active ? 0 : slot.userData.homeX;
    slot.scale.setScalar(active ? 1.25 : 1);
  }
}

/* ==================== معاينة الشخصيات في القائمة ==================== */
const previews = new THREE.Group();
scene.add(previews);

function makePreviewSlot(x, fallback) {
  const slot = new THREE.Group();
  slot.position.set(x, 0, 0.4);
  slot.userData.homeX = x;
  if (fallback) slot.add(fallback);
  previews.add(slot);
  return slot;
}

const previewSlots = {
  girl: makePreviewSlot(1.1, buildGirl()),
  inuyasha: makePreviewSlot(-1.1, null),
};

applyCharacter('girl');
player.visible = false;

/* بناء هيكل عظمي جزئي (الحوض + الأرجل) لمجسم ثابت */
function rigLowerBody(mesh) {
  const geo = mesh.geometry;
  geo.computeBoundingBox();
  const bb = geo.boundingBox;
  const y0 = bb.min.y;
  const h = bb.max.y - y0;
  const hipY = y0 + h * 0.45;

  const root = new THREE.Bone();
  root.name = 'rigRoot';
  root.position.set(0, hipY, 0);
  const legL = new THREE.Bone();
  legL.name = 'legL';
  legL.position.set(0.08, 0, 0);
  const legR = new THREE.Bone();
  legR.name = 'legR';
  legR.position.set(-0.08, 0, 0);
  root.add(legL, legR);

  const pos = geo.attributes.position;
  const n = pos.count;
  const skinIndex = new Uint16Array(n * 4);
  const skinWeight = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    if (y >= hipY) {
      skinIndex[i * 4] = 0;
      skinWeight[i * 4] = 1;
      continue;
    }
    const t = Math.min(1, (hipY - y) / Math.max(0.001, hipY - y0));
    const s = THREE.MathUtils.smoothstep(x, -0.12, 0.12);
    skinIndex[i * 4] = 0;
    skinWeight[i * 4] = 1 - t;
    skinIndex[i * 4 + 1] = 1;
    skinWeight[i * 4 + 1] = (1 - s) * t;
    skinIndex[i * 4 + 2] = 2;
    skinWeight[i * 4 + 2] = s * t;
  }
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(skinIndex, 4));
  geo.setAttribute('skinWeight', new THREE.BufferAttribute(skinWeight, 4));

  const skeleton = new THREE.Skeleton([root, legL, legR]);
  const skinned = new THREE.SkinnedMesh(geo, mesh.material);
  skinned.frustumCulled = false;
  skinned.add(root);
  skinned.bind(skeleton);
  return skinned;
}

/* تحميل شخصيات GLB (كاغومي + إنوياشا) */
function loadGlbCharacter(url, kind) {
  new GLTFLoader().load(
    url,
    (gltf) => {
      const model = gltf.scene;

      /* تجهيز الأرجل بعظام قبل قياس الحجم */
      let srcMesh = null;
      model.traverse((o) => {
        if (o.isMesh && !srcMesh) srcMesh = o;
      });
      if (srcMesh) {
        const skinned = rigLowerBody(srcMesh);
        srcMesh.parent.add(skinned);
        srcMesh.parent.remove(srcMesh);
      }

      const box = new THREE.Box3().setFromObject(model);
      const size = box.getSize(new THREE.Vector3());
      const s = 1.6 / Math.max(size.y, 0.001);
      model.scale.setScalar(s);
      model.userData.baseScale = s;
      box.setFromObject(model);
      model.position.y -= box.min.y;
      const center = box.getCenter(new THREE.Vector3());
      model.position.x -= center.x;
      model.position.z -= center.z;
      glbModels[kind] = model;

      const slot = previewSlots[kind];
      slot.clear();
      slot.add(skeletonClone(model));

      if (selectedChar === kind) applyCharacter(kind);
      showToast(kind === 'girl' ? '🏹 شخصية كاغومي جاهزة!' : '🗡️ شخصية إنوياشا جاهزة!', 2500);
      assetDone();
    },
    undefined,
    () => {
      showToast('تعذر تحميل المجسم');
      assetDone();
    }
  );
}

loadGlbCharacter('assets/models/kagome.glb', 'girl');
loadGlbCharacter('assets/models/inuyasha.glb', 'inuyasha');

/* ==================== المدخلات ==================== */
const keys = {};
window.addEventListener('keydown', (e) => {
  if (e.target && e.target.tagName === 'INPUT') return;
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
const joy = { x: 0, y: 0, active: false, pointerId: null, cx: 0, cy: 0 };

/* عصا تحكم عائمة: المس أي مكان في النصف الأيسر من الشاشة */
canvas.addEventListener('pointerdown', (e) => {
  if (e.clientX > window.innerWidth * 0.5 || joy.active) return;
  joy.active = true;
  joy.pointerId = e.pointerId;
  joy.cx = e.clientX;
  joy.cy = e.clientY;
  joystick.style.left = e.clientX + 'px';
  joystick.style.top = e.clientY + 'px';
  joystick.style.bottom = 'auto';
  joystick.style.transform = 'translate(-50%, -50%)';
  stick.style.transform = 'translate(0px, 0px)';
  canvas.setPointerCapture(e.pointerId);
});

canvas.addEventListener('pointermove', (e) => {
  if (!joy.active || e.pointerId !== joy.pointerId) return;
  const max = 62;
  let dx = e.clientX - joy.cx;
  let dy = e.clientY - joy.cy;
  const len = Math.hypot(dx, dy);
  if (len > max) {
    dx = (dx / len) * max;
    dy = (dy / len) * max;
  }
  stick.style.transform = `translate(${dx}px, ${dy}px)`;
  joy.x = dx / max;
  joy.y = dy / max;
});

function joyEnd(e) {
  if (e.pointerId !== joy.pointerId) return;
  joy.active = false;
  joy.pointerId = null;
  joy.x = 0;
  joy.y = 0;
  stick.style.transform = 'translate(0px, 0px)';
  joystick.style.left = '';
  joystick.style.top = '';
  joystick.style.bottom = '';
  joystick.style.transform = '';
}
canvas.addEventListener('pointerup', joyEnd);
canvas.addEventListener('pointercancel', joyEnd);

jumpBtn.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  jumpQueued = 0.15;
});

/* ==================== البلورات (رموز البرمجة) ==================== */
const crystals = [];
const crystalGroup = new THREE.Group();
scene.add(crystalGroup);

for (let i = 0; i < (ENABLE_CRYSTALS ? 9 : 0); i++) {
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

for (let i = 0; i < (ENABLE_MONSTERS ? 5 : 0); i++) {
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
  const kind = p.kind === 'inuyasha' ? 'inuyasha' : p.kind === 'boy' ? 'boy' : 'girl';
  let model;
  if (glbModels[kind]) model = skeletonClone(glbModels[kind]);
  else model = kind === 'boy' ? buildBoy() : buildGirl();
  group.add(model);
  const label = makeNameSprite(p.name || `لاعب ${p.id}`);
  label.position.y = 2.1;
  group.add(label);
  group.position.set(p.x || 0, p.y || 0, p.z || 0);
  scene.add(group);
  remotes.set(p.id, {
    group,
    target: new THREE.Vector3(p.x || 0, p.y || 0, p.z || 0),
    rot: p.rot || 0,
    lastSeen: performance.now(),
  });
}

function updateRemote(p) {
  if (!network || p.id === network.id) return;
  if (!remotes.has(p.id)) addRemote(p);
  const r = remotes.get(p.id);
  if (!r) return;
  r.target.set(p.x, p.y || 0, p.z);
  r.rot = p.rot;
  r.lastSeen = performance.now();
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
  network.on('chat', (msg) => {
    addChatLog(msg.name, msg.text);
    const r = remotes.get(msg.id);
    if (r) showBubble(`${msg.name}: ${msg.text}`, r.group);
  });
  network.on('close', () => {
    if (online) showToast('انقطع الاتصال بالسيرفر');
    online = false;
  });
}

/* ==================== فقاعات الدردشة ==================== */
const bubbles = [];

function makeBubble(text) {
  const c = document.createElement('canvas');
  const ctx = c.getContext('2d');
  ctx.font = 'bold 34px Cairo, Tahoma, sans-serif';
  const w = Math.min(640, Math.ceil(ctx.measureText(text).width) + 52);
  c.width = w;
  c.height = 100;
  const x = c.getContext('2d');
  x.font = 'bold 34px Cairo, Tahoma, sans-serif';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillStyle = 'rgba(255, 255, 255, 0.96)';
  x.beginPath();
  x.roundRect(4, 4, w - 8, 68, 20);
  x.fill();
  x.beginPath();
  x.moveTo(w / 2 - 12, 70);
  x.lineTo(w / 2, 90);
  x.lineTo(w / 2 + 12, 70);
  x.fill();
  x.fillStyle = '#241a44';
  x.fillText(text, w / 2, 38);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  sp.scale.set(w / 150, 100 / 150, 1);
  return sp;
}

function showBubble(text, parent) {
  const sp = makeBubble(text);
  if (parent) {
    sp.position.set(0, 2.7, 0);
    parent.add(sp);
  } else if (firstPerson) {
    /* في المنظور الأول الشخصية مخفية: نعرض الفقاعة في العالم أمام اللاعب */
    sp.position.set(player.position.x, player.position.y + 2.1, player.position.z);
    scene.add(sp);
  } else {
    sp.position.set(0, 2.3, 0);
    player.add(sp);
  }
  bubbles.push({ sp, life: 4 });
}

function updateBubbles(dt) {
  for (let i = bubbles.length - 1; i >= 0; i--) {
    const b = bubbles[i];
    b.life -= dt;
    if (b.life < 1) b.sp.material.opacity = Math.max(0, b.life);
    if (b.life <= 0) {
      b.sp.removeFromParent();
      b.sp.material.map.dispose();
      b.sp.material.dispose();
      bubbles.splice(i, 1);
    }
  }
}

/* ==================== زر الدردشة ==================== */
const chatBtn = document.getElementById('chatBtn');
const chatBar = document.getElementById('chatBar');
const chatInput = document.getElementById('chatInput');
const chatSend = document.getElementById('chatSend');
const chatLogEl = document.getElementById('chatLog');

function addChatLog(name, text) {
  const el = document.createElement('div');
  el.className = 'chat-msg';
  const who = document.createElement('span');
  who.className = 'who';
  who.textContent = name + ': ';
  el.appendChild(who);
  el.appendChild(document.createTextNode(text));
  chatLogEl.appendChild(el);
  while (chatLogEl.children.length > 5) chatLogEl.removeChild(chatLogEl.firstChild);
  beep(880, 0.06, 'triangle', 0.05);
  setTimeout(() => el.classList.add('out'), 6000);
  setTimeout(() => el.remove(), 6700);
}

chatBtn.addEventListener('click', () => {
  if (state.mode !== 'playing') return;
  chatBar.classList.toggle('hidden');
  if (!chatBar.classList.contains('hidden')) chatInput.focus();
});

function sendChatMessage() {
  const text = chatInput.value.trim();
  if (!text) return;
  chatInput.value = '';
  chatBar.classList.add('hidden');
  chatInput.blur();
  showBubble(`${playerName}: ${text}`, null);
  addChatLog(playerName, text);
  if (network) network.sendChat(text);
}

chatSend.addEventListener('click', sendChatMessage);
chatInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') sendChatMessage();
  e.stopPropagation();
});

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

/* منظور الشخص الأول فقط */
let firstPerson = true;

/* النظر باللمس في المنظور الأول */
let lookPitch = 0;
let lookPointer = null;
let lookX = 0;
let lookY = 0;
canvas.addEventListener('pointerdown', (e) => {
  if (!firstPerson) return;
  if (e.clientX < window.innerWidth * 0.5) return;
  lookPointer = e.pointerId;
  lookX = e.clientX;
  lookY = e.clientY;
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove', (e) => {
  if (!firstPerson || e.pointerId !== lookPointer) return;
  const dx = e.clientX - lookX;
  const dy = e.clientY - lookY;
  lookX = e.clientX;
  lookY = e.clientY;
  player.rotation.y -= dx * 0.005;
  lookPitch = THREE.MathUtils.clamp(lookPitch - dy * 0.004, -0.6, 0.6);
});
const endLook = (e) => {
  if (e.pointerId === lookPointer) lookPointer = null;
};
canvas.addEventListener('pointerup', endLook);
canvas.addEventListener('pointercancel', endLook);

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
  player.visible = !firstPerson;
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
  insideRoom = false;
  updateHUD();
}

function beginPlay() {
  initAudio();
  if (window.matchMedia('(pointer: coarse)').matches) {
    const lockLandscape = () => {
      if (screen.orientation && screen.orientation.lock) {
        screen.orientation.lock('landscape').catch(() => {});
      }
    };
    if (document.documentElement.requestFullscreen && !document.fullscreenElement) {
      document.documentElement.requestFullscreen().then(lockLandscape).catch(() => {});
    } else {
      lockLandscape();
    }
  }
  overlay.classList.add('hidden');
  charOverlay.classList.add('hidden');
  serverOverlay.classList.add('hidden');
  endOverlay.classList.add('hidden');
  previews.visible = false;
  rotateBtn2.style.display = 'none';
  resetGame();
  state.mode = 'playing';
  guideEl.classList.add('show');
  beep(523, 0.1, 'triangle', 0.12);
  beep(784, 0.14, 'triangle', 0.12, 0.1);
}

function lose() {
  state.mode = 'lost';
  player.visible = !firstPerson;
  auraGroup.visible = false;
  if (state.score > state.best) {
    state.best = state.score;
    localStorage.setItem('sara-best', String(state.best));
  }
  endTitle.textContent = 'انتهت الجولة! 😅';
  endText.textContent = `جمعت ${state.score} رمزاً — أفضل نتيجة لك: ${state.best}. جرّب مرة أخرى!`;
  endOverlay.classList.remove('hidden');
  rotateBtn2.style.display = '';
  vibrate(200);
  [392, 330, 262, 196].forEach((f, i) => beep(f, 0.2, 'sawtooth', 0.12, i * 0.15));
}

startBtn.addEventListener('click', () => {
  initAudio();
  overlay.classList.add('hidden');
  charOverlay.classList.remove('hidden');
});

/* زر قلب الهاتف */
const rotateBtn = document.getElementById('rotateBtn');
const rotateOverlay = document.getElementById('rotateOverlay');
const rotateBtn2 = document.getElementById('rotateBtn2');
function tryRotate() {
  rotateOverlay.classList.add('dismissed');
  initAudio();
  if (screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(() => {});
  if (document.documentElement.requestFullscreen && !document.fullscreenElement) {
    document.documentElement.requestFullscreen().catch(() => {});
  }
}
rotateBtn.addEventListener('click', tryRotate);
rotateBtn2.addEventListener('click', tryRotate);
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
    /* نظّف الاتصال القديم والأشباح قبل اتصال جديد */
    if (network) {
      network.close();
      network = null;
    }
    for (const [id, r] of remotes) {
      scene.remove(r.group);
      remotes.delete(id);
    }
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

  let target;
  if (firstPerson) {
    const fwd = -z;
    target = new THREE.Vector3(Math.sin(player.rotation.y), 0, Math.cos(player.rotation.y)).multiplyScalar(SPEED * fwd);
    const right = new THREE.Vector3(-Math.cos(player.rotation.y), 0, Math.sin(player.rotation.y));
    target.addScaledVector(right, x * SPEED);
  } else {
    /* حركة نسبةً لاتجاه الكاميرا (الطريقة القياسية) */
    const camYaw = Math.atan2(player.position.x - camera.position.x, player.position.z - camera.position.z);
    const wx = Math.sin(camYaw) * -z - Math.cos(camYaw) * x;
    const wz = Math.cos(camYaw) * -z + Math.sin(camYaw) * x;
    target = new THREE.Vector3(wx, 0, wz).multiplyScalar(SPEED);
  }
  const k = Math.min(1, dt * 12);
  vel.x += (target.x - vel.x) * k;
  vel.z += (target.z - vel.z) * k;

  player.position.x += vel.x * dt;
  player.position.z += vel.z * dt;

  const d = Math.hypot(player.position.x, player.position.z);
  if (insideRoom) {
    /* جدران الغرفة تصد اللاعب */
    const lim = 6.6;
    player.position.x = THREE.MathUtils.clamp(player.position.x, ROOM_POS.x - lim, ROOM_POS.x + lim);
    player.position.z = THREE.MathUtils.clamp(player.position.z, ROOM_POS.z - lim, ROOM_POS.z + lim);

    /* منع الدخول في الطاولة والكعكة */
    const tx = ROOM_POS.x;
    const tz = ROOM_POS.z + 2;
    const hw = 1.05;
    const hd = 0.75;
    const dx = player.position.x - tx;
    const dz = player.position.z - tz;
    if (Math.abs(dx) < hw && Math.abs(dz) < hd) {
      const pushX = hw - Math.abs(dx);
      const pushZ = hd - Math.abs(dz);
      if (pushX < pushZ) player.position.x = tx + Math.sign(dx || 1) * hw;
      else player.position.z = tz + Math.sign(dz || 1) * hd;
    }
  } else {
    /* جدران النفق */
    if (player.position.z > -5.8 && player.position.z < 14 && Math.abs(player.position.x) < 2.6) {
      player.position.x = THREE.MathUtils.clamp(player.position.x, -2.3, 2.3);
      player.position.z = THREE.MathUtils.clamp(player.position.z, -5.7, 13.6);
    }
    if (d > WORLD_RADIUS) {
      player.position.x *= WORLD_RADIUS / d;
      player.position.z *= WORLD_RADIUS / d;
    }
  }

  if (!firstPerson && vel.lengthSq() > 0.05) {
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
  } else {
    /* مجسم GLB: مشي إجرائي بعظام الأرجل */
    const model = player.userData.model;
    if (model) {
      const bs = model.userData.baseScale || 1;
      const rig = player.userData.rig;
      if (!onGround) {
        model.rotation.x = -0.18;
        model.rotation.z = 0;
        model.scale.set(bs, bs * 1.02, bs);
        if (rig) {
          rig.legL.rotation.x += (0.25 - rig.legL.rotation.x) * Math.min(1, dt * 8);
          rig.legR.rotation.x += (-0.15 - rig.legR.rotation.x) * Math.min(1, dt * 8);
        }
      } else if (speed > 0.6) {
        walkPhase += dt * (6 + speed * 1.6);
        const raw = Math.sin(walkPhase);
        const swing = Math.sign(raw) * Math.pow(Math.abs(raw), 0.8);
        const step = Math.abs(Math.cos(walkPhase));
        player.position.y += step * 0.045;
        model.rotation.x = -0.08;
        model.rotation.z = raw * 0.05;
        model.scale.set(bs * (1 + step * 0.02), bs * (1 - step * 0.03), bs * (1 + step * 0.02));
        if (rig) {
          rig.legL.rotation.x = swing * 0.5;
          rig.legR.rotation.x = -swing * 0.5;
        }
      } else {
        model.rotation.x = 0;
        model.rotation.z = Math.sin(t * 1.3) * 0.02;
        model.scale.set(bs, bs * (1 + Math.sin(t * 2) * 0.01), bs);
        if (rig) {
          rig.legL.rotation.x += (0 - rig.legL.rotation.x) * Math.min(1, dt * 10);
          rig.legR.rotation.x += (0 - rig.legR.rotation.x) * Math.min(1, dt * 10);
        }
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
  menuCamOffset.set(0, portrait ? 4.2 : 3.2, portrait ? 6 : 4.8);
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
    updateAura(t);

    /* باب المعرض */
    const doorTarget = insideRoom ? new THREE.Vector3(ROOM_POS.x, 0, ROOM_POS.z + 6.8) : outerDoor.position;
    const doorDist = Math.hypot(player.position.x - doorTarget.x, player.position.z - doorTarget.z);
    enterBtn.classList.toggle('show', doorDist < ENTER_RADIUS);
    enterBtn.textContent = insideRoom ? 'خروج 🚪' : 'دخول 🚪';
    if (insideRoom || doorDist < 9) guideEl.classList.remove('show');

    /* إعادة توليد الرموز */
    for (let i = respawnQueue.length - 1; i >= 0; i--) {
      if (state.time >= respawnQueue[i].at) {
        const c = respawnQueue[i].group;
        const a = Math.random() * Math.PI * 2;
        const r = 4.5 + Math.random() * 8;
        c.position.set(Math.cos(a) * r, 1.1, Math.sin(a) * r);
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
      player.visible = !firstPerson && Math.floor(t * 14) % 2 === 0;
      if (state.invuln <= 0) player.visible = !firstPerson;
    }
  } else if (state.mode === 'menu') {
    for (const slot of Object.values(previewSlots)) {
      slot.rotation.y += dt * 0.5;
      const l = slot.getObjectByName('legL');
      const r = slot.getObjectByName('legR');
      if (l) {
        const ph = t * 5;
        l.rotation.x = Math.sin(ph) * 0.4;
        r.rotation.x = -Math.sin(ph) * 0.4;
      }
    }
  }

  /* اللاعبون البعيدون */
  const nowMs = performance.now();
  for (const [id, r] of remotes) {
    if (nowMs - r.lastSeen > 12000) {
      scene.remove(r.group);
      remotes.delete(id);
      continue;
    }
    r.group.position.lerp(r.target, 1 - Math.pow(0.001, dt));
    r.group.rotation.y += ((((r.rot - r.group.rotation.y) % (Math.PI * 2)) + Math.PI * 3) % (Math.PI * 2) - Math.PI) * Math.min(1, dt * 8);
  }

  /* الغرفة ما تترندرش إلا وأنت داخلها (تخفيف الحمل) */
  roomGroup.visible = insideRoom;

  player.userData.ring.scale.setScalar(1 + Math.sin(t * 4) * 0.08);
  player.userData.ring.rotation.z += dt * 2;

  /* ظل ناعم يتبع اللاعب */
  playerShadow.position.set(player.position.x, 0.01, player.position.z);
  playerShadow.scale.setScalar(Math.max(0.45, 1 - height * 0.3));
  skyDome.position.set(player.position.x, 0, player.position.z);
  dust.position.set(player.position.x, 0, player.position.z);
  dust.rotation.y += dt * 0.02;

  updateParticles(dt);
  if (insideRoom) updateParty(t, dt);
  updateBubbles(dt);

  if (firstPerson && state.mode === 'playing') {
    const cp = Math.cos(lookPitch);
    const fx = Math.sin(player.rotation.y) * cp;
    const fz = Math.cos(player.rotation.y) * cp;
    const fy = Math.sin(lookPitch);
    const eye = new THREE.Vector3(player.position.x, player.position.y + 1.42, player.position.z);
    camera.position.lerp(eye, 1 - Math.pow(0.0005, dt));
    camera.lookAt(player.position.x + fx * 4, player.position.y + 1.42 + fy * 4, player.position.z + fz * 4);
  } else {
    const view = state.mode === 'menu' ? menuCamOffset : camOffset;
    let tx = player.position.x;
    let tz = player.position.z + view.z;
    if (state.mode === 'playing') {
      /* الكاميرا تدور وراء ظهر الشخصية */
      tx = player.position.x - Math.sin(player.rotation.y) * view.z;
      tz = player.position.z - Math.cos(player.rotation.y) * view.z;
    }
    const camTarget = new THREE.Vector3(tx, view.y + height * 0.35, tz);
    camera.position.lerp(camTarget, 1 - Math.pow(0.0015, dt));
    camera.lookAt(player.position.x, 1.2 + height * 0.5, player.position.z);
  }

  renderer.render(scene, camera);
}

updateCameraFraming();
updateHUD();
animate();
