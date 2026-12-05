import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

async function client(response, ok = true) {
  const requests = [];
  const stored = [];
  const context = vm.createContext({ process: { env: {} }, URLSearchParams,
    fetch: async (url, options) => { requests.push({ url, ...options }); return { ok, json: async () => response }; },
  });
  const module = new vm.SourceTextModule(await readFile(new URL('../api/client.js', import.meta.url), 'utf8'), { context });
  await module.link(async (specifier) => {
    const exports = specifier === 'react-native' ? { Platform: { OS: 'ios' } } : {
      getItemAsync: async () => 'existing-jwt',
      setItemAsync: async (...args) => stored.push(args),
      deleteItemAsync: async () => {},
    };
    return new vm.SyntheticModule(Object.keys(exports), function () {
      for (const [key, value] of Object.entries(exports)) this.setExport(key, value);
    }, { context });
  });
  await module.evaluate();
  return { api: module.namespace, requests, stored };
}

test('solicita código sem transmitir senha, JWT existente ou criar sessão', async () => {
  const { api, requests, stored } = await client({ verificationId: 'challenge' });
  await api.requestRegistrationCode('user@example.com');
  assert.equal(requests[0].url.endsWith('/auth/register/request-code'), true);
  assert.deepEqual(JSON.parse(requests[0].body), { email: 'user@example.com' });
  assert.equal(requests[0].headers.Authorization, undefined);
  assert.equal(stored.length, 0);
});

test('cadastro envia código e desafio e armazena somente JWT da confirmação', async () => {
  const { api, requests, stored } = await client({ token: 'confirmed-jwt' });
  await api.register({ email: 'user@example.com', password: 'UmaSenhaLonga123!', acceptedTerms: true, verificationId: 'challenge', code: '012345' });
  const body = JSON.parse(requests[0].body);
  assert.equal(body.verificationId, 'challenge');
  assert.equal(body.code, '012345');
  assert.deepEqual(stored, [['deck-it-token', 'confirmed-jwt']]);
});

test('recuperação e redefinição não autenticam automaticamente', async () => {
  const { api, requests, stored } = await client({ verificationId: 'a'.repeat(64) });
  const challenge = await api.forgotPassword('user@example.com');
  await api.resetPassword({ verificationId: challenge.verificationId, code: '012345', password: 'UmaSenhaLonga123!', passwordConfirmation: 'UmaSenhaLonga123!' });
  assert.equal(requests[0].url.endsWith('/auth/forgot-password'), true);
  assert.equal(requests[1].url.endsWith('/auth/reset-password'), true);
  assert.equal(JSON.parse(requests[1].body).passwordConfirmation, 'UmaSenhaLonga123!');
  assert.equal(JSON.parse(requests[1].body).code, '012345');
  assert.equal(JSON.parse(requests[1].body).verificationId, challenge.verificationId);
  assert.equal(JSON.parse(requests[1].body).token, undefined);
  assert.equal(stored.length, 0);
  assert.equal(requests.every((request) => !request.headers.Authorization), true);
});

test('propaga rejeição do backend sem armazenar sessão', async () => {
  const { api, stored } = await client({ error: 'Código de verificação inválido ou expirado.' }, false);
  await assert.rejects(api.register({ email: 'user@example.com', verificationId: 'challenge', code: '000000' }), /Código de verificação inválido ou expirado/);
  assert.equal(stored.length, 0);
});

test('resposta incompleta não avança a confirmação nem cria sessão', async () => {
  const { api, stored } = await client({});
  await assert.rejects(api.requestRegistrationCode('user@example.com'), /confirmação do email/);
  await assert.rejects(api.forgotPassword('user@example.com'), /recuperação de senha/);
  await assert.rejects(api.register({ email: 'user@example.com', code: '012345' }), /não contém um token/);
  assert.equal(stored.length, 0);
});
