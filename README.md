[![WarmRelay — One pickup. One promise.](docs/images/warmrelay.svg)](https://main.d320cdfa4o1wpc.amplifyapp.com)

<p align="center">
  <a href="https://main.d320cdfa4o1wpc.amplifyapp.com"><strong>Try WarmRelay ↗</strong></a> &nbsp; · &nbsp;
  <a href="docs/demo/README.md">Demo walkthrough</a> &nbsp; · &nbsp;
  <a href="docs/images/hindi-mobile.png">हिन्दी preview</a> &nbsp; · &nbsp;
  <a href="cloud/README.md">Deploy on AWS</a>
</p>

# WarmRelay

WarmRelay helps volunteer groups deliver donated blankets and jackets to shelters. Volunteers reserve what they can carry, change destinations when a shelter needs less, and see how much each shelter actually received.

Built for **WeMakeDevs × AWS Winter Hacks** around the Blanket Run challenge. Available in English and Hindi.

## Try a winter drive

Open the [live app](https://main.d320cdfa4o1wpc.amplifyapp.com) and choose **Explore a sample drive**. You get a fresh drive with fictional data. No account or location permission is needed.

1. **Reserve 12 blankets** from Campus gate for River shelter. Six stay available at the gate.
2. Under **Shelter needs**, choose **Edit need** for River shelter and change the total to **4**.
3. **Review the other 8 blankets.** WarmRelay suggests 3 for Community hall and 5 for Station night home. They stay with the volunteer while you decide.

![A volunteer reviews two suggested stops for eight blankets after River shelter reduces its request](docs/images/route-change.jpg)

Follow the [full handoff walkthrough](docs/drive-guide.md) to try a duplicate reservation, a partial delivery and a checked return.

## How the counts stay accurate

| When this happens | What WarmRelay does |
| --- | --- |
| Two volunteers reserve the same bundle | Accepts one reservation and asks the other volunteer to refresh. |
| A shelter revises its request mid-trip | Keeps the excess with the volunteer and checks all proposed stops again before saving. |
| A volunteer reports 5 blankets and the shelter counts 4 | Reopens the request for 1 blanket. It only goes back into stock after a coordinator confirms its return. |

AWS Amplify hosts the site. API Gateway sends requests to Lambda, where Cedar checks permissions. A conditional write to DynamoDB updates inventory, shelter demand and pickup history together.

[See the recorded AWS results](docs/demo/README.md#what-changed-in-dynamodb) · [Read the deployment guide](cloud/README.md)

### Trip planning and reliability

[Trip planning](docs/drive-guide.md#planning-a-trip) includes optional road travel estimates and request timestamps. Reservation IDs protect against duplicate pickups after a lost reply. The [mobile suite](docs/development.md#checks) covers four screen sizes in Edge, Firefox and WebKit. The [staging test plan](docs/aws-staging-test.md) lists how to verify reservations separately on AWS.

## Run locally

Use Node.js 24 or 26 and npm. The local version uses SQLite and needs no AWS credentials.

```sh
npm ci
npm test
npm start
```

Open [localhost:3000](http://127.0.0.1:3000). See the [development guide](docs/development.md) for configuration, Docker and additional tests.

## Explore the repository

| Folder | Contents |
| --- | --- |
| [public/](public/) | Browser interface, language switch and interactive maps |
| [src/](src/) | Drive rules, Cedar policies, distance calculations, local server and Lambda handler |
| [tests/](tests/) | Inventory, permissions, concurrency and mobile checks |
| [cloud/](cloud/) | CloudFormation template, build scripts and Windows deployment launcher |
| [docs/](docs/) | Drive guide, demo evidence, testing instructions and submission materials |

**Keep drive links private.** Anyone with a valid link can use the access it grants. Use aliases and public meeting points. Read the [sharing guide](docs/drive-guide.md#sharing-and-privacy) before running a real drive.

[Volunteer feedback exercise](docs/volunteer-test.md) · [Project credits](docs/development.md#credits)
