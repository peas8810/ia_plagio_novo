# PlagIA — revisão por IA e destilação experimental
Data: 29/12/2026. Substitui a necessidade de revisão humana para construir rótulos fracos de treinamento experimental, mas NÃO representa validação científica humana nem autoriza lançamento.
 
- Dataset 0.2 preservado, 3.000 pares. O holdout de 214 pares permanece intocado.
- Dois modelos diferentes analisam cada par sem rótulo candidato; o segundo recebe os textos na ordem inversa. As respostas exigem trechos literais verificáveis, categoria e justificativa curta. Um terceiro modelo distinto pode opinar em divergências, mas a divergência não vira consenso automaticamente.
- Verificação literal determinística: 363 pares idênticos (294 treino, 69 validação), sem inferir plágio.
- Piloto proposto de 60 pares, selecionados entre as categorias de treino, com 36 pares de origem real e 24 sintéticos. Gateway Vercel recusou as chamadas de teste GPT-5 mini e Gemini 2.5 Flash Lite por exigência de cartão (403); nenhuma resposta de modelo externo recebida. Não houve nova tentativa.
- Uma amostra de 10 pares foi julgada pelo ChatGPT nesta sessão sem exibir os rótulos candidatos. Pareceres únicos, sem consenso; nenhum desses pareceres é aprovado para destilação por si só. Um par foi classificado como correspondência parcial em vez de tradução integral devido a diferença específica de sentido.
 
## Execução local
Instale um servidor Ollama em ambiente isolado e disponibilize dois checkpoints diferentes, idealmente de famílias arquiteturais distintas, com capacidades multilíngues; confirme os nomes e hashes reais na lista local. Não use o mesmo modelo duas vezes. Opcionalmente disponibilize um terceiro diferente. O código usa apenas HTTP loopback, desativa proxy e redirecionamento e verifica digests distintos dos modelos locais. A disponibilidade e qualidade devem ser testadas; não havia Ollama ou pesos instalados neste ambiente.
 
```sh
python ai_consensus.py mechanical --dataset /private/v02/dataset --out exact.jsonl
python ai_consensus.py local --dataset /private/v02/dataset --models MODELO_A MODELO_B MODELO_C --limit 60 --out consensus.jsonl
python prepare_distillation.py --dataset /private/v02/dataset --ledgers exact.jsonl consensus.jsonl --out experimental_train.jsonl
```
O exportador é separado da validação humana anterior e recusa holdout, evidências inválidas, pares duplicados, diversidade insuficiente e classes ausentes. Não exporta se os critérios não forem cumpridos. Dados e pareceres são registros privados, não devem ser enviados ao Git. O consenso entre modelos continua sujeito a vieses correlacionados, alucinações e vazamento de padrões. Nenhuma versão pode passar ao ambiente de produção apenas com essas pseudoanotações. Para avaliação futura independente, utilizar artigos inéditos/licenciados e controles objetivos de identidade, negação, quantidades, tradução e relações semânticas, além de avaliação documental, análise de erros e revisão científica quando possível.
 
## Situação
7 testes desta fase passaram; não há treino executado. O conjunto elegível possui apenas a classe entailment; bloqueio esperado. A etapa externa depende de habilitação de faturamento pela pessoa responsável pela conta, dentro do teto autorizado de R$10.
