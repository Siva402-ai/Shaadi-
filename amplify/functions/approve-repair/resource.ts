import { defineFunction } from "@aws-amplify/backend";

export const approveRepairFn = defineFunction({ name: "shaadi-approve-repair", entry: "./handler.ts", timeoutSeconds: 15 });
