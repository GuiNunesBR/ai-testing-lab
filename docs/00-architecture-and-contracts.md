# 00 — Arquitetura, Contratos e Política Anti-Leakage

Antes de escrever o primeiro prompt ou fazer uma única chamada a um LLM, um projeto sério de **AI Testing** precisa resolver três fundamentos de engenharia de qualidade: **contrato verificável**, **isolamento de dados de avaliação** e **reprodutibilidade**.

---

## 1. Por que começar pelo contrato de dados?

Em testes automatizados tradicionais, você precisa de uma asserção clara para saber se o sistema passou ou falhou. Em sistemas com LLMs, o maior erro inicial é avaliar saídas em texto livre sem fronteira estrutural — isso força toda a avaliação a depender de julgamento subjetivo.

No nosso **CI Test Failure Triage Engine**, definimos um contrato rígido em [datasets/schema/triage.ts](../datasets/schema/triage.ts) (espelhado em JSON Schema em [datasets/schema/triage-output.schema.json](../datasets/schema/triage-output.schema.json)):

- **Campos categóricos fechados (`category`, `severity`, `recommendedAction`):** permitem calcular métricas determinísticas clássicas (acurácia, Macro-F1, matriz de confusão e *recall* crítico de `product_bug`).
- **Campo `evidence` (lista de citações literais):** cria uma ponte determinística contra alucinações. Se o modelo afirma que ocorreu um `HTTP 500`, o trecho citado precisa existir literalmente nos campos de entrada (`errorMessage`, `stackTrace` ou `logs`).
- **Campo `confidence` (`0` a `1`):** permite avaliar *calibração* — um modelo útil não apenas acerta, mas sabe sinalizar incerteza em casos ambíguos para escalar a um humano.
- **Campo `rootCauseSummary`:** concentra a parte genuinamente semântica da tarefa, onde o **LLM-as-a-Judge** (calibrado na Etapa 1) agrega valor real sem substituir o que pode ser medido deterministicamente.

### Regra de ouro

> Tudo o que pode ser verificado de forma determinística **deve** ser verificado de forma determinística. Reserve LLM-as-a-Judge para propriedades semânticas que código determinístico não captura bem (fidelidade de resumo, clareza e acionabilidade).

---

## 2. Por que separar `dev` e `holdout` desde o Dia 1?

Quando você olha para os erros de um modelo e ajusta o prompt (ou adiciona exemplos *few-shot*) para corrigi-los, está otimizando para aquele conjunto específico de casos. Se medir o resultado final no mesmo conjunto em que iterou, vai observar um ganho inflado (**overfitting de prompt ou de modelo**).

Por isso o repositório separa os dados desde a Etapa 0:

| Diretório | Papel | Pode inspecionar erros? | Pode usar em few-shot / treino? |
| :--- | :--- | :---: | :---: |
| `datasets/dev/` | Desenvolvimento e diagnóstico de falhas | Sim | Apenas para few-shot (nunca avaliar ganho final aqui) |
| `datasets/finetune/` | Treino (`train.jsonl`) e validação (`val.jsonl`) da Etapa 3 | Sim | Sim |
| `datasets/holdout/` | Avaliação final imparcial ("cofre") | **Não** durante iterações | **Nunca** |

---

## 3. Data Leakage: o bug silencioso mais comum em Evals e Fine-Tuning

*Data leakage* (vazamento de dados) acontece quando exemplos do conjunto de avaliação (`holdout`) acabam entrando — idênticos ou quase idênticos — nos exemplos de *few-shot* ou no dataset de fine-tuning. O resultado parece ótimo no benchmark, mas o modelo apenas memorizou casos vistos antes e falha em produção.

Para não depender apenas de memória humana, implementamos um detector automático em [evals/harness/validation.ts](../evals/harness/validation.ts), executado em todo PR via `npm run check:leakage`:

1. **Colisão de ID:** garante que nenhum `id` em `dev/` ou `finetune/` exista em `holdout/`.
2. **Duplicata normalizada:** normaliza caixa, espaços e números de linha/timestamp para detectar cópias exatas ou superficialmente editadas.
3. **Similaridade de *shingles* (Jaccard em 3-grams de palavras):** identifica paráfrases muito próximas ou logs quase idênticos (threshold padrão `0.80`), bloqueando vazamento acidental antes do merge.

---

## 4. Por que arquitetura híbrida (TypeScript + Python)?

- **TypeScript** no harness de evals, graders e CI gate oferece tipagem estática forte (`zod` + `strict: true`), execução rápida no GitHub Actions e alinhamento direto com o ecossistema moderno de QA/Playwright.
- **Python** na pasta `finetuning/` (Etapa 3) conecta o projeto diretamente ao ecossistema real de treino open-weights (PyTorch, Unsloth, TRL, QLoRA no Google Colab).
- A fronteira entre os dois mundos é limpa e portável: **arquivos JSONL validados pelo mesmo JSON Schema** e inferência via **API OpenAI-compatible**.
