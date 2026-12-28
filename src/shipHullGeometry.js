import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";

// Shared low-poly geometry for ship models built from hull sections
// ({ z, topWidth, chineWidth, top, chine, keel }), as the freighter and the destroyer use.

export function deckYFromSections(sections, z) {
  if (z <= sections[0].z) return sections[0].top;
  for (let i = 0; i < sections.length - 1; i += 1) {
    const from = sections[i];
    const to = sections[i + 1];
    if (z <= to.z) return from.top + (to.top - from.top) * (z - from.z) / (to.z - from.z);
  }
  return sections[sections.length - 1].top;
}

export function createSectionHullMesh(name, scene, sections) {
  const positions = [];
  const indices = [];
  for (const section of sections) {
    const top = section.topWidth / 2;
    const chine = section.chineWidth / 2;
    positions.push(
      -top, section.top, section.z,
      top, section.top, section.z,
      -chine, section.chine, section.z,
      chine, section.chine, section.z,
      0, section.keel, section.z
    );
  }
  for (let i = 0; i < sections.length - 1; i += 1) {
    const a = i * 5;
    const b = (i + 1) * 5;
    pushOrientedQuad(indices, positions, a, a + 2, b + 2, b, new Vector3(-1, 0, 0));
    pushOrientedQuad(indices, positions, a + 1, b + 1, b + 3, a + 3, new Vector3(1, 0, 0));
    pushOrientedQuad(indices, positions, a + 2, a + 4, b + 4, b + 2, new Vector3(-1, -0.2, 0));
    pushOrientedQuad(indices, positions, a + 3, b + 3, b + 4, a + 4, new Vector3(1, -0.2, 0));
  }
  pushOrientedTriangle(indices, positions, 0, 2, 4, new Vector3(0, 0, -1));
  pushOrientedTriangle(indices, positions, 0, 4, 3, new Vector3(0, 0, -1));
  pushOrientedTriangle(indices, positions, 0, 3, 1, new Vector3(0, 0, -1));
  return meshFromData(name, scene, positions, indices);
}

export function createSectionDeckMesh(name, scene, sections) {
  const positions = [];
  const indices = [];
  for (const section of sections) {
    const halfWidth = Math.max(0, section.topWidth / 2 - 0.001);
    positions.push(-halfWidth, section.top + 0.0015, section.z, halfWidth, section.top + 0.0015, section.z);
  }
  for (let i = 0; i < sections.length - 1; i += 1) {
    const a = i * 2;
    const b = (i + 1) * 2;
    pushOrientedQuad(indices, positions, a, a + 1, b + 1, b, Vector3.Up());
  }
  return meshFromData(name, scene, positions, indices);
}

// A box whose bottom follows the deck given by deckY(z).
export function deckFittedBox(name, scene, deckY, width, height, depth, z, x = 0) {
  const backZ = z - depth * 0.5;
  const frontZ = z + depth * 0.5;
  const backBottomY = deckY(backZ) - 0.004;
  const frontBottomY = deckY(frontZ) - 0.004;
  const topY = Math.max(backBottomY, frontBottomY) + height;
  return cornerBox(name, scene, x, width, backZ, frontZ, backBottomY, frontBottomY, topY);
}

// A box standing on a flat surface at bottomY.
export function standingBox(name, scene, width, height, depth, z, bottomY, x = 0) {
  return cornerBox(name, scene, x, width, z - depth * 0.5, z + depth * 0.5,
    bottomY - 0.002, bottomY - 0.002, bottomY + height);
}

function cornerBox(name, scene, x, width, backZ, frontZ, backBottomY, frontBottomY, topY) {
  const minX = x - width * 0.5;
  const maxX = x + width * 0.5;
  const positions = [
    minX, backBottomY, backZ, maxX, backBottomY, backZ,
    minX, frontBottomY, frontZ, maxX, frontBottomY, frontZ,
    minX, topY, backZ, maxX, topY, backZ,
    minX, topY, frontZ, maxX, topY, frontZ
  ];
  const indices = [];
  pushOrientedQuad(indices, positions, 4, 5, 7, 6, Vector3.Up());
  pushOrientedQuad(indices, positions, 0, 2, 6, 4, new Vector3(-1, 0, 0));
  pushOrientedQuad(indices, positions, 1, 5, 7, 3, new Vector3(1, 0, 0));
  pushOrientedQuad(indices, positions, 0, 4, 5, 1, new Vector3(0, 0, -1));
  pushOrientedQuad(indices, positions, 2, 3, 7, 6, new Vector3(0, 0, 1));
  const mesh = meshFromData(name, scene, positions, indices, true);
  mesh.metadata = { topY };
  return mesh;
}

function pushQuad(indices, a, b, c, d) {
  indices.push(a, b, c, a, c, d);
}

function pushOrientedQuad(indices, positions, a, b, c, d, expectedNormal) {
  if (normalDot(positions, a, b, c, expectedNormal) < 0) pushQuad(indices, a, d, c, b);
  else pushQuad(indices, a, b, c, d);
}

function pushOrientedTriangle(indices, positions, a, b, c, expectedNormal) {
  if (normalDot(positions, a, b, c, expectedNormal) < 0) indices.push(a, c, b);
  else indices.push(a, b, c);
}

function normalDot(positions, a, b, c, expected) {
  const ux = positions[b * 3] - positions[a * 3];
  const uy = positions[b * 3 + 1] - positions[a * 3 + 1];
  const uz = positions[b * 3 + 2] - positions[a * 3 + 2];
  const vx = positions[c * 3] - positions[a * 3];
  const vy = positions[c * 3 + 1] - positions[a * 3 + 1];
  const vz = positions[c * 3 + 2] - positions[a * 3 + 2];
  return (uy * vz - uz * vy) * expected.x + (uz * vx - ux * vz) * expected.y + (ux * vy - uy * vx) * expected.z;
}

// Same winding convention as the warship hulls in main.js (reverseFaces: true).
function meshFromData(name, scene, positions, indices, flatShaded = false) {
  const mesh = new Mesh(name, scene);
  const reversed = [];
  for (let i = 0; i < indices.length; i += 3) reversed.push(indices[i], indices[i + 2], indices[i + 1]);
  const normals = [];
  VertexData.ComputeNormals(positions, reversed, normals);
  const data = new VertexData();
  data.positions = positions;
  data.indices = reversed;
  data.normals = normals;
  data.applyToMesh(mesh);
  if (flatShaded) mesh.convertToFlatShadedMesh();
  return mesh;
}
