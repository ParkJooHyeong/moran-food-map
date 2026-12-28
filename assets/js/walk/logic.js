// 산책 게임의 계산. DOM과 Three.js를 쓰지 않아 node --test로 확인한다.
// 좌표: 원점은 범위 중앙, 1단위 = 1m, x는 동쪽, z는 남쪽, y는 위. (docs/game/DEV_PLAN.md)

export const WORLD_WIDTH = 1034;
export const WORLD_DEPTH = 777;
export const PLAYER_RADIUS = 0.4;
export const WALK_SPEED = 5;
export const RUN_SPEED = 9;

const CELL = 20; // 격자 색인 한 칸(m)
const MAX_STEP = PLAYER_RADIUS / 2; // 한 번에 이만큼만 옮겨 얇은 벽도 건너뛰지 않는다.
const CAMERA_CLEARANCE = 0.25; // 카메라와 벽 사이에 남기는 거리
export const CAMERA_DISTANCE = 7;
const CAMERA_CLOSE = 3.5; // 이보다 가까워지면 카메라를 위로 올린다.
const CAMERA_MAX_LIFT = 1.5; // 올릴 수 있는 가장 큰 각도(rad)
const CAMERA_SIDE = 1; // 모퉁이를 미리 살피는 좌우 각도(rad)
const CAMERA_SIDE_RAYS = 32; // 한쪽에서 살피는 방향의 수
const CAMERA_PULL_SPEED = 15; // 당기고 올리는 빠르기(1/s)
const CAMERA_RETURN_SPEED = 8; // 원래 자리로 돌아가는 빠르기(1/s)
const CAMERA_MAX_SPEED = 22; // 캐릭터를 기준으로 카메라가 움직이는 가장 빠른 속도(m/s)
const DRIVE_ONLY = new Set(["motorway", "motorway_link", "trunk_link"]);

// ---- 좌표 변환 ----

/** 2D 지도 백분율(places.js의 mapPosition)을 게임 좌표로 바꾼다. */
export function mapToWorld({ x, y }) {
  return { x: (x / 100 - 0.5) * WORLD_WIDTH, z: (y / 100 - 0.5) * WORLD_DEPTH };
}

export function worldToMap({ x, z }) {
  return { x: (x / WORLD_WIDTH + 0.5) * 100, y: (z / WORLD_DEPTH + 0.5) * 100 };
}

// ---- 기하 ----

function closestOnSegment(x, z, a, b) {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const length2 = dx * dx + dz * dz;
  const t = length2 === 0 ? 0 : Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / length2));
  const px = a[0] + t * dx;
  const pz = a[1] + t * dz;
  return { x: px, z: pz, distance: Math.hypot(x - px, z - pz) };
}

export function isInside(polygon, x, z) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [ax, az] = polygon[i];
    const [bx, bz] = polygon[j];
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) inside = !inside;
  }
  return inside;
}

function closestOnPolygon(polygon, x, z) {
  let best = null;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const point = closestOnSegment(x, z, polygon[j], polygon[i]);
    if (!best || point.distance < best.distance) best = point;
  }
  return best;
}

// ---- 충돌 ----

/** 건물을 격자에 나눠 담아 주변 건물만 빠르게 찾는다. */
export function createCollider(buildings) {
  const cells = new Map();
  const key = (cx, cz) => `${cx},${cz}`;
  const range = (min, max) => [Math.floor(min / CELL), Math.floor(max / CELL)];

  buildings.forEach((building) => {
    const xs = building.points.map((point) => point[0]);
    const zs = building.points.map((point) => point[1]);
    const [x0, x1] = range(Math.min(...xs), Math.max(...xs));
    const [z0, z1] = range(Math.min(...zs), Math.max(...zs));
    for (let cx = x0; cx <= x1; cx++) {
      for (let cz = z0; cz <= z1; cz++) {
        if (!cells.has(key(cx, cz))) cells.set(key(cx, cz), []);
        cells.get(key(cx, cz)).push(building);
      }
    }
  });

  return {
    /** 사각형 범위에 걸칠 수 있는 건물들 */
    query(minX, minZ, maxX, maxZ) {
      const found = new Set();
      const [x0, x1] = range(minX, maxX);
      const [z0, z1] = range(minZ, maxZ);
      for (let cx = x0; cx <= x1; cx++) {
        for (let cz = z0; cz <= z1; cz++) {
          (cells.get(key(cx, cz)) || []).forEach((building) => found.add(building));
        }
      }
      return found;
    }
  };
}

export function isBlocked(collider, x, z, radius = PLAYER_RADIUS) {
  for (const { points } of collider.query(x - radius, z - radius, x + radius, z + radius)) {
    if (isInside(points, x, z) || closestOnPolygon(points, x, z).distance < radius) return true;
  }
  return false;
}

/** 건물과 겹친 원을 가장 가까운 벽 밖으로 밀어낸다. 몇 번 밀어도 겹치면 null */
function pushOut(collider, x, z, radius) {
  for (let i = 0; i < 6; i++) {
    let deepest = null;
    for (const { points } of collider.query(x - radius, z - radius, x + radius, z + radius)) {
      const inside = isInside(points, x, z);
      const wall = closestOnPolygon(points, x, z);
      const depth = inside ? radius + wall.distance : radius - wall.distance;
      if (depth > 1e-6 && (!deepest || depth > deepest.depth)) deepest = { wall, inside, depth };
    }
    if (!deepest) return { x, z };
    const { wall, inside, depth } = deepest;
    if (wall.distance < 1e-9) return null;
    const sign = inside ? -1 : 1;
    x += ((x - wall.x) / wall.distance) * sign * (depth + 1e-6);
    z += ((z - wall.z) / wall.distance) * sign * (depth + 1e-6);
  }
  return isBlocked(collider, x, z, radius - 1e-3) ? null : { x, z };
}

const clamp = (value, limit) => Math.max(-limit, Math.min(limit, value));

/** (dx, dz)만큼 걷는다. 벽에 닿으면 벽을 따라 미끄러지고, 범위 밖으로 나가지 않는다. */
export function moveCircle(collider, position, dx, dz, radius = PLAYER_RADIUS) {
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / MAX_STEP));
  let current = { x: position.x, z: position.z };
  for (let i = 0; i < steps; i++) {
    const next = pushOut(collider, current.x + dx / steps, current.z + dz / steps, radius);
    if (!next) break; // 좁은 틈에 끼는 자리로는 들어가지 않는다.
    const x = clamp(next.x, WORLD_WIDTH / 2 - radius);
    const z = clamp(next.z, WORLD_DEPTH / 2 - radius);
    if ((x !== next.x || z !== next.z) && isBlocked(collider, x, z, radius - 1e-3)) break;
    current = { x, z };
  }
  return current;
}

function buildingsAround(collider, target, distance) {
  return [...collider.query(
    target.x - distance - 1, target.z - distance - 1, target.x + distance + 1, target.z + distance + 1
  )];
}

/**
 * 대상에서 direction(단위 벡터) 쪽으로 처음 벽에 닿는 거리. 닿지 않으면 distance.
 * 카메라는 대상보다 위로만 가므로 지붕을 넘은 뒤에는 다시 막히지 않는다.
 */
function castRay(buildings, target, direction, distance) {
  let reach = distance;
  for (const { points, h } of buildings) {
    for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
      const [ax, az] = points[j];
      const ex = points[i][0] - ax;
      const ez = points[i][1] - az;
      const cross = direction.x * ez - direction.z * ex;
      if (Math.abs(cross) < 1e-9) continue;
      const t = ((ax - target.x) * ez - (az - target.z) * ex) / cross;
      const u = ((ax - target.x) * direction.z - (az - target.z) * direction.x) / cross;
      if (t >= 0 && t < reach && u >= 0 && u <= 1 && target.y + direction.y * t < h + CAMERA_CLEARANCE) reach = t;
    }
  }
  return reach;
}

/** 대상에서 direction 쪽으로 건물에 막히지 않고, 벽에 붙지도 않고 물러날 수 있는 거리 */
export function cameraReach(collider, target, direction, distance) {
  const buildings = buildingsAround(collider, target, distance);
  let reach = castRay(buildings, target, direction, distance);
  const tooClose = (length) => {
    const x = target.x + direction.x * length;
    const z = target.z + direction.z * length;
    return buildings.some(({ points, h }) => target.y + direction.y * length < h + CAMERA_CLEARANCE &&
      closestOnPolygon(points, x, z).distance < CAMERA_CLEARANCE);
  };
  while (reach > 0.2 && tooClose(reach)) reach -= 0.1;
  return Math.max(reach, 0.2);
}

/** 대상 뒤쪽 위로 향하는 단위 벡터. yaw는 카메라가 바라보는 방향이다. */
export function cameraDirection(yaw, pitch) {
  return { x: -Math.sin(yaw) * Math.cos(pitch), y: Math.sin(pitch), z: -Math.cos(yaw) * Math.cos(pitch) };
}

/**
 * 카메라의 각도와 거리. 뒤가 막히면 당기고, 너무 가까워지면 위로 올린다.
 * 모퉁이가 시야를 가리기 전에 좌우를 미리 살펴, 가운데에 가까운 벽일수록 많이 당긴다.
 * 그래서 걷는 동안 거리와 각도가 갑자기 바뀌지 않는다.
 */
export function cameraView(collider, target, yaw, pitch) {
  let clear = cameraReach(collider, target, cameraDirection(yaw, pitch), CAMERA_DISTANCE);
  const buildings = buildingsAround(collider, target, CAMERA_DISTANCE);
  for (let i = -CAMERA_SIDE_RAYS; i <= CAMERA_SIDE_RAYS; i++) {
    const side = i / CAMERA_SIDE_RAYS;
    const reach = castRay(buildings, target, cameraDirection(yaw + side * CAMERA_SIDE, pitch), CAMERA_DISTANCE);
    const ease = side * side * (3 - 2 * Math.abs(side));
    clear = Math.min(clear, reach + (CAMERA_DISTANCE - reach) * ease);
  }
  if (clear >= CAMERA_CLOSE) return { pitch, distance: clear, blocked: false };
  const back = clear * Math.cos(pitch); // 수평으로 물러날 수 있는 거리
  const lifted = Math.min(CAMERA_MAX_LIFT, Math.acos(back / CAMERA_CLOSE));
  return { pitch: lifted, distance: back / Math.cos(lifted), blocked: false };
}

/**
 * 지금 각도와 거리에서 dt초 동안 next 쪽으로 옮긴 값.
 * 모퉁이 옆에서 시점을 돌리면 벽이 한 번에 뒤를 막는다. 이때 화면이 튀지 않게 속도에 상한을 두므로
 * 카메라가 잠깐 벽 뒤에 남을 수 있다. 그동안 blocked가 true이고, world.js가 사이의 벽을 뚫어 보여준다.
 */
export function followView(collider, target, yaw, current, next, dt) {
  const move = (from, to, pulling) =>
    (to - from) * (1 - Math.exp(-(pulling ? CAMERA_PULL_SPEED : CAMERA_RETURN_SPEED) * dt));
  const limit = CAMERA_MAX_SPEED * dt;
  let turn = move(current.pitch, next.pitch, next.pitch > current.pitch);
  turn = Math.max(-limit / current.distance, Math.min(limit / current.distance, turn));
  const pitch = current.pitch + turn;

  const direction = cameraDirection(yaw, pitch);
  const reach = cameraReach(collider, target, direction, CAMERA_DISTANCE);
  const wanted = Math.min(
    current.distance + move(current.distance, next.distance, next.distance < current.distance), reach
  );
  const left = Math.sqrt(Math.max(0, limit ** 2 - (turn * current.distance) ** 2));
  const distance = Math.max(wanted, current.distance - left);
  return { pitch, distance, blocked: distance > reach };
}

// ---- 가게 ----

export const CATEGORIES = { cafe: "카페", dinner: "저녁식사", bar: "술집" };

const isText = (value) => typeof value === "string" && value.trim() !== "";
const isUrl = (value) => isText(value) && /^https?:\/\//.test(value);
const isDate = (value) => {
  if (!isText(value) || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
};
const hasSource = (item) => isText(item.sourceName) && isUrl(item.sourceUrl) && isDate(item.checkedAt);
const isPercent = (value) => Number.isFinite(value) && value >= 0 && value <= 100;
const OPTIONAL_FIELDS = {
  mapPosition: (value) => isPercent(value.x) && isPercent(value.y),
  rating: (value) => Number.isFinite(value.value) && Number.isFinite(value.scale) && value.value >= 0 &&
    value.scale > 0 && value.value <= value.scale && Number.isInteger(value.count) && value.count > 0 && hasSource(value),
  reviewSummary: (value) => isText(value.text) && hasSource(value)
};

/** places.js의 값을 2D 지도(app.js)와 같은 기준으로 거른다. 틀린 선택 값은 null이 된다. */
export function readPlaces(source) {
  const used = new Set();
  return (Array.isArray(source) ? source : []).filter((place) => {
    const valid = place && Object.hasOwn(CATEGORIES, place.category) && hasSource(place) &&
      ["id", "name", "address", "description", "mapQuery"].every((field) => isText(place[field])) &&
      !used.has(place.id);
    if (valid) used.add(place.id);
    return valid;
  }).map((place) => {
    const result = { ...place };
    Object.entries(OPTIONAL_FIELDS).forEach(([field, isValid]) => {
      const value = place[field];
      result[field] = value && typeof value === "object" && isValid(value) ? value : null;
    });
    result.extraSources = (Array.isArray(place.extraSources) ? place.extraSources : [])
      .filter((item) => item && isText(item.name) && isUrl(item.url));
    return result;
  });
}

/**
 * 위치를 아는 가게마다 가장 가까운 도로변의 출입 지점을 정한다.
 * angle은 출입 지점에서 가게를 바라보는 방향이다.
 */
export function createShopSpots(places, roads, collider) {
  return places.filter((place) => place.mapPosition).map((place) => {
    const shop = mapToWorld(place.mapPosition);
    let best = null;
    roads.filter((road) => !DRIVE_ONLY.has(road.kind)).forEach((road) => {
      for (let i = 1; i < road.points.length; i++) {
        const point = closestOnSegment(shop.x, shop.z, road.points[i - 1], road.points[i]);
        const edge = Math.max(0, point.distance - road.width / 2);
        if (!best || edge < best.edge) best = { ...point, edge, road };
      }
    });
    const dx = best.distance ? (shop.x - best.x) / best.distance : 1;
    const dz = best.distance ? (shop.z - best.z) / best.distance : 0;
    // 도로 바로 바깥이 막혀 있으면 도로 쪽으로 조금씩 옮긴다.
    let away = best.road.width / 2 + 0.8;
    while (away > 0 && isBlocked(collider, best.x + dx * away, best.z + dz * away)) away -= 0.4;
    away = Math.max(away, 0);
    return {
      id: place.id,
      place,
      road: best.road.name || "",
      shop,
      x: best.x + dx * away,
      z: best.z + dz * away,
      angle: Math.atan2(dx, dz)
    };
  });
}

/** radius(m) 안에서 가장 가까운 가게. 없으면 null */
export function findNearbyShop(spots, position, radius = 6) {
  let nearest = null;
  let shortest = radius;
  spots.forEach((spot) => {
    const distance = Math.hypot(spot.x - position.x, spot.z - position.z);
    if (distance <= shortest) {
      shortest = distance;
      nearest = spot;
    }
  });
  return nearest;
}
