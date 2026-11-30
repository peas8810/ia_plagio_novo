# IEIA 0.1 — protocolo de desenvolvimento e validação

Estado: perfil descritivo experimental, não é detector de autoria. Não há pesos treinados, classificação nem probabilidade de IA no produto. A inferência permanece inconclusiva independentemente dos valores. Não enviar manuscritos privados de clientes para treinamento sem autorização específica.

## Corpus
- Textos científicos humanos com proveniência verificável, preferencialmente anteriores à popularização dos LLMs (publicação anterior a 2020 não comprova, sozinha, autoria).
- Textos gerados por modelos diversos, com registros de geração, versão, idioma, área e prompt. Textos híbridos: revisão, tradução, paráfrase e edição humana/IA; avaliar separadamente, não rotular automaticamente como fraude.
- Meta inicial: 900 documentos humanos, 900 gerados e 300 híbridos, balanceados por idioma e área. São metas de coleta, não corpus existente. Ampliar amostra para permitir estimar intervalos de confiança por idioma e por conjunto. Usar dados de acesso autorizado.
- Referência externa: MULTITuDE (https://aclanthology.org/2023.emnlp-main.616/), com português, inglês e espanhol; não representa necessariamente o domínio de manuscritos científicos. Avaliar separadamente.
- Separar treino, calibração e teste por família de documento, autor quando possível, origem e derivação. Não misturar versões ou traduções da mesma fonte entre conjuntos; incluir geradores não vistos e avaliação temporal.

## Medidas
O perfil mede comprimento e CV de frases, entropia de frequência de palavras (não perplexidade), diversidade média e desvio por blocos completos de 100 palavras, repetição de cinco palavras e de aberturas de frases. Exclui bibliografia quando reconhece cabeçalho, URLs e citações numéricas entre colchetes; segmentação heurística. Mínimo operacional: 300 palavras e 15 frases. Estes limites são decisões de engenharia, não limiares cientificamente validados.

## Avaliação
Treinar separadamente um classificador supervisionado em corpus autorizado; comparar a linha de base estilométrica com alternativas. A rotina validate-ieia.mjs recebe predições JSONL offline com campos id, group, language (pt/en/es), label (human/ai/hybrid), split (train/calibration/test), provenance e score (0..1 ou null para abstinência). Escolhe limiar somente na calibração e calcula métricas no teste independente. O script não treina modelo, não verifica por si só a autenticidade da proveniência, não publica pesos e não habilita classificação. Reportar sensibilidade, especificidade, precisão, F1, falsos positivos, cobertura/abstenção e híbridos. Meta: limite inferior unilateral de 95% da especificidade >= 99%, por idioma, com cobertura >= 90%; avaliar sensibilidade útil e estabilidade por subgrupo, sem forçar classificação. O conjunto inicial proposto é insuficiente para demonstrar esta meta em todos os recortes, devendo ser ampliado. Avaliar também falsos positivos em escritores não nativos e textos editados. Não ativar sem revisão científica independente.

Referências:
- Weber-Wulff et al. (2023). Testing of detection tools for AI-generated text. https://doi.org/10.1007/s40979-023-00146-z
- Liang et al. (2023). GPT detectors are biased against non-native English writers. https://doi.org/10.1016/j.patter.2023.100779
- Macko et al. (2023). MULTITuDE. https://aclanthology.org/2023.emnlp-main.616/

## Implementação de pesquisa — etapa 0.2
- O script `scripts/train-ieia.mjs` extrai os sete atributos descritivos (número de blocos é apenas cobertura), padroniza usando somente treino e ajusta uma regressão logística regularizada e balanceada por classe separadamente por idioma. Híbridos não entram no ajuste binário.
- Entrada JSONL privada: id, group (família de documentos), language, label, split, domain="scientific", rightsVerified=true, license, provenance e text. O indicador rightsVerified deve ser preenchido por responsável humano após auditoria, não prova direitos por si só. O script bloqueia duplicatas normalizadas e famílias presentes em conjuntos diferentes. Duplicatas aproximadas e relações de autoria ainda exigem curadoria.
- Execução offline a partir de web: `node scripts/train-ieia.mjs /caminho/privado/corpus.jsonl /caminho/privado/resultado-novo`. Produz modelos experimentais, predições e avaliação, fora do repositório. Nunca ativa o detector em produção. Os escores são saídas de pesquisa, não probabilidades calibradas de autoria.
- Piso de treino: 100 exemplos elegíveis por classe e idioma; o conjunto de calibração e teste exige pelo menos 300 por classe e idioma, além da cobertura e intervalo de confiança previstos. Logo, o mínimo aritmético para esses pisos é 4.200 textos binários (700 humanos e 700 IA por idioma), antes de perdas, híbridos e subgrupos. O número de famílias independentes deve ser verificado. Não há corpus coletado nem métricas científicas demonstradas nesta etapa.

### Registro de fontes e direitos (30/11/2026)
| Fonte | Escopo | Decisão |
| --- | --- | --- |
| MULTITuDE (https://doi.org/10.5281/zenodo.10013755) | Notícias, 11 idiomas | Artigo declara finalidade não comercial, metadados indicam CC BY; esclarecer conflito antes de uso comercial. |
| IberAuTexTification (https://huggingface.co/datasets/Genaios/iberautextification) | Vários domínios, PT/EN/ES | Repositório declara CC BY-NC-ND 4.0; portal ODESIA informa CC BY. Não usar comercialmente sem esclarecer direitos. |
| IDMGSP (https://huggingface.co/datasets/tum-nlp/IDMGSP) | Científico, inglês, híbridos | OpenRAIL++ indicado, seção de licenciamento incompleta; verificar termos integrais e direitos das fontes antes de uso. |
| MedAID-ML (https://doi.org/10.20350/digitalCSIC/17276) | Biomédico, inglês/espanhol, sem português | Arquivos restritos, não contornar. |
| SciELO paralelo (https://huggingface.co/datasets/bigbio/scielo) | Científico, PT/EN/ES, alinhamento de sentenças, 2018 | Candidato CC BY 4.0 para construir parte humana; confirmar licenças e reunir artigos completos por família, não concatenar frases aleatórias. Não é corpus rotulado de IA. |

Prioridade: montar corpus próprio a partir de textos científicos com direitos verificados, anteriores a 2020, complementando com exemplos gerados e híbridos sob condições de uso compatíveis e modelos variados. Não usar documentos de clientes, nem contratar geração paga nesta etapa. Acesso à internet do ambiente local não permitiu baixar as bases; não reportar treinamento real.
