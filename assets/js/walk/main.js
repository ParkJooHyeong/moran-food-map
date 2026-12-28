import * as THREE from "../../vendor/three/three.module.min.js";
import { createInput } from "./input.js";
import { createCollider, createShopSpots, findNearbyShop, readPlaces } from "./logic.js";
import { createPlayer } from "./player.js";
import { createUi, showError } from "./ui.js";
import { createScene } from "./world.js";

const MAX_FRAME = 0.1; // 잠깐 멈췄다 돌아와도 한 번에 멀리 가지 않게 한다(초).

/** 개발자 도구와 브라우저 확인용. 화면 코드는 이 값에 기대지 않는다. */
export const game = {};

const canvas = document.getElementById("view");

function createRenderer() {
  try {
    return new THREE.WebGLRenderer({ canvas, antialias: true });
  } catch (error) {
    console.error(error);
    return null;
  }
}

async function loadWorld() {
  const response = await fetch(new URL("../../data/moran-world.json", import.meta.url));
  if (!response.ok) throw new Error(`moran-world.json: ${response.status}`);
  return response.json();
}

function run(renderer, world) {
  const places = readPlaces(window.MORAN_PLACES);
  if (places.length === 0) throw new Error("places.js에서 읽은 장소가 없습니다.");
  const collider = createCollider(world.buildings);
  const spots = createShopSpots(places, world.roads, collider);
  const { scene, update: updateScene } = createScene(world, spots);
  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 700);
  const player = createPlayer(collider, camera);
  scene.add(player.object);
  const input = createInput(canvas, document.getElementById("joystick"));

  function resize() {
    const { clientWidth, clientHeight } = canvas;
    if (!clientWidth || !clientHeight) return;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(clientWidth, clientHeight, false);
    camera.aspect = clientWidth / clientHeight;
    camera.fov = camera.aspect < 1 ? 70 : 60; // 세로로 긴 화면에서는 좌우가 좁아 조금 넓게 본다.
    camera.updateProjectionMatrix();
  }

  const ui = createUi({
    places,
    exits: world.exits,
    spots,
    onStart(exit) {
      // 가까운 가게 쪽을 보고 시작하면 첫 방향을 잡기 쉽다. 가게가 없으면 남쪽을 본다.
      const nearest = findNearbyShop(spots, exit, Infinity);
      player.place(exit.x, exit.z, nearest ? Math.atan2(nearest.x - exit.x, nearest.z - exit.z) : 0);
    },
    // 간판이 캐릭터 뒤에 숨지 않게 조금 비스듬히 본다.
    onVisit: (spot) => player.place(spot.x, spot.z, spot.angle + 0.6),
    onActiveChange: (active) => input.setEnabled(active)
  });

  let previous = null;
  function frame(time) {
    const dt = previous === null ? 0 : Math.min(MAX_FRAME, (time - previous) / 1000);
    previous = time;
    player.update(dt, input.read());
    ui.update(player.position, player.yaw, findNearbyShop(spots, player.position));
    updateScene(camera, player.blockedTarget);
    renderer.render(scene, camera);
  }

  function updateLoop() {
    previous = null;
    input.release();
    renderer.setAnimationLoop(document.hidden ? null : frame);
  }

  new ResizeObserver(resize).observe(canvas);
  resize();
  document.addEventListener("visibilitychange", updateLoop);
  player.place(world.exits[0].x, world.exits[0].z, Math.PI / 2);
  updateLoop();
  Object.assign(game, { world, collider, spots, player, camera, renderer });
}

async function main() {
  const renderer = createRenderer();
  if (!renderer) {
    showError("이 브라우저에서는 3D 화면을 열 수 없습니다. 2D 지도에서 가게를 볼 수 있습니다.");
    return;
  }
  try {
    run(renderer, await loadWorld());
  } catch (error) {
    console.error(error);
    renderer.setAnimationLoop(null);
    showError("거리를 불러오지 못했습니다. 새로고침하거나 2D 지도를 이용해 주세요.");
  }
}

main();
