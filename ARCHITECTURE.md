# 프로젝트 구조와 설계

## 파일 배치

```text
.
├── index.html                    # 페이지 골격, 제목과 접근성 랜드마크
├── assets/
│   ├── css/styles.css             # 반응형 레이아웃, 색상, 카드와 필터
│   ├── js/places.js               # 장소 데이터와 출처
│   └── js/app.js                  # 검색, 카테고리 필터, 카드 렌더링
├── .github/workflows/pages.yml    # Pages 정적 파일 배포
├── README.md                      # 실행, 편집, 배포 안내
├── PROJECT_BRIEF.md               # 제품 범위와 완료 조건
├── RESEARCH.md                    # 장소 후보와 자료 링크
└── ARCHITECTURE.md                # 이 문서
```

## 사용자 흐름

1. 첫 화면에서 카페·저녁식사·술집 중 하나를 선택한다.
2. 선택 카테고리에 맞는 카드가 갱신된다.
3. 검색어를 입력하면 장소명, 주소, 소개를 함께 검색한다.
4. 카드의 지도 버튼은 장소명과 확인된 주소로 Google Maps 검색을 연다.
5. 출처 링크로 원자료를 확인한다.

## 데이터 규칙

장소마다 `id`, `name`, `category`, `address`, `description`, `mapQuery`, `sourceUrl`, `checkedAt`을 갖는다. 지도 핀에 쓸 검증 좌표를 확보할 때만 `coordinates: { lat, lng }`를 추가한다. 좌표가 없는 장소는 검색 링크를 제공하고 지도 위에 임의의 위치를 표시하지 않는다.

카테고리 값은 `cafe`, `dinner`, `bar` 세 가지로 제한한다. 주소가 일부만 확인된 후보는 앱에서 위치 부정확 가능성을 명확히 표시하거나, 추가 검증 전까지 목록에서 보류한다.

## UI 원칙

- 기본 좁은 화면에서 카드가 한 열로 쌓이고 넓은 화면에서 그리드로 바뀐다.
- 필터는 버튼 요소로 구현하고 선택 상태를 `aria-pressed`로 전달한다.
- 검색 입력에 label을 붙이고, 결과 없음 상태와 결과 수를 표시한다.
- 지도·출처 링크가 새 창을 열면 `rel="noopener noreferrer"`를 지정한다.
- 외부 지도 타일을 쓸 경우 타일 제공자의 정책과 `© OpenStreetMap contributors` 표기를 준수한다.

## GitHub Pages

저장소의 Actions 배포 권한을 Pages로 지정하고 workflow가 `main` 브랜치의 정적 파일을 GitHub Pages artifact로 게시하도록 한다. 프로젝트 페이지 경로(`/repository-name/`)에서도 CSS·JS 링크가 깨지지 않도록 상대 경로를 사용한다.
