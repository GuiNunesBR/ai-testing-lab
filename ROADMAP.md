# Roadmap — AI Testing Lab

Trilha prática dividida em 6 marcos (Etapas 0 a 5), indo da fundação de contratos até um gate de regressão contínua de IA no CI.

---

## Etapa 0 — Fundação do Repositório e Contratos

**Objetivo:** estabelecer a arquitetura, as regras de integridade científica e os contratos tipados antes da primeira chamada a um LLM.

- **Entregáveis:**
  - `AGENTS.md`, `ROADMAP.md`, `README.md` e nota didática `docs/00-architecture-and-contracts.md`.
  - Contrato rígido de entrada/saída do **CI Test Failure Triage Engine** (`datasets/schema/triage.ts` + JSON Schema).
  - Validador de datasets JSONL e detector automático de *data leakage* (`dev`/`finetune` vs. `holdout`).
  - Testes unitários (Vitest) e pipeline de CI (`.github/workflows/ci.yml`).
- **Critério de conclusão (Done):**
  - PR #1 aberto a partir de feature branch com CI verde (`typecheck`, `test`, `validate:datasets`, `check:leakage`).

---

## Etapa 1 — Fundamentos de Evals & Baseline Mensurado

**Objetivo:** construir um harness reproduzível com métricas determinísticas + LLM-as-a-Judge calibrado e medir o primeiro baseline estatisticamente sólido.

- **Conceitos praticados:** golden dataset estratificado, separação `dev`/`holdout`, grounding de evidências contra alucinação, intervalos de confiança via bootstrap (95%), calibração de LLM-as-a-Judge (concordância humana / Cohen's κ).
- **Entregáveis:**
  - Golden dataset inicial em `datasets/dev/` e `datasets/holdout/` cobrindo todas as categorias, níveis de severidade e armadilhas de alucinação.
  - Adaptadores unificados para OpenAI, Anthropic, Gemini e endpoints OpenAI-compatible.
  - Graders determinísticos: validade de schema, Macro-F1 de `category`, acurácia de `recommendedAction`, recall crítico de `product_bug`, grounding verbatim de `evidence`.
  - LLM-as-a-Judge com rubrica estruturada para `rootCauseSummary` + script de calibração contra anotações humanas.
  - Baseline `v0` (prompt zero-shot simples) registrado em `reports/` + capítulo `docs/01-evals-fundamentals.md`.
- **Critério de conclusão (Done):**
  - Relatório reproduzível do Baseline `v0` com IC 95%, latência (`p50`/`p95`) e custo por 1.000 triagens, além de calibração documentada do juiz.

---

## Etapa 2 — Prompt Engineering & Few-Shot Controlado

**Objetivo:** melhorar o desempenho de forma orientada a erros no split `dev` e provar ganho real no `holdout` sem overfit.

- **Conceitos praticados:** análise qualitativa de falhas (error taxonomy), hipóteses versionadas, regras explícitas de desempate, seleção de exemplos *few-shot* apenas do `dev`, teste estatístico pareado (paired bootstrap / McNemar).
- **Entregáveis:**
  - Diagnóstico estruturado dos erros do Baseline `v0` no `dev`.
  - Variantes versionadas (`prompt-v1` estruturado, `prompt-v2` com few-shot curado do `dev`).
  - Comparação estatística pareada no `dev` e validação controlada no `holdout`.
  - Capítulo `docs/02-prompt-engineering.md`.
- **Critério de conclusão (Done):**
  - Variante vencedora demonstra ganho estatisticamente significativo sobre o baseline no `holdout`, com medição explícita do impacto em tokens de entrada, custo e latência.

---

## Etapa 3 — Curadoria de Dataset & Fine-Tuning (QLoRA + API SFT)

**Objetivo:** ensinar a tarefa diretamente nos pesos de modelos menores/mais baratos e comparar na prática a abordagem open-weights (QLoRA) com fine-tuning gerenciado via API.

- **Conceitos praticados:** qualidade vs. volume de dados, síntese controlada + filtragem automatizada, deduplicação e anti-leakage contra `holdout`, hiperparâmetros LoRA (`r`, `alpha`, `lr`, epochs), leitura de curvas de loss (underfit vs. overfit).
- **Entregáveis:**
  - Pipeline de preparação e validação de `datasets/finetune/train.jsonl` e `val.jsonl` (com zero leakage confirmado contra `holdout`).
  - **Trilha A (Open-Weights):** notebook reprodutível no Google Colab com **Unsloth + QLoRA** (ex.: `Qwen2.5-7B-Instruct` ou `Llama-3.1-8B-Instruct`), registro das curvas de treino/validação e guia de inferência OpenAI-compatible.
  - **Trilha B (Managed API):** script reprodutível de fine-tuning via API (ex.: OpenAI Fine-Tuning API em modelo `mini`) com hiperparâmetros versionados.
  - Capítulo `docs/03-dataset-and-finetuning.md`.
- **Critério de conclusão (Done):**
  - Ambos os modelos fine-tuned avaliados no `dev`, com análise de erros pós-treino e comparação inicial contra os prompts da Etapa 2.

---

## Etapa 4 — Comparação Controlada (Benchmark Final)

**Objetivo:** colocar todas as estratégias lado a lado no mesmo `holdout` cego para responder com dados quando vale investir em prompt engineering vs. fine-tuning.

- **Conceitos praticados:** fronteira de Pareto (qualidade × latência × custo), trade-offs operacionais (manutenção, lock-in, controle de contrato), teto de referência com modelo frontier.
- **Entregáveis:**
  - Rodada controlada idêntica no `holdout` comparando:
    1. Modelo base (zero-shot)
    2. Modelo base + Prompt otimizado / Few-Shot
    3. Modelo Fine-Tuned via API (prompt curto)
    4. Modelo Fine-Tuned QLoRA open-weights (prompt curto)
    5. Modelo frontier de referência (teto de qualidade)
  - Tabela consolidada no `README.md`, relatório em `reports/` e capítulo `docs/04-controlled-comparison.md`.
- **Critério de conclusão (Done):**
  - Matriz completa com intervalos de confiança (95%), latência (`p50`/`p95`), custo por 1.000 triagens e matriz de decisão prática.

---

## Etapa 5 — Regressão Contínua de IA no CI

**Objetivo:** transformar os evals em um gate confiável de Pull Request, lidando corretamente com variância estocástica e orçamento de execução no CI.

- **Conceitos praticados:** suítes `smoke` vs. `full`, thresholds rígidos para invariantes determinísticas vs. margens estatísticas para métricas probabilísticas, detecção de regressão real vs. ruído de amostragem.
- **Entregáveis:**
  - Workflow `.github/workflows/ai-eval-gate.yml` disparado em alterações de prompts, schemas ou configurações de modelo, postando resumo comparativo automático no PR.
  - Política de gate documentada em `docs/05-ci-regression-gate.md`.
  - Demonstração prática com PRs/execuções mostrando bloqueio de regressão intencional e aprovação de melhoria válida.
- **Critério de conclusão (Done):**
  - Gate funcional no GitHub Actions validando regressão determinística e de qualidade de forma reproduzível e com custo controlado.
