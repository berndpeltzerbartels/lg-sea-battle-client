import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { MeshBuilder } from "@babylonjs/core/Meshes/meshBuilder";
import "@babylonjs/core/Meshes/Builders/boxBuilder";
import "@babylonjs/core/Meshes/Builders/cylinderBuilder";
import { applyShipPaint } from "./shipPaint.js";
import {
  createSectionDeckMesh,
  createSectionHullMesh,
  deckFittedBox,
  deckYFromSections,
  standingBox
} from "./shipHullGeometry.js";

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
  return deckYFromSections(freighterHullSections(), z);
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

  add(createSectionHullMesh(`${name}_hull`, scene, freighterHullSections()), teamMaterials.hull);
  add(createSectionDeckMesh(`${name}_deck`, scene, freighterHullSections()), teamMaterials.deck);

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

function deckBox(name, scene, width, height, depth, z) {
  return deckFittedBox(name, scene, getFreighterDeckY, width, height, depth, z);
}
