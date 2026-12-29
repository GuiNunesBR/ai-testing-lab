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

## 2. Integridade Científica e Política Anti-Leakage

Avaliar modelos de linguagem exige disciplina equivalente à de testes automatizados determinísticos, somada ao controle estatístico de viés e vazamento de dados:

1. **Isolamento estrito do `holdout`:**
   - O diretório `datasets/holdout/` é **somente leitura para avaliação imparcial**.
   - Exemplos do `holdout` **nunca** podem ser usados para inspirar ajustes de prompt, compor exemplos de *few-shot* ou integrar `datasets/finetune/`.
2. **Checagem automática de leakage:**
   - Toda modificação em `datasets/` deve passar por `npm run check:leakage`, que verifica colisões de ID, duplicatas normalizadas e alta sobreposição textual (similaridade de *n-grams*) entre `dev`/`finetune` e `holdout`.
3. **Sem métricas pontuais isoladas:**
   - Todo relatório de experimento deve registrar: modelo/versão exata, hash ou versão do prompt/config, tamanho da amostra (`n`), **intervalo de confiança (95% bootstrap)**, latência (`p50` e `p95`) e custo estimado por 1.000 execuções.
4. **Comparações pareadas:**
   - Ao comparar uma variante `B` contra um baseline `A`, ambas devem rodar sobre exatamente o mesmo conjunto de casos, reportando a diferença pareada e sua significância estatística.

---

## 3. Padrões de Código e Testes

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
