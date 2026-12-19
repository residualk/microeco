# microeco
미시경제학 시각화 템플릿

## 소비자 선택

- [가격소비곡선과 수요곡선의 도출](price-consumption.html) · 세 효용함수와 가격별 최적 소비량 비교. 공통 UI를 내장한 독립 HTML이다.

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
