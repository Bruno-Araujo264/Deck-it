import prisma from '../db/client.js';
import { getBrlRates } from './exchangeService.js';

const PRICE_PRIORITY = ['usd', 'usd_holo', 'usd_reverse', 'usd_foil', 'usd_etched', 'eur', 'eur_holo', 'eur_foil'];
const PERIOD_DAYS = { '7d': 7, '30d': 30, '90d': 90, '1y': 365 };

function cardKey(gameId: number, externalId: string) {
  return `${gameId}:${externalId}`;
}

function dateKey(date: Date) {
  return date.toISOString().slice(0, 10);
}

function roundMoney(value: number) {
  return Number(value.toFixed(2));
}

function pickPrice(prices?: Map<string, number>) {
  for (const priceType of PRICE_PRIORITY) {
    const value = prices?.get(priceType);
    if (value !== undefined && value > 0) return { priceType, value };
  }
  return null;
}

function convertPrice(priceType: string, value: number, rates: Awaited<ReturnType<typeof getBrlRates>>) {
  const isEuro = priceType.startsWith('eur');
  const sourceRate = isEuro ? rates?.EUR : rates?.USD;

  return {
    valueBrl: sourceRate ? roundMoney(value * sourceRate) : null,
    valueUsd: isEuro
      ? rates?.EUR && rates.USD
        ? roundMoney((value * rates.EUR) / rates.USD)
        : null
      : roundMoney(value),
  };
}

function emptyDashboard(range: keyof typeof PERIOD_DAYS) {
  return {
    generatedAt: new Date().toISOString(),
    range,
    totalEstimatedValueBrl: 0,
    totalEstimatedValueUsd: 0,
    unpricedCards: 0,
    dailyChangePercent: null,
    dailyChangeValueBrl: null,
    dailyChangeValueUsd: null,
    history: [],
    mostValuableCards: [],
    biggestGainer: null,
    biggestLoser: null,
    almostCompleteSet: null,
  };
}

export class StatisticsService {
  public async getDashboard(userId: number, gameId?: number, range: keyof typeof PERIOD_DAYS = '30d') {
    const decks = await prisma.userDeck.findMany({
      where: { userId, ...(gameId !== undefined ? { gameId } : {}) },
      select: {
        gameId: true,
        game: { select: { name: true, slug: true } },
        items: { select: { cardExternalId: true, quantity: true } },
      },
    });

    const holdingsByKey = new Map<string, {
      gameId: number;
      externalId: string;
      quantity: number;
      gameName: string;
      gameSlug: string;
    }>();

    for (const deck of decks) {
      for (const item of deck.items) {
        const key = cardKey(deck.gameId, item.cardExternalId);
        const existing = holdingsByKey.get(key);
        holdingsByKey.set(key, {
          gameId: deck.gameId,
          externalId: item.cardExternalId,
          quantity: (existing?.quantity ?? 0) + item.quantity,
          gameName: deck.game.name,
          gameSlug: deck.game.slug,
        });
      }
    }

    const holdings = [...holdingsByKey.values()];
    if (holdings.length === 0) return emptyDashboard(range);

    const idsByGame = new Map<number, string[]>();
    for (const holding of holdings) {
      const ids = idsByGame.get(holding.gameId) ?? [];
      ids.push(holding.externalId);
      idsByGame.set(holding.gameId, ids);
    }

    const catalogCards = (await Promise.all(
      [...idsByGame.entries()].map(([id, externalIds]) =>
        prisma.card.findMany({
          where: { gameId: id, externalId: { in: externalIds } },
          select: {
            gameId: true,
            externalId: true,
            name: true,
            setCode: true,
            setName: true,
            rarity: true,
            collectorNumber: true,
            imageSmall: true,
            imageNormal: true,
          },
        }),
      ),
    )).flat();
    const catalogByKey = new Map(catalogCards.map((card) => [cardKey(card.gameId, card.externalId), card]));

    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);
    const rangeStart = new Date(today);
    rangeStart.setUTCDate(rangeStart.getUTCDate() - PERIOD_DAYS[range] + 1);
    const queryStart = new Date(rangeStart);
    queryStart.setUTCDate(queryStart.getUTCDate() - 1);
    const startKey = dateKey(rangeStart);
    const queryStartKey = dateKey(queryStart);

    const priceRows = (await Promise.all(
      [...idsByGame.entries()].map(([id, externalIds]) =>
        prisma.cardPrice.findMany({
          where: {
            gameId: id,
            externalId: { in: externalIds },
            priceType: { in: PRICE_PRIORITY },
            priceDate: { lte: new Date() },
          },
          orderBy: [{ priceDate: 'asc' }, { externalId: 'asc' }],
        }),
      ),
    )).flat();
    const rates = priceRows.length > 0 ? await getBrlRates() : null;

    const rowsByDate = new Map<string, typeof priceRows>();
    const rowsByCardDate = new Map<string, Map<string, Map<string, number>>>();
    for (const row of priceRows) {
      const day = dateKey(row.priceDate);
      const key = cardKey(row.gameId, row.externalId);
      const dayRows = rowsByDate.get(day) ?? [];
      dayRows.push(row);
      rowsByDate.set(day, dayRows);

      const cardDates = rowsByCardDate.get(key) ?? new Map<string, Map<string, number>>();
      const pricesForDay = cardDates.get(day) ?? new Map<string, number>();
      pricesForDay.set(row.priceType, Number(row.price));
      cardDates.set(day, pricesForDay);
      rowsByCardDate.set(key, cardDates);
    }

    const currentPrices = new Map<string, Map<string, number>>();
    for (const day of [...rowsByDate.keys()].sort()) {
      if (day >= queryStartKey) break;
      for (const row of rowsByDate.get(day) ?? []) {
        const key = cardKey(row.gameId, row.externalId);
        const byType = currentPrices.get(key) ?? new Map<string, number>();
        if (PRICE_PRIORITY.includes(row.priceType)) {
          byType.set(row.priceType, Number(row.price));
        }
        currentPrices.set(key, byType);
      }
    }

    const allHistory = [];
    for (const cursor = new Date(queryStart); cursor <= today; cursor.setUTCDate(cursor.getUTCDate() + 1)) {
      const day = dateKey(cursor);
      for (const row of rowsByDate.get(day) ?? []) {
        const key = cardKey(row.gameId, row.externalId);
        const byType = currentPrices.get(key) ?? new Map<string, number>();
        if (PRICE_PRIORITY.includes(row.priceType)) {
          byType.set(row.priceType, Number(row.price));
        }
        currentPrices.set(key, byType);
      }
      const summary = this.summarize(holdings, currentPrices, rates);
      allHistory.push({
        date: day,
        totalEstimatedValueBrl: summary.totalEstimatedValueBrl,
        totalEstimatedValueUsd: summary.totalEstimatedValueUsd,
        unpricedCards: summary.unpricedCards,
      });
    }

    const history = allHistory.filter((point) => point.date >= startKey);
    const currentSummary = this.summarize(holdings, currentPrices, rates);
    const dailyValues = allHistory
      .filter((point) => point.totalEstimatedValueBrl !== null || point.totalEstimatedValueUsd !== null)
      .slice(-2);
    const previousDay = dailyValues[0];
    const currentDay = dailyValues[1];
    const previousValue = previousDay && currentDay ? previousDay.totalEstimatedValueBrl : null;
    const currentValue = previousDay && currentDay ? currentDay.totalEstimatedValueBrl : null;
    const dailyChangeValueBrl = previousValue !== null && currentValue !== null
      ? roundMoney(currentValue - previousValue)
      : null;
    const previousUsd = previousDay && currentDay ? previousDay.totalEstimatedValueUsd : null;
    const currentUsd = previousDay && currentDay ? currentDay.totalEstimatedValueUsd : null;
    const dailyChangeValueUsd = previousUsd !== null && currentUsd !== null
      ? roundMoney(currentUsd - previousUsd)
      : null;

    const cardSummary = holdings.map((holding) => {
      const key = cardKey(holding.gameId, holding.externalId);
      const selectedPrice = pickPrice(currentPrices.get(key));
      const money = selectedPrice ? convertPrice(selectedPrice.priceType, selectedPrice.value, rates) : null;
      const card = catalogByKey.get(key);
      return {
        ...holding,
        name: card?.name ?? holding.externalId,
        setCode: card?.setCode ?? null,
        setName: card?.setName ?? null,
        rarity: card?.rarity ?? null,
        collectorNumber: card?.collectorNumber ?? null,
        imageSmall: card?.imageSmall ?? null,
        imageNormal: card?.imageNormal ?? null,
        priceBrl: money?.valueBrl ?? null,
        priceUsd: money?.valueUsd ?? null,
      };
    });
    const cardSummaryByKey = new Map(
      cardSummary.map((card) => [cardKey(card.gameId, card.externalId), card]),
    );

    const mostValuableCards = cardSummary
      .filter((card) => card.priceBrl !== null || card.priceUsd !== null)
      .sort((a, b) => (b.priceBrl ?? b.priceUsd ?? 0) - (a.priceBrl ?? a.priceUsd ?? 0))
      .slice(0, 3);

    const changes = holdings.flatMap((holding) => {
      const key = cardKey(holding.gameId, holding.externalId);
      const cardDates = rowsByCardDate.get(key);
      if (!cardDates) return [];

      const dailyPrices = [...cardDates.entries()]
        .filter(([date]) => date >= queryStartKey)
        .sort(([dateA], [dateB]) => dateB.localeCompare(dateA))
        .map(([date, prices]) => {
          const selected = pickPrice(prices);
          const money = selected ? convertPrice(selected.priceType, selected.value, rates) : null;
          return money ? { date, ...money } : null;
        })
        .filter((price) => price !== null)
        .slice(0, 2)
        .reverse();

      if (dailyPrices.length < 2) return [];
      const previous = dailyPrices[0];
      const current = dailyPrices[1];
      if (!previous || !current) return [];
      const previousValue = previous.valueBrl ?? previous.valueUsd;
      const currentValue = current.valueBrl ?? current.valueUsd;
      if (!previousValue || previousValue <= 0 || currentValue === null) return [];
      const summary = cardSummaryByKey.get(key);
      if (!summary) return [];
      return [{
        ...summary,
        percentageChange: ((currentValue - previousValue) / previousValue) * 100,
        priceChangeBrl: previous.valueBrl !== null && current.valueBrl !== null
          ? roundMoney(current.valueBrl - previous.valueBrl)
          : null,
        priceChangeUsd: previous.valueUsd !== null && current.valueUsd !== null
          ? roundMoney(current.valueUsd - previous.valueUsd)
          : null,
        priceBrl: current.valueBrl,
        priceUsd: current.valueUsd,
        previousDate: previous.date,
        currentDate: current.date,
      }];
    });

    const priceChanges = changes.sort((a, b) => b.percentageChange - a.percentageChange);
    const biggestGainer = priceChanges.find((card) => card.percentageChange > 0) ?? null;
    const biggestLoser = [...priceChanges].reverse().find((card) => card.percentageChange < 0) ?? null;

    const almostCompleteSet = await this.getAlmostCompleteSet(holdings, catalogByKey, rates);
    const previousForPercent = previousValue ?? previousUsd;
    const changeForPercent = dailyChangeValueBrl ?? dailyChangeValueUsd;

    return {
      generatedAt: new Date().toISOString(),
      range,
      totalEstimatedValueBrl: currentSummary.totalEstimatedValueBrl,
      totalEstimatedValueUsd: currentSummary.totalEstimatedValueUsd,
      unpricedCards: currentSummary.unpricedCards,
      dailyChangePercent: previousForPercent && changeForPercent !== null
        ? Number(((changeForPercent / previousForPercent) * 100).toFixed(2))
        : null,
      dailyChangeValueBrl,
      dailyChangeValueUsd,
      history,
      mostValuableCards,
      biggestGainer,
      biggestLoser,
      almostCompleteSet,
    };
  }

  private summarize(
    holdings: { gameId: number; externalId: string; quantity: number }[],
    currentPrices: Map<string, Map<string, number>>,
    rates: Awaited<ReturnType<typeof getBrlRates>>,
  ) {
    let totalBrl = 0;
    let totalUsd = 0;
    let pricedBrl = 0;
    let pricedUsd = 0;
    let unpricedCards = 0;

    for (const holding of holdings) {
      const selected = pickPrice(currentPrices.get(cardKey(holding.gameId, holding.externalId)));
      const money = selected ? convertPrice(selected.priceType, selected.value, rates) : null;
      if (!money || (money.valueBrl === null && money.valueUsd === null)) {
        unpricedCards += holding.quantity;
        continue;
      }

      if (money.valueBrl !== null) {
        totalBrl += money.valueBrl * holding.quantity;
        pricedBrl += holding.quantity;
      }
      if (money.valueUsd !== null) {
        totalUsd += money.valueUsd * holding.quantity;
        pricedUsd += holding.quantity;
      }
    }

    return {
      totalEstimatedValueBrl: pricedBrl > 0
        ? roundMoney(totalBrl)
        : holdings.length === 0 ? 0 : null,
      totalEstimatedValueUsd: pricedUsd > 0
        ? roundMoney(totalUsd)
        : holdings.length === 0 ? 0 : null,
      unpricedCards,
    };
  }

  private async getAlmostCompleteSet(
    holdings: { gameId: number; externalId: string; gameName: string; gameSlug: string }[],
    catalogByKey: Map<string, {
      gameId: number;
      externalId: string;
      setCode: string | null;
      setName: string | null;
      imageSmall: string | null;
      imageNormal: string | null;
    }>,
    rates: Awaited<ReturnType<typeof getBrlRates>>,
  ) {
    const ownedSets = new Map<string, {
      gameId: number;
      setCode: string;
      setName: string;
      gameName: string;
      gameSlug: string;
      ownedIds: Set<string>;
    }>();

    for (const holding of holdings) {
      const key = cardKey(holding.gameId, holding.externalId);
      const card = catalogByKey.get(key);
      if (!card?.setCode) continue;

      const setKey = `${holding.gameId}:${card.setCode}`;
      const existing = ownedSets.get(setKey);
      if (existing) {
        existing.ownedIds.add(holding.externalId);
      } else {
        ownedSets.set(setKey, {
          gameId: holding.gameId,
          setCode: card.setCode,
          setName: card.setName ?? card.setCode,
          gameName: holding.gameName,
          gameSlug: holding.gameSlug,
          ownedIds: new Set([holding.externalId]),
        });
      }
    }

    if (ownedSets.size === 0) return null;

    const candidates = await Promise.all(
      [...ownedSets.values()].map(async (set) => {
        const totalCards = await prisma.card.count({
          where: { gameId: set.gameId, setCode: set.setCode },
        });
        const collectedCards = Math.min(set.ownedIds.size, totalCards);
        return {
          ...set,
          totalCards,
          collectedCards,
          missingCards: Math.max(0, totalCards - collectedCards),
        };
      }),
    );

    const closestSet = candidates
      .filter((set) => set.totalCards > 0 && set.collectedCards > 0 && set.missingCards > 0)
      .sort((a, b) => (b.collectedCards / b.totalCards) - (a.collectedCards / a.totalCards))[0];

    if (!closestSet) return null;

    const setCards = await prisma.card.findMany({
      where: { gameId: closestSet.gameId, setCode: closestSet.setCode },
      select: { externalId: true, imageSmall: true, imageNormal: true },
    });
    const ownedIds = closestSet.ownedIds;
    const missingIds = setCards
      .map((card) => card.externalId)
      .filter((externalId) => !ownedIds.has(externalId));
    const priceRows = missingIds.length > 0
      ? await prisma.cardPrice.findMany({
        where: {
          gameId: closestSet.gameId,
          externalId: { in: missingIds },
          priceType: { in: PRICE_PRIORITY },
          priceDate: {
            gte: new Date(Date.now() - PERIOD_DAYS['1y'] * 24 * 60 * 60 * 1000),
            lte: new Date(),
          },
        },
        orderBy: { priceDate: 'desc' },
      })
      : [];

    const pricesByCard = new Map<string, Map<string, number>>();
    for (const row of priceRows) {
      const byType = pricesByCard.get(row.externalId) ?? new Map<string, number>();
      if (!byType.has(row.priceType)) byType.set(row.priceType, Number(row.price));
      pricesByCard.set(row.externalId, byType);
    }

    let completionCostBrl = 0;
    let completionCostUsd = 0;
    let pricedBrl = 0;
    let pricedUsd = 0;
    let unpricedCards = 0;
    for (const externalId of missingIds) {
      const selected = pickPrice(pricesByCard.get(externalId));
      const money = selected ? convertPrice(selected.priceType, selected.value, rates) : null;
      if (!money) {
        unpricedCards += 1;
        continue;
      }
      if (money.valueBrl !== null) {
        completionCostBrl += money.valueBrl;
        pricedBrl += 1;
      }
      if (money.valueUsd !== null) {
        completionCostUsd += money.valueUsd;
        pricedUsd += 1;
      }
      if (money.valueBrl === null && money.valueUsd !== null) unpricedCards += 1;
    }

    const representativeCard = setCards.find((card) => card.imageSmall || card.imageNormal);
    return {
      setName: closestSet.setName,
      setCode: closestSet.setCode,
      gameName: closestSet.gameName,
      gameSlug: closestSet.gameSlug,
      image: representativeCard?.imageSmall ?? representativeCard?.imageNormal ?? null,
      collectedCards: closestSet.collectedCards,
      totalCards: setCards.length || closestSet.totalCards,
      progressPercent: Number(((closestSet.collectedCards / closestSet.totalCards) * 100).toFixed(1)),
      missingCards: missingIds.length,
      completionCostBrl: pricedBrl > 0 ? roundMoney(completionCostBrl) : null,
      completionCostUsd: pricedUsd > 0 ? roundMoney(completionCostUsd) : null,
      unpricedCards,
    };
  }
}
