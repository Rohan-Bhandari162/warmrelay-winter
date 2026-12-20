# Deploy WarmRelay in Mumbai

This creates a public demo with an empty database. SQLite files, previous drive links and local volunteers' browser IDs are never uploaded. The site and API are public. Use fictional data for judging.

## Sign in and deploy

Use Node 24 or 26, npm and [AWS CLI v2 with browser login](https://docs.aws.amazon.com/cli/latest/userguide/cli-configure-sign-in.html). On Windows run [cloud/Deploy-WarmRelay.cmd](Deploy-WarmRelay.cmd). The launcher switches to the repository root, checks the warmrelay profile, prompts for sign-in if necessary, tests, packages, deploys and checks the result. Choose a deployment role in the intended account. Keep AWS credentials and sign-in links private.

For a fresh clone with AWS CLI on PATH, run these commands from the repository root.

    aws login --profile warmrelay --region ap-south-1
    npm ci
    npm test
    npm run build:aws
    npm run deploy:aws -- --validate
    npm run deploy:aws

The CLI defaults to profile warmrelay and region ap-south-1. Override AWS_PROFILE or AWS_REGION before running the npm commands if needed. Only the final command provisions resources. Use an account where you are authorized to deploy. Browser login requires SignInLocalDevelopmentAccess for an IAM identity. The deploying role needs CloudFormation validate, create/update, change-set, describe and event permissions for warmrelay-winter, management of the resources in stack.yaml including IAM role creation, inline policy management and iam:PassRole to Lambda, plus Lambda update/get configuration and Amplify create-deployment, start-deployment and get-job. The application role only reads and conditionally writes its own table and writes its own log streams.

For an existing stack with unchanged infrastructure, `npm run deploy:aws -- --code-only` updates Lambda code and the Amplify site without creating or updating the CloudFormation stack. Verification uses a fresh fictional sample and checks that replaying a reservation leaves the pickup count and drive version unchanged.

## What gets deployed

Amplify Hosting serves the browser files in [public/](../public/), the shared location module and Leaflet assets over HTTPS. API Gateway exposes POST /api. CORS allows the Amplify branch origin. Lambda runs the same Cedar and drive logic as the local server. DynamoDB uses a strongly consistent read and a conditional write on a revision number. Concurrent changes return HTTP 409. A random drive identifier serves as the partition key. New coordinator, volunteer and shelter links each carry a separate secret.

New posts and claims stop when the proposed snapshot reaches 300,000 bytes. This leaves space for in-flight changes below the 390,000-byte ceiling. A very large series of splits can still exhaust that space. Keep this prototype to small events. The drive footer shows the saved version. Expand **Troubleshooting reference** for the API request ID. A separate shelter link records the quantity received. Anyone with that link in another browser can submit it, so share it directly with the shelter.

CloudFormation provisions the infrastructure with a temporary 503 handler on first creation. The script uploads the packaged application directly to Lambda, checks its hash, then uploads a separate ZIP through Amplify's manual deployment API. No GitHub token or public S3 bucket is needed. Re-run the deployment after changes. Do not deploy the template alone. Lambda code is managed by the script separately from the stack.

The script checks the live HTML, API configuration, CORS, sample creation, claim, conflicting second claim, delivery and read-back. It leaves a fictional deployment-check drive. Recheck an existing deployment with `npm run deploy:aws -- --verify`. For a demo show Amplify's main branch, Lambda invocation metrics and the table revision changing. Hide account IDs, invite keys and snapshot contents.

## Limits and recovery

API Gateway targets five requests per second with a burst of ten. Throttles are best effort. The site has no user accounts, origin checks do not authenticate callers, and anyone can create a drive. Share private links only with trusted participants. Enable a billing alert in the account. Review [Amplify](https://aws.amazon.com/amplify/pricing/), [API Gateway](https://aws.amazon.com/api-gateway/pricing/), [Lambda](https://aws.amazon.com/lambda/pricing/), [CloudWatch](https://aws.amazon.com/cloudwatch/pricing/) and [DynamoDB](https://aws.amazon.com/dynamodb/pricing/on-demand/) pricing. Credits and free usage vary by account.

If login expires, run the launcher again. If CloudFormation reports failure, inspect the first failing resource in the stack Events tab. Resolve that specific permission or quota. If a first creation ended in ROLLBACK_COMPLETE, review the failed stack and remove it before retrying. For a successful stack with a failed upload, rerun the deployment. If CDN propagation is slow, run the verify command after a few minutes.

When finished, delete only the warmrelay-winter stack in the Mumbai CloudFormation console. Record the table name from Outputs first. A successful stack retains the DynamoDB table to prevent accidental data loss. Delete the retained table separately only when its contents are no longer needed. Stored data may still incur charges. End the CLI session with `aws logout --profile warmrelay`.
