(() => {
  "use strict";

  const CATEGORY_LABELS = { cafe: "카페", dinner: "저녁식사", bar: "술집" };

  const requiredFields = ["id", "name", "address", "description", "mapQuery", "sourceName", "sourceUrl", "checkedAt"];
  const places = Array.isArray(window.MORAN_PLACES)
    ? window.MORAN_PLACES.filter((place) => {
        const valid = place && ["cafe", "dinner", "bar"].includes(place.category) &&
          requiredFields.every((field) => typeof place[field] === "string" && place[field].trim());
        if (!valid) console.error("유효하지 않은 장소 데이터를 건너뜁니다.", place);
        return valid;
      })
    : [];
  const searchInput = document.getElementById("search");
  const filterButtons = document.querySelectorAll("[data-category]");
  const list = document.getElementById("place-list");
  const resultCount = document.getElementById("result-count");
  const emptyState = document.getElementById("empty");

  let activeCategory = "all";

  function normalize(text) {
    return text.normalize("NFC").toLowerCase();
  }

  // 띄어쓰기가 달라도 찾을 수 있도록 공백을 뺀 텍스트에서 각 검색 단어를 찾는다.
  function matchesSearch(place, words) {
    const fields = [place.name, place.address, place.description, CATEGORY_LABELS[place.category], "모란", "모란역", "성남"];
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
    const url = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place.mapQuery)}`;
    const link = createExternalLink(url, "Google 지도에서 찾기", "map-link");
    link.prepend(createElement("span", "visually-hidden", `${place.name} `));
    return link;
  }

  function createSourceInfo(place) {
    const info = createElement("div", "source-info");

    const sourceLine = createElement("p", "", "출처: ");
    const extraSources = Array.isArray(place.extraSources)
      ? place.extraSources.filter((source) => source && typeof source.name === "string" && source.name.trim() &&
          typeof source.url === "string" && source.url.trim())
      : [];
    const sources = [{ name: place.sourceName, url: place.sourceUrl }, ...extraSources];
    sources.forEach((source, index) => {
      if (index > 0) sourceLine.append(", ");
      sourceLine.append(createExternalLink(source.url, source.name));
    });

    const dateLine = createElement("p", "", "조사일: ");
    const date = createElement("time", "", place.checkedAt.replaceAll("-", "."));
    date.dateTime = place.checkedAt;
    dateLine.append(date);

    info.append(sourceLine, dateLine);
    return info;
  }

  function createCard(place) {
    const card = createElement("li", "place-card");
    card.id = place.id;
    card.dataset.kind = place.category;
    card.append(
      createElement("p", "category", CATEGORY_LABELS[place.category]),
      createElement("h3", "", place.name),
      createElement("p", "description", place.description),
      createElement("p", "address", place.address)
    );
    if (place.addressNote) {
      card.append(createElement("p", "address-note", place.addressNote));
    }
    card.append(createMapLink(place), createSourceInfo(place));
    return card;
  }

  function render() {
    const words = normalize(searchInput.value).split(/\s+/).filter(Boolean);
    const results = places.filter((place) =>
      (activeCategory === "all" || place.category === activeCategory) && matchesSearch(place, words)
    );

    list.replaceChildren(...results.map(createCard));
    list.hidden = results.length === 0;
    emptyState.hidden = results.length > 0;
    const categoryLabel = activeCategory === "all" ? "전체" : CATEGORY_LABELS[activeCategory];
    const queryLabel = searchInput.value.trim() ? `검색 결과 ${categoryLabel}` : `${categoryLabel} 장소`;
    resultCount.textContent = results.length ? `${queryLabel} ${results.length}곳` : `${queryLabel} 결과 없음`;
    if (places.length === 0) {
      emptyState.querySelector("p").textContent = "장소 데이터를 불러오지 못했습니다. 잠시 후 다시 열어주세요.";
      document.getElementById("reset").hidden = true;
    }
  }

  function selectCategory(category) {
    activeCategory = category;
    filterButtons.forEach((button) => {
      button.setAttribute("aria-pressed", String(button.dataset.category === category));
    });
    render();
  }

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

  render();
})();
