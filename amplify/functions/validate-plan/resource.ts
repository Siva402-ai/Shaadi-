import { defineFunction } from "@aws-amplify/backend";

export const validatePlanFn = defineFunction({ name: "shaadi-validate-plan", entry: "./handler.ts", timeoutSeconds: 20 });
