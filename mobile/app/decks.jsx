import { useEffect, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { getDeckItems, getDeckValuation } from '../api/client';
import {
  AppHeader,
  IconButton,
  Screen,
  SearchField,
  SectionLabel,
  StatBox,
} from '../components';
import { colors, radii, shadows, spacing, type } from '../theme';

export default function Decks() {
  const { t, i18n } = useTranslation();
  const { source, deckId: rawDeckId } = useLocalSearchParams();
  const deckId = Array.isArray(rawDeckId) ? rawDeckId[0] : rawDeckId;
  const [deck, setDeck] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [valuation, setValuation] = useState(null);
  const [isValuationLoading, setIsValuationLoading] = useState(true);
  const [valuationError, setValuationError] = useState('');

  function goBack() {
    const previousRoute = source === 'buscar' ? '/decks_buscar' : source === 'adicionar' ? '/adicionar' : '/home';
    router.replace(previousRoute);
  }

  useEffect(() => {
    let isMounted = true;

    async function loadDeck() {
      if (!/^\d+$/.test(String(deckId ?? ''))) {
        setError(t('deck_nao_selecionado'));
        setIsLoading(false);
        return;
      }

      try {
        const deckData = await getDeckItems(deckId);
        if (isMounted) {
          setDeck(deckData);
        }
      } catch (requestError) {
        if (isMounted) {
          setError(requestError.message);
        }
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    }

    loadDeck();

    return () => {
      isMounted = false;
    };
  }, [deckId, t]);

  useEffect(() => {
    let isMounted = true;

    async function loadValuation() {
      setIsValuationLoading(true);
      setValuationError('');
      setValuation(null);

      if (!/^\d+$/.test(String(deckId ?? ''))) {
        setIsValuationLoading(false);
        return;
      }

      try {
        const valuationData = await getDeckValuation(deckId);
        if (isMounted) {
          setValuation(valuationData);
        }
      } catch (requestError) {
        if (isMounted) {
          setValuationError(requestError.message);
        }
      } finally {
        if (isMounted) {
          setIsValuationLoading(false);
        }
      }
    }

    loadValuation();

    return () => {
      isMounted = false;
    };
  }, [deckId]);

  const cards = deck?.items ?? [];
  const normalizedQuery = normalizeCardSearch(searchQuery);
  const filteredCards = normalizedQuery
    ? cards.filter((item) => normalizeCardSearch(
      `${item.cardDetails?.name ?? ''} ${item.cardExternalId}`,
    ).includes(normalizedQuery))
    : cards;
  const totalCards = cards.reduce((total, item) => total + (item.quantity ?? 0), 0);
  const language = i18n.resolvedLanguage ?? i18n.language;
  const isPortuguese = language.toLowerCase().startsWith('pt');
  const currency = isPortuguese ? 'BRL' : 'USD';
  const estimatedValue = isPortuguese
    ? valuation?.totalEstimatedValue
    : valuation?.totalEstimatedValueUsd;
  const valuationValue = isValuationLoading
    ? '…'
    : valuationError
      ? '—'
      : estimatedValue == null
        ? t('sem_preco')
        : new Intl.NumberFormat(isPortuguese ? 'pt-BR' : language, {
          style: 'currency',
          currency,
        }).format(estimatedValue);

  return (
    <Screen>
      <ScrollView
        style={styles.screen}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <AppHeader
          variant="page"
          title={deck?.name ?? t('decks')}
          onBack={goBack}
          right={
            <IconButton
              icon="⚙"
              accessibilityLabel="Editar deck"
              onPress={() => router.push({ pathname: '/criar-deck', params: { deckId: String(deckId) } })}
              iconStyle={styles.editIcon}
            />
          }
          style={styles.header}
        />

        <View style={styles.summary}>
          <StatBox label={t('cartas')} value={totalCards} />
          <StatBox label={t('jogo')} value={deck?.game?.name ?? '-'} color={colors.mtg} />
        </View>
        <View style={styles.valuationSummary}>
          <StatBox label={t('valor_estimado')} value={valuationValue} />
        </View>
        {valuationError ? <Text style={styles.valuationError}>{valuationError}</Text> : null}
        {valuation?.unavailableCards > 0 ? (
          <Text style={styles.valuationNote}>
            {t('valor_estimado_parcial', { count: valuation.unavailableCards })}
          </Text>
        ) : null}

        <SearchField
          value={searchQuery}
          onChangeText={setSearchQuery}
          placeholder={t('buscar_cartas')}
          style={styles.search}
        />

        <SectionLabel
          style={styles.cardsLabel}
          right={
            <Pressable onPress={() => router.push({
              pathname: '/adicionar',
              params: { deckId: String(deckId) },
            })} hitSlop={6}>
              <Text style={styles.addCard}>＋ {t('adicionar_cartas')}</Text>
            </Pressable>
          }
        >
          {t('cartas_no_deck')}
        </SectionLabel>

        <View style={styles.cardGrid}>
          {error ? <Text style={styles.errorText}>{error}</Text> : null}
          {!isLoading && !error && cards.length === 0 ? (
            <Text style={styles.emptyText}>{t('nenhuma_carta_no_deck')}</Text>
          ) : null}
          {!isLoading && !error && cards.length > 0 && filteredCards.length === 0 ? (
            <Text style={styles.emptyText}>{t('nenhuma_carta_encontrada')}</Text>
          ) : null}
          {filteredCards.map((item) => (
            <Pressable
              key={item.id}
              style={styles.cardItem}
              onPress={() => router.push({
                pathname: '/carta',
                params: {
                  externalId: item.cardExternalId,
                  deckId: String(deckId),
                  itemId: String(item.id),
                  gameId: deck?.game?.id ? String(deck.game.id) : undefined,
                },
              })}
            >
              <View style={styles.cardFrame}>
                {item.cardDetails?.imageNormal ? (
                  <Image
                    source={{ uri: item.cardDetails.imageNormal }}
                    style={styles.cardImage}
                    resizeMode="contain"
                  />
                ) : (
                  <View style={styles.cardImagePlaceholder}>
                    <Text style={styles.placeholderText}>{t('imagem_indisponivel')}</Text>
                  </View>
                )}
              </View>
              <Text style={styles.cardName} numberOfLines={1}>
                {item.cardDetails?.name ?? item.cardExternalId}
              </Text>
            </Pressable>
          ))}
        </View>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingBottom: spacing.lg },
  header: { marginBottom: spacing.md },
  editIcon: { color: colors.gold, transform: [{ rotate: '-45deg' }] },
  summary: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginHorizontal: spacing.gutter,
  },
  valuationSummary: {
    marginHorizontal: spacing.gutter,
    marginTop: spacing.sm,
  },
  valuationError: {
    ...type.bodySm,
    color: colors.danger,
    marginHorizontal: spacing.gutter,
    marginTop: spacing.xs,
  },
  valuationNote: {
    ...type.labelSm,
    color: colors.textMuted,
    marginHorizontal: spacing.gutter,
    marginTop: spacing.xs,
  },
  search: { marginHorizontal: spacing.gutter, marginTop: spacing.md },
  cardsLabel: { marginHorizontal: spacing.gutter, marginTop: spacing.lg },
  addCard: { ...type.labelSm, color: colors.gold },
  cardGrid: {
    paddingHorizontal: spacing.gutter,
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: spacing.md,
  },
  cardItem: { width: '48%', alignItems: 'center' },
  cardPressed: { opacity: 0.75, transform: [{ scale: 0.98 }] },
  cardFrame: {
    width: '100%',
    aspectRatio: 3 / 4,
    borderRadius: radii.md,
    overflow: 'hidden',
    backgroundColor: colors.bgDeepest,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.card,
  },
  cardImagePlaceholder: {
    flex: 1,
    backgroundColor: '#292d62',
    alignItems: 'center',
    justifyContent: 'center',
  },
  placeholderText: { color: '#8588b3', fontSize: 9, textAlign: 'center' },
  errorText: { ...type.bodySm, color: colors.danger, textAlign: 'center', margin: spacing.md, width: '100%' },
  emptyText: { ...type.bodySm, color: colors.textMuted, textAlign: 'center', margin: spacing.lg, width: '100%' },
  cardImage: { width: '100%', height: '100%' },
  cardName: {
    width: '100%',
    marginTop: spacing.xs,
    ...type.labelSm,
    color: colors.textSecondary,
    textAlign: 'center',
  },
});

function normalizeCardSearch(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}
