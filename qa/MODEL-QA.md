# Numerical model QA — phase 1

Run `python qa/verify_models.py` from the repository root with Playwright Chromium installed. Results: `qa-results/model-report.json` and the Actions log. Tests read displayed browser outputs and use independent Python calculations. They do not call the application's internal calculation functions.

- Cobb–Douglas expansion path: 3 parameter configurations (CRS, DRS, IRS), 5 output levels each. Verify L*, K*, K*/L*, C* against cost-share solution. Tolerance: half the displayed decimal unit.
- Production and utility surfaces: 3 homogeneity degrees × 3 levels × 2 pages. Verify product of inputs, diagonal intersection, SVG path change, mode reset, +1 and reset controls.
- Scope: desktop detailed mode; not a proof of every graph coordinate or all parameter combinations. Further phases cover the other 10 microeconomics visualizations and 10 statistics visualizations. Utility diagonal intersection is an optimum only with equal positive prices; homogeneity degree of a utility representation is not an ordinal preference property. Review wording separately.

## Phase 2 and first execution
- Homothetic expansion paths: eight cases, all passed in run 49235179588.
- Nonhomothetic paths: three cases blocked by range fill formatting; no numerical conclusion yet.
- Short-run costs: four cases blocked by graph selection/output extraction.
- Long-run costs: one case blocked by pointer targeting.
- Total: 36/44 passed; UI smoke 56/56. Test-only fix e68783ed25f439d7dee6e1540bdb28e4536b7331 normalizes range values and selects plot SVGs by viewBox. Re-run required; numerical tolerance unchanged.
- Pending model decision: enforce C >= B^2/(3A) for cubic variable costs with A>0, B>0, instead of independent clipping of VC and MC. No application code changed yet. Preserve original defaults and explain linked slider constraints. Translog stationary points are not a certification of global cost minimization.

## Phase 2 verified and phase 3 added
- Run 49236693788: UI 56/56, numerical 44/44. Short and long cost pointer mapping fixed in d241203 and 82c594d. Short cost linked bounds enforce C >= B^2/(3A), separate VC/MC clipping removed.
- Commit 6f1ee65: two additional short-cost boundary checks (including keyboard transitions and MC=0), seven consumer-choice cases (Giffen 2, inferior 2, Hicks/Slutsky 3). Total 53 cases. Await actual execution.
- Giffen independent piecewise utility maximization requires strict interior kink and Px<Py; inferior independent constrained numerical optimization includes compensated corner if selected. Hicks/Slutsky uses independent expenditure function. Representative cases only, not full parameter-domain certification.
- Source review pending: Giffen default Px=Py makes a kink not necessarily a unique optimum; invalid new interior solution must not silently become zero demand. Inferior compensated optimum also needs x=0 corner handling and conditional sign explanations for price increases or corner transitions. These issues have not been modified or certified by the new tests.

## Phase 3 revisions and phase 4 registration
- Giffen and inferior HTML and JSX revised; run 49238268508 passed existing 53 model checks and 56 smoke checks. Expanded 63-case run 49238683608 pending at last observation.
- Phase 4 commit 85840b6 adds 11 checks (74 total): two box trade/undo cases, two five-point contract cases, three symmetric PPF cases, one economy convergence case and three page-error checks. Await execution.
- Source audit: both box models and the economy model use fixed 2% displacement to detect improvement lenses, which can miss narrow nonzero lenses. Grid-based individually rational interval endpoints can overshoot constraints. Prefer monotone utility roots along the contract curve and distinguish numerical tolerance from exact efficiency. Tangent endpoints in box models are independently clipped, potentially altering slope.
- Economy PPF: n near 1 and unequal intercepts can imply extreme LT/KT via nearly singular log-linear inversion; fixed 30-unit factor axes may hide feasible allocations. Need explicit parameter restriction or adaptive factor axes. MRT is currently a finite difference, and the displayed efficiency verdict uses a 0.5% tolerance; distinguish approximate equality. Midpoint of individually rational interval is an illustrative selection, not a competitive equilibrium proof or a guaranteed Pareto-improving dynamic path.
- Phase 4 tests cover symmetric PPF and representative interior points only; asymmetric intercepts, near-linear technology, narrow lenses and exact boundaries remain outstanding. JSX rebuild equivalence remains outstanding.


## 2026-12-14 보험시장 독립 검수

보험시장 QA 69/69 통과: Actions 49275531153 및 49275803347 성공. 기본 사례 49, 경계값 10, 복합 조작 1, 독립 브라우저 컨텍스트 실제 다운로드 8, 브라우저 오류 검사 1. 연속 다운로드 시간 초과 4건은 검사 방식 분리 후 재현되지 않았으나 근본 원인 확정은 아님. 원본 HTML 미변경. 두 과목 기존 검수 포함 395건 통과(서로 다른 성공 실행 합계). 보험시장 화면 검사 36건 및 스크린샷 64장 생성 절차는 CI 커밋 9f99cef로 연동; 실행 및 실제 시각 확인 미완료.
