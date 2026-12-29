# AI Testing Lab

Laboratório prático e didático de **AI Testing**, combinando **Evals** (métricas determinísticas + LLM-as-a-Judge calibrado), **Prompt Engineering controlado**, **Fine-Tuning** (QLoRA open-weights + API SFT) e **Regressão Contínua de IA no CI**.

---

## Caso de Uso: CI Test Failure Triage Engine

O sistema recebe o contexto estruturado de uma falha de pipeline de testes automatizados (nome do teste, stack trace Playwright/runner, logs de console/rede, histórico de retries e resumo do diff) e deve produzir um **contrato JSON rígido**:

```json
{
  "category": "product_bug",
  "severity": "critical",
  "recommendedAction": "block_release",
  "rootCauseSummary": "O endpoint POST /api/checkout retornou HTTP 500 por referência nula em discount.code após o commit recente no cálculo de cupons.",
  "evidence": [
    "POST /api/checkout -> 500 Internal Server Error",
    "TypeError: Cannot read properties of undefined (reading 'code')"
  ],
  "confidence": 0.94
}
```

### Por que este problema é ideal para estudar Evals + Fine-Tuning?

1. **Verificação determinística + semântica:** além de validar schema e acurácia de taxonomia (`Macro-F1` e *recall* crítico de `product_bug`), verificamos automaticamente se cada trecho em `evidence` existe literalmente nos logs de entrada (detector determinístico de alucinação). Já `rootCauseSummary` é avaliado por um LLM-as-a-Judge calibrado contra gabarito humano.
2. **Trade-off real de engenharia:** prompts *few-shot* melhoram modelos pequenos, mas aumentam custo e latência; fine-tuning permite internalizar taxonomia, regras de desempate e disciplina de citação em um modelo menor com prompt curto.

---

## Arquitetura

O projeto adota uma arquitetura **híbrida** desacoplada por contratos JSON/JSONL:
- **TypeScript (Node 22+, Zod, Vitest):** contratos, harness de avaliação multi-provider (OpenAI, Anthropic, Gemini e endpoints OpenAI-compatible), graders, estatística (bootstrap CI) e gate de CI.
- **Python (`uv` + Google Colab / Unsloth QLoRA):** preparação de dados SFT e treino open-weights (Etapa 3), avaliado depois pelo mesmo harness TypeScript.

```mermaid
flowchart LR
    D["datasets/ (dev, holdout, finetune)"] --> V["Validador de Schema & Anti-Leakage"]
    V --> H["Eval Harness (TS)"]
    H --> P1["OpenAI / Anthropic / Gemini"]
    H --> P2["OpenAI-Compatible (QLoRA / Ollama / vLLM)"]
    P1 --> G["Graders Determinísticos + LLM-as-a-Judge"]
    P2 --> G
    G --> S["Estatística (Bootstrap 95% CI & Teste Pareado)"]
    S --> R["reports/ (JSON + Markdown)"]
    R --> CI["GitHub Actions AI Eval Gate"]
```

---

## Estrutura do Repositório

```text
ai-testing-lab/
├── AGENTS.md                 # Convenções de engenharia, PRs e política anti-leakage
├── ROADMAP.md                # Trilha detalhada nas Etapas 0 a 5
├── docs/                     # Capítulos didáticos ("o porquê" de cada conceito)
├── datasets/
│   ├── schema/               # Contrato Zod (fonte única) + JSON Schema
│   ├── dev/                  # Split para exploração de erros e iteração de prompts
│   ├── holdout/              # Split cego para avaliação imparcial (nunca usado em treino/few-shot)
│   └── finetune/             # Dados curados para SFT (Etapa 3)
├── evals/
│   ├── harness/              # Runner, validação, anti-leakage e adaptadores de providers
│   ├── graders/              # Graders determinísticos + LLM-as-a-Judge (Etapa 1)
│   ├── stats/                # Bootstrap CI e testes pareados (Etapa 1–2)
│   └── configs/              # Definições declarativas de experimentos
├── finetuning/               # Scripts SFT, notebook Colab QLoRA e hiperparâmetros (Etapa 3)
├── reports/                  # Relatórios versionados de cada experimento
└── .github/workflows/        # CI base + Gate de regressão de IA (Etapa 5)
```

---

## Placar de Experimentos (Holdout)

> Atualizado ao longo das Etapas 1 a 4 — todas as métricas reportadas com intervalo de confiança (95% bootstrap).

| Etapa | Variante | Schema Valid | Macro-F1 (Category) | Critical Bug Recall | Evidence Grounding | Judge Score | Latência p95 | Custo / 1k triagens |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| Etapa 1 | Baseline v0 (zero-shot) | — | — | — | — | — | — | — |
| Etapa 2 | Prompt otimizado + Few-Shot | — | — | — | — | — | — | — |
| Etapa 3 | Fine-Tuning API (prompt curto) | — | — | — | — | — | — | — |
| Etapa 3 | Fine-Tuning QLoRA (prompt curto) | — | — | — | — | — | — | — |
| Etapa 4 | Frontier Reference (teto) | — | — | — | — | — | — | — |

---

## Como Executar Localmente

Pré-requisitos: **Node.js 22+**.

```bash
npm install
npm run typecheck
npm test
npm run validate:datasets
npm run check:leakage
```

Ou rode todas as checagens de CI de uma vez:

```bash
npm run ci
```

---

## Trilha Didática

- [Etapa 0 — Arquitetura, Contratos e Política Anti-Leakage](docs/00-architecture-and-contracts.md)
- Etapa 1 — Fundamentos de Evals & Baseline *(em breve)*
- Etapa 2 — Prompt Engineering & Few-Shot Controlado *(em breve)*
- Etapa 3 — Curadoria de Dataset & Fine-Tuning *(em breve)*
- Etapa 4 — Comparação Controlada *(em breve)*
- Etapa 5 — Regressão Contínua de IA no CI *(em breve)*

Consulte o [ROADMAP.md](ROADMAP.md) para os critérios completos de conclusão de cada etapa.
