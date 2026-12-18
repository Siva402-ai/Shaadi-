import { DynamoDBClient, GetItemCommand, ScanCommand } from "@aws-sdk/client-dynamodb";
import { fromItem } from "../shared/ddb_helpers";

const ddb = new DynamoDBClient({});

export const handler = async (event: {
  runId: string;
  eventId: string;
  changeIds: string[];
  approvalThreshold: number;
}) => {
  const eventTbl = process.env.EVENT_TABLE!;
  const planTbl = process.env.PLAN_VERSION_TABLE!;
  const rsvpTbl = process.env.RSVP_CHANGE_TABLE!;
  const bucket = process.env.ARTIFACTS_BUCKET!;

  const evtRes = await ddb.send(new GetItemCommand({ TableName: eventTbl, Key: { id: { S: event.eventId } } }));
  const evt = fromItem(evtRes.Item);
  const activeVer = Number(evt.activeVersion ?? 1);

  const plansRes = await ddb.send(
    new ScanCommand({
      TableName: planTbl,
      FilterExpression: "eventId = :eid AND versionNumber = :vn",
      ExpressionAttributeValues: { ":eid": { S: event.eventId }, ":vn": { N: String(activeVer) } },
    })
  );
  const latestPlan = fromItem((plansRes.Items || [])[0]);
  const basePlanKey = String(latestPlan.planS3Key || `runs/${event.eventId}/latest/plan.json`);
  const preChangeProblemKey = `runs/${event.eventId}/latest/problem.json`;

  const changes: unknown[] = [];
  for (const cid of event.changeIds || []) {
    const cr = await ddb.send(new GetItemCommand({ TableName: rsvpTbl, Key: { id: { S: cid } } }));
    if (cr.Item) {
      const cObj = fromItem(cr.Item);
      const payload = typeof cObj.payloadJson === "string" ? JSON.parse(cObj.payloadJson) : cObj.payloadJson || {};
      changes.push({ changeId: cid, changeType: cObj.changeType, ...payload });
    }
  }

  return {
    s3Bucket: bucket,
    preChangeProblemKey,
    basePlanKey,
    changes,
    approvalThreshold: event.approvalThreshold ?? 4,
    levelIndex: 0,
  };
};
