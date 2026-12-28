import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { MeshBuilder } from "@babylonjs/core/Meshes/meshBuilder";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import "@babylonjs/core/Meshes/Builders/boxBuilder";
import "@babylonjs/core/Meshes/Builders/cylinderBuilder";
import { applyShipPaint } from "./shipPaint.js";

// A supply freighter in torpedo-boat model units (the root is scaled like a
// torpedo boat). The torpedo boat is 7.9 long and 1.6 wide; the freighter is
// about 2.2 times as long, with a deeper draft and a higher freeboard. The
// water surface is at model y = 0.2, as for the torpedo boat.
//
// Detail stays at the level of the torpedo boat: angular hull sections, boxes
// for the deckhouses, cylinders for funnel and masts. No railings or fittings.

export const FREIGHTER_WATERLINE_MODEL_Y = 0.2;

export function freighterHullSections() {
  return [
    { z: -8.4, topWidth: 1.5, chineWidth: 1.0, top: 1.24, chine: 0.08, keel: -0.08 },
    { z: -7.9, topWidth: 2.15, chineWidth: 1.75, top: 1.2, chine: -0.24, keel: -0.44 },
    { z: -7.0, topWidth: 2.62, chineWidth: 2.32, top: 1.15, chine: -0.35, keel: -0.55 },
    { z: -5.5, topWidth: 2.8, chineWidth: 2.6, top: 1.08, chine: -0.38, keel: -0.58 },
    { z: -2.0, topWidth: 2.85, chineWidth: 2.7, top: 1.02, chine: -0.4, keel: -0.6 },
    { z: 2.0, topWidth: 2.85, chineWidth: 2.7, top: 1.02, chine: -0.4, keel: -0.6 },
    { z: 5.0, topWidth: 2.7, chineWidth: 2.42, top: 1.08, chine: -0.38, keel: -0.58 },
    { z: 7.0, topWidth: 2.1, chineWidth: 1.6, top: 1.22, chine: -0.3, keel: -0.52 },
    { z: 8.2, topWidth: 1.1, chineWidth: 0.6, top: 1.38, chine: -0.15, keel: -0.4 },
    { z: 8.9, topWidth: 0, chineWidth: 0, top: 1.48, chine: 0.0, keel: -0.15 }
  ];
}

export function getFreighterDeckY(z) {
  const sections = freighterHullSections();
  if (z <= sections[0].z) return sections[0].top;
  for (let i = 0; i < sections.length - 1; i += 1) {
    const from = sections[i];
    const to = sections[i + 1];
    if (z <= to.z) return from.top + (to.top - from.top) * (z - from.z) / (to.z - from.z);
  }
  return sections[sections.length - 1].top;
}

export function freighterLength() {
  const sections = freighterHullSections();
  return sections[sections.length - 1].z - sections[0].z;
}

export function freighterBeam() {
  return Math.max(...freighterHullSections().map((section) => section.topWidth));
}

/**
 * Builds the freighter. teamMaterials is the fleet material set the warships use
 * ({ hull, deck, cabin, funnel }); windowMaterial is the bridge window material.
 */
export function createFreighterModel(scene, { name = "freighter", teamMaterials, windowMaterial = null, scale = 1 }) {
  const root = new TransformNode(name, scene);
  root.scaling.setAll(scale);
  const meshes = [];
  const add = (mesh, material) => {
    mesh.parent = root;
    mesh.material = material;
    mesh.isPickable = false;
    meshes.push(mesh);
    return mesh;
  };
  // Funnel and masts stay one colour: applyShipPaint skips meshes it marks as already painted.
  const addPlain = (mesh, material) => {
    add(mesh, material);
    mesh.metadata = { ...mesh.metadata, angularFleetPaint: true };
    return mesh;
  };

  add(createHullMesh(`${name}_hull`, scene), teamMaterials.hull);
  add(createDeckMesh(`${name}_deck`, scene), teamMaterials.deck);

  // Four hatch blocks, two forward and two aft of the midship house.
  for (const [index, z] of [6.0, 3.5, -2.9, -5.2].entries()) {
    add(deckBox(`${name}_hatch_${index}`, scene, 1.4, 0.16, 1.7, z), teamMaterials.cabin);
  }

  // Midship house with bridge deck and wheelhouse; engine and funnel amidships.
  const house = add(deckBox(`${name}_house`, scene, 2.1, 0.5, 3.0, 0.2), teamMaterials.cabin);
  const bridgeDeck = add(standingBox(`${name}_bridge_deck`, scene, 1.75, 0.42, 1.4, 0.9, house.metadata.topY),
    teamMaterials.cabin);
  const wheelhouseZ = 1.3;
  const wheelhouseDepth = 0.6;
  const wheelhouse = add(standingBox(`${name}_wheelhouse`, scene, 1.2, 0.34, wheelhouseDepth, wheelhouseZ,
    bridgeDeck.metadata.topY), teamMaterials.cabin);
  if (windowMaterial) {
    const windowWidth = 0.17;
    const windowHeight = 0.11;
    const windowGap = 0.09;
    for (let i = 0; i < 4; i += 1) {
      const window = MeshBuilder.CreateBox(`${name}_bridge_window_${i}`,
        { width: windowWidth, height: windowHeight, depth: 0.008 }, scene);
      window.position.set((i - 1.5) * (windowWidth + windowGap), wheelhouse.metadata.topY - 0.13,
        wheelhouseZ + wheelhouseDepth * 0.5 + 0.01);
      add(window, windowMaterial);
    }
  }
  const funnel = MeshBuilder.CreateCylinder(`${name}_funnel`,
    { diameterTop: 0.5, diameterBottom: 0.6, height: 1.05, tessellation: 12 }, scene);
  funnel.position.set(0, house.metadata.topY + 0.52, -0.75);
  addPlain(funnel, teamMaterials.funnel);

  // Small aft house over the steering gear.
  add(deckBox(`${name}_poop_house`, scene, 1.9, 0.36, 1.5, -7.0), teamMaterials.cabin);

  // Two masts between the hatches, each with a yard and one derrick toward its hold.
  for (const [index, mast] of [{ z: 4.75, derrick: 1 }, { z: -4.05, derrick: -1 }].entries()) {
    const deckY = getFreighterDeckY(mast.z);
    add(deckBox(`${name}_mast_house_${index}`, scene, 0.55, 0.22, 0.45, mast.z), teamMaterials.cabin);
    const height = 2.7;
    const pole = MeshBuilder.CreateCylinder(`${name}_mast_${index}`,
      { diameterTop: 0.055, diameterBottom: 0.095, height, tessellation: 8 }, scene);
    pole.position.set(0, deckY + height * 0.5, mast.z);
    addPlain(pole, teamMaterials.funnel);
    const yard = MeshBuilder.CreateCylinder(`${name}_yard_${index}`,
      { diameter: 0.045, height: 1.15, tessellation: 6 }, scene);
    yard.rotation.z = Math.PI / 2;
    yard.position.set(0, deckY + height * 0.76, mast.z);
    addPlain(yard, teamMaterials.funnel);
    const derrickLength = 1.9;
    const derrickAngle = 0.5;
    const derrick = MeshBuilder.CreateCylinder(`${name}_derrick_${index}`,
      { diameterTop: 0.035, diameterBottom: 0.055, height: derrickLength, tessellation: 6 }, scene);
    derrick.rotation.x = mast.derrick * (Math.PI / 2 - derrickAngle);
    derrick.position.set(0, deckY + 0.35 + Math.sin(derrickAngle) * derrickLength * 0.5,
      mast.z + mast.derrick * Math.cos(derrickAngle) * derrickLength * 0.5);
    addPlain(derrick, teamMaterials.funnel);
  }

  applyShipPaint(root);
  return { root, meshes };
}

function createHullMesh(name, scene) {
  const sections = freighterHullSections();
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

function createDeckMesh(name, scene) {
  const sections = freighterHullSections();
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

// A box whose bottom follows the sheer of the deck.
function deckBox(name, scene, width, height, depth, z) {
  const backZ = z - depth * 0.5;
  const frontZ = z + depth * 0.5;
  const backBottomY = getFreighterDeckY(backZ) - 0.004;
  const frontBottomY = getFreighterDeckY(frontZ) - 0.004;
  const topY = Math.max(backBottomY, frontBottomY) + height;
  return box(name, scene, width, backZ, frontZ, backBottomY, frontBottomY, topY);
}

// A box standing on a flat surface at bottomY.
function standingBox(name, scene, width, height, depth, z, bottomY) {
  return box(name, scene, width, z - depth * 0.5, z + depth * 0.5, bottomY - 0.002, bottomY - 0.002, bottomY + height);
}

function box(name, scene, width, backZ, frontZ, backBottomY, frontBottomY, topY) {
  const minX = -width * 0.5;
  const maxX = width * 0.5;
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
