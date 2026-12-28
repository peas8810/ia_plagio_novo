# PlagIA — Dataset de Integridade Científica v0.2 (experimental)
 
## O que mudou
- 3.000 pares candidatos, 1.446 a mais que v0.1.
- 1.296 novos pares de 144 cenários fictícios, derivados de seis famílias de moldes de relações semânticas.
- 150 novos pares de trechos de resumos licenciados (90 PT, 30 EN, 30 ES); 75 versus resumo integral e 75 entre duas frases diferentes do mesmo resumo. Somente a origem/licença e integridade textual foram verificadas, não a equivalência.
- Nenhuma publicação adicional recuperada; continuam 152 artigos, 420 resumos.
- Preservados os registros e pares v0.1, inclusive os 214 do holdout. Nenhum dado suplementar no holdout.
- Não houve treinamento ou alterações em produção.
- Os 1.296 pares novos sintéticos NÃO são 1.296 observações independentes. Eles repetem seis moldes, possuem identificadores artificiais e podem induzir atalhos; será necessário reduzir o peso, criar mais exemplos reais revisados, testar em holdout independente e medir por família, classe e idioma. Não considerar os rótulos candidatos evidência científica ou plágio.
 
## Como revisar — primeiro lote de 240 pares de treino
1. Encaminhar apenas reviewer_A.csv ao revisor A e apenas reviewer_B.csv ao B; não encaminhar o dataset rotulado nem batch.json para evitar viés. Os mesmos pares aparecem em ordens diferentes.
2. Em cada linha, preencher somente label e notes. Rótulos permitidos: verbatim (idêntico), paraphrase (mesmo significado e idioma), translation (mesmo significado em outro idioma), contradiction (incompatibilidade sob as mesmas condições), partial_entailment (correspondência parcial), same_topic (mesmo assunto sem proposição equivalente), independent (sem relação), uncertain (incerto), exclude (excluir).
3. Preservar unidade, população, negação, quantidade e condições; não inferir má conduta. Os cenários fictícios não são estudos reais. Em dúvida, usar uncertain.
4. Operador autorizado: manter a lista privada de IDs dos dois revisores humanos, em JSON, e verificar identidade e independência fora deste utilitário. A CLI verifica correspondência com a lista, não autentica pessoas. Nenhuma identidade foi cadastrada automaticamente.
5. Combinar as duas planilhas, sem mexer no original:
 
```sh
python blind_review.py merge --dataset ../dataset --batch ../review_batch_train/batch.json --first reviewer_A.csv --second reviewer_B.csv --reviewer-ids ID_A ID_B --authorized authorized_reviewers.json --out reviewed.csv
python review.py --dataset ../dataset --review-csv reviewed.csv --reviewers authorized_reviewers.json --split train --out train_approved.jsonl
```
 
Somente rótulos concordantes de dois IDs distintos autorizados são exportados. O holdout é bloqueado pelo exportador. Lotes adicionais devem ser controlados para não sobrescrever revisões anteriores; o lote inicial não realiza autenticação ou consolidação de revisões entre lotes.
 
## Reproduzir
```sh
python expand_v02.py --base /caminho/v01/dataset --out /caminho/v02/dataset
PLAGIA_V01_DATASET=/caminho/v01/dataset python -m unittest discover -s . -v
python blind_review.py create --dataset /caminho/v02/dataset --out /caminho/lote --split train --limit 240
```
Os testes de integração v0.2 exigem o pacote privado v0.1 e são explicitamente ignorados quando ele não está presente. A base, fila de revisão e arquivos de revisores não devem ser enviados ao Git.
