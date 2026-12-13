import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import type { RoadStop } from "../_lib/scene-contract";
import { end, halfWidth, kiosks, lookout, repeat, start } from "./bayRoad";
import { coneTilt, type createCones } from "./coneContact";

type Cones = ReturnType<typeof createCones>;

export async function loadBayKit() {
  return (await new GLTFLoader().loadAsync("/mall/bay/kit.glb")).scene;
}

function primitives(kit: THREE.Group, name: string) {
  const parts: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>[] = [];
  kit.getObjectByName(name)?.traverse(part => {
    if (part instanceof THREE.Mesh && part.material instanceof THREE.MeshStandardMaterial) parts.push(part);
  });
  if (!parts.length) throw new Error(`Missing kit module: ${name}`);
  return parts;
}

function serviceWindows(mesh: THREE.InstancedMesh, plum: THREE.MeshStandardMaterial) {
  const amber = new THREE.Color(0xffb137);
  amber.r /= plum.color.r;
  amber.g /= plum.color.g;
  amber.b /= plum.color.b;
  plum.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace("#include <color_vertex>", `
      #include <color_vertex>
      if (normal.x < 0.99 || position.y > 2.5) vColor.rgb = vec3(1.0);
    `);
  };
  const dark = new THREE.Color();
  const tint = new THREE.Color();
  const brightness = kiosks.map(() => 0);
  kiosks.forEach((_, index) => mesh.setColorAt(index, dark));
  return (stop: RoadStop | null, delta: number, instant: boolean) => {
    kiosks.forEach(({ id }, index) => {
      const target = Number(id === stop);
      if (target === brightness[index]) return;
      const step = instant ? 1 : delta / 0.15;
      brightness[index] = THREE.MathUtils.clamp(brightness[index] + (target ? step : -step), 0, 1);
      mesh.setColorAt(index, tint.lerpColors(dark, amber, brightness[index]));
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    });
  };
}

export function createBayScene(scene: THREE.Scene, cones: Cones, kit: THREE.Group) {
  const loader = new THREE.TextureLoader();
  const sky = loader.load("/mall/bay/bay.png");
  sky.colorSpace = THREE.SRGBColorSpace;
  sky.mapping = THREE.EquirectangularReflectionMapping;
  scene.background = sky;
  scene.backgroundRotation.y = -Math.PI / 2;
  scene.fog = new THREE.Fog(0xffc89f, 32, 125);
  const sun = new THREE.DirectionalLight(0xffdeb0, 2.1);
  sun.position.set(7, 6, 3);
  scene.add(sun, new THREE.HemisphereLight(0xfff7f1, 0xd4b4d1, 1.8));

  const cube = new THREE.BoxGeometry();
  const finish = new THREE.MeshLambertMaterial();
  const tileCount = (end - start) / repeat;
  const tiles = new THREE.InstancedMesh(cube, finish, 6);
  let index = 0;
  function block(x: number, y: number, z: number, width: number, height: number, depth: number, color: number) {
    tiles.setMatrixAt(index, new THREE.Matrix4().makeScale(width, height, depth).setPosition(x, y, z));
    tiles.setColorAt(index++, new THREE.Color(color));
  }
  const ivory = 0xffe6b5;
  block(-halfWidth - 4, -0.1, (start + end) / 2, 8, 0.2, end - start, 0xc19a92);
  for (const z of [start - 0.5, end + 0.5]) block(0, 0.5, z, halfWidth * 2, 1, 1, ivory);
  for (const side of [-1, 1]) block(side * (halfWidth + 0.15), 1.7, lookout, 0.3, 3.4, 0.3, 0x368779);
  block(0, 3.4, lookout, 2 * halfWidth + 0.6, 0.25, 0.3, ivory);
  tiles.count = index;
  scene.add(tiles);

  const resources = new Set<{ dispose(): void }>([sky, cube, finish, tiles]);
  const matrix = new THREE.Matrix4();
  function batch(part: THREE.Mesh, count: number) {
    const mesh = new THREE.InstancedMesh(part.geometry, part.material, count);
    resources.add(mesh);
    scene.add(mesh);
    return mesh;
  }
  function moduleParts(name: string) {
    const parts = primitives(kit, name);
    for (const part of parts) {
      resources.add(part.geometry);
      resources.add(part.material);
    }
    return parts;
  }
  for (const [name, x] of [["SM_Road", 0], ["SM_Curb", -halfWidth], ["SM_Wall", halfWidth]] as const) {
    for (const part of moduleParts(name)) {
      const mesh = batch(part, tileCount);
      for (let tile = 0; tile < tileCount; tile++) mesh.setMatrixAt(tile, matrix.makeTranslation(x, 0, start + tile * repeat));
    }
  }
  const kioskX = -halfWidth - 2;
  let updateWindows;
  for (const part of moduleParts("SM_Kiosk")) {
    if (part.material.name === "MAT_SignFace") {
      for (const { id, z } of kiosks) {
        const icon = loader.load(`/mall/bay/${id}.png`);
        icon.flipY = false;
        icon.colorSpace = THREE.SRGBColorSpace;
        const material = new THREE.MeshBasicMaterial({ map: icon, toneMapped: false });
        const sign = new THREE.Mesh(part.geometry, material);
        sign.position.set(kioskX, 0, z);
        scene.add(sign);
        resources.add(icon);
        resources.add(material);
      }
      continue;
    }
    const mesh = batch(part, kiosks.length);
    kiosks.forEach(({ z }, index) => mesh.setMatrixAt(index, matrix.makeTranslation(kioskX, 0, z)));
    if (part.material.name === "MAT_Plum") updateWindows = serviceWindows(mesh, part.material);
  }
  if (!updateWindows) throw new Error("Missing kiosk window material");
  const props = moduleParts("SM_Cone").map(part => batch(part, cones.length));
  const rotation = new THREE.Euler();
  return {
    updateWindows,
    update(states: Cones, reduced: boolean) {
      states.forEach((cone, index) => {
        rotation.set(coneTilt(cone, reduced), cone.heading, 0, "YXZ");
        matrix.makeRotationFromEuler(rotation).setPosition(cone.x, 0, cone.z);
        for (const mesh of props) mesh.setMatrixAt(index, matrix);
      });
      for (const mesh of props) mesh.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      for (const resource of resources) resource.dispose();
    },
  };
}
