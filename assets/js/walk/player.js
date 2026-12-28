// 캐릭터의 모양과 움직임, 뒤따르는 카메라
import * as THREE from "../../vendor/three/three.module.min.js";
import { cameraDirection, cameraView, followView, moveCircle, RUN_SPEED, WALK_SPEED } from "./logic.js";

const EYE_HEIGHT = 1.5;
const MIN_PITCH = 0.08;
const MAX_PITCH = 1.35;
const TURN_SPEED = 2; // Q/E 회전(rad/s)

const wrapAngle = (angle) => Math.atan2(Math.sin(angle), Math.cos(angle));

function createCharacter() {
  const group = new THREE.Group();
  const material = (color) => new THREE.MeshLambertMaterial({ color });
  const part = (geometry, color, x, y, z, parent = group) => {
    const mesh = new THREE.Mesh(geometry, material(color));
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  };
  // 팔다리는 어깨와 엉덩이를 축으로 흔들리게 한 번 더 감싼다.
  const limb = (width, length, color, x, y) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, 0);
    part(new THREE.BoxGeometry(width, length, width), color, 0, -length / 2, 0, pivot);
    group.add(pivot);
    return pivot;
  };

  part(new THREE.CapsuleGeometry(0.24, 0.36, 4, 12), 0xd8315b, 0, 1.02, 0);
  part(new THREE.SphereGeometry(0.22, 16, 12), 0xf2c9a5, 0, 1.56, 0);
  part(new THREE.SphereGeometry(0.235, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), 0x3a2a25, 0, 1.6, -0.02);
  part(new THREE.BoxGeometry(0.32, 0.36, 0.16), 0x2e3d8c, 0, 1.08, -0.27);
  const legs = [limb(0.16, 0.66, 0x33415c, -0.12, 0.68), limb(0.16, 0.66, 0x33415c, 0.12, 0.68)];
  const arms = [limb(0.11, 0.52, 0xd8315b, -0.31, 1.24), limb(0.11, 0.52, 0xd8315b, 0.31, 1.24)];

  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.42, 20).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28, depthWrite: false })
  );
  shadow.position.y = 0.01;
  group.add(shadow);

  return {
    group,
    swing(angle) {
      legs[0].rotation.x = arms[1].rotation.x = angle;
      legs[1].rotation.x = arms[0].rotation.x = -angle;
    }
  };
}

export function createPlayer(collider, camera) {
  const character = createCharacter();
  const position = { x: 0, z: 0 };
  const target = new THREE.Vector3();
  let facing = 0;
  let stride = 0;
  let yaw = 0; // 카메라가 바라보는 방향. 0이면 남쪽(+z)
  let pitch = 0.35;
  let view = null; // 지금 카메라의 { pitch, distance, blocked }

  /**
   * dt가 null이면 이어지는 움직임 없이 바로 옮긴다.
   * 화면이 한 번에 튀는 것이 더 불편하므로 prefers-reduced-motion에서도 당기는 움직임은 이어서 보여준다.
   */
  function placeCamera(dt) {
    target.set(position.x, EYE_HEIGHT, position.z);
    const next = cameraView(collider, target, yaw, pitch);
    view = dt === null ? next : followView(collider, target, yaw, view, next, dt);
    const direction = cameraDirection(yaw, view.pitch);
    camera.position.set(
      target.x + direction.x * view.distance,
      target.y + direction.y * view.distance,
      target.z + direction.z * view.distance
    );
    camera.lookAt(target);
    character.group.visible = view.distance > 0.9;
  }

  return {
    object: character.group,
    position,
    get yaw() {
      return yaw;
    },
    /** 카메라가 벽 뒤에 있으면 바라보는 지점, 아니면 null */
    get blockedTarget() {
      return view.blocked ? target : null;
    },
    /** 지정한 곳에 angle 방향을 보고 선다. */
    place(x, z, angle) {
      Object.assign(position, moveCircle(collider, { x, z }, 0, 0));
      facing = yaw = angle;
      character.group.position.set(position.x, 0, position.z);
      character.group.rotation.y = facing;
      character.swing(0);
      placeCamera(null);
    },
    /** input: { forward, right, run, turn, dragX, dragY }. forward와 right가 1보다 작으면 천천히 걷는다. */
    update(dt, input) {
      yaw = wrapAngle(yaw + input.turn * TURN_SPEED * dt - input.dragX);
      pitch = Math.max(MIN_PITCH, Math.min(MAX_PITCH, pitch + input.dragY));

      const amount = Math.min(1, Math.hypot(input.forward, input.right));
      let moved = 0;
      if (amount > 0) {
        const heading = yaw + Math.atan2(-input.right, input.forward);
        const step = (input.run ? RUN_SPEED : WALK_SPEED) * amount * dt;
        const next = moveCircle(collider, position, Math.sin(heading) * step, Math.cos(heading) * step);
        moved = Math.hypot(next.x - position.x, next.z - position.z);
        Object.assign(position, next);
        facing = wrapAngle(facing + wrapAngle(heading - facing) * (1 - Math.exp(-14 * dt)));
      }
      stride = moved > 0.001 ? stride + moved * 2.4 : 0;
      character.swing(Math.sin(stride) * (input.run ? 0.9 : 0.6));
      character.group.position.set(position.x, 0, position.z);
      character.group.rotation.y = facing;
      placeCamera(dt);
    }
  };
}
