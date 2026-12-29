# PlagIA FREE — protótipo de revisão com CPU
Data: 29/12/2026. Ambiente isolado; nenhuma API, GPU ou cobrança. Não modifica PlagIA/Supabase em produção.
 
## O que foi realmente treinado
- A: rede neural MLP (48 e 24 neurônios nas duas camadas ocultas), com atributos estruturais: sobreposição lexical, números, diferença, negação, tamanho, idioma.
- B: regressão logística sobre TF-IDF de caracteres e atributos simétricos. É um modelo estatístico distinto, não uma rede neural.
- A e B compartilham rótulos fracos. Não são dois julgadores semânticos independentes, e não substituem o mDeBERTa ou LLMs locais.
- Classes experimentais NLI: entailment (equivalência candidata), contradiction (contradição candidata), neutral (relação neutra). Relações parciais não entram na aprendizagem.
- Treinamento: 1.097 pares, 803 controles fictícios e 294 pares literalmente idênticos. Validação: 463 pares, 394 candidatos fictícios e 69 pares idênticos. Partições por família, nenhum par holdout usado. O treino não usa rótulos semânticos de publicações reais não validados.
- Validação usa rótulos candidatos gerados e identidade textual, não prova científica. A confiança dos modelos não foi calibrada. Concordância >=0,80 nominal de ambos gera apenas sinal provisório. Não constitui acusação de plágio e não autoriza treinamento de produção.
 
## Executar gratuitamente em uma máquina com CPU
Python 3.12. Instale as dependências em um ambiente virtual separado e extraia o dataset v0.2.
```bash
python -m venv .venv
# Ative o ambiente conforme o sistema operacional.
python -m pip install -r requirements-free.txt
python free_review.py --dataset /caminho/PlagIA-v02/dataset --out /caminho/resultados-novos
```
Docker opcional (a imagem e a instalação de dependências requerem internet; o programa não faz chamadas externas):
```bash
docker build -f Dockerfile.free -t plagia-review-free .
docker run --rm --network none -v /caminho/dataset:/data:ro -v /caminho/saida:/output plagia-review-free --dataset /data --out /output/run1
```
A imagem Docker não foi construída no ambiente desta execução (Docker não estava instalado). O treinamento Python foi executado e medido. A operação gera relatório, pesos privados, e diagnósticos de pares candidatos; nunca exporta rótulos como validados.
 
## Próxima evolução
Para os verdadeiros dois revisores semânticos gratuitos, utilizar dois LLMs distintos de pesos abertos via servidor local Ollama (já existe adaptador em ai_consensus.py da fase 0.4). Baixar pesos e instalar o runtime em máquina autorizada; os IDs/digests devem ser confirmados localmente. O custo de eletricidade, armazenamento, hardware e conexão continua existindo; a solução não possui cobrança por API. Confirmar licença do checkpoint antes de uso comercial. Este ambiente não tem runtime/pesos de LLMs locais. Não há autorização para substituir a produção com os classificadores exploratórios.
 
## Segurança
O arquivo joblib é privado e só deve ser carregado se a origem e o hash forem confiáveis; não carregar pickles de terceiros. Não publicar pesos, diagnósticos ou corpus privado no Git. Verificar precisão em novo conjunto independente, especialmente paráfrases em português, contradições e textos reais, e validar o pipeline documental antes de qualquer release.
