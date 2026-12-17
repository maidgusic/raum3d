// Rheinlanddamm 6 – Bestand Erdgeschoss, begehbar (PC + WebXR)
// Grundriss aus dem Bestandsplan 1:100 abgegriffen. Alle Grundriss-Koordinaten unten sind
// Pixel des Planausschnitts (130 px = 1 m); X()/Z() rechnen sie in Meter um.
import * as THREE from 'three';
import { VRButton } from './lib/VRButton.js';
import { RoomEnvironment } from './lib/RoomEnvironment.js';
import { RoundedBoxGeometry } from './lib/RoundedBoxGeometry.js';

// ---------- Annahmen (nicht im Plan enthalten, nach Fotos geschätzt) ----------
const H = 3.0;          // Deckenhöhe
const BRUEST = 0.8;     // Brüstungshöhe Fensterfront
const STURZ = 2.45;     // Unterkante Fenstersturz / Unterzug
const TUER = 2.1;       // Türhöhe

const S = 130, OX = 72, OZ = 907;
const X = px => (px - OX) / S;
const Z = py => (py - OZ) / S;

// ---------- Grundgerüst ----------
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.xr.enabled = true;
document.body.appendChild(renderer.domElement);
document.body.appendChild(VRButton.createButton(renderer));

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xcfd8e0);
// Darstellung: neutrale Tonwertkurve (hält die Markenfarben), weiche Schatten, Spiegelungen über eine Umgebungs-Lichtkarte
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = .92;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false;          // Szene ist statisch: Schatten nur bei Bedarf neu rechnen
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), .04).texture;
scene.environmentIntensity = .38;
{ // Himmel als Kuppel mit Verlauf
  const c = document.createElement('canvas'); c.width = 4; c.height = 256;
  const g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 256);
  [[0, '#5f97d6'], [.38, '#a9c8e8'], [.5, '#e4edf5'], [.52, '#cfd3d6'], [1, '#b9bcbf']].forEach(([p, f]) => gr.addColorStop(p, f));
  g.fillStyle = gr; g.fillRect(0, 0, 4, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const himmel = new THREE.Mesh(new THREE.SphereGeometry(70, 24, 16), new THREE.MeshBasicMaterial({ map: t, side: THREE.BackSide, toneMapped: false, fog: false }));
  himmel.name = 'himmel'; scene.add(himmel);
}

const camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.05, 80);
const player = new THREE.Group();
player.add(camera);
scene.add(player);
const AUGE = 1.65;
camera.position.y = AUGE;

const shell = new THREE.Group();   // Wände, Böden, Decke
const moebelBestand = new THREE.Group();   // Einrichtung Bestand
const moebelPlan = new THREE.Group();      // Einrichtung Planung (Elbeka V3)
let moebel = moebelBestand;                // Ziel für die Möbel-Helfer
const masseAlle = new THREE.Group();       // Maßlinien (gemeinsam + je Variante)
const masseG = new THREE.Group(), masseB = new THREE.Group(), masseP = new THREE.Group();
masseAlle.add(masseG, masseB, masseP);
masseAlle.visible = false;
let masse = masseG;                        // Ziel für die Maß-Helfer
scene.add(shell, moebelBestand, moebelPlan, masseAlle);

// Kollisionsrechtecke [x1, z1, x2, z2] in Metern, je Variante getrennt
const collShell = [], collBestand = [], collPlan = [];
let colliders = collShell;                 // Ziel für die Bau-Helfer

// ---------- Texturen ----------
function tex(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
function noise(g, w, h, n, a) {
  for (let i = 0; i < n; i++) {
    g.fillStyle = `rgba(${Math.random() < .5 ? 0 : 255},${Math.random() < .5 ? 0 : 255},${Math.random() < .5 ? 0 : 255},${Math.random() * a})`;
    g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 3, 1 + Math.random() * 2);
  }
}
function tile(base, fuge, w, h, n = 1500, a = .05) {
  return tex(w, h, (g) => {
    g.fillStyle = fuge; g.fillRect(0, 0, w, h);
    g.fillStyle = base; g.fillRect(2, 2, w - 4, h - 4);
    noise(g, w, h, n, a);
  });
}
const tGast = tile('#8d8a85', '#6f6c68', 512, 256, 2500, .06);     // 120 x 60 cm, grau
const tKueche = tile('#4b4e50', '#333536', 256, 256, 3000, .10);   // 45 x 45 cm, Schieferoptik
const tWandfliese = tile('#f4f4f1', '#cfcfca', 256, 128, 200, .02); // 60 x 30 cm, weiß
const tDecke = tex(256, 256, (g, w, h) => {
  g.fillStyle = '#141414'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#060606';
  for (let i = 0; i < 4; i++) g.fillRect(0, i * 64, w, 3);
  noise(g, w, h, 800, .04);
});
const tGranit = tex(256, 256, (g, w, h) => {
  g.fillStyle = '#8f8c88'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 9000; i++) {
    const v = Math.random();
    g.fillStyle = v < .4 ? '#2c2b2b' : v < .75 ? '#d9d6d0' : '#6d6a66';
    g.fillRect(Math.random() * w, Math.random() * h, 2, 2);
  }
});
const tMarmor = tex(256, 256, (g, w, h) => {
  g.fillStyle = '#d9d9d6'; g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(90,90,95,.45)';
  for (let i = 0; i < 40; i++) {
    g.lineWidth = .5 + Math.random() * 3;
    g.beginPath();
    let x = Math.random() * w, y = Math.random() * h;
    g.moveTo(x, y);
    for (let k = 0; k < 6; k++) { x += (Math.random() - .5) * 90; y += (Math.random() - .5) * 90; g.lineTo(x, y); }
    g.stroke();
  }
});
const tKlinker = tex(256, 128, (g, w, h) => {
  g.fillStyle = '#cfcfcb'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#f1f1ee';
  for (let r = 0; r < 4; r++) for (let c = -1; c < 4; c++) g.fillRect(c * 64 + (r % 2) * 32 + 2, r * 32 + 2, 60, 28);
});

// ---------- Materialien ----------
const M = {
  wand: new THREE.MeshStandardMaterial({ color: 0xf1eee4, roughness: .95 }),
  weiss: new THREE.MeshStandardMaterial({ color: 0xf6f6f3, roughness: .7 }),
  decke: new THREE.MeshStandardMaterial({ map: tDecke, roughness: 1 }),
  glas: new THREE.MeshStandardMaterial({ color: 0xbfd6e2, transparent: true, opacity: .2, roughness: 0, metalness: .1, envMapIntensity: 2.2, side: THREE.DoubleSide, depthWrite: false }),
  rahmen: new THREE.MeshStandardMaterial({ color: 0xe9e9e6, roughness: .6 }),
  stahl: new THREE.MeshStandardMaterial({ color: 0xc9ccd0, roughness: .3, metalness: .95, envMapIntensity: 1.5 }),
  stahlDunkel: new THREE.MeshStandardMaterial({ color: 0x5d6065, roughness: .4, metalness: .85, envMapIntensity: 1.3 }),
  schwarz: new THREE.MeshStandardMaterial({ color: 0x151515, roughness: .6 }),
  holz: new THREE.MeshStandardMaterial({ color: 0xc49a66, roughness: .7 }),
  grau: new THREE.MeshStandardMaterial({ color: 0x8b8f96, roughness: .7 }),
  granit: new THREE.MeshStandardMaterial({ map: tGranit, roughness: .35 }),
  marmor: new THREE.MeshStandardMaterial({ map: tMarmor, roughness: .4 }),
  klinker: new THREE.MeshStandardMaterial({ map: tKlinker, roughness: .9 }),
  led: new THREE.MeshBasicMaterial({ color: 0xffffff }),
  leuchtfront: new THREE.MeshBasicMaterial({ color: 0xdfeaf2 }),
  gruen: new THREE.MeshBasicMaterial({ color: 0x1f9d4d }),
  aussen: new THREE.MeshStandardMaterial({ color: 0x9a9c9e, roughness: 1 }),
};

// Gebürsteter Edelstahl: feine waagerechte Schlieren als Relief
const tBuerste = tex(256, 256, (g, w, h) => {
  g.fillStyle = '#808080'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 1400; i++) {
    g.fillStyle = `rgba(${Math.random() < .5 ? 255 : 0},${Math.random() < .5 ? 255 : 0},${Math.random() < .5 ? 255 : 0},${Math.random() * .12})`;
    g.fillRect(Math.random() * w, Math.random() * h, 30 + Math.random() * 140, 1);
  }
});
M.stahl.bumpMap = tBuerste; M.stahl.bumpScale = .35;
M.stahlDunkel.bumpMap = tBuerste; M.stahlDunkel.bumpScale = .35;
// Heizkörper mit Rippen, Sockelleiste
const tRippen = tex(256, 64, (g, w, h) => {
  g.fillStyle = '#f3f3f0'; g.fillRect(0, 0, w, h);
  for (let x = 0; x < w; x += 16) { g.fillStyle = '#c4c4bf'; g.fillRect(x, 0, 3, h); g.fillStyle = '#ffffff'; g.fillRect(x + 6, 0, 5, h); }
});
M.heizk = new THREE.MeshStandardMaterial({ map: tRippen, bumpMap: tRippen, bumpScale: 2, roughness: .45 });
M.sockel = new THREE.MeshStandardMaterial({ color: 0x2c2c2e, roughness: .6 });
// Weicher Schattenfleck unter Möbeln
const tFleck = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  g.shadowColor = 'rgba(0,0,0,.75)'; g.shadowBlur = 20; g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(28, 28, 72, 72);
  return new THREE.CanvasTexture(c);
})();
const fleckMat = new THREE.MeshBasicMaterial({ map: tFleck, transparent: true, depthWrite: false, opacity: .8 });
let fleckNr = 0;
function fleck(px1, py1, px2, py2, eltern) {
  const w = (px2 - px1) / S + .3, d = (py2 - py1) / S + .3;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), fleckMat);
  m.position.set(X((px1 + px2) / 2), .004 + (fleckNr++ % 9) * .0005, Z((py1 + py2) / 2));
  m.renderOrder = 2;
  eltern.add(m);
}

// Oberflächen für den GIAZZO-Look
const tBeton = tex(512, 512, (g, w, h) => {
  g.fillStyle = '#b9b4ad'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 260; i++) {
    const r = 20 + Math.random() * 90, x = Math.random() * w, y = Math.random() * h;
    const c = Math.random() < .5 ? '255,255,255' : '60,55,50';
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, `rgba(${c},.04)`); gr.addColorStop(1, `rgba(${c},0)`);
    g.fillStyle = gr; g.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  noise(g, w, h, 5000, .035);
});
const tAnthrazit = tile('#3e3e40', '#2a2a2b', 256, 256, 2500, .07);          // 60 x 60 cm
const tTrapez = tex(16, 64, (g, w, h) => {                                    // Trapezblech, grau zum Einfärben
  const gr = g.createLinearGradient(0, 0, 0, h);
  [[0, '#b4b4b4'], [.1, '#f2f2f2'], [.55, '#ffffff'], [.66, '#d0d0d0'], [.78, '#8c8c8c'], [.9, '#a0a0a0'], [1, '#b4b4b4']].forEach(([p, c]) => gr.addColorStop(p, c));
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
});
tTrapez.repeat.set(1, (980 - 162) / S / .14);
tBeton.repeat.set(.4, .4);                       // Wandflächen haben Meter-UVs: ein Musterfeld = 2,5 m
M.unterzug = new THREE.MeshStandardMaterial({ color: 0xf1eee4, roughness: .95 });

// ---------- Bau-Helfer ----------
function box(px1, py1, px2, py2, y0, y1, mat, o = {}) {
  const w = (px2 - px1) / S, d = (py2 - py1) / S, h = y1 - y0;
  const geo = new THREE.BoxGeometry(w, h, d);
  if (o.uv !== false) {       // UVs in Metern, damit Muster auf jeder Wand gleich groß erscheinen
    const uv = geo.attributes.uv, f = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
    for (let i = 0; i < 24; i++) uv.setXY(i, uv.getX(i) * f[i >> 2][0], uv.getY(i) * f[i >> 2][1]);
  }
  const m = new THREE.Mesh(geo, mat);
  m.position.set(X(px1) + w / 2, y0 + h / 2, Z(py1) + d / 2);
  (o.in || shell).add(m);
  const coll = o.coll ?? (y0 < 1.8 && y1 > 0.3);
  if (coll) {
    colliders.push([X(px1), Z(py1), X(px2), Z(py2)]);
    if (colliders !== collShell && y0 < .15) fleck(px1, py1, px2, py2, o.in || moebel);
  }
  return m;
}
function collide(px1, py1, px2, py2) {
  colliders.push([X(px1), Z(py1), X(px2), Z(py2)]);
  if (colliders !== collShell) fleck(px1, py1, px2, py2, moebel);
}

function floor(px1, py1, px2, py2, t, tw, td, y = 0) {
  const w = (px2 - px1) / S, d = (py2 - py1) / S;
  const g = new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2);
  const tt = t.clone(); tt.needsUpdate = true;
  tt.repeat.set(w / tw, d / td);
  tt.offset.set(X(px1) / tw, -Z(py2) / td);
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: tt, bumpMap: tt, bumpScale: .6, roughness: .4, envMapIntensity: .9 }));
  m.position.set(X(px1) + w / 2, y, Z(py1) + d / 2);
  shell.add(m);
  return m;
}
// Senkrechte Verkleidung (Fliesen usw.) knapp vor einer Wand. Entweder px1==px2 oder py1==py2.
function panel(px1, py1, px2, py2, y0, y1, t, tw, th, grp = shell) {
  const len = Math.hypot(px2 - px1, py2 - py1) / S, h = y1 - y0;
  const tt = t.clone(); tt.needsUpdate = true;
  tt.repeat.set(len / tw, h / th);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(len, h),
    new THREE.MeshStandardMaterial({ map: tt, roughness: .35, side: THREE.DoubleSide }));
  m.position.set(X((px1 + px2) / 2), y0 + h / 2, Z((py1 + py2) / 2));
  if (px1 === px2) m.rotation.y = Math.PI / 2;
  grp.add(m);
  return m;
}
function pane(px1, py1, px2, py2, y0, y1, mat = M.glas, grp = shell) {
  const len = Math.hypot(px2 - px1, py2 - py1) / S, h = y1 - y0;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(len, h), mat);
  m.position.set(X((px1 + px2) / 2), y0 + h / 2, Z((py1 + py2) / 2));
  if (px1 === px2) m.rotation.y = Math.PI / 2;
  grp.add(m);
  return m;
}
// Möbelgruppe an Planposition; Teile dann in Metern relativ zur Gruppenmitte
function grp(px, py, rot = 0) {
  const g = new THREE.Group();
  g.position.set(X(px), 0, Z(py));
  g.rotation.y = rot;
  moebel.add(g);
  return g;
}
function part(g, w, h, d, x, y, z, mat) {
  // Möbelteile mit leicht gebrochenen Kanten: die fangen Glanzlichter und wirken nicht wie Pappkartons
  const k = Math.min(w, h, d);
  const m = new THREE.Mesh(k >= .02 ? new RoundedBoxGeometry(w, h, d, 2, Math.min(.006, k / 3.2)) : new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y + h / 2, z);
  g.add(m);
  return m;
}
function cyl(g, r, h, x, y, z, mat, axis = 'y') {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 24), mat);
  m.position.set(x, y, z);
  if (axis === 'x') m.rotation.z = Math.PI / 2;
  if (axis === 'z') m.rotation.x = Math.PI / 2;
  g.add(m);
  return m;
}

// =====================================================================
// ROHBAU
// =====================================================================

// ----- Fensterfront (Süd, unten im Plan): Pfeiler und drei Fensterfelder -----
[[72, 258], [570, 748], [1060, 1246], [1553, 1895]].forEach(([a, b]) => box(a, 907, b, 980, 0, H, M.wand));
[[258, 570], [748, 1060], [1246, 1553]].forEach(([a, b]) => {
  box(a, 925, b, 980, 0, BRUEST, M.wand);                              // Brüstung
  box(a - 2, 918, b + 2, 950, BRUEST, BRUEST + .03, M.weiss, { coll: false }); // Fensterbank
  box(a, 907, b, 980, STURZ, H, M.wand);                               // Sturz
  pane(a, 950, b, 950, BRUEST, STURZ);                                 // Scheibe
  box(a, 947, b, 953, BRUEST, BRUEST + .06, M.rahmen, { coll: false });
  box(a, 947, b, 953, STURZ - .06, STURZ, M.rahmen, { coll: false });
  box(a, 947, a + 8, 953, BRUEST, STURZ, M.rahmen, { coll: false });
  box(b - 8, 947, b, 953, BRUEST, STURZ, M.rahmen, { coll: false });
  box(a + 25, 911, b - 25, 923, .15, .7, M.heizk, { coll: false });    // Heizkörper
  box(a + 25, 909, b - 25, 925, .68, .7, M.weiss, { coll: false });    // Abdeckung
});

// ----- Eingangsseite (West, links): Festverglasung und Tür mit Oberlicht -----
box(72, 476, 80, 768, 0, .6, M.wand, { coll: false });                 // Brüstung Festverglasung
pane(76, 476, 76, 768, .6, 2.6);
box(72, 476, 80, 907, 2.6, H, M.wand);                                 // Sturz
box(72, 764, 80, 772, 0, 2.6, M.rahmen, { coll: false });              // Pfosten zwischen Fenster und Tür
box(72, 897, 80, 907, 0, 2.6, M.rahmen, { coll: false });
// Türflügel steht offen (Band bei der Fensterfront, schlägt nach innen auf), damit man hinaus- und hineingehen kann
box(80, 893, 205, 899, 0, .9, M.grau, { coll: false });                // Türblatt unten (Paneel)
pane(80, 896, 205, 896, .9, TUER);                                     // Türglas
box(80, 893, 205, 899, TUER - .05, TUER, M.rahmen, { coll: false });
box(199, 893, 205, 899, .9, TUER, M.rahmen, { coll: false });
box(186, 888, 190, 893, .95, 1.3, M.stahl, { coll: false });          // Türgriff (Stange)
box(186, 899, 190, 904, .95, 1.3, M.stahl, { coll: false });
box(72, 772, 80, 897, TUER, TUER + .06, M.rahmen, { coll: false });    // Kämpfer
pane(76, 772, 76, 897, TUER + .06, 2.6);                               // Oberlicht
box(72, 476, 80, 768, .6, .66, M.rahmen, { coll: false });
collide(66, 476, 80, 772);
collide(66, 893, 80, 907);
collide(80, 889, 205, 907);

// ----- Rückwand Gastraum (Nord) und Küchenwände -----
box(72, 438, 1080, 476, 0, H, M.wand);
box(1047, 162, 1080, 476, 0, H, M.wand);      // Küche West
box(1047, 466, 1160, 478, 0, H, M.wand);      // dünne Wand unter der Spülnische
box(1080, 162, 1168, 220, 0, H, M.wand);      // Nischenrücksprung
box(1168, 162, 1240, 262, 0, H, M.wand);      // Pfeiler Nordwand
box(1240, 162, 1420, 195, 0, H, M.wand);      // Nordwand bis Außentür
box(1420, 162, 1548, 195, TUER, H, M.wand);   // Sturz Außentür
box(1420, 172, 1548, 180, 0, TUER, M.weiss);  // Außentür (Notausgang), geschlossen
box(1548, 162, 1895, 195, 0, H, M.wand);
box(1548, 195, 1583, 220, 0, H, M.wand);
// Ostwand: unten massiv, darüber Oberlichtband
box(1865, 162, 1895, 907, 0, 2.2, M.wand);
box(1865, 162, 1895, 907, 2.8, H, M.wand);
box(1872, 195, 1880, 897, 2.2, 2.8, new THREE.MeshStandardMaterial({ color: 0x35506e, roughness: .1 }), { coll: false });
[372, 610].forEach(p => box(1865, p - 6, 1895, p + 6, 2.2, 2.8, M.wand, { coll: false }));

// ----- Trennung Gastraum / Küche -----
box(1160, 468, 1242, 565, 0, H, M.wand);      // Pfeiler
box(1242, 545, 1377, 565, 0, H, M.wand);      // Trennwand
box(1377, 545, 1610, 565, TUER, H, M.wand);   // Sturz über dem Durchgang (1,79 m breit)
box(1610, 545, 1632, 630, 0, H, M.wand);      // Wandstück an der Treppe
box(1632, 597, 1870, 612, 0, H, M.wand);      // Wand Küche / Treppe
box(1152, 565, 1182, 907, STURZ, H, M.unterzug);  // Unterzug

// ----- Sockelleisten im Gastraum -----
box(80, 476, 1047, 478, 0, .08, M.sockel, { coll: false });
box(80, 476, 82, 768, 0, .08, M.sockel, { coll: false });
[[80, 258], [570, 748], [1060, 1246], [1553, 1617]].forEach(([a, b]) => box(a, 905, b, 907, 0, .08, M.sockel, { coll: false }));
box(1158, 478, 1160, 566, 0, .08, M.sockel, { coll: false });
box(1158, 565, 1377, 567, 0, .08, M.sockel, { coll: false });

// ----- Böden -----
const bodenBestand = [floor(78, 476, 1160, 925, tGast, 1.2, .6), floor(1160, 565, 1617, 925, tGast, 1.2, .6)];
const bodenGiazzo = [floor(78, 476, 1160, 925, tAnthrazit, .6, .6), floor(1160, 565, 1617, 925, tAnthrazit, .6, .6)];
floor(1080, 162, 1865, 545, tKueche, .45, .45);
floor(1242, 545, 1617, 565, tKueche, .45, .45);
floor(1617, 545, 1865, 600, tKueche, .45, .45);

// ----- Decke -----
{
  const w = (1895 - 72) / S, d = (980 - 162) / S;
  tDecke.repeat.set(w / .6, d / .6);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(Math.PI / 2), M.decke);
  m.position.set(X(72) + w / 2, H, Z(162) + d / 2);
  m.name = 'decke';
  shell.add(m);
}

// ----- Wandfliesen Küche (weiß, bis 2,20 m) und Marmoroptik am Pfeiler -----
panel(1240, 196, 1420, 196, 0, 2.2, tWandfliese, .6, .3);
panel(1583, 196, 1865, 196, 0, 2.2, tWandfliese, .6, .3);
panel(1864, 196, 1864, 597, 0, 2.2, tWandfliese, .6, .3);
panel(1081, 220, 1081, 466, 0, 2.2, tWandfliese, .6, .3);
panel(1080, 221, 1168, 221, 0, 2.2, tWandfliese, .6, .3);
panel(1242, 544, 1377, 544, 0, 2.2, tWandfliese, .6, .3);
panel(1632, 596, 1865, 596, 0, 2.2, tWandfliese, .6, .3);
panel(1160, 467, 1242, 467, 0, 2.4, tMarmor, 1, 1);

// ----- Treppe ins Kellergeschoss (gewendelt, U-förmig) -----
{
  const RISE = 0.18, N_GERADE = 3, N_WENDEL = 10;
  const tief = -(2 * N_GERADE + N_WENDEL) * RISE - RISE;
  const stufe = M.schwarz;
  // Schacht
  box(1605, 612, 1617, 925, tief, 0, M.klinker, { coll: false });
  box(1617, 600, 1865, 627, tief, 0, M.klinker, { coll: false });
  box(1617, 905, 1865, 925, tief, 0, M.klinker, { coll: false });
  box(1828, 612, 1865, 907, tief, 2.2, M.weiss, { coll: false });   // weiße Plattenwand
  box(1617, 750, 1705, 787, tief, 0, M.klinker, { coll: false });   // Treppenauge
  const boden = new THREE.Mesh(new THREE.PlaneGeometry(2, 2.4).rotateX(-Math.PI / 2), M.schwarz);
  boden.position.set(X(1722), tief + .01, Z(766));
  shell.add(boden);
  // unterer gerader Lauf (Antritt vom Gastraum, Laufrichtung nach Osten)
  const b = (1705 - 1617) / N_GERADE;
  for (let i = 0; i < N_GERADE; i++)
    box(1617 + i * b, 787, 1617 + (i + 1) * b, 905, -(i + 2) * RISE, -(i + 1) * RISE, stufe, { coll: false });
  // Wendelstufen um das Treppenauge
  const px0 = 1705, py0 = 768, xr = 1828, yb = 905, yt = 627;
  const hit = th => {
    const sx = Math.sin(th), sy = Math.cos(th);
    let t = Infinity;
    if (sx > 1e-6) t = Math.min(t, (xr - px0) / sx);
    if (sy > 1e-6) t = Math.min(t, (yb - py0) / sy);
    if (sy < -1e-6) t = Math.min(t, (yt - py0) / sy);
    return [px0 + sx * t, py0 + sy * t];
  };
  const ecken = [[Math.atan2(xr - px0, yb - py0), [xr, yb]], [Math.PI - Math.atan2(xr - px0, py0 - yt), [xr, yt]]];
  for (let k = 0; k < N_WENDEL; k++) {
    const a0 = k * Math.PI / N_WENDEL, a1 = (k + 1) * Math.PI / N_WENDEL;
    const pts = [[px0, py0], hit(a0)];
    ecken.forEach(([a, p]) => { if (a > a0 + 1e-6 && a < a1 - 1e-6) pts.push(p); });
    pts.push(hit(a1));
    const sh = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(X(x), Z(y))));
    const g = new THREE.ExtrudeGeometry(sh, { depth: RISE, bevelEnabled: false }).rotateX(Math.PI / 2);
    const m = new THREE.Mesh(g, stufe);
    m.position.y = -(N_GERADE + k + 1) * RISE;
    shell.add(m);
  }
  // oberer gerader Lauf (nach Westen, endet im Keller)
  for (let i = 0; i < N_GERADE; i++) {
    const n = N_GERADE + N_WENDEL + i;
    box(1705 - (i + 1) * b, 627, 1705 - i * b, 750, -(n + 2) * RISE, -(n + 1) * RISE, stufe, { coll: false });
  }
  // Geländer
  const gel = new THREE.Group(); shell.add(gel);
  const stab = (px, py) => cyl(gel, .012, .95, X(px), .475, Z(py), M.stahlDunkel);
  for (let p = 627; p <= 787; p += 20) stab(1617, p);
  cyl(gel, .02, (787 - 612) / S, X(1617), .95, Z(700), M.stahlDunkel, 'z');
  for (let p = 1617; p <= 1705; p += 22) stab(p, 787);
  cyl(gel, .02, (1705 - 1617) / S, X(1661), .95, Z(787), M.stahlDunkel, 'x');
  collide(1612, 612, 1622, 790);     // Geländer
  collide(1617, 783, 1710, 791);
  collide(1640, 787, 1865, 907);     // Treppenlauf: vorerst nicht begehbar (Keller nicht modelliert)
  collide(1617, 612, 1865, 787);
}

// ----- Obergeschosse: einfacher Baukörper, nur von außen sichtbar -----
{
  const t = tex(1024, 512, (g, w, h) => {
    g.fillStyle = '#d8cfb4'; g.fillRect(0, 0, w, h);
    for (let r = 0; r < 3; r++) for (let c = 0; c < 9; c++) {
      g.fillStyle = '#f2f0ea'; g.fillRect(40 + c * 108, 40 + r * 160, 92, 100);
      g.fillStyle = '#56606b'; g.fillRect(46 + c * 108, 46 + r * 160, 80, 88);
    }
  });
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  box(72, 162, 1895, 980, H + .02, H + 9, new THREE.MeshStandardMaterial({ map: t, roughness: 1 }), { coll: false, uv: false }).name = 'obergeschoss';
}

// ----- Außen: Gehweg aus Pflaster, Bordstein, Straße -----
{
  const tPflaster = tex(256, 256, (g, w, h) => {
    g.fillStyle = '#6f6f6f'; g.fillRect(0, 0, w, h);
    for (let r = 0; r < 12; r++) for (let c = -1; c < 7; c++) {
      const v = 130 + Math.floor(Math.random() * 40);
      g.fillStyle = `rgb(${v},${v - 2},${v - 6})`;
      g.fillRect(c * 42.67 + (r % 2) * 21.3 + 1, r * 21.33 + 1, 40.6, 19.3);
    }
    noise(g, w, h, 3000, .06);
  });
  const tAsphalt = tex(256, 256, (g, w, h) => { g.fillStyle = '#3a3b3d'; g.fillRect(0, 0, w, h); noise(g, w, h, 9000, .09); });
  const flaeche = (t, w, d, x, y, z, kachel) => {
    const tt = t.clone(); tt.needsUpdate = true; tt.repeat.set(w / kachel, d / kachel);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: tt, bumpMap: tt, bumpScale: .8, roughness: .95 }));
    m.position.set(x, y, z); scene.add(m);
  };
  const zF = Z(980);                                   // Außenkante Fensterfront
  flaeche(tPflaster, 60, 3.6, 7, -.02, zF + 1.8, 1.2);                // Gehweg Süd
  flaeche(tPflaster, 20.01, 33.6, -10, -.02, zF + 3.6 - 16.8, 1.2);   // Gehweg West
  flaeche(tAsphalt, 60, 26, 7, -.14, zF + 3.6 + .15 + 13, 2);         // Straße
  const bord = new THREE.Mesh(new THREE.BoxGeometry(60, .14, .15), new THREE.MeshStandardMaterial({ color: 0xa3a3a0, roughness: .9 }));
  bord.position.set(7, -.09, zF + 3.6 + .075); scene.add(bord);
}

// =====================================================================
// LICHT
// =====================================================================
const hemi = new THREE.HemisphereLight(0xffffff, 0x8a8478, .8);
scene.add(hemi);
// Sonne von Südwesten, flach genug, um durch die Fensterfront auf den Boden zu fallen; wirft Schatten
const sonne = new THREE.DirectionalLight(0xfff1dc, 3.2);
sonne.position.set(-4, 12, 14);
sonne.target.position.set(7, 0, -1.5);
sonne.castShadow = true;
sonne.shadow.mapSize.set(2048, 2048);
Object.assign(sonne.shadow.camera, { left: -13, right: 13, top: 11, bottom: -11, near: 1, far: 50 });
sonne.shadow.bias = -.0004; sonne.shadow.normalBias = .03;
scene.add(sonne, sonne.target);
const ledGruppen = [];
function ledRahmen(xm, zm, kante = 1.0) {
  const g = new THREE.Group();
  g.position.set(xm, 2.72, zm);
  const k = kante, t = .035;
  [[k, t, 0, -k / 2], [k, t, 0, k / 2], [t, k, -k / 2, 0], [t, k, k / 2, 0]].forEach(([w, d, x, z]) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, .03, d), M.led);
    m.position.set(x, 0, z); g.add(m);
  });
  const l = new THREE.PointLight(0xfff6e8, 6, 7, 1.6);
  l.position.y = -.1; g.add(l);
  shell.add(g); ledGruppen.push(g);
}
ledRahmen(1.7, -1.7); ledRahmen(4.6, -1.7); ledRahmen(7.4, -1.7);
{
  const l = new THREE.PointLight(0xffffff, 10, 7, 1.6);
  l.position.set(X(1480), 2.7, Z(380)); scene.add(l);
  const r = new THREE.Mesh(new THREE.BoxGeometry(1.2, .04, .12), M.led);
  r.position.set(X(1480), 2.9, Z(380)); shell.add(r);
  const l2 = new THREE.PointLight(0xfff6e8, 6, 6, 1.6);
  l2.position.set(X(1380), 2.6, Z(740)); scene.add(l2);
}
// Lüftungsrohr an der Decke (wie auf den Fotos, Lage geschätzt)
{
  const g = new THREE.Group(); shell.add(g);
  cyl(g, .09, 9.5, X(700), 2.82, Z(840), M.stahl, 'x');
}

// =====================================================================
// EINRICHTUNG BESTAND
// =====================================================================
colliders = collBestand;
function stuhl(px, py, rot) {
  const g = grp(px, py, rot);
  part(g, .44, .04, .44, 0, .43, 0, M.schwarz);
  part(g, .44, .36, .04, 0, .47, -.2, M.schwarz);
  [[-.17, -.17], [.17, -.17], [-.17, .17], [.17, .17]].forEach(([x, z]) => cyl(g, .015, .43, x, .215, z, M.holz));
  collide(px - 26, py - 26, px + 26, py + 26);
}
function tisch(px1, py1, px2, py2) {
  const w = (px2 - px1) / S, d = (py2 - py1) / S;
  const g = grp((px1 + px2) / 2, (py1 + py2) / 2);
  part(g, w, .03, d, 0, .73, 0, M.schwarz);
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b]) => cyl(g, .02, .73, a * (w / 2 - .06), .365, b * (d / 2 - .06), M.holz));
  collide(px1, py1, px2, py2);
}
// Edelstahl-Arbeitstisch mit Grundboden
function stahltisch(px1, py1, px2, py2, hoehe = .85, grundboden = true) {
  const w = (px2 - px1) / S, d = (py2 - py1) / S;
  const g = grp((px1 + px2) / 2, (py1 + py2) / 2);
  part(g, w, .05, d, 0, hoehe - .05, 0, M.stahl);
  if (grundboden) part(g, w - .06, .03, d - .06, 0, .15, 0, M.stahl);
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b]) => part(g, .04, hoehe - .05, .04, a * (w / 2 - .03), 0, b * (d / 2 - .03), M.stahl));
  collide(px1, py1, px2, py2);
  return g;
}
function schrank(px1, py1, px2, py2, h, mat, front) {   // front: 's' | 'n' | 'w' | 'e' -> leuchtende Glasfront
  const w = (px2 - px1) / S, d = (py2 - py1) / S;
  const g = grp((px1 + px2) / 2, (py1 + py2) / 2);
  part(g, w, h, d, 0, 0, 0, mat);
  if (front) {
    const f = new THREE.Mesh(new THREE.PlaneGeometry((front === 's' || front === 'n' ? w : d) - .1, h - .5), M.leuchtfront);
    f.position.y = h / 2 - .05;
    if (front === 's') f.position.z = d / 2 + .003;
    if (front === 'n') { f.position.z = -d / 2 - .003; f.rotation.y = Math.PI; }
    if (front === 'e') { f.position.x = w / 2 + .003; f.rotation.y = Math.PI / 2; }
    if (front === 'w') { f.position.x = -w / 2 - .003; f.rotation.y = -Math.PI / 2; }
    g.add(f);
  }
  collide(px1, py1, px2, py2);
  return g;
}

// ----- Gastraum: drei Tische an der Rückwand mit je drei Stühlen -----
[258, 512, 766].forEach(cx => {
  tisch(cx - 39, 480, cx + 39, 597);
  stuhl(cx - 81, 521, Math.PI / 2);
  stuhl(cx + 81, 521, -Math.PI / 2);
  stuhl(cx, 639, Math.PI);
});
// Bilder an der Rückwand
[150, 390, 640, 880].forEach(p => {
  box(p, 476, p + 58, 479, 1.35, 1.95, M.schwarz, { coll: false, in: moebel });
  box(p + 4, 478.5, p + 54, 480, 1.38, 1.92, M.weiss, { coll: false, in: moebel });
});
// Getränkekühlschrank (schwarz) und Theke mit Kasse
schrank(902, 482, 980, 546, 1.95, M.schwarz, 's');
{
  box(1000, 480, 1083, 738, 0, 1.05, M.weiss, { in: moebel });
  box(996, 478, 1087, 742, 1.05, 1.09, M.schwarz, { coll: false, in: moebel });
  const k = grp(1040, 690);
  part(k, .32, .04, .28, 0, 1.09, 0, M.schwarz);
  const scr = part(k, .3, .22, .02, 0, 1.15, -.08, M.schwarz);
  scr.rotation.x = -.5;
}
// ----- Pizzatisch mit Granitplatte und Glasaufsatz (frei im Raum) -----
{
  const g = grp((1147 + 1404) / 2, (698 + 803) / 2);
  const w = (1404 - 1147) / S, d = (803 - 698) / S;
  part(g, w, .75, d - .04, 0, .1, 0, M.stahl);
  part(g, w + .04, .04, d + .04, 0, .85, 0, M.granit);
  part(g, w + .04, .2, .03, 0, .89, d / 2, M.granit);                // Aufkantung zur Fensterseite
  part(g, w - .1, .22, .33, 0, .89, d / 2 - .2, M.stahl);            // Kühlaufsatz
  const glas = part(g, w - .1, .25, .33, 0, 1.11, d / 2 - .2, M.glas);
  glas.material = M.glas;
  [-1, 1].forEach(a => [-1, 1].forEach(b => cyl(g, .025, .1, a * (w / 2 - .08), .05, b * (d / 2 - .08), M.stahlDunkel)));
  // Türen/Schubladen auf der Arbeitsseite (Nord) andeuten
  for (let i = 0; i < 3; i++) part(g, w / 3 - .04, .62, .01, -w / 3 + i * w / 3, .16, -(d - .04) / 2 - .006, M.stahlDunkel);
  collide(1147, 698, 1404, 803);
}
// ----- Arbeitstisch und Etagen-Pizzaofen -----
stahltisch(1443, 630, 1522, 765);
{
  const g = stahltisch(1530, 568, 1612, 765);
  const w = (1612 - 1530) / S, d = (765 - 568) / S;
  part(g, w + .1, .62, d - .2, 0, .87, 0, M.stahl);
  [0, 1].forEach(i => part(g, .01, .2, d - .6, -(w + .1) / 2 - .006, .95 + i * .29, -.1, M.schwarz));  // Ofentüren (West)
  part(g, .01, .5, .22, -(w + .1) / 2 - .006, .93, d / 2 - .25, M.schwarz);                              // Bedienfeld
}
// Notausgangsschild über dem Durchgang zur Küche
box(1465, 566, 1522, 569, 2.14, 2.32, M.gruen, { coll: false, in: shell });

// ----- Küche -----
{ // Doppelspüle in der Nische (Westwand)
  const g = stahltisch(1085, 222, 1160, 465);
  [-.42, .42].forEach(z => part(g, .4, .012, .5, 0, .85, z * 1, M.stahlDunkel));
  cyl(g, .015, .3, -.22, 1.0, 0, M.stahl);
}
{ // Handwaschbecken am Pfeiler mit Spiegel
  const g = grp(1201, 452);
  part(g, .4, .12, .3, 0, .78, 0, M.weiss);
  part(g, .4, .5, .01, 0, 1.3, .1, new THREE.MeshStandardMaterial({ color: 0xcfd6da, roughness: .05, metalness: .9 }));
}
schrank(1244, 202, 1337, 314, 2.05, M.stahl);                 // Edelstahl-Kühlschrank
{ // schwarzes Lagerregal
  const g = grp(1380, 225);
  for (let i = 0; i < 5; i++) part(g, .52, .02, .36, 0, .15 + i * .4, 0, M.schwarz);
  [[-.25, -.17], [.25, -.17], [-.25, .17], [.25, .17]].forEach(([x, z]) => part(g, .03, 1.8, .03, x, 0, z, M.schwarz));
  collide(1345, 200, 1415, 250);
}
schrank(1505, 224, 1583, 290, 2.0, new THREE.MeshStandardMaterial({ color: 0x1b2733, roughness: .5 }), 's'); // Getränkekühlschrank
stahltisch(1592, 200, 1680, 462);                            // Arbeitstisch mittig
{ // Herd mit Abzugshaube
  const g = grp((1762 + 1865) / 2, (220 + 384) / 2);
  const w = (1865 - 1762) / S, d = (384 - 220) / S;
  part(g, w, .85, d, 0, 0, 0, M.stahl);
  part(g, w - .1, .02, d - .1, 0, .85, 0, M.schwarz);
  part(g, w + .15, .4, d + .1, -.07, 1.9, 0, M.stahl);        // Haube
  cyl(g, .12, .75, 0, 2.65, 0, M.stahl);                      // Abluftrohr
  collide(1762, 220, 1865, 384);
}
schrank(1772, 390, 1862, 507, .85, M.stahl);                  // Unterschrank mit Kochstelle
box(1780, 398, 1855, 500, .85, .87, M.schwarz, { coll: false, in: moebel });
schrank(1782, 522, 1862, 596, 1.7, M.weiss);                  // weißer Kühlschrank

// =====================================================================
// EINRICHTUNG PLANUNG – Stand nach den Änderungen des Architekten
// Grundlage: Einrichtungsplan Elbeka 2026-61 mit den roten Eintragungen (Foto des Plans).
// Lage aus dem Foto auf die Bestandskoordinaten umgerechnet; Gerätemaße aus dem Elbeka-Angebot.
//   - Theke ca. 0,6 m weiter nach hinten (Osten)
//   - Ofenzeile näher an die Treppe und weiter weg von der Fensterfront
//   - vorhandener Pizzatisch bleibt, statt eines neuen Pizzakühltischs
//   - Teigknetmaschine vor dem Notausgang entfällt (kein neuer Standort eingezeichnet)
//   - Arbeitstisch 05 quer gestellt, Kühlzelle 2,00 x 1,80 m, Aggregat nach Osten
//   - zwei neue Rechtecke an der Rückwand: als Getränkekühlschränke gedeutet
//   - Quadrat mit Kreuz an der Treppe: als Regal für die Transporttaschen gedeutet
// =====================================================================
moebel = moebelPlan;
colliders = collPlan;
moebelPlan.visible = false;

// ----- Gerätematerialien -----
const G = {
  gummi: new THREE.MeshStandardMaterial({ color: 0x151515, roughness: .9 }),
  kunststoff: new THREE.MeshStandardMaterial({ color: 0x26282c, roughness: .45 }),
  display: new THREE.MeshBasicMaterial({ color: 0x39b6ff }),
  displayRot: new THREE.MeshBasicMaterial({ color: 0xff3b2f }),
  glasDunkel: new THREE.MeshStandardMaterial({ color: 0x0c0d0f, roughness: .05, metalness: .6, envMapIntensity: 2 }),
  lack: new THREE.MeshStandardMaterial({ color: 0xf1f2f3, roughness: .35, metalness: .1 }),
  rotLack: new THREE.MeshStandardMaterial({ color: 0xc8161d, roughness: .4 }),
  stoff: new THREE.MeshStandardMaterial({ color: 0x9e1a1f, roughness: .95 }),
  alu: new THREE.MeshStandardMaterial({ color: 0xd4d6d8, roughness: .45, metalness: .8 }),
  innen: new THREE.MeshBasicMaterial({ color: 0xf2f6fa }),
  lamellen: new THREE.MeshStandardMaterial({
    map: tex(64, 64, (g) => { g.fillStyle = '#9a9da1'; g.fillRect(0, 0, 64, 64); g.fillStyle = '#1c1d1f'; for (let y = 2; y < 64; y += 8) g.fillRect(0, y, 64, 4); }),
    roughness: .5, metalness: .6,
  }),
  band: new THREE.MeshStandardMaterial({
    map: (() => { const t = tex(64, 64, (g) => { g.fillStyle = '#2a2b2d'; g.fillRect(0, 0, 64, 64); g.strokeStyle = '#c9ccd0'; g.lineWidth = 3; for (let i = -64; i < 128; i += 16) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 64, 64); g.stroke(); g.beginPath(); g.moveTo(i + 64, 0); g.lineTo(i, 64); g.stroke(); } }); t.repeat.set(18, 5); return t; })(),
    roughness: .4, metalness: .8,
  }),
};
G.lamellen.map.repeat.set(1, 3);
const farbMat = {};
const farbe = hex => farbMat[hex] ||= new THREE.MeshStandardMaterial({ color: hex, roughness: .8 });

// ----- Kleinteile -----
function rolle(g, x, z) {                    // Lenkrolle
  part(g, .05, .05, .04, x, .085, z, M.stahlDunkel);
  cyl(g, .04, .03, x, .04, z, G.gummi, 'x');
}
function fuss(g, x, z, h = .14) { cyl(g, .022, h, x, h / 2, z, M.stahl); }
function schwanenhals(g, x, y, z, richtungZ = 1) {      // Armatur mit Bogen
  cyl(g, .014, .26, x, y + .13, z, M.stahl);
  const bogen = new THREE.Mesh(new THREE.TorusGeometry(.07, .012, 8, 16, Math.PI), M.stahl);
  bogen.position.set(x, y + .26, z + richtungZ * .07); bogen.rotation.y = Math.PI / 2; g.add(bogen);
  cyl(g, .012, .05, x, y + .235, z + richtungZ * .14, M.stahl);
  part(g, .06, .012, .02, x + .06, y + .03, z, M.stahl);
}
// Eingelassenes Becken: fünf Bleche, Oberkante bei yTop
function mulde(g, cx, cz, bw, bd, tief, yTop) {
  const m = M.stahlDunkel, y0 = yTop - tief;
  part(g, bw, .006, bd, cx, y0, cz, m);
  part(g, .006, tief, bd, cx - bw / 2, y0, cz, m); part(g, .006, tief, bd, cx + bw / 2, y0, cz, m);
  part(g, bw, tief, .006, cx, y0, cz - bd / 2, m); part(g, bw, tief, .006, cx, y0, cz + bd / 2, m);
  cyl(g, .022, .004, cx, y0 + .006, cz, G.gummi);
}

// ----- Kühltisch mit Aufsatzkühlvitrine: Rollen, Türen mit Griffen, Maschinenfach, GN-Behälter -----
const BELAG = [0xb3261e, 0xf1ead2, 0x5c7a2a, 0xd9a441, 0x7a2f2a, 0x34302c, 0xe8e2d0, 0xc9462c, 0x8a5a3c, 0xd3c26a];
function kuehltisch(px1, py1, px2, py2, o) {
  const w = (px2 - px1) / S, d = (py2 - py1) / S;
  const g = grp((px1 + px2) / 2, (py1 + py2) / 2);
  const zf = -d / 2, mf = .3;                               // Bedienseite Nord, Maschinenfach Ost
  [-1, 1].forEach(a => [-1, 1].forEach(b => rolle(g, a * (w / 2 - .09), b * (d / 2 - .1))));
  part(g, w, .72, d - .03, 0, .12, .01, M.stahl);                                // Korpus
  part(g, w - mf - .01, .68, .004, -mf / 2, .14, zf + .022, G.gummi);            // dunkle Fugen hinter den Türen
  part(g, mf - .04, .5, .012, w / 2 - mf / 2, .16, zf + .02, G.lamellen);        // Lüftungsgitter
  part(g, .12, .05, .012, w / 2 - mf / 2, .72, zf + .02, G.kunststoff);
  part(g, .06, .025, .004, w / 2 - mf / 2, .732, zf + .012, G.display);          // Temperaturanzeige
  const tb = (w - mf) / o.tueren;
  for (let i = 0; i < o.tueren; i++) {
    const x = -w / 2 + tb * (i + .5);
    if (o.schubladen && i === 0) {
      for (let k = 0; k < 3; k++) {
        part(g, tb - .02, .2, .02, x, .15 + k * .22, zf + .012, M.stahl);
        part(g, tb * .55, .02, .022, x, .15 + k * .22 + .15, zf - .004, M.stahlDunkel);
      }
    } else {
      part(g, tb - .02, .65, .02, x, .15, zf + .012, M.stahl);
      part(g, .022, .32, .024, x + tb / 2 - .05, .38, zf - .006, M.stahlDunkel);  // Griffleiste
    }
  }
  part(g, w + .02, .04, d + .02, 0, .84, 0, o.granit ? M.granit : M.stahl);       // Arbeitsplatte
  if (o.granit) part(g, w + .02, .2, .03, 0, .88, d / 2 - .005, M.granit);        // 200 mm Aufkantung

  // Aufsatzkühlvitrine auf der Fensterseite
  const vz = d / 2 - o.vt / 2 - .05, y0 = .88, wanne = .2, technik = .24;
  part(g, o.vb, wanne, o.vt, 0, y0, vz, M.stahl);
  part(g, technik - .04, .1, .01, o.vb / 2 - technik / 2, y0 + .05, vz - o.vt / 2 - .005, G.lamellen);
  part(g, .05, .02, .004, o.vb / 2 - technik / 2, y0 + .165, vz - o.vt / 2 - .006, G.display);
  const n = o.behaelter, bb = (o.vb - technik - .04) / n;
  for (let i = 0; i < n; i++) {
    const x = -o.vb / 2 + .02 + bb * (i + .5);
    part(g, bb - .012, .012, o.vt - .05, x, y0 + wanne - .006, vz, M.stahlDunkel);            // Behälterrand
    part(g, bb - .035, .012, o.vt - .075, x, y0 + wanne - .001, vz, farbe(BELAG[(i * 3 + n) % BELAG.length]));
  }
  if (o.glas) {                                             // Glasaufbau mit Pfosten
    const gh = o.vh - wanne;
    [-1, 1].forEach(a => [-1, 1].forEach(b => part(g, .012, gh, .012, a * (o.vb / 2 - .01), y0 + wanne, vz + b * (o.vt / 2 - .01), M.stahl)));
    part(g, o.vb, .006, o.vt, 0, y0 + o.vh, vz, M.glas);
    part(g, o.vb, gh, .006, 0, y0 + wanne, vz + o.vt / 2 - .004, M.glas);
    [-1, 1].forEach(a => part(g, .006, gh, o.vt, a * (o.vb / 2 - .004), y0 + wanne, vz, M.glas));
  } else {                                                  // Edelstahldeckel, aufgeklappt
    const deckel = new THREE.Group(); deckel.position.set(0, y0 + wanne, vz + o.vt / 2); deckel.rotation.x = 1.15; g.add(deckel);
    part(deckel, o.vb - technik, .012, o.vt - .02, -technik / 2, 0, -(o.vt - .02) / 2, M.stahl);
  }
  collide(px1, py1, px2, py2);
  return g;
}

// ----- Zwei Durchlauföfen Moretti T64E übereinander auf Untergestell 600 mm (Maße nach Datenblatt) -----
// Je Backkammer: Korpus 600 x 419 x 740 mm + Tür 60 mm, Modulhöhe 480 mm, Band 406 mm breit,
// Gesamtlänge 1234 mm (+250 mm Pizzaablage am Auslauf), Bandhöhe 787 / 1267 mm, Gesamthöhe 1560 mm.
const tBlackBar = (() => {
  const c = document.createElement('canvas'); c.width = 512; c.height = 88;
  const k = c.getContext('2d');
  k.fillStyle = '#0a0a0b'; k.fillRect(0, 0, 512, 88);
  k.fillStyle = '#f4f4f4'; k.font = 'bold 26px Arial, sans-serif'; k.textBaseline = 'middle';
  k.fillText('MORETTI', 330, 33); k.fillText('FORNI', 330, 59);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
})();
const mBlackBar = new THREE.MeshStandardMaterial({ map: tBlackBar, roughness: .25, metalness: .2 });
function tunneloefen(pxm, pym) {
  const g0 = grp(pxm, pym);
  const g = new THREE.Group(); g.rotation.y = Math.PI; g0.add(g);   // Front (Tür) zeigt nach Norden zur Bedienseite; +x = rechts vom Bediener
  const bx = .118, bz = -.03, BW = .6, BD = .74, zb = .111;         // Korpusmitte, Korpusmaße, Bandmitte (289 mm hinter der Front)

  // Untergestell: Rollen, Beine, geschlossen mit zwei Edelstahltüren
  [-1, 1].forEach(a => [-1, 1].forEach(b => { rolle(g, bx + a * .27, bz + b * .315); part(g, .04, .47, .04, bx + a * .27, .105, bz + b * .315, M.stahl); }));
  part(g, BW - .02, .03, .67, bx, .107, bz, M.stahl);
  part(g, BW + .02, .04, .7, bx, .56, bz, M.stahl);
  part(g, BW - .08, .42, .012, bx, .137, bz - .325, M.stahl);
  [-1, 1].forEach(a => part(g, .012, .42, .6, bx + a * .275, .137, bz, M.stahl));
  [-1, 1].forEach(a => {
    part(g, .255, .415, .018, bx + a * .131, .14, bz + .33, M.stahl);
    part(g, .014, .13, .02, bx + a * .03, .37, bz + .348, M.stahlDunkel);
  });

  [0, 1].forEach(i => {
    const y0 = .6 + i * .48, yb = y0 + .058, yBand = y0 + .187;
    [-1, 1].forEach(a => [-1, 1].forEach(b => cyl(g, .021, .058, bx + a * .25, y0 + .029, bz + b * .32, M.stahlDunkel)));   // Stellfüße Ø 42
    part(g, BW, .419, BD, bx, yb, bz, M.stahl);                                        // Backkammer
    part(g, BW + .014, .018, BD + .014, bx, yb + .403, bz, M.stahl);                   // Deckblech
    part(g, BW - .012, .392, .05, bx, yb + .012, .366, M.stahl);                       // Tür, links angeschlagen
    part(g, .012, .3, .012, bx - .3 + .004, yb + .06, .372, M.stahlDunkel);            // Scharnierseite
    const bar = new THREE.Mesh(new THREE.PlaneGeometry(.47, .08), mBlackBar);          // BlackBar mit Schriftzug
    bar.position.set(bx - .3 + .006 + .235, yb + .175, .3925); g.add(bar);

    [-1, 1].forEach(a => {
      part(g, .01, .08, .44, bx + a * .301, yBand, zb, G.gummi);                       // Tunnelöffnung, max. 80 mm
      part(g, .012, .17, .45, bx + a * .305, yBand + .082, zb, M.stahl);               // verstellbare Blende
      [-1, 1].forEach(b => cyl(g, .012, .03, bx + a * .322, yBand + .21, zb + b * .13, G.kunststoff, 'x'));
      part(g, .3, .014, .43, bx + a * .455, yBand - .07, zb, M.stahlDunkel);           // Krümelblech
      cyl(g, .019, .42, bx + a * .6, yBand - .014, zb, M.stahl, 'z');                  // Umlenkwelle
    });
    part(g, 1.2, .012, .406, bx, yBand - .012, zb, G.band);                            // Transportband 406 mm
    [-1, 1].forEach(b => part(g, 1.221, .042, .015, bx, yBand - .034, zb + b * .2105, M.stahl));
    part(g, .25, .012, .43, -.617, yBand - .024, zb, M.stahl);                         // Pizzaablage +250 mm am Auslauf
    part(g, .012, .045, .43, -.736, yBand - .024, zb, M.stahl);
    [-1, 1].forEach(b => part(g, .25, .03, .012, -.617, yBand - .024, zb + b * .215, M.stahl));

    // Bedienteil vorne links, zurückgesetzt über dem Auslauf: vier Anzeigen, Tasten
    const cx = bx - .3 - .085, yp = yb + .255, zp = -.12;
    part(g, .17, .16, .28, cx, yp, zp - .14, M.stahl);
    part(g, .15, .135, .006, cx, yp + .012, zp + .002, G.kunststoff);
    [0, 1].forEach(r => [0, 1].forEach(s => part(g, .036, .02, .004, cx - .045 + s * .044, yp + .1 - r * .032, zp + .006, G.displayRot)));
    cyl(g, .017, .012, cx + .045, yp + .09, zp + .008, M.stahl, 'z');
    [0, 1, 2, 3].forEach(n => part(g, .02, .014, .004, cx - .05 + n * .033, yp + .032, zp + .006, n === 3 ? farbe(0x2fa84f) : M.stahlDunkel));
  });
  collide(pxm - 96, pym - 52, pxm + 96, pym + 52);
}

// ----- Kühlzelle mit Tür, Hebelgriff, Scharnieren und Stopfer-Aggregat -----
function kuehlzelle(px1, py1, px2, py2, hoehe, tuerZ, aggX) {
  const w = (px2 - px1) / S, d = (py2 - py1) / S;
  const g = grp((px1 + px2) / 2, (py1 + py2) / 2);
  const fugen = tex(256, 16, (c) => { c.fillStyle = '#f3f4f5'; c.fillRect(0, 0, 256, 16); c.fillStyle = '#b9bcc0'; for (let x = 0; x < 256; x += 51) c.fillRect(x, 0, 2, 16); });
  const wand = new THREE.MeshStandardMaterial({ map: fugen, roughness: .35, metalness: .15 });
  part(g, w, .06, d, 0, 0, 0, M.stahlDunkel);                                   // Bodenrahmen
  part(g, w, hoehe - .06, d, 0, .06, 0, wand);
  [-1, 1].forEach(a => [-1, 1].forEach(b => part(g, .035, hoehe - .06, .035, a * (w / 2 - .01), .06, b * (d / 2 - .01), G.alu)));   // Eckprofile
  part(g, w + .01, .04, d + .01, 0, hoehe - .04, 0, G.alu);
  // Tür auf der Westseite, Lichtmaß 800 x 1900
  const xw = -w / 2;
  part(g, .02, 2.0, .96, xw - .008, .06, tuerZ, G.gummi);                       // Dichtungsrahmen
  part(g, .06, 1.92, .88, xw - .035, .1, tuerZ, G.lack);                        // Türblatt
  part(g, .008, .3, .86, xw - .068, .1, tuerZ, G.alu);                          // Trittschutz
  [.35, 1.05, 1.75].forEach(y => part(g, .03, .12, .05, xw - .04, y, tuerZ - .47, G.alu));   // Scharniere
  part(g, .05, .06, .06, xw - .08, 1.02, tuerZ + .36, G.alu);                   // Hebelgriff
  part(g, .03, .32, .035, xw - .115, .86, tuerZ + .36, M.stahl);
  part(g, .012, .09, .12, xw - .006, 1.55, tuerZ + .6, G.kunststoff);           // Thermometer
  part(g, .004, .035, .07, xw - .013, 1.58, tuerZ + .6, G.display);
  // Aggregat auf der Südseite, oben
  part(g, .42, .78, .34, aggX, hoehe - .95, d / 2 + .17, G.lack);
  part(g, .34, .4, .01, aggX, hoehe - .55, d / 2 + .342, G.lamellen);
  part(g, .12, .05, .01, aggX, hoehe - .82, d / 2 + .342, G.kunststoff);
  part(g, .07, .025, .004, aggX, hoehe - .808, d / 2 + .349, G.display);
  collide(px1, py1, px2, py2);
  colliders.push([X((px1 + px2) / 2) + aggX - .21, Z(py2), X((px1 + px2) / 2) + aggX + .21, Z(py2) + .34]);
}

// ----- Getränkekühlschrank mit Glastür, beleuchtetem Innenraum und Flaschen -----
// Flaschenform als Drehkörper: Bauch, Schulter, Hals, Deckel
const flascheGeo = new THREE.LatheGeometry([[0, 0], [.03, 0], [.032, .01], [.032, .115], [.026, .145], [.0125, .175], [.0125, .2], [.015, .203], [.015, .215], [0, .215]].map(([x, y]) => new THREE.Vector2(x, y)), 12).translate(0, -.105, 0);
const flascheMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .25, metalness: .1 });
function getraenkeKS(px1, py1, px2, py2, hoehe = 2.0) {
  const w = (px2 - px1) / S, d = (py2 - py1) / S;
  const g = grp((px1 + px2) / 2, (py1 + py2) / 2);
  const k = G.kunststoff, zt = d / 2;                       // Tür nach Süden (zum Raum)
  part(g, w, .14, d, 0, 0, 0, k);                           // Sockel mit Gitter
  part(g, w - .08, .08, .008, 0, .03, zt + .002, G.lamellen);
  part(g, w, .2, d, 0, hoehe - .2, 0, k);                   // Kopf mit Leuchtblende
  part(g, w - .06, .14, .008, 0, hoehe - .17, zt + .002, G.rotLack);
  part(g, .03, hoehe - .34, d, -w / 2 + .015, .14, 0, k); part(g, .03, hoehe - .34, d, w / 2 - .015, .14, 0, k);
  part(g, w - .06, hoehe - .34, .012, 0, .14, -d / 2 + .02, G.innen);   // helle Rückwand (Innenbeleuchtung)
  const farben = [0x2b1608, 0xd96a12, 0x1f7a3a, 0xc8161d, 0xe9e2c8, 0x2b1608, 0x3a8fd0];
  const proBoden = Math.floor((w - .1) / .075), reihen = 2, boeden = 5;
  const fl = new THREE.InstancedMesh(flascheGeo, flascheMat, proBoden * reihen * boeden);
  const o3 = new THREE.Object3D(), c = new THREE.Color();
  let nr = 0;
  for (let b = 0; b < boeden; b++) {
    const y = .2 + b * (hoehe - .5) / boeden;
    part(g, w - .07, .012, d - .1, 0, y, 0, M.stahl);                  // Rostboden
    for (let r = 0; r < reihen; r++) for (let i = 0; i < proBoden; i++) {
      o3.position.set(-w / 2 + .09 + i * .075, y + .118, zt - .12 - r * .09); o3.updateMatrix();
      fl.setMatrixAt(nr, o3.matrix); fl.setColorAt(nr++, c.setHex(farben[(b * 2 + Math.floor(i / 2)) % farben.length]));
    }
  }
  g.add(fl);
  part(g, w - .04, hoehe - .36, .006, 0, .15, zt - .005, M.glas);      // Glastür
  part(g, .03, hoehe - .36, .03, -w / 2 + .03, .15, zt, k); part(g, .03, hoehe - .36, .03, w / 2 - .03, .15, zt, k);
  part(g, .02, .5, .03, w / 2 - .07, .85, zt + .03, M.stahl);          // Griff
  collide(px1, py1, px2, py2);
}

// ----- Regal mit sechs Pizza-Transporttaschen (40 cm, beheizt) -----
function taschenRegal(px1, py1, px2, py2) {
  const w = (px2 - px1) / S, d = (py2 - py1) / S;
  const g = grp((px1 + px2) / 2, (py1 + py2) / 2);
  part(g, w, .1, d, 0, 0, 0, G.kunststoff);                             // Sockel
  [-1, 1].forEach(a => [-1, 1].forEach(b => part(g, .025, 1.72, .025, a * (w / 2 - .013), .1, b * (d / 2 - .013), G.alu)));
  for (let i = 0; i < 6; i++) {
    const y = .13 + i * .275;
    part(g, w - .04, .25, d - .04, 0, y, 0, G.stoff);                   // Tasche
    part(g, w - .03, .03, .01, 0, y + .2, -d / 2 + .012, G.gummi);      // Klappe
    part(g, .12, .06, .004, 0, y + .09, -d / 2 + .016, G.lack);         // Logo-Etikett
  }
  part(g, w, .09, d, 0, 1.78, 0, G.kunststoff);                         // Technikmodul / Deckel
  part(g, .06, .025, .004, 0, 1.815, -d / 2 - .002, G.display);
  collide(px1, py1, px2, py2);
}

// ----- Spülenschrank mit zwei eingelassenen Becken, Schiebetüren und Armatur -----
function spuelenschrank(px1, py1, px2, py2) {
  const w = (px2 - px1) / S, d = (py2 - py1) / S;           // w = Tiefe (an der Westwand), d = Länge
  const g = grp((px1 + px2) / 2, (py1 + py2) / 2);
  [-1, 1].forEach(a => [-1, 1].forEach(b => fuss(g, a * (w / 2 - .05), b * (d / 2 - .06))));
  part(g, w - .02, .66, d - .02, -.01, .14, 0, M.stahl);                // Unterbau
  part(g, .012, .6, d / 2 + .02, w / 2 - .012, .17, -d / 4 + .02, M.stahl);     // Schiebetüren (zum Raum, Ost)
  part(g, .012, .6, d / 2 + .02, w / 2 - .002, .17, d / 4 - .02, M.stahl);
  part(g, .012, .1, .03, w / 2 + .008, .45, -.06, G.gummi); part(g, .012, .1, .03, w / 2 + .012, .45, .06, G.gummi);
  // Abdeckung als Rahmen um die Becken, dazu Abtropffläche
  const yT = .9, bw = .4, bd = .5, zA = -d / 2 + .1 + bd / 2, zB = zA + bd + .08;
  part(g, w, .05, .1, 0, .85, -d / 2 + .05, M.stahl);
  part(g, w, .05, .08, 0, .85, zA + bd / 2 + .04, M.stahl);
  part(g, w, .05, d / 2 - (zB + bd / 2), 0, .85, (zB + bd / 2 + d / 2) / 2, M.stahl);         // Abtropffläche
  part(g, (w - bw) / 2, .05, 2 * bd + .08, -w / 2 + (w - bw) / 4, .85, (zA + zB) / 2, M.stahl);
  part(g, (w - bw) / 2, .05, 2 * bd + .08, w / 2 - (w - bw) / 4, .85, (zA + zB) / 2, M.stahl);
  mulde(g, 0, zA, bw, bd, .25, yT); mulde(g, 0, zB, bw, bd, .25, yT);
  part(g, .02, .06, d, -w / 2 + .01, .9, 0, M.stahl);                   // Aufkantung hinten
  schwanenhals(g, -w / 2 + .07, .9, (zA + zB) / 2, 0);
  const brause = new THREE.Mesh(new THREE.TorusGeometry(.09, .01, 8, 16, Math.PI), M.stahl);
  brause.position.set(-w / 2 + .16, 1.16, (zA + zB) / 2); g.add(brause);
  cyl(g, .018, .09, -w / 2 + .25, 1.12, (zA + zB) / 2, G.kunststoff);
  collide(px1, py1, px2, py2);
}

// ----- Handwaschbecken mit Kniebedienung, Rückwand, Armatur und Seifenspender -----
function handwaschbecken(px, py, wandZ) {    // wandZ: -1 = Wand im Norden, 1 = Wand im Süden
  const g = grp(px, py), s = wandZ;
  part(g, .4, .34, .015, 0, .84, s * .195, M.stahl);                    // Rückwand
  part(g, .4, .26, .38, 0, .58, 0, M.stahl);                            // Korpus
  cyl(g, .16, .012, 0, .842, -s * .01, M.stahlDunkel);                  // Beckenrand
  cyl(g, .14, .006, 0, .846, -s * .01, G.gummi);                        // dunkle Mulde
  part(g, .3, .16, .012, 0, .6, -s * .195, M.stahlDunkel);              // Knieplatte
  schwanenhals(g, 0, .84, s * .13, -s);
  part(g, .07, .14, .06, .13, 1.0, s * .16, G.lack);                    // Seifenspender
  collide(px - 26, py - 26, px + 26, py + 26);
}

// ----- Kleingeräte auf den Arbeitstischen -----
function aufschnittmaschine(g, x, y, z) {
  part(g, .4, .09, .46, x, y, z, G.alu);
  part(g, .16, .2, .22, x - .08, y + .09, z + .08, G.alu);              // Motorgehäuse
  const messer = cyl(g, .1375, .008, x + .02, y + .23, z - .02, M.stahl, 'x'); messer.rotation.y = .5;
  const schutz = new THREE.Mesh(new THREE.TorusGeometry(.14, .012, 8, 24, Math.PI * 1.3), G.alu);
  schutz.position.set(x + .02, y + .23, z - .02); schutz.rotation.y = Math.PI / 2 + .5; g.add(schutz);
  const schlitten = part(g, .2, .012, .22, x + .12, y + .15, z - .1, M.stahl); schlitten.rotation.z = -.5;
  cyl(g, .018, .03, x - .17, y + .07, z - .2, G.kunststoff, 'z');
}
function waage(g, x, y, z) {
  part(g, .33, .07, .315, x, y, z, G.lack);
  part(g, .295, .012, .22, x, y + .075, z + .03, M.stahl);
  part(g, .2, .04, .006, x, y + .018, z - .158, G.kunststoff);
  part(g, .14, .022, .004, x, y + .027, z - .162, G.display);
}
function teigabrunder(px, py) {
  const g = grp(px, py);
  [-1, 1].forEach(a => [-1, 1].forEach(b => fuss(g, a * .17, b * .28, .08)));
  part(g, .43, .62, .655, 0, .08, 0, M.stahl);
  cyl(g, .19, .1, 0, .75, .04, M.stahlDunkel);                          // Wirktrommel
  cyl(g, .15, .012, 0, .806, .04, G.gummi);
  part(g, .12, .1, .1, 0, .8, -.2, M.stahl);                            // Einwurf
  part(g, .16, .1, .008, 0, .5, .331, G.kunststoff);                    // Bedienfeld
  part(g, .05, .025, .004, -.03, .545, .337, G.display);
  cyl(g, .02, .02, .05, .55, .34, G.rotLack, 'z');                      // Not-Aus
  collide(px - 28, py - 43, px + 28, py + 43);
}

// =====================================================================
// Aufstellung
// =====================================================================
// ----- 35.01 Thekentisch (verschoben); die Verkleidung im GIAZZO-Look folgt weiter unten -----
stahltisch(606, 481, 697, 740, .85, false);

// ----- Zwei Getränkekühlschränke an der Rückwand (rote Rechtecke; Deutung) -----
getraenkeKS(796, 478, 874, 556);
getraenkeKS(878, 478, 956, 556);

// ----- Ofenzeile, von der Theke zur Treppe: vorhandener Pizzatisch, Tunnelöfen, Salat-Kühltisch, Arbeitstisch -----
kuehltisch(831, 686, 1088, 786, { granit: true, tueren: 3, schubladen: true, vb: 1.9, vt: .36, vh: .46, glas: true, behaelter: 8 });     // vorh. Pizzatisch
tunneloefen(1184, 736);                                                                                                               // 13 auf 08
kuehltisch(1280, 690, 1514, 782, { granit: false, tueren: 3, vb: 1.505, vt: .395, vh: .46, glas: true, behaelter: 6 });                // 7.02.1 + 33: Salate
stahltisch(1518, 690, 1584, 782);                                                                                                      // 02 Arbeitstisch 500 x 700

// ----- Transporttaschen an der Treppe (Quadrat mit Kreuz; Deutung) -----
taschenRegal(1583, 628, 1629, 680);

// ----- Küche -----
spuelenschrank(1080, 267, 1159, 466);                        // 06
handwaschbecken(1112, 504, -1);                              // 03
handwaschbecken(1273, 519, 1);                               // 03.1
teigabrunder(1277, 248);                                     // 25
{ // 05 Arbeitstisch, jetzt quer zur Nordwand; darauf Aufschnittmaschine 22 und Portionswaagen 23
  const g = stahltisch(1329, 218, 1417, 467);
  aufschnittmaschine(g, 0, .85, -.68);
  waage(g, 0, .85, -.1); waage(g, 0, .85, .35);
}
kuehlzelle(1601, 239, 1861, 473, 2.18, -.42, .55);           // 34: 2,00 x 1,80 m, Aggregat 37 an der Südseite Ost
// Die Teigknetmaschine 21 ist gestrichen (Notausgang und Weg zum Müll bleiben frei); ein neuer Standort ist nicht eingezeichnet.

// =====================================================================
// GIAZZO CI – Look nach den Renderings: Betonoptik, Anthrazit-Boden, Trapezdecke,
// roter Unterzug, Logo-Wand, Poster, Neon, Edelstahl-Möbel mit Rot, Olivenbäume.
// Gehört zur Planungsvariante (moebelPlan / collPlan sind hier noch aktiv).
// =====================================================================
const giazzoRot = '#c8161d';
function wort(g, text, x, y, w, h) {       // zeichnet das Wort exakt in die Box (y = Oberkante), schmal und fett
  g.save();
  g.font = "900 100px 'Arial Black', 'Helvetica Neue', Arial, sans-serif";
  g.textBaseline = 'alphabetic';
  const m = g.measureText(text), l = m.actualBoundingBoxLeft, bw = m.actualBoundingBoxRight + l;
  g.translate(x, y + h);
  g.scale(w / bw, h / m.actualBoundingBoxAscent);
  g.fillText(text, l, 0);
  g.restore();
}
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
// Logo gestapelt (Original): oben angeschnitten, Mitte voll, unten angeschnitten
const logo3Tex = farbe => canvasTex(1024, 700, (g) => {
  g.fillStyle = farbe;
  g.save(); g.beginPath(); g.rect(0, 10, 1024, 160); g.clip(); wort(g, 'GIAZZO', 20, 10, 984, 380); g.restore();
  wort(g, 'GIAZZO', 20, 184, 984, 380);
  g.save(); g.beginPath(); g.rect(0, 578, 1024, 106); g.clip(); wort(g, 'GIAZZO', 20, 304, 984, 380); g.restore();
});
const tLogo3 = logo3Tex(giazzoRot), tLogo3Weiss = logo3Tex('#ffffff');
const tLogo1 = canvasTex(1024, 400, (g) => { g.fillStyle = giazzoRot; wort(g, 'GIAZZO', 20, 10, 984, 380); });
const tKarte = canvasTex(128, 192, (g) => { g.fillStyle = '#fff'; g.fillRect(0, 0, 128, 192); g.fillStyle = giazzoRot; wort(g, 'GIAZZO', 18, 60, 92, 50); });
// Menütafel (Inhalte aus dem Rendering übernommen)
const MENUE = [
  ['PIZZE', 340, [['Margherita', '9,50'], ['Diavola', '11,50'], ['Prosciutto e Funghi', '12,50'], ['Quattro Formaggi', '13,00'], ['Ortolana', '12,00'], ['Tonno e Cipolla', '12,50']]],
  ['SPECIALI', 340, [['Giazzo', '15,00'], ['Burrata', '15,50'], ['Calabrese', '14,50'], ['Tartufo', '16,50'], ['Salsiccia e Friarielli', '15,50'], ['Mortadella', '15,00']]],
  ['ANTIPASTI', 340, [['Bruschetta', '6,50'], ['Caprese', '9,00'], ['Prosciutto e Melone', '11,50'], ['Bresaola', '12,50'], ['Mix di Formaggi', '12,00'], ['Olive Miste', '5,50']]],
  ['INSALATE', 320, [['Mista', '7,50'], ['Caprese', '9,50'], ['Cesar', '12,50'], ['Mediterranea', '11,50'], ['Tonno', '12,50'], ['Pollo', '13,00']]],
  ['DOLCI', 260, [['Tiramisù', '6,50'], ['Panna Cotta', '6,00'], ['Cannoli', '6,50'], ['Gelato', '5,50']]],
  ['BEVANDE', 260, [['Acqua 0,5 l', '2,00'], ['Bibite', '3,50'], ['Birra', '5,00'], ['Vino al calice', '5,50']]],
];
const C = {
  rot: new THREE.MeshStandardMaterial({ color: 0xc8161d, roughness: .45 }),
  neon: new THREE.MeshBasicMaterial({ color: 0xff4a36 }),
  beton: new THREE.MeshStandardMaterial({ color: 0xa9a59f, roughness: 1 }),
  olive: new THREE.MeshStandardMaterial({ color: 0x77803f, roughness: .9, flatShading: true }),
  stamm: new THREE.MeshStandardMaterial({ color: 0x6b5a45, roughness: 1 }),
  gruen: new THREE.MeshStandardMaterial({ color: 0x7c9a3c, roughness: .9, flatShading: true }),
  spotLicht: new THREE.MeshBasicMaterial({ color: 0xffe9c4 }),
};
function bild(t, w, h, transparent = false) {
  const o = { map: t, transparent, polygonOffset: true, polygonOffsetFactor: -2 };
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h),
    transparent ? new THREE.MeshBasicMaterial(o) : new THREE.MeshStandardMaterial({ ...o, roughness: .7 }));
}

// ----- Logo-Wand im Kundenbereich (Rückwand) -----
{
  const m = bild(tLogo3, 2.1, 2.1 * 700 / 1024, true);
  m.position.set(X(300), 1.98, Z(476) + .006);
  moebelPlan.add(m);
}
// ----- Neonröhren (rot) neben dem Logo -----
[478, 504].forEach(p => {
  const g = grp(p, 478);
  part(g, .06, 1.42, .02, 0, 1.04, 0, C.rot);
  cyl(g, .018, 1.3, 0, 1.75, .03, C.neon);
});
{
  const l = new THREE.PointLight(0xff3a26, 2.2, 3.5, 1.6);
  l.position.set(X(491), 1.75, Z(476) + .35); moebelPlan.add(l);
}
// ----- Poster an den Pfeilern der Fensterfront (zum Raum hin) -----
{
  const lader = new THREE.TextureLoader();
  const z = Z(907);                                        // Innenseite der Pfeiler
  // xMitte in Metern, von innen gesehen
  const poster = (nr, xMitte, yUnten, w, h) => {
    const t = lader.load(`./assets/poster${nr}.jpg`); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    const rahmen = new THREE.Mesh(new THREE.BoxGeometry(w + .04, h + .04, .025), M.schwarz);
    rahmen.position.set(xMitte, yUnten + h / 2, z - .0125);
    const b = bild(t, w, h); b.rotation.y = Math.PI; b.position.set(xMitte, yUnten + h / 2, z - .027);
    moebelPlan.add(rahmen, b);
  };
  const p1 = X((80 + 258) / 2), p2 = X((570 + 748) / 2), p3 = X((1060 + 1246) / 2);
  poster(1, p1 + .22, 1.4, .78, .96); poster(3, p1 - .42, 1.87, .40, .49);
  poster(5, p2 + .28, 1.45, .70, .84); poster(2, p2 - .38, 1.8, .50, .42);
  poster(4, p3, 1.75, 1.06, .40);
}
// ----- Theke: Edelstahlfront mit Logo, rote Platte, Menütafel darüber -----
{
  box(598, 476, 604, 746, 0, 1.05, M.stahl, { in: moebelPlan });
  box(598, 740, 700, 746, 0, 1.05, M.stahl, { in: moebelPlan });
  box(582, 476, 706, 751, 1.05, 1.10, C.rot, { in: moebelPlan, coll: false });     // Platte mit Ablage zur Kundenseite
  box(598, 476, 604, 746, 0, .1, M.sockel, { in: moebelPlan, coll: false });
  const logo = bild(tLogo3, 1.3, 1.3 * 700 / 1024, true);
  logo.position.set(X(598) - .004, .56, Z(611)); logo.rotation.y = -Math.PI / 2;
  moebelPlan.add(logo);
  // Kasse: Bildschirm zur Arbeitsseite, Kundendisplay, Kartenterminal, Bondrucker
  const k = grp(650, 690);
  part(k, .24, .025, .2, 0, 1.10, 0, G.kunststoff);
  part(k, .04, .16, .04, 0, 1.12, 0, G.kunststoff);
  const schirm = part(k, .02, .24, .36, .03, 1.22, 0, G.kunststoff); schirm.rotation.z = -.25;
  const bildfl = part(k, .004, .2, .32, .045, 1.24, 0, G.display); bildfl.rotation.z = -.25;
  part(k, .012, .09, .16, -.05, 1.3, 0, G.kunststoff);              // Kundendisplay
  part(k, .004, .06, .13, -.058, 1.315, 0, G.display);
  part(k, .08, .03, .16, -.3, 1.10, -.25, G.kunststoff);            // Kartenterminal auf der Ablage
  part(k, .05, .004, .07, -.3, 1.131, -.29, G.display);
  part(k, .14, .12, .18, .05, 1.10, .32, G.kunststoff);             // Bondrucker
  // Drei Menü-Bildschirme (43 Zoll, 96 x 54 cm) nebeneinander, von der Decke abgehängt.
  // Vier passen nur als kleinere 32-Zoll-Geräte in die 3,3 m Raumtiefe.
  const TV_B = .96, TV_H = .54, TV_ABSTAND = .03, TV_Y = 2.42;
  const tv = new THREE.Group(); tv.name = 'bildschirme'; moebelPlan.add(tv);
  const xTv = X(592);
  [[0, 1], [2, 3], [4, 5]].forEach((spalten, i) => {
    const t = canvasTex(1024, 576, (g, w, h) => {
      g.fillStyle = '#131313'; g.fillRect(0, 0, w, h);
      spalten.forEach((nr, k) => {
        const [titel, , zeilen] = MENUE[nr], x = 56 + k * 484, breite = 428;
        g.fillStyle = '#e5242b'; wort(g, titel, x, 48, titel.length * 34, 78);
        g.fillStyle = '#e5242b'; g.fillRect(x, 146, breite, 4);
        g.font = "500 33px 'Helvetica Neue', Helvetica, Arial, sans-serif"; g.textBaseline = 'alphabetic';
        zeilen.forEach(([name, preis], z) => {
          const y = 214 + z * 60;
          g.fillStyle = '#f4f4f4'; g.textAlign = 'left'; g.fillText(name, x, y);
          g.textAlign = 'right'; g.fillText(preis + ' €', x + breite, y);
        });
      });
    });
    const zm = Z(476) + .07 + TV_B / 2 + i * (TV_B + TV_ABSTAND);
    const gehaeuse = new THREE.Mesh(new THREE.BoxGeometry(.04, TV_H + .03, TV_B + .03), M.schwarz);
    gehaeuse.position.set(xTv, TV_Y, zm);
    const schirm = new THREE.Mesh(new THREE.PlaneGeometry(TV_B, TV_H), new THREE.MeshBasicMaterial({ map: t }));
    schirm.position.set(xTv - .022, TV_Y, zm); schirm.rotation.y = -Math.PI / 2;
    tv.add(gehaeuse, schirm);
    cyl(tv, .012, H - TV_Y - TV_H / 2, xTv + .03, (H + TV_Y + TV_H / 2) / 2, zm, M.schwarz);
  });
  const schiene = new THREE.Mesh(new THREE.BoxGeometry(.04, .04, 3 * TV_B + 2 * TV_ABSTAND), M.schwarz);
  schiene.position.set(xTv + .03, TV_Y + TV_H / 2 + .05, Z(476) + .07 + (3 * TV_B + 2 * TV_ABSTAND) / 2);
  tv.add(schiene);
}

// ----- Möbel im Kundenbereich -----
function deko(g, y) {       // Kräutertopf, Pfeffermühle, Karte
  cyl(g, .035, .07, -.13, y + .035, 0, M.stahl);
  const b = new THREE.Mesh(new THREE.IcosahedronGeometry(.065, 0), C.gruen); b.position.set(-.13, y + .12, 0); g.add(b);
  cyl(g, .02, .1, 0, y + .05, 0, C.rot);
  const k = new THREE.Mesh(new THREE.PlaneGeometry(.09, .135), new THREE.MeshStandardMaterial({ map: tKarte, side: THREE.DoubleSide }));
  k.position.set(.13, y + .068, 0); k.rotation.x = -.15; g.add(k);
}
function stehtisch(px, py) {
  const g = grp(px, py);
  part(g, .6, .04, .6, 0, 1.03, 0, M.stahl);
  cyl(g, .04, 1.03, 0, .515, 0, M.stahl);
  part(g, .42, .02, .42, 0, 0, 0, M.stahl);
  deko(g, 1.07);
  collide(px - 39, py - 39, px + 39, py + 39);
}
function hocker(px, py) {
  const g = grp(px, py);
  cyl(g, .17, .04, 0, .72, 0, M.stahl);
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b]) => cyl(g, .013, .7, a * .13, .35, b * .13, M.stahl));
  const ring = new THREE.Mesh(new THREE.TorusGeometry(.185, .01, 6, 24).rotateX(Math.PI / 2), M.stahl);
  ring.position.y = .26; g.add(ring);
  collide(px - 22, py - 22, px + 22, py + 22);
}
function esstisch(px1, py1, px2, py2) {
  const w = (px2 - px1) / S, d = (py2 - py1) / S;
  const g = grp((px1 + px2) / 2, (py1 + py2) / 2);
  part(g, w, .04, d, 0, .71, 0, M.stahl);
  cyl(g, .04, .71, 0, .355, 0, M.stahl);
  part(g, .42, .02, .42, 0, 0, 0, M.stahl);
  deko(g, .75);
  collide(px1, py1, px2, py2);
}
function klappstuhl(px, py, rot) {
  const g = grp(px, py, rot);
  part(g, .4, .035, .38, 0, .44, 0, C.rot);
  part(g, .4, .2, .02, 0, .66, -.2, C.rot);
  [-.2, .2].forEach(x => {
    const hinten = cyl(g, .011, .9, x, .44, -.12, M.stahl); hinten.rotation.x = -.18;
    const vorn = cyl(g, .011, .52, x, .23, .08, M.stahl); vorn.rotation.x = .5;
  });
  collide(px - 26, py - 26, px + 26, py + 26);
}
const blattGeo = new THREE.PlaneGeometry(.055, .016);
const blattMat = new THREE.MeshStandardMaterial({ color: 0xffffff, side: THREE.DoubleSide, roughness: .7 });
function olivenbaum(px, py, hoehe = 1.75) {
  const g = grp(px, py);
  let s = px * 7 + py;                                  // feste Zufallsfolge, damit der Baum immer gleich aussieht
  const zufall = () => (s = (s * 16807) % 2147483647) / 2147483647;
  // Topf mit Rand und Erde
  const topf = new THREE.Mesh(new THREE.CylinderGeometry(.2, .16, .42, 28), C.beton); topf.position.y = .21; g.add(topf);
  const rand = new THREE.Mesh(new THREE.TorusGeometry(.2, .012, 8, 28).rotateX(Math.PI / 2), C.beton); rand.position.y = .42; g.add(rand);
  cyl(g, .185, .01, 0, .405, 0, C.stamm);
  // Stamm und Äste
  const kroneY = hoehe - .32, astY = hoehe - .72;
  const stamm = new THREE.Mesh(new THREE.CylinderGeometry(.014, .026, astY - .4, 8), C.stamm);
  stamm.position.y = .4 + (astY - .4) / 2; stamm.rotation.z = .03; g.add(stamm);
  const hoch = new THREE.Vector3(0, 1, 0), von = new THREE.Vector3(0, astY, 0), nach = new THREE.Vector3();
  for (let i = 0; i < 7; i++) {
    const a = i / 7 * 6.283 + zufall(), r = .12 + zufall() * .16;
    nach.set(Math.cos(a) * r, kroneY - .15 + zufall() * .4, Math.sin(a) * r);
    const l = von.distanceTo(nach);
    const ast = new THREE.Mesh(new THREE.CylinderGeometry(.004, .009, l, 5), C.stamm);
    ast.position.copy(von).add(nach).multiplyScalar(.5);
    ast.quaternion.setFromUnitVectors(hoch, nach.clone().sub(von).normalize());
    g.add(ast);
  }
  // Laub: viele schmale Blätter in einer lockeren Krone, in Olivgrün bis Silbergrün
  const N = 900, laub = new THREE.InstancedMesh(blattGeo, blattMat, N);
  const d = new THREE.Object3D(), farbe = new THREE.Color();
  for (let i = 0; i < N; i++) {
    const u = zufall() * 2 - 1, a = zufall() * 6.283, rr = Math.pow(zufall(), .4), q = Math.sqrt(1 - u * u);
    d.position.set(Math.cos(a) * q * rr * .34, kroneY + u * rr * .4, Math.sin(a) * q * rr * .34);
    d.rotation.set(zufall() * 6.283, zufall() * 6.283, zufall() * 6.283);
    d.scale.setScalar(.7 + zufall() * .8);
    d.updateMatrix(); laub.setMatrixAt(i, d.matrix);
    farbe.setHSL(.2 + zufall() * .07, .28 + zufall() * .2, .12 + zufall() * .16); laub.setColorAt(i, farbe);
  }
  g.add(laub);
  collide(px - 26, py - 26, px + 26, py + 26);
}
stehtisch(240, 521); hocker(214, 596); hocker(268, 596);
stehtisch(400, 521); hocker(374, 596); hocker(428, 596);
esstisch(345, 832, 436, 905);
klappstuhl(302, 868, Math.PI / 2);
klappstuhl(479, 868, -Math.PI / 2);
olivenbaum(114, 514);
olivenbaum(114, 726, 1.6);

// ----- Decke: Kabeltrassen, Stromschienen mit schwarzen Spots, warmes Licht -----
{
  const d = new THREE.Group(); d.name = 'deckenteile'; moebelPlan.add(d);
  const L = 8.0, x0 = .25;
  [612, 728].forEach(p => {
    const t = new THREE.Mesh(new THREE.BoxGeometry(L, .05, .22), M.stahl);
    t.position.set(x0 + L / 2, 2.87, Z(p)); d.add(t);
  });
  [536, 790].forEach(p => {
    const schiene = new THREE.Mesh(new THREE.BoxGeometry(L, .03, .035), M.schwarz);
    schiene.position.set(x0 + L / 2, 2.9, Z(p)); d.add(schiene);
    for (let x = .7; x < 8.1; x += 1.15) {
      cyl(d, .045, .12, x, 2.8, Z(p), M.schwarz);
      const licht = new THREE.Mesh(new THREE.CircleGeometry(.036, 16).rotateX(Math.PI / 2), C.spotLicht);
      licht.position.set(x, 2.738, Z(p)); d.add(licht);
    }
  });
  // Lichtkegel der Spots an der Rückwand und weiche Lichtflecken am Boden
  const verlauf = (w, h, cx, cy, r) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d'), gr = g.createRadialGradient(cx, cy, 0, cx, cy, r);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.35, 'rgba(255,255,255,.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    return new THREE.CanvasTexture(c);
  };
  const kegelMat = new THREE.MeshBasicMaterial({ map: verlauf(128, 256, 64, 10, 230), color: 0xffcf9a, transparent: true, opacity: .3, blending: THREE.AdditiveBlending, depthWrite: false });
  const bodenMat = new THREE.MeshBasicMaterial({ map: verlauf(128, 128, 64, 64, 64), color: 0xffd9a8, transparent: true, opacity: .13, blending: THREE.AdditiveBlending, depthWrite: false });
  for (let x = .7; x < 8.1; x += 1.15) {
    const k = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 2.1), kegelMat);
    k.position.set(x, 1.72, Z(476) + .04); k.renderOrder = 3; d.add(k);
    [536, 790].forEach(p => {
      const b = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5).rotateX(-Math.PI / 2), bodenMat);
      b.position.set(x, .008, Z(p)); b.renderOrder = 3; d.add(b);
    });
  }
  // Schein der Neonröhren
  const schein = new THREE.SpriteMaterial({ map: verlauf(64, 64, 32, 32, 32), color: 0xff2a14, transparent: true, opacity: .6, blending: THREE.AdditiveBlending, depthWrite: false });
  [478, 504].forEach(p => { const sp = new THREE.Sprite(schein); sp.scale.set(.6, 2.0, 1); sp.position.set(X(p), 1.75, Z(478) + .06); d.add(sp); });
  [1.6, 4.4, 7.2].forEach(x => {
    const l = new THREE.PointLight(0xffe0b8, 5.5, 7.5, 1.6);
    l.position.set(x, 2.6, Z(690)); moebelPlan.add(l);
  });
}

// ----- Fassade nach dem Außenfoto: rotes Band mit Schriftzug, rot-weiße Karofliesen, Logos auf den Scheiben -----
{
  const f = new THREE.Group(); f.name = 'fassade'; moebelPlan.add(f);
  const B0 = STURZ, B1 = STURZ + 1.0, TIEFE = 32;              // Band: 1,0 m hoch, 25 cm vor der Fassade
  // rotes Band Süd- und Westseite, darunter warmes Lichtband
  const bandRot = new THREE.MeshStandardMaterial({ color: 0xc8161d, emissive: 0xc8161d, emissiveIntensity: .5, roughness: .5 });   // leuchtet leicht, wie das beleuchtete Band
  box(40, 980, 1905, 980 + TIEFE, B0, B1, bandRot, { in: f, coll: false });
  box(40, 430, 72, 980, B0, B1, bandRot, { in: f, coll: false });
  const lichtband = new THREE.MeshBasicMaterial({ color: 0xffb27a });
  box(40, 1006, 1905, 1012, B0 - .03, B0, lichtband, { in: f, coll: false });
  box(40, 430, 46, 1012, B0 - .03, B0, lichtband, { in: f, coll: false });
  // Schriftzug Südseite
  const lang = (1905 - 40) / S;
  const tSued = canvasTex(4096, Math.round(4096 / lang), (g, w, h) => {
    g.fillStyle = '#fff';
    const hh = h * .58, y = (h - hh) / 2;
    wort(g, 'GIAZZO', w * .5, y, hh * 2.35, hh);
    g.fillRect(w * .5 + hh * 2.35 + 40, h / 2 - 2, 250, 5);
    g.save(); g.font = "italic 500 100px 'Helvetica Neue', Helvetica, Arial, sans-serif"; g.textBaseline = 'middle';
    g.translate(w * .5 + hh * 2.35 + 330, h / 2 + 6); g.scale(.62, .9); g.fillText('the new pizza generation', 0, 0); g.restore();
  });
  const sued = bild(tSued, lang, 1.0, true);
  sued.position.set(X(40) + lang / 2, (B0 + B1) / 2, Z(980 + TIEFE) + .005); f.add(sued);
  // Schriftzug Westseite (Eingang)
  const kurz = (980 - 430) / S;
  const tWest = canvasTex(1024, Math.round(1024 / kurz), (g, w, h) => { g.fillStyle = '#fff'; const hh = h * .58; wort(g, 'GIAZZO', (w - hh * 2.35) / 2, (h - hh) / 2, hh * 2.35, hh); });
  const west = bild(tWest, kurz, 1.0, true);
  west.position.set(X(40) - .005, (B0 + B1) / 2, Z(705)); west.rotation.y = -Math.PI / 2; f.add(west);

  // Karofliesen rot/weiß, 15 x 15 cm
  const tKaro = tex(64, 64, (g) => { g.fillStyle = '#f3f1ec'; g.fillRect(0, 0, 64, 64); g.fillStyle = giazzoRot; g.fillRect(0, 0, 32, 32); g.fillRect(32, 32, 32, 32); });
  const karo = (len, h, u0) => {
    const t = tKaro.clone(); t.needsUpdate = true; t.repeat.set(len / .3, h / .3); t.offset.set(u0 / .3, 0);
    return new THREE.Mesh(new THREE.PlaneGeometry(len, h), new THREE.MeshStandardMaterial({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: .45, roughness: .4, side: THREE.DoubleSide }));
  };
  const karoSued = (px1, px2, y0, y1) => { const m = karo((px2 - px1) / S, y1 - y0, X(px1)); m.position.set(X((px1 + px2) / 2), (y0 + y1) / 2, Z(980) + .006); f.add(m); };
  const karoWest = (py1, py2, y0, y1) => { const m = karo((py2 - py1) / S, y1 - y0, Z(py1)); m.position.set(X(72) - .006, (y0 + y1) / 2, Z((py1 + py2) / 2)); m.rotation.y = -Math.PI / 2; f.add(m); };
  [[72, 258], [570, 748], [1060, 1246], [1553, 1895]].forEach(([a, b]) => karoSued(a, b, 0, B0));
  [[258, 570], [748, 1060], [1246, 1553]].forEach(([a, b]) => karoSued(a, b, 0, BRUEST));
  karoWest(438, 476, 0, B0); karoWest(476, 768, 0, .6); karoWest(897, 980, 0, B0);

  // weißes Logo auf der ersten und dritten Scheibe (wie auf dem Foto; das Pizzamotiv der mittleren fehlt mir als Datei)
  [[258, 570], [1246, 1553]].forEach(([a, b]) => {
    const m = bild(tLogo3Weiss, 1.5, 1.5 * 700 / 1024, true);
    m.material.side = THREE.DoubleSide; m.material.opacity = .92;
    m.position.set(X((a + b) / 2), (BRUEST + STURZ) / 2, Z(954)); f.add(m);
  });
}

masse = masseG;
colliders = collShell;
// =====================================================================
// MASSE
// =====================================================================
function schild(text, xm, y, zm, hoehe = .22, farbe = '#fff2b0') {
  const font = '600 62px -apple-system, Helvetica, Arial, sans-serif';
  const c = document.createElement('canvas');
  let g = c.getContext('2d'); g.font = font;
  c.width = Math.ceil(g.measureText(text).width) + 72; c.height = 128;
  g = c.getContext('2d');
  g.fillStyle = farbe; g.beginPath(); g.roundRect(4, 4, c.width - 8, 120, 24); g.fill();
  g.fillStyle = '#1c1c1c'; g.font = font;
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, c.width / 2, 68);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false }));
  s.scale.set(hoehe * c.width / c.height, hoehe, 1);
  s.position.set(xm, y, zm);
  s.renderOrder = 10;
  masse.add(s);
}
const linMat = new THREE.MeshBasicMaterial({ color: 0xffb400 });
function mass(px1, py1, px2, py2, text, y = .03) {
  const len = Math.hypot(px2 - px1, py2 - py1) / S;
  const entlangX = py1 === py2;
  const m = new THREE.Mesh(new THREE.BoxGeometry(entlangX ? len : .03, .01, entlangX ? .03 : len), linMat);
  m.position.set(X((px1 + px2) / 2), y, Z((py1 + py2) / 2));
  masse.add(m);
  [[px1, py1], [px2, py2]].forEach(([a, b]) => {
    const e = new THREE.Mesh(new THREE.BoxGeometry(entlangX ? .03 : .3, .01, entlangX ? .3 : .03), linMat);
    e.position.set(X(a), y, Z(b)); masse.add(e);
  });
  schild(text, X((px1 + px2) / 2), .45, Z((py1 + py2) / 2), .18);
}
schild('Restaurant 41,07 m²', X(600), 2.1, Z(760), .26, '#ffffff');
schild('Küche 15,80 m²', X(1440), 2.1, Z(400), .26, '#ffffff');
mass(650, 476, 650, 907, '3,33 m');
mass(78, 860, 1160, 860, '8,00 m');
mass(1080, 330, 1865, 330, '6,07 m');
mass(1450, 195, 1450, 545, '2,70 m');
mass(1377, 580, 1610, 580, 'ca. 1,79 m');
mass(258, 900, 570, 900, '2,39 m');
mass(748, 900, 1060, 900, '2,40 m');
mass(1246, 900, 1553, 900, '2,37 m');
masse = masseB;
mass(1300, 803, 1300, 907, 'ca. 0,80 m');
mass(1160, 640, 1160, 698, 'ca. 0,45 m');
masse = masseP;
mass(78, 620, 598, 620, 'ca. 4,00 m');
mass(650, 746, 650, 907, 'ca. 1,24 m');
mass(706, 760, 831, 760, 'ca. 0,96 m');
mass(960, 786, 960, 907, 'ca. 0,93 m');
mass(1000, 476, 1000, 686, 'ca. 1,62 m');
mass(1700, 473, 1700, 597, 'ca. 0,95 m');
mass(1420, 330, 1548, 330, 'Notausgang frei');
masse = masseG;
schild('Deckenhöhe 3,00 m (geschätzt)', X(600), 2.6, Z(600), .22, '#ffd27a');

// =====================================================================
// STEUERUNG
// =====================================================================
let yaw = -Math.PI / 2, pitch = 0;
player.position.set(1.0, 0, -1.35);
const keys = new Set();
const hud = document.getElementById('hud');
const canvas = renderer.domElement;

addEventListener('keydown', e => {
  keys.add(e.code);
  if (e.code === 'KeyM') masseAlle.visible = !masseAlle.visible;
  if (e.code === 'KeyB') setVariante(variante === 'bestand' ? 'planung' : 'bestand');
  if (e.code === 'KeyG') setTop(!top);
  if (e.code === 'KeyO') aussen();
  if (e.code === 'KeyC' && variante !== 'bestand') setDecke(!deckeRot);
  if (e.code === 'KeyH') hud.classList.toggle('klein');
});
addEventListener('keyup', e => keys.delete(e.code));
addEventListener('blur', () => keys.clear());

canvas.addEventListener('click', () => { if (!top && document.pointerLockElement !== canvas) canvas.requestPointerLock?.()?.catch?.(() => {}); });
let drag = false;
canvas.addEventListener('mousedown', () => drag = true);
addEventListener('mouseup', () => drag = false);
addEventListener('mousemove', e => {
  if (document.pointerLockElement === canvas || drag) {
    yaw -= e.movementX * 0.0022;
    pitch = Math.max(-1.45, Math.min(1.45, pitch - e.movementY * 0.0022));
  }
});

// Kollision: Kreis (Radius R) gegen achsparallele Rechtecke
const R = 0.22;
function resolve(x, z) {
  for (let it = 0; it < 3; it++) {
    for (const [x1, z1, x2, z2] of aktiv) {
      const cx = Math.max(x1, Math.min(x, x2)), cz = Math.max(z1, Math.min(z, z2));
      let dx = x - cx, dz = z - cz;
      const d2 = dx * dx + dz * dz;
      if (d2 >= R * R) continue;
      if (d2 > 1e-10) {
        const d = Math.sqrt(d2), k = (R - d) / d;
        x += dx * k; z += dz * k;
      } else {            // Mittelpunkt liegt im Rechteck: zur nächsten Kante hinaus
        const l = x - x1, r = x2 - x, o = z - z1, u = z2 - z, m = Math.min(l, r, o, u);
        if (m === l) x = x1 - R; else if (m === r) x = x2 + R; else if (m === o) z = z1 - R; else z = z2 + R;
      }
    }
  }
  return [x, z];
}

// Oberflächen je Variante: Bestand wie auf den Fotos, Planung im GIAZZO-Look
let deckeRot = true;
function look() {
  const b = variante === 'bestand';
  M.wand.map = b ? null : tBeton; M.wand.bumpMap = b ? null : tBeton; M.wand.bumpScale = .12;
  M.wand.color.set(b ? 0xf1eee4 : 0xd9d5cf); M.wand.needsUpdate = true;
  M.decke.map = b ? tDecke : tTrapez; M.decke.bumpMap = b ? null : tTrapez; M.decke.bumpScale = 1.2;
  M.decke.color.set(b ? 0xffffff : deckeRot ? 0xb81419 : 0x2b2523); M.decke.needsUpdate = true;
  M.unterzug.color.set(b ? 0xf1eee4 : 0xc8161d);
  M.rahmen.color.set(b ? 0xe9e9e6 : 0xc8161d);
  M.grau.color.set(b ? 0x8b8f96 : 0xc8161d);
  bodenBestand.forEach(m => m.visible = b);
  bodenGiazzo.forEach(m => m.visible = !b);
  ledGruppen.forEach(g => g.visible = b);
  hemi.intensity = b ? .75 : .42;
  renderer.shadowMap.needsUpdate = true;
  document.getElementById('decke').textContent = deckeRot ? 'Decke: rot (zu dunkel wechseln)' : 'Decke: dunkel (zu rot wechseln)';
}
function setDecke(rot) { deckeRot = rot; look(); }

// Variante umschalten
let variante = 'bestand', aktiv = collShell.concat(collBestand);
function setVariante(v) {
  variante = v;
  const b = v === 'bestand';
  moebelBestand.visible = masseB.visible = b;
  moebelPlan.visible = masseP.visible = !b;
  aktiv = collShell.concat(b ? collBestand : collPlan);
  document.getElementById('variante').textContent = b ? 'Bestand' : 'Planung (Stand Architekt)';
  document.getElementById('decke').style.display = b ? 'none' : '';
  look();
  document.getElementById('variante').className = b ? '' : 'plan';
  const knopf = document.getElementById('umschalten');
  knopf.textContent = b ? 'Zur Planung wechseln' : 'Zurück zum Bestand';
  knopf.className = b ? '' : 'zurueck';
  [player.position.x, player.position.z] = resolve(player.position.x, player.position.z);
}
document.getElementById('decke').addEventListener('click', e => { setDecke(!deckeRot); e.currentTarget.blur(); });
document.getElementById('umschalten').addEventListener('click', e => {
  setVariante(variante === 'bestand' ? 'planung' : 'bestand');
  e.currentTarget.blur();
});
// Startvariante: mit #planung in der Adresse direkt die Planung zeigen
setVariante(location.hash === '#planung' ? 'planung' : 'bestand');

// Außenansicht: auf den Gehweg vor die Ecke stellen und zurück
let drinnen = null;
function aussen() {
  if (drinnen) { player.position.set(drinnen.x, 0, drinnen.z); yaw = drinnen.yaw; pitch = 0; drinnen = null; }
  else { drinnen = { x: player.position.x, z: player.position.z, yaw }; player.position.set(-5.5, 0, 6.5); yaw = -62 * Math.PI / 180; pitch = .12; }
  document.getElementById('aussen').textContent = drinnen ? 'Zurück nach innen' : 'Außenansicht';
}
document.getElementById('aussen').addEventListener('click', e => { aussen(); e.currentTarget.blur(); });

// Grundriss-Ansicht von oben
let top = false;
const topCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 50);
topCam.position.set(7, 20, -2.6);
topCam.up.set(0, 0, -1);
topCam.lookAt(7, 0, -2.6);
const marker = new THREE.Mesh(new THREE.ConeGeometry(.18, .5, 12).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xff3b30 }));
marker.visible = false; scene.add(marker);
function fitTop() {
  const a = innerWidth / innerHeight, halbH = Math.max(4.2, 8.2 / a);
  topCam.left = -halbH * a; topCam.right = halbH * a; topCam.top = halbH; topCam.bottom = -halbH;
  topCam.updateProjectionMatrix();
}
function setTop(v) {
  top = v;
  shell.getObjectByName('decke').visible = !v;
  shell.getObjectByName('obergeschoss').visible = !v;       // im Grundriss stören Obergeschosse und Fassadenband
  ['fassade', 'deckenteile', 'bildschirme'].forEach(n => moebelPlan.getObjectByName(n).visible = !v);
  marker.visible = v;
  document.getElementById('cross').style.display = v ? 'none' : '';
  if (v && document.pointerLockElement) document.exitPointerLock();
  fitTop();
}

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  fitTop();
});

// VR
// Steuerung, alles mit einem einzelnen Controller möglich (Tasten werden direkt abgefragt):
//   A bzw. X halten        = vorwärts gehen (in Blickrichtung)
//   Trigger halten + Hand  = Ansicht drehen: Controller nach links/rechts wischen zieht die Ansicht mit
//   Grifftaste (Mittelfinger) = zum grünen Ring am Boden springen
//   B bzw. Y               = Bestand <-> Planung
//   Stick drücken (Klick)  = Maße ein/aus
//   Daumenstick            = vor/zurück gehen, links/rechts in 30°-Schritten drehen
const WISCH_FAKTOR = 2.0;      // 1 = Ansicht dreht genau so weit wie die Hand, 2 = doppelt so weit
let vrBilder = 0, vrStart = null, vrWeg = 0, hinweisZaehler = 0;
renderer.xr.addEventListener('sessionstart', () => {
  vrStart = player.position.clone(); vrBilder = 0; vrWeg = 0;
  camera.position.set(0, 0, 0); camera.rotation.set(0, 0, 0);
  hud.style.display = 'none'; hinweis.visible = true;
});
renderer.xr.addEventListener('sessionend', () => {
  camera.position.set(0, AUGE, 0); hud.style.display = ''; yaw = player.rotation.y; hinweis.visible = false;
  zeiger.forEach(z => z.ring.visible = false);
});
// Zeiger je Controller: Laserstrahl und Zielring am Boden
const laserGeo = new THREE.CylinderGeometry(.003, .003, 1, 6).rotateX(-Math.PI / 2).translate(0, 0, -.5);
const zeiger = [0, 1].map(i => {
  const c = renderer.xr.getController(i);
  const laser = new THREE.Mesh(laserGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .8 }));
  c.add(laser);
  c.add(new THREE.Mesh(new THREE.SphereGeometry(.012, 10, 8), new THREE.MeshBasicMaterial({ color: 0x222222 })));
  const ring = new THREE.Mesh(new THREE.RingGeometry(.16, .23, 32).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0x36d66b, transparent: true, opacity: .9, depthTest: false }));
  ring.renderOrder = 15; ring.visible = false; scene.add(ring);
  const z = { c, laser, ring, ziel: new THREE.Vector3(), ok: false, quelle: null, select: false, zieht: false, letzter: 0, griffVorher: false };
  c.addEventListener('connected', e => z.quelle = e.data);
  c.addEventListener('disconnected', () => { z.quelle = null; z.ok = false; z.select = false; z.zieht = false; ring.visible = false; });
  c.addEventListener('selectstart', () => z.select = true);      // Ersatz, falls das Gerät keine Tasten meldet
  c.addEventListener('selectend', () => z.select = false);
  player.add(c);
  return z;
});
const zo = new THREE.Vector3(), zd = new THREE.Vector3(), zl = new THREE.Vector3();
// Ziel ist erlaubt, wenn dort Platz zum Stehen ist und keine Wand zwischen Kopf und Ziel liegt
function zielFrei(von, ziel) {
  const [rx, rz] = resolve(ziel.x, ziel.z);
  if (Math.hypot(rx - ziel.x, rz - ziel.z) > .02) return false;
  const dx = ziel.x - von.x, dz = ziel.z - von.z, n = Math.ceil(Math.hypot(dx, dz) / .08);
  for (let k = 1; k < n; k++) {
    const x = von.x + dx * k / n, z = von.z + dz * k / n;
    for (const [x1, z1, x2, z2] of collShell) if (x > x1 && x < x2 && z > z1 && z < z2) return false;
  }
  return true;
}
// Hinweistafel im Blickfeld: erklärt die Steuerung und zeigt, was die Brille gerade meldet.
// Verschwindet, sobald man ein Stück gegangen ist.
const hinweisCanvas = document.createElement('canvas'); hinweisCanvas.width = 1024; hinweisCanvas.height = 300;
const hinweisTex = new THREE.CanvasTexture(hinweisCanvas); hinweisTex.colorSpace = THREE.SRGBColorSpace;
const hinweis = new THREE.Mesh(new THREE.PlaneGeometry(.9, .9 * 300 / 1024),
  new THREE.MeshBasicMaterial({ map: hinweisTex, transparent: true, depthTest: false }));
hinweis.position.set(0, -.28, -1.3); hinweis.renderOrder = 20; hinweis.visible = false;
camera.add(hinweis);
function hinweisText(status) {
  const g = hinweisCanvas.getContext('2d');
  g.clearRect(0, 0, 1024, 300);
  g.fillStyle = 'rgba(20,22,26,.82)'; g.beginPath(); g.roundRect(0, 0, 1024, 300, 28); g.fill();
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '600 44px -apple-system, Helvetica, Arial, sans-serif';
  g.fillText('A halten: gehen', 512, 58);
  g.font = '38px -apple-system, Helvetica, Arial, sans-serif';
  g.fillText('Zeigefinger-Taste halten + Hand wischen: drehen', 512, 132);
  g.fillStyle = '#ffd27a'; g.font = '34px -apple-system, Helvetica, Arial, sans-serif';
  g.fillText(status, 512, 228);
  hinweisTex.needsUpdate = true;
}
// Stärkstes Achsenpaar eines Controllers (je nach Gerät liegt der Stick auf 0/1 oder 2/3)
function stick(gp) {
  let x = 0, y = 0;
  for (let i = 0; i + 1 < gp.axes.length; i += 2)
    if (Math.hypot(gp.axes[i], gp.axes[i + 1]) > Math.hypot(x, y)) { x = gp.axes[i]; y = gp.axes[i + 1]; }
  return [Math.abs(x) > .15 ? x : 0, Math.abs(y) > .15 ? y : 0];
}
let snapBereit = true, knopfBereit = true, knopf2Bereit = true;
const kopf = new THREE.Vector3(), blick = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

// Schatten: alles Massive wirft und empfängt, Durchsichtiges und Selbstleuchtendes nicht
scene.traverse(o => {
  if (!o.isMesh) return;
  const m = o.material, ohne = m.transparent || m.isMeshBasicMaterial;
  o.castShadow = !ohne;
  o.receiveShadow = !m.isMeshBasicMaterial;
});
renderer.shadowMap.needsUpdate = true;

const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.05);
  let vor = 0, seit = 0;

  if (renderer.xr.isPresenting) {
    // Kopfposition im Raum: die eigene Kamera hängt am Spieler und enthält dessen Versatz.
    // (Die interne XR-Kamera liefert hier nur die Lage relativ zum Headset-Ursprung; damit
    // hielt die Kollision den Kopf für "in der Wand" und schob den Spieler jedes Bild weiter.)
    player.updateMatrixWorld(true);
    camera.getWorldPosition(kopf);
    camera.getWorldDirection(blick);
    vrBilder++;
    if (vrBilder === 4) {
      // Einmalig so verschieben, dass der Kopf am Startpunkt steht – egal, wo man im echten Zimmer steht
      player.position.x += vrStart.x - kopf.x;
      player.position.z += vrStart.z - kopf.z;
    } else if (vrBilder > 4) {
      // ----- Daumenstick und Tasten lesen -----
      const quellen = [...renderer.xr.getSession().inputSources];
      const mitStick = quellen.filter(q => q.gamepad);
      const zweihaendig = mitStick.some(q => q.handedness === 'left') && mitStick.some(q => q.handedness === 'right');
      let dreh = 0, laufen = false, knopfMasse = false, knopfVariante = false;
      const gedrueckt = [];
      for (const src of mitStick) {
        const gp = src.gamepad, [sx, sy] = stick(gp);
        if (zweihaendig && src.handedness === 'left') { seit += sx; vor += -sy; }      // links: frei bewegen
        else if (Math.abs(sx) > Math.abs(sy)) { if (Math.abs(sx) > Math.abs(dreh)) dreh = sx; }  // drehen
        else vor += -sy;                                                                 // gehen
        if (gp.buttons[4]?.pressed) laufen = true;          // A bzw. X halten: gehen
        if (gp.buttons[5]?.pressed) knopfVariante = true;   // B bzw. Y
        if (gp.buttons[3]?.pressed) knopfMasse = true;      // Stick-Klick
        gp.buttons.forEach((b, n) => { if (b.pressed) gedrueckt.push(n); });
      }
      if (laufen) vor += 1;
      vor = Math.max(-1, Math.min(1, vor)); seit = Math.max(-1, Math.min(1, seit));
      if (knopfMasse && knopfBereit) masseAlle.visible = !masseAlle.visible;
      knopfBereit = !knopfMasse;
      if (knopfVariante && knopf2Bereit) setVariante(variante === 'bestand' ? 'planung' : 'bestand');
      knopf2Bereit = !knopfVariante;

      // ----- Zeiger: Wisch-Drehen (Trigger halten), Laser, Sprung (Grifftaste) -----
      let wisch = 0, gesprungen = false;
      for (const z of zeiger) {
        const gp = z.quelle?.gamepad;
        const trigger = z.c.visible && (gp?.buttons[0]?.pressed || z.select);
        const griff = !!gp?.buttons[1]?.pressed;
        // Richtung des Controllers relativ zum Spieler (bleibt gleich, wenn sich der Spieler dreht)
        zl.set(0, 0, -1).applyQuaternion(z.c.quaternion);
        const richtung = Math.atan2(-zl.x, -zl.z);
        if (trigger) {
          if (z.zieht) {
            let d = richtung - z.letzter;
            d = Math.atan2(Math.sin(d), Math.cos(d));
            if (Math.abs(d) < .5) wisch -= d * WISCH_FAKTOR;      // Hand nach rechts zieht die Ansicht nach rechts mit
          }
          z.zieht = true; z.letzter = richtung;
        } else z.zieht = false;

        z.ok = false;
        let len = 1.2;
        if (z.c.visible && !trigger) {
          z.c.getWorldPosition(zo);
          zd.set(0, 0, -1).transformDirection(z.c.matrixWorld);
          if (zd.y < -.08) {
            const t = -zo.y / zd.y;
            if (t < 9) {
              z.ziel.set(zo.x + zd.x * t, 0, zo.z + zd.z * t);
              z.ok = zielFrei(kopf, z.ziel);
              len = t;
            } else len = 3;
          }
        }
        z.laser.scale.z = len;
        z.laser.material.color.set(trigger ? 0xffb400 : z.ok ? 0x36d66b : 0xffffff);
        z.laser.material.opacity = trigger || z.ok ? .9 : .35;
        z.ring.visible = z.ok;
        if (z.ok) z.ring.position.set(z.ziel.x, .02, z.ziel.z);
        if (griff && !z.griffVorher && z.ok && !gesprungen) {
          player.position.x += z.ziel.x - kopf.x;
          player.position.z += z.ziel.z - kopf.z;
          kopf.x = z.ziel.x; kopf.z = z.ziel.z;
          gesprungen = true; vrWeg += 2;
        }
        z.griffVorher = griff;
      }

      // ----- Drehen: Wischen (weich) und Daumenstick (30°-Schritte), jeweils um den Kopf -----
      let a = wisch;
      if (Math.abs(dreh) > .6 && snapBereit) { a += -Math.sign(dreh) * Math.PI / 6; snapBereit = false; }
      if (Math.abs(dreh) < .3) snapBereit = true;
      if (a) {
        player.position.sub(kopf).applyAxisAngle(UP, a).add(kopf);
        player.rotation.y += a;
        blick.applyAxisAngle(UP, a);
      }

      // ----- Gehen in Blickrichtung, mit Kollision -----
      const hy = Math.atan2(-blick.x, -blick.z);
      const sp = 1.8 * dt;
      const nx = kopf.x + (-Math.sin(hy) * vor + Math.cos(hy) * seit) * sp;
      const nz = kopf.z + (-Math.cos(hy) * vor - Math.sin(hy) * seit) * sp;
      const [rx, rz] = resolve(nx, nz);
      if (vor || seit) vrWeg += Math.hypot(rx - kopf.x, rz - kopf.z);
      player.position.x += rx - kopf.x;
      player.position.z += rz - kopf.z;

      if (hinweis.visible) {
        if (vrWeg > 2.5) hinweis.visible = false;
        else if (hinweisZaehler++ % 12 === 0) {
          const erkannt = quellen.map(q => (q.handedness === 'left' ? 'links' : q.handedness === 'right' ? 'rechts' : 'ohne Seite') + (q.hand ? ' (Hand)' : q.gamepad ? '' : ' (ohne Tasten)'));
          hinweisText(erkannt.length
            ? 'Erkannt: ' + erkannt.join(', ') + ' · gedrückt: ' + (gedrueckt.length ? gedrueckt.join(',') : '–')
            : 'Kein Controller erkannt – Controller in die Hand nehmen');
        }
      }
    }
  } else {
    if (keys.has('KeyW') || keys.has('ArrowUp')) vor += 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) vor -= 1;
    if (keys.has('KeyD')) seit += 1;
    if (keys.has('KeyA')) seit -= 1;
    if (keys.has('KeyQ') || keys.has('ArrowLeft')) yaw += 1.8 * dt;
    if (keys.has('KeyE') || keys.has('ArrowRight')) yaw -= 1.8 * dt;
    const len = Math.hypot(vor, seit) || 1;
    const sp = (keys.has('ShiftLeft') || keys.has('ShiftRight') ? 4 : 2) * dt / len;
    const nx = player.position.x + (-Math.sin(yaw) * vor + Math.cos(yaw) * seit) * sp;
    const nz = player.position.z + (-Math.cos(yaw) * vor - Math.sin(yaw) * seit) * sp;
    [player.position.x, player.position.z] = resolve(nx, nz);
    player.rotation.y = yaw;
    camera.rotation.set(pitch, 0, 0);
  }

  if (top) {
    marker.position.set(player.position.x, 2.9, player.position.z);
    marker.rotation.y = yaw;
    renderer.render(scene, topCam);
  } else {
    renderer.render(scene, camera);
  }
});

// Für Tests und Standbilder: Standpunkt direkt setzen (Meter, Grad)
window.__view = (x, z, yawDeg = 0, pitchDeg = 0) => { player.position.set(x, 0, z); yaw = yawDeg * Math.PI / 180; pitch = pitchDeg * Math.PI / 180; };
window.__px = (px, py, yawDeg = 0, pitchDeg = 0) => window.__view(X(px), Z(py), yawDeg, pitchDeg);
window.__resolve = resolve;
window.__zielFrei = (x1, z1, x2, z2) => zielFrei({ x: x1, z: z1 }, { x: x2, z: z2 });
window.__state = () => ({ x: player.position.x, z: player.position.z, yaw, top, variante, masse: masseAlle.visible, colliders: aktiv.length });
window.__set = (o) => { if ('top' in o) setTop(o.top); if ('masse' in o) masseAlle.visible = o.masse; if ('variante' in o) setVariante(o.variante); if ('deckeRot' in o) setDecke(o.deckeRot); if (o.aussen) aussen(); };
