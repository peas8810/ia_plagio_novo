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
