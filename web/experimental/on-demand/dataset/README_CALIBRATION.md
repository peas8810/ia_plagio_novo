# PlagIA v0.7 — calibração e redes experimentais (29/12/2026)

Nenhuma modificação em produção, Supabase ou main. Sem API paga, sem GPU alugada. Ollama local em CPU, Qwen3 4B e Granite 3.3 8B. Os pesos não são distribuídos neste pacote. A avaliação de 214 pares holdout continua isolada do treinamento e das previsões neurais.

## Evidência obtida
Auditoria mecânica dos 3.000 pares, incluindo verificação SHA-256 dos arquivos: 420 iguais, 75 contenções literais com mesma família, 1.296 controles sintéticos reconstruídos a partir dos templates e 1.209 pares aguardando interpretação semântica. A auditoria não equivale a revisão científica ou dupla revisão de todos os pares. Controle sintético não equivale a anotação humana; contenção não significa plágio. A rede 2 forneceu diagnóstico adicional para 1.052 pendências não holdout; 460 abstiveram, 589 neutros, 2 contradições e 1 parcial. Esses sinais não são rótulos aceitos.

Calibração compacta em 12 controles da validação, distintos das famílias de treino: 12 respostas válidas de cada LLM, Qwen 9/12 corretos, Granite 7/12, nove concordâncias brutas, sete concordâncias corretas, zero equivalências indevidas nos dois casos de contradição. Amostra muito pequena para estimar precisão científica; a concordância ainda inclui dois erros. Protocolo usa código categórico, sem citações; não elegível para destilação.

Foram treinadas 3 redes MLP experimentais na CPU:
- Rede 1: reranker de fontes, 3.414 pares treino, 792 validação, 66 consultas; hit@1 e recall@5 1,0 em candidatos amostrados de resumos publicados, com rótulo de proveniência por artigo. Não é teste de busca web, nem da rede de embeddings original.
- Rede 2: classificação relações em controles reproduzidos e igualdade textual: 1.158 treino, 501 validação; acurácia 90,42%, macro-F1 91,35%. Classificou incorretamente 24/96 contradições como equivalência. Um limiar exploratório de 0,95 eliminou esses erros nesta validação (381/501 aceitos), sem garantia de generalização e sem calibração probabilística. A camada de roteamento atual nunca promove equivalência não literal.
- Rede 3: MLP 16/8, 288 casos documentais fictícios treino, 144 validação; acurácia 83,33%. 24/48 casos insuficientes foram confundidos com sem evidência; proteção conservadora abstém quando não há fonte verificada. Casos artificiais, características efetivamente calculadas por recuperação de frases; equivalência proxy literal, sem simulação de resultados de NLI.

Não houve fine-tuning de transformer mDeBERTa, treinamento oficial ou validação científica real. O conjunto ainda não permite aprovar produção. 9 testes novos e 11 de regressão executados. 

## Uso
Requer Python 3.12, NumPy, SciPy, scikit-learn e joblib; para revisão, Ollama local instalado. As dependências originais estão no mesmo diretório no repositório; pacote privado inclui cópias para execução isolada. Utilize dataset v0.2 previamente entregue. Preserve os checkpoints; não sobrescreva as saídas. Os pesos joblib são experimentais; carregue apenas de fonte confiável.

```bash
python audit_train.py --dataset /private/v02/dataset --out /private/audit_v07
python retrieval_neural.py --dataset /private/v02/dataset --out /private/retrieval_v07
python document_controls.py --out /private/fusion_v07
DATASET=/private/v02/dataset CHECKPOINT=/private/pending.sqlite OUTPUT=/private/pilot bash run_remaining.sh
# Campanha completa diagnóstica; pode durar horas em CPU.
DATASET=/private/v02/dataset CHECKPOINT=/private/pending.sqlite OUTPUT=/private/full SPLIT=all LIMIT=0 bash run_remaining.sh
```
O holdout, se revisado por IA por meio da opção all, fica diagnóstico apenas. Nunca use seus rótulos no treinamento ou calibração.

## Segundo piloto: pares pendentes
Em oito pares pendentes de treino de categorias diversas, 16 votos estruturalmente válidos, quatro concordâncias diagnósticas e quatro divergências, 142,3 s de inferência combinada. Os 1.209 pares ainda exigem resolução semântica independente; oito têm dois pareceres diagnósticos persistidos e 1.201 não foram duplamente revisados nesta nova campanha. Estimativa muito aproximada de 6 horas para 1.209 pares a partir do tempo observado, sem considerar retentativas e diferenças de tamanho. Não executar em produção.
