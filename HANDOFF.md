# 웹 실습자료 개편 — 작업 인계

갱신: 2026-12-14 (KST)

## 재개 방법
- 저장소: residualk/microeco; 작업 브랜치: `ui-compact-pilot`. 게시용 main은 최종 검수 및 승인 전 변경하지 않는다.
- 마지막 확인 코드 커밋: `6df24da6262ee0c50ca43eeeecfa62e4f529d471`; 게시본 기준: `7553935cb9be6955507ff1a918ca9971d26496f5`.
- [최신 확인된 자동 검수](https://github.com/residualk/microeco/actions/runs/49226489681) (성공). 이후 브랜치 HEAD 및 Actions를 대조한다.
- 관련 기준: [DESIGN-GUIDE](templates/DESIGN-GUIDE.md), 공통 CSS/JS, [검수 스크립트](qa/verify_ui.py).

## 완료 및 측정 결과
13개+템플릿, 56건 통과. 760px iframe: 11개 748px, 곡면 2개 752px, 템플릿 887px.

PC 1366×768, 1440×900: 자동 검수 허용오차 3px 기준 높이 초과 없음. 기본 검사는 오류·조작판·토글·iframe 높이 메시지 등에 한정된다. 실제 가독성·내용 복원·수학적 정확성은 아직 확인되지 않았다. 높이는 마지막 알림값이며 내부 잘림 여부를 보증하지 않는다.

## 설계 원칙
- PC 기본 화면은 한 화면 중심; iframe 760px에서는 850px 이하를 잠정 목표로 하되 그래프·조작·학습 내용 우선.
- 긴 이론·수학적 풀이를 삭제하지 말고 상세 보기에서 복원한다. 모바일 세로 배치 및 iframe postMessage 높이 자동 조절 보존.
- 기존 계산 모형, 수식, 변수, 이벤트, URL 호환성 보존. PC·모바일 회귀 오류 확인.
- 작업 브랜치에서 수정하고 커밋별 검수 결과 확인. 최종 게시 전 main 병합 금지.

## 다음 작업
1. 템플릿 iframe 검토; 13개 자료의 상세보기·시각·수치 검사.
2. 자동 검수 보강: 실제 상세 콘텐츠 복원, iframe 높이 증가·복귀, 가로/세로 잘림, 실제 조작 결과, 모바일.
3. PC·iframe·모바일 스크린샷 가독성 및 수식·그래프·계산 정밀 검수.
4. 템플릿·디자인 기준서 확정; 검수 결과·미해결 사항을 이 문서에 갱신.
5. 사용자 승인 후 main 병합 및 GitHub Pages·티스토리 실제 연동 확인.

## 공동 프로젝트
- https://github.com/residualk/microeco/tree/ui-compact-pilot
- https://github.com/residualk/ecodpa/tree/ui-compact-pilot
- 두 과목 총 23개 자료, 템플릿 2개, 기본 검사 100건 통과. 정밀 검수 미완료.

## 2026-12-14 최신 재개 지점
- UI 최종 기본 검수 커밋: `5bf1fe3f1e508bd5d66ac9b52acf6508f07d7f6d`; [Actions 성공](https://github.com/residualk/microeco/actions/runs/49228386272). 13개 748~752px, 템플릿 887→693px, 56건 통과. PC 높이 허용오차 3px 초과 없음. 두 과목 총 23개 및 템플릿 2개가 iframe 850px 잠정 기준 충족.
- 보강 QA 커밋: `5091273e0994d1dc6e6c909d038c1fadbdb280e8`; [실행 기록](https://github.com/residualk/microeco/actions/runs/49228668858). 조회 시 실행 중. 1366px PC·390px 모바일·760px iframe에서 compact/detail 왕복, 표시 텍스트·조작 개수, 그래프 크기, 숨김/스크롤 넘침, 높이 메시지와 스크린샷 추가. 진단 경고는 실제 결함 판정과 구별한다.
- 다음 작업: 보강 QA 결과의 REVIEW_FLAGS 확인, 시각적 가독성 및 콘텐츠 복원 검증, 모형별 수치·조작 검사. main 병합은 사용자 승인 후.

## 가독성 2차 개선 재개 지점
- 경제 전체의 효율성 및 단기비용곡선 수정 후 Actions 49231332361 성공.
- 확장경로 3종 상세 보기 강제 축소 제거 및 반응형 CSS 적용: a592ff9, 66fa011, ad1fed5. 최신 Actions 49231777629 조회 시 실행 중.
- 850px는 권장 기준이며 핵심 그래프 전체 표시와 수식 가독성을 우선한다.
- 다음: 최신 Actions 및 스크린샷 확인, 모바일 경고 검토, 모형별 독립 수치 검증. main 병합 전 사용자 승인.
