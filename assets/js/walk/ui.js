// 시작 화면, 둘러보기, 도장, 가게 목록과 바로 이동, 미니맵
import { CATEGORIES, WORLD_DEPTH, WORLD_WIDTH, worldToMap } from "./logic.js";

const STAMP_KEY = "moran-walk-stamps";
const MINIMAP_RANGE = 340; // 미니맵 한 변에 보이는 거리(m)
const UNKNOWN = "확인된 정보 없음";
const APPROXIMATE = "대략적인 위치";

const byId = (id) => document.getElementById(id);

function createElement(tag, className, ...children) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  element.append(...children);
  return element;
}

function createButton(text, onClick) {
  const button = createElement("button", "", text);
  button.type = "button";
  button.addEventListener("click", onClick);
  return button;
}

function createExternalLink(url, text, className) {
  const link = createElement("a", className, text, createElement("span", "visually-hidden", " (새 창)"));
  link.href = url;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  return link;
}

// ---- 둘러보기 내용. 2D 지도의 상세(app.js)와 같은 항목을 보여준다. ----

function createSource(sources, checkedAt) {
  const line = createElement("p", "source", "출처: ");
  sources.forEach((source, index) => {
    if (index > 0) line.append(", ");
    line.append(createExternalLink(source.url, source.name));
  });
  const date = createElement("time", "", checkedAt.replaceAll("-", "."));
  date.dateTime = checkedAt;
  line.append(" · 확인일: ", date);
  return line;
}

const sourceOf = (item) => createSource([{ name: item.sourceName, url: item.sourceUrl }], item.checkedAt);
const createUnknown = () => [createElement("p", "source", UNKNOWN)];

function createShopInfo(place) {
  const { rating, reviewSummary } = place;
  const block = (title, content) => createElement("section", "", createElement("h3", "", title), ...content);
  const address = [createElement("p", "", place.address)];
  if (place.addressNote) address.push(createElement("p", "source", place.addressNote));
  if (place.mapPosition.approximate) address.push(createElement("p", "approximate", APPROXIMATE));
  address.push(createSource(
    [{ name: place.sourceName, url: place.sourceUrl }, ...place.extraSources], place.checkedAt
  ));
  return [
    createElement("p", "", place.description),
    block("평점", rating ? [
      createElement("p", "", createElement("strong", "rating", rating.value.toFixed(1)),
        ` / ${rating.scale} (${rating.count}명 평가)`),
      sourceOf(rating)
    ] : createUnknown()),
    block("리뷰 요약", reviewSummary ? [createElement("p", "", reviewSummary.text), sourceOf(reviewSummary)] : createUnknown()),
    block("주소", address),
    createExternalLink(`https://map.naver.com/p/search/${encodeURIComponent(place.mapQuery)}`,
      "네이버 지도에서 찾기", "map-link")
  ];
}

// ---- 도장 ----

/** 저장소를 쓸 수 없는 브라우저에서는 페이지를 닫을 때까지만 기억한다. */
function createStamps(spots) {
  const known = new Set(spots.map((spot) => spot.id));
  let saved = [];
  try {
    saved = JSON.parse(localStorage.getItem(STAMP_KEY));
  } catch (error) {
    console.warn("도장 기록을 읽지 못했습니다.", error);
  }
  const stamps = new Set((Array.isArray(saved) ? saved : []).filter((id) => known.has(id)));
  return {
    has: (id) => stamps.has(id),
    get label() {
      return `도장 ${stamps.size}/${known.size}`;
    },
    get complete() {
      return stamps.size === known.size;
    },
    /** 처음 찍은 도장이면 true */
    add(id) {
      if (stamps.has(id)) return false;
      stamps.add(id);
      try {
        localStorage.setItem(STAMP_KEY, JSON.stringify([...stamps]));
      } catch (error) {
        console.warn("도장을 저장하지 못했습니다.", error);
      }
      return true;
    }
  };
}

// ---- 미니맵 ----

/** 북쪽이 위인 지도 위에 나를 가운데 두고, 범위 밖의 가게는 가장자리에 붙여 방향을 알린다. */
function createMinimap(element, spots) {
  const image = element.querySelector("img");
  const me = element.querySelector(".minimap-me");
  image.style.width = `${(WORLD_WIDTH / MINIMAP_RANGE) * 100}%`;
  image.style.height = `${(WORLD_DEPTH / MINIMAP_RANGE) * 100}%`;
  const markers = spots.map((spot) => {
    const marker = createElement("span", "minimap-shop");
    marker.dataset.kind = spot.place.category;
    element.insertBefore(marker, me);
    return { marker, spot };
  });
  return {
    update({ x, z }, yaw) {
      const map = worldToMap({ x, z });
      image.style.transform = `translate(${-map.x}%, ${-map.y}%)`;
      me.style.transform = `translate(-50%, -50%) rotate(${Math.PI - yaw}rad)`;
      markers.forEach(({ marker, spot }) => {
        const dx = (spot.x - x) / MINIMAP_RANGE;
        const dz = (spot.z - z) / MINIMAP_RANGE;
        const outside = Math.max(1, Math.max(Math.abs(dx), Math.abs(dz)) / 0.44);
        marker.style.left = `${50 + (dx / outside) * 100}%`;
        marker.style.top = `${50 + (dz / outside) * 100}%`;
        marker.classList.toggle("is-outside", outside > 1);
      });
    },
    setStamped(id) {
      markers.find(({ spot }) => spot.id === id).marker.classList.add("is-stamped");
    }
  };
}

// ---- 화면 ----

export function showError(message) {
  document.querySelectorAll("dialog[open]").forEach((dialog) => dialog.close());
  byId("start").hidden = false;
  byId("hud").hidden = true;
  byId("exits").hidden = true;
  byId("start-message").textContent = message;
}

/**
 * onStart(exit), onVisit(spot): 그 자리로 옮긴다.
 * onActiveChange(active): 시작 화면이나 패널이 열려 있는 동안 false다.
 */
export function createUi({ places, exits, spots, onStart, onVisit, onActiveChange }) {
  const canvas = byId("view");
  const start = byId("start");
  const hud = byId("hud");
  const nearby = byId("nearby");
  const nearbyName = byId("nearby-name");
  const shop = byId("shop");
  const travel = byId("travel");
  const openTravel = byId("open-travel");
  const stamps = createStamps(spots);
  const minimap = createMinimap(byId("minimap"), spots);
  let nearbySpot = null;

  function play() {
    start.hidden = true;
    hud.hidden = false;
    canvas.inert = false;
    if (travel.open) travel.close();
    canvas.focus();
    onActiveChange(true);
  }

  function open(dialog, heading) {
    onActiveChange(false);
    dialog.showModal();
    dialog.scrollTop = 0;
    heading.focus({ preventScroll: true });
  }

  [shop, travel].forEach((dialog) => {
    dialog.addEventListener("close", () => onActiveChange(true));
    dialog.querySelector(".close").addEventListener("click", () => dialog.close());
    // 패널 바깥(배경)을 누르면 닫는다. 안쪽은 .panel이 모두 덮는다.
    dialog.addEventListener("click", (event) => {
      if (event.target === dialog) dialog.close();
    });
  });

  function updateStamps() {
    byId("stamp-count").textContent = stamps.label;
    spots.filter((spot) => stamps.has(spot.id)).forEach((spot) => minimap.setStamped(spot.id));
  }

  function visit() {
    const { id, place } = nearbySpot;
    const isFirst = stamps.add(id);
    updateStamps();
    byId("shop-category").textContent = CATEGORIES[place.category];
    byId("shop-name").textContent = place.name;
    shop.dataset.kind = place.category;
    const all = stamps.complete ? " 모든 가게를 둘러봤습니다." : "";
    byId("shop-stamp").textContent = isFirst ? `도장을 찍었습니다. ${stamps.label}.${all}` : "도장을 찍은 가게입니다.";
    byId("shop-info").replaceChildren(...createShopInfo(place));
    open(shop, byId("shop-name"));
  }

  function createShopItem(place) {
    const spot = spots.find((item) => item.id === place.id);
    const notes = [CATEGORIES[place.category]];
    if (!spot) notes.push("위치 확인 중");
    else {
      if (place.mapPosition.approximate) notes.push(APPROXIMATE);
      if (stamps.has(place.id)) notes.push("도장 찍음");
    }
    const item = createElement("li", "", createElement("div", "",
      createElement("strong", "", place.name), createElement("p", "source", notes.join(" · "))));
    if (spot) {
      const button = createButton("바로 이동", () => {
        onVisit(spot);
        play();
      });
      button.prepend(createElement("span", "visually-hidden", `${place.name} 앞으로 `));
      item.append(button);
    }
    return item;
  }

  const createExitButtons = () => exits.map((exit) => {
    const button = createButton(`${exit.ref}번`, () => {
      onStart(exit);
      play();
    });
    button.setAttribute("aria-label", `모란역 ${exit.ref}번 출구로`);
    return button;
  });

  openTravel.addEventListener("click", () => {
    byId("travel-shops").replaceChildren(...places.map(createShopItem));
    open(travel, byId("travel-heading"));
  });
  byId("open-shop").addEventListener("click", visit);

  window.addEventListener("keydown", (event) => {
    const playing = !hud.hidden && !document.querySelector("dialog[open]");
    if (!playing || !nearbySpot || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
    // 버튼에 초점이 있으면 Enter는 그 버튼을 누르는 키다.
    const isEnter = event.key === "Enter" && !event.target.closest("button, a");
    if (event.code !== "KeyF" && !isEnter) return;
    event.preventDefault();
    visit();
  });

  // 터치로 쓰는 기기에서는 키보드 안내 대신 조이스틱을 보여준다.
  const useTouch = () => document.body.classList.add("is-touch");
  if (window.matchMedia("(pointer: coarse)").matches) useTouch();
  window.addEventListener("pointerdown", (event) => {
    if (event.pointerType === "touch") useTouch();
  });

  byId("exit-list").replaceChildren(...createExitButtons());
  byId("travel-exits").replaceChildren(...createExitButtons());
  byId("start-message").textContent = "";
  byId("exits").hidden = false;
  canvas.inert = true;
  updateStamps();

  return {
    /** 프레임마다 부른다. spot은 가까이 있는 가게이거나 null */
    update(position, yaw, spot) {
      minimap.update(position, yaw);
      if (spot === nearbySpot) return;
      nearbySpot = spot;
      if (!spot && nearby.contains(document.activeElement)) canvas.focus();
      nearby.classList.toggle("is-empty", !spot);
      const note = spot && spot.place.mapPosition.approximate ? ` (${APPROXIMATE})` : "";
      nearbyName.textContent = spot ? `${spot.place.name} 앞입니다.${note}` : "";
    }
  };
}
