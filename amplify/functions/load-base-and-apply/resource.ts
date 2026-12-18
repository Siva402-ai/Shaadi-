import { defineFunction } from "@aws-amplify/backend";
export const loadBaseAndApplyFn = defineFunction({ name: "shaadi-load-base-and-apply", entry: "./handler.ts", timeoutSeconds: 20 });
