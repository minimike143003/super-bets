# SUPER BETS

Website oficial, PWA e central de administração.

## Verificação antes de publicar

Numa cópia completa do repositório, com Node.js 20 ou superior:

```sh
node scripts/refresh-public-assets.cjs
node scripts/check-release.cjs
```

O primeiro comando atualiza versões dos ficheiros públicos e da administração. O segundo valida as versões e executa todos os testes locais, com código de saída diferente de zero se existir uma falha. Não precisa de dependências externas, credenciais, contas de teste ou de enviar mensagens ao Telegram.

Publica a alteração apenas quando todos os testes passarem; confirma também o deploy em produção e os fluxos reais em iPhone/Android. Os testes locais não garantem o funcionamento dos serviços externos ou dos dispositivos físicos.

Não alteres `run_worker_first` de forma a excluir as rotas do perfil e da administração das proteções HTTP. Os ficheiros internos são excluídos dos assets públicos através de `.assetsignore`.
