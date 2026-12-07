import { jest } from '@jest/globals';
import jwt from 'jsonwebtoken';
import request from 'supertest';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';
jest.unstable_mockModule('../../src/db/client.js', () => ({
    __esModule: true,
    default: {},
}));
const { default: app } = await import('../../src/app.js');
const { ScanService } = await import('../../src/services/scanService.js');
const { DeckService } = await import('../../src/services/deckService.js');
const token = jwt.sign({ userId: 1, email: 'teste@deckit.dev' }, process.env.JWT_SECRET);
describe('Rotas - scanner e limites do corpo JSON', () => {
    beforeEach(() => jest.restoreAllMocks());
    it('[Erro] exige token de acesso', async () => {
        const res = await request(app).post('/api/scan').send({ image: 'abc' });
        expect(res.status).toBe(401);
    });
    it('[Erro] retorna 400 sem imagem', async () => {
        const res = await request(app).post('/api/scan').set('Authorization', `Bearer ${token}`).send({});
        expect(res.status).toBe(400);
    });
    it('[Caminho Feliz] aceita foto grande (acima do limite padrão de 100kb) e repassa ao serviço', async () => {
        const spy = jest
            .spyOn(ScanService.prototype, 'identifyCard')
            .mockResolvedValue({ matchType: 'none', candidates: [] });
        const bigImage = 'A'.repeat(2 * 1024 * 1024);
        const res = await request(app)
            .post('/api/scan')
            .set('Authorization', `Bearer ${token}`)
            .send({ image: bigImage, mimeType: 'image/jpeg', gameId: '1' });
        expect(res.status).toBe(200);
        expect(spy).toHaveBeenCalledWith(bigImage, 'image/jpeg', 1);
    });
    it('aceita imagem de deck de 2 MB dentro do limite JSON de 8 MB', async () => {
        const imageData = 'A'.repeat(2 * 1024 * 1024);
        const spy = jest.spyOn(DeckService.prototype, 'createDeck').mockResolvedValue({ id: 10, name: 'Deck com imagem' });
        const res = await request(app)
            .post('/api/decks')
            .set('Authorization', `Bearer ${token}`)
            .send({ gameId: 1, name: 'Deck com imagem', imageData });
        expect(res.status).toBe(201);
        expect(spy).toHaveBeenCalledWith(1, 1, 'Deck com imagem', imageData);
    });
    it('retorna 400 por campos obrigatórios ausentes, mesmo com corpo abaixo de 8 MB', async () => {
        const spy = jest.spyOn(DeckService.prototype, 'createDeck');
        const res = await request(app)
            .post('/api/decks')
            .set('Authorization', `Bearer ${token}`)
            .send({ name: 'A'.repeat(2 * 1024 * 1024) });
        expect(res.status).toBe(400);
        expect(res.body).toEqual({ error: 'gameId e name são obrigatórios.' });
        expect(spy).not.toHaveBeenCalled();
    });
    it.each(['/api/scan', '/api/decks'])('recusa JSON acima de 8 MB em %s antes de chamar o serviço', async (route) => {
        const scanSpy = jest.spyOn(ScanService.prototype, 'identifyCard');
        const deckSpy = jest.spyOn(DeckService.prototype, 'createDeck');
        const image = 'A'.repeat(8 * 1024 * 1024);
        const body = route === '/api/scan'
            ? { image, mimeType: 'image/jpeg', gameId: 1 }
            : { imageData: image, name: 'Deck com imagem', gameId: 1 };
        const res = await request(app).post(route).set('Authorization', `Bearer ${token}`).send(body);
        expect(res.status).toBe(413);
        expect(scanSpy).not.toHaveBeenCalled();
        expect(deckSpy).not.toHaveBeenCalled();
    });
});
