# URL pública institucional do PlagIA

A aplicação permanece em Cloudflare Workers (worker `plagio`); o GitHub é apenas o repositório. A URL atual `https://plagio.peas8810.workers.dev/plagio` continua funcionando enquanto não se concluir a migração.

## Procedimento (não executado nesta proposta)
1. Escolher domínio/subdomínio pertencente à UJN. Para subdomínio dedicado, associá-lo ao worker como Custom Domain numa zona Cloudflare ativa e adicionar redirecionamento somente da raiz para `/plagio`. Para endereço no domínio institucional, verificar o servidor/site existente e configurar route somente para `/plagio` e `/plagio/*`; não alterar outros caminhos nem o DNS do domínio principal. Ver https://developers.cloudflare.com/workers/configuration/routing/custom-domains/.
2. Validar o HTTPS e o acesso ao aplicativo, assets, API, termos e validação de relatórios.
3. No Supabase Auth, adicionar o novo endereço HTTPS exato, incluindo `/plagio`, na lista de redirects autorizados. Manter os antigos enquanto existirem links/fluxos ativos. Ver https://supabase.com/docs/guides/auth/redirect-urls.
4. Só após essas verificações, definir no Worker `PLAGIA_PUBLIC_URL` para o novo endereço completo `https://<dominio-autorizado>/plagio`, e alinhar `PLAGIA_AUTH_REDIRECT_URL` se já estiver configurado. Cadastro, OAuth e novos QR codes passam a usar o novo domínio. O callback OAuth dos provedores continua sendo o do Supabase.
5. Testar cadastro/confirmação, Google PKCE, login e histórico, PIX, WhatsApp, PDF/QR novo e validação de PDFs antigos, em desktop e mobile. Verificar também links externos nos demais sites da UJN.
6. Manter o workers.dev disponível para PDFs já emitidos. Evitar redirecionamento indiscriminado de POST/API e transações OAuth em andamento. Se necessário, redirecionar apenas páginas de entrada e de validação (preservando parâmetros); validar antes de desativar ou redirecionar o domínio antigo.
7. Rollback: restaurar variáveis de ambiente anteriores e manter o domínio anterior na allowlist. Não alterar bancos, pagamentos ou relatórios.

O código preserva os fallbacks atuais enquanto as variáveis não forem definidas. Nenhum domínio é adquirido nem DNS alterado pelo código.
