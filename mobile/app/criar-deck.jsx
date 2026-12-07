import * as ImagePicker from 'expo-image-picker';
import { useEffect, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import {
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { AppHeader, Button, Field, GlassCard, Screen, SectionLabel } from '../components';
import { colors, radii, sizes, spacing, type } from '../theme';
import { createDeck, deleteDeck, getDeckItems, getGames, updateDeck } from '../api/client';

export default function CriarDeckScreen() {
  const { t } = useTranslation();
  const { deckId: rawDeckId } = useLocalSearchParams();
  const deckId = Array.isArray(rawDeckId) ? rawDeckId[0] : rawDeckId;
  const isEditing = /^\d+$/.test(String(deckId ?? ''));
  const [games, setGames] = useState([]);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [coverImage, setCoverImage] = useState(null);
  const [selectedGame, setSelectedGame] = useState(null);
  const [isGamePickerOpen, setIsGamePickerOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');
  const [isLoadingDeck, setIsLoadingDeck] = useState(isEditing);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    let isMounted = true;

    async function loadData() {
      try {
        const [availableGames, deck] = await Promise.all([
          getGames(),
          isEditing ? getDeckItems(deckId) : Promise.resolve(null),
        ]);
        if (isMounted) {
          setGames(availableGames);
          if (deck) {
            setName(deck.name);
            setSelectedGame(deck.game);
            if (deck.imageData) {
              setCoverImage({ uri: deck.imageData, data: null });
            }
          }
        }
      } catch {
        if (isMounted) {
          setError(isEditing ? t('erro_carregar_deck') : t('erro_carregar_jogos'));
        }
      } finally {
        if (isMounted) {
          setIsLoading(false);
          setIsLoadingDeck(false);
        }
      }
    }

    loadData();
    return () => {
      isMounted = false;
    };
  }, [deckId, isEditing, t]);

  async function pickCoverImage() {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      setError(t('permissao_galeria_negada'));
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [3, 4],
      quality: 0.7,
      base64: true,
    });

    if (!result.canceled && result.assets?.[0]?.base64) {
      const asset = result.assets[0];
      const mimeType = asset.mimeType ?? 'image/jpeg';
      setCoverImage({
        uri: asset.uri,
        data: `data:${mimeType};base64,${asset.base64}`,
      });
    }
  }
  async function handleCreateDeck() {
    setError('');
    if (!name.trim()) {
      setError(t('preencha_nome_deck'));
      return;
    }

    if (!selectedGame) {
      setError(t('selecione_jogo'));
      return;
    }

    setIsSaving(true);
    try {
      if (isEditing) {
        await updateDeck(deckId, {
          gameId: selectedGame.id,
          name: name.trim(),
          imageData: coverImage?.data,
        });
      } else {
        await createDeck(selectedGame.id, name.trim(), coverImage?.data);
      }
      router.replace('/(agrupamento)/home');
    } catch (requestError) {
      setError(requestError.message || t('erro_criar_deck'));
    } finally {
      setIsSaving(false);
    }
  }

  async function handleAddCards() {
    setError('');
    if (!name.trim()) {
      setError(t('preencha_nome_deck'));
      return;
    }

    if (!selectedGame) {
      setError(t('selecione_jogo'));
      return;
    }

    setIsSaving(true);
    try {
      let activeDeckId = deckId;
      const deckData = {
        gameId: selectedGame.id,
        name: name.trim(),
        imageData: coverImage?.data,
      };

      if (isEditing) {
        await updateDeck(deckId, deckData);
      } else {
        const result = await createDeck(selectedGame.id, name.trim(), coverImage?.data);
        activeDeckId = result?.deck?.id;
        if (!activeDeckId) {
          throw new Error(t('erro_criar_deck'));
        }
        activeDeckId = String(activeDeckId);
        router.setParams({ deckId: activeDeckId });
      }

      router.push({
        pathname: '/selecionar-carta',
        params: {
          deckId: String(activeDeckId),
          gameId: String(selectedGame.id),
          returnTo: 'criar-deck',
        },
      });
    } catch (requestError) {
      setError(requestError.message || t('erro_criar_deck'));
    } finally {
      setIsSaving(false);
    }
  }

  function handleDeleteDeck() {
    Alert.alert(
      t('excluir_deck'),
      t('confirmar_excluir_deck'),
      [
        { text: t('cancelar'), style: 'cancel' },
        {
          text: t('excluir'),
          style: 'destructive',
          onPress: async () => {
            setIsDeleting(true);
            setError('');
            try {
              await deleteDeck(deckId);
              router.replace('/(agrupamento)/home');
            } catch (requestError) {
              setError(requestError.message || t('erro_excluir_deck'));
              setIsDeleting(false);
            }
          },
        },
      ],
    );
  }

  return (
    <Screen edges={['top', 'bottom']}>
      <KeyboardAvoidingView
        style={styles.screen}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <AppHeader
          variant="page"
          title={isEditing ? t('editar_deck') : t('criar_deck')}
          onBack={() => router.back()}
          right={
            <Button
              label={t('cancelar')}
              variant="ghost"
              size="sm"
              onPress={() => router.back()}
            />
          }
        />

        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Field
            label={t('nome_do_deck')}
            value={name}
            onChangeText={setName}
            placeholder={t('nome_deck_placeholder')}
            autoCapitalize="sentences"
          />

          <View style={styles.spaced}>
            <Text style={styles.label}>{t('tipo_de_jogo')}</Text>
            <Pressable
              style={[styles.select, isGamePickerOpen && styles.selectOpen]}
              onPress={() => setIsGamePickerOpen((open) => !open)}
              disabled={isLoading || isLoadingDeck}
            >
              <Text style={[styles.selectText, !selectedGame && styles.placeholder]}>
                {isLoading || isLoadingDeck ? t('carregando') : selectedGame?.name ?? t('selecione_um_jogo')}
              </Text>
              <Text style={styles.chevron}>{isGamePickerOpen ? '⌃' : '⌄'}</Text>
            </Pressable>

            {isGamePickerOpen ? (
              <GlassCard style={styles.gameOptions}>
                {games.length === 0 ? (
                  <Text style={styles.optionEmpty}>{t('nenhum_jogo_disponivel')}</Text>
                ) : (
                  games.map((game, index) => (
                    <Pressable
                      key={game.id}
                      style={[styles.option, index < games.length - 1 && styles.optionBorder]}
                      onPress={() => {
                        setSelectedGame(game);
                        setIsGamePickerOpen(false);
                      }}
                    >
                      <Text style={styles.optionText}>{game.name}</Text>
                    </Pressable>
                  ))
                )}
              </GlassCard>
            ) : null}
          </View>

          <Field
            label={t('descricao_opcional')}
            value={description}
            onChangeText={setDescription}
            placeholder={t('descricao_placeholder')}
            multiline
            textAlignVertical="top"
            style={styles.descriptionBox}
            containerStyle={styles.spaced}
          />

          <View style={styles.spaced}>
            <Text style={styles.label}>{t('imagem_do_deck')}</Text>
            <Pressable
              style={styles.coverPicker}
              onPress={pickCoverImage}
              accessibilityRole="button"
              accessibilityLabel={t('selecionar_imagem_galeria')}
            >
              {coverImage ? (
                <Image source={{ uri: coverImage.uri }} style={styles.coverPreview} resizeMode="cover" />
              ) : (
                <Text style={styles.coverPickerText}>{t('selecionar_imagem_galeria')}</Text>
              )}
            </Pressable>
          </View>

          <SectionLabel style={styles.section}>{t('cartas_no_deck')}</SectionLabel>
          <Button
            label={isSaving ? t('carregando') : t('adicionar_cartas')}
            icon="+"
            variant="outline"
            full
            disabled={isSaving || isDeleting || isLoading || isLoadingDeck}
            onPress={handleAddCards}
          />

          {error ? <Text style={styles.errorText}>{error}</Text> : null}

          <Button
            label={isSaving ? t('carregando') : isEditing ? t('salvar_alteracoes') : t('criar_deck')}
            onPress={handleCreateDeck}
            disabled={isSaving || isDeleting}
            full
            style={styles.submit}
          />

          {isEditing ? (
            <Button
              label={isDeleting ? t('carregando') : t('excluir_deck')}
              variant="danger"
              onPress={handleDeleteDeck}
              disabled={isSaving || isDeleting}
              full
              style={styles.delete}
            />
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.xl,
  },
  spaced: { marginTop: spacing.md },
  label: {
    ...type.overline,
    color: colors.textSecondary,
    marginBottom: spacing.xxs,
    marginLeft: spacing.xxs,
  },
  select: {
    height: sizes.field,
    paddingHorizontal: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radii.md,
    backgroundColor: colors.glass,
    borderWidth: 1,
    borderColor: colors.border,
  },
  selectOpen: {
    borderColor: colors.gold,
    backgroundColor: colors.glassElevated,
  },
  selectText: { flex: 1, ...type.bodyMd, color: colors.textPrimary },
  placeholder: { color: colors.textMuted },
  chevron: { color: colors.textSecondary, fontSize: 17 },
  gameOptions: {
    marginTop: spacing.xxs,
    padding: 0,
    overflow: 'hidden',
  },
  option: { paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  optionBorder: { borderBottomWidth: 1, borderBottomColor: colors.borderSubtle },
  optionText: { ...type.bodyMd, color: colors.textPrimary },
  optionEmpty: {
    ...type.bodyMd,
    color: colors.textMuted,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  descriptionBox: { height: 96 },
  coverPicker: {
    height: 150,
    borderRadius: radii.md,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.glass,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderStyle: 'dashed',
  },
  coverPreview: { width: '100%', height: '100%' },
  coverPickerText: { ...type.bodyMd, color: colors.textMuted },
  section: { marginTop: spacing.lg },
  errorText: {
    ...type.bodySm,
    color: colors.danger,
    textAlign: 'center',
    marginTop: spacing.md,
  },
  submit: { marginTop: spacing.lg },
  delete: { marginTop: spacing.sm },
});
