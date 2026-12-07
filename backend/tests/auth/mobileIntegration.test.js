import { jest } from '@jest/globals';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import express from 'express';
import request from 'supertest';
jest.unstable_mockModule('../../src/db/client.js', () => ({ default: {} }));
const { default: router } = await import('../../src/routes/authRoutes.js');
const { AuthService } = await import('../../src/services/authService.js');
const app = express();
app.use(express.json());
app.use('/api/auth', router);
async function mobileClient() {
    const stored = [];
    const context = vm.createContext({
        process: { env: { EXPO_PUBLIC_API_URL: 'http://backend.test/api' } }, URLSearchParams,
        fetch: async (url, options) => {
            const response = await request(app).post(new URL(url).pathname).send(JSON.parse(options.body));
            return { ok: response.status >= 200 && response.status < 300, json: async () => response.body };
        },
    });
    const client = new vm.SourceTextModule(await readFile(new URL('../../../mobile/api/client.js', import.meta.url), 'utf8'), { context });
    await client.link(async (specifier) => {
        const values = specifier === 'react-native'
            ? { Platform: { OS: 'ios' } }
            : { getItemAsync: async () => null, setItemAsync: async (...args) => { stored.push(args); }, deleteItemAsync: async () => { } };
        return new vm.SyntheticModule(Object.keys(values), function () {
            for (const [key, value] of Object.entries(values))
                this.setExport(key, value);
        }, { context });
    });
    await client.evaluate();
    return { api: client.namespace, stored };
}
describe('Integração do cliente mobile com as rotas do backend', () => {
    afterEach(() => jest.restoreAllMocks());
    it('solicita código e conclui cadastro com os campos exigidos pelo controller', async () => {
        const verificationId = 'a'.repeat(64);
        const send = jest.spyOn(AuthService.prototype, 'requestRegistrationCode').mockResolvedValue({ verificationId });
        const register = jest.spyOn(AuthService.prototype, 'register').mockResolvedValue({ user: { id: 1, email: 'user@example.com' }, token: 'confirmed-jwt' });
        const { api, stored } = await mobileClient();
        const challenge = await api.requestRegistrationCode('user@example.com');
        expect(send).toHaveBeenCalledWith('user@example.com');
        expect(stored).toEqual([]);
        await api.register({ email: 'user@example.com', nickname: 'Player', password: 'UmaSenhaLonga123!', acceptedTerms: true, verificationId: challenge.verificationId, code: '012345' });
        expect(register).toHaveBeenCalledWith('user@example.com', 'UmaSenhaLonga123!', true, 'Player', undefined, verificationId, '012345');
        expect(stored).toEqual([['deck-it-token', 'confirmed-jwt']]);
    });
    it('solicita recuperação e envia código, nova senha e confirmação sem criar sessão', async () => {
        const forgot = jest.spyOn(AuthService.prototype, 'forgotPassword').mockResolvedValue({ verificationId: 'b'.repeat(64) });
        const reset = jest.spyOn(AuthService.prototype, 'resetPassword').mockResolvedValue();
        const { api, stored } = await mobileClient();
        const challenge = await api.forgotPassword('user@example.com');
        await api.resetPassword({ verificationId: challenge.verificationId, code: '012345', password: 'OutraSenhaLonga123!', passwordConfirmation: 'OutraSenhaLonga123!' });
        expect(forgot).toHaveBeenCalledWith('user@example.com');
        expect(reset).toHaveBeenCalledWith('b'.repeat(64), '012345', 'OutraSenhaLonga123!', 'OutraSenhaLonga123!');
        expect(stored).toEqual([]);
    });
    it('repassa a rejeição de código do backend sem criar sessão no mobile', async () => {
        jest.spyOn(AuthService.prototype, 'register').mockRejectedValue(new Error('Código de verificação inválido ou expirado.'));
        const { api, stored } = await mobileClient();
        await expect(api.register({ email: 'user@example.com', password: 'UmaSenhaLonga123!', acceptedTerms: true, verificationId: 'a'.repeat(64), code: '000000' })).rejects.toThrow('Código de verificação inválido ou expirado.');
        expect(stored).toEqual([]);
    });
});
