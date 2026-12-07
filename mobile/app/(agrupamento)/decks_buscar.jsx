import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getDecks } from '../../api/client';
import { Image, ScrollView, StyleSheet, Text, View, Pressable } from 'react-native';
import { AppHeader, GlassCard, Screen, SearchField } from '../../components';
import { colors, radii, spacing, type } from '../../theme';

export default function Buscar() {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const [allDecks, setAllDecks] = useState([]);

  useEffect(() => {
    let isMounted = true;

    async function loadDecks() {
      try {
        const userDecks = await getDecks();
        if (isMounted) {
          setAllDecks(userDecks);
        }
      } catch (requestError) {
        if (isMounted) {
          setError(requestError.message);
        }
      }
    }

    loadDecks();

    return () => {
      isMounted = false;
    };
  }, []);

  const decks = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return allDecks.filter((deck) => deck.name.toLowerCase().includes(normalizedQuery));
  }, [allDecks, query]);

  return (
    <Screen>
      <ScrollView
        style={styles.screen}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <AppHeader tagline={t('buscar_decks')} style={styles.header} />

        <SearchField
          value={query}
          onChangeText={setQuery}
          placeholder={t('buscar_decks')}
          style={styles.search}
        />

        <View style={styles.deckGrid}>
          {decks.map((deck) => (
            <GlassCard
              key={deck.id}
              style={styles.deckCard}
              onPress={() => router.push({
                pathname: '/decks',
                params: { source: 'buscar', deckId: String(deck.id) },
              })}
            >
              <View style={styles.imageFrame}>
                {deck.imageData ? (
                  <Image source={{ uri: deck.imageData }} style={styles.deckImage} resizeMode="cover" />
                ) : (
                  <Text style={styles.imageLabel}>IMAGE</Text>
                )}
                <View pointerEvents="none" style={styles.imageVeil} />
              </View>
              <Text style={styles.deckName} numberOfLines={1}>{deck.name}</Text>
              <Text style={styles.cardCount}>
                {deck._count?.items ?? 0}
                {' '}
                {t((deck._count?.items ?? 0) === 1 ? 'carta' : 'cartas').toLowerCase()}
              </Text>
            </GlassCard>
          ))}
        </View>
        {decks.length === 0 && <Text style={styles.emptyText}>{t('nenhum_deck_encontrado')}</Text>}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingBottom: spacing.lg },
  header: { marginBottom: spacing.lg },
  search: { marginHorizontal: spacing.gutter, marginBottom: spacing.lg },
  deckGrid: {
    paddingHorizontal: spacing.gutter,
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: spacing.sm,
  },
  deckCard: { width: '48%', gap: 2 },
  imageFrame: {
    height: 96,
    borderRadius: radii.md,
    overflow: 'hidden',
    backgroundColor: colors.bgDeepest,
    marginBottom: spacing.xs,
  },
  deckImage: { width: '100%', height: '100%' },
  imageLabel: { ...type.labelSm, fontSize: 8, opacity: 0.8, color: colors.textMuted },
  imageVeil: {
    ...StyleSheet.absoluteFill,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  deckName: { ...type.titleMd, color: colors.textPrimary },
  cardCount: { ...type.bodySm, color: colors.textSecondary },
  emptyText: {
    ...type.bodyMd,
    color: colors.textMuted,
    textAlign: 'center',
    marginTop: spacing.lg,
  },
});
