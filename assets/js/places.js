// 장소 데이터. 근거 자료는 RESEARCH.md, 필드 설명은 README.md를 참고하세요.
// 확인하지 않은 주소, 지도 위치, 평점, 리뷰는 추가하지 않습니다. 값이 없으면 null로 둡니다.
window.MORAN_PLACES = [
  {
    id: "cafe-kimo",
    name: "카페 키모",
    category: "cafe",
    address: "경기 성남시 중원구 둔촌대로101번길 6-10, 1층",
    description: "크루아상과 디저트, 음료를 파는 카페로 소개된 곳.",
    mapQuery: "카페 키모 경기 성남시 중원구 둔촌대로101번길 6-10",
    sourceName: "한콕 전국",
    sourceUrl: "https://daejeon.ferrorium.com/p/cafe/1229048406",
    extraSources: [
      { name: "LazyScheme Local", url: "https://local.lazyscheme.com/places/lsgw9599bhqqbwwl3s/" }
    ],
    checkedAt: "2026-12-27",
    mapPosition: null,
    rating: null,
    reviewSummary: null
  },
  {
    id: "tomntoms-moran",
    name: "탐앤탐스 모란점",
    category: "cafe",
    address: "경기 성남시 중원구 성남대로 1146, 구정빌딩 2층",
    description: "커피와 프레즐을 파는 카페. 좌석이 넓다고 소개된 곳.",
    mapQuery: "탐앤탐스 모란점 경기 성남시 중원구 성남대로 1146",
    sourceName: "다이닝코드",
    sourceUrl: "https://www.diningcode.com/profile.php?rid=yv16wHbcx0zl",
    checkedAt: "2026-12-27",
    mapPosition: null,
    rating: null,
    reviewSummary: {
      text: "2층 매장이 넓고 콘센트가 있어 늦은 시간까지 머물기 좋다는 언급이 많습니다. 입구를 찾기 어렵다는 후기와 실내 흡연실 냄새가 아쉽다는 후기도 있습니다.",
      sourceName: "다이닝코드에 실린 블로그 후기",
      sourceUrl: "https://www.diningcode.com/profile.php?rid=yv16wHbcx0zl",
      checkedAt: "2026-12-28"
    }
  },
  {
    id: "deunggalbi-darin-moran",
    name: "등갈비달인 모란본점",
    category: "dinner",
    address: "경기 성남시 중원구 제일로35번길 52, 1층",
    description: "등갈비 전문점으로 소개된 곳.",
    mapQuery: "등갈비달인 모란본점 경기 성남시 중원구 제일로35번길 52",
    sourceName: "다이닝코드",
    sourceUrl: "https://www.diningcode.com/profile.php?rid=Td3zRZZ1ODQt",
    checkedAt: "2026-12-28",
    mapPosition: { x: 63.99, y: 29.12, approximate: true },
    rating: {
      value: 3.8,
      scale: 5,
      count: 6,
      sourceName: "식신",
      sourceUrl: "https://www.siksinhot.com/P/371482",
      checkedAt: "2026-12-28"
    },
    reviewSummary: null
  },
  {
    id: "yeokjeon-gukbap-moran",
    name: "역전국밥 모란점",
    category: "dinner",
    address: "경기 성남시 중원구 광명로 18, 1층",
    description: "국밥 식사 후보로 소개된 곳.",
    mapQuery: "역전국밥 모란점 경기 성남시 중원구 광명로 18",
    sourceName: "다이닝코드",
    sourceUrl: "https://www.diningcode.com/profile.php?rid=ZTEI1LpWN7aK",
    checkedAt: "2026-12-28",
    mapPosition: { x: 59.05, y: 18.65 },
    rating: null,
    reviewSummary: null
  },
  {
    id: "tobu",
    name: "토부",
    category: "bar",
    address: "경기 성남시 중원구 성남대로1130번길 7",
    description: "숙성회 등의 메뉴가 소개된 이자카야.",
    mapQuery: "토부 경기 성남시 중원구 성남대로1130번길 7",
    sourceName: "다이닝코드",
    sourceUrl: "https://www.diningcode.com/profile.php?rid=EY2FPjaz77h6",
    checkedAt: "2026-12-27",
    mapPosition: null,
    rating: {
      value: 5.0,
      scale: 5,
      count: 2,
      sourceName: "다이닝코드",
      sourceUrl: "https://www.diningcode.com/profile.php?rid=EY2FPjaz77h6",
      checkedAt: "2026-12-28"
    },
    reviewSummary: {
      text: "연어회와 타다끼, 크림타코야끼의 만족도가 높습니다. 매장이 작아 자리가 없을 수 있다는 후기가 있습니다.",
      sourceName: "다이닝코드 리뷰와 블로그 후기",
      sourceUrl: "https://www.diningcode.com/profile.php?rid=EY2FPjaz77h6",
      checkedAt: "2026-12-28"
    }
  },
  {
    id: "yeonbam",
    name: "연밤",
    category: "bar",
    address: "경기 성남시 중원구 광명로 12, 1층",
    description: "안주와 술을 즐기는 이자카야로 소개된 곳.",
    mapQuery: "연밤 경기 성남시 중원구 광명로 12",
    sourceName: "다이닝코드",
    sourceUrl: "https://www.diningcode.com/profile.php?rid=3nGfN97N0Lyu",
    checkedAt: "2026-12-28",
    mapPosition: { x: 53.36, y: 21.57 },
    rating: null,
    reviewSummary: null
  }
];
