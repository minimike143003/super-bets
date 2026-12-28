# SUPER BETS — notificações Web Push

A aplicação já permite gerir as preferências, mas não pede a permissão do browser até o serviço estar operacional.

## Instalação (projeto Supabase existente)

1. Aplicar apenas a migração `migrations/20261227000000_sb_push.sql`, no projeto correto. Cria duas tabelas novas, privadas (RLS e permissões service_role); não altera as tabelas atuais.
2. Publicar a Edge Function `sb-push` a partir de `functions/sb-push/index.ts`, com a opção verify_jwt=false. A função verifica explicitamente o JWT de cada utilizador e autentica o cron com uma assinatura HMAC temporária; o segredo aleatório privado não sai da base de dados nem da função. Usa as variáveis SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY do próprio ambiente; nunca copiar a chave para o site.
3. Executar `push-enable.sql` só depois de a função estar publicada. O cron inicial gera as chaves VAPID no servidor e mantém-nas privadas. Aplicar também a migração `20261228180000_sb_fast_push.sql` e publicar a função atualizada; o cron passa a verificar trabalho pendente a cada 20 segundos e mantém o heartbeat de aproximadamente dois minutos quando ocioso.
4. Confirmar no SQL Editor que existe uma execução recente: `select enabled, last_tick_at, public_key is not null as keys_ready from public.sb_push_settings where id=1;`. Não selecionar nem partilhar a chave privada ou segredo do cron.
5. Na PWA instalada, iniciar sessão, adicionar um jogo de futebol aos favoritos e ativar as notificações. Testar num dispositivo real, com a app fechada, quando houver uma alteração confirmada do marcador. Testar o aviso VIP com uma conta aprovada e confirmar que contas sem acesso não recebem esse aviso.

## Limites e controlo
- A fila inicial trata até 25 dispositivos por execução, até cinco jogos de futebol por dispositivo; o serviço consulta os resultados fornecidos pelo próprio site. Os prognósticos VIP acionam o envio no servidor após a publicação; os jogos são verificados a cada 20 segundos quando existem favoritos monitorizados, sujeitos à resposta da fonte e ao limite por execução. A entrega depende também do serviço push do dispositivo.
- Os avisos VIP não incluem o conteúdo protegido. A autorização é verificada antes de enviar.
- Para pausar o envio sem apagar subscrições: `update public.sb_push_settings set enabled=false where id=1;`.
- O dispatcher e a rejeição de acessos não autorizados foram testados no Supabase; a entrega efetiva deve ainda ser testada com um dispositivo inscrito.

