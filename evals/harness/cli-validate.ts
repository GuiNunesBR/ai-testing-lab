import { readdirSync, readFileSync, existsSync } from "node:fs";
import path from "node:path";
import type { DatasetSplit, GoldenExample } from "../../datasets/schema/triage.js";
import {
  detectLeakage,
  parseAndValidateJsonl,
  type ValidationIssue
} from "./validation.js";

const ROOT_DIR = process.cwd();

interface SplitFolderConfig {
  dir: string;
  allowedSplits: readonly DatasetSplit[];
}

const SPLIT_FOLDERS: readonly SplitFolderConfig[] = [
  { dir: "datasets/dev", allowedSplits: ["dev"] },
  { dir: "datasets/holdout", allowedSplits: ["holdout"] },
  { dir: "datasets/finetune", allowedSplits: ["train", "val"] }
];

function listJsonlFiles(relativeDir: string): string[] {
  const absoluteDir = path.join(ROOT_DIR, relativeDir);
  if (!existsSync(absoluteDir)) {
    return [];
  }
  return readdirSync(absoluteDir)
    .filter((entry) => entry.endsWith(".jsonl"))
    .sort()
    .map((entry) => path.join(relativeDir, entry));
}

function loadAllDatasets(): {
  byFolder: Record<string, GoldenExample[]>;
  issues: ValidationIssue[];
} {
  const byFolder: Record<string, GoldenExample[]> = {};
  const issues: ValidationIssue[] = [];

  for (const folder of SPLIT_FOLDERS) {
    byFolder[folder.dir] = [];
    const files = listJsonlFiles(folder.dir);

    for (const relFile of files) {
      const raw = readFileSync(path.join(ROOT_DIR, relFile), "utf8");
      const parsed = parseAndValidateJsonl(raw, relFile, folder.allowedSplits);
      byFolder[folder.dir]?.push(...parsed.examples);
      issues.push(...parsed.issues);
    }
  }

  return { byFolder, issues };
}

function main(): void {
  const modeArg = process.argv.find((arg) => arg.startsWith("--mode="));
  const mode = modeArg ? modeArg.split("=")[1] : "all";

  const { byFolder, issues } = loadAllDatasets();

  if (mode === "schema" || mode === "all") {
    const devCount = byFolder["datasets/dev"]?.length ?? 0;
    const holdoutCount = byFolder["datasets/holdout"]?.length ?? 0;
    const finetuneCount = byFolder["datasets/finetune"]?.length ?? 0;

    if (issues.length > 0) {
      console.error(`Dataset validation failed with ${issues.length} issue(s):`);
      for (const issue of issues) {
        console.error(`  - ${issue.file}:${issue.line} -> ${issue.message}`);
      }
      process.exit(1);
    }

    console.log(
      `Schema & grounding validation passed (dev=${devCount}, holdout=${holdoutCount}, finetune=${finetuneCount}).`
    );
  }

  if (mode === "leakage" || mode === "all") {
    const holdout = byFolder["datasets/holdout"] ?? [];
    const nonHoldout = [
      ...(byFolder["datasets/dev"] ?? []),
      ...(byFolder["datasets/finetune"] ?? [])
    ];

    const findings = detectLeakage(nonHoldout, holdout, 0.8);
    if (findings.length > 0) {
      console.error(`Data leakage detected (${findings.length} finding(s)):`);
      for (const finding of findings) {
        console.error(
          `  - [${finding.type}] ${finding.sourceSplit}:${finding.sourceId} <-> holdout:${finding.holdoutId} (similarity=${finding.similarity})`
        );
      }
      process.exit(1);
    }

    console.log(
      `Anti-leakage check passed (${nonHoldout.length} non-holdout examples checked against ${holdout.length} holdout examples).`
    );
  }
}

main();
