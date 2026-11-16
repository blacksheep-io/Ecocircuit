# Operational impact methodology

Version 1, 5 November 2026. The reporting unit is a persisted EcoCircuit record within the requesting actor's authorized scope. These are operational records, not externally audited environmental claims.

## Measurement boundary

Consumer summaries concern that user's submissions. Operator summaries concern permitted organization assignments. Administrative summaries concern the platform database. These scopes must be labelled and must not be interpreted as Bangladesh-wide participation or recycling rates.

No operational records are seeded to make the dashboard look active. Empty records produce zero totals and empty charts. Editorial education articles and device category definitions are reference data, not evidence of collection activity.

## Definitions

| Metric | Definition | Interpretation and limitation |
| --- | --- | --- |
| Submitted requests (`submitted`) | Count of submission records, including cancelled records | One request can contain multiple devices. This is not a device-unit total. |
| Declared device units | Quantity on each request | Available per record; no separate summed-unit dashboard field is implemented. |
| Active requests | Requests in nonterminal operational states | Excludes cancelled and completed requests. |
| Declared weight | User-provided request weight | Estimate/declaration shown per request; no total declared-weight dashboard metric is currently returned. Never label it measured recovery. |
| Completed collections | Requests with recorded collection or later progress | Evidence is operator-entered state, not external custody certification. |
| Measured processed weight | Sum of measured input masses in completed processing records | Record-based measurement; instruments and operator practice affect accuracy. |
| Reuse mass | Recorded output assigned to direct reuse | Mass is not an inferred device count or avoided purchase. |
| Refurbishment mass | Recorded output assigned to refurbishment | Distinct from direct reuse and material recycling. |
| Material recovery mass | Recorded output assigned to recycling/material recovery | Not necessarily saleable secondary material or verified downstream acceptance. |
| Disposal mass | Recorded output assigned to disposal | Must remain visible rather than being hidden inside recovery. |
| Recorded recovery mass | Reuse + refurbishment + material recovery mass | An operational recovery proxy; not a measured reduction in national landfill disposal. |
| Collection completion rate (`completionRate`) | Requests currently collected/processing/completed ÷ all submitted records × 100, rounded to one decimal | Includes cancelled requests in the denominator. It is a stock ratio, not treatment completion or a cohort rate. With no submissions the API returns 0; that convention means no applicable evidence yet. |

The API's legacy `collectedKg` field is an alias for measured `processedKg`: the current workflow does not capture a separate collection-scale measurement. It must be labelled as measured processed mass, not weighed-at-collection mass. The outcomes array separately supplies reuse/refurbishment/recycling/disposal masses.

The UI and API must use these definitions consistently. Counts and masses must not be added together or displayed with interchangeable units. `completed` is the count of terminal completed requests, whereas `collected` includes collected, processing, and completed states.

## Reporting period

Headline totals concern all records in scope. The monthly series contains the current UTC month and previous five UTC months. Submitted counts use request creation time; collection counts use the `assignment.collect` audit event time; processed kilograms use processing-record creation time. These event series are not the same request cohort. The administrative CSV contains those six aggregate month rows and no individual request, address, email, or identity columns.

## Mass balance and estimates

Outcomes must be nonnegative and their sum must balance measured input within 0.01 kg. The API rejects a mismatched total rather than inventing a balancing category. Reuse/refurbishment counts must agree with their associated nonzero masses, and their combined device count cannot exceed the request quantity. DATABASE_DESIGN.md records SQL precision tolerances.

Do not calculate CO₂ avoided, energy saved, water saved, trees saved, or toxic emissions avoided using a generic per-kilogram factor. Such estimates require a clear functional unit, device/material composition, local collection and treatment processes, a counterfactual, peer-reviewed or institutional factors, the factors' version, and uncertainty bounds.

Likewise, landfill diversion is not directly established by a recovery record. A future estimate must name the baseline and evidence that the material would otherwise have entered landfill. Until then, label the value "recorded recovery" rather than a proven environmental saving.

## Research and quality controls

Use record identifiers to avoid double counting; use terminal processing records once. Distinguish event dates from current status, and local reporting dates from stored UTC timestamps. A useful future dataset should include measurement source, instrument precision, treatment documentation, missingness, and downstream verification.

Before publishing findings, freeze a dataset version, document inclusion/exclusion rules, quantify missing values, remove personal addresses/contact data, and seek the institution's ethics/privacy review where applicable. Platform users are a selected sample, so results do not establish population prevalence.

## Sources and context

- [ITU/UNITAR, Global E-waste Monitor 2024 release](https://www.itu.int/en/mediacentre/Pages/PR-2024-03-20-e-waste-recycling.aspx) supplies global context, not an EcoCircuit conversion factor.
- [Ellen MacArthur Foundation, the circular economy in detail](https://www.ellenmacarthurfoundation.org/the-circular-economy-in-detail-deep-dive) informs the distinction among reuse, refurbishment, and material recycling.

Sources checked 5 November 2026. No numerical environmental conversion factor is adopted from these sources.
