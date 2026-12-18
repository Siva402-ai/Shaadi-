import { defineFunction } from "@aws-amplify/backend";

export const startSolveFn = defineFunction({ name: "shaadi-start-solve", entry: "./handler.ts", timeoutSeconds: 20 });
