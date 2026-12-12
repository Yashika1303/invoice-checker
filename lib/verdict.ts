import type { AnalysedInvoice, CheckResult, Extraction, Verdict } from "./types";
import { CONFIDENCE_THRESHOLD, MANDATORY_FIELDS } from "./checks";

/**
 * Turns a list of checks into the one thing a clerk actually needs: can I
 * approve this, or not? The rule is deliberately blunt and conservative —
 * any single blocking check blocks the whole invoice. Near-misses are never
 * rounded up into an approval.
 */
export function decideVerdict(checks: CheckResult[]): { verdict: Verdict; reason: string } {
  const blockers = checks.filter((c) => c.severity === "block");
  if (blockers.length) {
    return {
      verdict: "block",
      reason:
        blockers.length === 1
          ? blockers[0].detail
          : `${blockers.length} blocking problems: ${blockers.map((b) => b.label.toLowerCase()).join(", ")}.`,
    };
  }

  const reviews = checks.filter((c) => c.severity === "review");
  if (reviews.length) {
    return {
      verdict: "review",
      reason:
        reviews.length === 1
          ? reviews[0].detail
          : `${reviews.length} things need a human eye: ${reviews.map((r) => r.label.toLowerCase()).join(", ")}.`,
    };
  }

  return {
    verdict: "approve",
    reason: "Every field was read clearly, the arithmetic balances and no duplicate was found.",
  };
}

export function lowestMandatoryConfidence(x: Extraction): number {
  const scores = MANDATORY_FIELDS.map((f) => x[f].confidence);
  return scores.length ? Math.min(...scores) : 0;
}

export function summarise(a: AnalysedInvoice): string {
  const counts = a.checks.reduce(
    (acc, c) => ({ ...acc, [c.severity]: (acc[c.severity] ?? 0) + 1 }),
    {} as Record<string, number>,
  );
  return `${counts.pass ?? 0} passed, ${counts.review ?? 0} to review, ${counts.block ?? 0} blocking`;
}

export { CONFIDENCE_THRESHOLD };
