import type { Schema } from "../../data/resource";
import { parseRulesWithBedrockOrFallback } from "../shared/rule_parser";

export const handler: Schema["parseRulesWithBedrock"]["functionHandler"] = async (event) => {
  const parsed = await parseRulesWithBedrockOrFallback(event.arguments.promptText);
  return JSON.stringify(parsed);
};
