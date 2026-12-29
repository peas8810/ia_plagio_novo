# PlagIA FREE — revisão Ollama v0.6
 
A execução utiliza CPU, servidor local 127.0.0.1, OLLAMA_NO_CLOUD=1, nenhuma credencial nem API paga. O instalador oficial Ollama 0.40.26 foi baixado e executado em ambiente isolado. Modelos Apache 2.0 baixados e verificados pelo Ollama: qwen2.5:1.5b (986 MB), granite3.3:2b (1,5 GB), qwen3:4b (2,5 GB), granite3.3:8b (4,9 GB). Os compactos falharam no piloto e foram mantidos apenas como comparação experimental. O programa não foi integrado à produção.
 
## Campanha
O dataset 0.2 continua com 3.000 pares e o holdout de 214 permanece isolado. A verificação mecânica de igualdade exata confirma 420 pares (294 treino, 69 validação, 57 holdout). A comparação por IA é necessária nos 2.580 restantes. Não são decisões de plágio.
 
- Cada LLM recebe somente os textos, idioma e identificadores temporários. A segunda revisão inverte os textos. Nenhuma vê classificação candidata ou parecer da outra.
- A versão de citações exige trechos literalmente presentes. A versão por âncoras exige identificadores de trechos e extrai a evidência mecanicamente; ela é mais rápida, mas seus rótulos são **diagnósticos**, não aprovados para destilação.
- SQLite registra cada voto válido, tentativas inválidas e hashes dos modelos/dataset. Reiniciar no mesmo checkpoint não repete votos válidos. Não misturar modelos ou versões de protocolo.
- A exportação separa treino/validação/holdout; holdout não é elegível para treinamento.
- O terceiro modelo de integração documental foi estruturado como uma MLP treinável de 16/8 neurônios, exigindo conjunto próprio de documentos e evidências. Não treinado, porque não existem dados documentais independentes suficientes.
- O script train_student.py só faz destilação experimental de rótulos AI consensuais com evidência validada e diversidade suficiente. A rede mDeBERTa necessita de checkpoint treinável safetensors e dependências torch/transformers; o ONNX anterior não é treinável. Nenhuma etapa autoriza produção.
 
## Executar localmente e retomar
Instale Ollama e Python 3.12 e extraia o dataset v0.2. Os pesos são baixados gratuitamente; a máquina, eletricidade, conexão e armazenamento têm seus custos normais. Use um diretório privado; não execute no servidor de produção. O código roda sem bibliotecas Python externas para revisão; treinamento neural posterior requer dependências.
 
Linux:
```bash
DATASET=/private/v02/dataset CHECKPOINT=/private/reviews.sqlite OUTPUT=/private/pilot bash run_campaign.sh
# Após avaliar precisão e cobertura do piloto (e somente para diagnóstico):
DATASET=/private/v02/dataset CHECKPOINT=/private/reviews.sqlite OUTPUT=/private/full FULL_CAMPAIGN=1 BATCH_SIZE=1 bash run_campaign.sh
```
Windows PowerShell:
```powershell
.\run_campaign.ps1 -Dataset C:\PlagIA\v02\dataset -Checkpoint C:\PlagIA\reviews.sqlite -Output C:\PlagIA\pilot
# Para campanha exploratória completa, após conferir o piloto:
.\run_campaign.ps1 -Dataset C:\PlagIA\v02\dataset -Checkpoint C:\PlagIA\reviews.sqlite -Output C:\PlagIA\full -FullCampaign
```
O script Windows foi preparado mas não executado (ambiente Linux); o script bash foi verificado sintaticamente. A instalação dos modelos e a inferência foram realmente feitas por CLI e API local. A execução integral deve durar horas em CPU, dependendo da capacidade do equipamento e tamanho dos trechos. Checkpoints SQLite podem ser retomados. O ambiente temporário da sessão pode ser removido; preserve os registros e baixe os pesos novamente quando necessário.
 
Documentação oficial: https://ollama.com/library/qwen2.5:1.5b ; https://ollama.com/library/granite3.3 ; https://ollama.com/library/qwen3:4b ; https://docs.ollama.com/capabilities/thinking

## Resultado observado em 29/12/2026

- Compactos com citações: 9 pares tentados, 6 pareceres válidos por modelo; 3 pares duplamente válidos, todos divergentes.
- Compactos por âncoras: 9 votos válidos do Qwen, 1 do Granite; nenhum consenso.
- Qwen3 4B / Granite 8B por âncoras: 9 pares não literais, 18 votos estruturalmente válidos, 3 concordâncias brutas e 6 divergências; das concordâncias, 2 conflitaram com a regra literal e 1 permaneceu como consenso estritamente diagnóstico. Foram 289,4 s em CPU.
- 420 igualdades exatas verificadas mecanicamente; 2.580 pares restantes exigem revisão semântica, dos quais 9 foram avaliados no piloto maior. 2.571 continuam pendentes nessa campanha.
- Não houve treinamento das redes 2 e 3. Não houve liberação de produção. 11 testes automatizados passaram. A revisão integral não foi executada: a taxa de erros do piloto não permite usá-la para treinamento.
