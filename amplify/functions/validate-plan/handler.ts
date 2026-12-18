import { InvokeCommand, LambdaClient } from "@aws-sdk/client-lambda";
import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import crypto from "node:crypto";
import type { Schema } from "../../data/resource";

const lambdaClient = new LambdaClient({});
const s3 = new S3Client({});

export const handler: Schema["validatePlan"]["functionHandler"] = async (event) => {
  const { eventId, planJson } = event.arguments;
  const bucket = process.env.ARTIFACTS_BUCKET!;
  const pickBestArn = process.env.PICK_BEST_LAMBDA_ARN!;
  const latestProblemKey = `runs/${eventId}/latest/problem.json`;

  const candidateKey = `runs/${eventId}/manual_check_${crypto.randomUUID()}.json`;
  await s3.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: candidateKey,
      Body: planJson,
      ContentType: "application/json",
      ServerSideEncryption: "AES256",
    })
  );

  const resp = await lambdaClient.send(
    new InvokeCommand({
      FunctionName: pickBestArn,
      Payload: Buffer.from(
        JSON.stringify({
          s3Bucket: bucket,
          problemKey: latestProblemKey,
          candidates: [{ profile: "manual", planKey: candidateKey }],
        })
      ),
    })
  );

  const parsed = resp.Payload ? JSON.parse(Buffer.from(resp.Payload).toString("utf8")) : { feasible: false };
  return {
    valid: Boolean(parsed.feasible),
    violationsJson: JSON.stringify(parsed.violations || []),
  };
};
