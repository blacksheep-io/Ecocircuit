# EcoCircuit hosted deployment

The application is deployed at [EcoCircuit](https://ecocircuit-blacksheep-io.srabonisheikh578.chatgpt.site). It is a private Site and requires ChatGPT sign-in with an approved account. The administrator identity is configured as a secret runtime setting, not committed to this repository.

The deployed source uses the existing application in `platform/`. Its `.openai/hosting.json` retains the Site identity and logical D1 `DB` and private R2 `BUCKET` bindings. Sites provisions production storage and applies the checked-in schema migrations before the Worker is published. The production database starts empty; no local database, photos, session material or simulated operational records were uploaded.

This deployment passed 47 application checks, its build, and its TypeScript check using Node.js 24.13.1. These checks do not replace an authenticated production workflow review. The configured administrator receives the application admin role on their first authenticated API request; sign in with the configured email.

The deployment was published through the Sites source repository and build archive. Updating the public GitHub repository alone does not automatically republish the Site. Future changes must be built, checked, synchronized to the same Site source repository, saved as a version and deployed. Preserve the existing `project_id`; do not create a replacement Site.

Use the Sites publishing workflow for this app because it supplies the trusted authenticated-user headers. Do not publish the built Worker directly to an unrestricted endpoint that trusts caller-provided identity headers. Keep the image bucket private and serve images through the application authorization checks.
