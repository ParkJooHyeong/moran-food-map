// moran-world.json으로 3D 장면을 만든다. 모양은 재질별로 합쳐 그리기 호출을 줄인다.
import * as THREE from "../../vendor/three/three.module.min.js";

const SKY = 0xcfe2f0;
const BAY = 3; // 창문 한 칸의 폭(m)
const LEVEL = 3.2; // 한 층 높이(m). tools/build_world.py의 LEVEL_HEIGHT와 같다.

const GROUND_COLOR = 0xd8d2c6;
const AREA_COLORS = {
  market: 0xe6c794, school: 0xdfcfb4, parking: 0xb9bcc4, fire_station: 0xdbc3bb,
  park: 0xa3c98f, pitch: 0x8dbf86, grass: 0xb4d3a0, residential: 0xdcd3cc
};
const ROAD_COLORS = { path: 0xc9b3a4, alley: 0x8b8e94, street: 0x74787f, main: 0x64686f };
const ROAD_LAYER = {
  footway: "path", cycleway: "path", steps: "path", track: "path",
  service: "alley", residential: "street", tertiary: "street"
};
const REAL_WALLS = [0xe9d8c0, 0xd9b99a, 0xe3c8b4, 0xcfa98c, 0xf0e3cf];
const FILLER_WALLS = [0xb4bfc9, 0xa9b5c0, 0xbfc8d0];
const SIGN_HEIGHT = 3.2;
const SIGN_DISTANCE = 15; // 이보다 가깝고 간판이 화면 안에 있으면 이름표를 숨긴다(m).
const LABEL_SIZE = 0.04; // 이름표의 높이. 거리와 상관없이 화면에서 같은 크기다.
const KIND_COLORS = { cafe: 0x76440f, dinner: 0x8f1244, bar: 0x2e3d8c };

/** 삼각형을 모아 하나의 BufferGeometry로 만든다. */
class Shape {
  positions = [];
  normals = [];
  colors = [];
  uvs = [];

  vertex(x, y, z, normal, color, u = 0, v = 0) {
    this.positions.push(x, y, z);
    this.normals.push(...normal);
    this.colors.push(color.r, color.g, color.b);
    this.uvs.push(u, v);
  }

  geometry() {
    const geometry = new THREE.BufferGeometry();
    const add = (name, values, size) => geometry.setAttribute(name, new THREE.Float32BufferAttribute(values, size));
    add("position", this.positions, 3);
    add("normal", this.normals, 3);
    add("color", this.colors, 3);
    add("uv", this.uvs, 2);
    return geometry;
  }
}

const UP = [0, 1, 0];

/** 위를 보는 평평한 다각형. points는 build_world.py가 방향을 맞춰 둔 외곽선이다. */
function addFlatPolygon(shape, points, y, color) {
  const contour = points.map(([x, z]) => new THREE.Vector2(x, z));
  THREE.ShapeUtils.triangulateShape(contour, []).forEach((triangle) => {
    [...triangle].reverse().forEach((index) => shape.vertex(points[index][0], y, points[index][1], UP, color));
  });
}

function addStrip(shape, points, width, color) {
  const half = width / 2;
  for (let i = 1; i < points.length; i++) {
    const [ax, az] = points[i - 1];
    const [bx, bz] = points[i];
    const length = Math.hypot(bx - ax, bz - az);
    const nx = (-(bz - az) / length) * half;
    const nz = ((bx - ax) / length) * half;
    [[ax - nx, az - nz], [ax + nx, az + nz], [bx + nx, bz + nz], [ax - nx, az - nz], [bx + nx, bz + nz], [bx - nx, bz - nz]]
      .forEach(([x, z]) => shape.vertex(x, 0, z, UP, color));
  }
  // 꺾이는 곳과 끝을 둥글게 메운다.
  points.forEach(([x, z]) => {
    const sides = 12;
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2;
      const b = ((i + 1) / sides) * Math.PI * 2;
      shape.vertex(x, 0, z, UP, color);
      shape.vertex(x + Math.cos(b) * half, 0, z + Math.sin(b) * half, UP, color);
      shape.vertex(x + Math.cos(a) * half, 0, z + Math.sin(a) * half, UP, color);
    }
  });
}

function addDashes(shape, points, color) {
  for (let i = 1; i < points.length; i++) {
    const [ax, az] = points[i - 1];
    const [bx, bz] = points[i];
    const length = Math.hypot(bx - ax, bz - az);
    const at = (distance) => [ax + ((bx - ax) * distance) / length, az + ((bz - az) * distance) / length];
    for (let start = 2; start + 3 < length; start += 8) {
      const dash = [at(start), at(start + 3)];
      const nx = (-(bz - az) / length) * 0.09;
      const nz = ((bx - ax) / length) * 0.09;
      const [[px, pz], [qx, qz]] = dash;
      [[px - nx, pz - nz], [px + nx, pz + nz], [qx + nx, qz + nz], [px - nx, pz - nz], [qx + nx, qz + nz], [qx - nx, qz - nz]]
        .forEach(([x, z]) => shape.vertex(x, 0, z, UP, color));
    }
  }
}

function addWalls(shape, { points, h }, color) {
  const levels = Math.max(1, Math.round(h / LEVEL));
  points.forEach(([ax, az], i) => {
    const [bx, bz] = points[(i + 1) % points.length];
    const length = Math.hypot(bx - ax, bz - az);
    const normal = [(bz - az) / length, 0, -(bx - ax) / length];
    const bays = length < 1.5 ? 0 : Math.max(1, Math.round(length / BAY));
    [[bx, 0, bz, bays, 0], [ax, 0, az, 0, 0], [ax, h, az, 0, levels], [bx, 0, bz, bays, 0], [ax, h, az, 0, levels], [bx, h, bz, bays, levels]]
      .forEach(([x, y, z, u, v]) => shape.vertex(x, y, z, normal, color, u, v));
  });
}

function createWindowTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const context = canvas.getContext("2d");
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, 64, 64);
  context.fillStyle = "#d5d5d5";
  context.fillRect(0, 60, 64, 4);
  context.fillStyle = "#6f8799";
  context.fillRect(14, 16, 36, 30);
  context.fillStyle = "#93a9b8";
  context.fillRect(14, 16, 17, 30);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}

/** 항상 카메라를 보는 글자판. note는 이름 아래에 작게 적는다. */
function createLabel(text, color, height, note = "") {
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  const lines = [{ text, size: 44, y: 39 }];
  if (note) lines.push({ text: note, size: 28, y: 86 });
  const font = (size) => `700 ${size}px "Apple SD Gothic Neo", "Noto Sans KR", "Malgun Gothic", sans-serif`;
  const width = Math.max(...lines.map((line) => {
    context.font = font(line.size);
    return context.measureText(line.text).width;
  }));
  canvas.width = Math.ceil(width) + 48;
  canvas.height = note ? 112 : 72;
  context.fillStyle = `#${new THREE.Color(color).getHexString()}`;
  context.beginPath();
  context.roundRect(0, 0, canvas.width, canvas.height, 16);
  context.fill();
  context.fillStyle = "#ffffff";
  context.textAlign = "center";
  context.textBaseline = "middle";
  lines.forEach((line) => {
    context.font = font(line.size);
    context.fillText(line.text, canvas.width / 2, line.y);
  });
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture }));
  sprite.scale.set((height * canvas.width) / canvas.height, height, 1);
  return sprite;
}

/** 바닥에 깔리는 층. 모두 높이 0이라 깊이를 쓰지 않고 order 순서대로 겹쳐 그린다. */
function addGroundLayer(scene, shape, order) {
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, depthWrite: false });
  const mesh = new THREE.Mesh(shape.geometry(), material);
  mesh.renderOrder = order;
  scene.add(mesh);
}

function addGround(scene, world) {
  const color = (hex) => new THREE.Color(hex);
  const [width, depth] = world.size;
  const base = new Shape();
  const [x, z] = [width / 2 + 600, depth / 2 + 600];
  addFlatPolygon(base, [[-x, -z], [x, -z], [x, z], [-x, z]], 0, color(GROUND_COLOR));
  // 넓은 터(학교, 아파트 단지) 위에 그 안의 운동장과 주차장이 보이게 큰 것부터 깐다.
  const size = ({ points }) => Math.abs(THREE.ShapeUtils.area(points.map(([px, pz]) => ({ x: px, y: pz }))));
  [...world.areas].sort((a, b) => size(b) - size(a))
    .forEach((area) => addFlatPolygon(base, area.points, 0, color(AREA_COLORS[area.kind])));
  world.water.forEach((water) => addStrip(base, water.points, water.width, color(0x7fb2cf)));

  const layers = { path: new Shape(), alley: new Shape(), street: new Shape(), main: new Shape() };
  const lines = new Shape();
  world.roads.forEach((road) => {
    const layer = ROAD_LAYER[road.kind] || "main";
    addStrip(layers[layer], road.points, road.width, color(ROAD_COLORS[layer]));
    if (road.width >= 8) addDashes(lines, road.points, color(0xf2f2ee));
  });
  [base, ...Object.values(layers), lines].forEach((shape, index) => addGroundLayer(scene, shape, index - 10));
}

/** 켜져 있는 동안 카메라와 캐릭터 사이의 벽을 둥글게 뚫어 보여주는 건물 재질을 만든다. */
function createSightHole() {
  const uniforms = {
    sightOpen: { value: false },
    sightEye: { value: new THREE.Vector3() },
    sightTarget: { value: new THREE.Vector3() }
  };
  return {
    apply(material) {
      material.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, uniforms);
        // 건물은 옮기거나 돌리지 않으므로 position이 곧 세계 좌표다.
        shader.vertexShader = shader.vertexShader
          .replace("#include <common>", "#include <common>\nvarying vec3 vSight;")
          .replace("#include <begin_vertex>", "#include <begin_vertex>\nvSight = position;");
        shader.fragmentShader = shader.fragmentShader
          .replace("#include <common>", `#include <common>
            varying vec3 vSight;
            uniform bool sightOpen;
            uniform vec3 sightEye;
            uniform vec3 sightTarget;`)
          .replace("#include <clipping_planes_fragment>", `#include <clipping_planes_fragment>
            if (sightOpen) {
              vec3 line = sightEye - sightTarget;
              float along = dot(vSight - sightTarget, line) / dot(line, line);
              if (along > 0.05 && distance(vSight, sightTarget + line * along) < 1.6) discard;
            }`);
      };
      return material;
    },
    update(camera, target) {
      uniforms.sightOpen.value = target !== null;
      if (!target) return;
      uniforms.sightEye.value.copy(camera.position);
      uniforms.sightTarget.value.copy(target);
    }
  };
}

function addBuildings(scene, buildings, sightHole) {
  const texture = createWindowTexture();
  const walls = new Shape();
  const roofs = new Shape();
  const wallColor = new THREE.Color();
  const roofColor = new THREE.Color();
  buildings.forEach((building, index) => {
    const palette = building.filler ? FILLER_WALLS : REAL_WALLS;
    wallColor.set(palette[index % palette.length]);
    roofColor.copy(wallColor).multiplyScalar(0.72);
    addWalls(walls, building, wallColor);
    addFlatPolygon(roofs, building.points, building.h, roofColor);
  });
  scene.add(
    new THREE.Mesh(walls.geometry(), sightHole.apply(new THREE.MeshLambertMaterial({ vertexColors: true, map: texture }))),
    new THREE.Mesh(roofs.geometry(), sightHole.apply(new THREE.MeshLambertMaterial({ vertexColors: true })))
  );
}

function addPosts(scene, points, color, height, radius) {
  const posts = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(radius, radius, height, 8),
    new THREE.MeshLambertMaterial({ color }),
    points.length
  );
  const matrix = new THREE.Matrix4();
  points.forEach(({ x, z }, index) => posts.setMatrixAt(index, matrix.makeTranslation(x, height / 2, z)));
  scene.add(posts);
}

/** 출구 표지. 시작할 때 시야를 가리지 않게 북쪽으로 비켜 세운다. */
function addExits(scene, exits) {
  addPosts(scene, exits.map((exit) => ({ x: exit.x, z: exit.z - 2.5 })), 0x1f3f77, 3.4, 0.08);
  exits.forEach((exit) => {
    const label = createLabel(`모란역 ${exit.ref}번 출구`, 0x1f3f77, 0.9);
    label.position.set(exit.x, 3.8, exit.z - 2.5);
    scene.add(label);
  });
}

/** 가게마다 출입 지점의 바닥 표식과 간판을 두고, 간판이 보이지 않을 때는 건물 너머로도 보이는 이름표를 띄운다. */
function addShops(scene, spots) {
  const labels = spots.map((spot, index) => {
    const color = KIND_COLORS[spot.place.category];
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.9, 1.2, 40).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color, depthWrite: false })
    );
    ring.position.set(spot.x, 0, spot.z);
    ring.renderOrder = -1;

    const { approximate } = spot.place.mapPosition;
    const sign = createLabel(spot.place.name, color, approximate ? 0.8 : 0.5, approximate ? "대략적인 위치" : "");
    // 가게 앞에는 건물이 붙어 있을 수 있어 간판이 묻히지 않게 도로 쪽으로 내민다.
    const offset = Math.min(0.6, 1.1 - sign.scale.x / 2);
    sign.position.set(spot.x + Math.sin(spot.angle) * offset, SIGN_HEIGHT, spot.z + Math.cos(spot.angle) * offset);

    const label = createLabel(spot.place.name, color, LABEL_SIZE);
    Object.assign(label.material, { sizeAttenuation: false, depthTest: false, fog: false });
    label.renderOrder = 10 + index;
    scene.add(ring, sign, label);
    return { label, sign, row: 0.55 - index * 0.09 };
  });
  if (spots.length) {
    addPosts(scene, spots.map((spot) => ({
      x: spot.x + Math.sin(spot.angle) * 0.6,
      z: spot.z + Math.cos(spot.angle) * 0.6
    })), 0x2a1620, SIGN_HEIGHT - 0.25, 0.06);
  }

  /**
   * 이름표를 가게가 있는 방향의 화면 위쪽에 띄운다. 가게마다 줄을 달리해 겹치지 않게 한다.
   * 좁은 골목에서 카메라가 위로 올라가 간판이 화면을 벗어나도 이름이 보인다.
   */
  const point = new THREE.Vector3();
  return (camera) => {
    camera.updateMatrixWorld();
    labels.forEach(({ label, sign, row }) => {
      const isAhead = point.copy(sign.position).applyMatrix4(camera.matrixWorldInverse).z < 0;
      const distance = point.length();
      point.copy(sign.position).project(camera);
      label.visible = isAhead && Math.abs(point.x) < 1 && (distance > SIGN_DISTANCE || point.y > 0.95);
      if (label.visible) label.position.copy(point.set(point.x, row, 0.5).unproject(camera));
    });
  };
}

/** 장면과, 그리기 전에 부를 update(camera, blockedTarget)를 돌려준다. blockedTarget은 player.js의 값이다. */
export function createScene(world, spots) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(SKY);
  scene.fog = new THREE.Fog(SKY, 140, 520);
  const sun = new THREE.DirectionalLight(0xfff3df, 2.2);
  sun.position.set(-0.5, 1, 0.7);
  scene.add(new THREE.HemisphereLight(0xe6f1fa, 0xa89f90, 1.9), sun);
  addGround(scene, world);
  const sightHole = createSightHole();
  addBuildings(scene, world.buildings, sightHole);
  addExits(scene, world.exits);
  const updateLabels = addShops(scene, spots);
  return {
    scene,
    update(camera, blockedTarget) {
      sightHole.update(camera, blockedTarget);
      updateLabels(camera);
    }
  };
}
