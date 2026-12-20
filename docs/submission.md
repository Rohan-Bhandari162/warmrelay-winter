# Winter Hacks submission

## Short write-up

[Try the deployed app](https://main.d320cdfa4o1wpc.amplifyapp.com) · [Source code](https://github.com/Rohan-Bhandari162/warmrelay-winter)

On a cold evening a student volunteer needs to know whether the blankets at the campus gate are still available. A message saying “I can take them” can arrive too late. WarmRelay gives the coordinator a private drive and volunteers a shared pickup link for blankets and jackets. A claim reserves both the donated quantity and the shelter’s outstanding request. If a shelter reduces its request, the volunteer can reroute excess items while they stay off the shelf.

Volunteers can switch between English and Hindi. A map shows the proposed stops and straight-line distances from the pickup point. Matching still works by neighbourhood when coordinates are missing. The coordinator sends each shelter a single-use receipt link. If five blankets were reported and only four arrived, the missing blanket reopens demand without going back on the shelf until its return is checked.

AWS Amplify Hosting serves the site. API Gateway sends requests to AWS Lambda, where Cedar checks who can change each pickup. A conditional write to Amazon DynamoDB reserves stock and updates the shelter request together. If two volunteers claim the same bundle, only the first write succeeds. The application runs in Mumbai. The sample drive uses fictional data. AI coding tool used — OpenAI Codex for design, implementation, testing and submission materials.

## Selection

Engineering estimates from 1 to 5. Columns cover impact, originality, emotion, feasibility, AWS fit, technical depth, UX, dependency reliability, demo and engineering appeal. Weights are 18, 14, 6, 16, 14, 6, 6, 8, 7 and 5 percent respectively.

|Idea|I|O|E|F|AWS|T|UX|R|D|Eng|Key constraint|
|---|---|---|---|---|---|---|---|---|---|---|---|
|Fog Mode|5|4|4|2|4|4|4|2|4|4|Patchy train updates|
|Shaadi Seating Solver|3|4|4|4|3|5|5|5|5|5|Disruptive replanning|
|Clear Air Window|5|3|3|3|3|4|4|2|4|4|Uneven station coverage|
|Andaaz Se|4|5|5|2|5|5|5|2|5|5|Matching gestures to speech|
|Blanket Run|5|4|5|5|5|4|4|5|5|5|Duplicate promises|
|Secret Santa|3|2|4|5|5|4|4|5|4|4|Repairing private assignments|

## Recording and submission

Use the local file WarmRelay-Winter.mp4 (2:12). At 01:00 the volunteer reviews the mapped split. At 01:28 a shelter records a shortage. At 01:53 selected AWS CLI results show the revision moving from 13 to 14 after the return. Narration uses locally generated Kokoro speech. The six profiles and public meeting points are fictional examples. See the [demo walkthrough](demo/README.md) for timings. Keep private links out of frame.

- [ ] Confirm check-in and AWS Builder Center student verification for each member. Check the earlier verification timing in fast-track section 06 and 2027/2028 eligibility separately.
- [ ] Review narration and check the public repository signed out.
- [ ] Upload the under-three-minute MP4 to YouTube unlisted or public. Test signed out.
- [ ] Paste repository URL, YouTube link and write-up into the event form once per team. Target 21:30 IST on December 20, 2026. Save confirmation and stop development by the deadline.

[Schedule](https://www.wemakedevs.org/aws/winter) · [Rules](https://www.wemakedevs.org/aws/winter/rules)
