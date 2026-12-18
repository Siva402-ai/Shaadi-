import { DynamoDBClient, UpdateItemCommand } from "@aws-sdk/client-dynamodb";
import { GetObjectCommand, S3Client } from "@aws-sdk/client-s3";

const ddb = new DynamoDBClient({});
const s3 = new S3Client({});

export const handler = async (event: {
  taskToken: string;
  runId: string;
  eventId: string;
  s3Bucket: string;
  diagnosisKey?: string;
  diff?: unknown;
}) => {
  const runTbl = process.env.SOLVE_RUN_TABLE!;
  const now = new Date().toISOString();

  if (event.diagnosisKey) {
    const obj = await s3.send(new GetObjectCommand({ Bucket: event.s3Bucket, Key: event.diagnosisKey }));
    const diagJson = await obj.Body!.transformToString("utf-8");
    await ddb.send(
      new UpdateItemCommand({
        TableName: runTbl,
        Key: { id: { S: event.runId } },
        UpdateExpression: "SET taskToken = :tt, #s = :st, stage = :sg, pendingDiagnosisJson = :dj, updatedAt = :u",
        ExpressionAttributeNames: { "#s": "status" },
        ExpressionAttributeValues: {
          ":tt": { S: event.taskToken },
          ":st": { S: "WAITING_RELAXATION" },
          ":sg": { S: "AWAITING_RELAXATION_CHOICE" },
          ":dj": { S: diagJson },
          ":u": { S: now },
        },
      })
    );
    return { waiting: "RELAXATION" };
  }

  await ddb.send(
    new UpdateItemCommand({
      TableName: runTbl,
      Key: { id: { S: event.runId } },
      UpdateExpression: "SET taskToken = :tt, #s = :st, stage = :sg, pendingDiffJson = :df, updatedAt = :u",
      ExpressionAttributeNames: { "#s": "status" },
      ExpressionAttributeValues: {
        ":tt": { S: event.taskToken },
        ":st": { S: "WAITING_APPROVAL" },
        ":sg": { S: "AWAITING_HOST_APPROVAL" },
        ":df": { S: JSON.stringify(event.diff || {}) },
        ":u": { S: now },
      },
    })
  );
  return { waiting: "APPROVAL" };
};
