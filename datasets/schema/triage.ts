import { z } from "zod";

export const FAILURE_CATEGORIES = [
  "product_bug",
  "flaky_test",
  "test_code_issue",
  "environment_infra",
  "test_data_issue"
] as const;

export const SEVERITY_LEVELS = ["critical", "high", "medium", "low"] as const;

export const RECOMMENDED_ACTIONS = [
  "block_release",
  "quarantine_and_ticket",
  "fix_test",
  "rerun_pipeline",
  "investigate_infra"
] as const;

export const DATASET_SPLITS = ["dev", "holdout", "train", "val"] as const;

export const DIFFICULTY_LEVELS = ["easy", "medium", "hard"] as const;

export const FailureCategorySchema = z.enum(FAILURE_CATEGORIES);
export const SeverityLevelSchema = z.enum(SEVERITY_LEVELS);
export const RecommendedActionSchema = z.enum(RECOMMENDED_ACTIONS);
export const DatasetSplitSchema = z.enum(DATASET_SPLITS);
export const DifficultyLevelSchema = z.enum(DIFFICULTY_LEVELS);

export const RetryHistorySchema = z
  .object({
    attempts: z.number().int().min(1),
    passedOnRetry: z.boolean(),
    recentFlakeRate: z.number().min(0).max(1)
  })
  .strict();

export const TriageInputSchema = z
  .object({
    testName: z.string().min(1),
    suite: z.string().min(1),
    framework: z.string().min(1),
    environment: z.string().min(1),
    errorMessage: z.string().min(1),
    stackTrace: z.string().min(1),
    logs: z.array(z.string().min(1)).min(1),
    retryHistory: RetryHistorySchema,
    recentDiffSummary: z.string().min(1)
  })
  .strict();

export const TriageOutputSchema = z
  .object({
    category: FailureCategorySchema,
    severity: SeverityLevelSchema,
    recommendedAction: RecommendedActionSchema,
    rootCauseSummary: z.string().min(15).max(500),
    evidence: z.array(z.string().min(3)).min(1).max(6),
    confidence: z.number().min(0).max(1)
  })
  .strict();

export const GoldenExampleSchema = z
  .object({
    id: z.string().regex(/^[a-z0-9-]+$/),
    split: DatasetSplitSchema,
    difficulty: DifficultyLevelSchema,
    tags: z.array(z.string().min(1)).min(1),
    input: TriageInputSchema,
    expected: TriageOutputSchema,
    notes: z.string().optional()
  })
  .strict();

export type FailureCategory = z.infer<typeof FailureCategorySchema>;
export type SeverityLevel = z.infer<typeof SeverityLevelSchema>;
export type RecommendedAction = z.infer<typeof RecommendedActionSchema>;
export type DatasetSplit = z.infer<typeof DatasetSplitSchema>;
export type TriageInput = z.infer<typeof TriageInputSchema>;
export type TriageOutput = z.infer<typeof TriageOutputSchema>;
export type GoldenExample = z.infer<typeof GoldenExampleSchema>;
