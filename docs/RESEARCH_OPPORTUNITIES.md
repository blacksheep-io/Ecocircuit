# Research opportunities

The application is an operational data collection foundation. It does not contain a trained predictive model, optimized fleet routing, or a validated environmental benefit model.

| Question | Data needed | Suggested method | Main validity risk |
| --- | --- | --- | --- |
| Where are collection gaps? | Approved facility district/location, accepted categories, observed requests | Coverage maps and distance/access analysis | Directory omissions and participation bias; a platform record is not a complete facility census. |
| Which categories drive demand? | Submission category, quantity, period, district | Descriptive distributions and seasonal comparisons | Duplicate/abandoned requests, self-reporting, and changing onboarding. |
| What slows collection? | Submission, assignment, acceptance, and collection timestamps | Cohort turnaround distributions and queue analysis | Current status alone cannot reconstruct every elapsed interval. |
| How often is value retained? | Measured treatment input and distinct reuse/refurbishment/recycling/disposal outputs | Mass balance and outcome mix | Inconsistent scales, unallocated material, and missing downstream verification. |
| What predicts completion? | Request features and event history with privacy safeguards | Preregistered statistical models, temporal validation | Data leakage, selective acceptance, and confounding. |
| Could collection routes improve? | Consented coordinates, vehicle capacity, time windows, road network | Compare transparent routing heuristics against an observed baseline | Travel time and safety assumptions; real pickup feasibility. |
| Can participation improve? | Consented study design and anonymous participation measures | Controlled or carefully matched interventions | Ethics approval, nonrandom recruitment, and social desirability bias. |

## Data stewardship

Publish a data dictionary and versioned extraction query. Treat addresses, names, emails, photographs, and fine location as personal data. Aggregate districts only when small cells do not make people identifiable. A CSV export alone is not anonymization. Do not publish raw operational datasets by default.

Document missingness and sampling limitations before fitting models. Separate training and evaluation by time and, where appropriate, geography or organization. Report a baseline and uncertainty; do not label a model reliable because it runs.

## Possible academic evaluation

1. Demonstrate a reproducible submission-to-treatment journey with multiple actor identities.
2. Execute positive and negative authorization cases and database invariants.
3. Compare calculated dashboard totals with a known fixture dataset in tests.
4. Conduct an independently consented usability study; report participant count and method without fabricating feedback.
5. Release a synthetic, clearly labelled research fixture separately from live records if a public reproducibility dataset is needed.

Future research code should live outside the core request path and should consume governed exports or read-only data views. See IMPACT_METHODOLOGY.md for the limits of environmental interpretation.
