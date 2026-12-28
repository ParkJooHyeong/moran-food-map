// 정적 지도 이미지와 그 위의 핀을 관리한다. 화면의 나머지 부분은 app.js가 맡는다.
window.createMoranMap = (options) => {
  "use strict";

  const { element, image, places, categories, approximateLabel, onSelect, onStateChange, onOverflowChange } = options;

  const PIN_SIZE = 44; // styles.css의 .pin 크기와 같다.
  const MIN_HEIGHT = 240;
  const MAX_FORCED_WIDTH = 1000;
  const OVERFLOW_TOLERANCE = 16; // 이보다 적게 넘치면 옮겨 볼 내용이 없는 것으로 본다.

  const pins = new Map(); // 장소 id → button
  let canvas = null;
  let visibleIds = new Set(places.map((place) => place.id));
  let selectedId = null;

  // 핀끼리 겹치지 않고 지도가 너무 낮아지지 않는 최소 너비. 화면이 더 좁으면 지도 안에서 가로로 움직인다.
  function getMinWidth(ratio) {
    const positions = places.map((place) => place.mapPosition).filter(Boolean);
    let width = MIN_HEIGHT * ratio;
    positions.forEach((a, index) => {
      positions.slice(index + 1).forEach((b) => {
        const distance = Math.hypot(a.x - b.x, (a.y - b.y) / ratio) / 100;
        if (distance > 0) width = Math.max(width, PIN_SIZE / distance);
      });
    });
    return Math.ceil(Math.min(width, MAX_FORCED_WIDTH));
  }

  function createPin(place) {
    const { x, y, approximate } = place.mapPosition;
    const category = categories[place.category];
    const button = document.createElement("button");
    button.type = "button";
    button.className = "pin";
    button.style.left = `${x}%`;
    button.style.top = `${y}%`;
    // 가장자리 핀의 이름표가 이미지 밖으로 잘리지 않게 방향을 바꾼다.
    if (x < 20) button.dataset.nameX = "start";
    if (x > 80) button.dataset.nameX = "end";
    if (y > 85) button.dataset.nameY = "above";
    const label = [place.name, category.label];
    if (approximate) label.push(approximateLabel);
    button.setAttribute("aria-label", label.join(", "));
    button.setAttribute("aria-controls", "detail");

    const shape = document.createElement("span");
    shape.className = "pin-shape";
    shape.dataset.kind = place.category;
    const mark = document.createElement("span");
    mark.textContent = category.mark;
    shape.append(mark);
    const name = document.createElement("span");
    name.className = "pin-name";
    name.textContent = place.name;
    if (approximate) {
      const note = document.createElement("span");
      note.className = "pin-name-note";
      note.textContent = approximateLabel;
      name.append(note);
    }
    button.append(shape, name);

    button.addEventListener("click", () => onSelect(place.id));
    pins.set(place.id, button);
    canvas.append(button);
  }

  function refresh() {
    pins.forEach((button, id) => {
      const selected = id === selectedId;
      button.hidden = !visibleIds.has(id);
      button.classList.toggle("is-selected", selected);
      button.setAttribute("aria-expanded", String(selected));
    });
  }

  function scrollToX(percent) {
    element.scrollLeft = (canvas.offsetWidth * percent) / 100 - element.clientWidth / 2;
  }

  // 보이는 핀들의 가운데로 옮긴다. 한 화면에 다 들어오지 않으면 지금 위치에서 가장 가까운 핀으로 옮긴다.
  function scrollToVisiblePins() {
    const xs = [...pins.values()].filter((button) => !button.hidden).map((button) => parseFloat(button.style.left));
    if (xs.length === 0) return;
    const min = Math.min(...xs);
    const max = Math.max(...xs);
    if ((canvas.offsetWidth * (max - min)) / 100 + PIN_SIZE <= element.clientWidth) {
      scrollToX((min + max) / 2);
      return;
    }
    const center = ((element.scrollLeft + element.clientWidth / 2) / canvas.offsetWidth) * 100;
    scrollToX(xs.reduce((a, b) => (Math.abs(b - center) < Math.abs(a - center) ? b : a)));
  }

  function hasPinInView() {
    const view = element.getBoundingClientRect();
    return [...pins.values()].some((button) => {
      const pin = button.getBoundingClientRect();
      return !button.hidden && pin.left >= view.left && pin.right <= view.right;
    });
  }

  function showPins() {
    places.filter((place) => place.mapPosition).forEach(createPin);
    refresh();
    onStateChange("ready");
    scrollToX(50);
    scrollToVisiblePins();
    new ResizeObserver(() => {
      const overflows = element.scrollWidth > element.clientWidth + OVERFLOW_TOLERANCE;
      element.tabIndex = overflows ? 0 : -1; // 옮겨 볼 수 있을 때만 Tab으로 들어가 방향 키로 움직인다.
      onOverflowChange(overflows);
    }).observe(element);
  }

  function load() {
    if (!image) {
      onStateChange("no-image");
      return;
    }
    const ratio = image.width / image.height;
    canvas = document.createElement("div");
    canvas.className = "map-canvas";
    canvas.style.setProperty("--ratio", String(ratio));
    canvas.style.setProperty("--min-width", `${getMinWidth(ratio)}px`);

    const picture = document.createElement("img");
    picture.alt = image.alt;
    picture.width = image.width;
    picture.height = image.height;
    picture.draggable = false;
    picture.addEventListener("load", showPins, { once: true });
    picture.addEventListener("error", () => {
      console.error("지도 이미지를 불러오지 못했습니다.", image.src);
      element.replaceChildren();
      onStateChange("load-failed");
    }, { once: true });

    canvas.append(picture);
    element.append(canvas);
    onStateChange("loading");
    picture.src = image.src;
  }

  return {
    load,
    setVisible(ids) {
      visibleIds = new Set(ids);
      refresh();
      if (!hasPinInView()) scrollToVisiblePins();
    },
    setSelected(id) {
      selectedId = id;
      refresh();
      if (pins.has(id)) scrollToX(parseFloat(pins.get(id).style.left));
    },
    // 핀과 이름표가 화면 맨 위에서 bottom까지의 영역에 다 보이지 않으면 그 가운데로 페이지를 스크롤한다.
    revealPin(id, bottom) {
      const button = pins.get(id);
      if (!button) return;
      const pin = button.getBoundingClientRect();
      const name = button.querySelector(".pin-name").getBoundingClientRect();
      const top = Math.min(pin.top, name.top);
      const end = Math.max(pin.bottom, name.bottom);
      if (top < 0 || end > bottom) window.scrollBy(0, (top + end - bottom) / 2);
    },
    focusPin(id) {
      const button = pins.get(id);
      if (!button) return false;
      button.focus();
      return document.activeElement === button;
    }
  };
};
