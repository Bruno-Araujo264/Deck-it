import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import { AppHeader, Button, Field, GlassCard, Screen, SearchField } from '../components';
import { colors, radii, spacing, type } from '../theme';
import { addCardToDeck, getCards } from '../api/client';

const EMPTY_FILTERS = {
  rarity: '',
  setCode: '',
  cardType: '',
  collectorNumber: '',
};

function cleanCardName(name) {
  return String(name ?? '').replace(/^[^\p{L}]*/u, '');
}

export default function SelecionarCarta() {
  const { t } = useTranslation();
  const {
    deckId: rawDeckId,
    gameId: rawGameId,
    returnTo: rawReturnTo,
  } = useLocalSearchParams();
  const deckId = Array.isArray(rawDeckId) ? rawDeckId[0] : rawDeckId;
  const gameId = Array.isArray(rawGameId) ? rawGameId[0] : rawGameId;
  const returnTo = Array.isArray(rawReturnTo) ? rawReturnTo[0] : rawReturnTo;
  const [query, setQuery] = useState('');
  const [filterInputs, setFilterInputs] = useState({ ...EMPTY_FILTERS });
  const [activeFilters, setActiveFilters] = useState({ ...EMPTY_FILTERS });
  const [isFiltersOpen, setIsFiltersOpen] = useState(false);
  const [cards, setCards] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [addingCardId, setAddingCardId] = useState('');
  const [error, setError] = useState('');
  const activeFilterCount = Object.values(activeFilters).filter((value) => value.trim()).length;

  useEffect(() => {
    let isMounted = true;

    async function loadCards() {
      setIsLoading(true);
      setError('');
      try {
        const result = await getCards({ name: query, gameId, ...activeFilters });
        if (isMounted) {
          setCards(result.data ?? []);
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

    loadCards();

    return () => {
      isMounted = false;
    };
  }, [activeFilters, gameId, query]);

  function updateFilter(key, value) {
    setFilterInputs((current) => ({ ...current, [key]: value }));
  }

  function applyFilters() {
    setActiveFilters({ ...filterInputs });
  }

  function clearFilters() {
    setFilterInputs({ ...EMPTY_FILTERS });
    setActiveFilters({ ...EMPTY_FILTERS });
  }

  async function handleAddCard(card) {
    if (!deckId) {
      setError(t('deck_nao_selecionado'));
      return;
    }

    setAddingCardId(card.externalId);
    setError('');
    try {
      await addCardToDeck(deckId, card.externalId);
      if (returnTo === 'criar-deck') {
        router.back();
        return;
      }
      router.replace({
        pathname: '/decks',
        params: { deckId: String(deckId), source: 'adicionar' },
      });
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setAddingCardId('');
    }
  }

  return (
    <Screen>
      <ScrollView
        style={styles.screen}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <AppHeader
          variant="page"
          title={t('escolher_carta_existente')}
          onBack={() => router.back()}
          style={styles.header}
        />

        <SearchField
          value={query}
          onChangeText={setQuery}
          placeholder={t('buscar_cartas')}
          autoCapitalize="none"
          style={styles.search}
        />

        <View style={styles.filterToolbar}>
          <Text style={styles.gameFilter}>
            {t('tipo_de_jogo')}: {t('jogo_definido_pelo_deck')}
          </Text>
          <Button
            label={
              isFiltersOpen
                ? t('ocultar_filtros')
                : activeFilterCount
                  ? `${t('filtros')} (${activeFilterCount})`
                  : t('filtros')
            }
            variant="outline"
            size="sm"
            onPress={() => setIsFiltersOpen((open) => !open)}
          />
        </View>

        {isFiltersOpen ? (
          <GlassCard style={styles.filterPanel}>
            <View style={styles.filterFields}>
              <Field
                containerStyle={styles.filterField}
                label={t('raridade')}
                value={filterInputs.rarity}
                onChangeText={(value) => updateFilter('rarity', value)}
                placeholder={t('filtrar_raridade')}
                autoCapitalize="words"
              />
              <Field
                containerStyle={styles.filterField}
                label={t('colecao_codigo')}
                value={filterInputs.setCode}
                onChangeText={(value) => updateFilter('setCode', value)}
                placeholder={t('filtrar_colecao')}
                autoCapitalize="characters"
              />
              <Field
                containerStyle={styles.filterField}
                label={t('tipo_carta')}
                value={filterInputs.cardType}
                onChangeText={(value) => updateFilter('cardType', value)}
                placeholder={t('filtrar_tipo_carta')}
                autoCapitalize="words"
              />
              <Field
                containerStyle={styles.filterField}
                label={t('numero_carta')}
                value={filterInputs.collectorNumber}
                onChangeText={(value) => updateFilter('collectorNumber', value)}
                placeholder={t('filtrar_numero')}
                autoCapitalize="characters"
              />
            </View>
            <View style={styles.filterActions}>
              <Button
                label={t('limpar_filtros')}
                variant="ghost"
                size="sm"
                onPress={clearFilters}
              />
              <Button
                label={t('aplicar_filtros')}
                variant="primary"
                size="sm"
                onPress={applyFilters}
              />
            </View>
          </GlassCard>
        ) : null}

        {error ? <Text style={styles.errorText}>{error}</Text> : null}
        {isLoading ? <Text style={styles.statusText}>{t('carregando')}</Text> : null}
        {!isLoading && !error && cards.length === 0 ? (
          <Text style={styles.emptyText}>{t('nenhuma_carta_encontrada')}</Text>
        ) : null}

        <View style={styles.cardGrid}>
          {cards.map((card) => (
            <GlassCard key={card.externalId} style={styles.cardItem}>
              <View style={styles.imageFrame}>
                {card.imageNormal ? (
                  <Image
                    source={{ uri: card.imageNormal }}
                    style={styles.cardImage}
                    resizeMode="contain"
                  />
                ) : (
                  <View style={styles.imagePlaceholder}>
                    <Text style={styles.placeholderText}>{t('imagem_indisponivel')}</Text>
                  </View>
                )}
              </View>
              <Text style={styles.cardName} numberOfLines={2}>
                {cleanCardName(card.name)}
              </Text>
              <Button
                label={addingCardId === card.externalId ? t('carregando') : t('adicionar')}
                size="sm"
                full
                disabled={addingCardId === card.externalId}
                onPress={() => handleAddCard(card)}
                style={styles.addButton}
              />
            </GlassCard>
          ))}
        </View>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingBottom: spacing.lg },
  header: { marginBottom: spacing.lg },
  search: { marginHorizontal: spacing.gutter, marginBottom: spacing.sm },
  filterToolbar: {
    marginHorizontal: spacing.gutter,
    marginBottom: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  gameFilter: { ...type.labelSm, color: colors.textSecondary, flex: 1 },
  filterPanel: {
    marginHorizontal: spacing.gutter,
    marginBottom: spacing.md,
    gap: spacing.md,
  },
  filterFields: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: spacing.sm,
  },
  filterField: { width: '48%' },
  filterActions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  errorText: {
    ...type.bodySm,
    color: colors.danger,
    textAlign: 'center',
    marginHorizontal: spacing.gutter,
    marginBottom: spacing.sm,
  },
  statusText: {
    ...type.bodyMd,
    color: colors.textSecondary,
    textAlign: 'center',
    marginBottom: spacing.md,
  },
  emptyText: {
    ...type.bodyMd,
    color: colors.textMuted,
    textAlign: 'center',
    marginTop: spacing.lg,
  },
  cardGrid: {
    paddingHorizontal: spacing.gutter,
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: spacing.sm,
  },
  cardItem: { width: '48%', gap: spacing.xxs },
  imageFrame: {
    height: 125,
    borderRadius: radii.md,
    overflow: 'hidden',
    backgroundColor: colors.bgDeepest,
    marginBottom: spacing.xxs,
  },
  cardImage: { width: '100%', height: '100%' },
  imagePlaceholder: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.bgDeepest,
  },
  placeholderText: { ...type.labelSm, color: colors.textMuted, textAlign: 'center' },
  cardName: { ...type.titleMd, color: colors.textPrimary, minHeight: 40 },
  addButton: { marginTop: spacing.xs },
});
