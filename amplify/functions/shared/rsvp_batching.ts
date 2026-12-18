/**
 * Pure concurrency & 60-second RSVP batching utilities shared by TS glue Lambdas and tests.
 */
export function computeRsvpWindowBucket(timestampMs: number = Date.now(), windowMs: number = 60_000): number {
  return Math.floor(timestampMs / windowMs);
}

export function buildEventLockCondition(): {
  ConditionExpression: string;
  ExpressionAttributeValues: Record<string, { S: string } | { NULL: boolean }>;
} {
  return {
    ConditionExpression: "attribute_not_exists(activeRunId) OR activeRunId = :empty",
    ExpressionAttributeValues: {
      ":empty": { S: "" },
    },
  };
}

export function buildOptimisticVersionCondition(expectedBaseVersion: number): {
  ConditionExpression: string;
  ExpressionAttributeValues: Record<string, { N: string }>;
} {
  return {
    ConditionExpression: "attribute_not_exists(activeVersion) OR activeVersion = :baseVer",
    ExpressionAttributeValues: {
      ":baseVer": { N: String(expectedBaseVersion) },
    },
  };
}
