import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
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

/* ==================== حالة اللعبة والمنظور ==================== */
const state = {
  mode: 'menu',
  score: 0,
  hearts: MAX_HEARTS,
  invuln: 0,
  time: 0,
  best: Number(localStorage.getItem('sara-best') || 0),
};
let firstPerson = false;
let tpYaw = Math.PI;
let tpPitch = 0.34;
let tpDist = 5.5;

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
const viewBtn = document.getElementById('viewBtn');
const toast = document.getElementById('toast');
const birthdayMusic = document.getElementById('birthdayMusic');
const musicBtn = document.getElementById('musicBtn');
const sitBtn = document.getElementById('sitBtn');
let birthdayMusicSource = null;
let birthdayMusicGain = null;
let musicMuted = false;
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
let ASSET_TOTAL = 1; /* مجسم الشخصية الأساسية فقط — الباقي يُحمّل في الخلفية */
let assetsDone = 0;
function precompileScene() {
  try {
    const prevRoom = roomGroup.visible;
    const prevOutside = outsideGroup.visible;
    const prevPreviews = previews.visible;
    roomGroup.visible = true;
    outsideGroup.visible = true;
    applyRoomLighting(true);
    renderer.compile(scene, camera);
    roomGroup.visible = prevRoom;
    outsideGroup.visible = prevOutside;
    applyRoomLighting(insideRoom);
    previews.visible = prevPreviews;
  } catch {}
}

function assetDone() {
  assetsDone++;
  const pct = Math.min(100, Math.round((assetsDone / ASSET_TOTAL) * 100));
  loadingBar.style.width = pct + '%';
  loadingText.textContent = `جاري تجهيز الحفلة… ${pct}%`;
  if (assetsDone >= ASSET_TOTAL) {
    precompileScene();
    setTimeout(() => {
      loadingOverlay.classList.add('hidden');
      document.getElementById('overlay').classList.remove('hidden');
      /* تحميل الأغنية في الخلفية بعد ظهور القائمة حتى تبدأ فوراً عند الدخول */
      if (birthdayMusic) {
        try {
          birthdayMusic.preload = 'auto';
          birthdayMusic.load();
        } catch {}
      }
    }, 300);
  }
}
/* شبكة أمان: ما نخلّوش التحميل يعلّق للأبد */
setTimeout(() => {
  if (assetsDone < ASSET_TOTAL) {
    loadingOverlay.classList.add('hidden');
    document.getElementById('overlay').classList.remove('hidden');
  }
}, 20000);

/* ==================== المشهد ==================== */
const isCoarsePointer = window.matchMedia('(pointer: coarse)').matches;
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: !isCoarsePointer,
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isCoarsePointer ? 1.0 : 1.25));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.04;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xffffff);
scene.fog = new THREE.Fog(0xffffff, 18, 46);
const outsideGroup = new THREE.Group();
scene.add(outsideGroup);
{
  const pmrem = new THREE.PMREMGenerator(renderer);
  const roomEnv = new RoomEnvironment();
  scene.environment = pmrem.fromScene(roomEnv, 0.04).texture;
  scene.environmentIntensity = 0.55;
  roomEnv.dispose();
  pmrem.dispose();
}

const camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 200);
const camOffset = new THREE.Vector3(0, 7.5, 11);
const menuCamOffset = new THREE.Vector3(0, 5, 7);
camera.position.set(0, 8, 12);

const ambientLight = new THREE.AmbientLight(0xffffff, 1.0);
const hemiLight = new THREE.HemisphereLight(0xdff4ff, 0x9b8ec4, 0.5);
const dirLight = new THREE.DirectionalLight(0xfff1e0, 1.45);
dirLight.position.set(6, 14, 8);
scene.add(ambientLight, hemiLight, dirLight);
/* مصدر ضوء واحد دائم لتفادي إعادة ترجمة الشيدر عند دخول الغرفة */
const roomAccentLight = new THREE.PointLight(0xffe4c4, 0, 28);
roomAccentLight.position.set(60, 3.9, 60);
scene.add(roomAccentLight);

function applyRoomLighting(inRoom) {
  roomAccentLight.intensity = inRoom ? 16 : 0;
  ambientLight.intensity = inRoom ? 0.68 : 1.0;
  hemiLight.intensity = inRoom ? 0.36 : 0.5;
  dirLight.intensity = inRoom ? 0.75 : 1.45;
}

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
outsideGroup.add(ground);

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
outsideGroup.add(pool);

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
outsideGroup.add(dust);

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
outsideGroup.add(skyDome);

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
const ROOM_SIZE = 22;
const ROOM_HALF_W = ROOM_SIZE / 2;
const ROOM_HALF_D = ROOM_SIZE / 2;
const ROOM_HALF = ROOM_HALF_W;
const ROOM_H = 5.4;
const ENTER_RADIUS = 1.8;
let insideRoom = false;

/* غرفة الحفلة الليلية خلف باب العرش */
const PARTY_POS = new THREE.Vector3(60, 0, 96);
const PARTY_SIZE = 20;
const PARTY_HALF_W = PARTY_SIZE / 2;
const PARTY_HALF_D = PARTY_SIZE / 2;
const PARTY_H = 5.2;
let inParty = false;
const PARTY_COLLIDERS = [];

/* صفوف مقاعد الجمهور (محلية داخل الغرفة) */
const SEAT_ROWS = [-2.4, -4.15, -5.9, -7.65];
const SEAT_COLS = [-8.3, -6.7, -5.1, -3.5];
const SEAT_BLOCKS = [
  { x0: -8.55, x1: -3.25, z0: -8.0, z1: -2.05 },
  { x0: 3.25, x1: 8.55, z0: -8.0, z1: -2.05 },
];
const ROOM_COLLIDERS = [];

/* أماكن الجلوس: كل كراسي الجمهور + كرسي سارة الخاص عند الكعكة */
const SEAT_SPOTS = [];
for (const z of SEAT_ROWS) {
  for (const x of SEAT_COLS) {
    SEAT_SPOTS.push({ x, z, yaw: 0 });
    SEAT_SPOTS.push({ x: -x, z, yaw: 0 });
  }
}
const SEAT_TOP_Y = 0.54;
const THRONE_TOP_Y = 0.715;
const THRONE_SPOT = { x: 0, z: 3.75, yaw: Math.PI, throne: true };
SEAT_SPOTS.push(THRONE_SPOT);
let sitting = false;
let seatedSpot = null;

const gBox = (w, h, d, m, x = 0, y = 0, z = 0) => {
  const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  b.position.set(x, y, z);
  return b;
};

const outerDoor = new THREE.Group();
outerDoor.position.set(0, 0, -6);
outsideGroup.add(outerDoor);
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
  outsideGroup.add(tunnel);

  const wallMat = new THREE.MeshStandardMaterial({
    color: 0x26445e,
    emissive: 0x0a1c2e,
    emissiveIntensity: 0.45,
    roughness: 0.85,
    metalness: 0.25,
    side: THREE.FrontSide,
  });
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

  const ribGeo = new THREE.BoxGeometry(W * 2 + 0.4, 0.18, 0.18);
  const stripGeo = new THREE.BoxGeometry(0.06, 0.08, 1.2);
  /* الأضلاع وأشرطة الإضاءة */
  for (let z = zBack - 1; z > zFront + 0.5; z -= 2.2) {
    const rib = new THREE.Mesh(ribGeo, ribMat);
    rib.position.set(0, H - 0.12, z);
    tunnel.add(rib);
    const stripL = new THREE.Mesh(stripGeo, stripMat);
    stripL.position.set(-W + 0.2, 1.6, z - 0.8);
    const stripR = new THREE.Mesh(stripGeo, stripMat);
    stripR.position.set(W - 0.2, 1.6, z - 0.8);
    tunnel.add(stripL, stripR);
  }
}

/* ==================== غرفة الحفلة الليلية (خلف باب العرش) ==================== */
const partyGroup = new THREE.Group();
partyGroup.position.copy(PARTY_POS);
partyGroup.visible = false;
scene.add(partyGroup);
const discoTiles = [];
const discoLights = [];
const discoSpots = [];
const speakerRings = [];
const neonMats = [];
const _discoDir = new THREE.Vector3();
const _discoDown = new THREE.Vector3(0, -1, 0);
let discoBall = null;
{
  const pWallMat = new THREE.MeshStandardMaterial({ color: 0x1a1030, roughness: 0.9, side: THREE.FrontSide });
  const pCeilMat = new THREE.MeshStandardMaterial({ color: 0x0d0820, roughness: 0.95, side: THREE.FrontSide });
  const pFloorMat = new THREE.MeshStandardMaterial({ color: 0x141126, roughness: 0.35, metalness: 0.25 });
  const pFloor = new THREE.Mesh(new THREE.PlaneGeometry(PARTY_SIZE, PARTY_SIZE), pFloorMat);
  pFloor.rotation.x = -Math.PI / 2;
  partyGroup.add(pFloor);
  const pCeil = new THREE.Mesh(new THREE.PlaneGeometry(PARTY_SIZE, PARTY_SIZE), pCeilMat);
  pCeil.rotation.x = Math.PI / 2;
  pCeil.position.y = PARTY_H;
  partyGroup.add(pCeil);
  const pWall = (x, z, ry) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(PARTY_SIZE, PARTY_H), pWallMat);
    m.position.set(x, PARTY_H / 2, z);
    m.rotation.y = ry;
    partyGroup.add(m);
  };
  pWall(0, -PARTY_HALF_D, 0);
  pWall(0, PARTY_HALF_D, Math.PI);
  pWall(-PARTY_HALF_W, 0, Math.PI / 2);
  pWall(PARTY_HALF_W, 0, -Math.PI / 2);

  /* أشرطة نيون ملونة على الجدران */
  const neonSides = [
    [0, -PARTY_HALF_D + 0.07, 0],
    [0, PARTY_HALF_D - 0.07, Math.PI],
    [-PARTY_HALF_W + 0.07, 0, Math.PI / 2],
    [PARTY_HALF_W - 0.07, 0, -Math.PI / 2],
  ];
  [0xff2d7a, 0x22d3ee, 0xa3e635, 0xffb020].forEach((c, i) => {
    const mat = new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 1.6, roughness: 0.4 });
    neonMats.push({ mat, offset: i * 0.27 });
    const [x, z, ry] = neonSides[i];
    for (const y of [3.6, 0.35]) {
      const strip = gBox(PARTY_SIZE * 0.82, 0.09, 0.06, mat, x, y, z);
      strip.rotation.y = ry;
      partyGroup.add(strip);
    }
  });

  /* أرضية رقص مضيئة */
  const tileGeo = new THREE.BoxGeometry(0.92, 0.06, 0.92);
  for (let ix = -3; ix <= 3; ix++) {
    for (let iz = -3; iz <= 3; iz++) {
      const mat = new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0x000000, emissiveIntensity: 1, roughness: 0.4 });
      const tile = new THREE.Mesh(tileGeo, mat);
      tile.position.set(ix * 1.02, 0.03, iz * 1.02 - 0.5);
      partyGroup.add(tile);
      discoTiles.push({ mat, phase: (ix + iz + 6) * 0.7 });
    }
  }

  /* كرة الديسكو */
  discoBall = new THREE.Mesh(
    new THREE.SphereGeometry(0.55, 20, 14),
    new THREE.MeshStandardMaterial({ color: 0xdfe6ff, metalness: 1, roughness: 0.18, emissive: 0x334466, emissiveIntensity: 0.35 })
  );
  discoBall.position.set(0, PARTY_H - 0.95, -0.5);
  partyGroup.add(discoBall);
  const rod = new THREE.Mesh(
    new THREE.CylinderGeometry(0.03, 0.03, 0.85, 6),
    new THREE.MeshStandardMaterial({ color: 0x888888, metalness: 0.8, roughness: 0.4 })
  );
  rod.position.set(0, PARTY_H - 0.38, -0.5);
  partyGroup.add(rod);

  /* أضواء ملونة ثابتة المواضع تنبض وتتلون */
  [0xff2d7a, 0x22d3ee, 0xffb020].forEach((c, i) => {
    const pl = new THREE.PointLight(c, 0, 26, 1.4);
    pl.position.set([-6, 6, 0][i], PARTY_H - 1.1, [-4, 3, -6][i]);
    partyGroup.add(pl);
    discoLights.push({ light: pl, offset: i * 0.33 });
  });

  /* كشافات دوارة مع مخاريط ضوئية */
  const spotDefs = [
    { x: -5, z: -4, c: 0xff2d7a },
    { x: 5, z: -4, c: 0x22d3ee },
    { x: -5, z: 4, c: 0xa3e635 },
    { x: 5, z: 4, c: 0xffb020 },
  ];
  const coneLen = PARTY_H - 0.8;
  spotDefs.forEach((sd, i) => {
    const spot = new THREE.SpotLight(sd.c, 0, 30, 0.46, 0.65, 1.1);
    spot.position.set(sd.x, PARTY_H - 0.7, sd.z);
    const tgt = new THREE.Object3D();
    tgt.position.set(0, 0, -0.5);
    partyGroup.add(tgt);
    spot.target = tgt;
    partyGroup.add(spot);
    const coneGeo = new THREE.ConeGeometry(1.7, coneLen, 20, 1, true);
    coneGeo.translate(0, -coneLen / 2, 0); /* القمة عند المصدر وتمتد للأسفل */
    const coneMat = new THREE.MeshBasicMaterial({ color: sd.c, transparent: true, opacity: 0.1, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
    const cone = new THREE.Mesh(coneGeo, coneMat);
    cone.position.copy(spot.position);
    partyGroup.add(cone);
    discoSpots.push({ spot, cone, coneMat, target: tgt, phase: i * 1.7, radius: 2.6 + (i % 2) * 0.7 });
  });

  /* سماعات الزوايا */
  const spkMat = new THREE.MeshStandardMaterial({ color: 0x11131c, roughness: 0.6 });
  for (const [sx, sz] of [[-8, -8], [8, -8], [-8, 8], [8, 8]]) {
    const spk = new THREE.Group();
    spk.position.set(sx, 0, sz);
    spk.rotation.y = Math.atan2(-sx, -sz);
    spk.add(gBox(1.1, 1.7, 0.9, spkMat, 0, 0.85, 0));
    const ringMat = new THREE.MeshStandardMaterial({ color: 0x222233, emissive: 0xff2d7a, emissiveIntensity: 0.8, roughness: 0.4 });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.07, 8, 20), ringMat);
    ring.position.set(0, 1.15, 0.48);
    spk.add(ring);
    speakerRings.push({ mat: ringMat, mesh: ring });
    const woofer = new THREE.Mesh(
      new THREE.CylinderGeometry(0.3, 0.3, 0.06, 16),
      new THREE.MeshStandardMaterial({ color: 0x2a2f45, roughness: 0.5 })
    );
    woofer.rotation.x = Math.PI / 2;
    woofer.position.set(0, 0.55, 0.47);
    spk.add(woofer);
    partyGroup.add(spk);
    PARTY_COLLIDERS.push({ x: sx, z: sz, r: 1.0 });
  }

  /* طاولات صغيرة حول ساحة الرقص */
  const tableMat = new THREE.MeshStandardMaterial({ color: 0x2a2140, roughness: 0.4, metalness: 0.3 });
  const topMat = new THREE.MeshStandardMaterial({ color: 0xf5e9ff, roughness: 0.25 });
  const bottleMat = new THREE.MeshStandardMaterial({ color: 0x7cfc00, emissive: 0x2a6600, emissiveIntensity: 0.5, roughness: 0.2 });
  for (const [tx, tz] of [[-6.5, 2], [6.5, 2], [-6.5, -6], [6.5, -6]]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 1.0, 8), tableMat);
    leg.position.set(tx, 0.5, tz);
    partyGroup.add(leg);
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.06, 18), topMat);
    top.position.set(tx, 1.03, tz);
    partyGroup.add(top);
    const bottle = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 0.34, 8), bottleMat);
    bottle.position.set(tx + 0.15, 1.23, tz);
    partyGroup.add(bottle);
    PARTY_COLLIDERS.push({ x: tx, z: tz, r: 0.75 });
  }

  /* لافتات نيون وباب الدخول/الخروج على الجدار الجنوبي */
  const neonSign = makeBannerSprite('🪩 PARTY', '#ff5da2', 1.1);
  neonSign.position.set(0, 4.15, PARTY_HALF_D - 0.3);
  partyGroup.add(neonSign);
  const saraSign = makeBannerSprite('SARA 🪩', '#22d3ee', 0.8);
  saraSign.position.set(0, 3.5, -PARTY_HALF_D + 0.3);
  partyGroup.add(saraSign);
  const pFrameMat = new THREE.MeshStandardMaterial({ color: 0x6c53cc, roughness: 0.5 });
  const pPanelMat = new THREE.MeshStandardMaterial({ color: 0x2a1b44, emissive: 0x180a33, emissiveIntensity: 0.6, roughness: 0.6 });
  partyGroup.add(gBox(2.2, 2.95, 0.16, pFrameMat, 0, 1.475, -PARTY_HALF_D + 0.09));
  partyGroup.add(gBox(1.72, 2.6, 0.1, pPanelMat, 0, 1.32, -PARTY_HALF_D + 0.15));
  const exitSign = makeBannerSprite('🚪 المعرض', '#7a5cff', 0.5);
  exitSign.position.set(0, 3.3, -PARTY_HALF_D + 0.25);
  partyGroup.add(exitSign);
}

/* الغرفة الدافئة المريحة للعين */
const roomGroup = new THREE.Group();
roomGroup.position.copy(ROOM_POS);
scene.add(roomGroup);
{
  const wallMat = new THREE.MeshStandardMaterial({ color: 0xefe4e0, roughness: 0.92, side: THREE.FrontSide });
  const ceilMat = new THREE.MeshStandardMaterial({ color: 0x1b1736, roughness: 0.95, side: THREE.FrontSide });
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
    t.repeat.set(ROOM_SIZE / 2, ROOM_SIZE / 2);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  const floorMat = new THREE.MeshStandardMaterial({ map: checkerTexture('#ece2dc', '#e1d3cc'), roughness: 0.9 });

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(ROOM_SIZE, ROOM_SIZE), floorMat);
  floor.rotation.x = -Math.PI / 2;
  roomGroup.add(floor);

  /* سجادة دافئة في المنتصف */
  const rug = new THREE.Mesh(
    new THREE.CircleGeometry(2.4, 36),
    new THREE.MeshStandardMaterial({ color: 0xd29bb0, roughness: 0.95 })
  );
  rug.rotation.x = -Math.PI / 2;
  rug.position.y = 0.01;
  roomGroup.add(rug);
  const rug2 = new THREE.Mesh(
    new THREE.CircleGeometry(1.8, 36),
    new THREE.MeshStandardMaterial({ color: 0xf2e9e4, roughness: 0.95 })
  );
  rug2.rotation.x = -Math.PI / 2;
  rug2.position.y = 0.02;
  roomGroup.add(rug2);

  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(ROOM_SIZE, ROOM_SIZE), ceilMat);
  ceil.rotation.x = Math.PI / 2;
  ceil.position.y = ROOM_H;
  roomGroup.add(ceil);

  const wall = (x, z, ry) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(ROOM_SIZE, ROOM_H), wallMat);
    m.position.set(x, ROOM_H / 2, z);
    m.rotation.y = ry;
    roomGroup.add(m);
  };
  wall(0, -ROOM_HALF_D, 0);
  wall(0, ROOM_HALF_D, Math.PI);
  wall(-ROOM_HALF_W, 0, Math.PI / 2);
  wall(ROOM_HALF_W, 0, -Math.PI / 2);

  /* زخرفة معمارية للجدران وزوايا الغرفة وباب الخروج (InstancedMesh لتقليل السحوبات) */
  const baseboardMat = new THREE.MeshStandardMaterial({ color: 0xd8c6cf, roughness: 0.78 });
  const dadoMat = new THREE.MeshStandardMaterial({ color: 0xe4d2da, roughness: 0.88 });
  const wallGoldMat = new THREE.MeshStandardMaterial({
    color: 0xc8a355,
    metalness: 0.5,
    roughness: 0.36,
    emissive: 0x1c1300,
    emissiveIntensity: 0.25,
  });
  const trimSpecs = [
    [ROOM_SIZE, 0, -ROOM_HALF_D, 0],
    [ROOM_SIZE, -ROOM_HALF_W, 0, Math.PI / 2],
    [ROOM_SIZE, ROOM_HALF_W, 0, -Math.PI / 2],
    [ROOM_HALF_W - 1.15, -(ROOM_HALF_W + 1.15) / 2, ROOM_HALF_D, Math.PI],
    [ROOM_HALF_W - 1.15, (ROOM_HALF_W + 1.15) / 2, ROOM_HALF_D, Math.PI],
  ];
  const dadoInst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.92, 0.03), dadoMat, trimSpecs.length);
  const baseInst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.14, 0.05), baseboardMat, trimSpecs.length);
  const railInst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.05, 0.055), wallGoldMat, trimSpecs.length);
  const trimDummy = new THREE.Object3D();
  trimSpecs.forEach(([len, wx, wz, ry], idx) => {
    const sinR = Math.sin(ry);
    const cosR = Math.cos(ry);
    const setTrim = (inst, y, offZ) => {
      trimDummy.position.set(wx + sinR * offZ, y, wz + cosR * offZ);
      trimDummy.rotation.set(0, ry, 0);
      trimDummy.scale.set(len, 1, 1);
      trimDummy.updateMatrix();
      inst.setMatrixAt(idx, trimDummy.matrix);
    };
    setTrim(dadoInst, 0.46, 0.015);
    setTrim(baseInst, 0.07, 0.025);
    setTrim(railInst, 0.94, 0.025);
  });
  for (const m of [dadoInst, baseInst, railInst]) {
    m.instanceMatrix.needsUpdate = true;
    m.frustumCulled = false;
    roomGroup.add(m);
  }

  /* أعمدة الزوايا الذهبية (InstancedMesh) */
  const cornerMat = new THREE.MeshStandardMaterial({ color: 0xf4ebe8, roughness: 0.72 });
  const pillarInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.18, 0.21, ROOM_H - 0.12, 10), cornerMat, 4);
  const pillarBaseInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.24, 0.29, 0.22, 10), wallGoldMat, 4);
  const pillarCapInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.27, 0.23, 0.18, 10), wallGoldMat, 4);
  let pIdx = 0;
  for (const cx of [-ROOM_HALF_W + 0.18, ROOM_HALF_W - 0.18]) {
    for (const cz of [-ROOM_HALF_D + 0.18, ROOM_HALF_D - 0.18]) {
      trimDummy.rotation.set(0, 0, 0);
      trimDummy.scale.set(1, 1, 1);
      trimDummy.position.set(cx, (ROOM_H - 0.12) / 2, cz);
      trimDummy.updateMatrix();
      pillarInst.setMatrixAt(pIdx, trimDummy.matrix);
      trimDummy.position.set(cx, 0.11, cz);
      trimDummy.updateMatrix();
      pillarBaseInst.setMatrixAt(pIdx, trimDummy.matrix);
      trimDummy.position.set(cx, ROOM_H - 0.16, cz);
      trimDummy.updateMatrix();
      pillarCapInst.setMatrixAt(pIdx, trimDummy.matrix);
      pIdx++;
      ROOM_COLLIDERS.push({ x: cx, z: cz, r: 0.52 });
    }
  }
  for (const m of [pillarInst, pillarBaseInst, pillarCapInst]) {
    m.instanceMatrix.needsUpdate = true;
    m.frustumCulled = false;
    roomGroup.add(m);
  }

  /* بوابة الدخول داخل الغرفة مع مصابيح جانبية */
  {
    const doorFrameMat = new THREE.MeshStandardMaterial({ color: 0x6c53cc, roughness: 0.55 });
    const doorPanelMat = new THREE.MeshStandardMaterial({ color: 0x2a1b44, roughness: 0.6 });
    const sconceGlowMat = new THREE.MeshStandardMaterial({
      color: 0xffeacc,
      emissive: 0xffc670,
      emissiveIntensity: 0.85,
      roughness: 0.3,
    });
    const dz = ROOM_HALF_D - 0.08;
    roomGroup.add(gBox(2.2, 2.95, 0.16, doorFrameMat, 0, 1.475, dz));
    roomGroup.add(gBox(1.72, 2.6, 0.1, doorPanelMat, 0, 1.32, dz - 0.06));
    roomGroup.add(gBox(0.06, 2.55, 0.12, wallGoldMat, 0, 1.32, dz - 0.07));
    const bulbGeo = new THREE.SphereGeometry(0.1, 8, 8);
    for (const sx of [-1.45, 1.45]) {
      roomGroup.add(gBox(0.12, 0.28, 0.1, wallGoldMat, sx, 1.95, dz - 0.04));
      const bulb = new THREE.Mesh(bulbGeo, sconceGlowMat);
      bulb.position.set(sx, 2.15, dz - 0.09);
      roomGroup.add(bulb);
    }
    /* لافتة الحفلة فوق الباب الخلفي */
    const partySign = makeBannerSprite('🪩 الحفلة', '#ff5da2', 0.55);
    partySign.position.set(0, 3.3, dz - 0.14);
    roomGroup.add(partySign);
    const partyGlowMat = new THREE.MeshStandardMaterial({ color: 0xff5da2, emissive: 0xff2d7a, emissiveIntensity: 1.5, roughness: 0.4 });
    roomGroup.add(gBox(2.0, 0.07, 0.06, partyGlowMat, 0, 2.74, dz - 0.12));
    roomGroup.add(gBox(2.0, 0.07, 0.06, partyGlowMat, 0, 0.14, dz - 0.12));
  }

  const texLoader = new THREE.TextureLoader();
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x382c36, roughness: 0.62 });

  /* صور المعرض: صورتان محليتان + 8 صور عيد ميلاد أنيقة */
  const galleryPaths = [
    'assets/gallery/sarah-birthday-1.webp?v=20261210a',
    'assets/gallery/sarah-birthday-2.webp?v=20261210a',
    'assets/gallery/elegant-birthday-1.webp?v=20261210a',
    'assets/gallery/elegant-birthday-2.webp?v=20261210a',
    'assets/gallery/elegant-birthday-3.webp?v=20261210a',
    'assets/gallery/elegant-birthday-4.webp?v=20261210a',
    'assets/gallery/elegant-birthday-5.webp?v=20261210a',
    'assets/gallery/elegant-birthday-6.webp?v=20261210a',
    'assets/gallery/elegant-birthday-7.webp?v=20261210a',
    'assets/gallery/elegant-birthday-8.webp?v=20261210a',
  ];

  function loadGalleryTexture(url) {
    const tex = texLoader.load(url, () => {
      /* قصّ الصورة لتملأ الإطار بدون تمطيط */
      const img = tex.image;
      if (img && img.width && img.height) {
        const targetAspect = 1.25;
        const imgAspect = img.width / img.height;
        if (imgAspect > targetAspect) {
          tex.repeat.x = targetAspect / imgAspect;
          tex.offset.x = (1 - tex.repeat.x) / 2;
        } else {
          tex.repeat.y = imgAspect / targetAspect;
          tex.offset.y = (1 - tex.repeat.y) / 2;
        }
        tex.needsUpdate = true;
      }
    });
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }
  const galleryMaterials = galleryPaths.map((url) => new THREE.MeshBasicMaterial({ map: loadGalleryTexture(url), color: 0xeee6e2 }));
  const picGeoCache = new Map();
  const frameEntries = [];

  function addFrame(mat, x, y, z, ry, w, h = w) {
    const key = `${w}x${h}`;
    if (!picGeoCache.has(key)) {
      picGeoCache.set(key, new THREE.PlaneGeometry(w, h));
    }
    const pic = new THREE.Mesh(picGeoCache.get(key), mat);
    pic.position.set(x + Math.sin(ry) * 0.06, y, z + Math.cos(ry) * 0.06);
    pic.rotation.y = ry;
    roomGroup.add(pic);
    frameEntries.push({ x, y, z, ry, w: w + 0.22, h: h + 0.22 });
  }

  const wallInset = 0.08;
  const gallerySpan = ROOM_SIZE - 6;

  /* الجدار الخلفي: 6 صور كبيرة */
  for (let i = 0; i < 6; i++) {
    const x = -gallerySpan / 2 + (i / 5) * gallerySpan;
    addFrame(galleryMaterials[i % galleryMaterials.length], x, 2.35, -ROOM_HALF_D + wallInset, 0, 1.7, 1.35);
  }
  /* الجدار الأيسر: 6 صور */
  for (let i = 0; i < 6; i++) {
    const z = -gallerySpan / 2 + (i / 5) * gallerySpan;
    addFrame(galleryMaterials[(i + 2) % galleryMaterials.length], -ROOM_HALF_W + wallInset, 2.25, z, Math.PI / 2, 1.5, 1.2);
  }
  /* الجدار الأيمن: 6 صور */
  for (let i = 0; i < 6; i++) {
    const z = -gallerySpan / 2 + (i / 5) * gallerySpan;
    addFrame(galleryMaterials[(i + 5) % galleryMaterials.length], ROOM_HALF_W - wallInset, 2.25, z, -Math.PI / 2, 1.5, 1.2);
  }
  /* الجدار الأمامي: 4 صور */
  for (let i = 0; i < 4; i++) {
    const x = -gallerySpan / 2 + (i / 3) * gallerySpan;
    addFrame(galleryMaterials[(i + 7) % galleryMaterials.length], x, 2.2, ROOM_HALF_D - wallInset, Math.PI, 1.5, 1.2);
  }

  /* دمج كل إطارات الصور الـ 22 في InstancedMesh واحد */
  const frameInst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 0.1), frameMat, frameEntries.length);
  frameEntries.forEach((fe, idx) => {
    trimDummy.position.set(fe.x, fe.y, fe.z);
    trimDummy.rotation.set(0, fe.ry, 0);
    trimDummy.scale.set(fe.w, fe.h, 1);
    trimDummy.updateMatrix();
    frameInst.setMatrixAt(idx, trimDummy.matrix);
  });
  frameInst.instanceMatrix.needsUpdate = true;
  frameInst.frustumCulled = false;
  roomGroup.add(frameInst);
}

/* ==================== زينة عيد الميلاد ==================== */
const partyConfetti = [];
const partyFlames = [];
const partyStars = [];
const partyHangingStars = [];
let hangingStarsInst = null;
const hangingStarDummy = new THREE.Object3D();
let balloonInst = null;
let ribbonInst = null;
const balloonAnimItems = [];
const balloonDummy = new THREE.Object3D();
{
  const balloonColors = [0xe89eb8, 0xe5c16c, 0xb8a3d8, 0xf0cbb8, 0xc98ea6];

  /* البانر الرئيسي وبانر الترحيب */
  const banner = makeBannerSprite('🎉 عيد ميلاد سعيد يا سارة 🎂', '#f294bd', 1.0);
  banner.position.set(0, ROOM_H - 0.72, -ROOM_HALF_D + 0.28);
  roomGroup.add(banner);
  const frontBanner = makeBannerSprite('🎂 أهلاً بكم في الحفلة ✨', '#f0cb75', 0.85);
  frontBanner.position.set(0, 3.65, ROOM_HALF_D - 0.32);
  roomGroup.add(frontBanner);

  /* ==================== سقف النجوم الأنيق ==================== */
  {
    const c = document.createElement('canvas');
    c.width = c.height = 1024;
    const x = c.getContext('2d');
    const sky = x.createRadialGradient(512, 512, 40, 512, 512, 740);
    sky.addColorStop(0, '#3a3268');
    sky.addColorStop(0.52, '#241f47');
    sky.addColorStop(1, '#0e0d20');
    x.fillStyle = sky;
    x.fillRect(0, 0, 1024, 1024);

    /* سحب كونية خفيفة */
    for (let i = 0; i < 5; i++) {
      const nx = 150 + Math.random() * 724;
      const ny = 150 + Math.random() * 724;
      const nr = 120 + Math.random() * 190;
      const neb = x.createRadialGradient(nx, ny, 0, nx, ny, nr);
      neb.addColorStop(0, i % 2 ? 'rgba(122, 92, 255, 0.11)' : 'rgba(255, 150, 210, 0.08)');
      neb.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = neb;
      x.fillRect(nx - nr, ny - nr, nr * 2, nr * 2);
    }

    /* نجوم صغيرة */
    for (let i = 0; i < 330; i++) {
      const px = Math.random() * 1024;
      const py = Math.random() * 1024;
      const r = Math.random() * 1.7 + 0.4;
      x.globalAlpha = 0.35 + Math.random() * 0.65;
      x.fillStyle = Math.random() < 0.35 ? '#ffe6a3' : '#ffffff';
      x.beginPath();
      x.arc(px, py, r, 0, Math.PI * 2);
      x.fill();
    }
    x.globalAlpha = 1;

    /* نجوم متلألئة كبيرة */
    const drawSparkle = (px, py, size, color) => {
      x.save();
      x.translate(px, py);
      x.fillStyle = color;
      x.shadowColor = color;
      x.shadowBlur = size * 2.4;
      x.beginPath();
      x.moveTo(0, -size);
      x.quadraticCurveTo(size * 0.16, -size * 0.16, size, 0);
      x.quadraticCurveTo(size * 0.16, size * 0.16, 0, size);
      x.quadraticCurveTo(-size * 0.16, size * 0.16, -size, 0);
      x.quadraticCurveTo(-size * 0.16, -size * 0.16, 0, -size);
      x.fill();
      x.restore();
    };
    for (let i = 0; i < 15; i++) {
      drawSparkle(
        60 + Math.random() * 904,
        60 + Math.random() * 904,
        6 + Math.random() * 12,
        i % 3 ? '#fff4cf' : '#ffd9ec'
      );
    }

    /* خطوط كوكبه ذهبية خفيفة */
    x.strokeStyle = 'rgba(255, 220, 150, 0.16)';
    x.lineWidth = 1.2;
    for (let i = 0; i < 3; i++) {
      let px = 200 + Math.random() * 600;
      let py = 200 + Math.random() * 600;
      x.beginPath();
      x.moveTo(px, py);
      for (let j = 0; j < 5; j++) {
        px += (Math.random() - 0.5) * 170;
        py += (Math.random() - 0.5) * 170;
        x.lineTo(px, py);
      }
      x.stroke();
    }

    const starTex = new THREE.CanvasTexture(c);
    starTex.colorSpace = THREE.SRGBColorSpace;
    const starCeil = new THREE.Mesh(
      new THREE.PlaneGeometry(ROOM_SIZE - 0.3, ROOM_SIZE - 0.3),
      new THREE.MeshBasicMaterial({ map: starTex })
    );
    starCeil.rotation.x = Math.PI / 2;
    starCeil.position.y = ROOM_H - 0.02;
    roomGroup.add(starCeil);

    /* إطار ذهبي حول السقف */
    const trimMat = new THREE.MeshStandardMaterial({
      color: 0xd8b45a,
      metalness: 0.5,
      roughness: 0.35,
      emissive: 0x241a00,
      emissiveIntensity: 0.4,
    });
    const trimY = ROOM_H - 0.08;
    roomGroup.add(gBox(ROOM_SIZE - 0.2, 0.07, 0.07, trimMat, 0, trimY, -ROOM_HALF_D + 0.12));
    roomGroup.add(gBox(ROOM_SIZE - 0.2, 0.07, 0.07, trimMat, 0, trimY, ROOM_HALF_D - 0.12));
    roomGroup.add(gBox(0.07, 0.07, ROOM_SIZE - 0.2, trimMat, -ROOM_HALF_W + 0.12, trimY, 0));
    roomGroup.add(gBox(0.07, 0.07, ROOM_SIZE - 0.2, trimMat, ROOM_HALF_W - 0.12, trimY, 0));

    /* نجوم ذهبية معلقة فوق الممر (InstancedMesh) */
    const starShape = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const rr = i % 2 === 0 ? 0.2 : 0.085;
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const px = Math.cos(a) * rr;
      const py = Math.sin(a) * rr;
      if (i === 0) starShape.moveTo(px, py);
      else starShape.lineTo(px, py);
    }
    starShape.closePath();
    const hangGeo = new THREE.ExtrudeGeometry(starShape, {
      depth: 0.035,
      bevelEnabled: true,
      bevelSize: 0.012,
      bevelThickness: 0.008,
      bevelSegments: 1,
    });
    const hangMat = new THREE.MeshStandardMaterial({
      color: 0xe6c068,
      metalness: 0.55,
      roughness: 0.32,
      emissive: 0x2a1c00,
      emissiveIntensity: 0.35,
    });
    const hangStringMat = new THREE.MeshBasicMaterial({ color: 0xf7e3b0, transparent: true, opacity: 0.5 });
    const hangSpots = [[0, -1.2], [0, -5.0], [0, -8.6], [-5.6, -5.0], [5.6, -5.0]];
    hangingStarsInst = new THREE.InstancedMesh(hangGeo, hangMat, hangSpots.length);
    const hangStrInst = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.006, 0.006, ROOM_H - 4.2, 4),
      hangStringMat,
      hangSpots.length
    );
    hangSpots.forEach(([hx, hz], idx) => {
      hangingStarDummy.position.set(hx, 4.0, hz);
      hangingStarDummy.rotation.set(0, 0, 0);
      hangingStarDummy.scale.set(1, 1, 1);
      hangingStarDummy.updateMatrix();
      hangingStarsInst.setMatrixAt(idx, hangingStarDummy.matrix);
      hangingStarDummy.position.set(hx, (ROOM_H + 4.0) / 2, hz);
      hangingStarDummy.updateMatrix();
      hangStrInst.setMatrixAt(idx, hangingStarDummy.matrix);
      partyHangingStars.push({ x: hx, z: hz, baseY: 4.0, phase: idx * 1.1 });
    });
    hangingStarsInst.instanceMatrix.needsUpdate = true;
    hangStrInst.instanceMatrix.needsUpdate = true;
    hangingStarsInst.frustumCulled = false;
    hangStrInst.frustumCulled = false;
    roomGroup.add(hangingStarsInst, hangStrInst);

    /* وميض نجوم صغيرة تحت السقف */
    const twinkleCanvas = document.createElement('canvas');
    twinkleCanvas.width = twinkleCanvas.height = 64;
    const tx = twinkleCanvas.getContext('2d');
    const tgr = tx.createRadialGradient(32, 32, 1, 32, 32, 30);
    tgr.addColorStop(0, 'rgba(255, 248, 224, 0.95)');
    tgr.addColorStop(0.25, 'rgba(255, 222, 155, 0.65)');
    tgr.addColorStop(1, 'rgba(255, 210, 120, 0)');
    tx.fillStyle = tgr;
    tx.fillRect(0, 0, 64, 64);
    const twinkleTex = new THREE.CanvasTexture(twinkleCanvas);
    twinkleTex.colorSpace = THREE.SRGBColorSpace;
    for (let i = 0; i < 12; i++) {
      const sp = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: twinkleTex,
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
      );
      const base = 0.3 + Math.random() * 0.28;
      sp.position.set(
        (Math.random() - 0.5) * (ROOM_SIZE - 2),
        ROOM_H - 0.16,
        (Math.random() - 0.5) * (ROOM_SIZE - 2)
      );
      sp.scale.setScalar(base);
      sp.userData = { base, phase: Math.random() * 6 };
      roomGroup.add(sp);
      partyStars.push(sp);
    }
  }

  /* ==================== ثريا ذهبية وأحبال أضواء الزينة (InstancedMesh) ==================== */
  {
    const chandGoldMat = new THREE.MeshStandardMaterial({
      color: 0xd4ae58,
      metalness: 0.6,
      roughness: 0.3,
      emissive: 0x241800,
      emissiveIntensity: 0.28,
    });
    const chandBulbMat = new THREE.MeshStandardMaterial({
      color: 0xfff0d4,
      emissive: 0xffcf78,
      emissiveIntensity: 0.9,
      roughness: 0.25,
    });
    const chand = new THREE.Group();
    chand.position.set(0, ROOM_H, 1.9);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.1, 6), chandGoldMat);
    stem.position.y = -0.55;
    chand.add(stem);
    const bulbCoords = [];
    for (const [rad, dropY, count] of [[0.92, -1.08, 10], [0.5, -1.32, 6]]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(rad, 0.028, 6, 24), chandGoldMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = dropY;
      chand.add(ring);
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2;
        bulbCoords.push([Math.cos(a) * rad, dropY, Math.sin(a) * rad]);
      }
    }
    const bulbInst = new THREE.InstancedMesh(new THREE.SphereGeometry(0.052, 6, 6), chandBulbMat, bulbCoords.length);
    const dropInst = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.045, 0), chandBulbMat, bulbCoords.length);
    const cDummy = new THREE.Object3D();
    bulbCoords.forEach(([bx, by, bz], idx) => {
      cDummy.position.set(bx, by + 0.06, bz);
      cDummy.updateMatrix();
      bulbInst.setMatrixAt(idx, cDummy.matrix);
      cDummy.position.set(bx, by - 0.1, bz);
      cDummy.updateMatrix();
      dropInst.setMatrixAt(idx, cDummy.matrix);
    });
    bulbInst.instanceMatrix.needsUpdate = true;
    dropInst.instanceMatrix.needsUpdate = true;
    chand.add(bulbInst, dropInst);
    roomGroup.add(chand);

    /* أضواء زينة دافئة متدلية على الجدران الأربعة (InstancedMesh) */
    const fairyPoints = [];
    const span = ROOM_SIZE - 1.4;
    const perWall = 14;
    const addFairyWall = (fn) => {
      for (let i = 0; i <= perWall; i++) {
        const p = i / perWall;
        const sag = Math.sin((p * 3 % 1) * Math.PI) * 0.34;
        fairyPoints.push(fn((p - 0.5) * span, ROOM_H - 0.32 - sag, i));
      }
    };
    addFairyWall((u, y, i) => ({ x: u, y, z: -ROOM_HALF_D + 0.18, c: i }));
    addFairyWall((u, y, i) => ({ x: u, y, z: ROOM_HALF_D - 0.18, c: i + 1 }));
    addFairyWall((u, y, i) => ({ x: -ROOM_HALF_W + 0.18, y, z: u, c: i + 2 }));
    addFairyWall((u, y, i) => ({ x: ROOM_HALF_W - 0.18, y, z: u, c: i + 3 }));

    const fairyInst = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.048, 6, 6),
      new THREE.MeshBasicMaterial({ color: 0xffffff }),
      fairyPoints.length
    );
    const fairyDummy = new THREE.Object3D();
    const fairyPalette = [0xffdf9e, 0xf5bbd0, 0xffeacc, 0xdec4ee];
    const fairyCol = new THREE.Color();
    fairyPoints.forEach((pt, idx) => {
      fairyDummy.position.set(pt.x, pt.y, pt.z);
      fairyDummy.updateMatrix();
      fairyInst.setMatrixAt(idx, fairyDummy.matrix);
      fairyCol.setHex(fairyPalette[pt.c % fairyPalette.length]);
      fairyInst.setColorAt(idx, fairyCol);
    });
    fairyInst.instanceMatrix.needsUpdate = true;
    if (fairyInst.instanceColor) fairyInst.instanceColor.needsUpdate = true;
    fairyInst.frustumCulled = false;
    roomGroup.add(fairyInst);
  }

  /* ==================== الطاولة والكيكة والبالونات (مجسمات 3D) ==================== */
  {
    const propLoader = new GLTFLoader();
    propLoader.setMeshoptDecoder(MeshoptDecoder);
    const maxAniso = Math.min(isCoarsePointer ? 2 : 4, renderer.capabilities.getMaxAnisotropy() || 1);
    const prepareProp = (obj) => {
      obj.traverse((o) => {
        if (o.isMesh) {
          if (o.geometry && !o.geometry.attributes.normal) {
            o.geometry.computeVertexNormals();
          }
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          for (const m of mats) {
            if (!m) continue;
            m.envMapIntensity = 0.85;
            if (m.map) m.map.anisotropy = maxAniso;
          }
        }
      });
    };

    /* مواقع البالونات: 12 باقة متوازنة (أرضية + علوية) مرسومة عبر InstancedMesh واحد */
    const balloonSpots = [
      /* حول طاولة الكيكة وعرش سارة */
      { x: -2.35, y: 0.35, z: 2.0, h: 1.75, grounded: true, ry: 0.4 },
      { x: 2.35, y: 0.35, z: 2.0, h: 1.75, grounded: true, ry: -0.4 },
      { x: -2.55, y: 0.4, z: 4.15, h: 1.65, grounded: true, ry: 0.8 },
      { x: 2.55, y: 0.4, z: 4.15, h: 1.65, grounded: true, ry: -0.8 },
      /* مدخل الممر الترحيبي */
      { x: -2.35, y: 0.38, z: 8.2, h: 1.7, grounded: true, ry: 0.3 },
      { x: 2.35, y: 0.38, z: 8.2, h: 1.7, grounded: true, ry: -0.3 },
      /* زوايا الغرفة الأربع */
      { x: -9.3, y: 0.45, z: -9.3, h: 1.95, grounded: true, ry: 0.7 },
      { x: 9.3, y: 0.45, z: -9.3, h: 1.95, grounded: true, ry: -0.7 },
      { x: -9.3, y: 0.45, z: 9.3, h: 1.95, grounded: true, ry: 2.3 },
      { x: 9.3, y: 0.45, z: 9.3, h: 1.95, grounded: true, ry: -2.3 },
      /* باقتان طائرتان على الجدار الخلفي */
      { x: -5.2, y: 3.15, z: -10.1, h: 1.35, grounded: false, ry: 0.2 },
      { x: 5.2, y: 3.15, z: -10.1, h: 1.35, grounded: false, ry: -0.2 },
    ];
    for (const spot of balloonSpots) {
      if (spot.grounded) {
        ROOM_COLLIDERS.push({ x: spot.x, z: spot.z, r: +(spot.h * 0.34 + 0.14).toFixed(2) });
      }
    }

    /* مجسم البالونات من ملف 3D عبر InstancedMesh لتقليل اللاق إلى أقصى حد */
    propLoader.load('assets/models/balloons.glb?v=20261210j', (gltf) => {
      const template = gltf.scene;
      prepareProp(template);
      let bMesh = null;
      template.traverse((o) => {
        if (o.isMesh) {
          if (!bMesh) bMesh = o;
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          for (const m of mats) {
            if (!m) continue;
            m.roughness = 0.38;
            m.metalness = 0.06;
            m.envMapIntensity = 0.95;
          }
        }
      });
      if (!bMesh) return;

      const rawBox = new THREE.Box3().setFromObject(template);
      const rawSize = rawBox.getSize(new THREE.Vector3());
      const normScale = 1.0 / Math.max(rawSize.y, 0.001);
      template.scale.setScalar(normScale);
      rawBox.setFromObject(template);
      const rawCenter = rawBox.getCenter(new THREE.Vector3());
      template.position.set(-rawCenter.x, -rawBox.min.y, -rawCenter.z);
      template.updateMatrixWorld(true);

      const bGeo = bMesh.geometry.clone();
      bGeo.applyMatrix4(bMesh.matrixWorld);
      const bMat = Array.isArray(bMesh.material) ? bMesh.material[0] : bMesh.material;

      balloonInst = new THREE.InstancedMesh(bGeo, bMat, balloonSpots.length);
      balloonInst.frustumCulled = false;

      const ribbonGeo = new THREE.CylinderGeometry(0.008, 0.008, 1, 4);
      ribbonGeo.translate(0, -0.5, 0);
      ribbonInst = new THREE.InstancedMesh(ribbonGeo, new THREE.MeshBasicMaterial({ color: 0xe6c878 }), balloonSpots.length);
      ribbonInst.frustumCulled = false;

      const groundedSpots = balloonSpots.filter((s) => s.grounded);
      const weightInst = new THREE.InstancedMesh(
        new THREE.CylinderGeometry(0.11, 0.14, 0.14, 10),
        new THREE.MeshStandardMaterial({ color: 0xd4ae58, metalness: 0.55, roughness: 0.34 }),
        groundedSpots.length
      );
      weightInst.frustumCulled = false;

      groundedSpots.forEach((spot, wi) => {
        balloonDummy.position.set(spot.x, 0.07, spot.z);
        balloonDummy.rotation.set(0, 0, 0);
        balloonDummy.scale.set(1, 1, 1);
        balloonDummy.updateMatrix();
        weightInst.setMatrixAt(wi, balloonDummy.matrix);
      });
      weightInst.instanceMatrix.needsUpdate = true;
      roomGroup.add(weightInst);

      balloonSpots.forEach((spot, i) => {
        const ribbonLen = spot.grounded ? spot.y + 0.12 : 0.72;
        balloonAnimItems.push({
          x: spot.x,
          baseY: spot.y,
          z: spot.z,
          h: spot.h,
          ry: spot.ry,
          ribbonLen,
          phase: i * 0.7 + (i % 3) * 0.4,
        });
        balloonDummy.position.set(spot.x, spot.y, spot.z);
        balloonDummy.rotation.set(0, spot.ry, 0);
        balloonDummy.scale.setScalar(spot.h);
        balloonDummy.updateMatrix();
        balloonInst.setMatrixAt(i, balloonDummy.matrix);

        balloonDummy.rotation.set(0, 0, 0);
        balloonDummy.scale.set(1, ribbonLen, 1);
        balloonDummy.updateMatrix();
        ribbonInst.setMatrixAt(i, balloonDummy.matrix);
      });
      balloonInst.instanceMatrix.needsUpdate = true;
      ribbonInst.instanceMatrix.needsUpdate = true;
      roomGroup.add(balloonInst, ribbonInst);
    });

    let tableTopY = 0.7;
    let cakeObj = null;
    let cakeLocalMinY = 0;
    const alignCake = () => {
      if (!cakeObj) return;
      cakeObj.position.y = tableTopY - cakeLocalMinY;
    };

    propLoader.load('assets/models/table.glb?v=20261210f', (gltf) => {
      const table = gltf.scene;
      prepareProp(table);
      const box = new THREE.Box3().setFromObject(table);
      const size = box.getSize(new THREE.Vector3());
      const scale = 1.68 / Math.max(size.x, 0.001);
      table.scale.setScalar(scale);
      box.setFromObject(table);
      const center = box.getCenter(new THREE.Vector3());
      table.position.set(-center.x, -box.min.y, 2 - center.z);
      tableTopY = box.max.y - box.min.y;
      roomGroup.add(table);
      alignCake();
    });

    propLoader.load('assets/models/cake.glb?v=20261210f', (gltf) => {
      const cake = gltf.scene;
      prepareProp(cake);
      const box = new THREE.Box3().setFromObject(cake);
      const size = box.getSize(new THREE.Vector3());
      const scale = 1.0 / Math.max(size.x, size.z, 0.001);
      cake.scale.setScalar(scale);
      cake.rotation.y = Math.PI;
      box.setFromObject(cake);
      const center = box.getCenter(new THREE.Vector3());
      cakeLocalMinY = box.min.y;
      cake.position.set(-center.x, tableTopY - cakeLocalMinY, 2 - center.z);
      cakeObj = cake;
      roomGroup.add(cake);
    });
  }

  /* أعلام معلقة (bunting) على الجدران الأربعة عبر InstancedMesh واحد */
  {
    const flagSpan = ROOM_SIZE - 4;
    const ropeMat = new THREE.LineBasicMaterial({ color: 0xc8a355 });
    const flagPositions = [];
    const addBunting = (getPos, ry, count = 14) => {
      const pts = [];
      for (let i = 0; i <= count; i++) {
        const p = i / count;
        const pos = getPos(p);
        flagPositions.push({ pos, ry, colorIdx: i });
        pts.push(new THREE.Vector3(pos.x, pos.y + 0.08, pos.z));
      }
      roomGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), ropeMat));
    };
    addBunting((p) => new THREE.Vector3(-flagSpan / 2 + p * flagSpan, ROOM_H - 0.98 - Math.sin(p * Math.PI) * 0.34, ROOM_HALF_D - 0.16), 0);
    addBunting((p) => new THREE.Vector3(-flagSpan / 2 + p * flagSpan, ROOM_H - 0.98 - Math.sin(p * Math.PI) * 0.34, -ROOM_HALF_D + 0.16), 0);
    addBunting((p) => new THREE.Vector3(-ROOM_HALF_W + 0.16, ROOM_H - 0.98 - Math.sin(p * Math.PI) * 0.34, -flagSpan / 2 + p * flagSpan), Math.PI / 2);
    addBunting((p) => new THREE.Vector3(ROOM_HALF_W - 0.16, ROOM_H - 0.98 - Math.sin(p * Math.PI) * 0.34, -flagSpan / 2 + p * flagSpan), Math.PI / 2);

    const flagInst = new THREE.InstancedMesh(
      new THREE.ConeGeometry(0.13, 0.26, 4),
      new THREE.MeshStandardMaterial({ roughness: 0.65 }),
      flagPositions.length
    );
    const fDummy = new THREE.Object3D();
    const fCol = new THREE.Color();
    flagPositions.forEach((fp, idx) => {
      fDummy.position.copy(fp.pos);
      fDummy.rotation.set(Math.PI, fp.ry, 0);
      fDummy.updateMatrix();
      flagInst.setMatrixAt(idx, fDummy.matrix);
      fCol.setHex(balloonColors[fp.colorIdx % balloonColors.length]);
      flagInst.setColorAt(idx, fCol);
    });
    flagInst.instanceMatrix.needsUpdate = true;
    if (flagInst.instanceColor) flagInst.instanceColor.needsUpdate = true;
    flagInst.frustumCulled = false;
    roomGroup.add(flagInst);
  }

  /* سجادة منصة الكيكة والعرش */
  {
    const stageRug = new THREE.Mesh(
      new THREE.CircleGeometry(2.9, 40),
      new THREE.MeshStandardMaterial({ color: 0xf0e4df, roughness: 0.92 })
    );
    stageRug.rotation.x = -Math.PI / 2;
    stageRug.position.set(0, 0.014, 2.75);
    const stageRim = new THREE.Mesh(
      new THREE.RingGeometry(2.82, 2.94, 40),
      new THREE.MeshStandardMaterial({ color: 0xc8a355, metalness: 0.45, roughness: 0.38 })
    );
    stageRim.rotation.x = -Math.PI / 2;
    stageRim.position.set(0, 0.016, 2.75);
    roomGroup.add(stageRug, stageRim);
  }

  /* أعمدة فوانيس وزهور مضيئة على جانبي الممر (InstancedMesh) */
  {
    const pedMat = new THREE.MeshStandardMaterial({ color: 0xf4ebe6, roughness: 0.68 });
    const pedGoldMat = new THREE.MeshStandardMaterial({ color: 0xcfa958, metalness: 0.55, roughness: 0.34 });
    const orbMat = new THREE.MeshStandardMaterial({
      color: 0xffe4d6,
      emissive: 0xffc49e,
      emissiveIntensity: 0.62,
      roughness: 0.3,
    });
    const pedCoords = [];
    for (const pz of [-1.4, -4.8, -8.2]) {
      for (const px of [-2.05, 2.05]) {
        pedCoords.push([px, pz]);
        ROOM_COLLIDERS.push({ x: px, z: pz, r: 0.48 });
      }
    }
    const baseI = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.18, 0.22, 0.1, 10), pedGoldMat, pedCoords.length);
    const colI = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.08, 0.1, 0.78, 10), pedMat, pedCoords.length);
    const topI = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.2, 0.14, 0.08, 10), pedGoldMat, pedCoords.length);
    const orbI = new THREE.InstancedMesh(new THREE.SphereGeometry(0.14, 10, 10), orbMat, pedCoords.length);
    const pDummy = new THREE.Object3D();
    pedCoords.forEach(([px, pz], idx) => {
      pDummy.position.set(px, 0.05, pz); pDummy.updateMatrix(); baseI.setMatrixAt(idx, pDummy.matrix);
      pDummy.position.set(px, 0.49, pz); pDummy.updateMatrix(); colI.setMatrixAt(idx, pDummy.matrix);
      pDummy.position.set(px, 0.92, pz); pDummy.updateMatrix(); topI.setMatrixAt(idx, pDummy.matrix);
      pDummy.position.set(px, 1.09, pz); pDummy.updateMatrix(); orbI.setMatrixAt(idx, pDummy.matrix);
    });
    for (const m of [baseI, colI, topI, orbI]) {
      m.instanceMatrix.needsUpdate = true;
      m.frustumCulled = false;
      roomGroup.add(m);
    }
  }

  /* هدايا فخمة بأشرطة وفيونكات حول المنصة (InstancedMesh) */
  {
    const giftSpecs = [
      { x: -1.55, z: 1.55, size: 0.36, color: 0xd989aa, ribbon: 0xecd08a, rot: 0.25 },
      { x: -1.85, z: 2.65, size: 0.44, color: 0xa3bfd9, ribbon: 0xf4ede8, rot: -0.18 },
      { x: -1.52, z: 3.15, size: 0.28, color: 0xb79fd4, ribbon: 0xe6c373, rot: 0.4 },
      { x: 1.55, z: 1.55, size: 0.38, color: 0xe5c16c, ribbon: 0xd989aa, rot: -0.3 },
      { x: 1.85, z: 2.65, size: 0.42, color: 0xe2a8be, ribbon: 0xf7eedc, rot: 0.2 },
      { x: 1.55, z: 3.18, size: 0.3, color: 0xa2ccb8, ribbon: 0xf4ede8, rot: -0.35 },
    ];
    const boxMat = new THREE.MeshStandardMaterial({ roughness: 0.55 });
    const ribMat = new THREE.MeshStandardMaterial({ roughness: 0.38, metalness: 0.15 });
    const boxI = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.85, 1), boxMat, giftSpecs.length);
    const lidI = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.16, 1), boxMat, giftSpecs.length);
    const ribI = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), ribMat, giftSpecs.length * 2);
    const bowI = new THREE.InstancedMesh(new THREE.TorusGeometry(0.055, 0.016, 5, 10), ribMat, giftSpecs.length * 2);
    const gDummy = new THREE.Object3D();
    const gCol = new THREE.Color();
    const rCol = new THREE.Color();
    giftSpecs.forEach((gs, i) => {
      const s = gs.size;
      gCol.setHex(gs.color);
      rCol.setHex(gs.ribbon);

      gDummy.position.set(gs.x, s * 0.425, gs.z);
      gDummy.rotation.set(0, gs.rot, 0);
      gDummy.scale.set(s, s, s);
      gDummy.updateMatrix();
      boxI.setMatrixAt(i, gDummy.matrix);
      boxI.setColorAt(i, gCol);

      gDummy.position.set(gs.x, s * 0.88, gs.z);
      gDummy.scale.set(s + 0.04, s, s + 0.04);
      gDummy.updateMatrix();
      lidI.setMatrixAt(i, gDummy.matrix);
      lidI.setColorAt(i, gCol);

      gDummy.position.set(gs.x, s * 0.48, gs.z);
      gDummy.scale.set(s + 0.05, s * 0.96, 0.055);
      gDummy.updateMatrix();
      ribI.setMatrixAt(i * 2, gDummy.matrix);
      ribI.setColorAt(i * 2, rCol);

      gDummy.scale.set(0.055, s * 0.96, s + 0.05);
      gDummy.updateMatrix();
      ribI.setMatrixAt(i * 2 + 1, gDummy.matrix);
      ribI.setColorAt(i * 2 + 1, rCol);

      const cosR = Math.cos(gs.rot);
      const sinR = Math.sin(gs.rot);
      [-0.6, 0.6].forEach((ba, bi) => {
        const lx = Math.sin(ba) * 0.04;
        gDummy.position.set(gs.x + lx * cosR, s * 0.99, gs.z - lx * sinR);
        gDummy.rotation.set(0.45, gs.rot + ba, 0);
        gDummy.scale.set(1, 1, 1);
        gDummy.updateMatrix();
        bowI.setMatrixAt(i * 2 + bi, gDummy.matrix);
        bowI.setColorAt(i * 2 + bi, rCol);
      });

      ROOM_COLLIDERS.push({ x: gs.x, z: gs.z, r: +(s * 0.65 + 0.24).toFixed(2) });
    });
    for (const m of [boxI, lidI, ribI, bowI]) {
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
      m.frustumCulled = false;
      roomGroup.add(m);
    }
  }

  /* ==================== مقاعد الجمهور الأنيقة ==================== */
  {
    /* نسيج قماشي دقيق يضيف واقعية للمقاعد */
    const fabricCanvas = document.createElement('canvas');
    fabricCanvas.width = fabricCanvas.height = 64;
    const fx = fabricCanvas.getContext('2d');
    fx.fillStyle = '#9a9a9a';
    fx.fillRect(0, 0, 64, 64);
    fx.strokeStyle = '#c9c9c9';
    fx.lineWidth = 1;
    for (let i = 0; i < 64; i += 3) {
      fx.beginPath();
      fx.moveTo(i + 0.5, 0);
      fx.lineTo(i + 0.5, 64);
      fx.stroke();
      fx.beginPath();
      fx.moveTo(0, i + 0.5);
      fx.lineTo(64, i + 0.5);
      fx.stroke();
    }
    const fabricTex = new THREE.CanvasTexture(fabricCanvas);
    fabricTex.wrapS = fabricTex.wrapT = THREE.RepeatWrapping;
    fabricTex.repeat.set(2, 2);

    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xd8b45a,
      metalness: 0.55,
      roughness: 0.3,
      emissive: 0x241a00,
      emissiveIntensity: 0.4,
    });
    const cushionMat = new THREE.MeshStandardMaterial({
      color: 0xfff8ef,
      roughness: 0.88,
    });

    const chairSpots = SEAT_SPOTS.filter((s) => !s.throne).map((s) => [s.x, s.z]);

    const dummy = new THREE.Object3D();
    const inst = (geo, mat, count) => {
      const m = new THREE.InstancedMesh(geo, mat, count);
      m.instanceMatrix.setUsage(THREE.StaticDrawUsage);
      roomGroup.add(m);
      return m;
    };

    const legGeo = new THREE.CylinderGeometry(0.026, 0.016, 0.46, 6);
    const seatFrameGeo = new THREE.BoxGeometry(0.46, 0.04, 0.46);
    const cushionGeo = new RoundedBoxGeometry(0.46, 0.09, 0.46, 1, 0.03);
    const postGeo = new THREE.BoxGeometry(0.035, 0.64, 0.035);
    const railGeo = new THREE.BoxGeometry(0.46, 0.035, 0.035);
    const backGeo = new RoundedBoxGeometry(0.42, 0.52, 0.07, 1, 0.025);

    const legs = inst(legGeo, goldMat, chairSpots.length * 4);
    const seatFrames = inst(seatFrameGeo, goldMat, chairSpots.length);
    const cushions = inst(cushionGeo, cushionMat, chairSpots.length);
    const posts = inst(postGeo, goldMat, chairSpots.length * 2);
    const rails = inst(railGeo, goldMat, chairSpots.length * 2);
    const backs = inst(backGeo, cushionMat, chairSpots.length);

    let iLeg = 0;
    let iFrame = 0;
    let iCushion = 0;
    let iPost = 0;
    let iRail = 0;
    let iBack = 0;
    for (const [cx, cz] of chairSpots) {
      for (const [ox, oz] of [[-0.19, -0.19], [0.19, -0.19], [-0.19, 0.19], [0.19, 0.19]]) {
        dummy.position.set(cx + ox, 0.23, cz + oz);
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        legs.setMatrixAt(iLeg++, dummy.matrix);
      }
      dummy.position.set(cx, 0.44, cz);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      seatFrames.setMatrixAt(iFrame++, dummy.matrix);

      dummy.position.set(cx, 0.495, cz);
      dummy.updateMatrix();
      cushions.setMatrixAt(iCushion++, dummy.matrix);

      for (const px of [-0.215, 0.215]) {
        dummy.position.set(cx + px, 0.78, cz - 0.21);
        dummy.updateMatrix();
        posts.setMatrixAt(iPost++, dummy.matrix);
      }
      for (const py of [0.5, 1.06]) {
        dummy.position.set(cx, py, cz - 0.21);
        dummy.updateMatrix();
        rails.setMatrixAt(iRail++, dummy.matrix);
      }
      dummy.position.set(cx, 0.79, cz - 0.175);
      dummy.rotation.set(-0.06, 0, 0);
      dummy.updateMatrix();
      backs.setMatrixAt(iBack++, dummy.matrix);
    }
    for (const m of [legs, seatFrames, cushions, posts, rails, backs]) {
      m.instanceMatrix.needsUpdate = true;
      m.computeBoundingSphere();
    }

    /* كرسي سارة الخاص عند الكعكة، مقابل الجمهور */
    {
      const throne = new THREE.Group();
      throne.position.set(THRONE_SPOT.x, 0, THRONE_SPOT.z);
      throne.rotation.y = THRONE_SPOT.yaw;

      const velvetMat = new THREE.MeshStandardMaterial({
        color: 0xc2185b,
        roughness: 0.75,
      });
      const trimMat = new THREE.MeshStandardMaterial({
        color: 0xe7c26a,
        metalness: 0.65,
        roughness: 0.28,
        emissive: 0x2a1c00,
        emissiveIntensity: 0.4,
      });

      const round = (w, h, d, mat, x, y, z) => {
        const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, 0.03), mat);
        m.position.set(x, y, z);
        throne.add(m);
        return m;
      };

      /* قاعدة وأرجل ذهبية */
      round(1.0, 0.07, 0.96, trimMat, 0, 0.035, 0);
      for (const lx of [-0.38, 0.38]) {
        for (const lz of [-0.36, 0.36]) {
          const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.026, 0.5, 8), trimMat);
          leg.position.set(lx, 0.28, lz);
          throne.add(leg);
        }
      }
      /* المقعد المخملي */
      round(0.82, 0.08, 0.8, trimMat, 0, 0.55, 0);
      round(0.76, 0.13, 0.72, velvetMat, 0, 0.65, 0);
      /* مساند الأيدي */
      for (const ax of [-0.41, 0.41]) {
        round(0.07, 0.07, 0.72, trimMat, ax, 0.9, 0);
        for (const az of [-0.28, 0.28]) {
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.28, 8), trimMat);
          post.position.set(ax, 0.76, az);
          throne.add(post);
        }
      }
      /* ظهر عالٍ فخم */
      round(0.8, 1.25, 0.14, velvetMat, 0, 1.2, -0.34);
      round(0.9, 0.1, 0.18, trimMat, 0, 1.85, -0.34);
      round(0.08, 1.25, 0.18, trimMat, -0.44, 1.2, -0.34);
      round(0.08, 1.25, 0.18, trimMat, 0.44, 1.2, -0.34);
      /* أزرار تنجيد ذهبية */
      for (const [bx, by] of [[0, 1.1], [-0.18, 1.32], [0.18, 1.32], [0, 1.54]]) {
        const button = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 10), trimMat);
        button.position.set(bx, by, -0.262);
        throne.add(button);
      }
      /* تاج صغير فوق الظهر */
      const crown = new THREE.Group();
      crown.position.set(0, 1.98, -0.34);
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.17, 0.1, 12), trimMat);
      crown.add(band);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.14, 8), trimMat);
        spike.position.set(Math.cos(a) * 0.13, 0.11, Math.sin(a) * 0.13);
        crown.add(spike);
      }
      const gem = new THREE.Mesh(
        new THREE.SphereGeometry(0.045, 12, 12),
        new THREE.MeshStandardMaterial({ color: 0xff4d9a, emissive: 0xff2d7a, emissiveIntensity: 0.9, roughness: 0.25 })
      );
      gem.position.set(0, 0.02, 0.15);
      crown.add(gem);
      throne.add(crown);

      roomGroup.add(throne);
    }

    /* ظل ناعم يثبّت المقاعد على الأرض */
    const shadowCanvas = document.createElement('canvas');
    shadowCanvas.width = shadowCanvas.height = 256;
    const sx = shadowCanvas.getContext('2d');
    const sgr = sx.createRadialGradient(128, 128, 30, 128, 128, 128);
    sgr.addColorStop(0, 'rgba(40, 24, 50, 0.30)');
    sgr.addColorStop(0.7, 'rgba(40, 24, 50, 0.13)');
    sgr.addColorStop(1, 'rgba(40, 24, 50, 0)');
    sx.fillStyle = sgr;
    sx.fillRect(0, 0, 256, 256);
    const shadowTex = new THREE.CanvasTexture(shadowCanvas);
    shadowTex.colorSpace = THREE.SRGBColorSpace;
    const shadowMat = new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false });
    for (const side of [-1, 1]) {
      const sh = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 6.4), shadowMat);
      sh.rotation.x = -Math.PI / 2;
      sh.position.set(side * 5.9, 0.008, -5.0);
      roomGroup.add(sh);
    }

    /* ممر فخم بين المقاعد بألوان هادئة */
    const runnerMat = new THREE.MeshStandardMaterial({ color: 0xc88da4, roughness: 0.92 });
    const runner = new THREE.Mesh(new THREE.PlaneGeometry(3.1, 13.4), runnerMat);
    runner.rotation.x = -Math.PI / 2;
    runner.position.set(0, 0.012, -3.3);
    roomGroup.add(runner);
    const runnerEdgeMat = new THREE.MeshStandardMaterial({ color: 0xc8a355, metalness: 0.45, roughness: 0.4 });
    for (const ex of [-1.5, 1.5]) {
      const edge = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 13.4), runnerEdgeMat);
      edge.rotation.x = -Math.PI / 2;
      edge.position.set(ex, 0.013, -3.3);
      roomGroup.add(edge);
    }
  }

  /* قصاصات ملوّنة متطايرة (InstancedMesh لتقليل السحوبات) */
  const confettiGeo = new THREE.PlaneGeometry(0.06, 0.09);
  const confettiMat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  const confettiMesh = new THREE.InstancedMesh(confettiGeo, confettiMat, 40);
  const confettiDummy = new THREE.Object3D();
  const confettiColor = new THREE.Color();
  for (let i = 0; i < 40; i++) {
    const x = (Math.random() - 0.5) * ROOM_SIZE;
    const y = Math.random() * (ROOM_H - 0.5);
    const z = (Math.random() - 0.5) * ROOM_SIZE;
    confettiColor.setHex(balloonColors[i % balloonColors.length]);
    confettiMesh.setColorAt(i, confettiColor);
    confettiDummy.position.set(x, y, z);
    confettiDummy.rotation.set(0, 0, 0);
    confettiDummy.updateMatrix();
    confettiMesh.setMatrixAt(i, confettiDummy.matrix);
    partyConfetti.push({ x, y, z, rz: 0, speed: 0.15 + Math.random() * 0.25, phase: Math.random() * 6 });
  }
  confettiMesh.instanceMatrix.needsUpdate = true;
  if (confettiMesh.instanceColor) confettiMesh.instanceColor.needsUpdate = true;
  confettiMesh.frustumCulled = false;
  roomGroup.add(confettiMesh);
  roomGroup.userData.confettiMesh = confettiMesh;
  roomGroup.userData.confettiDummy = confettiDummy;
}

function updateParty(t, dt) {
  if (balloonInst && ribbonInst) {
    for (let i = 0; i < balloonAnimItems.length; i++) {
      const b = balloonAnimItems[i];
      const by = b.baseY + Math.sin(t * 1.2 + b.phase) * 0.06;
      const sway = Math.sin(t * 0.8 + b.phase) * 0.04;
      balloonDummy.position.set(b.x, by, b.z);
      balloonDummy.rotation.set(0, b.ry, sway);
      balloonDummy.scale.setScalar(b.h);
      balloonDummy.updateMatrix();
      balloonInst.setMatrixAt(i, balloonDummy.matrix);

      balloonDummy.rotation.set(0, 0, sway);
      balloonDummy.scale.set(1, b.ribbonLen, 1);
      balloonDummy.updateMatrix();
      ribbonInst.setMatrixAt(i, balloonDummy.matrix);
    }
    balloonInst.instanceMatrix.needsUpdate = true;
    ribbonInst.instanceMatrix.needsUpdate = true;
  }
  const confettiMesh = roomGroup.userData.confettiMesh;
  const confettiDummy = roomGroup.userData.confettiDummy;
  if (confettiMesh && confettiDummy) {
    for (let i = 0; i < partyConfetti.length; i++) {
      const c = partyConfetti[i];
      c.y -= c.speed * dt;
      c.rz += dt * 1.5;
      if (c.y < 0.05) c.y = 4.2;
      confettiDummy.position.set(c.x, c.y, c.z);
      confettiDummy.rotation.set(Math.sin(t + c.phase) * 0.5, 0, c.rz);
      confettiDummy.updateMatrix();
      confettiMesh.setMatrixAt(i, confettiDummy.matrix);
    }
    confettiMesh.instanceMatrix.needsUpdate = true;
  }
  /* نجوم السقف تتلألأ */
  for (const s of partyStars) {
    const tw = 0.45 + Math.sin(t * 2.4 + s.userData.phase) * 0.35;
    s.material.opacity = Math.max(0.08, tw);
    s.scale.setScalar(s.userData.base * (0.8 + tw * 0.4));
  }
  if (hangingStarsInst) {
    for (let i = 0; i < partyHangingStars.length; i++) {
      const h = partyHangingStars[i];
      hangingStarDummy.position.set(h.x, h.baseY + Math.sin(t * 1.3 + h.phase) * 0.04, h.z);
      hangingStarDummy.rotation.set(0, Math.sin(t * 0.6 + h.phase) * 0.45, 0);
      hangingStarDummy.scale.set(1, 1, 1);
      hangingStarDummy.updateMatrix();
      hangingStarsInst.setMatrixAt(i, hangingStarDummy.matrix);
    }
    hangingStarsInst.instanceMatrix.needsUpdate = true;
  }
}

/* أضواء الحفلة الليلية: تنبض مع الإيقاع وتدور الكشافات */
function setPartyLights(on) {
  for (const d of discoLights) d.light.intensity = on ? 26 : 0;
  for (const s of discoSpots) {
    s.spot.intensity = on ? 55 : 0;
    s.cone.visible = on;
  }
}

function updateDisco(t, dt) {
  if (!inParty) return;
  const beat = Math.pow(Math.max(0, Math.sin(t * 4.4)), 3);
  for (const tile of discoTiles) {
    tile.mat.emissive.setHSL((t * 0.08 + tile.phase * 0.05) % 1, 0.9, 0.32 + beat * 0.22);
    tile.mat.emissiveIntensity = 1.15 + beat * 0.7;
  }
  for (const d of discoLights) {
    d.light.color.setHSL((t * 0.06 + d.offset) % 1, 0.92, 0.6);
    d.light.intensity = 26 + Math.sin(t * 3 + d.offset * 9) * 6 + beat * 8;
  }
  for (const s of discoSpots) {
    const a = t * 0.9 + s.phase;
    s.target.position.set(Math.cos(a) * s.radius, 0, Math.sin(a) * s.radius - 0.5);
    s.spot.intensity = 55 + beat * 35;
    s.spot.color.setHSL((t * 0.06 + s.phase * 0.11) % 1, 0.9, 0.6);
    s.coneMat.color.copy(s.spot.color);
    s.coneMat.opacity = 0.07 + beat * 0.05;
    _discoDir.copy(s.target.position).sub(s.spot.position);
    const dist = Math.max(_discoDir.length(), 0.001);
    _discoDir.normalize();
    s.cone.quaternion.setFromUnitVectors(_discoDown, _discoDir);
    s.cone.scale.set(1, dist / (PARTY_H - 0.8), 1);
  }
  if (discoBall) {
    discoBall.rotation.y += dt * 1.2;
    discoBall.material.emissiveIntensity = 0.3 + beat * 0.3;
  }
  for (const n of neonMats) n.mat.emissiveIntensity = 1.3 + Math.sin(t * 2.6 + n.offset * 12) * 0.35 + beat * 0.35;
  for (const r of speakerRings) {
    r.mat.emissiveIntensity = 0.7 + beat * 1.6;
    const sc = 1 + beat * 0.12;
    r.mesh.scale.set(sc, sc, 1);
  }
}

const enterBtn = document.getElementById('enterBtn');

/* موسيقى الحفلة: تبدأ عند الضغط على زر الدخول بمستوى 20% */
function setMusicMuted(muted) {
  musicMuted = muted;
  if (birthdayMusicGain) {
    birthdayMusicGain.gain.value = muted ? 0 : 0.2;
  } else if (birthdayMusic) {
    birthdayMusic.volume = muted ? 0 : 0.2;
  }
  if (musicBtn) {
    musicBtn.textContent = muted ? '🔇' : '🔊';
    musicBtn.classList.toggle('muted', muted);
    musicBtn.setAttribute('aria-label', muted ? 'تشغيل الموسيقى' : 'كتم الموسيقى');
  }
}

function startBirthdayMusic() {
  if (!birthdayMusic) return;
  try {
    initAudio();
    birthdayMusic.pause();
    birthdayMusic.currentTime = 0;
    if (audioCtx) {
      try {
        if (!birthdayMusicSource) {
          birthdayMusicSource = audioCtx.createMediaElementSource(birthdayMusic);
          birthdayMusicGain = audioCtx.createGain();
          birthdayMusicSource.connect(birthdayMusicGain);
          birthdayMusicGain.connect(audioCtx.destination);
        }
        birthdayMusic.volume = 1;
      } catch {}
    }
    setMusicMuted(musicMuted);
    if (musicBtn) musicBtn.classList.add('show');
    const p = birthdayMusic.play();
    if (p && p.catch) p.catch(() => {});
  } catch {}
}

function stopBirthdayMusic() {
  if (!birthdayMusic) return;
  try {
    birthdayMusic.pause();
    birthdayMusic.currentTime = 0;
  } catch {}
  if (musicBtn) musicBtn.classList.remove('show');
}

if (musicBtn) {
  musicBtn.addEventListener('click', () => {
    setMusicMuted(!musicMuted);
    if (!musicMuted) {
      initAudio();
      if (birthdayMusic && birthdayMusic.paused) {
        const p = birthdayMusic.play();
        if (p && p.catch) p.catch(() => {});
      }
    }
  });
}

enterBtn.addEventListener('click', () => {
  if (state.mode !== 'playing') return;
  if (!insideRoom) {
    insideRoom = true;
    sitting = false;
    seatedSpot = null;
    sitBtn.classList.remove('show', 'standing');
    applyRoomLighting(true);
    startBirthdayMusic();
    player.position.set(ROOM_POS.x, 0, ROOM_POS.z + 5.7);
    player.rotation.y = Math.PI;
    tpYaw = Math.PI;
    height = 0;
    vy = 0;
    player.visible = !firstPerson;
    showToast('مرحباً في حفلة عيد ميلاد سارة 🎂');
    enterBtn.classList.remove('show');
    return;
  }
  if (!inParty) {
    /* من المعرض إلى الحفلة الليلية عبر الباب الخلفي */
    inParty = true;
    sitting = false;
    seatedSpot = null;
    sitBtn.classList.remove('show', 'standing');
    if (player.userData.model) applySitPose(player.userData.model, 0);
    applyRoomLighting(true);
    ambientLight.intensity = 0.3;
    hemiLight.intensity = 0.18;
    dirLight.intensity = 0.25;
    setPartyLights(true);
    startBirthdayMusic();
    vel.set(0, 0, 0);
    vy = 0;
    height = 0;
    onGround = true;
    jumpQueued = 0;
    player.position.set(PARTY_POS.x, 0, PARTY_POS.z - PARTY_HALF_D + 1.4);
    player.rotation.y = 0;
    tpYaw = 0;
    tpPitch = Math.max(tpPitch, 0.3);
    lookPitch = 0;
    player.visible = !firstPerson;
    showToast('مرحباً في الحفلة الليلية 🪩');
    enterBtn.classList.remove('show');
  } else {
    /* الرجوع من الحفلة إلى المعرض */
    inParty = false;
    setPartyLights(false);
    applyRoomLighting(true);
    sitting = false;
    seatedSpot = null;
    sitBtn.classList.remove('show', 'standing');
    if (player.userData.model) applySitPose(player.userData.model, 0);
    vel.set(0, 0, 0);
    vy = 0;
    height = 0;
    onGround = true;
    jumpQueued = 0;
    player.position.set(ROOM_POS.x, 0, ROOM_POS.z + ROOM_HALF_D - 1.0);
    player.rotation.y = Math.PI;
    tpYaw = Math.PI;
    player.visible = !firstPerson;
    showToast('رجعنا للمعرض 🖼️');
    enterBtn.classList.remove('show');
  }
});

/* ==================== الجلوس على الكراسي ==================== */
function nearestSeat() {
  if (!insideRoom || inParty) return null;
  const px = player.position.x - ROOM_POS.x;
  const pz = player.position.z - ROOM_POS.z;
  let best = null;
  let bestD = 1.15;
  for (const s of SEAT_SPOTS) {
    const d = Math.hypot(px - s.x, pz - s.z);
    if (d < bestD) {
      bestD = d;
      best = s;
    }
  }
  return best;
}

function sitOn(seat) {
  if (!seat) return;
  sitting = true;
  seatedSpot = seat;
  vel.set(0, 0, 0);
  height = 0;
  vy = 0;
  onGround = true;
  jumpQueued = 0;
  player.position.set(ROOM_POS.x + seat.x, 0, ROOM_POS.z + seat.z);
  player.rotation.y = seat.yaw;
  tpYaw = seat.yaw;
  tpPitch = Math.max(tpPitch, 0.36);
  lookPitch = 0;
  if (player.userData.model) applySitPose(player.userData.model, seat.throne ? 2 : 1);
  sitBtn.textContent = 'قف 🧍';
  sitBtn.classList.add('show', 'standing');
  beep(660, 0.08, 'sine', 0.06);
  beep(990, 0.1, 'sine', 0.05, 0.08);
  showToast(seat.throne ? 'جلستِ على كرسي عيد الميلاد 👑' : 'جلستِ على الكرسي 🪑', 1800);
}

function standUp() {
  if (!sitting || !seatedSpot) return;
  const seat = seatedSpot;
  sitting = false;
  seatedSpot = null;
  let sx = seat.x;
  let sz = seat.z + 0.72;
  if (seat.throne) {
    /* قف بجانب عرش الكعكة */
    sx = seat.x + 1.25;
    sz = seat.z;
  } else if (Math.abs(seat.x) > 3.4 && seat.z < -2.6) {
    /* الكراسي المجاورة للممر: قف في الممر */
    sx = seat.x - Math.sign(seat.x) * 0.72;
    sz = seat.z;
  }
  player.position.set(ROOM_POS.x + sx, 0, ROOM_POS.z + sz);
  player.rotation.y = seat.yaw;
  if (player.userData.model) applySitPose(player.userData.model, 0);
  vel.set(0, 0, 0);
  height = 0;
  vy = 0;
  onGround = true;
  jumpQueued = 0;
  sitBtn.textContent = 'اجلس 🪑';
  sitBtn.classList.remove('show', 'standing');
  beep(520, 0.08, 'sine', 0.05);
}

sitBtn.addEventListener('click', () => {
  if (state.mode !== 'playing' || !insideRoom || inParty) return;
  if (sitting) standUp();
  else sitOn(nearestSeat());
});

/* ==================== نصوص طائرة ==================== */
function makeBannerSprite(text, color = '#ff6ec0', size = 1.0) {
  const c = document.createElement('canvas');
  c.width = 768;
  c.height = 160;
  const ctx = c.getContext('2d');
  ctx.font = '900 54px "Cairo", "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = color;
  ctx.shadowBlur = 22;
  ctx.fillStyle = color;
  ctx.fillText(text, 384, 80, 720);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: 0.95, depthWrite: false });
  const sp = new THREE.Sprite(mat);
  sp.scale.set(4.8 * size, 1.0 * size, 1);
  return sp;
}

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
  outsideGroup.add(sp);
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

function setupCharacterAnimations(model) {
  const anims = model.userData.animations;
  if (!anims || !anims.length) return null;
  const mixer = new THREE.AnimationMixer(model);
  const byName = (name) => anims.find((a) => a.name.toLowerCase() === name.toLowerCase());
  const idleClip = byName('Idle') || byName('Jasser_Idle') || anims[0];
  const walkClip = byName('Walk') || idleClip;
  const jogClip = byName('Jog') || walkClip;
  const actions = {
    idle: mixer.clipAction(idleClip),
    walk: mixer.clipAction(walkClip),
    jog: mixer.clipAction(jogClip),
  };
  actions.idle.play();
  return {
    mixer,
    actions,
    current: 'idle',
    hips: model.getObjectByName('hips'),
    thighL: model.getObjectByName('thigh.L'),
    thighR: model.getObjectByName('thigh.R'),
    shinL: model.getObjectByName('shin.L'),
    shinR: model.getObjectByName('shin.R'),
  };
}

function setCharacterAnim(animCtrl, targetState, timeScale = 1) {
  if (!animCtrl) return;
  const next = animCtrl.actions[targetState] || animCtrl.actions.idle;
  if (animCtrl.current !== targetState) {
    const prev = animCtrl.actions[animCtrl.current];
    if (prev && prev !== next) prev.fadeOut(0.18);
    next.reset().setEffectiveTimeScale(timeScale).setEffectiveWeight(1).fadeIn(0.18).play();
    animCtrl.current = targetState;
  } else {
    next.setEffectiveTimeScale(timeScale);
  }
}

function applyAnimatedSitBones(animCtrl) {
  if (!animCtrl) return;
  if (animCtrl.thighL) animCtrl.thighL.rotation.set(1.4, 0, 0);
  if (animCtrl.thighR) animCtrl.thighR.rotation.set(1.4, 0, 0);
  if (animCtrl.shinL) animCtrl.shinL.rotation.set(1.4, 0, 0);
  if (animCtrl.shinR) animCtrl.shinR.rotation.set(1.4, 0, 0);
}

function cloneCharacterModel(kind) {
  const src = glbModels[kind];
  if (!src) return kind === 'boy' || kind === 'jasser' ? buildBoy() : buildGirl();
  const model = skeletonClone(src);
  model.userData.baseScale = src.userData.baseScale;
  model.userData.baseY = src.userData.baseY;
  model.userData.animations = src.userData.animations || null;
  model.userData.animCtrl = setupCharacterAnimations(model);
  return model;
}

function applyCharacter(kind) {
  selectedChar = kind;
  for (const child of [...player.children]) {
    if (child !== ring) player.remove(child);
  }
  const model = cloneCharacterModel(kind);
  player.add(model);
  player.userData.parts = model.userData.parts || null;
  player.userData.model = model;
  player.userData.animCtrl = model.userData.animCtrl || null;
  player.userData.rig = model.getObjectByName('legL')
    ? { legL: model.getObjectByName('legL'), legR: model.getObjectByName('legR') }
    : null;
  if (state.mode === 'playing') player.visible = !firstPerson;
  auraKind = kind === 'boy' || kind === 'jasser' ? 'fire' : 'love';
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
  jasser: makePreviewSlot(-1.1, buildBoy()),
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
  const kneeY = y0 + h * 0.225;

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

  /* عظمة ركبة لكل ساق حتى تنثني الأرجل عند الجلوس */
  const kneeL = new THREE.Bone();
  kneeL.name = 'kneeL';
  kneeL.position.set(0, kneeY - hipY, 0);
  legL.add(kneeL);
  const kneeR = new THREE.Bone();
  kneeR.name = 'kneeR';
  kneeR.position.set(0, kneeY - hipY, 0);
  legR.add(kneeR);

  const pos = geo.attributes.position;
  const n = pos.count;
  const skinIndex = new Uint16Array(n * 4);
  const skinWeight = new Float32Array(n * 4);
  const clamp01 = (v) => Math.max(0, Math.min(1, v));
  for (let i = 0; i < n; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const o = i * 4;
    if (y >= hipY) {
      skinIndex[o] = 0;
      skinWeight[o] = 1;
      continue;
    }
    const s = THREE.MathUtils.smoothstep(x, -0.12, 0.12);
    const sideL = s;
    const sideR = 1 - s;
    if (y >= kneeY) {
      /* الفخذ: الحوض ← الفخذ */
      const wt = clamp01((hipY - y) / Math.max(0.001, hipY - kneeY));
      skinIndex[o] = 0;
      skinWeight[o] = 1 - wt;
      skinIndex[o + 1] = 1;
      skinWeight[o + 1] = wt * sideL;
      skinIndex[o + 2] = 2;
      skinWeight[o + 2] = wt * sideR;
    } else {
      /* الساق: الفخذ ← الركبة */
      const wk = clamp01((kneeY - y) / Math.max(0.001, kneeY - y0));
      skinIndex[o] = 1;
      skinWeight[o] = (1 - wk) * sideL;
      skinIndex[o + 1] = 2;
      skinWeight[o + 1] = (1 - wk) * sideR;
      skinIndex[o + 2] = 3;
      skinWeight[o + 2] = wk * sideL;
      skinIndex[o + 3] = 4;
      skinWeight[o + 3] = wk * sideR;
    }
  }
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(skinIndex, 4));
  geo.setAttribute('skinWeight', new THREE.BufferAttribute(skinWeight, 4));

  const skeleton = new THREE.Skeleton([root, legL, legR, kneeL, kneeR]);
  const skinned = new THREE.SkinnedMesh(geo, mesh.material);
  skinned.frustumCulled = false;
  skinned.add(root);
  skinned.bind(skeleton);
  return skinned;
}

/* تحميل شخصيات GLB (كاغومي + جاسر) */
function loadGlbCharacter(url, kind, blocking = true, onDone = null) {
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  loader.load(
    url,
    (gltf) => {
      const model = gltf.scene;

      /* إذا كان المجسم ثابتاً بدون هيكل عظمي، نبني له عظام أرجل */
      let hasSkin = false;
      let srcMesh = null;
      const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy() || 1);
      model.traverse((o) => {
        if (o.isSkinnedMesh) {
          hasSkin = true;
          o.frustumCulled = false;
        }
        if (o.isMesh) {
          if (!srcMesh) srcMesh = o;
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          for (const mat of mats) {
            if (!mat) continue;
            mat.envMapIntensity = 0.95;
            for (const key of ['map', 'normalMap', 'roughnessMap', 'metalnessMap']) {
              if (mat[key]) mat[key].anisotropy = maxAniso;
            }
          }
        }
      });
      if (srcMesh && !hasSkin && !(gltf.animations && gltf.animations.length)) {
        srcMesh.updateMatrix();
        if (!srcMesh.matrix.equals(new THREE.Matrix4())) {
          srcMesh.geometry = srcMesh.geometry.clone();
          srcMesh.geometry.applyMatrix4(srcMesh.matrix);
          srcMesh.position.set(0, 0, 0);
          srcMesh.rotation.set(0, 0, 0);
          srcMesh.scale.set(1, 1, 1);
          srcMesh.updateMatrix();
        }
        const skinned = rigLowerBody(srcMesh);
        srcMesh.parent.add(skinned);
        srcMesh.parent.remove(srcMesh);
      }
      if (gltf.animations && gltf.animations.length) {
        model.userData.animations = gltf.animations;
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
      model.userData.baseY = model.position.y;
      glbModels[kind] = model;

      const slot = previewSlots[kind];
      if (slot) {
        slot.clear();
        const previewClone = cloneCharacterModel(kind);
        if (previewClone.userData.animCtrl) {
          setCharacterAnim(previewClone.userData.animCtrl, 'walk', 0.8);
        }
        slot.userData.animCtrl = previewClone.userData.animCtrl || null;
        slot.add(previewClone);
      }

      if (selectedChar === kind) applyCharacter(kind);
      showToast(kind === 'girl' ? '🏹 شخصية كاغومي جاهزة!' : '🔥 شخصية جاسر جاهزة!', 2500);
      if (blocking) assetDone();
      if (onDone) onDone();
    },
    undefined,
    () => {
      showToast('تعذر تحميل المجسم');
      if (blocking) assetDone();
      if (onDone) onDone();
    }
  );
}

loadGlbCharacter('assets/models/kagome.glb?v=20261210e', 'girl', true);
loadGlbCharacter('assets/models/jasser.glb?v=20261210d', 'jasser', false);

/* ==================== المدخلات ==================== */
const keys = {};
window.addEventListener('keydown', (e) => {
  if (e.target && e.target.tagName === 'INPUT') return;
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
  if (e.key === ' ' && !e.repeat) jumpQueued = 0.15;
  if (e.key.toLowerCase() === 'v' && !e.repeat && state.mode === 'playing') {
    setCameraMode(!firstPerson);
  }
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
  if (sitting || e.clientX > window.innerWidth * 0.5 || joy.active) return;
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
  if (sitting) return;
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

/* ==================== الجسيمات (مجمّعة بدون إضافات/حذف متكرر) ==================== */
const particleGeo = new THREE.SphereGeometry(0.06, 6, 6);
const particlePool = Array.from({ length: 28 }, () => {
  const mesh = new THREE.Mesh(particleGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true }));
  mesh.visible = false;
  scene.add(mesh);
  return { mesh, vel: new THREE.Vector3(), life: 0, maxLife: 0.8 };
});

function spawnParticle(x, y, z, vx, vy, vz, color, life) {
  let slot = particlePool.find((p) => p.life <= 0);
  if (!slot) slot = particlePool[0];
  slot.mesh.position.set(x, y, z);
  slot.mesh.material.color.setHex(color);
  slot.mesh.material.opacity = 1;
  slot.mesh.scale.setScalar(1);
  slot.mesh.visible = true;
  slot.vel.set(vx, vy, vz);
  slot.life = life;
  slot.maxLife = life;
}

function burst(pos, color, n = 12) {
  for (let i = 0; i < n; i++) {
    spawnParticle(
      pos.x,
      pos.y,
      pos.z,
      (Math.random() - 0.5) * 4,
      Math.random() * 3 + 1,
      (Math.random() - 0.5) * 4,
      color,
      0.8
    );
  }
}

function dustBurst() {
  for (let i = 0; i < 8; i++) {
    spawnParticle(
      player.position.x + (Math.random() - 0.5) * 0.6,
      0.06,
      player.position.z + (Math.random() - 0.5) * 0.6,
      (Math.random() - 0.5) * 3,
      Math.random() * 1.5,
      (Math.random() - 0.5) * 3,
      0x9a7dff,
      0.5
    );
  }
}

function updateParticles(dt) {
  for (let i = 0; i < particlePool.length; i++) {
    const p = particlePool[i];
    if (p.life <= 0) continue;
    p.life -= dt;
    if (p.life <= 0) {
      p.life = 0;
      p.mesh.visible = false;
      continue;
    }
    p.mesh.position.addScaledVector(p.vel, dt);
    p.vel.y -= 9 * dt;
    const ratio = Math.max(0.001, p.life / p.maxLife);
    p.mesh.material.opacity = ratio;
    p.mesh.scale.setScalar(ratio);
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

/* ==================== الفيزياء والمتغيرات ==================== */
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

function applySitPose(model, sit) {
  const animCtrl = model.userData.animCtrl;
  const rig = model.userData.rig;
  const parts = model.userData.parts;
  const baseY = model.userData.baseY || 0;
  if (animCtrl) {
    if (sit) {
      setCharacterAnim(animCtrl, 'idle', 1);
      applyAnimatedSitBones(animCtrl);
    }
  } else if (rig) {
    rig.legL.rotation.x = sit ? -1.22 : 0;
    rig.legR.rotation.x = sit ? -1.22 : 0;
    if (rig.kneeL) rig.kneeL.rotation.x = sit ? 1.22 : 0;
    if (rig.kneeR) rig.kneeR.rotation.x = sit ? 1.22 : 0;
  } else if (parts) {
    parts.legL.rotation.x = sit ? -1.15 : 0;
    parts.legR.rotation.x = sit ? -1.15 : 0;
  }
  if (!sit) {
    model.position.y = baseY;
    return;
  }
  const hipLocal = animCtrl && animCtrl.hips
    ? animCtrl.hips.position.y
    : rig
      ? rig.root
        ? rig.root.position.y
        : rig.legL.position.y
      : parts
        ? parts.legL.position.y
        : 0.5;
  const hipWorld = baseY + hipLocal * model.scale.y;
  const seatTop = sit === 2 ? THRONE_TOP_Y : SEAT_TOP_Y;
  model.position.y = baseY - Math.max(0, hipWorld - seatTop);
}

function addRemote(p) {
  if (!p || p.id === (network && network.id) || remotes.has(p.id)) return;
  const group = new THREE.Group();
  const kind = p.kind === 'jasser' ? 'jasser' : p.kind === 'boy' ? 'boy' : 'girl';
  const model = cloneCharacterModel(kind);
  if (model.userData.baseY === undefined) model.userData.baseY = model.position.y;
  if (model.userData.rig === undefined) {
    const legL = model.getObjectByName('legL');
    const legR = model.getObjectByName('legR');
    model.userData.rig = legL && legR
      ? { root: model.getObjectByName('rigRoot'), legL, legR, kneeL: model.getObjectByName('kneeL'), kneeR: model.getObjectByName('kneeR') }
      : null;
  }
  group.add(model);
  const label = makeNameSprite(p.name || `لاعب ${p.id}`);
  label.position.y = 2.1;
  group.add(label);
  group.position.set(p.x || 0, p.y || 0, p.z || 0);
  scene.add(group);
  const r = {
    group,
    model,
    animCtrl: model.userData.animCtrl || null,
    target: new THREE.Vector3(p.x || 0, p.y || 0, p.z || 0),
    rot: p.rot || 0,
    sit: 0,
    phase: Math.random() * 6,
    lastSeen: performance.now(),
  };
  remotes.set(p.id, r);
  const sit = p.sit === 2 ? 2 : p.sit === 1 ? 1 : 0;
  if (sit) {
    r.sit = sit;
    applySitPose(model, sit);
  }
}

function updateRemote(p) {
  if (!network || p.id === network.id) return;
  if (!remotes.has(p.id)) addRemote(p);
  const r = remotes.get(p.id);
  if (!r) return;
  r.target.set(p.x, p.y || 0, p.z);
  r.rot = p.rot;
  const sit = p.sit === 2 ? 2 : p.sit === 1 ? 1 : 0;
  if (r.sit !== sit) {
    r.sit = sit;
    applySitPose(r.model, sit);
  }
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

/* ==================== تبديل المنظور (الأول / الثالث) ==================== */
function setCameraMode(isFirst, announce = true) {
  firstPerson = isFirst;
  if (!firstPerson) {
    tpYaw = player.rotation.y;
  }
  if (state.mode === 'playing') {
    player.visible = !firstPerson;
  }
  if (viewBtn) {
    viewBtn.textContent = firstPerson ? '👁️' : '🎥';
    viewBtn.classList.toggle('active', !firstPerson);
    viewBtn.setAttribute('aria-label', firstPerson ? 'التبديل إلى منظور الشخص الثالث' : 'التبديل إلى منظور الشخص الأول');
    viewBtn.title = firstPerson ? 'التبديل إلى منظور الشخص الثالث (V)' : 'التبديل إلى منظور الشخص الأول (V)';
  }
  if (announce) {
    showToast(firstPerson ? '👁️ منظور الشخص الأول' : '🎥 منظور الشخص الثالث', 1500);
  }
}

setCameraMode(false, false);

if (viewBtn) {
  viewBtn.addEventListener('click', () => {
    setCameraMode(!firstPerson);
    initAudio();
    beep(firstPerson ? 560 : 720, 0.06, 'triangle', 0.05);
  });
}

/* النظر باللمس (الأول) وتدوير الكاميرا (الثالث) */
let lookPitch = 0;
let lookPointer = null;
let lookX = 0;
let lookY = 0;
canvas.addEventListener('pointerdown', (e) => {
  if (state.mode !== 'playing') return;
  if (e.clientX < window.innerWidth * 0.5) return;
  lookPointer = e.pointerId;
  lookX = e.clientX;
  lookY = e.clientY;
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove', (e) => {
  if (state.mode !== 'playing' || e.pointerId !== lookPointer) return;
  const dx = e.clientX - lookX;
  const dy = e.clientY - lookY;
  lookX = e.clientX;
  lookY = e.clientY;
  if (firstPerson) {
    player.rotation.y -= dx * 0.005;
    lookPitch = THREE.MathUtils.clamp(lookPitch - dy * 0.004, -0.6, 0.6);
  } else {
    tpYaw -= dx * 0.006;
    tpPitch = THREE.MathUtils.clamp(tpPitch + dy * 0.004, 0.08, 0.85);
  }
});
const endLook = (e) => {
  if (e.pointerId === lookPointer) lookPointer = null;
};
canvas.addEventListener('pointerup', endLook);
canvas.addEventListener('pointercancel', endLook);
canvas.addEventListener(
  'wheel',
  (e) => {
    if (firstPerson || state.mode !== 'playing') return;
    tpDist = THREE.MathUtils.clamp(tpDist + Math.sign(e.deltaY) * 0.45, 3.2, 9.5);
  },
  { passive: true }
);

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
  player.rotation.y = Math.PI; /* يواجه الباب مباشرة */
  tpYaw = Math.PI;
  tpPitch = 0.34;
  lookPitch = 0;
  player.scale.set(1, 1, 1);
  player.visible = !firstPerson;
  if (player.userData.model) applySitPose(player.userData.model, 0);
  applyRoomLighting(false);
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
  sitting = false;
  seatedSpot = null;
  sitBtn.classList.remove('show', 'standing');
  stopBirthdayMusic();
  updateHUD();
}

async function lockLandscape() {
  if (screen.orientation && screen.orientation.lock) {
    try {
      await screen.orientation.lock('landscape');
    } catch {}
  }
}

function enterLandscapeFullscreen() {
  const el = document.documentElement;
  if (el.requestFullscreen && !document.fullscreenElement) {
    return el.requestFullscreen().then(lockLandscape).catch(lockLandscape);
  }
  return lockLandscape();
}

function beginPlay() {
  initAudio();
  if (window.matchMedia('(pointer: coarse)').matches) {
    enterLandscapeFullscreen();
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
  enterLandscapeFullscreen();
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
  /* إزالة التكرار (مثلاً عند فتح رابط النفق العام نفسه) */
  const seen = new Set();
  servers = servers.filter((s) => {
    const key = String(s.url || '').replace(/\/ws\/?$/, '').toLowerCase();
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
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

/* متجهات مؤقتة لإزالة التخصيصات المتكررة داخل حلقة الرندر */
const _moveTarget = new THREE.Vector3();
const _moveRight = new THREE.Vector3();
const _doorTarget = new THREE.Vector3();
const _eyeVec = new THREE.Vector3();
const _camTarget = new THREE.Vector3();
const _tmpPos = new THREE.Vector3();

function updateSara(dt, t) {
  /* أثناء الجلوس: لا حركة ولا قفز، والكاميرا فقط تدور بالنظر */
  if (sitting) {
    vel.set(0, 0, 0);
    height = 0;
    vy = 0;
    onGround = true;
    jumpQueued = 0;
    player.position.y = 0;
    const animCtrl = player.userData.animCtrl;
    if (animCtrl) {
      setCharacterAnim(animCtrl, 'idle', 1);
      animCtrl.mixer.update(dt);
      applyAnimatedSitBones(animCtrl);
    }
    return;
  }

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

  const moveYaw = firstPerson ? player.rotation.y : tpYaw;
  const fwd = -z;
  _moveTarget.set(Math.sin(moveYaw), 0, Math.cos(moveYaw)).multiplyScalar(SPEED * fwd);
  _moveRight.set(-Math.cos(moveYaw), 0, Math.sin(moveYaw));
  _moveTarget.addScaledVector(_moveRight, x * SPEED);
  const k = Math.min(1, dt * 12);
  vel.x += (_moveTarget.x - vel.x) * k;
  vel.z += (_moveTarget.z - vel.z) * k;

  player.position.x += vel.x * dt;
  player.position.z += vel.z * dt;

  const d = Math.hypot(player.position.x, player.position.z);
  if (insideRoom) {
    /* جدران الغرفة تصد اللاعب */
    const limX = ROOM_HALF_W - 0.4;
    const limZ = ROOM_HALF_D - 0.4;
    player.position.x = THREE.MathUtils.clamp(player.position.x, ROOM_POS.x - limX, ROOM_POS.x + limX);
    player.position.z = THREE.MathUtils.clamp(player.position.z, ROOM_POS.z - limZ, ROOM_POS.z + limZ);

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

    /* كتل المقاعد مصمتة حتى ما تمرّش بين الكراسي */
    for (const b of SEAT_BLOCKS) {
      const px = player.position.x - ROOM_POS.x;
      const pz = player.position.z - ROOM_POS.z;
      if (px > b.x0 && px < b.x1 && pz > b.z0 && pz < b.z1) {
        const dl = px - b.x0;
        const dr = b.x1 - px;
        const db = pz - b.z0;
        const df = b.z1 - pz;
        const min = Math.min(dl, dr, db, df);
        if (min === dl) player.position.x = ROOM_POS.x + b.x0;
        else if (min === dr) player.position.x = ROOM_POS.x + b.x1;
        else if (min === db) player.position.z = ROOM_POS.z + b.z0;
        else player.position.z = ROOM_POS.z + b.z1;
      }
    }

    /* كرسي الكعكة مصمت أيضاً */
    const thx = ROOM_POS.x + THRONE_SPOT.x;
    const thz = ROOM_POS.z + THRONE_SPOT.z;
    const thw = 0.52;
    const thd = 0.55;
    const tdx = player.position.x - thx;
    const tdz = player.position.z - thz;
    if (Math.abs(tdx) < thw && Math.abs(tdz) < thd) {
      const pushX = thw - Math.abs(tdx);
      const pushZ = thd - Math.abs(tdz);
      if (pushX < pushZ) player.position.x = thx + Math.sign(tdx || 1) * thw;
      else player.position.z = thz + Math.sign(tdz || 1) * thd;
    }

    /* مجسمات الزينة الأرضية (البالونات، الفوانيس، الهدايا، وأعمدة الزوايا) مصمتة */
    for (const col of ROOM_COLLIDERS) {
      const cx = ROOM_POS.x + col.x;
      const cz = ROOM_POS.z + col.z;
      const cdx = player.position.x - cx;
      const cdz = player.position.z - cz;
      const distSq = cdx * cdx + cdz * cdz;
      if (distSq < col.r * col.r) {
        const dist = Math.sqrt(distSq) || 0.001;
        const nx = distSq > 1e-6 ? cdx / dist : 0;
        const nz = distSq > 1e-6 ? cdz / dist : 1;
        player.position.x = cx + nx * col.r;
        player.position.z = cz + nz * col.r;
      }
    }

    player.position.x = THREE.MathUtils.clamp(player.position.x, ROOM_POS.x - limX, ROOM_POS.x + limX);
    player.position.z = THREE.MathUtils.clamp(player.position.z, ROOM_POS.z - limZ, ROOM_POS.z + limZ);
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

  const speedSq = vel.x * vel.x + vel.z * vel.z;
  const speed = Math.sqrt(speedSq);
  const bob =
    onGround && speed > 0.5 && !player.userData.animCtrl
      ? Math.abs(Math.sin(t * 12)) * 0.1 * Math.min(1, speed / SPEED)
      : 0;
  player.position.y = height + bob;

  /* أنيميشن الأطراف / AnimationMixer */
  const animCtrl = player.userData.animCtrl;
  const parts = player.userData.parts;
  let giggleFactor = 0;

  if (animCtrl) {
    const model = player.userData.model;
    const bs = (model && model.userData.baseScale) || 1;
    if (model) {
      model.scale.setScalar(bs);
      model.rotation.z = 0;
      model.rotation.x = !onGround ? -0.1 : 0;
    }
    if (!onGround) {
      setCharacterAnim(animCtrl, 'jog', 0.45);
    } else if (speed > SPEED * 0.65) {
      setCharacterAnim(animCtrl, 'jog', Math.max(0.8, (speed / SPEED) * 1.05));
    } else if (speed > 0.6) {
      setCharacterAnim(animCtrl, 'walk', Math.max(0.75, speed / 3.5));
    } else {
      setCharacterAnim(animCtrl, 'idle', 1);
    }
    animCtrl.mixer.update(dt);
  } else if (parts) {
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
        burst(_tmpPos.set(player.position.x, 1.3, player.position.z), 0xff6ec0, 8);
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

function updateBugs(dt, t) {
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

    b.position.y = 0.7 + Math.sin(t * 6 + u.speed * 3) * 0.12;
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
        burst(_tmpPos.set(player.position.x, 1, player.position.z), 0xff3b5c, 16);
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
  camOffset.set(0, portrait ? 4.4 : 3.4, portrait ? 6.8 : 5.5);
  menuCamOffset.set(0, portrait ? 4.2 : 3.2, portrait ? 6 : 4.8);
  tpDist = portrait ? 6.8 : 5.5;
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

  if (!insideRoom) {
    for (let i = 0; i < floaters.length; i++) {
      const f = floaters[i];
      f.position.y = f.userData.baseY + Math.sin(t * f.userData.speed + f.userData.phase) * 0.4;
    }

    for (let i = 0; i < crystals.length; i++) {
      const c = crystals[i];
      if (c.userData.collected) continue;
      c.rotation.y += dt * 1.2;
      c.children[0].rotation.x += dt * 0.8;
      c.position.y = c.userData.baseY + Math.sin(t * 2 + c.userData.phase) * 0.2;
    }
  }

  if (state.mode === 'playing') {
    state.time += dt;
    updateSara(dt, t);
    updateBugs(dt, t);
    checkCollisions();
    updateAura(t);

    /* باب المعرض */
    if (insideRoom) _doorTarget.set(ROOM_POS.x, 0, ROOM_POS.z + ROOM_HALF_D - 0.2);
    else _doorTarget.copy(outerDoor.position);
    const doorDist = Math.hypot(player.position.x - _doorTarget.x, player.position.z - _doorTarget.z);
    enterBtn.classList.toggle('show', !insideRoom && doorDist < ENTER_RADIUS);
    enterBtn.textContent = 'دخول 🚪';

    /* زر الجلوس: يظهر قرب أي كرسي أو أثناء الجلوس */
    if (insideRoom) {
      sitBtn.classList.toggle('show', sitting || !!nearestSeat());
    } else {
      sitBtn.classList.remove('show', 'standing');
    }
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
        sit: sitting ? (seatedSpot && seatedSpot.throne ? 2 : 1) : 0,
      });
    }

    if (state.invuln > 0) {
      state.invuln -= dt;
      player.visible = !firstPerson && Math.floor(t * 14) % 2 === 0;
      if (state.invuln <= 0) player.visible = !firstPerson;
    }
  } else if (state.mode === 'menu') {
    for (const slot of Object.values(previewSlots)) {
      if (!slot.visible) continue;
      slot.rotation.y += dt * 0.5;
      if (slot.userData.animCtrl) {
        slot.userData.animCtrl.mixer.update(dt);
      } else {
        const l = slot.getObjectByName('legL');
        const r = slot.getObjectByName('legR');
        if (l) {
          const ph = t * 5;
          l.rotation.x = Math.sin(ph) * 0.4;
          r.rotation.x = -Math.sin(ph) * 0.4;
        }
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
    const moveDistSq = r.group.position.distanceToSquared(r.target);
    r.group.position.lerp(r.target, 1 - Math.pow(0.001, dt));
    r.group.rotation.y += ((((r.rot - r.group.rotation.y) % (Math.PI * 2)) + Math.PI * 3) % (Math.PI * 2) - Math.PI) * Math.min(1, dt * 8);
    if (r.animCtrl) {
      if (r.sit) {
        setCharacterAnim(r.animCtrl, 'idle', 1);
      } else if (moveDistSq > 0.04) {
        setCharacterAnim(r.animCtrl, 'jog', 1);
      } else if (moveDistSq > 0.0005) {
        setCharacterAnim(r.animCtrl, 'walk', 1);
      } else {
        setCharacterAnim(r.animCtrl, 'idle', 1);
      }
      r.animCtrl.mixer.update(dt);
      if (r.sit) applyAnimatedSitBones(r.animCtrl);
    } else if (r.sit && r.model) {
      /* تمايل لطيف للأرجل أثناء الجلوس */
      const ph = t * 2.1 + r.phase;
      const swing = Math.sin(ph) * 0.05;
      const rig = r.model.userData.rig;
      const parts = r.model.userData.parts;
      if (rig) {
        rig.legL.rotation.x = -1.22 + swing;
        rig.legR.rotation.x = -1.22 - swing;
        if (rig.kneeL) rig.kneeL.rotation.x = 1.22 - swing * 0.5;
        if (rig.kneeR) rig.kneeR.rotation.x = 1.22 + swing * 0.5;
      } else if (parts) {
        parts.legL.rotation.x = -1.15 + swing;
        parts.legR.rotation.x = -1.15 - swing;
      }
    }
  }

  /* الغرفة ما تترندرش إلا وأنت داخلها، والعالم الخارجي يُخفى داخل الغرفة لتخفيف الحمل */
  roomGroup.visible = insideRoom;
  outsideGroup.visible = !insideRoom;

  player.userData.ring.scale.setScalar(1 + Math.sin(t * 4) * 0.08);
  player.userData.ring.rotation.z += dt * 2;

  /* ظل ناعم يتبع اللاعب */
  playerShadow.position.set(player.position.x, 0.01, player.position.z);
  playerShadow.scale.setScalar(Math.max(0.45, 1 - height * 0.3));
  if (!insideRoom) {
    skyDome.position.set(player.position.x, 0, player.position.z);
    dust.position.set(player.position.x, 0, player.position.z);
    dust.rotation.y += dt * 0.02;
  }

  updateParticles(dt);
  if (insideRoom) updateParty(t, dt);
  if (bubbles.length) updateBubbles(dt);

  if (firstPerson && state.mode === 'playing') {
    const cp = Math.cos(lookPitch);
    const fx = Math.sin(player.rotation.y) * cp;
    const fz = Math.cos(player.rotation.y) * cp;
    const fy = Math.sin(lookPitch);
    const eyeH = sitting ? (seatedSpot && seatedSpot.throne ? 1.2 : 1.05) : 1.42;
    _eyeVec.set(player.position.x, player.position.y + eyeH, player.position.z);
    camera.position.lerp(_eyeVec, 1 - Math.pow(0.0005, dt));
    camera.lookAt(player.position.x + fx * 4, player.position.y + eyeH + fy * 4, player.position.z + fz * 4);
  } else if (state.mode === 'playing') {
    /* منظور الشخص الثالث: كاميرا مدارية خلف الشخصية مع احترام جدران النفق والغرفة */
    const inTunnel =
      !insideRoom &&
      player.position.z > -6.2 &&
      player.position.z < 14.2 &&
      Math.abs(player.position.x) < 2.8;
    let d = tpDist;
    if (inTunnel) d = Math.min(d, 3.2);
    else if (insideRoom) d = Math.min(d, sitting ? 3.2 : 4.2);

    const cp = Math.cos(tpPitch);
    const horiz = cp * d;
    let cx = player.position.x - Math.sin(tpYaw) * horiz;
    let cz = player.position.z - Math.cos(tpYaw) * horiz;
    let cy = player.position.y + 1.2 + Math.sin(tpPitch) * d;

    if (inTunnel) {
      cx = THREE.MathUtils.clamp(cx, -2.2, 2.2);
      cz = THREE.MathUtils.clamp(cz, -5.5, 13.5);
      cy = THREE.MathUtils.clamp(cy, 0.7, 2.85);
    } else if (insideRoom) {
      cx = THREE.MathUtils.clamp(cx, ROOM_POS.x - ROOM_HALF_W + 0.5, ROOM_POS.x + ROOM_HALF_W - 0.5);
      cz = THREE.MathUtils.clamp(cz, ROOM_POS.z - ROOM_HALF_D + 0.5, ROOM_POS.z + ROOM_HALF_D - 0.5);
      cy = THREE.MathUtils.clamp(cy, 0.65, ROOM_H - 0.45);
    } else {
      cy = Math.max(0.7, cy);
    }

    _camTarget.set(cx, cy, cz);
    camera.position.lerp(_camTarget, 1 - Math.pow(0.001, dt));
    camera.lookAt(player.position.x, player.position.y + 1.15, player.position.z);
  } else {
    _camTarget.set(player.position.x, menuCamOffset.y + height * 0.35, player.position.z + menuCamOffset.z);
    camera.position.lerp(_camTarget, 1 - Math.pow(0.0015, dt));
    camera.lookAt(player.position.x, 1.2 + height * 0.5, player.position.z);
  }

  renderer.render(scene, camera);
}

updateCameraFraming();
updateHUD();
animate();
