import { defineStorage } from "@aws-amplify/backend";

/**
 * Private encrypted S3 bucket for large solver problem/plan JSON artifacts,
 * guest CSV imports, and exported PDFs/CSVs.
 */
export const storage = defineStorage({
  name: "shaadiArtifacts",
  access: (allow) => ({
    "runs/*": [
      allow.groups(["Planner"]).to(["read", "write", "delete"]),
      allow.groups(["FamilyViewer"]).to(["read"]),
    ],
    "imports/*": [allow.groups(["Planner"]).to(["read", "write", "delete"])],
    "exports/*": [
      allow.groups(["Planner"]).to(["read", "write", "delete"]),
      allow.groups(["FamilyViewer"]).to(["read"]),
    ],
  }),
});
