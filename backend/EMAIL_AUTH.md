# Cadastro por código de email e recuperação de senha

O backend mantém a organização routes → controllers → services → Prisma. O cadastro só cria um usuário e retorna JWT depois da confirmação do código enviado ao email. Antes disso, existe apenas um desafio temporário com email, hash do código, validade e tentativas; não são armazenados senha, CPF ou nickname nessa etapa.

## Configuração

Configurar `DATABASE_URL`, `JWT_SECRET`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM` conforme `.env.example`. O envio usa Nodemailer com SMTP autenticado. Para o projeto acadêmico, uma conta Gmail permite enviar sem comprar domínio. Não há envio simulado em produção.

### Configurar Gmail

1. Usar uma conta Gmail do projeto e ativar a verificação em duas etapas.
2. Gerar uma senha de app em [Senhas de app do Google](https://myaccount.google.com/apppasswords). Algumas contas institucionais ou com Proteção Avançada podem não disponibilizar essa opção.
3. Preencher o arquivo `backend/.env`:

```env
SMTP_HOST="smtp.gmail.com"
SMTP_PORT=465
SMTP_USER="seuprojeto@gmail.com"
SMTP_PASS="SENHA_DE_APP_SEM_ESPACOS"
EMAIL_FROM="Deck-it <seuprojeto@gmail.com>"
```

`SMTP_USER` é a conta que envia as mensagens. `SMTP_PASS` deve ser a senha de app gerada pelo Google, sem os espaços de apresentação, nunca a senha normal da conta. `EMAIL_FROM` deve usar essa mesma conta ou um alias autorizado no Gmail. As credenciais ficam apenas no backend e não devem ser compartilhadas ou versionadas. `RESEND_API_KEY` não é mais utilizada e pode ser removida do ambiente.

A porta 465 usa TLS desde a conexão. Se optar pela porta 587, a implementação exige STARTTLS antes da autenticação. A validação de certificado permanece habilitada. O transportador é reutilizado por instância; reiniciar o backend depois de alterar a configuração. Há timeouts de conexão/saudação de 10 segundos e de inatividade de 15 segundos. Gmail aplica limites e controles de abuso próprios; não é um serviço de envio ilimitado.

Antes de iniciar o backend, executar `npx prisma generate` e `npx prisma migrate deploy`. As migrations adicionam `password_reset_tokens` e `registration_verifications`. A migration `20261205180000_password_recovery_codes` adiciona `verification_id` e `attempts` à tabela de recuperação existente. Execute `npx prisma migrate deploy` e `npx prisma generate` ao atualizar o projeto. As migrations não foram aplicadas a um banco nesta implementação.

Agendar `npm run auth:cleanup` a cada hora para excluir tokens e desafios expirados. A validade é verificada mesmo se a limpeza não executar. Os registros de confirmação guardam apenas o email e os dados necessários à verificação, durante o fluxo temporário.

## Cadastro

1. Solicitar código em `POST /api/auth/register/request-code`:

```json
{ "email": "pessoa@example.com" }
```

Resposta `200`:

```json
{
  "message": "Código enviado para o seu e-mail.",
  "verificationId": "identificador hexadecimal de 64 caracteres"
}
```

O código de seis dígitos é enviado somente por email. O identificador deve ser mantido pelo cliente para a etapa seguinte. Repetir essa chamada reenvia um novo código e invalida o anterior. Em falha de envio, o desafio é removido e a API retorna erro; nenhuma conta é criada.

2. O usuário digita o código recebido e o cliente conclui o cadastro em `POST /api/auth/register`:

```json
{
  "email": "pessoa@example.com",
  "password": "uma frase secreta longa",
  "acceptedTerms": true,
  "nickname": "PlayerOne",
  "verificationId": "identificador recebido na primeira etapa",
  "code": "012345"
}
```

`nickname` e `cpf` continuam opcionais. `code` deve ser string para preservar zeros à esquerda. Sem código válido, não há criação de usuário nem emissão de JWT. O desafio fica vinculado ao email e ao identificador, expira em 10 minutos e permite até cinco tentativas de confirmação. Depois disso, o usuário precisa solicitar outro código. O consumo do desafio e a criação do usuário ocorrem na mesma transação. Tentativa incorreta é contabilizada sem desfazer a contagem por rollback. Código consumido não pode ser reutilizado.

Resposta `201` mantém o contrato existente: mensagem de sucesso, `user` e `token`. Dados inválidos, código ausente/incorreto/expirado, email ou CPF já cadastrados retornam `400` no padrão dos controllers existentes. Contas existentes continuam funcionando. No mobile, a tela `cadastro` integra as duas chamadas: dados e confirmação do código, com opção de reenviar ou editar o email. Senha e desafio ficam somente no estado da tela até a conclusão.

O código usa gerador criptográfico e é persistido como HMAC-SHA256, com o segredo JWT existente e vínculo a email/identificador. O valor original não é salvo no banco. Emails não incluem senha, CPF ou nickname. Novas senhas usam bcrypt com custo 12, mínimo de 6 caracteres e máximo de 72 bytes UTF-8; login de contas existentes permanece disponível.

## Recuperação de senha por código

`POST /api/auth/forgot-password` recebe `{ "email": "pessoa@example.com" }` e envia um código de seis dígitos por email. Retorna `200` com `message` e `verificationId`; o código não é retornado pela API.

O código expira em 10 minutos, permite até cinco tentativas e é de uso único. O reenvio substitui o desafio anterior. O banco guarda somente um HMAC-SHA256 vinculado ao identificador, ao email e à finalidade de recuperação. A coluna legada `token_hash` da tabela `password_reset_tokens` passa a guardar esse HMAC. Um código de cadastro não pode ser usado na recuperação.

`POST /api/auth/reset-password` recebe:

```json
{
  "verificationId": "identificador recebido ao solicitar o código",
  "code": "012345",
  "password": "senha6",
  "passwordConfirmation": "senha6"
}
```

O consumo do código e a troca de senha ocorrem na mesma transação. Código incorreto contabiliza uma tentativa sem alterar a senha; desafio expirado, já consumido ou com tentativas esgotadas é recusado. Falha de envio SMTP remove apenas o desafio correspondente. A resposta de sucesso não inclui JWT. Uma notificação de alteração de senha é enviada; a política de sessões permanece a do projeto.

A nova migration mantém os registros antigos sem identificador, que não podem ser usados no novo fluxo e são removidos pela limpeza após expirar. Links de recuperação antigos deixam de ser aceitos. `PASSWORD_RESET_URL` não é mais usada e pode ser removida do ambiente.

## Integração do frontend

O acesso “Esqueceu sua senha?” no login abre `/esqueci-senha`. Na primeira etapa o usuário informa o email; na segunda, digita o código recebido e a nova senha com confirmação. É possível reenviar o código ou voltar para corrigir o email. Após sucesso, retorna ao login sem autenticação automática. A rota antiga `/redefinir-senha` redireciona para esse fluxo.

A recuperação funciona dentro do Expo Go, sem abrir navegador, configurar domínio ou receber deep link. Senha, código e identificador ficam somente no estado da tela. Configurar `EXPO_PUBLIC_API_URL` em `mobile/.env` com a URL acessível do backend, incluindo `/api`; no celular físico, usar o IP do computador na mesma rede Wi-Fi, não localhost.

As telas reutilizam os componentes e tokens de tema do projeto, com mensagens PT/EN e estados de carregamento. Os testes do mobile são executados com `npm test` dentro de `mobile`.

## Testes

```sh
npm test -- --runInBand tests/auth
npx tsc --noEmit
npx prisma validate
```

Os testes substituem o envio de emails e o acesso ao banco. O envio real e as migrations precisam ser validados em homologação com banco e domínio configurados.

Referências: [OWASP Email Verification](https://cheatsheetseries.owasp.org/cheatsheets/Email_Validation_and_Verification_Cheat_Sheet.html), [OWASP Forgot Password](https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html), [Nodemailer SMTP](https://nodemailer.com/smtp), [Senhas de app do Google](https://support.google.com/accounts/answer/185833?hl=pt-BR).
