import { defineFunction } from "@aws-amplify/backend";
export const persistPlanFn = defineFunction({ name: "shaadi-persist-plan", entry: "./handler.ts", timeoutSeconds: 20 });
