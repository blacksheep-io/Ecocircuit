ECOCIRCUIT — WINDOWS PORTABLE EDITION
Closing the Loop. Building a Sustainable Future.

This local edition runs the compiled EcoCircuit application, database, private
photo storage, and offline owner sign-in on this computer. It does not
publish a website or require a Cloudflare/ChatGPT account for local use.

REQUIREMENTS

- A Windows x64 computer and a modern browser such as Microsoft Edge or Chrome.
- Microsoft Visual C++ v14 x64 Redistributable. The bundled workerd runtime needs
  MSVCP140/VCRUNTIME140 libraries. Official download and instructions:
  https://aka.ms/vc14/vc_redist.x64.exe
  https://learn.microsoft.com/cpp/windows/latest-supported-vc-redist
- Extract to a short, writable local folder, for example C:\EcoCircuit-Portable.
  Keep the full extracted folder path within 80 characters. The native database
  runtime can hit Windows path-length limits in deeply nested folders, especially
  when opening restored datasets. Do not run the application inside the ZIP.
- Node.js 24.22.3 x64 is bundled. No host Node/npm, database server, development
  tools, paid service, or external API is required for core application use.

Windows 11 is the current upstream workerd support baseline. Native local tests
were performed on Windows 10 IoT Enterprise LTSC 2021 x64, build 19044. Final
extracted-copy results are recorded in the delivered verification notes. This
does not certify every Windows 10 edition or establish a tested Windows 11 /
independent second PC. See release-manifest.json for exact build/runtime metadata.
Installing a missing Microsoft prerequisite may need administrator privileges;
ordinary application use should run from a writable folder without elevation.

START AND STOP

1. Extract the complete EcoCircuit-Portable folder.
2. Double-click Start-EcoCircuit.bat. On first start, enter your owner email in
   its console and choose a password of 12 to 256 characters. Enter the password
   again to confirm. The console hides password characters.
3. Keep its console open while working. The application initializes only missing
   local state/migrations, prints its actual READY address, and opens a browser
   after successful startup. The default address is http://127.0.0.1:4317.
4. If the browser does not open automatically, use the actual READY address.
   Never assume a different URL or expose the server to the public network.
5. Double-click Stop-EcoCircuit.bat to shut down safely, or press Ctrl+C in the
   server console. Stop does not delete requests, photos, datasets, or backups.

Status-EcoCircuit.bat checks whether this extracted copy owns a running server.
If the port is occupied by another application, read the startup error and use
an unused port, for example: Start-EcoCircuit.bat --port 4320
Do not terminate an unrelated process to free a port.

APPEARANCE

The first visit starts in Light, even when Windows uses a dark appearance.
Use the sun/moon Appearance control in navigation; open the navigation menu on
smaller screens. Choose Light, Dark, or System. Only an explicit System choice
follows your device's appearance preference.

Your choice is saved in this browser's localStorage when storage is permitted.
It belongs to the browser origin (address and port), independently of the local
database and live/demo datasets. Another browser, port, or computer may start
in Light; copying or restoring the database does not transfer this preference.

TRACKING AND QR LABELS

Open a submission and expand its traceability controls to view its batch code,
identify individual devices, inspect its journey, and print labels. The Track a
device page accepts a tracking link or the 64-character token from a scanner.
Each new batch starts with public sharing off. Enabling sharing exposes limited
milestones. Personnel, inspection notes, private evidence and serial numbers
remain available only to authorized users.

Keep the same local port to reuse printed links. A phone opening a localhost QR
link looks on the phone itself. Open local labels on the computer running this
copy, or paste the token into its tracking page. A reachable deployment with
the same records is required for a shared network scanning workflow.

LOCAL ACCOUNT AND DATA

Open Sign in/Continue and enter the email and password you chose in the local
console. One owner account controls this installation. Both live and simulated
demo data require owner sign-in for administrative actions. Five failed attempts
within five minutes temporarily limit further sign-in attempts. A successful
session lasts up to 12 hours. Sign out when sharing the browser.

The ZIP ships without an owner email or password. The console creates
data/owner.json containing the configured email and a salted scrypt password
verifier. Choose a private folder under your Windows account and limit access
to your installation, backups and records. Keep your password in a password
manager. A person with access to the installation files can copy or modify
its database and owner configuration. The portable copy runs offline and has
no email verification or password-reset service.

On upgrade from an earlier passwordless edition, the first start prompts you
to configure the owner. Existing records keep their stable local account ID.
Earlier browser sessions must sign in with the newly configured credentials.

Normal records initially live under data/live. A restore-as-new can select a
dated data/restored-live-* directory without erasing the original; selection is
recorded in data/selection.json. SQLite/image/session data persist across restarts.
Keep the complete data folder;
copying a single .db file can lose related objects or SQLite sidecar state.
The original development project's database/environment is never imported.
An empty directory or zero dashboard total is valid until real local records
are created. No fictional partners or recovery totals are preloaded into live.

SEPARATE SIMULATED DEMONSTRATION

Stop EcoCircuit before changing datasets.
1. Run Initialize-Demo.bat explicitly and enter the installation owner's email
   and password in its console to prepare the separate simulated dataset.
2. Run Use-Demo-Data.bat, then Start-EcoCircuit.bat.
3. To return, stop the application, run Use-Live-Data.bat, and start again.

Demo records use data/demo and must remain labelled simulated. They never become
live operational totals. Repeating demo initialization must not reset live data.
Startup never automatically resets or reseeds an existing dataset.

BACKUP AND RESTORE

Stop the application first. Backup-EcoCircuit.bat backs up the selected dataset
under the backups folder and prints its location. Keep backups private: they may contain addresses,
photos, local session keys, and other data entered on this computer.

Dataset backups contain business data for one dataset. Store data/owner.json
separately in your private backup if you intend to move the whole installation.
A dataset restored into a fresh extraction uses that extraction’s owner login.
Sign in again there. Whoever receives a copy of the actual database can read it,
so distribute the clean release ZIP when another person needs their own copy.

Advanced commands from this extracted folder (Command Prompt):
  runtime\node\node.exe runtime\cli.mjs backup --root . --dataset live
  runtime\node\node.exe runtime\cli.mjs restore --root . --backup "FULL-BACKUP-PATH" --as-new --switch

Restore as a new dataset and switch to it; retain the existing dataset and its
backup. Never merge running SQLite files or manually erase the live directory.
Restart after restore and verify the expected requests and photos. Preserve
the entire data folder before moving/upgrading this portable copy.

To reopen the original live folder after an additive restore, stop first, then:
  runtime\node\node.exe runtime\cli.mjs mode live --root . --directory live
This changes the selected folder; it does not erase the restored copy.

OFFLINE FEATURES

Core pages, the architectural visualization, local sign-in, profiles, device
submission/history, photos, organization approval, assignments, processing,
measured analytics, notifications, and editorial/category management use local
assets and records. They need no external API for local demonstration.
Article source links, external map searches, email/telephone links, and installing
a missing prerequisite may use internet access or another application.

TROUBLESHOOTING

- Missing VCRUNTIME/MSVCP DLL: install Microsoft's official x64 prerequisite.
- Missing runtime/module/asset: extract the entire archive again to a new folder;
  preserve your data before replacing an existing copy.
- STOPPED status: start the application and read its READY/error output.
- Port conflict: choose another port; Stop only controls this copy's verified
  runtime and never kills arbitrary PIDs.
- Database/image error: stop, preserve data, and retain the visible error for
  diagnosis. Do not reset the database as a generic repair step.
- SQLITE_CANTOPEN after an additive restore in a deeply nested folder: stop and
  move the complete portable folder, including data, to a shorter writable path
  such as C:\EcoCircuit-Portable. Restart there; never delete the database.
- Interrupted-operation lock after a hard crash: close EcoCircuit, check status,
  then run: runtime\node\node.exe runtime\cli.mjs recover-lock --root .
  Recovery refuses active/unverified owners and never terminates a process or
  deletes a dataset. If refused, preserve the files for diagnosis.

LICENSES AND VERIFICATION

runtime/node/LICENSE contains Node's complete license and third-party notices.
licenses/ contains dependency notices, exact package/native-version inventory,
and source links where supplied upstream. Native image libraries include LGPL
terms; this package is not represented as entirely MIT/Apache licensed.

release-manifest.json records the selected runtime versions and source/build
fingerprints. Final delivery notes record artifact sizes/hash and actual tests.
Extracting on the same PC under another directory demonstrates relocation;
it does not prove testing on another physical Windows PC or a clean installation.

No commit, push, hosting, publication, or deployment is performed by these scripts.
