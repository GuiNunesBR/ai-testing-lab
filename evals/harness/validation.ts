import {
  type DatasetSplit,
  type GoldenExample,
  GoldenExampleSchema,
  type TriageInput
} from "../../datasets/schema/triage.js";

export interface ValidationIssue {
  file: string;
  line: number;
  message: string;
}

export interface LeakageFinding {
  type: "id_collision" | "exact_duplicate" | "near_duplicate";
  sourceId: string;
  sourceSplit: DatasetSplit;
  holdoutId: string;
  similarity: number;
}

export function buildInputCorpus(input: TriageInput): string {
  return [
    input.testName,
    input.suite,
    input.framework,
    input.environment,
    input.errorMessage,
    input.stackTrace,
    ...input.logs,
    input.recentDiffSummary
  ].join("\n");
}

export function isEvidenceGrounded(evidence: string, input: TriageInput): boolean {
  const corpus = buildInputCorpus(input);
  return corpus.includes(evidence);
}

export function buildLeakageSignatureText(input: TriageInput): string {
  return [
    input.testName,
    input.errorMessage,
    input.stackTrace,
    ...input.logs,
    input.recentDiffSummary
  ].join(" ");
}

export function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .replace(/\b\d{4}-\d{2}-\d{2}t\d{2}:\d{2}:\d{2}(?:\.\d+)?z?\b/g, " <ts> ")
    .replace(/\b[0-9a-f]{7,40}\b/g, " <hex> ")
    .replace(/:\d+:\d+/g, ":<loc>")
    .replace(/[^a-z0-9\s/_.-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function wordNgrams(text: string, n = 3): Set<string> {
  const tokens = normalizeText(text)
    .split(" ")
    .filter((token) => token.length > 0);

  if (tokens.length === 0) {
    return new Set();
  }

  if (tokens.length < n) {
    return new Set([tokens.join(" ")]);
  }

  const grams = new Set<string>();
  for (let i = 0; i <= tokens.length - n; i += 1) {
    grams.add(tokens.slice(i, i + n).join(" "));
  }
  return grams;
}

export function jaccardSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 && b.size === 0) {
    return 1;
  }
  if (a.size === 0 || b.size === 0) {
    return 0;
  }

  let intersection = 0;
  for (const item of a) {
    if (b.has(item)) {
      intersection += 1;
    }
  }
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

export function parseAndValidateJsonl(
  raw: string,
  file: string,
  expectedSplits?: readonly DatasetSplit[]
): { examples: GoldenExample[]; issues: ValidationIssue[] } {
  const examples: GoldenExample[] = [];
  const issues: ValidationIssue[] = [];
  const seenIds = new Set<string>();

  const lines = raw.split(/\r?\n/);
  for (let idx = 0; idx < lines.length; idx += 1) {
    const lineNum = idx + 1;
    const trimmed = lines[idx]?.trim() ?? "";
    if (trimmed.length === 0) {
      continue;
    }

    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(trimmed);
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      issues.push({ file, line: lineNum, message: `Invalid JSON: ${reason}` });
      continue;
    }

    const result = GoldenExampleSchema.safeParse(parsedJson);
    if (!result.success) {
      const details = result.error.issues
        .map((issue) => `${issue.path.join(".") || "root"}: ${issue.message}`)
        .join("; ");
      issues.push({ file, line: lineNum, message: `Schema error: ${details}` });
      continue;
    }

    const example = result.data;

    if (seenIds.has(example.id)) {
      issues.push({
        file,
        line: lineNum,
        message: `Duplicate example id '${example.id}' within file`
      });
    } else {
      seenIds.add(example.id);
    }

    if (expectedSplits && !expectedSplits.includes(example.split)) {
      issues.push({
        file,
        line: lineNum,
        message: `Example '${example.id}' has split '${example.split}', expected one of [${expectedSplits.join(", ")}]`
      });
    }

    for (const quote of example.expected.evidence) {
      if (!isEvidenceGrounded(quote, example.input)) {
        issues.push({
          file,
          line: lineNum,
          message: `Ungrounded expected evidence in '${example.id}': "${quote}" not found verbatim in input`
        });
      }
    }

    examples.push(example);
  }

  return { examples, issues };
}

export function detectLeakage(
  sourceExamples: readonly GoldenExample[],
  holdoutExamples: readonly GoldenExample[],
  similarityThreshold = 0.8
): LeakageFinding[] {
  const findings: LeakageFinding[] = [];

  const preparedHoldout = holdoutExamples.map((example) => {
    const rawText = buildLeakageSignatureText(example.input);
    return {
      example,
      normalized: normalizeText(rawText),
      ngrams: wordNgrams(rawText, 3)
    };
  });

  for (const source of sourceExamples) {
    const sourceRaw = buildLeakageSignatureText(source.input);
    const sourceNormalized = normalizeText(sourceRaw);
    const sourceNgrams = wordNgrams(sourceRaw, 3);

    for (const holdout of preparedHoldout) {
      if (source.id === holdout.example.id) {
        findings.push({
          type: "id_collision",
          sourceId: source.id,
          sourceSplit: source.split,
          holdoutId: holdout.example.id,
          similarity: 1
        });
        continue;
      }

      if (sourceNormalized === holdout.normalized) {
        findings.push({
          type: "exact_duplicate",
          sourceId: source.id,
          sourceSplit: source.split,
          holdoutId: holdout.example.id,
          similarity: 1
        });
        continue;
      }

      const similarity = jaccardSimilarity(sourceNgrams, holdout.ngrams);
      if (similarity >= similarityThreshold) {
        findings.push({
          type: "near_duplicate",
          sourceId: source.id,
          sourceSplit: source.split,
          holdoutId: holdout.example.id,
          similarity: Number(similarity.toFixed(4))
        });
      }
    }
  }

  return findings;
}
