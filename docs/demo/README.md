# WarmRelay · live AWS demonstration

[Live app](https://main.d320cdfa4o1wpc.amplifyapp.com) · [Reproduce the handoffs](../drive-guide.md) · [Current captions](WarmRelay-Winter.srt)

## Local preview cut

The separate local file `WarmRelay-Preview.mp4` (2:31) retains the original AWS example below. It adds two narrated scenes from local testing. [Preview captions](WarmRelay-Preview.srt) accompany this version.

| Start | Evidence | Scope |
| --- | --- | --- |
| 02:12 | [Sample mobile route](../images/trip-preview.png) with the request timestamp, 1.1 km straight line and 1.8 km by road | Local Edge viewport with a real OSRM response for fictional public pins. About four minutes by car, excluding traffic. |
| 02:21 | One 3-blanket pickup after a lost reply and six simultaneous retries. 15 available and 9 still needed. | [Lambda handler and local DynamoDB emulator](../../tests/cloud.test.js). The [staging plan](../aws-staging-test.md) is pending. |

## Recorded AWS walkthrough

The film uses a fictional sample drive on the public deployment, six isolated browser profiles and locally generated Kokoro narration. It cuts between profiles, shortens waits and holds key frames. The AWS slide formats selected fields from the Amplify, Lambda and DynamoDB CLI responses for this run. The receipt links acknowledge quantities, without verifying the real-world identity of their holders.

| Start | Screen | Narration |
|---|---|---|
| 00:00 | Cold open | Imagine it’s a cold evening in Delhi. A shelter asks for twelve blankets, and two volunteers both say, “I’ll take them.” |
| 00:08 | Sample drive | They’re both trying to help. But what if they’re counting on the same twelve blankets? |
| 00:12 | Coordinator invitation | That’s why we built WarmRelay. Let me show you with a sample drive. We’ve got eighteen blankets and eight jackets at the campus gate. |
| 00:20 | Asha selects River shelter | Here’s Asha. She can see the straight-line distance to each shelter. River Shelter’s closest, so she takes all twelve. |
| 00:28 | Stock reserved | See that? We’re down to six available. The other twelve are with Asha. Nobody’s confirmed a delivery yet. |
| 00:35 | Dev tries a stale claim | Now Dev’s still looking at the old page. He tries to pick up those same blankets. And there’s the warning. |
| 00:41 | Dev refreshes | He refreshes, sees Asha’s already on it, and saves himself a trip to the gate. |
| 00:47 | Coordinator revises request | But halfway there, Asha gets a call. “Actually, we’ve had another donation. We only need four now.” |
| 00:54 | Items held in transit | So where do the other eight go? Well, they’re still with Asha. We can’t promise them to someone back on campus. |
| 01:00 | Asha reviews the split | The community hall urgently needs three. The shelter by the station can take the other five. That works for Asha. |
| 01:08 | Atomic reassignment | She accepts both stops together. If either request has changed, she’ll see a new plan before committing. |
| 01:14 | Three reports | Now, Asha’s made all three stops. But there’s a difference between “I dropped it off” and “We got it.” |
| 01:21 | Private shelter links | So the coordinator sends each shelter a private link. It works once, and Asha can’t sign off on her own delivery. |
| 01:28 | Shelter receipt | And look at this. The station was expecting five blankets. They counted four. That missing blanket goes back on their request. |
| 01:36 | Resolve discrepancy | It turns out one blanket came back to the gate. Only after the coordinator checks it in does it show up as available again. |
| 01:44 | AWS receipt | Let me show you what’s happening behind the scenes. AWS Amplify hosts the site. API Gateway calls Lambda, where Cedar checks permissions. |
| 01:53 | AWS CLI results | And here’s that same drive in DynamoDB. Revision fourteen. If two people try to change the same version, only one update goes through. |
| 02:02 | Final count | So, eleven blankets confirmed by shelters. Seven at the gate. We know where all eighteen are, even after the plan changed. |

## What changed in DynamoDB

In the live fictional drive, the shelter counted four blankets out of five. The coordinator checked that the missing blanket had come back to Campus gate. We read the same DynamoDB item with consistent reads on each side of that return. Its revision increased from 13 to 14. The final board showed 11 blankets confirmed and 7 available. All 8 jackets remained available. This demonstrates one test run. The concurrent write tests are separate.

![Selected AWS CLI fields from the demo drive](../images/aws-revision.jpg)

[Earlier cut captions](WarmRelay-AWS.srt) · [Mobile Hindi split preview](../images/hindi-mobile.png) · [Volunteer test guide](../volunteer-test.md)
