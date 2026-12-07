import prisma from '../db/client.js';
import { getBrlRates } from './exchangeService.js';

/**
 * Tipos de preço gravados pelo ETL, na ordem de preferência para o "valor estimado".
 * Magic (Scryfall): usd, usd_foil, usd_etched, eur, eur_foil, tix.
 * Pokémon (TCGdex): usd (TCGplayer normal), usd_holo, usd_reverse, eur (Cardmarket trend), eur_holo.
 */
const PRICE_PRIORITY = ['usd', 'usd_holo', 'usd_reverse', 'usd_foil', 'usd_etched', 'eur', 'eur_holo', 'eur_foil'];

function currencyOf(priceType: string): 'USD' | 'EUR' | 'TIX' {
  if (priceType.startsWith('eur')) return 'EUR';
  if (priceType === 'tix') return 'TIX';
  return 'USD';
}

export class PriceService {
  // Buscar histórico ou preços atuais de uma carta pelo externalId
  public async getCardPrices(externalId: string, priceType?: string) {
    const prices = await prisma.cardPrice.findMany({
      where: {
        externalId,
        ...(priceType ? { priceType } : {}),
      },
      orderBy: { priceDate: 'desc' },
      take: 30, // Limita aos últimos 30 registros de preço
    });

    if (!prices || prices.length === 0) {
      throw new Error('Nenhum registro de preço encontrado para esta carta.');
    }

    return prices;
  }

  // Calcular o valor total de mercado de um deck do usuário
  public async getDeckValuation(userId: number, deckId: number, priceType?: string) {
    // 1. Validar se o deck pertence ao usuário e buscar os itens
    const deck = await prisma.userDeck.findFirst({
      where: { id: deckId, userId },
      include: { items: true },
    });

    if (!deck) {
      throw new Error('Deck não encontrado ou acesso negado.');
    }

    if (deck.items.length === 0) {
      return {
        deckId,
        deckName: deck.name,
        currency: 'BRL',
        totalEstimatedValue: 0,
        totalEstimatedValueUsd: 0,
        itemsValuation: [],
        unavailableCards: 0,
      };
    }

    const externalIds = [...new Set(deck.items.map((item) => item.cardExternalId))];
    const prices = await prisma.cardPrice.findMany({
      where: {
        externalId: { in: externalIds },
        ...(deck.gameId ? { gameId: deck.gameId } : {}),
        ...(priceType ? { priceType } : {}),
      },
      orderBy: { priceDate: 'desc' },
    });
    const rates = prices.length > 0 ? await getBrlRates() : null;

    const latestPriceMap = new Map<string, Map<string, number>>();
    for (const price of prices) {
      let pricesByType = latestPriceMap.get(price.externalId);
      if (!pricesByType) {
        pricesByType = new Map();
        latestPriceMap.set(price.externalId, pricesByType);
      }
      if (!pricesByType.has(price.priceType)) {
        pricesByType.set(price.priceType, Number(price.price));
      }
    }

    const preferredTypes = priceType ? [priceType] : PRICE_PRIORITY;
    let totalEstimatedValue = 0;
    let unavailableCards = 0;
    const itemsValuation = deck.items.map((item) => {
      const pricesByType = latestPriceMap.get(item.cardExternalId);
      const selectedPriceType = preferredTypes.find((type) => {
        const value = pricesByType?.get(type);
        return value !== undefined && value > 0;
      });
      const originalPrice = selectedPriceType ? pricesByType?.get(selectedPriceType) : undefined;
      const currency = selectedPriceType ? currencyOf(selectedPriceType) : undefined;
      const rate = currency === 'USD' ? rates?.USD : currency === 'EUR' ? rates?.EUR : undefined;
      const unitPrice = originalPrice !== undefined && rate
        ? Number((originalPrice * rate).toFixed(2))
        : null;
      const subtotal = unitPrice === null
        ? null
        : Number((unitPrice * item.quantity).toFixed(2));

      if (subtotal === null) {
        unavailableCards += item.quantity;
      } else {
        totalEstimatedValue += subtotal;
      }

      return {
        cardExternalId: item.cardExternalId,
        quantity: item.quantity,
        variant: item.variant,
        unitPrice,
        subtotal,
      };
    });

    const estimatedValue = unavailableCards === deck.items.reduce((total, item) => total + item.quantity, 0)
      ? null
      : Number(totalEstimatedValue.toFixed(2));

    return {
      deckId,
      deckName: deck.name,
      currency: 'BRL',
      totalEstimatedValue: estimatedValue,
      totalEstimatedValueUsd: estimatedValue === null || !rates?.USD
        ? null
        : Number((estimatedValue / rates.USD).toFixed(2)),
      itemsValuation,
      unavailableCards,
    };
  }

  /**
   * Preço de mercado atual da carta: o registro mais recente de cada tipo de preço,
   * convertido para reais pela cotação do dia. Não lança erro se a carta não tiver preço.
   */
  public async getCardMarket(externalId: string, gameId?: number) {
    const rows = await prisma.cardPrice.findMany({
      where: { externalId, ...(gameId !== undefined ? { gameId } : {}) },
      orderBy: { priceDate: 'desc' },
      take: 60,
    });

    const latest = new Map<string, (typeof rows)[number]>();
    for (const row of rows) {
      if (!latest.has(row.priceType)) latest.set(row.priceType, row);
    }

    const rates = await getBrlRates();
    const toBrl = (value: number, currency: string) => {
      const rate = currency === 'USD' ? rates?.USD : currency === 'EUR' ? rates?.EUR : undefined;
      return rate ? Number((value * rate).toFixed(2)) : null;
    };

    const prices = [...latest.values()]
      .map((row) => {
        const currency = currencyOf(row.priceType);
        const value = Number(row.price);
        return {
          priceType: row.priceType,
          currency,
          value,
          valueBrl: toBrl(value, currency),
          priceDate: row.priceDate,
        };
      })
      .sort((a, b) => {
        const ia = PRICE_PRIORITY.indexOf(a.priceType);
        const ib = PRICE_PRIORITY.indexOf(b.priceType);
        return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
      });

    const main = prices.find((p) => PRICE_PRIORITY.includes(p.priceType) && p.value > 0) ?? null;

    return {
      externalId,
      estimated: main
        ? { priceType: main.priceType, currency: main.currency, value: main.value, valueBrl: main.valueBrl }
        : null,
      prices,
      rates,
    };
  }
}
