import { defineFunction } from "@aws-amplify/backend";

export const chooseRelaxationFn = defineFunction({ name: "shaadi-choose-relaxation", entry: "./handler.ts", timeoutSeconds: 15 });
