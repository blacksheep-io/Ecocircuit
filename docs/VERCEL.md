# Publish EcoCircuit at the Vercel address

The intended public address is `https://ecocircuit-amber.vercel.app`. Vercel routes the application paths to a dedicated Cloudflare Worker. The Worker handles the existing EcoCircuit pages and APIs, password verification, and private file access. D1 persists records between deployments. The Windows ZIP has a separate database and installation owner.

## Cloudflare origin

Use Node.js 24 and PowerShell. From the repository root, install the locked dependencies, build the application and verify the identity of the Cloudflare account that will own the Worker and storage.

```powershell
Set-Location platform
npm ci
npm run build
$wrangler = (Resolve-Path .\node_modules\.bin\wrangler.cmd).Path
& $wrangler whoami
```

If sign-in is required, use `& $wrangler login`. On an account with multiple organizations, set `CLOUDFLARE_ACCOUNT_ID` to the intended account ID before running remote commands. For a first deployment, create a dedicated D1 database once. For an update, use the existing database ID so that member accounts, sessions and records stay attached to the published site.

```powershell
& $wrangler d1 list
# First deployment only, when this database does not yet exist
& $wrangler d1 create ecocircuit-amber
$env:ECOCIRCUIT_D1_ID = Read-Host 'Existing or newly created EcoCircuit D1 database ID'
$env:ECOCIRCUIT_PUBLIC_ORIGIN = 'https://ecocircuit-amber.vercel.app'
$env:ECOCIRCUIT_FILE_STORE = 'd1'
$workerConfig = node scripts/prepare-hosted.mjs
if ($LASTEXITCODE -ne 0) { throw 'Hosted build preparation failed' }
& $wrangler d1 migrations list DB --remote --config $workerConfig
& $wrangler d1 migrations apply DB --remote --config $workerConfig
if ($LASTEXITCODE -ne 0) { throw 'Database migration failed' }
& $wrangler deploy --config $workerConfig
if ($LASTEXITCODE -ne 0) { throw 'Worker deployment failed' }
```

Select the generated hosted configuration for every deployment. Its entry point checks sessions before passing requests into EcoCircuit. The ordinary `dist/server/wrangler.json` build expects a trusted identity gateway. The hosted configuration gets its public origin from the Vercel address and points at the chosen database. Record the exact HTTPS `workers.dev` origin that Wrangler returns. [Cloudflare D1 migration commands](https://developers.cloudflare.com/d1/wrangler-commands/)

The D1 file store commits each image of up to 5 MiB in one database transaction, using 384 KiB chunks. The base64 encoding uses about one third more space than the original bytes. Images and application records share D1 storage and request quotas. For a deployment that already uses R2, provide its existing private bucket through `ECOCIRCUIT_R2_BUCKET` and leave `ECOCIRCUIT_FILE_STORE` unset. Keep the chosen file store on subsequent deployments or migrate the existing objects before switching. D1 mode requires no R2 subscription. R2 activation on a new account requires checkout and may incur usage charges above the included allowance. [D1 limits](https://developers.cloudflare.com/d1/platform/limits/) · [R2 account setup](https://developers.cloudflare.com/r2/get-started/)

## Configure the sole owner

Set the Worker secrets in the same PowerShell window, using the generated configuration. The first command prompts for the owner's real email. The following commands read a 12–256 character password with hidden input, generate a salted verifier locally, and pass the verifier directly to Wrangler. Use a private terminal. The password and verifier belong outside the Git repository, ZIP, browser bundle and Vercel project configuration.

```powershell
& $wrangler secret put ECOCIRCUIT_ADMIN_EMAIL --config $workerConfig
if ($LASTEXITCODE -ne 0) { throw 'Owner email configuration failed' }
$secretInput = Read-Host 'Owner password' -AsSecureString
try {
  $credential = [System.Net.NetworkCredential]::new('', $secretInput)
  $verifier = $credential.Password | node ../hosting/vercel/hash-password.mjs
  if ($LASTEXITCODE -ne 0 -or $verifier -notmatch '^scrypt-v1\$[0-9a-f]{32}\$[0-9a-f]{64}$') {
    throw 'Owner verifier generation failed'
  }
  $verifier | & $wrangler secret put ECOCIRCUIT_ADMIN_PASSWORD_HASH --config $workerConfig
  if ($LASTEXITCODE -ne 0) { throw 'Owner password configuration failed' }
} finally {
  Remove-Variable credential, verifier -ErrorAction SilentlyContinue
  $secretInput.Dispose()
  Remove-Variable secretInput
}
```

Configure both secrets before opening the service to members. The Worker returns a configuration error while owner authentication is incomplete. Rotating the owner's email or password verifier invalidates outstanding owner sessions. The protected account is fixed in **People & permissions**. Other accounts can receive the ordinary operational roles. [Cloudflare Worker secrets](https://developers.cloudflare.com/workers/configuration/secrets/)

## Vercel project and domain

1. Open the intended Vercel team. The deployment connection needs that team's project access and GitHub access to the EcoCircuit repository. Check for an existing `ecocircuit-amber` project before creating one.
2. Import the verified repository and select the production branch containing these changes. Use project name `ecocircuit-amber`, root directory `hosting/vercel` and framework preset **Other**. The checked-in configuration runs `node build.mjs` and skips dependency installation.
3. Add the production build variable `ECOCIRCUIT_WORKER_ORIGIN` with the exact assigned Worker origin, including `https://` and excluding a trailing slash. The build emits a Vercel Build Output API routing configuration. Use the existing eligible free plan. The route requires no Vercel database, Blob store or function.
4. Deploy the verified commit. Under **Project Settings → Domains**, confirm that `ecocircuit-amber.vercel.app` belongs to this project and points to its ready production deployment. Keep the Worker public-origin setting identical to the chosen canonical domain. Browser writes from a different preview hostname require their own explicitly configured preview origin and isolated environment.

For an existing Git-linked project, pushing a new commit to the connected production branch runs the configured build according to the team's deployment settings. To rebuild an existing deployment of the verified commit after changing the build variable, use the authenticated Vercel CLI with the assigned deployment URL and team slug. [Vercel build configuration](https://vercel.com/docs/builds/configure-a-build) · [External rewrites](https://vercel.com/docs/routing/rewrites) · [Build Output API](https://vercel.com/docs/build-output-api/configuration) · [Vercel redeploy](https://vercel.com/docs/cli/redeploy)

```powershell
$team = Read-Host 'Authorized Vercel team slug'
$verifiedDeployment = Read-Host 'Deployment URL for the verified commit'
vercel redeploy $verifiedDeployment --environment=production --scope $team
```

## Verify the public release

Open the canonical address in a fresh browser session. Sign in as the configured owner and confirm access to **Administration**. Sign out, choose **Join the network**, and create a separate test membership. The member can apply for a facility from the collection network. Review the pending application from the owner account. Check that the member receives a permission error for administration and private records belonging to someone else.

The registration email is private login data. EcoCircuit assigns a unique member identifier and collects facility contact details in the application form. Joining does not verify ownership of the contact mailbox. Membership and facility approval are separate actions. Hosted sessions use a secure HttpOnly cookie, expire after eight hours, and can be revoked by signing out.

To verify persistence, create a clearly marked test submission, attach a photo, sign out, and check it again after signing back in. Check a QR journey with sharing disabled, then enable sharing for the test record and inspect its limited public timeline in a second browser session. A successful Vercel build by itself confirms the routing artifact only. On 21 November 2026, the canonical address served the home, tracking, sign-in and member-registration pages. The configured owner signed in and received an administrator response. Signing out revoked access immediately. Member registration, facility approval and private file persistence were exercised in the native hosted integration test using isolated records.
