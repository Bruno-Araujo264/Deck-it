# Cadastro por código de email e recuperação de senha

O backend mantém a organização routes → controllers → services → Prisma. O cadastro só cria um usuário e retorna JWT depois da confirmação do código enviado ao email. Antes disso, existe apenas um desafio temporário com email, hash do código, validade e tentativas; não são armazenados senha, CPF ou nickname nessa etapa.

## Configuração

Configurar `DATABASE_URL`, `JWT_SECRET`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM` e `PASSWORD_RESET_URL` conforme `.env.example`. O envio usa Nodemailer com SMTP autenticado. Para o projeto acadêmico, uma conta Gmail permite enviar sem comprar domínio. Não há envio simulado em produção.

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
PASSWORD_RESET_URL="http://localhost:8081/redefinir-senha"
```

`SMTP_USER` é a conta que envia as mensagens. `SMTP_PASS` deve ser a senha de app gerada pelo Google, sem os espaços de apresentação, nunca a senha normal da conta. `EMAIL_FROM` deve usar essa mesma conta ou um alias autorizado no Gmail. As credenciais ficam apenas no backend e não devem ser compartilhadas ou versionadas. `RESEND_API_KEY` não é mais utilizada e pode ser removida do ambiente.

A porta 465 usa TLS desde a conexão. Se optar pela porta 587, a implementação exige STARTTLS antes da autenticação. A validação de certificado permanece habilitada. O transportador é reutilizado por instância; reiniciar o backend depois de alterar a configuração. Há timeouts de conexão/saudação de 10 segundos e de inatividade de 15 segundos. Gmail aplica limites e controles de abuso próprios; não é um serviço de envio ilimitado.

Antes de iniciar o backend, executar `npx prisma generate` e `npx prisma migrate deploy`. As migrations adicionam `password_reset_tokens` e `registration_verifications`. Elas não foram aplicadas a um banco nesta implementação.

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

## Recuperação de senha

`POST /api/auth/forgot-password` recebe `{ "email": "pessoa@example.com" }` e envia um link de uso único, válido por 15 minutos, para a conta cadastrada. O banco guarda somente o hash SHA-256 do token aleatório. Um novo pedido substitui o token anterior; falha de envio remove o token emitido.

`PASSWORD_RESET_URL` deve ser uma URL completa HTTP ou HTTPS apontando para a rota `/redefinir-senha` do frontend. Não há restrições por ambiente ou rede local. O backend acrescenta o token no fragmento. Essa página lê `#token=...` e envia o token no corpo de `POST /api/auth/reset-password`:

```json
{
  "token": "token hexadecimal de 64 caracteres",
  "password": "uma frase secreta longa",
  "passwordConfirmation": "uma frase secreta longa"
}
```

O consumo do token e a troca da senha são atômicos. A resposta de sucesso não inclui JWT. O usuário recebe uma notificação de alteração da senha; falha dessa notificação não desfaz a troca. As sessões existentes mantêm o comportamento anterior do projeto.

Não foram adicionados limitadores gerais de requisições, uniformização de respostas de autenticação, revogação de sessões ou infraestrutura de logs. A limitação de cinco tentativas pertence exclusivamente ao desafio de cadastro de seis dígitos.

## Integração do frontend

Para testar sem domínio, executar `npx expo start --web` dentro de `mobile` e configurar `PASSWORD_RESET_URL="http://IP_DO_PC:8081/redefinir-senha"` no `backend/.env`. Reiniciar o backend após alterar o ambiente. No celular, usar o IP do computador, nunca `localhost`, e manter ambos na mesma rede Wi-Fi. O link pode abrir a versão web; no Expo Go, também é possível colar o link recebido na tela de redefinição pelo botão “Já tenho o link de recuperação”.

O link “Esqueceu sua senha?” do login abre `/esqueci-senha`. Após envio, a tela mostra a confirmação, permite reenviar o email ou abrir `/redefinir-senha` para colar o link. A redefinição inclui nova senha, confirmação e retorno ao login após sucesso, sem autenticação automática.

Configurar `EXPO_PUBLIC_API_URL` em `mobile/.env` com a URL acessível do backend, incluindo `/api`, e reiniciar o Expo após alterar essa variável. Em aparelho físico, `localhost` é o próprio aparelho; usar o IP do computador ou a URL de homologação. No emulador Android, a máquina host normalmente é acessível por `10.0.2.2`.

Para receber links HTTPS diretamente no app nativo, a infraestrutura precisa configurar Universal Links/App Links para o domínio publicado. O esquema existente `deck-it` também pode abrir a rota de redefinição. Enquanto a associação de domínio não estiver configurada, o usuário pode concluir pelo frontend web ou colar o link recebido na tela do app. O formulário não coloca senhas em parâmetros de navegação nem salva códigos em armazenamento persistente.

As novas telas reutilizam os componentes e tokens de tema do projeto, têm mensagens PT/EN, validação de campos, estados de carregamento e bloqueio de envio duplicado. Os testes do mobile são executados com `npm test` dentro da pasta `mobile`.

## Testes

```sh
npm test -- --runInBand tests/auth
npx tsc --noEmit
npx prisma validate
```

Os testes substituem o envio de emails e o acesso ao banco. O envio real e as migrations precisam ser validados em homologação com banco e domínio configurados.

Referências: [OWASP Email Verification](https://cheatsheetseries.owasp.org/cheatsheets/Email_Validation_and_Verification_Cheat_Sheet.html), [OWASP Forgot Password](https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html), [Nodemailer SMTP](https://nodemailer.com/smtp), [Senhas de app do Google](https://support.google.com/accounts/answer/185833?hl=pt-BR).
