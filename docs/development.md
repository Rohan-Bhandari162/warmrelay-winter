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
| `npm run test:mobile` | 360px English and Hindi flow, invite replacement, rerouting, partial receipt, history and missing location fallback |

The mobile check uses an installed copy of Microsoft Edge and Playwright Core. Install the optional runner with `npm install --no-save --package-lock=false playwright-core@1.66.1`. The test uses an in-memory database and blocks external requests.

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
