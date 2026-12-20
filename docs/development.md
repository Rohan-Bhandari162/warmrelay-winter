# Development guide

[Project home](../README.md) · [AWS deployment](../cloud/README.md) · [Drive walkthrough](drive-guide.md)

## Local setup

Use Node.js 24 or 26 and npm from the repository root.

```sh
npm ci
npm test
npm start
```

Open [localhost:3000](http://127.0.0.1:3000). The server creates `relay.db` in the working directory. To override the host, port or database, copy [.env.example](../.env.example) to `.env` and run `node --env-file=.env src/server.js`. The local app needs no AWS credentials.

## Checks

| Command | What it checks |
| --- | --- |
| `npm test` | SQLite API, Cedar permissions, stock conservation, receipts and DynamoDB conditional writes against a local emulator |
| `npm run test:burst` | 25 simultaneous local requests for 12 blankets. Expect 1 accepted claim and 24 conflicts. |
| `npm run build:aws` | Builds both ZIP files under `.deploy/` and checks that the packaged Lambda starts. No deployment occurs. |
| `npm run test:mobile` | Edge, Firefox and WebKit at 320×568, 360×780, 390×844 and 430×932. Exercises English and Hindi, lost replies, route estimates and fallback, rerouting, partial receipts and history. |

Install Microsoft Edge and run `npx playwright-core install firefox webkit` after `npm ci`. Run all cases with `npm run test:mobile`, or select engines with `npm run test:mobile -- firefox webkit`. The test uses an in-memory SQLite server, intercepts OSRM responses and blocks other external requests. It simulates a timeout by discarding the first successful reservation response. A successful retry must use the identical body and leave only one pickup.

These tests use touch-enabled browser viewports on a computer. Firefox uses a resized viewport without mobile device emulation. On Windows, Firefox loopback requests go through Playwright's HTTP client to the same local server. Set `FIREFOX_LOCAL_RELAY=0` to exercise direct Firefox networking, or `1` to enable the relay on another platform. The suite does not certify physical devices or Safari on iOS.

## Reservation retries

Each new reservation form submission carries a UUID in `claimId`. The browser makes one automatic retry for a missing or unreadable response or HTTP 502, 503 or 504. Both attempts use the same request body. If the result is still unknown, refresh and check the existing pickups before trying again. Other actions do not retry automatically.

The server stores the original request details on the reservation. An identical retry by the original browser returns the current board with `replayed: true` and skips the write. Changing the volunteer, alias, pickup, destination or quantity with the same ID returns 409. Split and returned pickups keep the original metadata. Legacy clients that omit the ID do not get replay detection. Different UUIDs represent separate intentions. The request version and conditional write still guard against stale stock.

The [AWS staging test plan](aws-staging-test.md) describes independent verification. Automated tests use a local DynamoDB emulator and inject failures before and after a write.

## Application layout

[Browser code](../public/) posts JSON to `/api`. The [local HTTP server](../src/server.js) and [Lambda handler](../src/lambda.js) call the same [drive logic](../src/drive.js). The browser and server share [distance calculations](../src/locations.js). Only the browser assets and shared location module are published to Amplify.

```mermaid
flowchart LR
  B[Browser] --> A[API Gateway]
  A --> L[Lambda]
  B --> S[Local HTTP server]
  L --> C[Cedar and drive rules]
  S --> C
  C -->|AWS| D[(DynamoDB)]
  C -->|Local| Q[(SQLite)]
```

The server resolves the link type and compares a browser ID with the stored claimant. [Cedar policies](../src/rules.cedar) authorize actions before the server validates quantities and destinations. Responses omit raw claimant IDs.

SQLite uses `BEGIN IMMEDIATE` around a drive change. DynamoDB uses a consistent read and a conditional write on the saved version. A stale update returns HTTP 409 so the volunteer can review the latest state.

## Docker

```sh
docker build -t warmrelay .
docker run -d --name warmrelay --restart unless-stopped -p 127.0.0.1:3000:3000 -v warmrelay-data:/data warmrelay
```

Use a single replica and a writable persistent volume. Before exposing the app, configure an HTTPS reverse proxy and limit drive creation. Test a reservation and restart the container to verify persistence. Back up the database while stopped. The container recipe has not been tested here.

## Credits

Direct packages and their declared licenses include [Cedar WASM](https://github.com/cedar-policy/cedar), the AWS SDK for JavaScript DynamoDB client and dynalite (Apache-2.0), plus esbuild and fflate (MIT). The lockfile records versions. The README banner reuses the application’s original delivery van illustration. OpenAI Codex helped with design, code, tests, writing and demo production. Playwright drove Edge for testing and capture. Leaflet 1.9.4 (BSD-2-Clause) draws maps. Kokoro provided synthetic narration and FFmpeg encoded the film.
