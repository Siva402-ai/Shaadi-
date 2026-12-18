import { DynamoDBClient, GetItemCommand } from "@aws-sdk/client-dynamodb";
import { SFNClient, SendTaskSuccessCommand } from "@aws-sdk/client-sfn";
import type { Schema } from "../../data/resource";
import { fromItem } from "../shared/ddb_helpers";

const ddb = new DynamoDBClient({});
const sfn = new SFNClient({});

export const handler: Schema["approveRepair"]["functionHandler"] = async (event) => {
  const { eventId, runId, baseVersion, approved } = event.arguments;
  const eventTbl = process.env.EVENT_TABLE!;
  const runTbl = process.env.SOLVE_RUN_TABLE!;

  const evtRes = await ddb.send(new GetItemCommand({ TableName: eventTbl, Key: { id: { S: eventId } } }));
  const evt = fromItem(evtRes.Item);
  const currentVer = Number(evt.activeVersion ?? 0);
  if (approved && currentVer !== baseVersion) {
    throw new Error(`Optimistic lock mismatch: activeVersion=${currentVer}, expected=${baseVersion}`);
  }

  const runRes = await ddb.send(new GetItemCommand({ TableName: runTbl, Key: { id: { S: runId } } }));
  const runObj = fromItem(runRes.Item);
  const taskToken = String(runObj.taskToken || "");
  if (!taskToken) {
    throw new Error(`SolveRun ${runId} has no active taskToken awaiting approval.`);
  }

  await sfn.send(
    new SendTaskSuccessCommand({
      taskToken,
      output: JSON.stringify({ approved, baseVersion, decidedAt: new Date().toISOString() }),
    })
  );

  return {
    runId,
    ok: true,
    message: approved ? "Repair approved; persisting new plan version." : "Repair rejected by host.",
  };
};
