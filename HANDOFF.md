# 현재 상태 — 2026-12-15 (KST)

- 표준화 v1.1 사용자 승인 후 main 병합 및 [Pages 배포 성공](https://github.com/residualk/microeco/actions/runs/49280501450) 확인. 기능 배포 커밋: `9b184267acae624ff363ac11d2745ae774e85189`.
- 두 과목 자동 검수 431건 통과, 높이 예외 14건 확정, 보험시장 원본 유지. 실제 공개 URL 및 티스토리 실사용은 별도 확인 필요.
- [신규 시뮬레이터 개발 절차서 v1.0](NEW-LAB-WORKFLOW.md) 등록. 신규 작업은 최신 main에서 별도 작업 브랜치를 만들어 진행한다. 기존 ui-compact-pilot는 완료된 개편 이력이다.
- 신규 개발 시 교육 설계, 모형, HTML, 게시물 제작기 DATA 등록, 자동 검수, 관리문서, 승인 후 배포를 함께 수행한다.
- 아래는 표준화 작업 당시의 이력이며 현재 상태에 우선하지 않는다.

---

# Interactive Lab — 현재 작업 인계

갱신: 2026-12-14 (KST). 아래 현황이 이전 작업 기록에 우선한다.

## 최종 자동 검수 및 사용자 결정
- 저장소: residualk/microeco; 작업 브랜치: `ui-compact-pilot`. 기존 게시 main SHA: `7553935cb9be6955507ff1a918ca9971d26496f5`. 사용자 명시적 승인 전 병합 금지.
- 검수된 HEAD: `56469dedc8aa10bf2e8c27d356a4333e656655ab`; [Actions 49276788325](https://github.com/residualk/microeco/actions/runs/49276788325) 성공. 브라우저 56, 독립 수치 78, 게시물 제작기 19, 보험시장 수치·기능 69, 보험시장 화면 36건(합계 258). 두 과목 합계 431건 통과, 실패 0. 검사 범위 내 결과이며 전수 보증 아님.
- 보험시장 v1.1은 표준화의 최초 원형이며 사용자 직접 검수 완료. 8개 모듈·49개 사례 및 기존 HTML을 그대로 최종 확정한다. 추가 개편 및 별도 시각 검수 종료. 자동 검수 유지.
- 사용자 결정: 보험시장 iframe 높이 권장치 초과 8건과 기존 미시경제학 6건(economy-wide-efficiency, expansion-path-homothetic, long-run-cost, production-surface, short-run-cost, utility-surface)을 교육 내용상 허용 예외로 확정한다. 높이만으로 추가 수정하지 않는다. 향후 실제 잘림이나 기능 회귀는 별개.
- 공통 [제작·검수 표준 v1.1](templates/DESIGN-GUIDE.md), [게시물 제작기](templates/tistory-posts.html), CI 연동 완료.
- 배포 전 비교: main 대비 작업 브랜치 뒤처짐 0, 보험시장 HTML은 main 대비 변경 없음(미시경제학). Pages 설정 API는 현재 연결에서 조회 불가. 실제 티스토리 게시·연동 확인 미완료.
- 유지관리 경고: Actions Node.js 20 사용 중단 관련 경고. 이번 배포의 기능 실패는 아님.

## 다음 작업
1. 문서 갱신 후 HEAD 및 CI 대조, 배포 후보 PR 준비(병합하지 않음).
2. Pages 설정 및 기존 URL·티스토리 게시물 연결 확인 가능한 범위 점검. 실제 공개 배포는 사용자 명시적 승인 후.
3. 승인 후 main 병합, Pages 배포 및 실제 URL/iframe 확인. 문제 발생 시 기존 게시 기준 SHA를 이용해 복구.

## 이전 기록
<details><summary>직전 작업 인계 기록 (현재 상태에 우선하지 않음)</summary>

# Interactive Lab — 현재 작업 인계

갱신: 2026-12-14 (KST). 아래 현황이 이전 작업 기록에 우선한다.

## 현재 상태
- 저장소: residualk/microeco; 작업 브랜치: `ui-compact-pilot`.
- 게시용 main은 사용자 승인 전 병합하지 않는다. 기존 게시 기준 SHA: 7553935cb9be6955507ff1a918ca9971d26496f5.
- 최신 상세 로그 확인: [Actions 49254949656](https://github.com/residualk/microeco/actions/runs/49254949656), 검사 대상 SHA `75a5116582fb09cf5d13ce8fb2c6643787f13e7f`. 브라우저 56건, 독립 수치 78건, 티스토리 제작기 19건, 실패 0. PC 높이 초과 0.
- 양 저장소 합계 326건(브라우저 100, 수치 192, 게시물 제작기 34). 검사 범위에 한정하며 전체 기능 보증 아님.
- iframe 850px 권장 높이 경고 6개: economy-wide-efficiency, expansion-path-homothetic, long-run-cost, production-surface, short-run-cost, utility-surface. 시각 확인 전 허용 예외 확정 금지. 보험시장 HTML은 게시물 생성 검사에 포함되나 verify_models.py에는 미포함: 별도 정밀 QA 필요.
- 공통 [제작·검수 표준 v1.1](templates/DESIGN-GUIDE.md), [게시물 제작기](templates/tistory-posts.html), verify_tistory.py 및 CI 연동 완료. README 링크 반영.
- 유지관리 경고: Actions Node.js 20 사용 중단 관련 경고.
- 문서 갱신 이전 코드의 검수 결과이며 갱신 후 HEAD의 Actions는 다시 대조한다.

## 보험시장 원형 및 정밀 검수
- 사용자가 확인한 개발 경위: 보험시장 통합 시뮬레이터를 먼저 제작하고 그 성과를 표준으로 다른 자료를 개편했다. 원본 기능 보존, 개선사항 선별 역적용, 검수 체계 편입이 원칙이다.
- 미시경제학 브랜치에 `qa/verify_insurance.py` 등록(176872b), CI 연동(b62cd7f). 8개 모듈 49개 사전 설정 사례의 실제 CSV 출력과 독립 Python 계산 비교 및 브라우저 오류 1건을 검사하도록 구성했다. 실행 결과 미확인; 통과로 간주하지 않는다. 보험시장 HTML은 변경하지 않았다.

- 추가 검수 커밋 dff76cb: 직접 입력 경계값 10건, 슬라이더·상세/강의/학생 모드·초기화·CSV 복합 조작 1건 추가. 보험시장 검사 총 61건 등록(전체 387건 예정), 실제 통과 여부 미확인. 최초 CI 49273983702는 조회 시 실행 중. 원본 HTML 미변경.

- 1차 보험시장 QA [49274073393](https://github.com/residualk/microeco/actions/runs/49274073393): 46/50. 확대 QA [49274489340](https://github.com/residualk/microeco/actions/runs/49274489340): 57/61; 경계값 10건 및 복합 조작 1건 모두 통과. 동일 4개 사례(risk preset 0, market 7, welfare 3, product 10)는 연속 CSV 다운로드 이벤트 시간 초과로 수치 판정 불가. 나머지 검사 및 기존 153건 통과. 원인은 아직 확정하지 않음.
- 859469e: 수치 검수는 CSV 버튼이 실제 생성한 Blob을 읽고, 파일 다운로드는 모듈별 독립 브라우저 컨텍스트 8건으로 별도 검증하도록 수정. 보험시장 69건 등록, 실행 [49275531153](https://github.com/residualk/microeco/actions/runs/49275531153) 조회 시 진행 중. HTML 미변경. 32da5e2의 화면 검수 실행도 별도 확인 필요.

- 보험시장 QA 69/69 통과: Actions 49275531153 및 49275803347 성공. 기본 사례 49, 경계값 10, 복합 조작 1, 독립 브라우저 컨텍스트 실제 다운로드 8, 브라우저 오류 검사 1. 연속 다운로드 시간 초과 4건은 검사 방식 분리 후 재현되지 않았으나 근본 원인 확정은 아님. 원본 HTML 미변경. 두 과목 기존 검수 포함 395건 통과(서로 다른 성공 실행 합계). 보험시장 화면 검사 36건 및 스크린샷 64장 생성 절차는 CI 커밋 9f99cef로 연동; 실행 및 실제 시각 확인 미완료.

## 다음 작업
1. 보험시장 화면 검사 36건 결과 및 스크린샷 확인; 395건 수치·기능 검수 성공 기록 유지.
2. 템플릿 상세 보기·큰 글자·직접 입력·초기화 검수 범위 확인. 화면 경고 6개 및 PC·모바일·iframe 스크린샷 시각 검토.
3. 최신 HEAD 통합 검수, 모형 검수 기록 최신화, 허용 예외 및 미해결 사항 명시.
4. GitHub Pages 배포 설정 및 실제 티스토리 연동 확인. 사용자 승인 전 main 병합 금지.
5. 승인 후 게시, 실제 URL 검증, 문제 발생 시 이전 게시 커밋으로 복구.



</details>

<details><summary>개편 과정의 이전 작업 기록 (현재 상태와 다를 수 있음)</summary>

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

## 가독성 3차 개선 재개 지점
- Actions 49231925746 성공(56건, PC 초과 0). 확장경로 모바일 가로 넘침 해소; iframe 상세 높이 4954~5887px, #fit 38px 경고.
- 커밋 33e62b7044ec9a27068ec357b75d8b5eb2ad2187: 확장경로 3종 상세 높이 피드백 제거, 생산·효용곡면 모바일 상세 설명 카드 복원. 재검수 필요.
- 다음: 최신 Actions와 스크린샷, 상세 높이 안정성 및 모바일 카드 복원 확인. 모형별 독립 수치 검증 착수. main 병합 금지.


</details>
