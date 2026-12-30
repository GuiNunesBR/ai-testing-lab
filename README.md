# AI Testing Lab

Laboratório prático e didático de **AI Testing**, combinando **Evals** (*Analyze → Measure → Improve*, graders determinísticos + LLM-as-a-Judge binário calibrado com **TPR/TNR + correção de Rogan-Gladen**), **Prompt Engineering controlado**, **Fine-Tuning** (QLoRA open-weights + API SFT), **Model Cascades** e **Regressão Contínua de IA no CI/CD**.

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

1. **Verificação determinística + semântica:** além de validar schema e acurácia de taxonomia (`Macro-F1` e *recall* crítico de `product_bug`), verificamos automaticamente se cada trecho em `evidence` existe literalmente nos logs de entrada (*grounding check* contra alucinação). Já `rootCauseSummary` é avaliado por um **LLM-as-a-Judge binário (`Pass`/`Fail`)** validado em splits disjuntos (`train`/`dev`/`test`) com **TPR/TNR** e **correção de viés de Rogan-Gladen**.
2. **Escada completa de melhoria (Baixo → Médio → Alto esforço):** permite demonstrar com dados quando basta corrigir o *Gulf of Specification* (prompt estruturado e cache-friendly), quando *few-shot* resolve e quando vale investir em **Fine-Tuning (QLoRA & API SFT)** ou **Model Cascades**.

---

## Arquitetura

O projeto adota uma arquitetura **híbrida** desacoplada por contratos JSON/JSONL:
- **TypeScript (Node 22+, Zod, Vitest):** contratos, harness multi-provider com pinagem de versões (OpenAI, Anthropic, Gemini e endpoints OpenAI-compatible), graders determinísticos, LLM-as-a-Judge binário, motor estatístico (Bootstrap 95% CI, Rogan-Gladen, testes pareados), interface local leve de revisão de traces e gate de CI.
- **Python (`uv` + Google Colab / Unsloth QLoRA):** preparação de dados SFT e treino open-weights (Etapa 3), avaliado depois pelo mesmo harness TypeScript.

```mermaid
flowchart LR
    D["datasets/ (dev, holdout, judge, finetune)"] --> V["Schema, Grounding & Anti-Leakage"]
    V --> H["Eval Harness (TS) + Prompts Versionados"]
    H --> P1["OpenAI / Anthropic / Gemini (Pinned)"]
    H --> P2["OpenAI-Compatible (QLoRA / Ollama / vLLM)"]
    P1 --> G["Graders Determinísticos + Judge Binário"]
    P2 --> G
    G --> S["Estatística (Bootstrap 95% CI, Rogan-Gladen, Paired Test)"]
    S --> R["reports/ (JSON + Markdown) & Review UI"]
    R --> CI["GitHub Actions AI Eval Gate"]
```

---

## Estrutura do Repositório

```text
ai-testing-lab/
├── AGENTS.md                 # Ciclo Analyze→Measure→Improve, PRs, model pinning e anti-leakage
├── ROADMAP.md                # Trilha detalhada nas Etapas 0 a 5
├── docs/                     # Capítulos didáticos ("o porquê" de cada conceito)
├── datasets/
│   ├── schema/               # Contrato Zod (fonte única) + JSON Schema + Dimensões
│   ├── dev/                  # Split para error analysis (open/axial coding) e iteração de prompts
│   ├── holdout/              # Split cego para avaliação imparcial (nunca usado em treino/few-shot)
│   ├── judge/                # Splits disjuntos (train/dev/test) para calibrar o LLM-as-a-Judge
│   └── finetune/             # Dados curados para SFT (Etapa 3)
├── evals/
│   ├── harness/              # Runner, validação, anti-leakage, adapters e cálculo de custo/latência
│   ├── graders/              # Graders determinísticos + LLM-as-a-Judge binário
│   ├── stats/                # Bootstrap 95% CI, Cohen's κ (IAA), Rogan-Gladen e testes pareados
│   ├── prompts/              # Templates versionados e cache-friendly
│   ├── configs/              # Definições declarativas de experimentos
│   └── review-ui/            # Interface local leve para revisão humana de traces (open/axial coding)
├── finetuning/               # Scripts SFT, notebook Colab QLoRA e hiperparâmetros (Etapa 3)
├── reports/                  # Relatórios versionados de cada experimento
└── .github/workflows/        # CI base + Gate de regressão de IA (Etapa 5)
```

---

## Placar de Experimentos (Holdout)

> Atualizado ao longo das Etapas 1 a 4 — taxas reportadas com intervalo de confiança (95% bootstrap) e taxa do juiz corrigida via Rogan-Gladen.

| Etapa | Variante | Schema Valid | Macro-F1 (Category) | Critical Bug Recall | Evidence Grounding | Judge Pass Rate (Corrigido) | Latência p95 | Custo / 1k triagens |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| Etapa 1 | Baseline v0 (zero-shot) | — | — | — | — | — | — | — |
| Etapa 2 | Prompt otimizado + Few-Shot | — | — | — | — | — | — | — |
| Etapa 3 | Fine-Tuning API (prompt curto) | — | — | — | — | — | — | — |
| Etapa 3 | Fine-Tuning QLoRA (prompt curto) | — | — | — | — | — | — | — |
| Etapa 4 | Model Cascade (Proxy → Oracle) | — | — | — | — | — | — | — |
| Etapa 4 | Frontier Reference (teto) | — | — | — | — | — | — | — |

---

## Como Executar Localmente

Pré-requisitos: **Node.js 22+**.

```bash
npm install
npm run ci
```

---

## Trilha Didática

- [00 — Arquitetura, Contratos e Política Anti-Leakage](docs/00-architecture-and-contracts.md)
- [01 — Metodologia: Three Gulfs, Error Analysis e Calibração Estatística de Juízes](docs/01-methodology-three-gulfs.md)
- 02 — Fundamentos de Evals & Baseline v0 *(Etapa 1)*
- 03 — Prompt Engineering & Few-Shot Controlado *(Etapa 2)*
- 04 — Curadoria de Dataset & Fine-Tuning *(Etapa 3)*
- 05 — Comparação Controlada & Model Cascades *(Etapa 4)*
- 06 — Regressão Contínua de IA no CI/CD *(Etapa 5)*

Consulte o [ROADMAP.md](ROADMAP.md) para os critérios completos de conclusão de cada etapa.
