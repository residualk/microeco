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
