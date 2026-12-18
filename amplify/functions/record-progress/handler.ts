import { DynamoDBClient, UpdateItemCommand } from "@aws-sdk/client-dynamodb";

const ddb = new DynamoDBClient({});

export const handler = async (event: {
  runId: string;
  eventId: string;
  stage: string;
  status: string;
}) => {
  const runTbl = process.env.SOLVE_RUN_TABLE!;
  const now = new Date().toISOString();
  await ddb.send(
    new UpdateItemCommand({
      TableName: runTbl,
      Key: { id: { S: event.runId } },
      UpdateExpression: "SET stage = :st, #s = :status, updatedAt = :u",
      ExpressionAttributeNames: { "#s": "status" },
      ExpressionAttributeValues: {
        ":st": { S: event.stage },
        ":status": { S: event.status },
        ":u": { S: now },
      },
    })
  );
  return { ok: true, stage: event.stage };
};
