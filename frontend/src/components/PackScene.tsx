"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { MeshSurfaceSampler } from "three/examples/jsm/math/MeshSurfaceSampler.js";

const PACK = { w: 2, h: 2.9, d: 0.8 };
const BLUE = "#8fb2ff";
const SKY = "#86c5ff";

function paint(width: number, height: number, draw: (c: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext("2d")!);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

const PAPER = "#eef1f7";
const INK = "#0c1630";

function paper(c: CanvasRenderingContext2D) {
  c.fillStyle = PAPER;
  c.fillRect(0, 0, 720, 1044);
  c.fillStyle = c.strokeStyle = INK;
}

const front = () =>
  paint(720, 1044, (c) => {
    paper(c);
    c.font = "600 104px system-ui, sans-serif";
    c.letterSpacing = "-4px";
    c.fillText("Cashew", 56, 176);
    c.fillText("biscuits", 56, 280);
    c.letterSpacing = "0px";
    // Fine rings, like the engraving on a printed carton
    c.save();
    c.beginPath();
    c.rect(0, 380, 720, 664);
    c.clip();
    c.fillStyle = "#15306f";
    c.fillRect(0, 380, 720, 664);
    c.strokeStyle = "rgba(255,255,255,.55)";
    c.lineWidth = 2;
    for (let r = 24; r < 760; r += 17) {
      c.beginPath();
      for (let a = 0; a <= 6.3; a += 0.05) {
        const d = r * (1 + 0.06 * Math.sin(a * 6 + r * 0.012));
        c.lineTo(470 + Math.cos(a) * d, 800 + Math.sin(a) * d);
      }
      c.stroke();
    }
    c.restore();
    c.fillStyle = "#fff";
    c.font = "500 34px system-ui, sans-serif";
    c.fillText("200 g", 56, 985);
  });

const back = () =>
  paint(720, 1044, (c) => {
    paper(c);
    c.font = "600 40px system-ui, sans-serif";
    c.fillText("Ingredients", 56, 110);
    c.font = "400 30px system-ui, sans-serif";
    ["Wheat flour, sugar, cashew, milk solids,", "colours (INS 102, INS 110, INS 124)"].forEach((line, i) => c.fillText(line, 56, 166 + i * 44));
    c.font = "600 40px system-ui, sans-serif";
    c.fillText("Nutrition per 100 g", 56, 320);
    c.font = "400 30px system-ui, sans-serif";
    c.lineWidth = 2;
    ["Energy", "Protein", "Carbohydrate", "Added sugar", "Fat", "Sodium"].forEach((name, i) => {
      const y = 350 + i * 62;
      c.beginPath();
      c.moveTo(56, y);
      c.lineTo(664, y);
      c.stroke();
      c.fillText(name, 56, y + 42);
    });
    for (let x = 56, i = 0; x < 420; i++) {
      const w = 3 + ((i * 7) % 9);
      if (i % 2 === 0) c.fillRect(x, 800, w, 150);
      x += w + 2;
    }
  });

const satin = (options: THREE.MeshPhysicalMaterialParameters) => new THREE.MeshPhysicalMaterial({ roughness: 0.38, clearcoat: 0.7, clearcoatRoughness: 0.25, ...options });

/** A ball-and-stick molecule: a ring of six with a few arms. */
function molecule(arms: number[]) {
  const group = new THREE.Group();
  const atom = new THREE.SphereGeometry(0.1, 24, 16);
  const pale = satin({ color: "#e6ecf8", metalness: 0.25, roughness: 0.2 });
  const navy = satin({ color: "#2c5cc5", metalness: 0.35, roughness: 0.2 });
  const rod = satin({ color: "#8794b0", metalness: 0.8, roughness: 0.3 });
  const join = (a: THREE.Vector3, b: THREE.Vector3) => {
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, a.distanceTo(b), 10), rod);
    stick.position.copy(a).lerp(b, 0.5);
    stick.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
    group.add(stick);
  };
  const ring = Array.from({ length: 6 }, (_, i) => new THREE.Vector3(Math.cos((i * Math.PI) / 3) * 0.36, Math.sin((i * Math.PI) / 3) * 0.36, 0));
  ring.forEach((point, i) => {
    const ball = new THREE.Mesh(atom, pale);
    ball.position.copy(point);
    group.add(ball);
    join(point, ring[(i + 1) % 6]);
    if (!arms.includes(i)) return;
    const end = point.clone().multiplyScalar(1.85).setZ(i % 2 ? 0.16 : -0.16);
    const tip = new THREE.Mesh(atom, navy);
    tip.position.copy(end);
    tip.scale.setScalar(1.35);
    group.add(tip);
    join(point, end);
  });
  return group;
}

/** Points spread over the pack, for the part the beam has already read. */
function hologram(body: THREE.BufferGeometry, clip: THREE.Plane[]) {
  const group = new THREE.Group();
  const sampler = new MeshSurfaceSampler(new THREE.Mesh(body)).build();
  const spots = new Float32Array(5200 * 3);
  const point = new THREE.Vector3();
  for (let i = 0; i < spots.length; i += 3) {
    sampler.sample(point);
    point.toArray(spots, i);
  }
  const cloud = new THREE.BufferGeometry();
  cloud.setAttribute("position", new THREE.BufferAttribute(spots, 3));
  const light = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, clippingPlanes: clip };
  group.add(new THREE.Points(cloud, new THREE.PointsMaterial({ color: BLUE, size: 0.022, opacity: 0.9, ...light })));
  const frame = new THREE.EdgesGeometry(new THREE.BoxGeometry(PACK.w, PACK.h, PACK.d));
  group.add(new THREE.LineSegments(frame, new THREE.LineBasicMaterial({ color: SKY, opacity: 0.75, ...light })));
  return group;
}

/** Decoration for the landing page: a beam scans a food pack and turns what it has read into points of light. Drag to turn it. */
export default function PackScene({ onReady }: { onReady: () => void }) {
  const host = useRef<HTMLDivElement>(null);
  const ready = useRef(onReady);

  useEffect(() => {
    const box = host.current!;
    let renderer: THREE.WebGLRenderer;
    try {
      // Refuses when the processor would have to draw it: that makes the whole page slow
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power", failIfMajorPerformanceCaveat: true });
    } catch {
      return; // no 3D on this device: the drawing underneath stays
    }
    // Some browsers still allow it and only say so in the name
    const gl = renderer.getContext();
    const names = gl.getExtension("WEBGL_debug_renderer_info");
    const card = String(gl.getParameter(names ? names.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    if (/swiftshader|llvmpipe|softpipe|software|basic render/i.test(card)) {
      renderer.dispose();
      renderer.forceContextLoss();
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.localClippingEnabled = true;
    box.append(renderer.domElement);

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    const environment = pmrem.fromScene(room, 0.04);
    scene.environment = environment.texture;
    scene.environmentIntensity = 0.45;
    for (const [colour, power, x, y, z] of [["#ffffff", 1.6, -3, 5, 6], [BLUE, 5, 5, 1, -3], [SKY, 2.5, -5, -2, -2]] as const) {
      const lamp = new THREE.DirectionalLight(colour, power);
      lamp.position.set(x, y, z);
      scene.add(lamp);
    }
    const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 50);

    // The beam's height splits the pack: printed carton below it, points of light above it
    const below = new THREE.Plane(new THREE.Vector3(0, -1, 0), 0);
    const above = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const body = new RoundedBoxGeometry(PACK.w, PACK.h, PACK.d, 5, 0.05);
    const side = satin({ color: PAPER, clippingPlanes: [below] });
    const printed = (map: THREE.Texture) => satin({ map, clippingPlanes: [below] });
    const pack = new THREE.Group();
    pack.add(new THREE.Mesh(body, [side, side, side, side, printed(front()), printed(back())]), hologram(body, [above]));
    const light = { transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending };
    const beam = new THREE.Group();
    beam.add(new THREE.Mesh(new THREE.BoxGeometry(PACK.w, 0.012, PACK.d), new THREE.MeshBasicMaterial({ color: SKY, transparent: true, opacity: 0.92, toneMapped: false })));
    const sheet = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 2.6), new THREE.MeshBasicMaterial({ color: SKY, opacity: 0.09, side: THREE.DoubleSide, ...light }));
    sheet.rotation.x = Math.PI / 2;
    const rim = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.PlaneGeometry(4.6, 2.6)), new THREE.LineBasicMaterial({ color: SKY, opacity: 0.7, ...light }));
    rim.rotation.x = Math.PI / 2;
    beam.add(sheet, rim);
    scene.add(pack, beam);

    const dust = new THREE.BufferGeometry();
    dust.setAttribute("position", new THREE.BufferAttribute(Float32Array.from({ length: 220 * 3 }, () => (Math.random() - 0.5) * 8), 3));
    const motes = new THREE.Points(dust, new THREE.PointsMaterial({ color: BLUE, size: 0.025, opacity: 0.55, ...light }));
    scene.add(motes);

    const pieces = (
      [
        [molecule([0, 2, 4]), -1.85, 1.35, -0.6, 0.95],
        [molecule([1, 4]), 1.9, 1.5, -0.9, 0.8],
        [molecule([0, 3]), 1.95, -0.7, 0.5, 0.7],
        [molecule([1, 3, 5]), -1.8, -1.35, 0.4, 0.85],
      ] as [THREE.Object3D, number, number, number, number][]
    ).map(([object, x, y, z, scale], i) => {
      object.position.set(x, y, z);
      object.scale.setScalar(scale);
      object.rotation.set(i, i * 1.7, i * 0.6);
      scene.add(object);
      return { object, y, speed: 0.5 + i * 0.12, phase: i * 1.6 };
    });

    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const pointer = { x: 0, y: 0 };
    let turn = 0;
    let dragging: number | null = null;

    const draw = (seconds: number) => {
      // Mostly shows the front, then turns once to show the printed label
      const cycle = (seconds % 11) / 11;
      const spin = THREE.MathUtils.smootherstep(cycle, 0.35, 0.55) * Math.PI + THREE.MathUtils.smootherstep(cycle, 0.82, 1) * Math.PI;
      pack.rotation.y = -0.42 + spin + turn + pointer.x * 0.25;
      const height = Math.sin(seconds * 0.8 + 1.1) * PACK.h * 0.56;
      beam.position.y = height;
      beam.rotation.y = pack.rotation.y;
      below.constant = height;
      above.constant = -height;
      motes.rotation.y = seconds * 0.03;
      for (const { object, y, speed, phase } of pieces) {
        object.position.y = y + Math.sin(seconds * speed + phase) * 0.14;
        if (!still) {
          object.rotation.x += 0.004 * speed;
          object.rotation.y += 0.007 * speed;
        }
      }
      camera.position.y = 1.5 - pointer.y * 0.5;
      camera.lookAt(0, 0, 0);
      renderer.render(scene, camera);
    };

    const resize = () => {
      const { clientWidth: w, clientHeight: h } = box;
      if (!w || !h) return;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.position.z = 9.4 * Math.max(1, 0.98 / camera.aspect);
      camera.updateProjectionMatrix();
      if (still) draw(0);
    };
    const sizes = new ResizeObserver(resize);
    sizes.observe(box);
    resize();
    draw(0);
    ready.current();

    // Draws only while it can be seen, to save the phone's battery
    const seen = new IntersectionObserver(([entry]) => renderer.setAnimationLoop(entry.isIntersecting && !still ? (ms) => draw(ms / 1000) : null));
    seen.observe(box);

    const move = (e: PointerEvent) => {
      if (dragging !== null) {
        turn += (e.clientX - dragging) * 0.01;
        dragging = e.clientX;
        if (still) draw(0);
      } else if (e.pointerType === "mouse") {
        pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
        pointer.y = (e.clientY / window.innerHeight) * 2 - 1;
      }
    };
    const down = (e: PointerEvent) => (dragging = e.clientX);
    const up = () => (dragging = null);
    box.addEventListener("pointerdown", down);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);

    return () => {
      renderer.setAnimationLoop(null);
      sizes.disconnect();
      seen.disconnect();
      box.removeEventListener("pointerdown", down);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      scene.traverse((o) => {
        if (!(o instanceof THREE.Mesh || o instanceof THREE.Points || o instanceof THREE.LineSegments)) return;
        o.geometry.dispose();
        for (const m of [o.material].flat() as THREE.MeshStandardMaterial[]) {
          m.map?.dispose();
          m.dispose();
        }
      });
      room.dispose();
      environment.dispose();
      pmrem.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, []);

  return <div ref={host} className="absolute inset-0 cursor-grab touch-pan-y active:cursor-grabbing" />;
}
