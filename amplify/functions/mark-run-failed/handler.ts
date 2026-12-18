import { DynamoDBClient, UpdateItemCommand } from "@aws-sdk/client-dynamodb";

const ddb = new DynamoDBClient({});

export const handler = async (event: {
  runId: string;
  eventId: string;
  error?: unknown;
  errors?: string[];
}) => {
  const runTbl = process.env.SOLVE_RUN_TABLE!;
  const eventTbl = process.env.EVENT_TABLE!;
  const now = new Date().toISOString();
  const msg = event.errors ? event.errors.join("; ") : JSON.stringify(event.error || "Unknown workflow failure");

  await ddb.send(
    new UpdateItemCommand({
      TableName: runTbl,
      Key: { id: { S: event.runId } },
      UpdateExpression: "SET stage = :st, #s = :status, errorMessage = :msg, taskToken = :empty, updatedAt = :u",
      ExpressionAttributeNames: { "#s": "status" },
      ExpressionAttributeValues: {
        ":st": { S: "FAILED" },
        ":status": { S: "FAILED" },
        ":msg": { S: msg.slice(0, 1000) },
        ":empty": { S: "" },
        ":u": { S: now },
      },
    })
  );

  // Release event run lock so subsequent solves/repairs can proceed
  await ddb.send(
    new UpdateItemCommand({
      TableName: eventTbl,
      Key: { id: { S: event.eventId } },
      UpdateExpression: "SET activeRunId = :empty, updatedAt = :u",
      ExpressionAttributeValues: {
        ":empty": { S: "" },
        ":u": { S: now },
      },
    })
  );

  return { failedRecorded: true };
};
