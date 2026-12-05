import * as THREE from 'three';

/* ================= أدوات مشتركة ================= */
const M = (color, opts = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.75, ...opts });

const box = (w, h, d, m, x = 0, y = 0, z = 0) => {
  const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  b.position.set(x, y, z);
  return b;
};

function pixelTexture(draw) {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  draw(c.getContext('2d'));
  const tex = new THREE.CanvasTexture(c);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/* ================= البنت ================= */
export function buildGirl() {
  const g = new THREE.Group();
  const SKIN = M(0xffdcc2);
  const HAIR = M(0xffa8d5);
  const HAIR_DARK = M(0xe57ab8);
  const DRESS = M(0xa78bfa);
  const DRESS_DARK = M(0x8b6ae8);
  const CYAN = M(0x5ee7ff, { roughness: 0.6 });
  const WHITE = M(0xffffff, { roughness: 0.8 });
  const SHOES = M(0x4a3b73, { roughness: 0.8 });

  /* الأرجل */
  const legL = new THREE.Group();
  legL.position.set(0.08, 0.5, 0);
  legL.add(box(0.11, 0.38, 0.11, WHITE, 0, -0.19, 0));
  legL.add(box(0.13, 0.08, 0.16, SHOES, 0, -0.42, 0.02));

  const legR = new THREE.Group();
  legR.position.set(-0.08, 0.5, 0);
  legR.add(box(0.11, 0.38, 0.11, WHITE, 0, -0.19, 0));
  legR.add(box(0.13, 0.08, 0.16, SHOES, 0, -0.42, 0.02));
  g.add(legL, legR);

  /* الثوب */
  g.add(box(0.32, 0.34, 0.18, DRESS, 0, 0.67, 0));
  g.add(box(0.3, 0.06, 0.19, CYAN, 0, 0.6, 0));
  g.add(box(0.42, 0.14, 0.24, DRESS_DARK, 0, 0.5, 0));
  g.add(box(0.46, 0.05, 0.26, CYAN, 0, 0.44, 0));

  /* الذراعين */
  const armL = new THREE.Group();
  armL.position.set(0.21, 0.82, 0);
  armL.add(box(0.11, 0.1, 0.13, DRESS, -0.01, -0.02, 0));
  armL.add(box(0.07, 0.26, 0.07, SKIN, 0, -0.2, 0));

  const armR = new THREE.Group();
  armR.position.set(-0.21, 0.82, 0);
  armR.add(box(0.11, 0.1, 0.13, DRESS, 0.01, -0.02, 0));
  armR.add(box(0.07, 0.26, 0.07, SKIN, 0, -0.2, 0));
  g.add(armL, armR);

  /* الرأس */
  const head = new THREE.Group();
  head.position.set(0, 0.86, 0);

  const faceMat = new THREE.MeshStandardMaterial({
    map: pixelTexture((x) => {
      x.fillStyle = '#ffdcc2';
      x.fillRect(0, 0, 64, 64);
      x.fillStyle = '#2a1f3d';
      x.fillRect(13, 24, 12, 14);
      x.fillRect(39, 24, 12, 14);
      x.fillStyle = '#ffffff';
      x.fillRect(16, 27, 5, 5);
      x.fillRect(42, 27, 5, 5);
      x.fillStyle = '#b388ff';
      x.fillRect(20, 33, 3, 3);
      x.fillRect(46, 33, 3, 3);
      x.fillStyle = 'rgba(255, 110, 160, 0.55)';
      x.fillRect(5, 42, 11, 6);
      x.fillRect(48, 42, 11, 6);
      x.fillStyle = '#a34b6b';
      x.fillRect(27, 44, 10, 3);
      x.fillStyle = '#ff9ec8';
      x.fillRect(29, 47, 6, 2);
    }),
    roughness: 0.7,
  });

  const headMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.5, 0.5, 0.5),
    [SKIN, SKIN, SKIN, SKIN, faceMat, SKIN]
  );
  headMesh.position.y = 0.3;
  head.add(headMesh);

  /* الشعر */
  head.add(box(0.56, 0.16, 0.56, HAIR, 0, 0.6, 0));
  head.add(box(0.56, 0.44, 0.14, HAIR, 0, 0.38, -0.26));
  head.add(box(0.46, 0.55, 0.1, HAIR_DARK, 0, 0.13, -0.3));
  head.add(box(0.08, 0.5, 0.5, HAIR, 0.29, 0.32, -0.02));
  head.add(box(0.08, 0.5, 0.5, HAIR, -0.29, 0.32, -0.02));
  head.add(box(0.12, 0.2, 0.05, HAIR, 0.15, 0.42, 0.27));
  head.add(box(0.1, 0.14, 0.05, HAIR, -0.13, 0.44, 0.27));

  /* القوسة */
  const bowL = box(0.11, 0.08, 0.04, CYAN, 0.13, 0.62, 0.22);
  bowL.rotation.z = 0.5;
  const bowR = box(0.11, 0.08, 0.04, CYAN, 0.23, 0.62, 0.22);
  bowR.rotation.z = -0.5;
  head.add(bowL, bowR, box(0.05, 0.05, 0.05, WHITE, 0.18, 0.62, 0.22));

  g.add(head);
  g.userData.parts = { head, armL, armR, legL, legR, headMesh };
  return g;
}

/* ================= الولد (التصميم الأول) ================= */
export function buildBoy() {
  const g = new THREE.Group();
  const SKIN = M(0xffdcc2);
  const HAIR = M(0x8d5a3b);
  const HAIR_DARK = M(0x6e452c);
  const HOODIE = M(0x44d9e8);
  const HOODIE_DARK = M(0x2bb8c9);
  const SHORTS = M(0x3a3f6b);
  const WHITE = M(0xffffff);
  const SNEAKERS = M(0xf2f2ff);
  const STAR = M(0xffe066);

  /* الأرجل */
  const legL = new THREE.Group();
  legL.position.set(0.08, 0.5, 0);
  legL.add(box(0.11, 0.36, 0.11, SKIN, 0, -0.18, 0));
  legL.add(box(0.11, 0.06, 0.11, WHITE, 0, -0.39, 0));
  legL.add(box(0.13, 0.08, 0.17, SNEAKERS, 0, -0.44, 0.02));

  const legR = new THREE.Group();
  legR.position.set(-0.08, 0.5, 0);
  legR.add(box(0.11, 0.36, 0.11, SKIN, 0, -0.18, 0));
  legR.add(box(0.11, 0.06, 0.11, WHITE, 0, -0.39, 0));
  legR.add(box(0.13, 0.08, 0.17, SNEAKERS, 0, -0.44, 0.02));
  g.add(legL, legR);

  /* الشورت */
  g.add(box(0.3, 0.16, 0.18, SHORTS, 0, 0.55, 0));

  /* الهودي */
  g.add(box(0.34, 0.3, 0.2, HOODIE, 0, 0.72, 0));
  g.add(box(0.2, 0.1, 0.03, HOODIE_DARK, 0, 0.62, 0.1));
  g.add(box(0.36, 0.06, 0.21, HOODIE_DARK, 0, 0.56, 0));
  g.add(box(0.26, 0.1, 0.14, HOODIE_DARK, 0, 0.84, -0.1));
  g.add(box(0.02, 0.12, 0.02, WHITE, 0.05, 0.75, 0.1));
  g.add(box(0.02, 0.12, 0.02, WHITE, -0.05, 0.75, 0.1));

  const pin = box(0.05, 0.05, 0.02, STAR, -0.1, 0.72, 0.1);
  pin.rotation.z = Math.PI / 4;
  g.add(pin);

  /* الذراعين */
  const armL = new THREE.Group();
  armL.position.set(0.22, 0.82, 0);
  armL.add(box(0.11, 0.1, 0.13, HOODIE, -0.01, -0.02, 0));
  armL.add(box(0.07, 0.24, 0.07, SKIN, 0, -0.19, 0));

  const armR = new THREE.Group();
  armR.position.set(-0.22, 0.82, 0);
  armR.add(box(0.11, 0.1, 0.13, HOODIE, 0.01, -0.02, 0));
  armR.add(box(0.07, 0.24, 0.07, SKIN, 0, -0.19, 0));
  g.add(armL, armR);

  /* الرأس */
  const head = new THREE.Group();
  head.position.set(0, 0.88, 0);

  const faceMat = new THREE.MeshStandardMaterial({
    map: pixelTexture((x) => {
      x.fillStyle = '#ffdcc2';
      x.fillRect(0, 0, 64, 64);
      /* الحواجب */
      x.fillStyle = '#7a5136';
      x.fillRect(12, 16, 14, 2);
      x.fillRect(38, 16, 14, 2);
      /* العيون */
      x.fillStyle = '#2a1f3d';
      x.fillRect(13, 22, 12, 14);
      x.fillRect(39, 22, 12, 14);
      x.fillStyle = '#ffffff';
      x.fillRect(16, 25, 5, 5);
      x.fillRect(42, 25, 5, 5);
      x.fillStyle = '#2b7bff';
      x.fillRect(20, 31, 3, 3);
      x.fillRect(46, 31, 3, 3);
      /* النمشات */
      x.fillStyle = '#d98d6b';
      x.fillRect(6, 38, 2, 2);
      x.fillRect(10, 41, 2, 2);
      x.fillRect(14, 38, 2, 2);
      x.fillRect(48, 38, 2, 2);
      x.fillRect(52, 41, 2, 2);
      x.fillRect(56, 38, 2, 2);
      /* اللاصق */
      x.fillStyle = '#ffe3b8';
      x.fillRect(46, 46, 10, 5);
      x.fillStyle = '#e3b98a';
      x.fillRect(48, 47, 2, 3);
      x.fillRect(52, 47, 2, 3);
      /* الخدود */
      x.fillStyle = 'rgba(255, 110, 160, 0.45)';
      x.fillRect(4, 44, 10, 5);
      x.fillRect(50, 44, 10, 5);
      /* الفم */
      x.fillStyle = '#a34b6b';
      x.fillRect(27, 44, 10, 5);
      x.fillStyle = '#ffffff';
      x.fillRect(29, 44, 6, 2);
      x.fillStyle = '#ff9ec8';
      x.fillRect(30, 47, 4, 1);
    }),
    roughness: 0.7,
  });

  const headMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.5, 0.5, 0.5),
    [SKIN, SKIN, SKIN, SKIN, faceMat, SKIN]
  );
  headMesh.position.y = 0.3;
  head.add(headMesh);

  /* الشعر */
  head.add(box(0.56, 0.16, 0.56, HAIR, 0, 0.6, 0));
  head.add(box(0.56, 0.36, 0.12, HAIR, 0, 0.44, -0.25));
  head.add(box(0.08, 0.42, 0.5, HAIR, 0.28, 0.4, -0.03));
  head.add(box(0.08, 0.42, 0.5, HAIR, -0.28, 0.4, -0.03));
  head.add(box(0.14, 0.18, 0.06, HAIR, 0.12, 0.44, 0.27));
  head.add(box(0.12, 0.1, 0.06, HAIR, -0.14, 0.47, 0.27));

  /* عنقود شعر صغير */
  const cowlick = box(0.08, 0.14, 0.08, HAIR_DARK, 0.06, 0.72, 0.02);
  cowlick.rotation.z = -0.45;
  head.add(cowlick);

  /* قبعة صغيرة */
  head.add(box(0.52, 0.1, 0.52, HOODIE_DARK, 0, 0.64, 0));
  head.add(box(0.4, 0.05, 0.2, HOODIE_DARK, 0, 0.62, 0.3));

  g.add(head);
  g.userData.parts = { head, armL, armR, legL, legR, headMesh };
  return g;
}
