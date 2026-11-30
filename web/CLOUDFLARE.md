# PlagIA — migração para Cloudflare Workers

Ramo isolado: `plagia-cloudflare`. O ramo em produção na Vercel continua intacto.
Não mudar DNS, repositório painel-nice, banco Supabase nem restrições de pagamento nesta etapa.

## Conectar pelo painel Cloudflare

1. Entre em https://dash.cloudflare.com/ e acesse Workers & Pages > Create > Import a repository.
2. Autorize GitHub somente para peas8810/ia_plagio_novo e selecione a branch plagia-cloudflare.
3. Nome do Worker: plagia. Root directory: web. Node.js 22 (ou versão compatível mais recente).
4. Build command: npm run cf:build. Deploy command: npm run cf:deploy.
5. Use Workers Free. Não ative serviços pagos ou bindings R2. O arquivo wrangler.jsonc mantém pagamentos e IA desativados na primeira publicação.
6. Configure no Worker as variáveis SUPABASE_URL (https://cfdikpaezzmxgnenzbep.supabase.co), SUPABASE_ANON_KEY (copie do painel Supabase), PLAGIA_ADMIN_EMAIL e PLAGIA_AUTH_REDIRECT_URL (a URL HTTPS do novo Worker + /plagio). Configure OPENAI_API_KEY como Secret, nunca no GitHub. Se necessário, OPENALEX_API_KEY também como Secret. Não configure SUPABASE_SERVICE_ROLE_KEY: o backend usa a Edge Function autenticada já implantada.
7. Acrescente a URL exata do Worker + /plagio à lista de Redirect URLs no Supabase Auth. Preserve o endereço Vercel existente até a troca final.

## Testes e liberação

- npm test; build OpenNext e teste do runtime com npm run cf:preview.
- Confirme carregamento de /plagio e de seus recursos /plagio/_next/; teste extração PDF/DOCX/TXT.
- Teste login confirmado, histórico, pesquisa, requisições sem autorização negadas e acesso apenas do proprietário.
- Valide consumo CPU e memória real no plano Free, em particular OCR, geração PDF e QR Code.
- Após validar, habilite IA e PIX apenas na configuração do Worker de teste (atualizar vars no wrangler.jsonc e publicar) e confirme o fluxo completo com a conta de homologação. O backend continua restrito ao piloto. Não marque como pago sem confirmação bancária.
- Não substitua o endereço protocolo.me/plagio antes de validar a URL Workers. O domínio atualmente encaminha via GitHub Pages; após testes, altere somente plagio/index.html no repositório painel-nice.
- Para manter protocolo.me/plagio na barra de endereço, em vez de redirecionar para workers.dev, configurar rota de Worker em Cloudflare DNS para protocolo.me/plagio* e www.protocolo.me/plagio* requer auditoria do domínio completo, incluindo MX/TXT, antes de mudar nameservers. Não mudar DNS neste teste.
- Se Worker Free exceder os limites (10 ms CPU por invocação), avaliar separação de processamento pesado no backend ou hospedagem cPanel antes de contratar plano pago.

Referências: https://developers.cloudflare.com/workers/framework-guides/web-apps/opennext/ e https://developers.cloudflare.com/workers/platform/limits/.
