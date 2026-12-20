# AWS staging test plan

**Status — planned, not executed on AWS.** This repository configures a production stack. The checks in [cloud.test.js](../tests/cloud.test.js) use the Lambda handler with a local DynamoDB emulator. The [mobile test](../tests/mobile-check.cjs) simulates losing a successful HTTP response.

## Before testing

1. Have the owner identify an existing staging account or environment, Amplify branch, API Gateway endpoint, Lambda version and DynamoDB table. Confirm that the staging build includes reservation IDs and that its Lambda points at a separate staging table. Verify the app's actual API destination before sending a request. Stop for missing, ambiguous, shared or production resources.
2. Confirm the allowed test window, test traffic and cleanup procedure. Use only the approved staging URL. Do not run the repository deployment launcher or its verification command for this test. Both target the configured WarmRelay stack. Obtain separate approval before deploying, changing production or creating resources.
3. Use separate browser contexts for the coordinator and each volunteer. Use only fictional samples and aliases. Disable automatic form resubmission in the harness except where a retry is specified. Keep all keys in memory. Record response status, latency, version, counts and a test case label. Redact URLs with fragments, keys, request bodies and browser IDs.
4. Start each case with a fresh sample. Verify **version 1**, 18 Campus gate blankets, 12 open at River shelter, 8 jackets, 6 open jacket requests and zero pickups. Abort on unexpected initial state. Wait between cases to stay under the approved rate. Treat throttling, timeouts without a verified outcome and unexpected errors as inconclusive.

## Request pattern

Use the real staging frontend from its allowed origin. Capture the two volunteer forms before either submits. For precise races, pause the outgoing claim requests using Playwright route interception and release them together. Forward to the staging endpoint unchanged. For retries, reuse the original serialized JSON, including the browser UUID, volunteer invite, reservation UUID and both versions. A new intentional reservation needs a new UUID.

```json
{
  "action": "claim",
  "key": "<volunteer invite>",
  "user": "<browser UUID>",
  "claimId": "<one UUID per reservation>",
  "stock": "<blanket stock ID>",
  "need": "<River shelter request ID>",
  "alias": "Example",
  "qty": 3,
  "requestVersion": 0,
  "stockVersion": 0
}
```

## Cases and acceptance criteria

| Case | Requests and fault | Expected result after a fresh view |
| --- | --- | --- |
| Two people, one bundle | Two different users and reservation IDs each request 12 at the same versions. Release both together. | One 200 and one 409. Version 2, 6 available, 0 open, one 12-blanket pickup. |
| Same request in flight twice | Send two identical 3-blanket requests together. Retry once more after both responses settle. | One new reservation. The overlapping copy can return 409 or a replay. Settled retry returns 200 and `replayed: true`. Version 2, 15 available, 9 open, one pickup for 3. |
| Timeout before forwarding | Abort the first intercepted claim for 3 with `route.abort('timedout')`. Let the app retry once. | Only the retry reaches staging. Version 2, 15 available, 9 open, one pickup for 3. |
| Timeout after commit | Forward a claim for 3 using `route.fetch()`, check the 200, then suppress the reply using `route.abort('timedout')`. Pass through the browser retry. | Identical request bodies. Retry reports an existing reservation. Version 2, 15 available, 9 open, same single pickup ID. |
| Changed payload | After a successful claim for 3, reuse its ID with quantity 2 or a different browser ID. | HTTP 409. No additional pickup or version change. |
| Late retry after return | Reserve 3, simulate physically returning all 3 and release the reservation. Resend the original claim unchanged. | Version 3, 18 available, 12 open, one released record and zero active pickups. |

Read back from a new coordinator page after every case. Compare both volunteer views after refresh. Independently verify the version on the staging table with a consistent read if the owner has granted read access. Check that jackets and unrelated shelters are unchanged. For these cases, available blankets plus active reservations must equal 18, and River's open demand plus its active reservations must equal 12.

Repeat each case three times on separate samples. Keep a result table with expected and observed counts, versions, conflict counts and unique pickup counts. Stop at the first duplicate or unexplained mismatch and retain only redacted evidence. Follow the environment owner's cleanup process for those samples. Never delete the table or stack as part of a test.

These fault injections simulate lost replies at the browser boundary. They do not measure actual AWS outage recovery, sustained capacity or latency under production load.
