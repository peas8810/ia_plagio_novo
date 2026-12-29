# PlagIA — fase 0.3: revisão científica e preparação do fine-tuning

Data: 28/12/2026. Estado: experimental, não publicado. 3.000 pares candidatos; zero aprovados por pessoas. 13 lotes: 9 de treino (2.070 pares), 3 de validação (716), 1 holdout congelado (214). O primeiro lote mantém os mesmos 240 IDs da versão 0.2.

## Revisão
Encaminhe o ZIP A a um revisor humano autorizado e o ZIP B a outro. Cada um terá os mesmos lotes, em ordens distintas, sem a proposta de classificação. Não compartilhe a base rotulada ou a fila do outro revisor. O operador deve verificar identidade, independência e autorização fora do software. O sistema não autentica revisores, não atribui identidades fictícias e não simula aprovação editorial. Comece pelo train-01. Reserve holdout-01 para avaliação independente, sem acesso pela equipe de treinamento.

Preencher somente label e notes. Valores: verbatim, paraphrase, translation, contradiction, partial_entailment, same_topic, independent, uncertain, exclude.
Não emitir decisão de plágio. Uma passagem pode ser semelhante legitimamente. Controles fictícios não representam pesquisa. Se houver ambiguidade, uncertain. Preserve negação, unidades, população, período e condições. Não edite ID, hash, idioma ou texto.

Para consolidar, use JSON privado com cada lote recebido, os caminhos dos CSVs devolvidos e dois IDs autorizados. Exemplo de esquema (placeholders; não representa aprovações):
```json
[{"batch_id":"train-01","first":"ARQUIVO_A.csv","second":"ARQUIVO_B.csv","reviewer_ids":["ID_A","ID_B"]}]
```
A lista autorizada é JSON de IDs reais. Rodar com a base 0.2 extraída:
```sh
python review_campaign.py consolidate --dataset /private/v02/dataset --registry registry.json --submissions submissions.json --authorized authorized.json --out reviewed.csv
python train_nli.py --dataset /private/v02/dataset --review-csv reviewed.csv --reviewers authorized.json
```
A consolidação aceita múltiplos lotes em uma única operação, impede sobreposição e não altera a fila original. Reexecutar com a lista completa de submissões em um novo arquivo para preservar revisões anteriores.

## Treinamento
Só inicia se houver quantidade, diversidade de famílias e exemplos não sintéticos suficientes por classe NLI em treino e validação. Relações parciais são excluídas do treino por falta de rótulo direcional. Equivalência semântica (paráfrase/tradução/idêntico) mapeia para entailment nas duas direções, contradição para contradiction, mesmo tema/independente para neutral. Não é classificação automática de plágio.
O modelo ONNX INT8 de inferência NÃO é um checkpoint treinável. O script train_nli.py exige o checkpoint local safetensors treinável do mDeBERTa-v3-base-mnli-xnli, revisão 8adb042d524ecd5c26d3e3ba0e3fbcf7e2d0864c, acompanhada de manifesto de arquivos SHA-256 preparado e verificado por operador confiável. O manifesto local deve listar todos os arquivos do diretório, sem links simbólicos, com repository, revision e files [{name, sha256}]. Nenhuma transferência de dados, nem execução de código remoto. O treinamento exige torch e transformers em ambiente isolado; dependências e pesos não estavam presentes neste ambiente, então não houve execução real de backpropagation ou fine-tuning. Código compilado; guardas e processos de dados testados.
```sh
python train_nli.py --dataset /private/v02/dataset --review-csv reviewed.csv --reviewers authorized.json --checkpoint /private/trainable-model --checkpoint-manifest model_manifest.json --out /private/candidate --device cpu
```
CPU é configuração inicial; GPU opcional mediante medição/autorização. Não publicar automaticamente o checkpoint.

## Avaliação independente e liberação
Após revisão, predict_holdout.py compara baseline ONNX previamente verificado com checkpoint candidato local, nas duas direções, com abstenção e teste de comprimento. release_gate.py mede precisão, recall, falsos sinais de equivalência, cobertura e intervalos de Wilson (descritivos, não ajustados à dependência entre artigos). Critério piloto proposto: pelo menos 30 exemplos por categoria crítica; recall de paráfrase PT >=85%; falsa equivalência em contradição <=2% e neutro <=5%; precisão de equivalência >=95%; cobertura >=80%; macro recall pelo menos 3 p.p. maior que baseline sem regressão de falsas equivalências. Mesmo aprovação piloto não autoriza produção.
O holdout atual possui apenas 4 candidatos de paráfrase e 3 de contradição; será necessário um desafio independente com pelo menos 30 pares revisados por categoria crítica, originados de novos artigos licenciados não usados no treinamento (preferencialmente 100 por categoria, diversidade de DOI, áreas e idiomas). Dois revisores devem validar os pares; não reutilizar exemplos sintéticos de treinamento. Uma avaliação documental de ponta a ponta, representatividade e análise por clusters de artigos, segurança, carga, custos e rollback são pré-requisitos de produção. Nenhum resultado de desempenho novo foi medido nesta rodada.
