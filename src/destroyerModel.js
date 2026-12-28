import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { MeshBuilder } from "@babylonjs/core/Meshes/meshBuilder";
import "@babylonjs/core/Meshes/Builders/boxBuilder";
import "@babylonjs/core/Meshes/Builders/cylinderBuilder";
import {
  createSectionDeckMesh,
  createSectionHullMesh,
  deckFittedBox,
  deckYFromSections,
  standingBox
} from "./shipHullGeometry.js";

// A destroyer in torpedo-boat model units (the root is scaled like a torpedo
// boat, water at model y = 0.2). About 1.75 torpedo boats long, loosely after
// the 1936 type: raised forecastle, gun A on the deck, a raised platform
// (Podest) with flak in front of the bridge, two funnels, one fixed
// torpedo tube per side on the forecastle, a flak between the funnels, a high flak platform
// and a raised aft gun.
//
// The model only builds hull, decks, houses, platforms and torpedo tubes. The
// guns and depth-charge gear are the torpedo boat's own builders; the model
// returns where they go (anchors).

export const DESTROYER_WATERLINE_MODEL_Y = 0.2;

export function destroyerHullSections() {
  return [
    { z: -6.6, topWidth: 1.3, chineWidth: 1.0, top: 0.78, chine: 0.18, keel: 0.1 },
    { z: -6.0, topWidth: 1.75, chineWidth: 1.45, top: 0.78, chine: 0.0, keel: -0.12 },
    { z: -4.5, topWidth: 2.0, chineWidth: 1.7, top: 0.78, chine: -0.06, keel: -0.2 },
    { z: -1.0, topWidth: 2.1, chineWidth: 1.78, top: 0.78, chine: -0.08, keel: -0.22 },
    { z: 2.06, topWidth: 2.08, chineWidth: 1.74, top: 0.8, chine: -0.08, keel: -0.22 },
    // Forecastle break: a short, steep step up like the torpedo boat's.
    { z: 2.14, topWidth: 2.07, chineWidth: 1.73, top: 1.0, chine: -0.08, keel: -0.22 },
    { z: 4.5, topWidth: 1.8, chineWidth: 1.4, top: 1.04, chine: -0.06, keel: -0.2 },
    { z: 6.2, topWidth: 1.05, chineWidth: 0.7, top: 1.1, chine: 0.0, keel: -0.12 },
    { z: 7.2, topWidth: 0, chineWidth: 0, top: 1.16, chine: 0.12, keel: 0.02 }
  ];
}

export function getDestroyerDeckY(z) {
  return deckYFromSections(destroyerHullSections(), z);
}

export function destroyerLength() {
  const sections = destroyerHullSections();
  return sections[sections.length - 1].z - sections[0].z;
}

/**
 * Builds hull and superstructure. teamMaterials is the fleet material set
 * ({ hull, deck, cabin, funnel }); tubeOpeningMaterial darkens the tube mouths.
 * Returns { root, meshes, anchors }; the caller adds the guns and then applies the paint.
 */
export function createDestroyerModel(scene, { name = "destroyer", teamMaterials, windowMaterial = null, tubeOpeningMaterial = null, scale = 1 }) {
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
  // Funnels and mast stay one colour: applyShipPaint skips meshes it marks as already painted.
  const addPlain = (mesh, material) => {
    add(mesh, material);
    mesh.metadata = { ...mesh.metadata, angularFleetPaint: true };
    return mesh;
  };
  const house = (suffix, width, height, depth, z, x = 0) =>
    add(deckFittedBox(`${name}_${suffix}`, scene, getDestroyerDeckY, width, height, depth, z, x), teamMaterials.cabin);
  const onTop = (suffix, width, height, depth, z, bottomY) =>
    add(standingBox(`${name}_${suffix}`, scene, width, height, depth, z, bottomY), teamMaterials.cabin);

  const sections = destroyerHullSections();
  add(createSectionHullMesh(`${name}_hull`, scene, sections), teamMaterials.hull);
  add(createSectionDeckMesh(`${name}_deck`, scene, sections), teamMaterials.deck);

  // Podest for the forward flak: narrower than the deck, lower than the bridge windows.
  const flakPodest = house("forward_podest", 0.86, 0.16, 0.9, 4.75);

  // Bridge: a two-level block on the forecastle, wheelhouse with a window band.
  const bridgeBase = house("bridge_base", 1.5, 0.72, 1.35, 3.2);
  const wheelhouseZ = 3.42;
  const wheelhouseDepth = 0.78;
  const wheelhouse = onTop("bridge_house", 1.24, 0.34, wheelhouseDepth, wheelhouseZ, bridgeBase.metadata.topY);
  onTop("bridge_roof_platform", 0.62, 0.12, 0.42, 3.3, wheelhouse.metadata.topY);
  const windowTopY = wheelhouse.metadata.topY - 0.07;
  const windowHeight = 0.11;
  if (windowMaterial) {
    const frontZ = wheelhouseZ + wheelhouseDepth * 0.5 + 0.009;
    for (let i = 0; i < 6; i += 1) {
      const window = MeshBuilder.CreateBox(`${name}_bridge_window_${i}`,
        { width: 0.13, height: windowHeight, depth: 0.008 }, scene);
      window.position.set((i - 2.5) * 0.19, windowTopY - windowHeight * 0.5, frontZ);
      add(window, windowMaterial);
    }
    for (const side of [-1, 1]) {
      for (let i = 0; i < 2; i += 1) {
        const window = MeshBuilder.CreateBox(`${name}_bridge_window_side_${side}_${i}`,
          { width: 0.008, height: windowHeight, depth: 0.13 }, scene);
        window.position.set(side * (0.62 + 0.009), windowTopY - windowHeight * 0.5, wheelhouseZ + 0.2 - i * 0.2);
        add(window, windowMaterial);
      }
    }
  }

  // Pole mast behind the bridge.
  const mastHeight = 2.1;
  const mastBottomY = bridgeBase.metadata.topY;
  addPlain(cylinder(`${name}_mast`, scene, 0.05, 0.085, mastHeight, 0, mastBottomY + mastHeight * 0.5, 2.68), teamMaterials.funnel);
  const yard = addPlain(cylinder(`${name}_yard`, scene, 0.04, 0.04, 1.2, 0, mastBottomY + mastHeight * 0.72, 2.68), teamMaterials.funnel);
  yard.rotation.z = Math.PI / 2;

  // Two funnels on low casings.
  for (const [index, z] of [1.25, -0.95].entries()) {
    const casing = house(`funnel_casing_${index}`, 0.78, 0.26, 1.0, z);
    addPlain(cylinder(`${name}_funnel_${index}`, scene, 0.42, 0.5, 0.82, 0, casing.metadata.topY + 0.41, z), teamMaterials.funnel);
  }

  // One fixed tube per side on the forecastle, as on the torpedo boat: the hull narrows
  // toward the bow, so the mouths reach past the side and a torpedo drops into the water.
  for (const side of [-1, 1]) {
    createSideTorpedoTube(`${name}_tube_${side < 0 ? "p" : "s"}`, scene, add, teamMaterials, tubeOpeningMaterial, side, 5.3);
  }

  // Low platform between the funnels, below the funnel casings, for a third flak.
  const midFlakPodest = house("mid_flak_podest", 0.8, 0.16, 0.78, 0.15);

  // High flak platform aft of the second funnel.
  const highFlakHouse = house("high_flak_house", 1.0, 0.5, 1.0, -2.12);

  // Aft deckhouse carrying the raised aft gun.
  const aftHouse = house("aft_deckhouse", 1.1, 0.3, 1.25, -4.3);

  // Stands for the side throwers, which sit 0.18 above the deck as on the torpedo boat.
  const throwerZ = [-5.0, -5.62];
  for (const [index, z] of throwerZ.entries()) {
    for (const side of [-1, 1]) {
      house(`thrower_stand_${index}_${side < 0 ? "p" : "s"}`, 0.26, 0.18, 0.3, z, side * 0.66);
    }
  }

  return {
    root,
    meshes,
    anchors: {
      forwardCannon: { z: 5.95, deckY: getDestroyerDeckY(5.95) },
      forwardFlak: { z: 4.75, deckY: flakPodest.metadata.topY },
      midFlak: { z: 0.15, deckY: midFlakPodest.metadata.topY },
      highFlak: { z: -2.12, deckY: highFlakHouse.metadata.topY },
      aftCannon: { z: -4.3, deckY: aftHouse.metadata.topY },
      sternRackZ: -6.0,
      throwers: throwerZ.map((z) => ({ z, x: 0.66 })),
      // Just ahead of the window band, so the preview needs no hidden-mesh list like the torpedo boat's.
      bridgeEye: { x: 0, y: windowTopY - windowHeight * 0.4, z: wheelhouseZ + wheelhouseDepth * 0.5 + 0.03 }
    }
  };
}

function createSideTorpedoTube(name, scene, add, teamMaterials, tubeOpeningMaterial, side, z) {
  // Same tube as the torpedo boat's.
  const tubeLength = 1.76;
  const tubeDiameter = 0.168;
  const x = side * 0.66;
  const saddleZ = [z - 0.65, z];
  const tubeY = Math.max(...saddleZ.map(getDestroyerDeckY)) + 0.06 + tubeDiameter * 0.5;
  // "_tube_" in the names keeps the tubes out of the angular paint, as on the torpedo boat.
  const tube = add(cylinder(`${name}_torpedo_tube`, scene, tubeDiameter, tubeDiameter, tubeLength, x, tubeY, z), teamMaterials.hull);
  tube.rotation.x = Math.PI / 2;
  const mouthZ = z + tubeLength * 0.5;
  const cap = add(cylinder(`${name}_tube_cap`, scene, 0.204, 0.204, 0.08, x, tubeY, mouthZ), teamMaterials.hull);
  cap.rotation.x = Math.PI / 2;
  if (tubeOpeningMaterial) {
    const opening = add(cylinder(`${name}_tube_opening`, scene, 0.142, 0.142, 0.012, x, tubeY, mouthZ + 0.041), tubeOpeningMaterial);
    opening.rotation.x = Math.PI / 2;
  }
  for (const [index, saddle] of saddleZ.entries()) {
    add(deckFittedBox(`${name}_tube_saddle_${index}`, scene, getDestroyerDeckY, 0.2, tubeY - tubeDiameter * 0.5 - getDestroyerDeckY(saddle) + 0.01,
      0.12, saddle, x), teamMaterials.hull);
  }
}

function cylinder(name, scene, diameterTop, diameterBottom, height, x, y, z) {
  const mesh = MeshBuilder.CreateCylinder(name, { diameterTop, diameterBottom, height, tessellation: 12 }, scene);
  mesh.position.set(x, y, z);
  return mesh;
}
