import { jest } from '@jest/globals';
jest.unstable_mockModule('../../src/db/client.js', () => ({
    __esModule: true,
    default: {
        userDeck: { findMany: jest.fn() },
        card: { findMany: jest.fn(), count: jest.fn() },
        cardPrice: { findMany: jest.fn() },
    },
}));
jest.unstable_mockModule('../../src/services/exchangeService.js', () => ({
    __esModule: true,
    getBrlRates: jest.fn(async () => ({ USD: 5, EUR: 6, date: '2026-12-07' })),
}));
const { StatisticsService } = await import('../../src/services/statisticsService.js');
const { default: prisma } = await import('../../src/db/client.js');
const mockedPrisma = prisma;
describe('StatisticsService', () => {
    let statisticsService;
    beforeEach(() => {
        statisticsService = new StatisticsService();
        jest.clearAllMocks();
    });
    it('agrega cartas de decks, converte valores e calcula variação histórica', async () => {
        const today = new Date();
        today.setUTCHours(0, 0, 0, 0);
        const yesterday = new Date(today);
        yesterday.setUTCDate(yesterday.getUTCDate() - 1);
        mockedPrisma.userDeck.findMany.mockResolvedValue([
            {
                gameId: 2,
                game: { name: 'Magic: The Gathering', slug: 'magic' },
                items: [{ cardExternalId: 'card-1', quantity: 2 }],
            },
        ]);
        mockedPrisma.card.findMany.mockResolvedValue([
            {
                gameId: 2,
                externalId: 'card-1',
                name: 'Test Card',
                setCode: null,
                setName: null,
                rarity: 'Rare',
                collectorNumber: '1',
                imageSmall: 'https://example.test/card.png',
                imageNormal: 'https://example.test/card-large.png',
            },
        ]);
        mockedPrisma.cardPrice.findMany.mockResolvedValue([
            { gameId: 2, externalId: 'card-1', priceType: 'usd', price: 10, priceDate: yesterday },
            { gameId: 2, externalId: 'card-1', priceType: 'usd', price: 12, priceDate: today },
        ]);
        const result = await statisticsService.getDashboard(7, undefined, '7d');
        expect(result.totalEstimatedValueBrl).toBe(120);
        expect(result.totalEstimatedValueUsd).toBe(24);
        expect(result.dailyChangePercent).toBe(20);
        expect(result.dailyChangeValueBrl).toBe(20);
        expect(result.dailyChangeValueUsd).toBe(4);
        expect(result.history).toHaveLength(7);
        expect(result.history.at(-2)).toMatchObject({ totalEstimatedValueBrl: 100 });
        expect(result.history.at(-1)).toMatchObject({ totalEstimatedValueBrl: 120 });
        expect(result.mostValuableCards[0]).toMatchObject({
            name: 'Test Card',
            gameName: 'Magic: The Gathering',
            priceBrl: 60,
            priceUsd: 12,
        });
        expect(result.biggestGainer).toMatchObject({
            name: 'Test Card',
            percentageChange: 20,
        });
        expect(result.biggestLoser).toBeNull();
        expect(result.almostCompleteSet).toBeNull();
    });
    it('retorna um dashboard vazio sem criar valores mockados para coleção vazia', async () => {
        mockedPrisma.userDeck.findMany.mockResolvedValue([]);
        const result = await statisticsService.getDashboard(7, 3, '30d');
        expect(result.totalEstimatedValueBrl).toBe(0);
        expect(result.totalEstimatedValueUsd).toBe(0);
        expect(result.history).toEqual([]);
        expect(result.mostValuableCards).toEqual([]);
        expect(mockedPrisma.card.findMany).not.toHaveBeenCalled();
        expect(mockedPrisma.cardPrice.findMany).not.toHaveBeenCalled();
    });
    it('conta as cartas sem preço sem substituir a contagem pela coleção inteira', async () => {
        mockedPrisma.userDeck.findMany.mockResolvedValue([
            {
                gameId: 1,
                game: { name: 'Pokémon', slug: 'pokemon' },
                items: [{ cardExternalId: 'unpriced-card', quantity: 3 }],
            },
        ]);
        mockedPrisma.card.findMany.mockResolvedValue([]);
        mockedPrisma.cardPrice.findMany.mockResolvedValue([]);
        const result = await statisticsService.getDashboard(7, undefined, '30d');
        expect(result.totalEstimatedValueBrl).toBeNull();
        expect(result.totalEstimatedValueUsd).toBeNull();
        expect(result.unpricedCards).toBe(3);
        expect(result.mostValuableCards).toEqual([]);
    });
    it('usa o último preço conhecido quando não há atualização dentro do período', async () => {
        const today = new Date();
        today.setUTCHours(0, 0, 0, 0);
        const staleDate = new Date(today);
        staleDate.setUTCDate(staleDate.getUTCDate() - 8);
        mockedPrisma.userDeck.findMany.mockResolvedValue([
            {
                gameId: 1,
                game: { name: 'Pokémon', slug: 'pokemon' },
                items: [{ cardExternalId: 'stale-card', quantity: 1 }],
            },
        ]);
        mockedPrisma.card.findMany.mockResolvedValue([]);
        mockedPrisma.cardPrice.findMany.mockResolvedValue([
            { gameId: 1, externalId: 'stale-card', priceType: 'usd', price: 10, priceDate: staleDate },
        ]);
        const result = await statisticsService.getDashboard(7, undefined, '7d');
        expect(result.totalEstimatedValueBrl).toBe(50);
        expect(result.unpricedCards).toBe(0);
        expect(result.history).toHaveLength(7);
        expect(result.history.every((point) => point.totalEstimatedValueUsd === 10)).toBe(true);
        expect(result.dailyChangePercent).toBe(0);
    });
});
