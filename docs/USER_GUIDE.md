# User guide

EcoCircuit coordinates requests and records progress. It does not guarantee immediate pickup, payment, a recycling certificate, or regulatory approval.

## Individuals and institutions

1. Read preparation and privacy guidance at `/learn`, then sign in using the account provider. EcoCircuit creates a consumer profile on first use.
2. Start a request from `/dashboard` or `/submissions`. Enter device title, category, condition, quantity, declared weight, description, district, address, and pickup/drop-off preference. Do not include passwords or unrelated personal information.
3. Attach supported device photographs when helpful. Avoid private screens, identity documents, or people.
4. Review the saved reference. A submission is not an appointment. An administrator must route work to an approved organization and the operator must accept it.
5. Track status and in-app notifications. Cancel an eligible request before collection. After handover, contact the operator to resolve issues instead of creating a duplicate.

Declared weight is the request estimate; processed weight comes from measured treatment. Zero totals are expected when no qualifying records exist. Edit your profile at `/settings`.

## Organizations

Apply from `/centers` with the actual organization name, kind, location, contact details, operating hours, accepted categories, and capacity. Platform approval is not a government licence. An administrator reviews the application before operational participation.

Use `/operations` for assigned work. Accept work you can handle; reject an unsuitable pending assignment with a useful note. Record collection only after physical handover. A collection organization cannot invent treatment outcomes.

Recyclers accept assigned processing work, start processing, and record measured input plus reuse, refurbishment, material recovery, and disposal masses. Allocation must balance input within 0.01 kg. Reused/refurbished device counts cannot exceed request quantity. Check values before final completion; terminal records remain for accountability.

## Administrators

Administrator access requires explicit `ECOCIRCUIT_ADMIN_EMAIL` configuration or an authorized role operation. Signing in first does not confer control. Never use a development mock account as production authentication.

At `/admin`, review applications against independent evidence, manage roles, route requests, and inspect audit history. Confirm category and assignment-stage suitability. Real-world permits and environmental clearances must be checked through the relevant authority.

In the **Content** tab, choose **Device categories** to add a category, edit its name, or enable/disable it. Identifiers cannot change after creation. Disabled categories disappear from new-request and facility-application choices; earlier requests retain their category and can finish their workflow. Use a clear label instead of creating near-duplicate categories.

Choose **Education** to create or edit an article. Enter title, stable slug, category, excerpt, reading time, paragraphs separated by blank lines, and one source per line in `Label | https://...` format. Save unchecked as a draft or check the publish option to make it public. Editing one of the seven baseline guides stores an override; moving that guide to draft also hides its baseline version from the public library. Slugs remain immutable. Changes appear in the audit trail, but there is no revision-history/revert or separate editorial-approval workflow.

Check source accuracy and keep safety guidance current before publishing. HTTPS validation confirms URL format, not scientific accuracy or organizational endorsement. Unpublishing controls visibility rather than erasing the database record.

## Directory and education

`/centers` contains approved application records only. Empty means no approved organization has been recorded. Confirm opening times, accepted items, fees, and damaged-battery arrangements before travelling. `/learn` supplies readable resources with source links. `/impact` explains record-based measurement; it is not a national performance report.

## Troubleshooting

| Situation | Action |
| --- | --- |
| Sign-in required | Use the sign-in link and return to the task. |
| Permission denied | Check your role/organization approval; do not use another person's URL. |
| Validation error | Correct the named field and respect numeric limits. |
| Record changed/conflict | Refresh before retrying; another action may have advanced it. |
| Database unavailable | Maintainer must apply migrations and check `DB`. |
| Images unavailable | Maintainer must check `BUCKET` and upload limits. |
| Empty dashboard/directory | Valid state: create a real request or complete operator review. |

For swollen, leaking, damaged, or recalled batteries, consult the manufacturer or an appropriate specialist before ordinary collection. EcoCircuit is not an emergency service.
