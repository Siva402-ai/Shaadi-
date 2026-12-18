import { DynamoDBClient, GetItemCommand } from "@aws-sdk/client-dynamodb";
import { SFNClient, SendTaskSuccessCommand } from "@aws-sdk/client-sfn";
import type { Schema } from "../../data/resource";
import { fromItem } from "../shared/ddb_helpers";

const ddb = new DynamoDBClient({});
const sfn = new SFNClient({});

export const handler: Schema["chooseRelaxation"]["functionHandler"] = async (event) => {
  const { runId, relaxationJson } = event.arguments;
  const runTbl = process.env.SOLVE_RUN_TABLE!;

  const runRes = await ddb.send(new GetItemCommand({ TableName: runTbl, Key: { id: { S: runId } } }));
  const runObj = fromItem(runRes.Item);
  const taskToken = String(runObj.taskToken || "");
  if (!taskToken) {
    throw new Error(`SolveRun ${runId} is not awaiting relaxation choice.`);
  }

  await sfn.send(
    new SendTaskSuccessCommand({
      taskToken,
      output: relaxationJson,
    })
  );

  return {
    runId,
    ok: true,
    message: "Relaxation choice submitted to Step Functions.",
  };
};
