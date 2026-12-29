# PlagIA v0.8 — campanha semântica completa (em processamento)
29/12/2026. CPU, Ollama local, sem API paga, sem modificar produção. Os modelos são Qwen3 4B e Granite 3.3 8B (os digests específicos são verificados antes de retomar). 

## Campanha
- 1.209 pares pendentes, 2.418 votos requeridos; 8 pares do piloto v0.7 reaproveitados.
- Revisão cega pelo protocolo categórico v0.7 e processamento em blocos de 32, com ordem de textos invertida entre revisores; cada voto persistido em SQLite, WAL + synchronous FULL; blocos alternam modelos.
- Calibração ampliada para 60 controles de validação (10 por categoria proposta), intercalada com a campanha, sem uso do holdout para calibração ou treinamento. 
- A campanha inclui a avaliação diagnóstica dos 157 pares pendentes do holdout, isolada de treinamento. Os 57 pares literais do holdout já foram verificados.
- Toda concordância continua exclusivamente diagnóstica: sem citação literal ancorada ou validação independente, não é elegível para treinamento oficial. O gate de calibração exploratório requer 54/60 acertos de cada revisor, nenhuma falsa equivalência de contradição e 54 concordâncias corretas. Não autoriza treinamento oficial mesmo se passar.
- Se ocorrerem três erros consecutivos, interrompe com checkpoint íntegro. Retomada pula votos existentes.
- O processo não garante permanência do ambiente de execução por horas. Os checkpoints salvos permitem retomar; não obtenção de todos os votos deve ser reportada como campanha incompleta.
- Os arquivos SQLite do pacote são fotografias de checkpoint, não um painel ao vivo.

## Treinamento e verificação de regressão
Rede 1 v0.7: preservada; estresse de recuperação fechada com 66 consultas e 68 candidatos por consulta, hit@1 100%, recall@5 100%; não é validação web/global.
Rede 2: nova versão treinada com 1.200 controles (42 autorais reproduzidos adicionados); validação original 501: acurácia 71,26% contra 90,42% da v0.7; 48 contra 24 contradições como equivalência. A nova versão foi rejeitada por regressão. Em 12 controles autorais adicionais da validação, v0.7 acertou 7 e v0.8 11; pequena amostra não invalida a regressão original. Preservar v0.7, experimentação apenas.
Rede 3: modelo binário de roteamento de evidências literais em resumos publicados, casos construídos de inclusão/exclusão da fonte, 588 treino/138 validação, acurácia 100% nesta tarefa estreita. Não é classificação de plágio ou integridade científica, e ausência de evidência nunca significa ausência de plágio.
Todos os 25 testes passaram (5 novos e 20 regressão). Não houve fine-tuning oficial do transformer. Nenhuma implantação em produção.

## Retomar
Instale Ollama, Python 3.12 e dependências da v0.7 em máquina dedicada. Este pacote tem código, pesos MLP, checkpoints e relatórios; não inclui os pesos Ollama de vários GB nem dataset v0.2, entregues/identificados anteriormente. Preserve o dataset original, os digests e os checkpoints. Use o mesmo diretório ao retomar:
```bash
DATASET=/private/v02/dataset CHECKPOINT_DIR=/private/checkpoint bash run_local.sh
```
Ao final, execute o quality_gate.py com os relatórios e modelos de v0.7 e v0.8, como no script finish_when_ready.sh do ambiente original. Nunca promover categorias pendentes ou diagnósticas para treinamento oficial; nunca liberar automaticamente a produção.
