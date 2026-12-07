import { jest } from '@jest/globals';
import { DeckController } from '../../src/controllers/deckController.js';
import { DeckService } from '../../src/services/deckService.js';
describe('DeckController - Testes Unitários Completo', () => {
    let deckController;
    let mockRequest;
    let mockResponse;
    let responseObject;
    beforeEach(() => {
        jest.restoreAllMocks();
        deckController = new DeckController();
        responseObject = {};
        mockRequest = {};
        mockResponse = {
            status: jest.fn().mockImplementation((status) => {
                responseObject.status = status;
                return mockResponse;
            }),
            json: jest.fn().mockImplementation((data) => {
                responseObject.body = data;
                return mockResponse;
            }),
        };
        jest.clearAllMocks();
    });
    describe('createDeck', () => {
        it('[Caminho Feliz] deve retornar 201 e criar o deck', async () => {
            mockRequest.user = { userId: 1, email: 'gabriel@deckit.com' };
            mockRequest.body = { gameId: 1, name: 'Deck Commander' };
            const mockDeck = { id: 10, name: 'Deck Commander' };
            jest.spyOn(DeckService.prototype, 'createDeck').mockResolvedValue(mockDeck);
            await deckController.createDeck(mockRequest, mockResponse);
            expect(mockResponse.status).toHaveBeenCalledWith(201);
            expect(responseObject.body).toHaveProperty('message', 'Deck criado com sucesso!');
        });
        it('[Caminho de Erro] deve retornar 401 se não houver usuário autenticado', async () => {
            delete mockRequest.user;
            await deckController.createDeck(mockRequest, mockResponse);
            expect(mockResponse.status).toHaveBeenCalledWith(401);
            expect(responseObject.body).toEqual({ error: 'Não autorizado.' });
        });
    });
    describe('updateDeck', () => {
        it('[Caminho Feliz] deve retornar 200 ao atualizar o deck', async () => {
            mockRequest.user = { userId: 1, email: 'gabriel@deckit.com' };
            mockRequest.params = { deckId: '10' };
            mockRequest.body = { name: 'Novo Nome' };
            jest.spyOn(DeckService.prototype, 'updateDeck').mockResolvedValue({ id: 10, name: 'Novo Nome' });
            await deckController.updateDeck(mockRequest, mockResponse);
            expect(DeckService.prototype.updateDeck).toHaveBeenCalledWith(1, 10, 'Novo Nome', undefined, undefined);
            expect(mockResponse.status).toHaveBeenCalledWith(200);
            expect(responseObject.body).toHaveProperty('message', 'Deck atualizado com sucesso!');
        });
        it('encaminha jogo e imagem opcionais ao atualizar o deck', async () => {
            const imageData = 'data:image/png;base64,aW1hZ2Vt';
            mockRequest.user = { userId: 1, email: 'gabriel@deckit.com' };
            mockRequest.params = { deckId: '10' };
            mockRequest.body = { name: 'Novo Nome', gameId: '2', imageData };
            const spy = jest.spyOn(DeckService.prototype, 'updateDeck').mockResolvedValue({ id: 10, name: 'Novo Nome', gameId: 2, imageData });
            await deckController.updateDeck(mockRequest, mockResponse);
            expect(spy).toHaveBeenCalledWith(1, 10, 'Novo Nome', 2, imageData);
            expect(mockResponse.status).toHaveBeenCalledWith(200);
            expect(responseObject.body.deck).toEqual(expect.objectContaining({ gameId: 2, imageData }));
        });
        it('[Caminho de Erro] deve retornar 400 se o nome não for informado', async () => {
            mockRequest.user = { userId: 1, email: 'gabriel@deckit.com' };
            mockRequest.params = { deckId: '10' };
            mockRequest.body = {};
            await deckController.updateDeck(mockRequest, mockResponse);
            expect(mockResponse.status).toHaveBeenCalledWith(400);
            expect(responseObject.body).toEqual({ error: 'O novo nome do deck é obrigatório.' });
        });
    });
    describe('deleteDeck', () => {
        it('[Caminho Feliz] deve retornar 200 ao deletar o deck', async () => {
            mockRequest.user = { userId: 1, email: 'gabriel@deckit.com' };
            mockRequest.params = { deckId: '10' };
            jest.spyOn(DeckService.prototype, 'deleteDeck').mockResolvedValue({ message: 'Deck deletado com sucesso!' });
            await deckController.deleteDeck(mockRequest, mockResponse);
            expect(DeckService.prototype.deleteDeck).toHaveBeenCalledWith(1, 10);
            expect(mockResponse.status).toHaveBeenCalledWith(200);
            expect(responseObject.body).toEqual({ message: 'Deck deletado com sucesso!' });
        });
    });
    describe('removeCardFromDeck', () => {
        it('[Caminho Feliz] deve retornar 200 ao remover a carta do deck', async () => {
            mockRequest.user = { userId: 1, email: 'gabriel@deckit.com' };
            mockRequest.params = { deckId: '10', itemId: '50' };
            jest.spyOn(DeckService.prototype, 'removeCardFromDeck').mockResolvedValue({ message: 'Carta removida do deck com sucesso!' });
            await deckController.removeCardFromDeck(mockRequest, mockResponse);
            expect(DeckService.prototype.removeCardFromDeck).toHaveBeenCalledWith(1, 10, 50);
            expect(mockResponse.status).toHaveBeenCalledWith(200);
            expect(responseObject.body).toEqual({ message: 'Carta removida do deck com sucesso!' });
        });
    });
});
