# WarmRelay

**[Open WarmRelay on AWS](https://main.d320cdfa4o1wpc.amplifyapp.com)** · Choose **Explore a sample drive** to try a private copy with fictional data. Keep private drive links out of public posts.

Two volunteers can see the same twelve blankets in a group chat and both promise them. WarmRelay lets one reserve them and tells the other when the count has changed. The coordinator sees reservations separately from reported deliveries.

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
4. Release to restore both counts or confirm delivery. Refresh the coordinator page. Delivery is self-reported.

## Changing shelter needs

Post blankets and jackets separately with a neighbourhood. The destination selector shows matching items and puts same-neighbourhood requests first using case-insensitive text matching. This is a locality filter, not GPS distance. Older entries default to Local and Blankets.

In the sample, reserve eight blankets for River shelter. Choose Edit need and set the remaining total to three, including assigned items but excluding completed deliveries. Five items now need rerouting. The volunteer can redirect them to Station night home or confirm their physical return. If only part fits, the balance stays assigned. Never confirm a return before stock is back.

The oldest reservations retain priority. Version checks reject stale edits. The server blocks delivery to an invalidated destination immediately. Visible pages with reserved pickups check for changes every ten seconds and prompt for refresh. Refresh manually for other changes.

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

POST /api accepts JSON. create returns a coordinator key. For view, post, claim, release and deliver the server resolves a random link key. It derives coordinator status and compares a browser UUID against the stored claimant. Raw claimant IDs are omitted from responses. Cedar evaluates rules.cedar on existing-drive operations. BEGIN IMMEDIATE covers reading the snapshot, checking quantities and writing the updated ledger. Only reserved runs can close. A release restores both counts. Each drive stores stock, outstanding needs and pickup history. Urgent requests sort first. Refresh explicitly to see other volunteers’ changes.

[AWS open-source Cedar](https://github.com/cedar-policy/cedar) runs locally via @cedar-policy/cedar-wasm 4.16.0 (Apache-2.0). No cloud calls, region, IAM grants or AWS charges. Run npm test to see Cedar decisions including denied inventory edits and unauthorized delivery. Tests cover racing requests, invalid counts, release and double confirmation. Original HTML, CSS, JavaScript and SVG built with OpenAI Codex. Demo uses Edge, Playwright, Windows speech synthesis and FFmpeg.

## Alternative local Docker setup

On one persistent Docker host run

    docker build -t warmrelay .
    docker run -d --name warmrelay --restart unless-stopped -p 127.0.0.1:3000:3000 -v warmrelay-data:/data warmrelay

Point an HTTPS reverse proxy at 127.0.0.1:3000. Use one replica and a writable persistent volume. Repeat the race over HTTPS and restart the container to verify storage. Container recipe untested. Hosting may cost money.

Designed for small trusted groups. URLs act as bearer credentials. Anyone with an invite can reserve stock. Use aliases, never beneficiary details. Clearing browser storage loses pickup ownership. A coordinator can release stranded pickups. No link rotation, identity verification or automated expiry. Restrict access and rate-limit creation at the proxy before internet exposure. Back up the database while stopped.

[Submission and checklist](SUBMISSION.md) · [Narration and storyboard](DEMO.md)
