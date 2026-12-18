import { defineFunction } from "@aws-amplify/backend";
export const stepTokenBridgeFn = defineFunction({ name: "shaadi-step-token-bridge", entry: "./handler.ts", timeoutSeconds: 15 });
