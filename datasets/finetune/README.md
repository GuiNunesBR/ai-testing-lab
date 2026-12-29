# Finetune Datasets (`datasets/finetune/`)

Armazenará `train.jsonl` e `val.jsonl` curados na **Etapa 3** para Supervised Fine-Tuning (QLoRA e API SFT).

Todo arquivo adicionado aqui passa automaticamente por:
- `npm run validate:datasets` (schema + grounding verbatim de `evidence`)
- `npm run check:leakage` (verificação contra `datasets/holdout/`)
