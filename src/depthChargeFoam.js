import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData.js';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer.js';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import { Color3 } from '@babylonjs/core/Maths/math.color.js';

export const depthChargeFoamCapacity = 48;
export const depthChargeFoamLifetime = 60;

// Coarse polygon patches like sinking-ship foam; one mesh/material, no texture.
// The existing short explosion fills the centre; only this broken rim lingers.
export function createDepthChargeFoam(scene, scale) {
  const mesh = new Mesh('depth_charge_foam_rings', scene);
  mesh.isPickable = false;
  mesh.hasVertexAlpha = true;
  mesh.useVertexColors = true;
  const material = new StandardMaterial('depth_charge_foam_rings_material', scene);
  material.disableLighting = true;
  material.emissiveColor = new Color3(.78, .86, .88);
  material.backFaceCulling = false;
  material.transparencyMode = 2;
  material.disableDepthWrite = true;
  mesh.material = material;
  const slots = Array.from({ length: depthChargeFoamCapacity }, () => ({ born: -Infinity, x: 0, z: 0, angle: 0, radius: 0 }));
  // Twelve separated foam patches per mark; no geometry covers the empty centre.
  const patches = 12, cornersPerPatch = 6, verticesPerPatch = cornersPerPatch + 1;
  const verticesPerRing = patches * verticesPerPatch;
  const positions = new Float32Array(depthChargeFoamCapacity * verticesPerRing * 3);
  const colors = new Float32Array(depthChargeFoamCapacity * verticesPerRing * 4);
  const normals = new Float32Array(positions.length);
  const indices = [];
  const corners = new Float32Array(verticesPerRing * 2);
  for (let patch = 0; patch < patches; patch++) {
    const angle = patch * Math.PI * 2 / patches;
    const sin = Math.sin(angle), cos = Math.cos(angle);
    const radius = .94 + .04 * Math.sin(patch * Math.PI / 3);
    for (let k = 0; k < verticesPerPatch; k++) {
      const edge = (k - 1) * Math.PI * 2 / cornersPerPatch;
      const jag = .8 + .2 * Math.sin(k * 2.7 + (patch % 6) * 1.9);
      const radial = k === 0 ? 0 : Math.cos(edge) * .095 * jag;
      const tangent = k === 0 ? 0 : Math.sin(edge) * .27 * jag;
      const v = (patch * verticesPerPatch + k) * 2;
      corners[v] = cos * (radius + radial) - sin * tangent;
      corners[v + 1] = sin * (radius + radial) + cos * tangent;
    }
  }
  for (let i = 0; i < depthChargeFoamCapacity; i++) {
    const b = i * verticesPerRing;
    for (let patch = 0; patch < patches; patch++) {
      const center = b + patch * verticesPerPatch;
      for (let k = 0; k < cornersPerPatch; k++)
        indices.push(center, center + 1 + (k + 1) % cornersPerPatch, center + 1 + k);
    }
    for (let k = 0; k < verticesPerRing; k++) {
      normals[(b + k) * 3 + 1] = 1;
      colors.set([1, 1, 1, 0], (b + k) * 4);
    }
  }
  const data = new VertexData();
  Object.assign(data, { positions, colors, normals, indices });
  data.applyToMesh(mesh, true);
  mesh.setEnabled(false);
  mesh.onDisposeObservable.addOnce(() => { material.dispose(); });
  let now = 0, cursor = 0, active = 0, untilUpdate = 0, pending = false, instance;
  function reset() {
    for (const slot of slots) slot.born = -Infinity;
    cursor = active = 0;
    pending = false;
    mesh.setEnabled(false);
  }
  return {
    mesh,
    sync(session) { if (session !== instance) { reset(); instance = session; } },
    add(position, radius = scale * 12) {
      const slot = slots[cursor];
      slot.x = position.x; slot.z = position.z; slot.born = now; slot.radius = radius;
      slot.angle = cursor * 2.39996;
      cursor = (cursor + 1) % depthChargeFoamCapacity;
      pending = true; untilUpdate = 0;
    },
    update(dt) {
      now += Math.max(0, dt);
      if (!pending && !active) return;
      untilUpdate -= dt;
      if (untilUpdate > 0) return;
      untilUpdate = .1; // Slow fading needs only ten geometry updates per second.
      pending = false; active = 0;
      const anchor = slots.find(s => now - s.born < depthChargeFoamLifetime);
      for (let i = 0; i < slots.length; i++) {
        const slot = slots[i], age = now - slot.born;
        const alive = age >= 0 && age < depthChargeFoamLifetime;
        const progress = age / depthChargeFoamLifetime;
        const alpha = alive ? .78 * Math.min(1, age / .3) * (1 - Math.max(0, (age - 20) / 40) ** 2) : 0;
        if (alive) active++;
        const spread = Math.min(1, age / 1.8);
        const size = alive ? slot.radius * (.2 + .8 * (1 - (1 - spread) ** 3)) * (1 + .08 * progress) : 0;
        const sin = Math.sin(slot.angle), cos = Math.cos(slot.angle);
        for (let k = 0; k < verticesPerRing; k++) {
          const p = (i * verticesPerRing + k) * 3;
          const x = corners[k * 2] * size, z = corners[k * 2 + 1] * size;
          positions[p] = (alive ? slot.x : anchor?.x ?? 0) + cos * x - sin * z;
          positions[p + 1] = .052;
          positions[p + 2] = (alive ? slot.z : anchor?.z ?? 0) + sin * x + cos * z;
          colors[(i * verticesPerRing + k) * 4 + 3] = alpha;
        }
      }
      mesh.setEnabled(active > 0);
      if (active) {
        mesh.updateVerticesData(VertexBuffer.PositionKind, positions, true);
        mesh.updateVerticesData(VertexBuffer.ColorKind, colors, false);
      }
    },
    reset,
    snapshot: () => ({ active, capacity: slots.length, vertices: positions.length / 3 }),
    dispose: () => mesh.dispose()
  };
}
