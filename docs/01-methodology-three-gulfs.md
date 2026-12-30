# 01 — Metodologia: Three Gulfs, Error Analysis e Calibração Estatística de Juízes

Este capítulo documenta os princípios metodológicos que guiam todas as avaliações, iterações de prompt, curadorias de dataset e decisões de CI/CD deste laboratório.

---

## 1. O Modelo dos *Three Gulfs* e o Ciclo `Analyze → Measure → Improve`

A maioria dos times de IA falha ao criar métricas antes de entender como o sistema realmente quebra. Para evitar medir a coisa errada, adotamos o ciclo iterativo **`Analyze → Measure → Improve`** conectado aos **Three Gulfs**:

1. **Gulf of Comprehension (Engenheiro ↔ Dados):**
   - Você não consegue projetar prompts nem avaliadores confiáveis sem ler traces reais (entradas + saídas + passos intermediários).
   - *Ação:* ler traces sistematicamente na fase **Analyze**.
2. **Gulf of Specification (Engenheiro ↔ Modelo):**
   - O modelo errou porque o prompt não deixou claro o critério, o formato ou a regra de desempate.
   - *Ação:* **corrigir ambiguidades de especificação antes de construir avaliadores automáticos**. Criar um eval para medir se o modelo "adivinha" uma regra que não está escrita no prompt é desperdício de engenharia.
3. **Gulf of Generalization (Dados ↔ Modelo):**
   - A instrução está clara e explícita, mas o modelo ainda falha de forma inconsistente em entradas reais ou casos de borda.
   - *Ação:* **aqui entram os avaliadores automatizados (Measure)** e intervenções mais fortes (**Improve** — *few-shot*, guardrails, decomposição, fine-tuning ou *model cascades*).

---

## 2. Geração de Casos via *Dimensions → Tuples → Cases*

Pedir a um modelo *"gere 50 exemplos de falhas de CI"* produz casos genéricos, repetitivos e fáceis demais. Para garantir diversidade controlada sem colapso de distribuição, usamos duas camadas de indireção:

1. **Definir dimensões ortogonais** que representam onde a aplicação costuma falhar:
   - `category` (`product_bug`, `flaky_test`, `test_code_issue`, `environment_infra`, `test_data_issue`)
   - `signalClarity` (`clear_signal`, `noisy_logs`, `ambiguous_mixed`)
   - `diffRelevance` (`direct_match`, `unrelated_pr`, `no_recent_diff`)
   - `retryPattern` (`failed_all_retries`, `passed_on_retry`, `single_attempt`)
   - `trapType` (`none`, `hallucination_bait`, `indirect_prompt_injection`)
2. **Gerar tuplas estruturadas** combinando valores das dimensões e **só então** expandir cada tupla em um payload realista de CI, seguido de filtragem humana rigorosa.

---

## 3. *Error Analysis*: *Open Coding → Axial Coding* e Rótulos Binários

Ao analisar traces do baseline no split `dev`:

- **Open Coding:** ler trace a trace e anotar em texto livre a **primeira falha observada** (evitando catalogar sintomas em cascata como causas independentes), atribuindo um veredito binário holístico (`Pass` / `Fail`).
- **Axial Coding:** agrupar as anotações livres em uma **taxonomia enxuta de modos de falha específicos da aplicação** (em vez de usar rótulos genéricos de prateleira como "verbosidade" ou "helpfulness") e marcar uma matriz binária `0/1` por trace × modo de falha até atingir saturação.
- **Por que binário (`Pass`/`Fail`) em vez de escala Likert (1–5)?**
  - Escalas 1–5 sem rubricas extensas introduzem ruído subjetivo alto (qual é a fronteira entre 3 e 4?). Decisões binárias forçam clareza de critério e geram concordância muito maior tanto entre humanos quanto em juízes LLM.

---

## 4. Validação de LLM-as-a-Judge: Por que **não** usar Cohen's κ aqui

Um erro muito comum em projetos de avaliação é usar **Cohen's κ** para medir a qualidade de um LLM-as-a-Judge contra um gabarito humano:

- **Cohen's κ** mede concordância simétrica entre **dois pares humanos** durante o refinamento de uma rubrica (nenhum é assumido como ground truth).
- Uma vez consolidado o gabarito humano, validar um LLM-as-a-Judge é um **problema de classificação binária**: precisamos saber **em qual direção o juiz erra**:
  - **TPR (True Positive Rate):** fração dos `Pass` reais que o juiz aprova corretamente.
  - **TNR (True Negative Rate):** fração dos `Fail` reais que o juiz reprova corretamente.

### Splits disjuntos do juiz

Para evitar *data leakage* e overfit no prompt do juiz, dividimos o conjunto anotado do juiz em 3 partes disjuntas:
- `judge_train` (~15–20%): pool de exemplos para *few-shot* no prompt do juiz.
- `judge_dev` (~40%): usado para iterar o prompt do juiz e inspecionar falsos `Pass` / falsos `Fail`.
- `judge_test` (~40%): **cofre intocado**, usado uma única vez após congelar o prompt do juiz para estimar `TPR` e `TNR` sem viés.

### Correção de viés de Rogan-Gladen + Bootstrap (IC 95%)

Como todo juiz LLM é imperfeito, a taxa bruta de aprovação observada $p_{\text{obs}} = k / m$ em novos traces é enviesada. Usando os valores de `TPR` e `TNR` medidos no `judge_test`, estimamos a taxa real de sucesso $\hat{\theta}$ pela correção de **Rogan-Gladen**:

$$\hat{\theta} = \operatorname{clip}\!\left(\frac{p_{\text{obs}} + \text{TNR} - 1}{\text{TPR} + \text{TNR} - 1},\, 0,\, 1\right)$$

Para quantificar a incerteza, aplicamos **bootstrap** ($B$ reamostragens com reposição dos pares `(human_label, judge_pred)` do `judge_test`), recalculando `TPR*`, `TNR*` e $\hat{\theta}^*$ em cada iteração e extraindo os percentis 2.5% e 97.5% como **IC 95%**. Em decisões de release/CI, avaliamos o **limite inferior do IC 95%** contra o threshold mínimo aceitável.

### Controle de vieses do juiz

- **Self-enhancement bias:** o modelo do juiz pertence sempre a uma família diferente do modelo avaliado.
- **Pinagem de versão:** tanto o agente quanto o juiz usam identificadores de versão exatos (nunca aliases mutáveis), prevenindo *judge drift* silencioso.

---

## 5. Escada de Melhoria e Otimização de Custo

Seguimos uma ordem crescente de esforço e investimento em dados:

1. **Baixo esforço:** refinar especificação do prompt, adicionar regras de desempate, estruturar prefixo **KV-cache-friendly** (instruções estáticas no topo, dados variáveis no final) e incluir *few-shot* curado do `dev`.
2. **Médio esforço:** guardrails síncronos determinísticos no caminho crítico (schema, grounding, segurança com `<1%` de falso positivo) e decomposição de tarefas.
3. **Alto esforço:** **Fine-Tuning (QLoRA / API SFT)** quando falhas de generalização persistem ou quando precisamos comprimir a tarefa em um modelo menor/mais rápido.
4. **Otimização de custo em produção:** **Model Cascades** (modelo proxy barato/fine-tuned responde quando a confiança calibrada supera o threshold offline; casos incertos escalam para um modelo oracle frontier).
