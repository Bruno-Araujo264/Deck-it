import { jest } from '@jest/globals';
jest.unstable_mockModule('../../src/db/client.js', () => ({
    __esModule: true,
    default: {
        cardPrice: {
            findMany: jest.fn(),
        },
        userDeck: {
            findFirst: jest.fn(),
        },
    },
}));
jest.unstable_mockModule('../../src/services/exchangeService.js', () => ({
    __esModule: true,
    getBrlRates: jest.fn(async () => ({ USD: 5, EUR: 6, date: '2026-12-07' })),
}));
const { PriceService } = await import('../../src/services/priceService.js');
const { default: prisma } = await import('../../src/db/client.js');
const mockedPrisma = prisma;
describe('PriceService - Testes Unitários', () => {
    let priceService;
    beforeEach(() => {
        priceService = new PriceService();
        jest.clearAllMocks();
    });
    describe('getCardPrices', () => {
        it('[Caminho Feliz] deve retornar o histórico de preços da carta', async () => {
            const mockPrices = [
                { externalId: 'card-1', price: 150.00, priceType: 'normal', priceDate: new Date() },
            ];
            mockedPrisma.cardPrice.findMany.mockResolvedValue(mockPrices);
            const result = await priceService.getCardPrices('card-1');
            expect(mockedPrisma.cardPrice.findMany).toHaveBeenCalledWith({
                where: { externalId: 'card-1' },
                orderBy: { priceDate: 'desc' },
                take: 30,
            });
            expect(result).toEqual(mockPrices);
        });
        it('[Caminho de Erro] deve lançar erro se não houver preços', async () => {
            mockedPrisma.cardPrice.findMany.mockResolvedValue([]);
            await expect(priceService.getCardPrices('fake-id')).rejects.toThrow('Nenhum registro de preço encontrado para esta carta.');
        });
    });
    describe('getDeckValuation', () => {
        it('[Caminho Feliz] deve calcular o valor total do deck corretamente', async () => {
            const mockDeck = {
                id: 1,
                name: 'Deck Pauper',
                userId: 1,
                gameId: 2,
                items: [
                    { cardExternalId: 'card-1', quantity: 4, variant: 'normal' },
                ],
            };
            const mockPrices = [
                { externalId: 'card-1', gameId: 2, price: 10.00, priceType: 'usd', priceDate: new Date() },
            ];
            mockedPrisma.userDeck.findFirst.mockResolvedValue(mockDeck);
            mockedPrisma.cardPrice.findMany.mockResolvedValue(mockPrices);
            const result = await priceService.getDeckValuation(1, 1);
            expect(result).toHaveProperty('totalEstimatedValue', 200.00);
            expect(result).toHaveProperty('totalEstimatedValueUsd', 40.00);
            expect(result).toHaveProperty('unavailableCards', 0);
            expect(result.itemsValuation[0]).toHaveProperty('unitPrice', 50.00);
            expect(result.itemsValuation[0]).toHaveProperty('subtotal', 200.00);
            expect(mockedPrisma.cardPrice.findMany).toHaveBeenCalledWith({
                where: { externalId: { in: ['card-1'] }, gameId: 2 },
                orderBy: { priceDate: 'desc' },
            });
        });
        it('sinaliza cartas sem preço em vez de incluí-las como valor zero', async () => {
            mockedPrisma.userDeck.findFirst.mockResolvedValue({
                id: 1,
                name: 'Deck Pauper',
                userId: 1,
                gameId: 2,
                items: [{ cardExternalId: 'card-1', quantity: 1, variant: 'normal' }],
            });
            mockedPrisma.cardPrice.findMany.mockResolvedValue([]);
            const result = await priceService.getDeckValuation(1, 1);
            expect(result.totalEstimatedValue).toBeNull();
            expect(result.unavailableCards).toBe(1);
            expect(result.itemsValuation[0]?.subtotal).toBeNull();
        });
        it('[Caminho de Erro] deve lançar erro se o deck não for encontrado', async () => {
            mockedPrisma.userDeck.findFirst.mockResolvedValue(null);
            await expect(priceService.getDeckValuation(1, 99)).rejects.toThrow('Deck não encontrado ou acesso negado.');
        });
    });
});
