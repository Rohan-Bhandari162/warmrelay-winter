# WarmRelay

**[Open WarmRelay on AWS](https://main.d320cdfa4o1wpc.amplifyapp.com)** · Choose **Explore a sample drive** to try a private copy with fictional data. Keep private drive links out of public posts.

Two volunteers can see the same twelve blankets in a group chat and both promise them. WarmRelay lets one reserve them and tells the other when the count has changed. The coordinator sees reservations separately from reported deliveries.

Use **हिन्दी** in the header to switch languages. The choice stays in this browser. Sample place names and user-entered text stay as written. Volunteers see the reservation form first on phones. Coordinators can jump to stock, requests, handoffs and the pickup log.

![A volunteer reviews the proposed split of eight blankets between two shelters](docs/route-change.jpg)

[Live AWS run and revision evidence](DEMO.md) · [Hindi mobile preview](docs/hindi-mobile.png) · [Five-minute volunteer test](Volunteer-Test.md)

## AWS deployment

[Deploy on AWS in Mumbai](cloud/README.md) with the Windows launcher or npm. Run the local version separately for offline development.

~~~mermaid
flowchart LR
  A[Amplify Hosting] --> B[Browser]
  B --> G[API Gateway HTTP API]
  G --> L[Lambda with Cedar]
  L --> D[(DynamoDB conditional writes)]
~~~

## Local setup

Use Node 24 or 26 and npm from the repository root.

    npm ci
    npm test
    npm start

Open http://127.0.0.1:3000. No credentials required. Optional settings are in .env.example. Copy to .env and use node --env-file=.env server.js to override defaults. SQLite creates the database automatically.

## Try the race

1. Explore a sample drive or start an empty drive and add a collection point and request. Bookmark the coordinator URL privately.
2. Copy the volunteer link into two separate browser profiles on the same computer. Localhost links work only on that machine.
3. Reserve all twelve requested blankets for River shelter in the sample. Try the same request from the stale second browser. Expect a conflict and refresh.
4. Release to restore both counts or report the drop-off for shelter confirmation. To reproduce the video, keep the first reservation open for the change below.

## Changing shelter needs

Post blankets and jackets separately. Enter optional public meeting coordinates as latitude, longitude or use the current location button at a public point. Review before saving. Saved pins are rounded to four decimal places and visible to drive participants. Never use home addresses or confidential shelter locations. The browser can decline permission. Manual entry and neighbourhood matching work without geolocation.

The selector ranks matching requests by great-circle distance from pickup using the haversine formula in locations.js. Unmeasured requests follow, with the same neighbourhood first. The displayed kilometres estimate straight-line separation, not driving distance or travel time. Map links open the chosen point in Google Maps. The interactive preview uses Leaflet to draw public points and straight lines locally. On a split, P marks the pickup, the minus sign marks the reduced request and numbers identify proposed stops. Unpinned stops stay in the written list. Optional street tiles load only after choosing **Show streets via OpenStreetMap**, which shares your IP and the map area with [OpenStreetMap contributors](https://www.openstreetmap.org/copyright).

In the sample, reserve twelve blankets for River shelter. Refresh the coordinator board, choose Edit need and set the remaining total to four, including assigned items but excluding reported drop-offs. Eight items now need rerouting. In the volunteer browser accept three for Community hall and five for Station night home. Report all three drop-offs.

The oldest reservations retain priority. The split considers matching items, then prioritizes urgency, pickup distance and larger needs. It proposes up to four stops. The server recomputes the proposal and compares destination versions before saving the whole split. Excess stays with the volunteer. Single-destination selection and physical return are also available. Never confirm a return until stock is back.

## Confirm a handoff

1. Refresh the coordinator page. Create a separate shelter link for each report. Copy it directly to the intended shelter over a trusted channel. The app does not send messages.
2. Open each link in a separate shelter browser profile. Enter the actual count and confirm it. The reporting browser cannot sign for its own handoff. Only the first valid submission succeeds. Links expire after 72 hours and a replacement invalidates its predecessor.
3. Try receiving four of five at Station night home and the full count at both other stops. Refresh the coordinator board. The missing blanket reopens demand and remains disputed. Only after physically checking its return should the coordinator choose Back at pickup point. A recorded loss never creates stock. The demo ends with eleven confirmed, seven available and eight jackets untouched.
4. Older reports remain unconfirmed. Enabling receipts on a legacy drive requires explicit approval to retire the original volunteer URL. Reshare the new volunteer link with the group. Existing browser ownership remains usable with that link.

Receipt links authorize only the named handoff. They do not verify the holder's legal identity. Do not forward them to volunteers. Anyone who obtains a valid receipt link in a different browser could submit it.

Visible pages with your assigned pickups or pending reports check for changes every ten seconds. Changes to your stops update automatically, or prompt for refresh while a form has focus or details are open. Refresh other views manually. The server rejects an invalidated delivery even before polling catches it.

The pickup log supports volunteer, item and place search, plus filters for open, closed and personal log entries. Your active stops and pending handoffs appear separately above the list. Each row tracks reservation, report and receipt progress. Older entries can lack timestamps.

Run `npm test` for the original API, repeated reductions, carrier limits and conditional writes against an in-memory DynamoDB emulator. Run `node cloud/burst.js` for a separate 25-client local SQLite check. Both use synthetic data. For a 360px Hindi mobile regression with Microsoft Edge installed, run `npm install --no-save --package-lock=false playwright-core@1.66.1` and `node mobile-check.cjs`. The test uses an in-memory database and blocks external requests. The browser demo uses the AWS deployment. See [shot list and narration](DEMO.md) and [subtitles](WarmRelay-Winter.srt).

## Local architecture

~~~mermaid
flowchart LR
  C[Coordinator link] --> N[Node HTTP server]
  V[Volunteer link] --> N
  N --> P[AWS Cedar WASM]
  P -->|deny| F[403]
  P -->|allow| T[Check counts and transition]
  T -->|stale| E[409]
  T -->|commit| S[(SQLite drive snapshot)]
~~~

POST /api accepts JSON. create returns a coordinator key. For view, post, claim, revise, rescue, redirect, release and deliver the server resolves a random link key. It derives coordinator status and compares a browser UUID against the stored claimant. Raw claimant IDs are omitted from responses. Cedar evaluates rules.cedar on existing-drive operations. BEGIN IMMEDIATE covers reading the local snapshot, checking quantities and writing the updated ledger. A reserved return restores stock and outstanding need. Returning excess from a reduced request restores only stock.

[AWS open-source Cedar](https://github.com/cedar-policy/cedar) runs locally via @cedar-policy/cedar-wasm 4.16.0 (Apache-2.0). No cloud calls, region, IAM grants or AWS charges. Run npm test to see Cedar decisions including denied inventory edits and unauthorized delivery. Tests cover racing requests, invalid counts, release and double confirmation. Original HTML, CSS, JavaScript and SVG built with OpenAI Codex. Demo uses Edge, Playwright, Kokoro speech synthesis and FFmpeg.

## Alternative local Docker setup

On one persistent Docker host run

    docker build -t warmrelay .
    docker run -d --name warmrelay --restart unless-stopped -p 127.0.0.1:3000:3000 -v warmrelay-data:/data warmrelay

Point an HTTPS reverse proxy at 127.0.0.1:3000. Use one replica and a writable persistent volume. Repeat the race over HTTPS and restart the container to verify storage. Container recipe untested. Hosting may cost money.

Designed for small trusted groups. URLs act as bearer credentials. Anyone with a volunteer invite can reserve stock. Use aliases, never beneficiary details. Clearing browser storage loses pickup ownership. A coordinator can release stranded pickups. Coordinator links have no automatic expiry. New volunteer links last seven days. Replace a lost or expired link under Volunteer access and share the new one with active volunteers. The old link stops working. Existing receipt links and same-browser pickup ownership survive replacement. Earlier drives without an expiry retain their original behavior until replacement. Restrict access and rate-limit creation at the proxy before internet exposure. Back up the database while stopped.

[Submission and checklist](SUBMISSION.md) · [Narration and storyboard](DEMO.md)

## Credits

Direct packages and their declared licenses include Cedar WASM, the AWS SDK for JavaScript DynamoDB client and dynalite (Apache-2.0), plus esbuild and fflate (MIT). The lockfile records versions. The landing illustration is original SVG. OpenAI Codex helped with design, code, tests, writing and demo production. Playwright drove Edge for testing and capture. Leaflet 1.9.4 (BSD-2-Clause) draws maps. Kokoro provided synthetic narration and FFmpeg encoded the film.
