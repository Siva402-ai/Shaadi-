import { defineFunction } from "@aws-amplify/backend";

export const submitRsvpFn = defineFunction({ name: "shaadi-submit-rsvp", entry: "./handler.ts", timeoutSeconds: 20 });
