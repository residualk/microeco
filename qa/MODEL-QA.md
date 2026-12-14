# Numerical model QA — phase 1

Run `python qa/verify_models.py` from the repository root with Playwright Chromium installed. Results: `qa-results/model-report.json` and the Actions log. Tests read displayed browser outputs and use independent Python calculations. They do not call the application's internal calculation functions.

- Cobb–Douglas expansion path: 3 parameter configurations (CRS, DRS, IRS), 5 output levels each. Verify L*, K*, K*/L*, C* against cost-share solution. Tolerance: half the displayed decimal unit.
- Production and utility surfaces: 3 homogeneity degrees × 3 levels × 2 pages. Verify product of inputs, diagonal intersection, SVG path change, mode reset, +1 and reset controls.
- Scope: desktop detailed mode; not a proof of every graph coordinate or all parameter combinations. Further phases cover the other 10 microeconomics visualizations and 10 statistics visualizations. Utility diagonal intersection is an optimum only with equal positive prices; homogeneity degree of a utility representation is not an ordinal preference property. Review wording separately.
