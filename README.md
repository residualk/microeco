# microeco
미시경제학 시각화 템플릿

## 단기 생산과 공급

- [단기 생산함수와 비용곡선](short-run-cost.html) · 노동투입량에서 평균·한계비용까지 다섯 단계로 확인한다. 기존 비용식 실험도 포함한다.
- [완전경쟁기업의 이윤극대화와 단기공급곡선](competitive-firm.html) · 임금 10, 고정비용 100에서 가격별 최적 생산량을 기록한다. 단기 생산과 같은 F2 보정 8을 내장한 독립 HTML이다.

## 소비자 선택

- [소득소비곡선과 엥겔곡선의 도출](engel-curve.html) · 소득별 최적점에서 두 엥겔곡선을 도출하고 네 가지 선호 모형을 비교한다.
- [가격소비곡선과 수요곡선의 도출](price-consumption.html) · 세 효용함수와 가격별 최적 소비량 비교. 공통 UI를 내장한 독립 HTML이다.

- [보상변화와 등가변화](cv-ev.html) · 가격이 변할 때 두 기준 가격에서 후생 변화를 화폐 단위로 비교한다. 공통 UI를 내장한 독립 HTML이다.

## Interactive Lab 제작 및 게시

- **[신규 시뮬레이터 개발 절차서 v1.1](NEW-LAB-WORKFLOW.md)** — 신규 개발 착수 시 우선 참조

- [제작·검수 표준 v1.3](templates/DESIGN-GUIDE.md)
- [신규 시뮬레이터 템플릿](templates/microeco-template.html)
- [티스토리 게시물 제작기](templates/tistory-posts.html)
- [티스토리 게시물 HTML 예제](templates/tistory-post-example.html)
- [현재 작업 및 인계](HANDOFF.md)
- [자동 검사 결과](https://github.com/residualk/microeco/actions)

### 티스토리 게시 방법

1. 게시물 제작기에서 주제를 선택하여 HTML을 복사·저장하거나, 예제 HTML을 복사하고 핵심 질문, 시작 조건, 예측·조작·관찰, 접힌 결과 및 해석, 학생 자율 실험, 다음 질문을 실제 주제에 맞게 수정한다.
2. 제작기가 생성한 iframe과 새 창 링크는 기존 공개 URL을 사용한다. 예제 HTML을 수정하는 경우에만 해당 주제의 실제 공개 URL로 교체한다.
3. 티스토리 HTML 모드에 삽입한다. 공통 높이 조절 스크립트는 게시물당 한 번 사용한다.
4. 미리보기 및 실제 게시 화면에서 PC·모바일, 상세 보기, 높이 변경을 확인한다. 스크립트가 제거되면 스킨의 허용된 스크립트 위치 또는 고정 높이와 새 창 링크를 이용한다.

공통 메뉴 설명은 짧게 유지하고, 각 주제의 조작 변수와 관찰 결과를 구체적으로 연결한다. 기술 표준 v1.1을 유지하고 게시물의 교육적 활용 표준 v1.2를 적용한다. 향후 신규 개발은 절차서에 따라 별도 작업 브랜치에서 진행하고 사용자 승인 후 main에 병합한다.

## 보험시장의 경제학 · A-3

[독립 HTML](insurance-market.html)은 별도 빌드 없이 실행한다. 기대효용 → 상태별 소득 → 최적 보험계약 → 위험분산 → 통합계약 → 분리계약 → 사회보험 → 상품개발 → 도덕적 해이로 구성한다. 기본 사례는 √y, 소득 6,400, 손실 6,000만 원이다. 유형별 확률 30%·70%와 인구 비중을 연결한다. 탭 초기화 시 해당 탭에서 쓰는 공통값도 복원한다. 기존 8개 모듈·49개 사례는 [기존 강의](insurance-market.html#legacy)에서 사용할 수 있다. 기존 모듈별 해시 주소도 유지한다.

[보험시장 실습 설명서 PDF · 12쪽](guides/insurance-market-guide.pdf)에서 탭별 이론과 조작 순서를 확인한다. 02의 무차별곡선은 4쪽, 07의 후생 비교는 10쪽으로 자동 연결한다. PDF 뷰어가 페이지 지정을 지원하지 않으면 버튼의 쪽 번호로 이동한다. 오프라인에서는 HTML과 같은 폴더에 guides 하위 폴더를 함께 둔다.


## 엥겔곡선 통합형 워크북 · 가상 과제 DEMO-ENGEL

[두 과목 공통 워크북 표준 v2.1](workbooks/WORKBOOK-STANDARD.md)을 반영한 시범판 v2.1.0이다. PR #23의 B안 및 가로축 소득, 세로축 소비량을 기준으로 한다. 이전 v2.0.0 JSON은 새 모형과 기준값이 달라 별도로 보관한다. 제출 형식 2.0과 참여 판정은 유지한다.

[학생 HTML](workbooks/engel-curve-workbook.html)과 [인쇄용 PDF](workbooks/engel-curve-workbook.pdf)를 사용한다. HTML은 내려받아 브라우저에서 연다. 실험 링크는 인터넷 연결이 필요하다. 브라우저 임시 저장은 같은 기기·브라우저·주소에서만 사용하고, 기기를 바꿀 때는 가명 코드로 JSON을 저장해 불러온다. 학생이 LMS에 따로 업로드한다. 실제 수업용 과제 설정과 LMS 연동은 미확정이다.

검수는 qa/engel-workbook에서 Python 3 + jsonschema 4로 `python check_activity.py`를 실행한다. Node + Playwright Chromium으로 `node test.cjs`를 실행하면 임시 폴더에 HTML을 인쇄한 a.pdf와 두 가상 제출 파일이 생성된다. Chrome 설치 환경에서는 CHROME=1을 지정할 수 있다. PDF는 빈 워크북에서 생성해 5쪽을 확인한다.
