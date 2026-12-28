// 키보드, 화면 드래그, 가상 조이스틱 입력.
// 한글 입력 상태에서도 동작하도록 글자가 아니라 키 위치(code)로 읽는다.
const KEYS = {
  KeyW: "forward", ArrowUp: "forward",
  KeyS: "back", ArrowDown: "back",
  KeyA: "left", ArrowLeft: "left",
  KeyD: "right", ArrowRight: "right",
  KeyQ: "turnLeft", KeyE: "turnRight",
  ShiftLeft: "run", ShiftRight: "run"
};
const DRAG_SPEED = 0.005; // 1px마다 도는 각도(rad)
const STICK_DEAD_ZONE = 0.15; // 손가락이 이만큼 움직이기 전에는 걷지 않는다.

/** 가운데에서 민 방향과 세기. 끝까지 밀면 달린다. */
function createJoystick(element) {
  const knob = element.querySelector(".joystick-knob");
  const stick = { pointer: null, forward: 0, right: 0, run: false };

  function release() {
    Object.assign(stick, { pointer: null, forward: 0, right: 0, run: false });
    element.classList.remove("is-running");
    knob.style.transform = "";
  }

  function push(event) {
    const box = element.getBoundingClientRect();
    const radius = (box.width - knob.offsetWidth) / 2;
    const x = (event.clientX - box.left - box.width / 2) / radius;
    const y = (event.clientY - box.top - box.height / 2) / radius;
    const length = Math.hypot(x, y);
    const scale = length > 1 ? 1 / length : 1;
    const active = length > STICK_DEAD_ZONE;
    stick.right = active ? x * scale : 0;
    stick.forward = active ? -y * scale : 0;
    stick.run = length >= 1;
    element.classList.toggle("is-running", stick.run);
    knob.style.transform = `translate(${x * scale * radius}px, ${y * scale * radius}px)`;
  }

  element.addEventListener("pointerdown", (event) => {
    if (stick.pointer !== null) return;
    stick.pointer = event.pointerId;
    element.setPointerCapture(event.pointerId);
    push(event);
  });
  element.addEventListener("pointermove", (event) => {
    if (event.pointerId === stick.pointer) push(event);
  });
  ["pointerup", "pointercancel", "lostpointercapture"].forEach((type) => element.addEventListener(type, (event) => {
    if (event.pointerId === stick.pointer) release();
  }));
  return { stick, release };
}

export function createInput(canvas, joystickElement) {
  const pressed = new Set(); // 눌린 키의 code
  const drag = { pointer: null, x: 0, y: 0, dx: 0, dy: 0 };
  const joystick = createJoystick(joystickElement);
  let enabled = false;

  function release() {
    pressed.clear();
    joystick.release();
    Object.assign(drag, { pointer: null, dx: 0, dy: 0 });
  }

  // macOS는 Cmd를 누르고 있는 동안 다른 키를 떼도 알려주지 않으므로 Cmd를 누르거나 떼면 모두 뗀 것으로 본다.
  const isMeta = (event) => event.key === "Meta";

  window.addEventListener("keydown", (event) => {
    if (isMeta(event)) pressed.clear();
    if (!enabled || !KEYS[event.code] || event.ctrlKey || event.metaKey || event.altKey) return;
    pressed.add(event.code);
    event.preventDefault(); // 방향키로 페이지가 스크롤되지 않게 한다.
  });
  window.addEventListener("keyup", (event) => {
    if (isMeta(event)) pressed.clear();
    pressed.delete(event.code);
  });
  window.addEventListener("blur", release);

  canvas.addEventListener("pointerdown", (event) => {
    if (!enabled || drag.pointer !== null) return;
    Object.assign(drag, { pointer: event.pointerId, x: event.clientX, y: event.clientY });
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener("pointermove", (event) => {
    if (event.pointerId !== drag.pointer) return;
    drag.dx += event.clientX - drag.x;
    drag.dy += event.clientY - drag.y;
    drag.x = event.clientX;
    drag.y = event.clientY;
  });
  ["pointerup", "pointercancel"].forEach((type) => canvas.addEventListener(type, (event) => {
    if (event.pointerId === drag.pointer) drag.pointer = null;
  }));

  return {
    setEnabled(value) {
      enabled = value;
      release();
    },
    release,
    /** 이번 프레임의 입력을 읽고 드래그 양을 비운다. */
    read() {
      const { stick } = joystick;
      const actions = new Set([...pressed].map((code) => KEYS[code]));
      const axis = (positive, negative) => Number(actions.has(positive)) - Number(actions.has(negative));
      const state = {
        forward: axis("forward", "back") + stick.forward,
        right: axis("right", "left") + stick.right,
        turn: axis("turnLeft", "turnRight"),
        run: actions.has("run") || stick.run,
        dragX: drag.dx * DRAG_SPEED,
        dragY: drag.dy * DRAG_SPEED
      };
      drag.dx = drag.dy = 0;
      return state;
    }
  };
}
