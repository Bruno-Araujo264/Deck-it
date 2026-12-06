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

Antes de executar, o backend deve estar ligado, com as migrations aplicadas e `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM` e `JWT_SECRET` configurados. Para Gmail, use uma senha de app em `SMTP_PASS` e a mesma conta de `SMTP_USER` no remetente `EMAIL_FROM`.

O envio agora usa Nodemailer com SMTP do Gmail. As credenciais SMTP ficam somente no `backend/.env`: não devem ser colocadas no ambiente do Bruno, nos headers ou nos corpos das requisições. `auth_email` é o destinatário do teste e pode ser diferente de `SMTP_USER`.

A recuperação agora usa um código de seis dígitos digitado no app ou no Bruno. Não exige domínio, navegador ou PASSWORD_RESET_URL. Aplicar as migrations e gerar o Prisma Client antes de testar.

As requisições **Solicitar Codigo de Cadastro**, **Esqueci Minha Senha** e **Redefinir Senha** têm timeout de 30 segundos para acomodar a comunicação SMTP. Os endpoints, os campos enviados e as verificações das respostas continuam os mesmos.

## Variáveis

No ambiente do Bruno, ajuste `auth_email` para um email seu, que ainda não esteja cadastrado. Preencha as variáveis secretas na aba de segredos do ambiente:

| Variável | Conteúdo |
| --- | --- |
| `registration_password` | Senha inicial, com pelo menos 6 caracteres e no máximo 72 bytes UTF-8 |
| `registration_code` | Código de seis dígitos recebido por email, incluindo zeros à esquerda |
| `new_password` | Nova senha, com as mesmas regras e diferente da senha inicial |
| `recovery_code` | Código de recuperação de seis dígitos recebido por email |

O `recovery_verification_id` é capturado automaticamente em **Esqueci Minha Senha**. O `verification_id` do cadastro é capturado automaticamente da resposta de **Solicitar Codigo de Cadastro** e fica disponível na sessão do Bruno. Não é necessário copiar manualmente. Nenhuma senha, código recebido ou token real é salvo nos arquivos desta coleção.

## Cadastro

1. Execute **Solicitar Codigo de Cadastro**. Deve retornar `200`, com `verificationId`, sem usuário ou JWT.
2. Confira seu email e preencha `registration_code` no Bruno. O código expira em 10 minutos.
3. Execute **Registrar Usuario**. Deve retornar `201`, com usuário e JWT.

Para reenviar o código antes de concluir o cadastro, repita **Solicitar Codigo de Cadastro**, substitua `registration_code` pelo código novo e execute **Registrar Usuario**. O reenvio invalida o desafio anterior. O cadastro permite até cinco tentativas por desafio.

## Recuperação de senha

1. Com a conta já criada, execute **Esqueci Minha Senha**. Deve retornar `200` com `verificationId`, capturado automaticamente em `recovery_verification_id`.
2. Copie os seis dígitos do email para a variável secreta `recovery_code`. O código expira em 10 minutos.
3. Preencha `new_password` e execute **Redefinir Senha**. Deve retornar `200`, sem JWT.
4. Execute **Login Apos Redefinir Senha** para confirmar a nova senha.

Para reenviar, repita **Esqueci Minha Senha** e preencha o novo código. O código e o identificador anteriores deixam de funcionar. Há até cinco tentativas por desafio e ele é consumido no sucesso.

## Cenários de erro

As requisições abaixo devem retornar `400` e possuem verificações do erro específico:

- **Cadastro Sem Codigo - Erro**: tentativa sem confirmação de email.
- **Cadastro Codigo Invalido - Erro**: código com formato inválido, sem gastar tentativas do desafio verdadeiro.
- **Redefinir Senha Codigo Invalido - Erro**: código com formato inválido.
- **Redefinir Senha Confirmacao Diferente - Erro**: senha e confirmação diferentes; não consome o código.

As requisições usam **No Auth**, pois essas rotas são públicas. Elas não dependem do bearer herdado da coleção nem alteram as demais requisições.

Execute os fluxos manualmente: há etapas que dependem da leitura do email, portanto rodar a coleção inteira de uma vez não conclui esses fluxos automaticamente. As requisições incluem verificações de status e de conteúdo da resposta.
