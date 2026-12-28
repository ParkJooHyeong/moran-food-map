// 실행: node --test tests/
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");

// package.json 없이도 .js 파일을 ES 모듈로 읽는다.
const source = await read("assets/js/walk/logic.js");
const logic = await import(`data:text/javascript;base64,${Buffer.from(source).toString("base64")}`);
const world = JSON.parse(await read("assets/data/moran-world.json"));
const sandbox = { window: {} };
vm.runInNewContext(await read("assets/js/places.js"), sandbox);
const places = logic.readPlaces(sandbox.window.MORAN_PLACES);

const { PLAYER_RADIUS: R, WORLD_WIDTH, WORLD_DEPTH } = logic;
const collider = logic.createCollider(world.buildings);
const spots = logic.createShopSpots(places, world.roads, collider);
const box = (x0, z0, x1, z1, h = 10) => ({ h, points: [[x0, z0], [x1, z0], [x1, z1], [x0, z1]] });
const near = (actual, expected, tolerance = 1e-3) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} != ${expected}`);

test("2D 지도 백분율과 게임 좌표를 서로 바꾼다", () => {
  assert.deepEqual(logic.mapToWorld({ x: 50, y: 50 }), { x: 0, z: 0 });
  assert.deepEqual(logic.mapToWorld({ x: 0, y: 100 }), { x: -517, z: 388.5 });
  const back = logic.worldToMap(logic.mapToWorld({ x: 53.36, y: 21.57 }));
  near(back.x, 53.36);
  near(back.y, 21.57);
  assert.deepEqual(world.size, [WORLD_WIDTH, WORLD_DEPTH]);
});

test("벽을 뚫지 않고 벽을 따라 미끄러진다", () => {
  const wall = logic.createCollider([box(0, -50, 1, 50)]);
  const straight = logic.moveCircle(wall, { x: -3, z: 0 }, 20, 0);
  near(straight.x, -R);
  near(straight.z, 0);
  const slide = logic.moveCircle(wall, { x: -3, z: 0 }, 10, 10);
  near(slide.x, -R);
  assert.ok(slide.z > 9.9, "벽 방향 이동은 유지된다");
});

test("얇은 벽도 한 번에 크게 움직여 건너뛰지 않는다", () => {
  const thin = logic.createCollider([box(0, -50, 0.05, 50)]);
  assert.ok(logic.moveCircle(thin, { x: -1, z: 0 }, 9, 0).x <= -R + 1e-3);
});

test("오목한 구석과 좁은 틈에서 겹치지 않고 다시 나온다", () => {
  const corner = logic.createCollider([box(0, -10, 1, 10), box(-10, 0, 0, 1)]);
  const stuck = logic.moveCircle(corner, { x: -3, z: -3 }, 20, 20);
  assert.ok(!logic.isBlocked(corner, stuck.x, stuck.z, R - 1e-3));
  const out = logic.moveCircle(corner, stuck, -3, -3);
  assert.ok(Math.hypot(out.x - stuck.x, out.z - stuck.z) > 4);

  const gap = logic.createCollider([box(0, -10, 5, -0.2), box(0, 0.2, 5, 10)]);
  const position = logic.moveCircle(gap, { x: -3, z: 0 }, 10, 0);
  assert.ok(position.x < 0.1 && !logic.isBlocked(gap, position.x, position.z, R - 1e-3));
});

test("범위 밖으로 나가지 않는다", () => {
  const empty = logic.createCollider([]);
  const position = logic.moveCircle(empty, { x: 510, z: -380 }, 500, -500);
  near(position.x, WORLD_WIDTH / 2 - R);
  near(position.z, -WORLD_DEPTH / 2 + R);
});

test("나누어 움직여도 한 번에 움직인 것과 같은 곳에 닿는다", () => {
  const start = { x: -84.6, z: -226.7 };
  const once = logic.moveCircle(collider, start, 3, 4);
  let split = start;
  for (let i = 0; i < 20; i++) split = logic.moveCircle(collider, split, 0.15, 0.2);
  near(split.x, once.x, 0.01);
  near(split.z, once.z, 0.01);
});

test("카메라는 건물 앞에서 멈추고 낮은 건물은 넘어간다", () => {
  const target = { x: 0, y: 1.6, z: 0 };
  const level = { x: 1, y: 0, z: 0 };
  const blocked = logic.cameraReach(logic.createCollider([box(3, -5, 8, 5)]), target, level, 7);
  assert.ok(blocked < 3 && blocked > 2.5);
  const steep = { x: Math.SQRT1_2, y: Math.SQRT1_2, z: 0 };
  assert.equal(logic.cameraReach(logic.createCollider([box(3, -5, 8, 5, 2)]), target, steep, 7), 7);
  assert.equal(logic.cameraReach(logic.createCollider([]), target, level, 7), 7);
});

test("모퉁이를 돌아도 카메라가 갑자기 튀지 않고 벽 뒤에 머물지 않는다", () => {
  // 폭 6m 골목에서 나와 큰길로 꺾는다.
  const corner = logic.createCollider([box(-40, -40, -3, 0, 16), box(3, -40, 40, 0, 16)]);
  [logic.WALK_SPEED, logic.RUN_SPEED].forEach((speed) => {
    let position = { x: 2, z: -20 };
    let yaw = 0;
    let view = null;
    let previous = null;
    let largest = 0;
    let blocked = 0;
    for (let i = 0; i < 400; i++) {
      const heading = position.z < 2 ? 0 : Math.PI / 2;
      yaw += Math.min(heading - yaw, 2 / 60);
      position = logic.moveCircle(corner, position, Math.sin(heading) * speed / 60, Math.cos(heading) * speed / 60);
      const target = { x: position.x, y: 1.5, z: position.z };
      const next = logic.cameraView(corner, target, yaw, 0.35);
      view = view ? logic.followView(corner, target, yaw, view, next, 1 / 60) : next;
      const direction = logic.cameraDirection(yaw, view.pitch);
      const offset = [direction.x, direction.y, direction.z].map((value) => value * view.distance);
      blocked = view.blocked ? blocked + 1 : 0;
      assert.ok(blocked <= 3);
      assert.ok(view.blocked || target.y + offset[1] > 16 || !logic.isBlocked(corner, target.x + offset[0], target.z + offset[2], 0.1));
      if (previous) largest = Math.max(largest, Math.hypot(...offset.map((value, axis) => value - previous[axis])));
      previous = offset;
    }
    assert.ok(largest < 0.6, `한 프레임에 ${largest.toFixed(2)}m 움직였다`);
  });
});

test("모퉁이 옆에서 시점을 돌려도 카메라가 튀지 않고, 벽 뒤에 남는 시간이 짧다", () => {
  const corner = logic.createCollider([box(0, 0, 10, 10, 16)]);
  [[-0.5, 1], [-0.5, 0.2], [-1, 3], [0.5, -0.5], [-0.45, -0.45]].forEach(([x, z]) => {
    [-1, 1].forEach((side) => {
      const target = { x, y: 1.5, z };
      let view = logic.cameraView(corner, target, 0, 0.35);
      let previous = null;
      let blocked = 0;
      for (let i = 1; i < 380; i++) {
        const yaw = (side * i * 2) / 60; // Q/E로 도는 속도
        view = logic.followView(corner, target, yaw, view, logic.cameraView(corner, target, yaw, 0.35), 1 / 60);
        const direction = logic.cameraDirection(yaw, view.pitch);
        const offset = [direction.x, direction.y, direction.z].map((value) => value * view.distance);
        if (previous) {
          const moved = Math.hypot(...offset.map((value, axis) => value - previous[axis]));
          assert.ok(moved < 0.6, `(${x}, ${z}) 한 프레임에 ${moved.toFixed(2)}m 움직였다`);
        }
        previous = offset;
        blocked = view.blocked ? blocked + 1 : 0;
        assert.ok(blocked < 20, `(${x}, ${z}) 벽 뒤에 너무 오래 있다`);
      }
    });
  });
});

test("뒤가 벽이면 카메라가 위로 올라간다", () => {
  const wall = logic.createCollider([box(-20, -10, 20, -0.5, 16)]);
  const view = logic.cameraView(wall, { x: 0, y: 1.5, z: 0 }, 0, 0.35);
  assert.ok(view.pitch > 1 && view.distance > 2);
});

test("틀린 장소 값은 2D 지도와 같은 기준으로 거른다", () => {
  const good = places.find((place) => place.rating && place.mapPosition);
  assert.equal(places.length, sandbox.window.MORAN_PLACES.length);
  const read = (change) => logic.readPlaces([{ ...good, ...change }])[0];
  assert.equal(read({ rating: { ...good.rating, count: 0 } }).rating, null);
  assert.equal(read({ rating: { ...good.rating, checkedAt: "2026-02-30" } }).rating, null);
  assert.equal(read({ reviewSummary: { text: "출처 없음" } }).reviewSummary, null);
  assert.equal(read({ mapPosition: { x: 120, y: 10 } }).mapPosition, null);
  assert.equal(read({ sourceUrl: "javascript:alert(1)" }), undefined);
  assert.equal(logic.readPlaces([good, good]).length, 1);
  assert.deepEqual(logic.readPlaces(undefined), []);
});

test("위치를 아는 가게만 막히지 않은 도로변에 출입 지점이 생긴다", () => {
  assert.deepEqual(spots.map((spot) => spot.id).sort(),
    places.filter((place) => place.mapPosition).map((place) => place.id).sort());
  spots.forEach((spot) => {
    assert.ok(!logic.isBlocked(collider, spot.x, spot.z), spot.id);
    assert.ok(Math.hypot(spot.x - spot.shop.x, spot.z - spot.shop.z) < 15, `${spot.id}가 가게에서 너무 멀다`);
  });
});

test("가까운 가게를 찾는다", () => {
  const [spot] = spots;
  assert.equal(logic.findNearbyShop(spots, { x: spot.x + 1, z: spot.z }), spot);
  assert.equal(logic.findNearbyShop(spots, { x: -400, z: 300 }), null);
});

// ---- 세계 데이터 ----

test("땅속으로 흐르는 대원천은 그리지 않는다", () => {
  assert.ok(!world.water.some((item) => item.name === "대원천"));
});

test("출구 12곳이 모두 있고 막히지 않았다", () => {
  assert.deepEqual(world.exits.map((exit) => Number(exit.ref)), Array.from({ length: 12 }, (_, i) => i + 1));
  world.exits.forEach((exit) => assert.ok(!logic.isBlocked(collider, exit.x, exit.z), exit.ref));
});

test("배경 건물은 실제 건물, 도로, 공터를 침범하지 않는다", () => {
  const fillers = world.buildings.filter((building) => building.filler);
  assert.ok(fillers.length > 0);
  // 건물 테두리를 0.5m 간격으로 찍은 점과 중심으로 검사한다.
  const samples = (points) => points.flatMap(([ax, az], i) => {
    const [bx, bz] = points[(i + 1) % points.length];
    const count = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.5);
    return Array.from({ length: count }, (_, k) => [ax + ((bx - ax) * k) / count, az + ((bz - az) * k) / count]);
  });
  const roads = logic.createCollider(world.roads.flatMap((road) => road.points.slice(1).map((b, i) => {
    const a = road.points[i];
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const nx = (-(b[1] - a[1]) / length) * (road.width / 2);
    const nz = ((b[0] - a[0]) / length) * (road.width / 2);
    return { points: [[a[0] + nx, a[1] + nz], [b[0] + nx, b[1] + nz], [b[0] - nx, b[1] - nz], [a[0] - nx, a[1] - nz]] };
  })));
  const solids = logic.createCollider([...world.buildings.filter((building) => !building.filler), ...world.areas]);
  const allFillers = logic.createCollider(fillers);
  fillers.forEach((filler) => {
    const center = [0, 1].map((axis) => filler.points.reduce((sum, point) => sum + point[axis], 0) / filler.points.length);
    [...samples(filler.points), center].forEach(([x, z]) => {
      assert.ok(!logic.isBlocked(roads, x, z, 1), `${filler.id}: 도로와 1m 안`);
      assert.ok(!logic.isBlocked(solids, x, z, 0), `${filler.id}: 실제 건물이나 공터와 겹침`);
      for (const other of allFillers.query(x, z, x, z)) {
        assert.ok(other === filler || !logic.isInside(other.points, x, z), `${filler.id}: ${other.id}와 겹침`);
      }
    });
  });
});

test("모든 출구에서 모든 가게까지 걸어갈 수 있다", () => {
  const cell = 1;
  const key = (cx, cz) => `${cx},${cz}`;
  const toCell = ({ x, z }) => [Math.round(x / cell), Math.round(z / cell)];
  const seen = new Set();
  const [first] = world.exits;
  const queue = [toCell(first)];
  seen.add(key(...queue[0]));
  for (let i = 0; i < queue.length; i++) {
    const [cx, cz] = queue[i];
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const [nx, nz] = [cx + dx, cz + dz];
      if (seen.has(key(nx, nz)) || Math.abs(nx) > WORLD_WIDTH / 2 - 1 || Math.abs(nz) > WORLD_DEPTH / 2 - 1) continue;
      if (logic.isBlocked(collider, nx * cell, nz * cell)) continue;
      seen.add(key(nx, nz));
      queue.push([nx, nz]);
    }
  }
  const reached = (point) => {
    const [cx, cz] = toCell(point);
    return [-1, 0, 1].some((dx) => [-1, 0, 1].some((dz) => seen.has(key(cx + dx, cz + dz))));
  };
  [...world.exits, ...spots].forEach((point) => assert.ok(reached(point), point.ref || point.id));
});

test("무작위로 오래 걸어도 건물 안이나 범위 밖에 있지 않는다", () => {
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  world.exits.forEach((exit) => {
    let position = { x: exit.x, z: exit.z };
    let angle = 0;
    for (let i = 0; i < 1500; i++) {
      if (i % 25 === 0) angle = random() * Math.PI * 2;
      const step = logic.RUN_SPEED * (random() < 0.05 ? 0.1 : 1 / 60);
      position = logic.moveCircle(collider, position, Math.cos(angle) * step, Math.sin(angle) * step);
      assert.ok(!logic.isBlocked(collider, position.x, position.z, R - 1e-3), `출구 ${exit.ref}, ${i}번째 걸음`);
      assert.ok(Math.abs(position.x) <= WORLD_WIDTH / 2 && Math.abs(position.z) <= WORLD_DEPTH / 2);
    }
  });
});
