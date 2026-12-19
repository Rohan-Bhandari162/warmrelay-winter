# WarmRelay · live AWS demonstration

The film uses a fictional sample drive on the public deployment, six isolated browser profiles and offline Windows narration. It cuts between profiles, shortens waits and holds key frames. The AWS slide formats selected fields from the Amplify, Lambda and DynamoDB CLI responses for this run. The receipt links acknowledge quantities, without verifying the real-world identity of their holders.

| Start | Screen | Narration |
|---|---|---|
| 00:00 | Cold open | In Delhi, two volunteers see the same request for twelve blankets. What happens if both promise to bring them? |
| 00:08 | Sample drive | WarmRelay helps a campus group coordinate winter donations. This is a fictional drive running on the live site. |
| 00:17 | Coordinator invitation | The coordinator shares a volunteer link. The campus gate has eighteen blankets and eight jackets. Each has its own count. |
| 00:27 | Asha selects River shelter | Asha sees straight line distances from the pickup point. She reserves twelve blankets for the nearest shelter. |
| 00:35 | Stock reserved | Watch the blanket count. Six are available. Twelve are assigned. Nothing has been delivered yet. |
| 00:44 | Dev tries a stale claim | Dev still has an old page open. He tries to reserve those same twelve. The server rejects his claim. |
| 00:53 | Dev refreshes | Dev refreshes. Asha has the pickup. He cannot report a drop off for her. |
| 01:01 | Coordinator revises request | On the way, Asha gets a call. River Shelter now needs only four blankets. The coordinator updates the total. |
| 01:10 | Items held in transit | Eight blankets need another destination. They stay with Asha. Counting them as campus stock would promise them twice. |
| 01:20 | Asha reviews the split | WarmRelay suggests three for the urgent community hall and five for the station. Asha reviews both stops. |
| 01:28 | Atomic reassignment | One acceptance saves both changes together. If either request changes first, the whole proposal must be reviewed again. |
| 01:38 | Three reports | Asha reports three drop offs. All twelve blankets are awaiting receipts. None count as confirmed yet. |
| 01:47 | Private shelter links | The coordinator sends a private, single use link directly to each shelter. The volunteer cannot sign her own receipt. |
| 01:56 | Shelter receipt | The station counts four blankets instead of five. Its request reopens for one. The other shelters confirm their full deliveries. |
| 02:06 | Resolve discrepancy | The missing blanket stays disputed until the coordinator checks that it came back. Only then does available stock increase. |
| 02:15 | AWS receipt | Amplify hosts the site. API Gateway calls Lambda, where Cedar checks permissions. The drive has reached revision fourteen. |
| 02:26 | AWS CLI results | These selected AWS results show the live deployment. A consistent DynamoDB read confirms the same revision. |
| 02:35 | Final count | Eleven blankets confirmed by shelters. Seven at the gate. All eighteen accounted for. That is WarmRelay. |
