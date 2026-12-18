import { defineAuth } from "@aws-amplify/backend";

/**
 * Cognito User Pool authentication with event collaboration roles:
 * - Planner: full read/write over Event, Venue, Parties, Guests, Rules, Solve/Repair runs
 * - FamilyViewer: read-only access to seating plan & family summaries
 */
export const auth = defineAuth({
  loginWith: {
    email: true,
  },
  groups: ["Planner", "FamilyViewer"],
});
