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
// Forecastle positions; the bow is 15% longer ahead of the bridge than first drawn.
const forwardFlakZ = 4.98;
const forwardCannonZ = 6.36;
// Tube centre and side offset; the mouth (z + 0.88) just reaches the narrowing side.
// The client's destroyerTorpedoLaunchDefaults and the server's HullProfile.DESTROYER match this.
export const DESTROYER_TUBE = { z: 5.3, x: 0.62, length: 1.76 };

export function destroyerHullSections() {
  return [
    { z: -6.6, topWidth: 1.3, chineWidth: 1.0, top: 0.78, chine: 0.18, keel: 0.1 },
    { z: -6.0, topWidth: 1.75, chineWidth: 1.45, top: 0.78, chine: 0.0, keel: -0.12 },
    { z: -4.5, topWidth: 2.0, chineWidth: 1.7, top: 0.78, chine: -0.06, keel: -0.2 },
    { z: -1.0, topWidth: 2.1, chineWidth: 1.78, top: 0.78, chine: -0.08, keel: -0.22 },
    { z: 2.06, topWidth: 2.08, chineWidth: 1.74, top: 0.8, chine: -0.08, keel: -0.22 },
    // Forecastle break: a short, steep step up like the torpedo boat's.
    { z: 2.14, topWidth: 2.07, chineWidth: 1.73, top: 1.0, chine: -0.08, keel: -0.22 },
    // Bow: 15% longer than first drawn and convex, full for a long way and narrowing late.
    { z: 3.0, topWidth: 2.028, chineWidth: 1.663, top: 1.012, chine: -0.08, keel: -0.22 },
    { z: 3.816, topWidth: 1.987, chineWidth: 1.629, top: 1.024, chine: -0.076, keel: -0.217 },
    { z: 4.584, topWidth: 1.871, chineWidth: 1.534, top: 1.044, chine: -0.063, keel: -0.203 },
    { z: 5.256, topWidth: 1.703, chineWidth: 1.396, top: 1.067, chine: -0.042, keel: -0.181 },
    { z: 5.832, topWidth: 1.503, chineWidth: 1.233, top: 1.089, chine: -0.017, keel: -0.152 },
    { z: 6.312, topWidth: 1.29, chineWidth: 1.058, top: 1.109, chine: 0.008, keel: -0.121 },
    { z: 6.744, topWidth: 1.052, chineWidth: 0.863, top: 1.129, chine: 0.036, keel: -0.088 },
    { z: 7.104, topWidth: 0.809, chineWidth: 0.663, top: 1.146, chine: 0.062, keel: -0.055 },
    { z: 7.392, topWidth: 0.569, chineWidth: 0.467, top: 1.161, chine: 0.084, keel: -0.026 },
    { z: 7.608, topWidth: 0.341, chineWidth: 0.28, top: 1.172, chine: 0.103, keel: -0.002 },
    { z: 7.742, topWidth: 0.148, chineWidth: 0.122, top: 1.179, chine: 0.115, keel: 0.013 },
    { z: 7.8, topWidth: 0.0, chineWidth: 0.0, top: 1.182, chine: 0.12, keel: 0.02 }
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
// Funnels: taller casings and larger funnels with a dark cap; the server's funnel hit boxes match.
export const DESTROYER_FUNNEL = { casingHeight: 0.38, top: 0.52, bottom: 0.6, height: 1.05 };
// Raked stem: one straight line from the forefoot at z 7.104 up to the deck tip, so the stem leans
// forward evenly (about 30 degrees) without a kink where an upright stem met a sloping forefoot.
// It changes only the underwater and stem lines; deck, outline and the server's hull stay the same.
export const DESTROYER_STEM_RAKE = { fromZ: 7.104, tipGap: 0.02 };

export function rakedHullSections() {
  const sections = destroyerHullSections();
  const from = sections.find((section) => section.z === DESTROYER_STEM_RAKE.fromZ);
  const tip = sections.at(-1);
  const tipKeel = tip.top - DESTROYER_STEM_RAKE.tipGap;
  return sections.map((section) => {
    if (section.z <= from.z) return section;
    const t = (section.z - from.z) / (tip.z - from.z);
    const keel = from.keel + (tipKeel - from.keel) * t;
    return { ...section, keel, chine: Math.min(section.top, Math.max(section.chine, keel + 0.1)) };
  });
}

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
  add(createSectionHullMesh(`${name}_hull`, scene, rakedHullSections()), teamMaterials.hull);
  add(createSectionDeckMesh(`${name}_deck`, scene, sections), teamMaterials.deck);

  // Podest for the forward flak: narrower than the deck, lower than the bridge windows.
  const flakPodest = house("forward_podest", 0.86, 0.16, 0.9, forwardFlakZ);

  // Bridge: a two-level block on the forecastle, wheelhouse with a window band.
  // The base reaches 0.3 ahead of the wheelhouse: a bridge ledge with a breastwork, which
  // frames the captain's view and gives the forecastle a scale.
  const bridgeBase = house("bridge_base", 1.5, 0.72, 1.6, 3.325);
  const wheelhouseZ = 3.42;
  const wheelhouseDepth = 0.78;
  const wheelhouse = onTop("bridge_house", 1.24, 0.34, wheelhouseDepth, wheelhouseZ, bridgeBase.metadata.topY);
  const roofPlatform = onTop("bridge_roof_platform", 0.62, 0.12, 0.42, 3.3, wheelhouse.metadata.topY);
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

  const breastworkZ = 3.325 + 0.8 - 0.025;
  add(standingBox(`${name}_bridge_breastwork`, scene, 1.5, 0.07, 0.04, breastworkZ, bridgeBase.metadata.topY), teamMaterials.hull);
  for (const side of [-1, 1]) {
    add(standingBox(`${name}_bridge_breastwork_side_${side < 0 ? "p" : "s"}`, scene, 0.04, 0.07, 0.3,
      breastworkZ - 0.15, bridgeBase.metadata.topY, side * 0.73), teamMaterials.hull);
  }

  // Forecastle fitting: a V-shaped breakwater ahead of gun A. No jackstaff: it stood in the forward cannon's line of fire.
  for (const side of [-1, 1]) {
    const arm = add(standingBox(`${name}_breakwater_${side < 0 ? "p" : "s"}`, scene, 0.03, 0.065, 0.44, 0, 0, 0), teamMaterials.hull);
    arm.position.set(side * 0.16, getDestroyerDeckY(6.95) - 0.01, 6.95);
    arm.rotation.y = side * -0.95;
  }

  // Pole mast behind the bridge.
  const mastHeight = 2.1;
  const mastBottomY = bridgeBase.metadata.topY;
  addPlain(cylinder(`${name}_mast`, scene, 0.05, 0.085, mastHeight, 0, mastBottomY + mastHeight * 0.5, 2.68), teamMaterials.funnel);
  const yard = addPlain(cylinder(`${name}_yard`, scene, 0.04, 0.04, 1.2, 0, mastBottomY + mastHeight * 0.72, 2.68), teamMaterials.funnel);
  yard.rotation.z = Math.PI / 2;

  // Two funnels on low casings.
  for (const [index, z] of [1.25, -0.95].entries()) {
    const funnel = DESTROYER_FUNNEL;
    const casing = house(`funnel_casing_${index}`, 0.78, funnel.casingHeight, 1.0, z);
    addPlain(cylinder(`${name}_funnel_${index}`, scene, funnel.top, funnel.bottom, funnel.height, 0, casing.metadata.topY + funnel.height * 0.5, z), teamMaterials.funnel);
    if (tubeOpeningMaterial) {
      add(cylinder(`${name}_funnel_cap_${index}`, scene, funnel.top + 0.02, funnel.top + 0.02, 0.07, 0, casing.metadata.topY + funnel.height - 0.03, z), tubeOpeningMaterial);
    }
  }

  // One fixed tube per side on the forecastle, as on the torpedo boat. The tube rests on
  // deck; only the mouth reaches the narrowing side, so a torpedo still drops into the water.
  for (const side of [-1, 1]) {
    createSideTorpedoTube(`${name}_tube_${side < 0 ? "p" : "s"}`, scene, add, teamMaterials, tubeOpeningMaterial, side, DESTROYER_TUBE.z);
  }

  // Low platform between the funnels, below the funnel casings, for one cannon on the centre
  // line; it fires over either side, the funnels close it fore and aft.
  const midGunPodest = house("mid_gun_podest", 0.7, 0.16, 0.7, 0.15);

  // High flak platform aft of the second funnel.
  const highFlakHouse = house("high_flak_house", 1.0, 0.32, 1.0, -2.12);
  // Narrow connecting piece between the aft flak platform and the aft gun's deckhouse.
  house("aft_connector", 0.5, 0.22, 1.1, -3.15);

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
      forwardCannon: { z: forwardCannonZ, deckY: getDestroyerDeckY(forwardCannonZ) },
      forwardFlak: { z: forwardFlakZ, deckY: flakPodest.metadata.topY },
      midCannon: { z: 0.15, deckY: midGunPodest.metadata.topY },
      highFlak: { z: -2.12, deckY: highFlakHouse.metadata.topY },
      aftCannon: { z: -4.3, deckY: aftHouse.metadata.topY },
      sternRackZ: -6.0,
      throwers: throwerZ.map((z) => ({ z, x: 0.66 })),
      // Just ahead of the window band, so the preview needs no hidden-mesh list like the torpedo boat's.
      bridgeEye: { x: 0, y: windowTopY - windowHeight * 0.4, z: wheelhouseZ + wheelhouseDepth * 0.5 + 0.03 },
      // The destroyer's look-out sits at the mast top: not realistic, but the widest view.
      bridgeRoof: { x: 0, y: mastBottomY + mastHeight, z: 2.68 }
    }
  };
}

function createSideTorpedoTube(name, scene, add, teamMaterials, tubeOpeningMaterial, side, z) {
  // Same tube as the torpedo boat's.
  const tubeLength = DESTROYER_TUBE.length;
  const tubeDiameter = 0.168;
  const x = side * DESTROYER_TUBE.x;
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
