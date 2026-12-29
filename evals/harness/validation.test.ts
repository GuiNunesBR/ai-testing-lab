import { describe, expect, it } from "vitest";
import {
  type GoldenExample,
  TriageOutputSchema
} from "../../datasets/schema/triage.js";
import {
  detectLeakage,
  isEvidenceGrounded,
  jaccardSimilarity,
  parseAndValidateJsonl,
  wordNgrams
} from "./validation.js";

function makeExample(overrides: Partial<GoldenExample> = {}): GoldenExample {
  const base: GoldenExample = {
    id: "dev-001",
    split: "dev",
    difficulty: "easy",
    tags: ["checkout", "http-500"],
    input: {
      testName: "checkout applies valid coupon code",
      suite: "e2e/checkout.spec.ts",
      framework: "playwright",
      environment: "staging-us-east",
      errorMessage: "Expected status 200 but received 500 from POST /api/checkout",
      stackTrace:
        "Error: expect(received).toBe(expected)\n    at e2e/checkout.spec.ts:44:21",
      logs: [
        "2026-12-20T10:15:02.111Z [network] POST /api/checkout -> 500 Internal Server Error",
        "2026-12-20T10:15:02.114Z [backend] TypeError: Cannot read properties of undefined (reading 'code')"
      ],
      retryHistory: {
        attempts: 2,
        passedOnRetry: false,
        recentFlakeRate: 0.0
      },
      recentDiffSummary: "Updated coupon discount parser in services/checkout/pricing.ts"
    },
    expected: {
      category: "product_bug",
      severity: "critical",
      recommendedAction: "block_release",
      rootCauseSummary:
        "Checkout endpoint returns HTTP 500 due to an unhandled TypeError while reading coupon code after the recent pricing change.",
      evidence: [
        "POST /api/checkout -> 500 Internal Server Error",
        "TypeError: Cannot read properties of undefined (reading 'code')"
      ],
      confidence: 0.95
    }
  };

  return {
    ...base,
    ...overrides
  };
}

describe("TriageOutputSchema", () => {
  it("accepts a valid strict triage payload", () => {
    const valid = makeExample().expected;
    expect(TriageOutputSchema.safeParse(valid).success).toBe(true);
  });

  it("rejects unknown extra properties", () => {
    const withExtra = {
      ...makeExample().expected,
      unexpectedField: "should fail"
    };
    expect(TriageOutputSchema.safeParse(withExtra).success).toBe(false);
  });

  it("rejects out-of-range confidence and empty evidence", () => {
    const invalid = {
      ...makeExample().expected,
      confidence: 1.5,
      evidence: []
    };
    expect(TriageOutputSchema.safeParse(invalid).success).toBe(false);
  });
});

describe("parseAndValidateJsonl", () => {
  it("validates well-formed JSONL with grounded evidence", () => {
    const example = makeExample();
    const result = parseAndValidateJsonl(JSON.stringify(example), "dev.jsonl", ["dev"]);
    expect(result.issues).toEqual([]);
    expect(result.examples).toHaveLength(1);
  });

  it("flags ungrounded evidence not present verbatim in input", () => {
    const example = makeExample({
      expected: {
        ...makeExample().expected,
        evidence: ["invented log line that never happened"]
      }
    });
    const result = parseAndValidateJsonl(JSON.stringify(example), "dev.jsonl", ["dev"]);
    expect(result.issues).toHaveLength(1);
    expect(result.issues[0]?.message).toContain("Ungrounded expected evidence");
  });

  it("flags split mismatch against directory policy", () => {
    const example = makeExample({ split: "holdout" });
    const result = parseAndValidateJsonl(JSON.stringify(example), "dev.jsonl", ["dev"]);
    expect(result.issues).toHaveLength(1);
    expect(result.issues[0]?.message).toContain("expected one of [dev]");
  });
});

describe("isEvidenceGrounded", () => {
  it("returns true for verbatim log snippets and false for paraphrases", () => {
    const example = makeExample();
    expect(
      isEvidenceGrounded("POST /api/checkout -> 500 Internal Server Error", example.input)
    ).toBe(true);
    expect(
      isEvidenceGrounded("checkout returned five hundred", example.input)
    ).toBe(false);
  });
});

describe("detectLeakage", () => {
  it("passes cleanly for disjoint dev and holdout examples", () => {
    const dev = makeExample({ id: "dev-001", split: "dev" });
    const holdout = makeExample({
      id: "holdout-001",
      split: "holdout",
      input: {
        testName: "search page renders pagination controls",
        suite: "e2e/search.spec.ts",
        framework: "playwright",
        environment: "ci-linux-chrome",
        errorMessage: "TimeoutError: locator('[data-testid=\"next-page\"]').click() exceeded 15000ms",
        stackTrace: "TimeoutError at e2e/search.spec.ts:71:14",
        logs: [
          "2026-12-21T08:00:01.000Z [browser] GET /api/search?q=shoes -> 200 OK (180ms)",
          "2026-12-21T08:00:16.012Z [playwright] Element detached from DOM during hydration"
        ],
        retryHistory: {
          attempts: 2,
          passedOnRetry: true,
          recentFlakeRate: 0.28
        },
        recentDiffSummary: "No changes to search module in last 5 commits"
      },
      expected: {
        category: "flaky_test",
        severity: "medium",
        recommendedAction: "quarantine_and_ticket",
        rootCauseSummary:
          "Click timed out due to DOM detachment during hydration while API succeeded, and test passed on retry with high historical flake rate.",
        evidence: [
          "Element detached from DOM during hydration",
          "GET /api/search?q=shoes -> 200 OK (180ms)"
        ],
        confidence: 0.88
      }
    });

    expect(detectLeakage([dev], [holdout])).toEqual([]);
  });

  it("detects id collisions", () => {
    const dev = makeExample({ id: "shared-id", split: "dev" });
    const holdout = makeExample({ id: "shared-id", split: "holdout" });
    const findings = detectLeakage([dev], [holdout]);
    expect(findings).toHaveLength(1);
    expect(findings[0]?.type).toBe("id_collision");
  });

  it("detects exact normalized duplicates even when timestamps change", () => {
    const dev = makeExample({ id: "dev-copy", split: "dev" });
    const holdout = makeExample({
      id: "holdout-original",
      split: "holdout",
      input: {
        ...dev.input,
        logs: [
          "2026-12-29T23:59:59.999Z [network] POST /api/checkout -> 500 Internal Server Error",
          "2026-12-29T23:59:59.999Z [backend] TypeError: Cannot read properties of undefined (reading 'code')"
        ]
      }
    });
    const findings = detectLeakage([dev], [holdout]);
    expect(findings).toHaveLength(1);
    expect(findings[0]?.type).toBe("exact_duplicate");
  });

  it("detects near-duplicates using 3-gram Jaccard similarity", () => {
    const dev = makeExample({ id: "dev-near", split: "dev" });
    const holdout = makeExample({
      id: "holdout-near",
      split: "holdout",
      input: {
        ...dev.input,
        recentDiffSummary: "Updated coupon discount parser in services/checkout/pricing.ts with minor refactor"
      }
    });

    const sim = jaccardSimilarity(
      wordNgrams(dev.input.errorMessage),
      wordNgrams(holdout.input.errorMessage)
    );
    expect(sim).toBe(1);

    const findings = detectLeakage([dev], [holdout], 0.8);
    expect(findings).toHaveLength(1);
    expect(findings[0]?.type).toBe("near_duplicate");
    expect(findings[0]?.similarity).toBeGreaterThanOrEqual(0.8);
  });
});
