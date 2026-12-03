# Testar cadastro e recuperação de senha no Bruno

Abra a coleção desta pasta pelo `opencollection.yml` e selecione o ambiente **Autenticacao Local**. A URL padrão é `http://localhost:3000/api`.

## Organização da coleção

- **Autenticacao/Cadastro**: solicitar código e concluir cadastro; cenários inválidos em **Erros**.
- **Autenticacao/Login**: login de usuário.
- **Autenticacao/Recuperacao de Senha**: solicitar recuperação, redefinir senha e testar login com a nova senha; cenários inválidos em **Erros**.
- **Usuarios**: perfil e troca de senha autenticada.
- **Jogos**: consulta e manutenção de jogos.
- **Decks**: decks e cartas dos decks.
- **Cartas**: consultas de cartas.
- **Precos**: histórico de preços e avaliação de deck.
- **Jogos Acompanhados**: jogos seguidos pelo usuário.

O arquivo da coleção e a pasta `environments` permanecem na raiz. URLs, corpos, autenticação e scripts das requisições foram preservados.

Antes de executar, o backend deve estar ligado, com as migrations aplicadas e `RESEND_API_KEY`, `EMAIL_FROM`, `PASSWORD_RESET_URL` e `JWT_SECRET` configurados.

## Variáveis

No ambiente do Bruno, ajuste `auth_email` para um email seu, que ainda não esteja cadastrado. Preencha as variáveis secretas na aba de segredos do ambiente:

| Variável | Conteúdo |
| --- | --- |
| `registration_password` | Senha inicial, com pelo menos 15 caracteres e no máximo 72 bytes UTF-8 |
| `registration_code` | Código de seis dígitos recebido por email, incluindo zeros à esquerda |
| `new_password` | Nova senha, com as mesmas regras e diferente da senha inicial |
| `password_reset_token` | Somente o valor depois de `#token=` no link de recuperação |

O `verification_id` é capturado automaticamente da resposta de **Solicitar Codigo de Cadastro** e fica disponível na sessão do Bruno. Não é necessário copiar manualmente. Nenhuma senha, código recebido ou token real é salvo nos arquivos desta coleção.

## Cadastro

1. Execute **Solicitar Codigo de Cadastro**. Deve retornar `200`, com `verificationId`, sem usuário ou JWT.
2. Confira seu email e preencha `registration_code` no Bruno. O código expira em 10 minutos.
3. Execute **Registrar Usuario**. Deve retornar `201`, com usuário e JWT.

Para reenviar o código antes de concluir o cadastro, repita **Solicitar Codigo de Cadastro**, substitua `registration_code` pelo código novo e execute **Registrar Usuario**. O reenvio invalida o desafio anterior. O cadastro permite até cinco tentativas por desafio.

## Recuperação de senha

1. Com a conta já criada, execute **Esqueci Minha Senha**. Deve retornar `200`.
2. Copie o token do link recebido por email para `password_reset_token`, sem a URL e sem `#token=`. Ele expira em 15 minutos.
3. Preencha `new_password` e execute **Redefinir Senha**. Deve retornar `200`, sem JWT.
4. Execute **Login Apos Redefinir Senha**. Deve retornar `200`, com JWT.

Um novo pedido de recuperação invalida o token anterior. O token também deixa de funcionar depois da redefinição bem-sucedida.

## Cenários de erro

As requisições abaixo devem retornar `400` e possuem verificações do erro específico:

- **Cadastro Sem Codigo - Erro**: tentativa sem confirmação de email.
- **Cadastro Codigo Invalido - Erro**: código com formato inválido, sem gastar tentativas do desafio verdadeiro.
- **Redefinir Senha Token Invalido - Erro**: token com formato inválido.
- **Redefinir Senha Confirmacao Diferente - Erro**: senha e confirmação diferentes; não consome o token.

As requisições usam **No Auth**, pois essas rotas são públicas. Elas não dependem do bearer herdado da coleção nem alteram as demais requisições.

Execute os fluxos manualmente: há etapas que dependem da leitura do email, portanto rodar a coleção inteira de uma vez não conclui esses fluxos automaticamente. As requisições incluem verificações de status e de conteúdo da resposta.
