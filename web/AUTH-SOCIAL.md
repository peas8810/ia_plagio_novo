# PlagIA — autenticação social (homologação)

Google e e-mail/senha permanecem. GitHub, Microsoft (Azure) e Facebook usam o mesmo fluxo Supabase Auth + PKCE, com troca do código no servidor. Os botões só são habilitados quando o Supabase informa que o provedor está ativo.

## Configuração externa — não realizada neste PR

Projeto: cfdikpaezzmxgnenzbep. Callback OAuth a registrar no provedor: https://cfdikpaezzmxgnenzbep.supabase.co/auth/v1/callback. No Supabase, conferir a allowlist de redirects e a variável PLAGIA_AUTH_REDIRECT_URL da implantação (somente HTTPS, caminho /plagio, origem exata). Para testes usar projeto de homologação e seus respectivos callbacks.

- Facebook: Meta for Developers > criar app e configurar Facebook Login, callback, App ID e App Secret. Configurar URL pública de política de privacidade, exclusão de dados e modo público de acordo com os requisitos da Meta. https://supabase.com/docs/guides/auth/social-login/auth-facebook
- GitHub: Settings > Developer settings > OAuth Apps; cadastrar homepage e callback; inserir Client ID e Client Secret no Supabase. https://supabase.com/docs/guides/auth/social-login/auth-github
- Microsoft: Microsoft Entra ID > App registrations; tipo de conta adequado (pessoal e institucional conforme público), callback Web, Client ID e valor do Client Secret; configurar a claim opcional xms_edov no token ID conforme documentação para impedir associação por e-mail não verificado; solicitar scope email. Não permitir contas sem e-mail. https://supabase.com/docs/guides/auth/social-login/auth-azure

Inserir segredos exclusivamente no painel Supabase; não incluir no Git, frontend, logs ou chat. Habilitar individualmente após validar a configuração do provedor. Não habilitar a opção de login sem e-mail. Não alterar políticas RLS, pagamentos ou relatórios. Não criar associação manual por e-mail não verificado. E-mails distintos podem gerar contas distintas: eventual reconciliação requer prova de titularidade.

## ORCID (etapa separada, bloqueada)

A API pública não permite uso em produtos geradores de receita. Para o PlagIA, obter autorização/licença comercial da ORCID antes de integrar, verificar elegibilidade e custo no CNPJ da UJN. Referências: https://info.orcid.org/public-client-terms-of-service/ e https://info.orcid.org/membership/.
A integração personalizada via Supabase OAuth/OIDC deve ser testada em sandbox; o identificador ORCID não substitui e-mail verificado. Se o provedor não retornar e-mail verificado, exigir vinculação a conta PlagIA previamente autenticada e confirmação de titularidade; não criar e-mails fictícios, não relaxar a validação atual, nem mesclar contas. Não habilitar login ORCID até estes requisitos serem atendidos. https://supabase.com/docs/guides/auth/custom-oauth-providers

## Critérios de aceite antes do merge/produção

- CI: testes, build Next e OpenNext.
- Google existente e e-mail/senha: entrar, histórico, pagamento, PDF, perfil e WhatsApp.
- Cada novo provedor: cadastro, login recorrente, e-mail verificado, cancelamento, retorno, erro, conta existente com mesmo e-mail (verificar UUID e relatórios), conta com e-mail distinto, verificação de isolamento e de permissões de administrador.
- Testar desktop, mobile, PT/EN/ES. Não aceitar alteração de origem, provider desconhecido, sessão vencida ou código reutilizado.
- Testar retorno de OAuth sem e-mail (recusar); não mesclar automaticamente contas distintas.
- Confirmar que a privacidade descreve os novos provedores e que continuam válidos os termos e consentimentos de contato.
- Rollback: desabilitar o provedor no Supabase e reverter o commit se necessário; não excluir usuários nem dados.

A alteração não cria dependências NPM, banco ou infraestrutura nova. Custos externos e elegibilidade de contas são separados.
