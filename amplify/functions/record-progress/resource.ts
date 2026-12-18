import { defineFunction } from "@aws-amplify/backend";
export const recordProgressFn = defineFunction({ name: "shaadi-record-progress", entry: "./handler.ts", timeoutSeconds: 10 });
