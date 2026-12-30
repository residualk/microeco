# microeco
미시경제학 시각화 템플릿

## 생산요소 선택

[비용최소화와 생산요소 선택](cost-minimization.html) · [조작 매뉴얼](guides/cost-minimization-guide.pdf) · [인쇄용 HTML](guides/cost-minimization-guide.html)

[생산곡면](production-surface.html)에서 도출한 Q = 4√(LK)를 사용한다. [효용극대화](utility-maximization.html)와 대응하는 7개 탭에서 다섯 생산기술을 비교한다. ④ 최대 생산량을 ⑤ 목표 생산량으로 넘겨 최소비용을 찾거나, ⑤ 기본 사례에서 등비용선 이동과 등량곡선 위 조합 선택을 실험한다. 공통 UI를 내장한 독립 HTML이며 다음 주제는 [확장경로](expansion-path-cobb-douglas.html)이다.

## 단기 생산과 공급

- [단기 생산함수와 비용곡선](short-run-cost.html) · 노동투입량에서 평균·한계비용까지 다섯 단계로 확인한다. 기존 비용식 실험도 포함한다.
- [완전경쟁기업의 이윤극대화와 단기공급곡선](competitive-firm.html) · 임금 10, 고정비용 100에서 가격별 최적 생산량을 기록한다. ①~③ 직접 탐색에서 선택량과 최적량을 비교한다. ③ 선택량과 ④ 최적량에서 생산자잉여와 이윤·손실 음영을 독립적으로 켜고 끈다. [조작 매뉴얼](guides/competitive-firm-guide.pdf) · 단기 생산과 같은 F2 보정 8을 내장한 독립 HTML이다.

## 소비자 선택

- [효용극대화와 소비자의 선택](utility-maximization.html) · 여섯 효용함수의 특성 비교, 예산집합, MRS와 상대가격, 직접 탐색과 코너해를 다루는 독립 HTML이다. [조작 매뉴얼](guides/utility-maximization-guide.pdf)

- [소득소비곡선과 엥겔곡선의 도출](engel-curve.html) · 소득별 최적점에서 두 엥겔곡선을 도출하고 네 가지 선호 모형을 비교한다.
  - [조작 매뉴얼(PDF · 2쪽)](guides/engel-curve-guide.pdf) · [인쇄용 HTML](guides/engel-curve-guide.html) · 강의 사례 재현과 자유 탐색 안내.
- [가격소비곡선과 수요곡선의 도출](price-consumption.html) · 세 효용함수와 가격별 최적 소비량 비교. 공통 UI를 내장한 독립 HTML이다.

- [보상변화와 대등변화](cv-ev.html) · 가격이 변할 때 두 기준 가격에서 후생 변화를 화폐 단위로 비교한다. 대등변화(EV)는 등가변화라고도 한다. CV·EV에서 선택적으로 소득을 직접 조정해 목표 효용을 찾는다. 공통 UI를 내장한 독립 HTML이다.

## Interactive Lab 제작 및 게시

- **[신규 시뮬레이터 개발 절차서 v1.1](NEW-LAB-WORKFLOW.md)** — 신규 개발 착수 시 우선 참조

- [제작·검수 표준 v1.3](templates/DESIGN-GUIDE.md)
- [신규 시뮬레이터 템플릿](templates/microeco-template.html)
- [티스토리 게시물 제작기](templates/tistory-posts.html)
- [티스토리 게시물 HTML 예제](templates/tistory-post-example.html)
- [조작 매뉴얼 작성 기준 v1.0](guides/OPERATION-GUIDE-STANDARD.md)
- [현재 작업 및 인계](HANDOFF.md)
- [자동 검사 결과](https://github.com/residualk/microeco/actions)

## 학생용 조작 매뉴얼

[전체 조작 매뉴얼 목록](guides/OPERATION-GUIDES.md) · 19개 간단 매뉴얼(PDF 1~2쪽)과 기존 상세 설명서 1개. 강의 사례 재현, 조건 변경, 자유 탐색을 돕는다. 티스토리 게시물 제작기에서 해당 주제의 PDF와 버튼 안내가 함께 삽입된다.

### 티스토리 게시 방법

1. 게시물 제작기에서 주제를 선택하여 HTML을 복사·저장하거나, 예제 HTML을 복사하고 핵심 질문, 시작 조건, 조작 방법과 확인 결과, 추가 실험·자유 탐색을 실제 주제에 맞게 수정한다.
2. 제작기가 생성한 iframe과 새 창 링크는 기존 공개 URL을 사용한다. 예제 HTML을 수정하는 경우에만 해당 주제의 실제 공개 URL로 교체한다.
3. 티스토리 HTML 모드에 삽입한다. 공통 높이 조절 스크립트는 게시물당 한 번 사용한다.
4. 미리보기 및 실제 게시 화면에서 PC·모바일, 상세 보기, 높이 변경을 확인한다. 스크립트가 제거되면 스킨의 허용된 스크립트 위치 또는 고정 높이와 새 창 링크를 이용한다.

공통 메뉴 설명은 짧게 유지하고, 각 주제의 조작 변수와 관찰 결과를 구체적으로 연결한다. 기술 표준 v1.1을 유지하고 게시물의 교육적 활용 표준 v1.2를 적용한다. 향후 신규 개발은 절차서에 따라 별도 작업 브랜치에서 진행하고 사용자 승인 후 main에 병합한다.

## 보험계약의 탐색과 선택

[학생 실습](insurance-contract-exploration.html) · [조작 매뉴얼](guides/insurance-contract-exploration-guide.pdf) · [인쇄용 HTML](guides/insurance-contract-exploration-guide.html). 단일 위험유형에서 역수 효용(기본)과 제곱근 효용의 최적 보험금을 비교하고, 계약 A와 무보험 B의 확실성등가 및 회사 기대이윤으로 양측의 수용 조건을 탐색한다. 소득 평면이 기본이며 CE 그래프를 선택할 수 있다. 정답과 그래프 보조선은 선택 사항이다. 종합 강의와의 연결은 목차와 티스토리 안내에서 제공한다.

## 보험시장의 경제학 · A-3

[독립 HTML](insurance-market.html)은 별도 빌드 없이 실행한다. 기대효용 → 상태별 소득 → 최적 보험계약 → 위험분산 → 통합계약 → 분리계약 → 사회보험 → 상품개발 → 도덕적 해이로 구성한다. 기본 사례는 √y, 소득 6,400, 손실 6,000만 원이다. 유형별 확률 30%·70%와 인구 비중을 연결한다. 탭 초기화 시 해당 탭에서 쓰는 공통값도 복원한다. 기존 8개 모듈·49개 사례는 [기존 강의](insurance-market.html#legacy)에서 사용할 수 있다. 기존 모듈별 해시 주소도 유지한다.

[보험시장 실습 설명서 PDF · 12쪽](guides/insurance-market-guide.pdf)에서 탭별 이론과 조작 순서를 확인한다. 02의 무차별곡선은 4쪽, 07의 후생 비교는 10쪽으로 자동 연결한다. PDF 뷰어가 페이지 지정을 지원하지 않으면 버튼의 쪽 번호로 이동한다. 오프라인에서는 HTML과 같은 폴더에 guides 하위 폴더를 함께 둔다.
