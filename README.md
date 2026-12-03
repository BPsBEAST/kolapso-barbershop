# Kolapso Barbershop — BPS Digital Consulting

## Demonstração pública
https://bpsbeast.github.io/kolapso-barbershop/
GitHub Pages apresenta pedidos por WhatsApp, não reservas confirmadas. Os horários são sugestões. As versões raiz, docs e public devem manter os mesmos ficheiros públicos.

## Backend
Node.js 22, Express, sistema de agenda reutilizado do repositório yo.
npm ci
npm start
Página: / ; reservas: /booking.html ; painel: /admin.

## Configuração de produção (não guardar segredos no Git)
- DEFAULT_BUSINESS_SUFFIX=kolapso
- STORAGE_MODE=supabase
- SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY (projeto exclusivo do cliente; executar supabase/schema.sql)
- ADMIN_PASSWORD_HASH (bcrypt)
- ENABLE_ONLINE_BOOKING=false até testes completos; true apenas após aprovação
- BOOKING_NOTIFICATION_CHANNEL=email ou whatsapp
- RESEND_API_KEY, EMAIL_FROM ou WHATSAPP_ACCESS_TOKEN, WHATSAPP_PHONE_NUMBER_ID
- Redis/Upstash para códigos de verificação e limites em múltiplas instâncias (consultar lib/redis.js)
- TURNSTILE_SITE_KEY, TURNSTILE_SECRET_KEY e CRON_SECRET
- GOOGLE_CALENDAR_ENABLED e credenciais próprias se necessário
- CLOUDINARY_CLEANUP_ENABLED=false por omissão; não partilhar credenciais de clientes

## Instagram
A action Refresh Instagram gallery lê INSTAGRAM_ACCESS_TOKEN em Settings > Secrets and variables > Actions. Conta profissional autorizada, permissões de leitura e token válido. Executar manualmente para validar; renovar token antes da expiração. Sem token mantém as fotografias locais.

## Antes da entrega
Confirmar durações e horário com Rui. Testar código de confirmação, concorrência de reservas, pausas, cancelamentos, lembretes, acesso admin, isolamento dos dados, backups, consentimento e política de privacidade. Não utilizar dados reais na demonstração. Confirmar condições de alojamento comercial. Configurar domínio e Search Console; analytics apenas após avaliação de privacidade.
O painel atual tem agenda e indicadores de reservas futuras, não contabilidade. Histórico persistente, lista de espera, fidelização e reagendamento pelo cliente são trabalhos futuros. Nenhuma avaliação Google inventada.
