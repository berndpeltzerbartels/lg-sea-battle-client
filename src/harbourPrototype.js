// Optical harbour prototype: a quay set into a coastline, two piers, two breakwaters with harbour
// lights, a boom across the entrance, oil tanks, sheds, a crane and moored ships. No game rules yet.
//
// The harbour is laid out in its own frame: x runs along the shore, z points out to sea, y is up,
// the water line is y = 0. Static parts are merged per material, so the whole harbour costs only a
// few draw calls; the moored ships are the normal ship models.
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { MeshBuilder } from "@babylonjs/core/Meshes/meshBuilder";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";

export const HARBOUR_QUAY_TOP = 1.5;
const PIER_TOP = 1.3;
const MOLE_TOP = 2.4;

/**
 * Where a harbour sits on a coastline: the shore point at the given angle (in the coastline's own
 * elliptic angle) and the outward normal there. coastRadius(angle) is the coastline's radius factor.
 */
export function harbourFrame(land, angle, coastRadius) {
  const rx = land.rx ?? land.radius ?? 28;
  const rz = land.rz ?? land.radius ?? 28;
  const point = (a) => ({
    x: land.x + Math.cos(a) * rx * coastRadius(a, land),
    z: land.z + Math.sin(a) * rz * coastRadius(a, land)
  });
  const shore = point(angle);
  const before = point(angle - 0.01);
  const after = point(angle + 0.01);
  let tx = after.x - before.x;
  let tz = after.z - before.z;
  const length = Math.hypot(tx, tz) || 1;
  tx /= length;
  tz /= length;
  // The normal that points away from the land's centre.
  let nx = tz;
  let nz = -tx;
  if (nx * (shore.x - land.x) + nz * (shore.z - land.z) < 0) {
    nx = -nx;
    nz = -nz;
  }
  return { x: shore.x, z: shore.z, heading: Math.atan2(nx, nz) };
}

// Part of each colour is shadow fill, the rest sun-lit diffuse, so lit tops do not bleach.
const HARBOUR_SHADOW_FILL = 0.30;
const HARBOUR_SUN_SHARE = 0.78;

function material(scene, name, r, g, b, options = {}) {
  const m = new StandardMaterial(`harbour_${name}`, scene);
  const sunShare = options.emissive ? 1 : HARBOUR_SUN_SHARE;
  m.diffuseColor = new Color3(r * sunShare, g * sunShare, b * sunShare);
  m.specularColor = new Color3(0.05, 0.05, 0.05);
  // Hand-built prisms are closed but not consistently wound; both sides keep them solid.
  m.backFaceCulling = false;
  if (options.emissive) {
    m.emissiveColor = new Color3(...options.emissive);
    m.disableLighting = true;
  } else {
    // Sky and water light concrete in shadow; the game's ambient is too weak for that,
    // so faces turned from the sun would read as black blocks from a ship.
    m.emissiveColor = new Color3(r * HARBOUR_SHADOW_FILL, g * HARBOUR_SHADOW_FILL, b * HARBOUR_SHADOW_FILL);
  }
  return m;
}

function box(scene, parts, key, name, x0, x1, z0, z1, y0, y1) {
  const mesh = MeshBuilder.CreateBox(name, { width: x1 - x0, depth: z1 - z0, height: y1 - y0 }, scene);
  mesh.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  (parts[key] ??= []).push(mesh);
  return mesh;
}

function cylinder(scene, parts, key, name, x, z, y0, height, diameterTop, diameterBottom = diameterTop, tessellation = 14) {
  const mesh = MeshBuilder.CreateCylinder(name, { height, diameterTop, diameterBottom, tessellation }, scene);
  mesh.position.set(x, y0 + height / 2, z);
  (parts[key] ??= []).push(mesh);
  return mesh;
}

/**
 * A prism along local x from -length/2 to length/2 with the given cross-section [[z, y], ...] (a convex
 * outline, counter-clockwise seen from +x). Flat-shaded: every face gets its own vertices.
 */
function prism(scene, name, length, profile) {
  const positions = [];
  const normals = [];
  const indices = [];
  const half = length / 2;
  const cz = profile.reduce((sum, [z]) => sum + z, 0) / profile.length;
  const cy = profile.reduce((sum, [, y]) => sum + y, 0) / profile.length;
  const face = (corners, normal) => {
    const i = positions.length / 3;
    corners.forEach((corner) => { positions.push(...corner); normals.push(...normal); });
    for (let k = 1; k < corners.length - 1; k += 1) indices.push(i, i + k, i + k + 1);
  };
  for (let k = 0; k < profile.length; k += 1) {
    const [z0, y0] = profile[k];
    const [z1, y1] = profile[(k + 1) % profile.length];
    // The side's normal is perpendicular to its edge, pointing away from the section's centre.
    let nz = y1 - y0;
    let ny = -(z1 - z0);
    const len = Math.hypot(nz, ny) || 1;
    nz /= len;
    ny /= len;
    if (nz * ((z0 + z1) / 2 - cz) + ny * ((y0 + y1) / 2 - cy) < 0) { nz = -nz; ny = -ny; }
    face([[-half, y0, z0], [half, y0, z0], [half, y1, z1], [-half, y1, z1]], [0, ny, nz]);
  }
  face(profile.map(([z, y]) => [half, y, z]), [1, 0, 0]);
  face(profile.map(([z, y]) => [-half, y, z]), [-1, 0, 0]);
  const data = new VertexData();
  data.positions = positions;
  data.indices = indices;
  data.normals = normals;
  // Boxes and cylinders carry texture coordinates; merging needs the same attributes everywhere.
  data.uvs = new Array(positions.length / 3 * 2).fill(0);
  const mesh = new Mesh(name, scene);
  data.applyToMesh(mesh);
  return mesh;
}

/** A concrete breakwater from a to b: steep concrete walls, a slightly raised edge along the crest. */
function mole(scene, parts, name, ax, az, bx, bz, width) {
  // Overlap the ends a little, so two arms meet without a gap at the corner.
  const length = Math.hypot(bx - ax, bz - az) + width * 0.6;
  const w = width / 2;
  const body = prism(scene, name, length, [[-w * 1.18, -4], [w * 1.18, -4], [w, MOLE_TOP], [-w, MOLE_TOP]]);
  const angle = -Math.atan2(bz - az, bx - ax);
  body.rotation.y = angle;
  body.position.set((ax + bx) / 2, 0, (az + bz) / 2);
  (parts.mole ??= []).push(body);
  const crest = MeshBuilder.CreateBox(`${name}_crest`, { width: length - 0.4, depth: width - 1.6, height: 0.3 }, scene);
  crest.rotation.y = angle;
  crest.position.set(body.position.x, MOLE_TOP + 0.15, body.position.z);
  (parts.concrete ??= []).push(crest);
}

function harbourLight(scene, parts, name, x, z, lit) {
  cylinder(scene, parts, "mole", `${name}_base`, x, z, MOLE_TOP, 1.0, 3.2, 3.6, 10);
  cylinder(scene, parts, "quayWall", `${name}_tower`, x, z, MOLE_TOP + 1.0, 5.2, 1.5, 1.9, 10);
  cylinder(scene, parts, lit, `${name}_band`, x, z, MOLE_TOP + 6.2, 1.4, 1.5, 1.5, 10);
  cylinder(scene, parts, "dark", `${name}_gallery`, x, z, MOLE_TOP + 7.6, 0.3, 2.4, 2.4, 10);
  cylinder(scene, parts, `${lit}Lamp`, `${name}_lamp`, x, z, MOLE_TOP + 7.9, 0.9, 1.0, 1.0, 10);
  cylinder(scene, parts, "dark", `${name}_cap`, x, z, MOLE_TOP + 8.8, 0.5, 0.4, 1.5, 10);
}

function pier(scene, parts, name, x0, x1, z0, z1) {
  box(scene, parts, "pier", `${name}_deck`, x0, x1, z0, z1, PIER_TOP - 0.6, PIER_TOP);
  box(scene, parts, "quayWall", `${name}_beam`, x0 + 0.5, x1 - 0.5, z0, z1, PIER_TOP - 1.3, PIER_TOP - 0.6);
  for (let z = z0 + 4; z < z1; z += 8) {
    box(scene, parts, "quayWall", `${name}_pile_l_${z}`, x0 + 0.3, x0 + 1.1, z - 0.4, z + 0.4, -3, PIER_TOP - 0.6);
    box(scene, parts, "quayWall", `${name}_pile_r_${z}`, x1 - 1.1, x1 - 0.3, z - 0.4, z + 0.4, -3, PIER_TOP - 0.6);
  }
  for (let z = z0 + 6; z < z1 - 2; z += 12) {
    cylinder(scene, parts, "dark", `${name}_bollard_l_${z}`, x0 + 0.6, z, PIER_TOP, 0.7, 0.5, 0.55, 8);
    cylinder(scene, parts, "dark", `${name}_bollard_r_${z}`, x1 - 0.6, z, PIER_TOP, 0.7, 0.5, 0.55, 8);
  }
}

function oilTank(scene, parts, name, x, z, ground, diameter, height) {
  cylinder(scene, parts, "concrete", `${name}_plinth`, x, z, ground - 2, 2.35, diameter + 1.6, diameter + 2.2, 18);
  cylinder(scene, parts, "tank", `${name}_shell`, x, z, ground + 0.35, height, diameter, diameter, 24);
  cylinder(scene, parts, "tankRoof", `${name}_roof`, x, z, ground + 0.35 + height, diameter * 0.12, diameter * 0.3, diameter, 24);
  // A ring of darker bands reads as welded courses from a distance.
  for (let i = 1; i < 3; i += 1) {
    cylinder(scene, parts, "tankBand", `${name}_band_${i}`, x, z, ground + 0.35 + height * i / 3 - 0.18, 0.36,
      diameter + 0.08, diameter + 0.08, 24);
  }
}

function shed(scene, parts, name, x0, x1, z0, z1, ground, height) {
  box(scene, parts, "shed", `${name}_walls`, x0, x1, z0, z1, ground - 1.5, ground + height);
  const half = (z1 - z0) / 2 + 0.5;
  const roof = prism(scene, `${name}_roof`, x1 - x0 + 1, [[-half, 0], [half, 0], [0, half * 0.55]]);
  roof.position.set((x0 + x1) / 2, ground + height, (z0 + z1) / 2);
  (parts.roof ??= []).push(roof);
}

function crane(scene, parts, name, x, z) {
  const y = HARBOUR_QUAY_TOP;
  // Portal legs straddling the quay edge, a machine house and a jib over the water.
  [[-2.6, -2.6], [2.6, -2.6], [-2.6, 2.6], [2.6, 2.6]].forEach(([dx, dz], i) =>
    box(scene, parts, "crane", `${name}_leg_${i}`, x + dx - 0.35, x + dx + 0.35, z + dz - 0.35, z + dz + 0.35, y, y + 8));
  box(scene, parts, "crane", `${name}_portal`, x - 3.1, x + 3.1, z - 3.1, z + 3.1, y + 8, y + 9);
  box(scene, parts, "crane", `${name}_house`, x - 2.2, x + 2.2, z - 3, z + 1.6, y + 9, y + 12.6);
  box(scene, parts, "roof", `${name}_house_roof`, x - 2.4, x + 2.4, z - 3.2, z + 1.8, y + 12.6, y + 13);
  const jib = MeshBuilder.CreateBox(`${name}_jib`, { width: 0.7, depth: 20, height: 0.8 }, scene);
  jib.rotation.x = -0.42;
  jib.position.set(x, y + 11 + Math.sin(0.42) * 9, z + 1.6 + Math.cos(0.42) * 9);
  (parts.crane ??= []).push(jib);
  cylinder(scene, parts, "dark", `${name}_cable`, x, z + 1.6 + Math.cos(0.42) * 18.4, y + 2.5,
    8.5 + Math.sin(0.42) * 18.4 - 2.5 + 0.4, 0.08, 0.08, 4);
}

function boom(scene, parts, name, x0, x1, z) {
  const count = Math.max(2, Math.round((x1 - x0) / 4.5));
  for (let i = 0; i <= count; i += 1) {
    const x = x0 + (x1 - x0) * i / count;
    const buoy = MeshBuilder.CreateSphere(`${name}_buoy_${i}`, { diameter: 1.3, segments: 6 }, scene);
    buoy.scaling.y = 0.7;
    buoy.position.set(x, 0.15, z);
    (parts[i % 2 === 0 ? "buoyRed" : "buoyWhite"] ??= []).push(buoy);
  }
  box(scene, parts, "dark", `${name}_cable`, x0, x1, z - 0.06, z + 0.06, 0.32, 0.44);
  // The steel net hangs below the floats.
  box(scene, parts, "net", `${name}_net`, x0, x1, z - 0.03, z + 0.03, -4.5, 0.3);
}

/**
 * Builds the harbour. frame: {x, z, heading} from harbourFrame. terrainHeightAt(x, z) gives the land's
 * height in world coordinates, so buildings stand on the terrain where it rises above the quay.
 * ships: [{create(name) -> {root}, x, z, heading, y}] in harbour coordinates.
 */
export function createHarbourPrototype(scene, parent, frame, { name = "harbour", terrainHeightAt = () => 0, ships = [], terrainMaterial = null } = {}) {
  const root = new TransformNode(name, scene);
  root.parent = parent;
  root.position.set(frame.x, 0, frame.z);
  root.rotation.y = frame.heading;
  const cos = Math.cos(frame.heading);
  const sin = Math.sin(frame.heading);
  // Harbour coordinates to world: local +z is the heading, local +x is to its right.
  const toWorld = (x, z) => ({ x: frame.x + x * cos + z * sin, z: frame.z - x * sin + z * cos });
  const ground = (x, z) => Math.max(HARBOUR_QUAY_TOP, terrainHeightAt(toWorld(x, z).x, toWorld(x, z).z));

  // Distinctly blue-grey: the yellowish sun and the blue sky and teal water around
  // turn anything close to neutral grey brown.
  const materials = {
    concrete: material(scene, "concrete", 0.53, 0.61, 0.73),
    quayWall: material(scene, "quay_wall", 0.39, 0.45, 0.55),
    mole: material(scene, "mole", 0.49, 0.57, 0.69),
    pier: material(scene, "pier", 0.46, 0.53, 0.65),
    dark: material(scene, "dark", 0.18, 0.21, 0.26),
    tank: material(scene, "tank", 0.61, 0.69, 0.80),
    tankRoof: material(scene, "tank_roof", 0.50, 0.57, 0.68),
    tankBand: material(scene, "tank_band", 0.55, 0.63, 0.74),
    shed: material(scene, "shed", 0.51, 0.59, 0.70),
    roof: material(scene, "roof", 0.32, 0.37, 0.46),
    crane: material(scene, "crane", 0.44, 0.51, 0.61),
    red: material(scene, "red", 0.50, 0.21, 0.18),
    green: material(scene, "green", 0.22, 0.38, 0.27),
    redLamp: material(scene, "red_lamp", 1, 0.2, 0.15, { emissive: [1, 0.2, 0.15] }),
    greenLamp: material(scene, "green_lamp", 0.2, 1, 0.35, { emissive: [0.2, 1, 0.35] }),
    buoyRed: material(scene, "buoy_red", 0.52, 0.22, 0.19),
    buoyWhite: material(scene, "buoy_white", 0.66, 0.74, 0.84),
    net: material(scene, "net", 0.1, 0.1, 0.1),
    bank: terrainMaterial ?? material(scene, "bank", 0.34, 0.42, 0.30)
  };
  materials.net.alpha = 0.35;

  const parts = {};
  // Quay: one paved apron along the shore and, on the low spit to the east, a tank yard. Banks take
  // their landward edges down into the ground, so the concrete grows out of the shore.
  box(scene, parts, "concrete", `${name}_apron`, -80, 112, -30, 5, -4, HARBOUR_QUAY_TOP);
  box(scene, parts, "concrete", `${name}_yard`, 60, 112, -106, -30, -4, HARBOUR_QUAY_TOP);
  box(scene, parts, "quayWall", `${name}_quay_face`, -80, 100, 5, 6.2, -4, HARBOUR_QUAY_TOP - 0.1);
  box(scene, parts, "quayWall", `${name}_yard_face`, 112, 113.2, -106, 5, -4, HARBOUR_QUAY_TOP - 0.1);
  box(scene, parts, "pier", `${name}_quay_edge`, -80, 100, 4.6, 6.4, HARBOUR_QUAY_TOP - 0.1, HARBOUR_QUAY_TOP + 0.2);
  for (let x = -74; x <= 96; x += 11) cylinder(scene, parts, "dark", `${name}_quay_bollard_${x}`, x, 5.4, HARBOUR_QUAY_TOP + 0.2, 0.7, 0.5, 0.55, 8);
  const bank = (bankName, length, x, z, heading) => {
    const mesh = prism(scene, bankName, length, [[0, HARBOUR_QUAY_TOP], [0, -1.2], [-16, -1.2]]);
    mesh.rotation.y = heading;
    mesh.position.set(x, 0, z);
    (parts.bank ??= []).push(mesh);
  };
  bank(`${name}_bank_back`, 140, -10, -30, 0);
  bank(`${name}_bank_west`, 35, -80, -12.5, Math.PI / 2);
  bank(`${name}_bank_yard_west`, 76, 60, -68, Math.PI / 2);
  bank(`${name}_bank_yard_back`, 53, 86.5, -106, 0);

  pier(scene, parts, `${name}_pier_a`, -46, -38, 6.2, 74);
  pier(scene, parts, `${name}_pier_b`, -6, 2, 6.2, 66);

  // Breakwaters: one from each end of the quay out to sea and across, leaving a straight 60 m
  // entrance in front of the piers, so a ship can leave without a turn.
  mole(scene, parts, `${name}_mole_east_arm`, 106, 0, 106, 128, 12);
  mole(scene, parts, `${name}_mole_east_head`, 106, 128, 0, 128, 12);
  mole(scene, parts, `${name}_mole_west_arm`, -74, 0, -74, 128, 12);
  mole(scene, parts, `${name}_mole_west_head`, -74, 128, -60, 128, 12);
  harbourLight(scene, parts, `${name}_light_green`, -2, 128, "green");
  harbourLight(scene, parts, `${name}_light_red`, -58, 128, "red");
  boom(scene, parts, `${name}_boom`, -55, -5, 136);

  // Tank yard on the spit, sheds and a crane on the quay.
  [[76, -50, 15, 11], [95, -50, 15, 11], [76, -70, 15, 11], [95, -70, 15, 11], [85.5, -90, 11, 8]].forEach(([x, z, d, h], i) =>
    oilTank(scene, parts, `${name}_tank_${i}`, x, z, ground(x, z), d, h));
  shed(scene, parts, `${name}_shed_a`, -70, -46, -27, -13, HARBOUR_QUAY_TOP, 7);
  shed(scene, parts, `${name}_shed_b`, -36, -10, -27, -13, HARBOUR_QUAY_TOP, 7);
  shed(scene, parts, `${name}_shed_c`, 64, 92, -26, -12, HARBOUR_QUAY_TOP, 6);
  crane(scene, parts, `${name}_crane`, 30, 2.4);

  const merged = [];
  Object.entries(parts).forEach(([key, meshes]) => {
    const mesh = Mesh.MergeMeshes(meshes, true, true, undefined, false, false);
    if (!mesh) return;
    mesh.name = `${name}_${key}`;
    mesh.material = materials[key];
    mesh.parent = root;
    mesh.isPickable = false;
    mesh.metadata = { ...mesh.metadata, performanceCategory: "landscape" };
    merged.push(mesh);
  });

  const moored = ships.map((ship, index) => {
    const model = ship.create(`${name}_ship_${index}`);
    model.root.parent = root;
    model.root.position.set(ship.x, ship.y ?? 0, ship.z);
    model.root.rotation.y = ship.heading ?? 0;
    model.bowWake?.root?.setEnabled?.(false);
    return model;
  });

  return { root, meshes: merged, moored, toWorld };
}
