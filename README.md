# 모란 한입 지도

성남 모란역 주변 카페, 저녁식사, 술집을 분류하고 검색하는 한국어 정적 웹사이트입니다. HTML, CSS, JavaScript만 사용하며 빌드 과정과 API 키가 없습니다.

- 전체·카페·저녁식사·술집 필터
- 이름, 주소, 소개, 카테고리명 검색
- 장소명과 주소로 여는 Google 지도 검색 링크
- 장소별 출처와 조사일 표시

## 준비 중인 변경

`feat/naver-map` 브랜치에서 네이버 지도를 첫 화면에 두고, 가게 핀을 누르면 평점과 리뷰 요약을 보여주는 버전을 준비하고 있습니다. 아직 구현 전이며, 이 문서의 나머지 내용은 현재 배포된 버전을 설명합니다. 계획은 [PROJECT_BRIEF.md](PROJECT_BRIEF.md)와 [ARCHITECTURE.md](ARCHITECTURE.md)에 있습니다.

## 로컬에서 실행

Python 3가 있다면 프로젝트 폴더에서 다음을 실행합니다.

```bash
python3 -m http.server 8000
```

브라우저에서 <http://localhost:8000>을 엽니다. 서버는 `Ctrl+C`로 종료합니다.

## 장소 편집

`assets/js/places.js`의 목록을 수정합니다. 배열 순서가 화면 표시 순서입니다.

| 필드 | 필수 | 설명 |
| --- | --- | --- |
| `id` | 예 | 겹치지 않는 영문 식별자 |
| `name` | 예 | 장소명 |
| `category` | 예 | `cafe`, `dinner`, `bar` 중 하나 |
| `address` | 예 | 자료에서 확인한 주소 |
| `addressNote` | 아니요 | 주소를 더 확인해야 할 때 보여줄 안내 |
| `description` | 예 | 자료에 근거한 짧은 소개 |
| `mapQuery` | 예 | Google 지도 검색어. 장소명과 주소를 넣습니다. |
| `sourceName`, `sourceUrl` | 예 | 대표 출처의 이름과 링크 |
| `extraSources` | 아니요 | 추가 출처. `{ name, url }` 배열 |
| `checkedAt` | 예 | 조사일. `YYYY-MM-DD` 형식 |

편집할 때 지킬 점:

- 확인하지 않은 주소나 좌표는 넣지 않습니다. 현재 앱에는 지도 핀 기능이 없습니다.
- 가격과 영업시간은 싣지 않습니다. 현재 버전에는 평점 필드도 없습니다. 새 버전에서는 평가 인원, 출처, 확인일을 모두 확인한 평점만 싣습니다.
- 자료를 다시 확인했다면 `checkedAt`도 바꾸고, 근거를 `RESEARCH.md`에 남깁니다.

## GitHub Pages 배포

`.github/workflows/pages.yml`은 `main` 브랜치에 push하면 `index.html`과 `assets/`만 게시합니다. 기획·조사 문서는 사이트에 포함되지 않지만, 저장소가 공개라면 저장소에서는 볼 수 있습니다.

1. 이 폴더의 파일이 최상위에 오도록 GitHub 저장소를 준비합니다. 무료 요금제에서는 공개 저장소여야 Pages를 쓸 수 있습니다.
2. 저장소의 **Settings → Pages → Build and deployment → Source**에서 **GitHub Actions**를 선택합니다.
3. 검수를 마친 변경을 `main`에 반영합니다. **Actions** 탭에서 **GitHub Pages 배포**를 직접 실행할 수도 있습니다.
4. 실행이 끝나면 `deploy` 작업에 표시된 주소를 엽니다. 프로젝트 저장소의 기본 주소는 `https://<사용자명>.github.io/<저장소명>/`입니다.
5. 공개 주소에서 스타일, 장소 목록, 필터, 검색, 지도·출처 링크를 확인합니다.

2번 설정 전에 workflow가 실행됐다면 `Pages 설정 확인` 단계에서 실패할 수 있습니다. 설정을 바꾼 뒤 다시 실행하세요.

## 자료의 한계

장소 목록은 공개 웹 자료로 정리한 후보이며, 방문 검증이나 매장 공식 확인을 거치지 않았습니다. 주소와 영업 상태는 바뀔 수 있습니다. 조사 근거는 [RESEARCH.md](RESEARCH.md)에 있습니다.
