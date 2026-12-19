# WarmRelay · live AWS demonstration

The film uses a fictional sample drive on the public deployment, three isolated browser profiles and offline Windows narration. It cuts between profiles, shortens waits and holds key frames. The AWS slide formats selected fields from the Amplify, Lambda and DynamoDB CLI responses for this run. The UI receipt is a read-back, not a shelter signature.

| Start | Screen | Narration |
|---|---|---|
| 00:00 | Cold open | In Delhi, two volunteers see the same request for twelve blankets. What happens if both promise to bring them? |
| 00:09 | Sample drive | WarmRelay helps a campus group coordinate winter donations. This is a fictional drive running on the live site. |
| 00:18 | Coordinator invitation | The coordinator shares a volunteer link. The campus gate has eighteen blankets and eight jackets. Each has its own count. |
| 00:29 | Asha selects River shelter | Asha chooses twelve blankets for River Shelter. Requests in the pickup neighbourhood appear first. |
| 00:37 | Stock reserved | Watch the blanket count. Six are available. Twelve are assigned. Nothing has been delivered yet. |
| 00:47 | Dev tries a stale claim | Dev still has an old page open. He tries to reserve those same twelve. The server rejects his claim. |
| 00:57 | Dev refreshes | After refreshing, Dev sees Asha already has the pickup. Only her browser can confirm her delivery. |
| 01:06 | Coordinator revises request | On the way, Asha gets a call. River Shelter now needs only four blankets. The coordinator updates the total. |
| 01:17 | Items held in transit | Eight blankets need another destination. They stay with Asha. Counting them as campus stock would promise them twice. |
| 01:27 | Asha reviews the split | WarmRelay suggests three for the urgent community hall and five for the station. Asha reviews both stops. |
| 01:36 | Atomic reassignment | One acceptance saves both changes together. If either request changes first, the whole proposal must be reviewed again. |
| 01:46 | Three handoffs | At each stop, Asha marks a separate handoff. These are reports from the volunteer. A shelter signature is not required. |
| 01:57 | Coordinator reconciles stock | The coordinator reloads. Twelve blankets delivered, six still available, and all eight jackets untouched. |
| 02:07 | AWS receipt | Amplify hosts the site. API Gateway calls Lambda, where Cedar checks permissions. The receipt shows drive revision seven. |
| 02:19 | AWS CLI results | These are selected AWS command line results. DynamoDB confirms revision seven. A conditional write prevents competing updates from overwriting each other. |
| 02:32 | Final count | One request changed on the road. All twelve blankets are accounted for. That is the promise of WarmRelay. |
