// Real 3D pet, rendered with Three.js + toon (cel) shading for an anime-ish look —
// big head, big glossy eyes, soft rounded body. No external model file: the pet is
// built from primitive geometry (spheres, a curved tube for the tail) so there's
// nothing to download or rig, just this script and the vendored `lib/three.module.min.js`.
//
// Cost note: this spins up a real WebGL context per instance (one per open tab via the
// content script, plus one in the popup). To keep that from adding up, rendering is
// paused whenever the host tab isn't visible (see Page Visibility hookup at the bottom).

import * as THREE from "../lib/three.module.min.js";

const COLORS = {
  fur: 0xffd23f,
  furShade: 0xe8b32e,
  cream: 0xfff6e0,
  pupil: 0x1a1a1a,
  nose: 0xff7a93,
  blush: 0xffb3c6
};

let sharedToonGradient = null;
function toonGradient() {
  if (sharedToonGradient) return sharedToonGradient;
  const canvas = document.createElement("canvas");
  canvas.width = 4;
  canvas.height = 1;
  const ctx = canvas.getContext("2d");
  const shades = ["#3d2e22", "#8a6a46", "#d9a86e", "#fff6e8"];
  shades.forEach((c, i) => {
    ctx.fillStyle = c;
    ctx.fillRect(i, 0, 1, 1);
  });
  const tex = new THREE.CanvasTexture(canvas);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  sharedToonGradient = tex;
  return tex;
}

function toonMaterial(color) {
  return new THREE.MeshToonMaterial({ color, gradientMap: toonGradient() });
}

function buildPetMesh() {
  const group = new THREE.Group();

  const furMat = toonMaterial(COLORS.fur);
  const creamMat = toonMaterial(COLORS.cream);
  const pupilMat = new THREE.MeshBasicMaterial({ color: COLORS.pupil });
  const whiteMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const noseMat = toonMaterial(COLORS.nose);
  const blushMat = new THREE.MeshBasicMaterial({ color: COLORS.blush, transparent: true, opacity: 0.8 });

  // Body
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.46, 20, 14), furMat);
  body.scale.set(1, 0.78, 1.0);
  body.position.set(0, 0.36, 0);
  group.add(body);

  // Belly
  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.26, 16, 12), creamMat);
  belly.scale.set(0.85, 0.75, 0.55);
  belly.position.set(0, 0.24, 0.32);
  group.add(belly);

  // Head (oversized — anime proportions)
  const head = new THREE.Group();
  head.position.set(0, 0.98, 0.1);
  group.add(head);

  const HEAD_R = 0.42;
  const skull = new THREE.Mesh(new THREE.SphereGeometry(HEAD_R, 22, 16), furMat);
  head.add(skull);

  // Small, low muzzle so it reads as an accent, not a blob that swallows the nose.
  const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.13, 14, 10), creamMat);
  muzzle.scale.set(1, 0.6, 0.7);
  muzzle.position.set(0, -0.17, 0.33);
  head.add(muzzle);

  // Ears — big and round (not pointed), set high and wide so they read as a clear
  // silhouette above the head rather than being buried inside it.
  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 12), furMat);
    ear.scale.set(1, 1, 0.55);
    ear.position.set(side * 0.33, 0.44, -0.05);
    head.add(ear);

    const earInner = new THREE.Mesh(new THREE.SphereGeometry(0.12, 14, 10), creamMat);
    earInner.scale.set(1, 1, 0.5);
    earInner.position.copy(ear.position).add(new THREE.Vector3(0, 0, 0.09));
    head.add(earInner);
  }

  // Eyes — big (this is the main "anime" cue), layered sclera/pupil/highlight for a
  // glossy look, plus a matching "eyelid" cap used to fake a blink (scaled to
  // invisible when open).
  const eyeGroup = new THREE.Group();
  eyeGroup.position.set(0, 0.02, 0.3);
  head.add(eyeGroup);

  const eyelids = [];
  for (const side of [-1, 1]) {
    const socket = new THREE.Group();
    socket.position.set(side * 0.16, 0, 0);
    eyeGroup.add(socket);

    const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.15, 16, 12), whiteMat);
    sclera.scale.set(1, 1.2, 0.55);
    socket.add(sclera);

    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.09, 14, 10), pupilMat);
    pupil.scale.set(1, 1.3, 0.45);
    pupil.position.z = 0.07;
    socket.add(pupil);

    const highlight = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), whiteMat);
    highlight.position.set(-0.04, 0.045, 0.1);
    socket.add(highlight);

    const eyelid = new THREE.Mesh(new THREE.SphereGeometry(0.165, 16, 12), furMat);
    eyelid.scale.set(1.05, 0.05, 0.6);
    eyelid.position.z = 0.01;
    eyelid.renderOrder = 1;
    socket.add(eyelid);
    eyelids.push(eyelid);
  }

  // Nose — small and round, positioned to clearly poke past the (now much smaller) muzzle.
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 8), noseMat);
  nose.position.set(0, -0.14, 0.44);
  head.add(nose);

  // Blush — soft, flattened cheek marks. Lower and smaller than a vivid circle so it
  // reads as a blush accent rather than a bold graphic badge.
  for (const side of [-1, 1]) {
    const blush = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), blushMat);
    blush.scale.set(1, 0.7, 0.3);
    blush.position.set(side * 0.3, -0.12, 0.26);
    head.add(blush);
  }

  // Front paws — raised and pushed forward so they clearly poke out from under the
  // body instead of being buried in it.
  const paws = [];
  for (const side of [-1, 1]) {
    const paw = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), creamMat);
    paw.scale.set(1, 0.75, 1.05);
    paw.position.set(side * 0.22, 0.08, 0.46);
    group.add(paw);
    paws.push(paw);
  }

  // Tail — a short, simple curl (not a zigzag) that tapers toward a rounded, cream tip.
  const tailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.1, -0.42),
    new THREE.Vector3(0, 0.3, -0.58),
    new THREE.Vector3(0.14, 0.4, -0.5),
    new THREE.Vector3(0.2, 0.3, -0.36)
  ]);
  const tail = new THREE.Mesh(new THREE.TubeGeometry(tailCurve, 20, 0.07, 8, false), furMat);
  group.add(tail);

  const tailTip = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), creamMat);
  tailTip.position.set(0.2, 0.3, -0.36);
  group.add(tailTip);

  return { group, head, eyelids, tail, paws };
}

function buildOutfitMeshes(outfitDefs) {
  const byId = Object.fromEntries(outfitDefs.map((o) => [o.id, o]));
  const nodes = {};

  if (byId.bandana) {
    const bandana = new THREE.Mesh(
      new THREE.TorusGeometry(0.46, 0.08, 8, 20, Math.PI * 1.3),
      new THREE.MeshToonMaterial({ color: byId.bandana.color, gradientMap: toonGradient() })
    );
    bandana.rotation.set(Math.PI / 2, 0, Math.PI * 0.85);
    bandana.position.set(0, 0.78, 0.05);
    bandana.visible = false;
    nodes.bandana = bandana;
  }
  if (byId.shades) {
    const shades = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.1, 0.05),
      new THREE.MeshBasicMaterial({ color: byId.shades.color })
    );
    shades.position.set(0, 1.11, 0.4);
    shades.visible = false;
    nodes.shades = shades;
  }
  if (byId.crown) {
    const crown = new THREE.Mesh(
      new THREE.CylinderGeometry(0.2, 0.24, 0.14, 6),
      new THREE.MeshToonMaterial({ color: byId.crown.color, gradientMap: toonGradient() })
    );
    crown.position.set(0, 1.62, 0.08);
    crown.visible = false;
    nodes.crown = crown;
  }
  if (byId.cape) {
    const cape = new THREE.Mesh(
      new THREE.PlaneGeometry(0.75, 0.8),
      new THREE.MeshToonMaterial({
        color: byId.cape.color,
        gradientMap: toonGradient(),
        side: THREE.DoubleSide
      })
    );
    cape.position.set(0, 0.45, -0.4);
    cape.rotation.x = 0.35;
    cape.visible = false;
    nodes.cape = cape;
  }
  return nodes;
}

/**
 * Build a standalone pet widget with its own canvas + render loop.
 * @param {object} opts
 * @param {object[]} [opts.outfitDefs]
 * @param {number} [opts.width]
 * @param {number} [opts.height]
 */
export function buildPet({ outfitDefs = [], width = 150, height = 130 } = {}) {
  const el = document.createElement("div");
  el.className = "pet3d-stage";
  el.style.width = `${width}px`;
  el.style.height = `${height}px`;

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(width, height);
  renderer.setClearColor(0x000000, 0);
  el.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 50);
  camera.position.set(1.2, 1.15, 3.0);
  camera.lookAt(0, 0.75, 0);

  scene.add(new THREE.HemisphereLight(0xfff3e0, 0x4a3420, 0.55));
  const key = new THREE.DirectionalLight(0xffffff, 1.4);
  key.position.set(2, 3, 2.5);
  scene.add(key);

  const { group: pet, eyelids, tail } = buildPetMesh();
  scene.add(pet);

  const outfitNodes = buildOutfitMeshes(outfitDefs);
  for (const node of Object.values(outfitNodes)) pet.add(node);

  function setEyes(open) {
    for (const lid of eyelids) {
      lid.scale.y = open ? 0.05 : 1;
    }
  }

  function setOutfits(equippedIds) {
    for (const [id, node] of Object.entries(outfitNodes)) {
      node.visible = equippedIds.includes(id);
    }
  }

  // ---- Idle animation + render loop (paused while the tab is hidden) ----
  // `animTime` is the running total of elapsed animation seconds; it only advances
  // while the loop is actually running, so pausing on a hidden tab and resuming
  // later doesn't jump the animation phase.
  let rafId = null;
  let animTime = 0;
  let lastResumeAt = performance.now();

  function frame(now) {
    rafId = requestAnimationFrame(frame);
    const t = animTime + (now - lastResumeAt) / 1000;
    pet.position.y = Math.sin(t * 1.6) * 0.02;
    tail.rotation.y = Math.sin(t * 1.1) * 0.25;
    tail.rotation.x = Math.sin(t * 0.7) * 0.08;
    renderer.render(scene, camera);
  }

  function start() {
    if (rafId === null) {
      lastResumeAt = performance.now();
      rafId = requestAnimationFrame(frame);
    }
  }

  function stop() {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
      animTime += (performance.now() - lastResumeAt) / 1000;
    }
  }

  document.addEventListener("visibilitychange", () => {
    document.hidden ? stop() : start();
  });
  if (!document.hidden) start();

  return { el, setEyes, setOutfits };
}
