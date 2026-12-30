# Roadmap — AI Testing Lab

Trilha prática dividida em 6 marcos (Etapas 0 a 5), estruturada no ciclo **`Analyze → Measure → Improve`** e na disciplina de engenharia de evals orientada a traces reais, métricas estatisticamente corrigidas, fine-tuning controlado e CI/CD contínuo.

---

## Etapa 0 — Fundação do Repositório e Contratos *(Concluída)*

**Objetivo:** estabelecer a arquitetura, as regras de integridade científica e os contratos tipados antes da primeira chamada a um LLM.

- **Entregáveis:**
  - `AGENTS.md`, `ROADMAP.md`, `README.md` e nota didática `docs/00-architecture-and-contracts.md`.
  - Contrato rígido de entrada/saída do **CI Test Failure Triage Engine** (`datasets/schema/triage.ts` + JSON Schema).
  - Validador de datasets JSONL (schema + grounding verbatim de `evidence`) e detector automático de *data leakage* (`dev`/`finetune` vs. `holdout`).
  - Testes unitários (Vitest) e pipeline de CI (`.github/workflows/ci.yml`).
- **Critério de conclusão (Done):**
  - PR #1 mergeado na `main` com CI verde (`typecheck`, `test`, `validate:datasets`, `check:leakage`) e `0 vulnerabilities`.

---

## Etapa 1 — Fundamentos de Evals (`Analyze + Measure`) & Baseline v0

**Objetivo:** construir o harness multi-provider, criar o golden dataset estruturado por dimensões/tuplas, praticar *error analysis* (*open* e *axial coding*), calibrar o LLM-as-a-Judge com TPR/TNR + correção de Rogan-Gladen e medir o Baseline `v0` com intervalos de confiança (95%).

- **Conceitos praticados:** *Three Gulfs* (*Comprehension*, *Specification*, *Generalization*), geração estruturada via **Dimensions → Tuples → Cases**, *open coding* & *axial coding* binário, modelos pinados, *code-based evaluators* vs. *LLM-as-a-Judge* binário, splits disjuntos do juiz (`judge_train` / `judge_dev` / `judge_test`), **TPR/TNR + correção de Rogan-Gladen**, bootstrap 95% CI e interface local leve de revisão de traces.
- **Entregáveis:**
  - Definição de dimensões ortogonais (`datasets/schema/dimensions.ts`) e golden dataset estratificado em `datasets/dev/` e `datasets/holdout/` cobrindo todas as categorias, níveis de dificuldade e armadilhas de alucinação/injeção.
  - Adaptadores unificados para OpenAI, Anthropic, Gemini, endpoints OpenAI-compatible e Mock Provider (para testes determinísticos e `--dry-run`), com pinagem de versão de modelo, rastreamento de latência (`p50`/`p95`) e custo.
  - Graders determinísticos: validade de schema, Macro-F1 de `category`, acurácia de `recommendedAction`, *recall* crítico de `product_bug`, grounding verbatim de `evidence`.
  - Motor estatístico (`evals/stats/`): Bootstrap 95% CI, Cohen's κ (para IAA humano), TPR/TNR, **Rogan-Gladen bias correction** e teste bootstrap pareado.
  - LLM-as-a-Judge binário (`Pass`/`Fail`) para `rootCauseSummary` com splits `datasets/judge/` (`train`/`dev`/`test`) e controle de viés (*cross-family judge*).
  - Interface local leve de revisão humana (`evals/review-ui/index.html`) com atalhos de teclado (`N`/`P`/`F`/`D`), *axial codes* e notas de *open coding*.
  - Prompt versionado `triage-baseline-v0`, relatório de Baseline `v0` em `reports/` e capítulos `docs/01-methodology-three-gulfs.md` e `docs/02-evals-fundamentals-and-baseline.md`.
- **Critério de conclusão (Done):**
  - Harness, graders, estatística (Rogan-Gladen + bootstrap) e adapters 100% cobertos por testes unitários determinísticos, `npm run eval:dry-run` verde e pronto para execução real do Baseline `v0` com chaves no `.env`.

---

## Etapa 2 — Prompt Engineering & Few-Shot Controlado (`Improve` — Baixo/Médio Esforço)

**Objetivo:** fechar primeiro o *Gulf of Specification* com base na análise qualitativa dos erros do `dev`, depois aplicar *few-shot* controlado e provar ganho estatisticamente significativo no `holdout` sem overfit.

- **Conceitos praticados:** taxonomia de erros orientada a traces no `dev`, separação entre erro de especificação vs. generalização, **prompts KV-cache-friendly** (prefixo estático no topo, payload variável no final), *few-shot* extraído exclusivamente do `dev` (com checagem automática de anti-leakage contra `holdout`), guardrails síncronos rápidos e teste estatístico pareado (`paired bootstrap`).
- **Entregáveis:**
  - Relatório de *open/axial coding* sobre os traces do Baseline `v0` no `dev`.
  - Variantes versionadas: `prompt-v1` (especificação estruturada + regras de desempate + layout cache-friendly) e `prompt-v2` (*few-shot* curado do `dev`).
  - Comparação estatística pareada no `dev` e validação controlada no `holdout`.
  - Capítulo `docs/03-prompt-engineering.md`.
- **Critério de conclusão (Done):**
  - Ganho estatisticamente significativo comprovado no `holdout` (limite inferior do IC 95% positivo no delta pareado), com registro explícito do impacto em tokens de entrada, cache hit, latência e custo.

---

## Etapa 3 — Curadoria de Dataset & Fine-Tuning (`Improve` — Alto Esforço: QLoRA + API SFT)

**Objetivo:** endereçar falhas residuais do *Gulf of Generalization* e reduzir custo/latência ensinando a tarefa diretamente nos pesos de modelos menores, comparando na prática **QLoRA open-weights** com **API SFT**.

- **Conceitos praticados:** qualidade > volume (50–300+ exemplos curados de alta fidelidade), síntese controlada orientada aos modos de falha descobertos nas Etapas 1–2, filtragem automatizada, deduplicação e anti-leakage contra `holdout`, hiperparâmetros LoRA (`r`, `alpha`, `lr`, epochs), leitura de curvas de loss (underfit vs. overfit) e destilação controlada.
- **Entregáveis:**
  - Pipeline de curadoria e validação de `datasets/finetune/train.jsonl` e `val.jsonl` (zero leakage confirmado contra `holdout`).
  - **Trilha A (Open-Weights):** notebook reprodutível no Google Colab com **Unsloth + QLoRA** (ex.: `Qwen2.5-7B-Instruct` ou `Llama-3.1-8B-Instruct`), registro das curvas de treino/validação e guia de inferência OpenAI-compatible (Ollama/vLLM/Together).
  - **Trilha B (Managed API):** script reprodutível de fine-tuning via API (ex.: OpenAI Fine-Tuning API em modelo `mini`) com hiperparâmetros versionados.
  - Capítulo `docs/04-dataset-and-finetuning.md`.
- **Critério de conclusão (Done):**
  - Ambos os modelos fine-tuned avaliados no `dev` com análise de erros pós-treino e verificação de calibração.

---

## Etapa 4 — Comparação Controlada & Otimização de Custo (Benchmark Final)

**Objetivo:** colocar todas as estratégias lado a lado no mesmo `holdout` cego — incluindo um **Model Cascade** calibrado — para mapear a fronteira de Pareto entre qualidade, latência e custo.

- **Conceitos praticados:** fronteira de Pareto (qualidade com IC 95% × latência `p95` × custo/1k triagens), **Model Cascades** (proxy barato/fine-tuned escalando para oracle frontier abaixo do threshold calibrado offline), trade-offs operacionais (manutenção, infra de serving, lock-in).
- **Entregáveis:**
  - Rodada controlada idêntica no `holdout` comparando:
    1. Modelo base (zero-shot)
    2. Modelo base + Prompt otimizado / Few-Shot (cache-friendly)
    3. Modelo Fine-Tuned via API (prompt curto)
    4. Modelo Fine-Tuned QLoRA open-weights (prompt curto)
    5. **Model Cascade** (proxy barato/FT → oracle frontier via threshold calibrado)
    6. Modelo frontier de referência (teto de qualidade)
  - Placar consolidado no `README.md`, relatório em `reports/` e capítulo `docs/05-controlled-comparison.md`.
- **Critério de conclusão (Done):**
  - Matriz completa com intervalos de confiança (95%), Rogan-Gladen corrigido para o juiz, latência (`p50`/`p95`), custo por 1.000 triagens e guia prático de decisão arquitetural.

---

## Etapa 5 — Regressão Contínua de IA no CI/CD (`Continuous Improvement Flywheel`)

**Objetivo:** operacionalizar os evals como um gate confiável de Pull Request (CI para *known unknowns*) integrado a práticas de monitoramento online e detecção de *judge drift* (CD para *unknown unknowns*).

- **Conceitos praticados:** CI vs. CD para agentes LLM, suítes `smoke` vs. `full`, guardrails síncronos (<1% falso positivo) vs. avaliadores assíncronos, testes adversariais de **indirect prompt injection** em logs de CI, detecção automática de leakage prompt-vs-golden, versionamento/pinagem de juízes e flywheel de melhoria contínua.
- **Entregáveis:**
  - Workflow `.github/workflows/ai-eval-gate.yml` disparado em alterações de prompts, schemas ou configs de modelo, postando resumo comparativo automático no PR.
  - Mini-suíte adversarial de *indirect prompt injection* integrada ao gate.
  - Política de gate, monitoramento online e detecção de *judge drift* documentados em `docs/06-ci-cd-regression-flywheel.md`.
  - Demonstração prática de gate bloqueando uma regressão intencional e aprovando uma melhoria válida.
- **Critério de conclusão (Done):**
  - Gate funcional no GitHub Actions validando regressão determinística, segurança adversarial e qualidade estatística com custo controlado.
