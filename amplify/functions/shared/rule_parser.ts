import { BedrockRuntimeClient, InvokeModelCommand } from "@aws-sdk/client-bedrock-runtime";

export interface ParsedRulesDraft {
  source: "bedrock" | "deterministic";
  keepApart: Array<{ guestAName: string; guestBName: string; minTableDistance: number; reason: string }>;
  comfortRequests: Array<{ targetName: string; preference: string; nearHeater: boolean; awayFromDoor: boolean }>;
  mustSitTogether: Array<{ guestNames: string[]; reason: string }>;
  requiresHumanConfirmation: true;
}

export function deterministicParseRuleText(text: string): ParsedRulesDraft {
  const keepApart: ParsedRulesDraft["keepApart"] = [];
  const comfortRequests: ParsedRulesDraft["comfortRequests"] = [];
  const mustSitTogether: ParsedRulesDraft["mustSitTogether"] = [];

  const clauses = text.split(/[,.;\n]+/).map((c) => c.trim()).filter(Boolean);
  for (const clause of clauses) {
    const low = clause.toLowerCase();

    // e.g. "keep Ramesh uncle and Suresh uncle apart"
    const kaMatch = clause.match(/keep\s+(.+?)\s+and\s+(.+?)\s+(?:apart|separate)(?:.*?(\d+)\s+tables?)?/i);
    if (kaMatch) {
      keepApart.push({
        guestAName: kaMatch[1].trim(),
        guestBName: kaMatch[2].trim(),
        minTableDistance: kaMatch[3] ? Math.max(1, Number(kaMatch[3])) : 2,
        reason: clause,
      });
      continue;
    }

    // e.g. "seat X and Y together"
    const togMatch = clause.match(/(?:seat|keep|put)\s+(.+?)\s+and\s+(.+?)\s+together/i);
    if (togMatch) {
      mustSitTogether.push({
        guestNames: [togMatch[1].trim(), togMatch[2].trim()],
        reason: clause,
      });
      continue;
    }

    // e.g. "put dadi near the heater but away from the door"
    if (low.includes("heater") || low.includes("warm") || low.includes("away from") || low.includes("door")) {
      const targetMatch = clause.match(/(?:put|keep|seat)\s+([a-zA-Z0-9\s]+?)\s+(?:near|away|at|by)/i);
      comfortRequests.push({
        targetName: targetMatch ? targetMatch[1].trim() : "Elder / Cold-Sensitive Guest",
        preference: clause,
        nearHeater: low.includes("heater") || low.includes("warm"),
        awayFromDoor: low.includes("away from") && (low.includes("door") || low.includes("window") || low.includes("draught")),
      });
    }
  }

  return {
    source: "deterministic",
    keepApart,
    comfortRequests,
    mustSitTogether,
    requiresHumanConfirmation: true,
  };
}

export async function parseRulesWithBedrockOrFallback(promptText: string): Promise<ParsedRulesDraft> {
  const modelId = process.env.BEDROCK_MODEL_ID;
  if (!modelId) {
    return deterministicParseRuleText(promptText);
  }

  try {
    const client = new BedrockRuntimeClient({});
    const systemPrompt =
      "Extract wedding seating rules as strict JSON with keys keepApart, comfortRequests, mustSitTogether. Never invent guest names.";
    const res = await client.send(
      new InvokeModelCommand({
        modelId,
        contentType: "application/json",
        accept: "application/json",
        body: JSON.stringify({
          anthropic_version: "bedrock-2023-05-31",
          max_tokens: 600,
          system: systemPrompt,
          messages: [{ role: "user", content: promptText }],
        }),
      })
    );
    const body = JSON.parse(new TextDecoder().decode(res.body));
    const txt = body?.content?.[0]?.text || "{}";
    const jsonMatch = txt.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      return deterministicParseRuleText(promptText);
    }
    const parsed = JSON.parse(jsonMatch[0]);
    return {
      source: "bedrock",
      keepApart: Array.isArray(parsed.keepApart) ? parsed.keepApart : [],
      comfortRequests: Array.isArray(parsed.comfortRequests) ? parsed.comfortRequests : [],
      mustSitTogether: Array.isArray(parsed.mustSitTogether) ? parsed.mustSitTogether : [],
      requiresHumanConfirmation: true,
    };
  } catch {
    return deterministicParseRuleText(promptText);
  }
}
