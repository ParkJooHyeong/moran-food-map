(() => {
  "use strict";

  // mark는 지도 핀과 필터 버튼에 함께 쓰는 글자다. 필터 버튼의 글자는 index.html에 있다.
  const CATEGORIES = {
    cafe: { label: "카페", mark: "카" },
    dinner: { label: "저녁식사", mark: "식" },
    bar: { label: "술집", mark: "술" }
  };
  const MAP_MESSAGES = {
    loading: "지도를 불러오는 중입니다.",
    ready: "",
    "no-image": "지도를 준비하고 있습니다. 아래 목록에서 장소를 보고 네이버 지도로 열 수 있습니다.",
    "load-failed": "지도를 불러오지 못했습니다. 아래 목록과 네이버 지도 링크는 계속 쓸 수 있습니다."
  };
  const UNKNOWN = "확인된 정보 없음";
  const APPROXIMATE = "대략적인 위치";

  const isText = (value) => typeof value === "string" && value.trim() !== "";
  const isUrl = (value) => isText(value) && /^https?:\/\//.test(value);
  // "2026-02-30"처럼 형식만 맞고 없는 날짜는 다시 적었을 때 값이 달라진다.
  const isDate = (value) => {
    if (!isText(value) || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const date = new Date(`${value}T00:00:00Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
  };
  const hasSource = (item) => isText(item.sourceName) && isUrl(item.sourceUrl) && isDate(item.checkedAt);

  // 지도 이미지 왼쪽 위를 기준으로 한 백분율
  const isPercent = (value) => Number.isFinite(value) && value >= 0 && value <= 100;
  const isMapPosition = (value) => isPercent(value.x) && isPercent(value.y);
  const isRating = (value) => Number.isFinite(value.value) && Number.isFinite(value.scale) &&
    value.value >= 0 && value.scale > 0 && value.value <= value.scale &&
    Number.isInteger(value.count) && value.count > 0 && hasSource(value);
  const isReviewSummary = (value) => isText(value.text) && hasSource(value);

  function optional(place, field, isValid) {
    const value = place[field];
    if (value === null || value === undefined) return null;
    if (typeof value === "object" && isValid(value)) return value;
    console.error(`${place.id}: ${field} 값이 올바르지 않아 표시하지 않습니다.`, value);
    return null;
  }

  const requiredText = ["id", "name", "address", "description", "mapQuery"];
  const usedIds = new Set();
  const places = (Array.isArray(window.MORAN_PLACES) ? window.MORAN_PLACES : [])
    .filter((place) => {
      const valid = place && Object.hasOwn(CATEGORIES, place.category) &&
        requiredText.every((field) => isText(place[field])) && hasSource(place);
      if (!valid) {
        console.error("유효하지 않은 장소 데이터를 건너뜁니다.", place);
        return false;
      }
      if (usedIds.has(place.id)) {
        console.error(`id "${place.id}"가 겹쳐 뒤에 나온 장소를 건너뜁니다.`, place);
        return false;
      }
      usedIds.add(place.id);
      return true;
    })
    .map((place) => ({
      ...place,
      mapPosition: optional(place, "mapPosition", isMapPosition),
      rating: optional(place, "rating", isRating),
      reviewSummary: optional(place, "reviewSummary", isReviewSummary)
    }));

  const searchInput = document.getElementById("search");
  const filterButtons = document.querySelectorAll("[data-category]");
  const placesSection = document.getElementById("places");
  const list = document.getElementById("place-list");
  const resultCount = document.getElementById("result-count");
  const emptyState = document.getElementById("empty");
  const mapStage = document.getElementById("map-stage");
  const mapMessage = document.getElementById("map-message");
  const mapCredit = document.getElementById("map-credit");
  const mapEmpty = document.getElementById("map-empty");
  const mapHint = document.getElementById("map-hint");
  const detail = document.getElementById("detail");
  const detailBody = document.getElementById("detail-body");

  let activeCategory = "all";
  let results = places;
  let selectedId = null;
  let openedFrom = null; // 상세를 연 곳: "pin" 또는 "list"

  function normalize(text) {
    return text.normalize("NFC").toLowerCase();
  }

  // 띄어쓰기가 달라도 찾을 수 있도록 공백을 뺀 텍스트에서 각 검색 단어를 찾는다.
  function matchesSearch(place, words) {
    const fields = [place.name, place.address, place.description, CATEGORIES[place.category].label, "모란", "모란역", "성남"];
    const text = fields.map((field) => normalize(field).replace(/\s+/g, "")).join("\n");
    return words.every((word) => text.includes(word));
  }

  function createElement(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text) element.textContent = text;
    return element;
  }

  function createExternalLink(url, text, className) {
    const link = createElement("a", className, text);
    link.href = url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.append(createElement("span", "visually-hidden", " (새 창)"));
    return link;
  }

  function createMapLink(place) {
    const url = `https://map.naver.com/p/search/${encodeURIComponent(place.mapQuery)}`;
    const link = createExternalLink(url, "네이버 지도에서 찾기", "map-link");
    link.prepend(createElement("span", "visually-hidden", `${place.name} `));
    return link;
  }

  function createSourceLine(sources, checkedAt) {
    const line = createElement("p", "source-line", "출처: ");
    sources.forEach((source, index) => {
      if (index > 0) line.append(", ");
      line.append(createExternalLink(source.url, source.name));
    });
    const date = createElement("time", "", checkedAt.replaceAll("-", "."));
    date.dateTime = checkedAt;
    line.append(" · 확인일: ", date);
    return line;
  }

  function createPlaceHeading(place, level) {
    const heading = createElement(level, "place-name", place.name);
    return [createElement("p", "category", CATEGORIES[place.category].label), heading];
  }

  function createAddress(place) {
    const items = [createElement("p", "address", place.address)];
    if (place.addressNote) items.push(createElement("p", "address-note", place.addressNote));
    if (!place.mapPosition) items.push(createElement("p", "location-status", "위치 확인 중"));
    else if (place.mapPosition.approximate) items.push(createElement("p", "location-status", APPROXIMATE));
    return items;
  }

  function createCard(place) {
    const card = createElement("li", "place-card");
    card.dataset.placeId = place.id;
    card.dataset.kind = place.category;

    const open = createElement("button", "detail-open", "상세 보기");
    open.type = "button";
    open.prepend(createElement("span", "visually-hidden", `${place.name} `));
    open.setAttribute("aria-controls", "detail");
    open.addEventListener("click", () => openDetail(place.id, "list"));

    const actions = createElement("div", "actions");
    actions.append(open, createMapLink(place));
    card.append(
      ...createPlaceHeading(place, "h3"),
      createElement("p", "description", place.description),
      ...createAddress(place),
      actions
    );
    return card;
  }

  function createDetailBlock(title, content) {
    const block = createElement("div", "detail-block");
    block.append(createElement("h3", "", title), ...content);
    return block;
  }

  function createRating(rating) {
    if (!rating) return [createElement("p", "unknown", UNKNOWN)];
    const line = createElement("p", "rating");
    line.append(
      createElement("strong", "", rating.value.toFixed(1)),
      ` / ${rating.scale} (${rating.count}명 평가)`
    );
    return [line, createSourceLine([{ name: rating.sourceName, url: rating.sourceUrl }], rating.checkedAt)];
  }

  function createReviewSummary(summary) {
    if (!summary) return [createElement("p", "unknown", UNKNOWN)];
    return [
      createElement("p", "", summary.text),
      createSourceLine([{ name: summary.sourceName, url: summary.sourceUrl }], summary.checkedAt)
    ];
  }

  function renderDetail(place) {
    const extraSources = Array.isArray(place.extraSources)
      ? place.extraSources.filter((source) => source && isText(source.name) && isUrl(source.url))
      : [];
    const heading = createPlaceHeading(place, "h2");
    heading[1].id = "detail-name";
    detail.dataset.kind = place.category;
    const headingBlock = createElement("div", "detail-heading");
    headingBlock.append(...heading);
    detailBody.replaceChildren(
      headingBlock,
      createElement("p", "description", place.description),
      createDetailBlock("평점", createRating(place.rating)),
      createDetailBlock("리뷰 요약", createReviewSummary(place.reviewSummary)),
      createDetailBlock("주소", [
        ...createAddress(place),
        createSourceLine([{ name: place.sourceName, url: place.sourceUrl }, ...extraSources], place.checkedAt)
      ]),
      createMapLink(place)
    );
  }

  function findOpenButton(id) {
    const card = [...list.children].find((item) => item.dataset.placeId === id);
    return card ? card.querySelector(".detail-open") : null;
  }

  function markSelectedCard() {
    [...list.children].forEach((card) => {
      const selected = card.dataset.placeId === selectedId;
      card.classList.toggle("is-selected", selected);
      card.querySelector(".detail-open").setAttribute("aria-expanded", String(selected));
    });
  }

  function setSelected(id) {
    selectedId = id;
    detail.hidden = id === null;
    mapStage.classList.toggle("has-detail", id !== null);
    markSelectedCard();
    moranMap.setSelected(id);
  }

  function openDetail(id, from) {
    const place = places.find((item) => item.id === id);
    if (!place) return;
    openedFrom = from;
    renderDetail(place);
    setSelected(id);
    detail.scrollTop = 0;
    detail.focus({ preventScroll: true });
    // 좁은 화면에서는 상세가 화면 아래에 고정되므로(styles.css) 선택한 핀을 그 위쪽으로 옮긴다.
    if (getComputedStyle(detail).position === "fixed") {
      moranMap.revealPin(id, detail.getBoundingClientRect().top);
    } else {
      detail.scrollIntoView({ block: "nearest" });
    }
  }

  function closeDetail() {
    if (selectedId === null) return;
    const id = selectedId;
    const from = openedFrom;
    setSelected(null);
    // 핀으로 돌아갈 수 없으면 같은 장소의 목록 버튼으로 돌아간다.
    if (from === "pin" && moranMap.focusPin(id)) return;
    (findOpenButton(id) || placesSection).focus();
  }

  function updateMapEmpty() {
    const hasPin = results.some((place) => place.mapPosition);
    mapEmpty.hidden = mapStage.dataset.map !== "ready" || hasPin;
  }

  function render() {
    const words = normalize(searchInput.value).split(/\s+/).filter(Boolean);
    results = places.filter((place) =>
      (activeCategory === "all" || place.category === activeCategory) && matchesSearch(place, words)
    );

    list.replaceChildren(...results.map(createCard));
    list.hidden = results.length === 0;
    emptyState.hidden = results.length > 0;
    const categoryLabel = activeCategory === "all" ? "전체" : CATEGORIES[activeCategory].label;
    const queryLabel = searchInput.value.trim() ? `검색 결과 ${categoryLabel}` : `${categoryLabel} 장소`;
    resultCount.textContent = results.length ? `${queryLabel} ${results.length}곳` : `${queryLabel} 결과 없음`;
    if (places.length === 0) {
      emptyState.querySelector("p").textContent = "장소 데이터를 불러오지 못했습니다. 잠시 후 다시 열어주세요.";
      document.getElementById("reset").hidden = true;
    }

    moranMap.setVisible(results.map((place) => place.id));
    updateMapEmpty();
    if (selectedId !== null && !results.some((place) => place.id === selectedId)) {
      const hadFocus = detail.contains(document.activeElement);
      setSelected(null);
      if (hadFocus) placesSection.focus();
    } else {
      markSelectedCard();
    }
  }

  function selectCategory(category) {
    activeCategory = category;
    filterButtons.forEach((button) => {
      button.setAttribute("aria-pressed", String(button.dataset.category === category));
    });
    render();
  }

  // 출처 없이 지도를 보여주지 않도록 출처 문구가 없는 설정은 쓰지 않는다.
  function getMapImage() {
    const image = window.MORAN_MAP_IMAGE;
    if (!image || !isText(image.src)) return null;
    if (image.width > 0 && image.height > 0 && isText(image.alt) && isText(image.creditText)) return image;
    console.error("지도 이미지 설정에 width, height, alt, creditText가 모두 필요합니다.", image);
    return null;
  }

  function renderMapCredit() {
    if (!mapImage) return;
    mapCredit.append("지도 출처: ", isUrl(mapImage.creditUrl)
      ? createExternalLink(mapImage.creditUrl, mapImage.creditText)
      : mapImage.creditText);
    if (isDate(mapImage.date)) {
      const date = createElement("time", "", mapImage.date.replaceAll("-", "."));
      date.dateTime = mapImage.date;
      mapCredit.append(" · 제작일: ", date);
    }
  }

  const mapImage = getMapImage();
  const moranMap = window.createMoranMap({
    element: document.getElementById("map"),
    image: mapImage,
    places,
    categories: CATEGORIES,
    approximateLabel: APPROXIMATE,
    onSelect: (id) => openDetail(id, "pin"),
    onStateChange: (state) => {
      mapStage.dataset.map = state;
      mapMessage.textContent = MAP_MESSAGES[state];
      mapCredit.hidden = state !== "loading" && state !== "ready";
      updateMapEmpty();
    },
    onOverflowChange: (overflows) => {
      mapHint.hidden = !overflows;
    }
  });

  filterButtons.forEach((button) => {
    button.addEventListener("click", () => selectCategory(button.dataset.category));
  });

  let renderTimer;
  function scheduleRender() {
    clearTimeout(renderTimer);
    renderTimer = setTimeout(render, 200);
  }

  searchInput.addEventListener("input", (event) => {
    if (!event.isComposing) scheduleRender();
  });
  searchInput.addEventListener("compositionend", scheduleRender);

  document.getElementById("reset").addEventListener("click", () => {
    searchInput.value = "";
    selectCategory("all");
    searchInput.focus();
  });

  document.getElementById("detail-close").addEventListener("click", closeDetail);
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || event.isComposing) return;
    // 검색어가 있으면 Esc는 먼저 검색어를 지우는 브라우저 기본 동작에 맡긴다.
    if (event.target === searchInput && searchInput.value) return;
    closeDetail();
  });

  renderMapCredit();
  render();
  moranMap.load();
})();
