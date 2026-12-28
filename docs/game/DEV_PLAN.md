# 모란 한입 산책 — 개발안

기준: [PROPOSAL.md](PROPOSAL.md)

## 기술

- 빌드 도구 없는 정적 페이지. JavaScript ES 모듈.
- 3D는 Three.js 0.188.0을 `assets/vendor/three/`에 넣어 쓴다(`three.module.min.js`, `three.core.js`, `LICENSE`). CDN을 쓰지 않는다. 파일은 2026-12-28 사용자 승인 후 조율 담당이 넣었다.
- 모델, 텍스처, 소리 파일을 받지 않는다. 캐릭터와 건물은 코드의 기본 도형으로 만든다.
- 외부 요청과 API 키가 없다. 저장은 `localStorage`만 쓴다.

## 파일

```text
walk.html
assets/css/walk.css
assets/data/moran-world.json     # 도로, 건물, 물길, 공터, 역 출구
assets/js/walk/logic.js          # 좌표 변환, 충돌, 근접 판정 (DOM 없음, 테스트 대상)
assets/js/walk/world.js          # JSON으로 3D 장면 만들기
assets/js/walk/player.js         # 캐릭터, 이동, 카메라
assets/js/walk/input.js          # 키보드, 드래그, 조이스틱
assets/js/walk/ui.js             # 시작 화면, 둘러보기, 도장, 미니맵
assets/js/walk/main.js
assets/vendor/three/
tools/build_world.py             # OSM JSON → moran-world.json
tests/walk-logic.test.mjs
```

가게 정보는 `assets/js/places.js`를 그대로 읽는다. 같은 정보를 두 곳에 적지 않는다.

## 좌표

- 범위는 2D 지도와 같다: 위도 37.4274~37.4344, 경도 127.1243~127.1360 (약 1034m x 777m).
- 원점은 범위의 중앙, 1단위 = 1m, x는 동쪽, z는 남쪽.
- 가게 위치: `x = (mapPosition.x / 100 - 0.5) * 1034`, `z = (mapPosition.y / 100 - 0.5) * 777`.
- 간판과 출입 지점은 그 위치에서 가장 가까운 도로변에 둔다. `mapPosition`이 `null`이면 만들지 않는다.
- 미니맵은 `assets/img/moran-map.svg`를 그대로 쓰고 같은 식으로 내 위치를 찍는다.

## 세계 만들기

- `tools/build_world.py`는 Overpass API에서 받은 JSON 파일 경로를 인자로 받는다. 사용한 질의를 파일 안에 적는다.
- 건물 외곽선은 그대로 돌출시킨다. 높이는 `building:levels`가 있으면 쓰고, 없으면 id로 정한 고정 난수(2~5층)다.
- 비어 있는 블록의 도로변에는 배경 건물을 생성한다. `filler: true`로 표시하고 다른 색으로 그린다. 도로, 실제 건물, 공터, 물길과 겹치지 않고, 가게 출입 지점을 막지 않는다.
- 같은 입력이면 같은 결과가 나와야 한다.
- 화면에 "© OpenStreetMap contributors"를 항상 표시한다.

## 이동과 카메라

- 걷기 5m/s, 달리기 9m/s. 프레임 속도와 무관하게 움직인다.
- 충돌은 원(반지름 0.4m)과 건물 다각형. 벽을 따라 미끄러진다. 범위 밖으로 나가지 않는다. 격자 색인으로 주변 건물만 검사한다.
- 3인칭 추적 카메라. 건물에 가리면 가까이 당기거나 위로 올린다.
- `prefers-reduced-motion`이면 카메라 흔들림과 장식용 전환 애니메이션을 끈다. 벽을 피해 카메라를 당기는 움직임은 유지한다. 끄면 화면이 한 번에 튀어 더 불편하다.
- 탭이 가려지면 루프를 멈춘다.

## 성능 목표

- 건물과 도로는 재질별로 합쳐 그린다. 그리기 호출 100 이하.
- 첫 화면까지 내려받는 양 2MB 이하.
- PC에서 60fps, 휴대전화에서 30fps를 목표로 한다. 실제 기기에서 재지 못하면 "확인 못 함"으로 보고한다.

## 접근성

- 시작 화면, 둘러보기 패널, 가게 목록, 바로 이동은 키보드로 쓸 수 있다.
- 패널이 열리면 포커스를 옮기고 닫으면 돌려준다. 열려 있는 동안 캐릭터는 멈춘다.
- WebGL 실패, 데이터 로드 실패 때는 안내와 `index.html` 링크를 보여준다.

## 단계

| 단계 | 내용 | 끝났다는 근거 |
| --- | --- | --- |
| M0 데이터와 로직 | build_world.py, moran-world.json, logic.js, 테스트. Three.js 불필요 | `node --test` 통과, 같은 입력에서 같은 JSON |
| M1 걷기 | 장면, 캐릭터, 이동, 카메라, 충돌 | 브라우저에서 출구에서 세 가게까지 걸어감, 콘솔 오류 없음 |
| 검수 A | M0, M1 | 검수 보고, 중요 이상 수정 |
| M2 가게 체험 | 간판, 둘러보기, 도장, 미니맵, 바로 이동 | 핀 화면과 같은 정보가 보임 |
| M3 마무리 | 조이스틱, 로딩·실패 화면, `index.html` 링크, `pages.yml`에 walk.html 추가, README | 390px 폭 확인, `/moran-food-map/` 경로 동작 |
| 검수 B | M2, M3 | 검수 보고, 중요 이상 수정 |

커밋, 푸시, PR, 배포는 사용자 요청이 있을 때 조율 담당이 한다.
