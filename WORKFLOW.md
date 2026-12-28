# Claude Code 작업 순서

각 역할은 Orca의 별도 터미널 세션에서 `claude --model claude-opus-5-6 --effort high`로 실행한다. 같은 작업 디렉터리에서 여러 세션이 동시에 파일을 수정하지 않는다.

## 역할

1. **개발** — `PROJECT_BRIEF.md`, `RESEARCH.md`, `ARCHITECTURE.md`를 읽고 정적 페이지, 데이터, 접근성, README, Pages workflow를 구현한다.
2. **검수** — 구현을 읽기 전용으로 검토한다. 기능, 접근성, 링크, 주소/출처, Pages 경로, 워크플로 설정에 대한 발견을 심각도와 파일/행으로 보고한다.
3. **PR·배포** — 검수 후 기능 브랜치를 push하고 PR을 연다. 변경을 `main`에 반영한 뒤 Actions와 Pages 주소를 확인한다.

## 저장소와 브랜치

- 저장소: [ParkJooHyeong/moran-food-map](https://github.com/ParkJooHyeong/moran-food-map)
- `main`에는 배포된 사이트(PR #1)와 보안 안내(PR #2)가 있다.
- 네이버 지도 버전은 최신 `main`에서 만든 `feat/naver-map`에서 작업한다.
- 검수 결과를 반영한 뒤 사이트와 문서를 커밋해 PR을 만든다.
- Pages 배포 workflow는 `main`에 push될 때 실행된다. 저장소 Settings → Pages에서 Source를 **GitHub Actions**로 지정해야 한다.

## 배포 확인

배포 주소는 `https://parkjoohyeong.github.io/moran-food-map/`이다. Actions의 Pages 배포 작업이 성공한 다음 공개 페이지에서 레이아웃, 검색, 카테고리, 출처와 지도 링크를 확인한다.

## 정보 검증 범위

목록은 공개 웹 자료로 모은 후보이며, 매장이나 공식 지도에서 현재 영업 여부를 전부 확인한 자료가 아니다. 주소와 영업 상태는 바뀔 수 있다. 출처 링크가 브라우저에서 열리지 않거나 서로 맞지 않으면 해당 장소를 공개 목록에 넣기 전에 확인한다. 확인하지 않은 좌표, 영업시간, 가격, 평점, 도보 거리를 추가하지 않는다. 평점은 평가 인원, 출처, 확인일을 함께 기록한다.
