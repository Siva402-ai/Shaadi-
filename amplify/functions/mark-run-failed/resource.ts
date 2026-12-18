import { defineFunction } from "@aws-amplify/backend";
export const markRunFailedFn = defineFunction({ name: "shaadi-mark-run-failed", entry: "./handler.ts", timeoutSeconds: 15 });
