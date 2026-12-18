import { defineFunction } from "@aws-amplify/backend";

export const parseRulesFn = defineFunction({ name: "shaadi-parse-rules", entry: "./handler.ts", timeoutSeconds: 20 });
