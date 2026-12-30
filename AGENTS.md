# Diretrizes de Engenharia (`AGENTS.md`)

Este documento define as convenções técnicas, o fluxo de contribuição e as regras de rigor experimental deste repositório.

---

## 1. Fluxo Git e Pull Requests

- **Nunca fazer push direto na branch `main`.** Toda alteração entra via Pull Request a partir de uma branch dedicada.
- **Convenção de branches:**
  - `feat/<escopo>` — novas funcionalidades, graders, adapters ou scripts
  - `exp/<escopo>` — experimentos de prompt, dataset ou fine-tuning
  - `docs/<escopo>` — documentação didática e relatórios de análise
  - `ci/<escopo>` — workflows e gates de regressão
  - `fix/<escopo>` — correções de bugs ou contratos
- **Mensagens de commit:** claras, no imperativo e em inglês (ex.: `feat(schema): add strict triage output contract`).
- **Autoria limpa:** nunca incluir trailers `Co-Authored-By` nem referências a ferramentas ou assistentes externos em commits, Pull Requests, código-fonte ou documentação.
- **Checklist de Pull Request:**
  1. Explicar o **objetivo** e o **porquê** da mudança.
  2. Incluir evidências de verificação (`npm run ci`, métricas de eval quando aplicável).
  3. Registrar explicitamente trade-offs (qualidade, latência, custo ou complexidade).

---

## 2. Ciclo Metodológico (`Analyze → Measure → Improve`)

O desenvolvimento segue a disciplina orientada a evidências baseada nos **Three Gulfs**:

1. **Analyze antes de Measure:** inspecionar traces reais com *open coding* (notas livres focadas na primeira falha + veredito binário `Pass`/`Fail`) e consolidar em *axial coding* (taxonomia de modos de falha específicos da aplicação) antes de criar avaliadores automáticos.
2. **Corrigir *Gulf of Specification* antes de medir *Gulf of Generalization*:** se uma falha decorre de instrução ambígua ou incompleta no prompt, esclareça o prompt primeiro; reserve avaliadores automatizados e fine-tuning para falhas de generalização que persistem mesmo sob instruções claras.
3. **Critérios binários (`Pass`/`Fail`) sobre escalas Likert:** toda avaliação de modo de falha usa rótulos binários claros, evitando escalas 1–5 subjetivas e ruidosas.

---

## 3. Integridade Científica, Calibração de Juízes e Política Anti-Leakage

1. **Isolamento estrito do `holdout`:**
   - O diretório `datasets/holdout/` é **somente leitura para avaliação imparcial**.
   - Exemplos do `holdout` **nunca** podem ser usados para inspirar ajustes de prompt, compor exemplos de *few-shot* ou integrar `datasets/finetune/`.
2. **Checagem automática de leakage (datasets e prompts):**
   - Toda modificação em `datasets/` ou `evals/prompts/` deve passar por `npm run check:leakage`, verificando colisões de ID, duplicatas normalizadas e similaridade de *n-grams* contra `holdout`.
3. **Separação entre IAA humano e validação de LLM-as-a-Judge:**
   - **Cohen's κ** mede concordância entre **dois anotadores humanos** durante o alinhamento de rubricas (nenhum é assumido como verdade absoluta).
   - Para validar um **LLM-as-a-Judge** contra gabarito humano, usar **3 splits disjuntos** (`judge_train` para few-shot, `judge_dev` para iterar o prompt do juiz, `judge_test` intocado para validação final), medir **TPR** e **TNR** e aplicar a **correção de viés de Rogan-Gladen** com bootstrap (IC 95%).
   - Controlar vieses de juiz: usar uma família de modelo diferente da avaliada (*self-enhancement bias*), formato binário estruturado e prompt enxuto.
4. **Pinagem estrita de versões de modelo e prompts:**
   - Sempre fixar versões explícitas de modelo (nunca aliases mutáveis como `latest`) tanto no agente quanto no LLM-as-a-Judge, evitando *provider drift* e *judge drift*.
   - Armazenar prompts como templates versionados em `evals/prompts/` e registrar o hash SHA-256 do prompt em cada trace/relatório.
5. **Sem métricas pontuais isoladas:**
   - Todo relatório deve registrar: versão pinada do modelo, hash do prompt, tamanho da amostra (`n`), **intervalo de confiança (95% bootstrap)**, latência (`p50`/`p95`) e custo estimado por 1.000 execuções.
   - Decisões de gate e aprovação devem considerar o **limite inferior do IC 95%**, não apenas o ponto médio.
6. **Comparações pareadas:**
   - Ao comparar uma variante `B` contra um baseline `A`, ambas devem rodar sobre exatamente o mesmo conjunto de casos, reportando a diferença pareada e sua significância estatística.

---

## 4. Padrões de Código e Testes

- **TypeScript estrito:** `strict: true`, sem `any` implícito, validação de fronteiras externas com `zod`.
- **Contratos como fonte única de verdade:** toda entrada/saída de triagem segue `datasets/schema/triage.ts` e seu JSON Schema espelhado para consumo em Python.
- **Testabilidade determinística:**
  - Todo grader determinístico, cálculo estatístico e parser deve possuir testes unitários rápidos em Vitest usando fixtures estáticas.
  - Nenhum teste unitário em `npm test` pode depender de rede ou chaves de API externas.
- **Reprodutibilidade de experimentos:**
  - Configurações de experimento ficam versionadas em `evals/configs/` ou `finetuning/configs/`.
  - Resultados oficiais são salvos em `reports/` em formato JSON estruturado acompanhado de resumo Markdown legível.
- **Documentação viva:**
  - Cada novo conceito introduzido no código deve estar explicado em `docs/` com foco no *porquê* da decisão de engenharia, não apenas no *como*.
