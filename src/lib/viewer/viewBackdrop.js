// TASKS.csv #5706 — the 3D View's background: a soft sky-to-ground gradient behind the default white (and behind a very dark
// colour the user picked), so the holes read with depth. One 2 x 256 texture; nothing per frame beyond drawing it. Any other
// colour stays flat, as does light drawing (a software renderer) and every capture (withFlatBackground).
import * as THREE from "three";

const hexOf = (c) => `#${c.getHexString()}`;

// the two ends of the gradient for this background, or null where it stays flat
export function backdropStops(bg) {
  const c = new THREE.Color(bg);
  if (c.getHex() === 0xffffff) return ["#dfe6ee", "#fbfaf7"];
  const hsl = c.getHSL({}, THREE.SRGBColorSpace);
  if (hsl.l > 0.2) return null;
  return [hexOf(new THREE.Color().setHSL(hsl.h, hsl.s, hsl.l + 0.1, THREE.SRGBColorSpace)), hexOf(c)];
}

export function viewBackground(bg, flat = false) {
  const stops = flat ? null : backdropStops(bg);
  if (!stops || typeof document === "undefined") return new THREE.Color(bg);
  const canvas = document.createElement("canvas");
  canvas.width = 2; canvas.height = 256;
  const g = canvas.getContext("2d"), grad = g.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, stops[0]); grad.addColorStop(1, stops[1]);
  g.fillStyle = grad; g.fillRect(0, 0, 2, 256);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function setViewBackground(scene, bg, flat) {
  if (scene.background?.isTexture) scene.background.dispose();
  scene.background = viewBackground(bg, flat);
}

// a figure or an export is drawn on the plain colour
export function withFlatBackground(scene, bg, fn) {
  const live = scene.background;
  scene.background = new THREE.Color(bg);
  try { return fn(); } finally { scene.background = live; }
}
