import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { AppHeader, GemChip, GlassCard, Screen, SectionLabel } from '../../components';
import { getGames, getStatisticsDashboard } from '../../api/client';
import i18n from '../../i18n';
import { colors, gameColor, radii, spacing, type } from '../../theme';

const PERIODS = [
  { value: '7d', label: 'stats_ultimos_7_dias' },
  { value: '30d', label: 'stats_ultimos_30_dias' },
  { value: '90d', label: 'stats_ultimos_90_dias' },
  { value: '1y', label: 'stats_ultimo_ano' },
];
const CHART_HEIGHT = 164;

function formatCurrency(value, currency, locale) {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) return '—';
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    maximumFractionDigits: 2,
  }).format(value);
}

function formatDate(value, locale, options = { month: 'short', day: 'numeric' }) {
  if (!value) return '—';
  const date = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T12:00:00`) : new Date(value);
  return new Intl.DateTimeFormat(locale, options).format(date);
}

function Chart({ history, currency, locale, t }) {
  const [chartWidth, setChartWidth] = useState(0);
  const [selectedPoint, setSelectedPoint] = useState(null);
  const values = useMemo(
    () => history
      .map((point) => ({
        ...point,
        value: currency === 'BRL' ? point.totalEstimatedValueBrl : point.totalEstimatedValueUsd,
      }))
      .filter((point) => Number.isFinite(point.value)),
    [currency, history],
  );
  const selected = values.find((point) => point.date === selectedPoint?.date)
    || values[values.length - 1];

  const min = values.length ? Math.min(...values.map((point) => point.value)) : 0;
  const max = values.length ? Math.max(...values.map((point) => point.value)) : 0;
  const spread = max - min || Math.max(max * 0.1, 1);
  const points = values.map((point, index) => ({
    ...point,
    x: values.length < 2 ? chartWidth / 2 : (index / (values.length - 1)) * chartWidth,
    y: CHART_HEIGHT - 16 - ((point.value - min) / spread) * (CHART_HEIGHT - 32),
  }));

  return (
    <View>
      <View style={styles.chartValueRow}>
        <Text style={styles.chartValue}>
          {selected ? formatCurrency(selected.value, currency, locale) : '—'}
        </Text>
        <Text style={styles.chartDate}>{selected ? formatDate(selected.date, locale) : ''}</Text>
      </View>
      {points.length < 1 ? (
        <Text style={styles.emptyText}>{t('stats_sem_dados')}</Text>
      ) : (
        <>
          <View style={styles.chart} onLayout={(event) => setChartWidth(event.nativeEvent.layout.width)}>
            {[0, 1, 2, 3].map((line) => (
              <View
                key={line}
                style={[styles.chartGridLine, { top: 10 + line * ((CHART_HEIGHT - 20) / 3) }]}
              />
            ))}
            {chartWidth > 0 && points.slice(1).map((point, index) => {
              const previous = points[index];
              const dx = point.x - previous.x;
              const dy = point.y - previous.y;
              const length = Math.sqrt((dx * dx) + (dy * dy));
              const angle = Math.atan2(dy, dx);
              return (
                <View
                  key={`${previous.date}-${point.date}`}
                  style={[
                    styles.chartSegment,
                    {
                      width: length,
                      left: ((point.x + previous.x) / 2) - (length / 2),
                      top: ((point.y + previous.y) / 2) - 1,
                      transform: [{ rotate: `${angle}rad` }],
                    },
                  ]}
                />
              );
            })}
            {points.map((point) => (
              <View
                key={point.date}
                style={[styles.chartPoint, { left: point.x - 4.5, top: point.y - 4.5 }]}
              />
            ))}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={selected
                ? `${formatDate(selected.date, locale)}: ${formatCurrency(selected.value, currency, locale)}`
                : t('stats_sem_dados')}
              onPress={(event) => {
                const x = event.nativeEvent.locationX;
                const nearest = points.reduce((closest, point) => (
                  Math.abs(point.x - x) < Math.abs(closest.x - x) ? point : closest
                ));
                setSelectedPoint(nearest);
              }}
              style={styles.chartTouchSurface}
            />
          </View>
          <View style={styles.chartAxis}>
            <Text style={styles.chartDate}>{formatDate(points[0]?.date, locale)}</Text>
            <Text style={styles.chartDate}>{formatDate(points[points.length - 1]?.date, locale)}</Text>
          </View>
        </>
      )}
    </View>
  );
}

function CardLine({ card, currency, locale, compact = false }) {
  const gameTint = gameColor(card.gameSlug || card.gameName);
  const price = currency === 'BRL' ? card.priceBrl : card.priceUsd;

  return (
    <View style={styles.cardLine}>
      <View style={[styles.cardImageFrame, compact && styles.cardImageFrameCompact, { borderColor: `${gameTint}66` }]}>
        {card.imageSmall || card.imageNormal ? (
          <Image
            source={{ uri: card.imageSmall || card.imageNormal }}
            style={styles.cardImage}
            resizeMode="contain"
          />
        ) : (
          <Text style={[styles.cardFallback, { color: gameTint }]}>{card.name?.slice(0, 1) || '◈'}</Text>
        )}
      </View>
      <View style={styles.cardInfo}>
        <Text style={styles.cardName} numberOfLines={1}>{card.name}</Text>
        <Text style={styles.cardMeta} numberOfLines={1}>
          {[card.gameName, card.setName || card.setCode, card.rarity].filter(Boolean).join(' · ')}
        </Text>
      </View>
      <Text style={styles.cardPrice}>{formatCurrency(price, currency, locale)}</Text>
    </View>
  );
}

function PriceMovement({ card, currency, locale, positive, t }) {
  if (!card) {
    return <Text style={styles.emptyText}>{t('stats_sem_variacoes')}</Text>;
  }
  const delta = currency === 'BRL' ? card.priceChangeBrl : card.priceChangeUsd;
  const tint = positive ? colors.success : colors.danger;
  return (
    <View style={styles.movement}>
      <CardLine card={card} currency={currency} locale={locale} compact />
      <View style={styles.movementChange}>
        <Text style={[styles.movementPercent, { color: tint }]}>
          {positive ? '+' : ''}{card.percentageChange.toFixed(2)}%
        </Text>
        <Text style={[styles.movementDelta, { color: tint }]}>
          {delta === null ? '—' : `${delta > 0 ? '+' : ''}${formatCurrency(delta, currency, locale)}`}
        </Text>
      </View>
    </View>
  );
}

export default function StatisticsScreen() {
  const { t } = useTranslation();
  const [games, setGames] = useState([]);
  const [gamesLoadFailed, setGamesLoadFailed] = useState(false);
  const [gameId, setGameId] = useState(null);
  const [range, setRange] = useState('30d');
  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const language = i18n.language?.startsWith('pt') ? 'pt-BR' : 'en-US';
  const currency = language === 'pt-BR' ? 'BRL' : 'USD';

  useEffect(() => {
    let active = true;
    getGames()
      .then((result) => {
        if (active) setGames(result);
      })
      .catch(() => {
        if (active) {
          setGames([]);
          setGamesLoadFailed(true);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    setDashboard(null);
    getStatisticsDashboard({ gameId, range })
      .then((result) => {
        if (active) setDashboard(result);
      })
      .catch((requestError) => {
        if (active) setError(requestError.message || t('stats_erro_carregar'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [gameId, range, reloadKey, t]);

  const dateLabel = dashboard?.generatedAt
    ? t('stats_atualizado', { date: formatDate(dashboard.generatedAt, language, { year: 'numeric', month: 'short', day: 'numeric' }) })
    : '';
  const totalValue = currency === 'BRL'
    ? dashboard?.totalEstimatedValueBrl
    : dashboard?.totalEstimatedValueUsd;
  const dailyValue = currency === 'BRL'
    ? dashboard?.dailyChangeValueBrl
    : dashboard?.dailyChangeValueUsd;
  const dailyChange = dashboard?.dailyChangePercent;
  const almostCompleteSet = dashboard?.almostCompleteSet;
  const completionCost = currency === 'BRL'
    ? almostCompleteSet?.completionCostBrl
    : almostCompleteSet?.completionCostUsd;

  return (
    <Screen>
      <ScrollView
        style={styles.screen}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <AppHeader
          variant="page"
          title={t('estatisticas')}
          right={dateLabel ? <Text style={styles.dateLabel}>{dateLabel}</Text> : null}
          style={styles.header}
        />

        <View style={styles.filters}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
            <GemChip
              label={t('stats_todos_jogos')}
              active={gameId === null}
              onPress={() => setGameId(null)}
            />
            {games.map((game) => (
              <GemChip
                key={game.id}
                label={game.name}
                game={game.slug}
                active={gameId === game.id}
                onPress={() => setGameId(game.id)}
              />
            ))}
          </ScrollView>
          <View style={styles.periodRow}>
            {PERIODS.map((period) => (
              <Pressable
                key={period.value}
                accessibilityRole="button"
                accessibilityState={{ selected: range === period.value }}
                onPress={() => setRange(period.value)}
                style={[styles.periodChip, range === period.value && styles.periodChipActive]}
              >
                <Text style={[styles.periodText, range === period.value && styles.periodTextActive]}>
                  {t(period.label)}
                </Text>
              </Pressable>
            ))}
          </View>
          {gamesLoadFailed ? (
            <Text style={[styles.errorText, styles.filterError]}>{t('stats_erro_jogos')}</Text>
          ) : null}
        </View>

        {loading ? (
          <View style={styles.statusState}>
            <ActivityIndicator color={colors.gold} />
            <Text style={styles.statusText}>{t('carregando')}</Text>
          </View>
        ) : error ? (
          <GlassCard style={styles.statusCard}>
            <Text style={styles.errorText}>{error}</Text>
            <Pressable onPress={() => setReloadKey((key) => key + 1)} accessibilityRole="button">
              <Text style={styles.retryText}>{t('stats_tentar_novamente')}</Text>
            </Pressable>
          </GlassCard>
        ) : dashboard ? (
          <>
            <GlassCard elevated style={styles.totalCard}>
              <Text style={styles.eyebrow}>{t('stats_valor_total')}</Text>
              <Text style={styles.totalValue}>
                {formatCurrency(totalValue, currency, language)}
              </Text>
              <View style={styles.dailyRow}>
                <Text style={styles.dailyLabel}>{t('stats_variacao_diaria')}</Text>
                <View style={styles.dailyValues}>
                  {dailyChange !== null && dailyChange !== undefined ? (
                    <Text style={[styles.dailyPercent, { color: dailyChange >= 0 ? colors.success : colors.danger }]}>
                      {dailyChange > 0 ? '+' : ''}{dailyChange.toFixed(2)}%
                    </Text>
                  ) : null}
                  {dailyValue !== null && dailyValue !== undefined ? (
                    <Text style={[styles.dailyAmount, { color: dailyValue >= 0 ? colors.success : colors.danger }]}>
                      {dailyValue > 0 ? '+' : ''}{formatCurrency(dailyValue, currency, language)}
                    </Text>
                  ) : null}
                </View>
              </View>
            </GlassCard>

            <View style={styles.section}>
              <SectionLabel>{t('stats_historico')}</SectionLabel>
              <GlassCard style={styles.chartCard}>
                <Chart history={dashboard.history || []} currency={currency} locale={language} t={t} />
              </GlassCard>
            </View>

            <View style={styles.section}>
              <SectionLabel>{t('stats_mais_valiosas')}</SectionLabel>
              <GlassCard style={styles.listCard}>
                {(dashboard.mostValuableCards || []).length ? (
                  dashboard.mostValuableCards.map((card, index) => (
                    <View key={`${card.gameId}:${card.externalId}`} style={styles.rankedRow}>
                      <Text style={styles.rank}>{index + 1}</Text>
                      <CardLine card={card} currency={currency} locale={language} />
                    </View>
                  ))
                ) : (
                  <Text style={styles.emptyText}>{t('stats_sem_cartas')}</Text>
                )}
              </GlassCard>
            </View>

            <View style={styles.section}>
              <SectionLabel>{t('stats_maiores_variacoes')}</SectionLabel>
              <View style={styles.movementColumns}>
                <GlassCard style={styles.movementCard}>
                  <Text style={styles.movementHeading}>{t('stats_altas')}</Text>
                  <PriceMovement card={dashboard.biggestGainer} currency={currency} locale={language} positive t={t} />
                </GlassCard>
                <GlassCard style={styles.movementCard}>
                  <Text style={styles.movementHeading}>{t('stats_quedas')}</Text>
                  <PriceMovement card={dashboard.biggestLoser} currency={currency} locale={language} positive={false} t={t} />
                </GlassCard>
              </View>
            </View>

            <View style={styles.section}>
              <SectionLabel>{t('stats_quase_completo')}</SectionLabel>
              <GlassCard style={styles.setCard}>
                {almostCompleteSet ? (
                  <>
                    <View style={styles.setHeader}>
                      {almostCompleteSet.image ? (
                        <Image source={{ uri: almostCompleteSet.image }} style={styles.setImage} resizeMode="contain" />
                      ) : null}
                      <View style={styles.setInfo}>
                        <Text style={styles.setName}>{almostCompleteSet.setName}</Text>
                        <Text style={styles.cardMeta}>{almostCompleteSet.gameName}</Text>
                        <Text style={styles.setCount}>
                          {t('stats_cartas_coletadas', {
                            collected: almostCompleteSet.collectedCards,
                            total: almostCompleteSet.totalCards,
                          })}
                        </Text>
                      </View>
                      <Text style={styles.setPercent}>{almostCompleteSet.progressPercent}%</Text>
                    </View>
                    <View style={styles.progressTrack}>
                      <View style={[styles.progressFill, { width: `${Math.min(almostCompleteSet.progressPercent, 100)}%` }]} />
                    </View>
                    <View style={styles.setFooter}>
                      <Text style={styles.setMissing}>
                        {t('stats_cartas_faltando', { count: almostCompleteSet.missingCards })}
                      </Text>
                      <Text style={styles.completionCost}>
                        {completionCost === null
                          ? '—'
                          : formatCurrency(completionCost, currency, language)}
                      </Text>
                    </View>
                    <Text style={styles.cardMeta}>{t('stats_custo_completar')}</Text>
                  </>
                ) : (
                  <Text style={styles.emptyText}>{t('stats_sem_conjunto')}</Text>
                )}
              </GlassCard>
            </View>

            <Text style={styles.disclaimer}>{t('stats_estimativa')}</Text>
          </>
        ) : null}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingBottom: spacing.xl },
  header: { paddingHorizontal: spacing.md },
  dateLabel: { ...type.bodySm, color: colors.textSecondary, maxWidth: 100, textAlign: 'right' },
  filters: { gap: spacing.sm, paddingTop: spacing.md },
  chipRow: { gap: spacing.xs, paddingHorizontal: spacing.md },
  periodRow: {
    flexDirection: 'row',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
  },
  filterError: { marginHorizontal: spacing.md, textAlign: 'left' },
  periodChip: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 34,
    paddingHorizontal: spacing.xs,
    borderRadius: radii.md,
    backgroundColor: colors.glass,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  periodChipActive: { backgroundColor: colors.surfaceElevated, borderColor: colors.goldDim },
  periodText: { ...type.bodySm, color: colors.textSecondary },
  periodTextActive: { color: colors.gold, fontFamily: type.labelMd.fontFamily },
  totalCard: { marginHorizontal: spacing.md, marginTop: spacing.md, padding: spacing.md },
  eyebrow: { ...type.overline, color: colors.textSecondary },
  totalValue: { ...type.headlineLg, color: colors.gold, marginTop: spacing.xs },
  dailyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: colors.border,
    marginTop: spacing.md,
    paddingTop: spacing.sm,
  },
  dailyLabel: { ...type.bodySm, color: colors.textSecondary },
  dailyValues: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  dailyPercent: { ...type.labelMd },
  dailyAmount: { ...type.bodySm },
  section: { marginTop: spacing.lg, paddingHorizontal: spacing.md, gap: spacing.xs },
  chartCard: { padding: spacing.md },
  chartValueRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: spacing.xs },
  chartValue: { ...type.headlineSm, color: colors.textPrimary },
  chartDate: { ...type.bodySm, color: colors.textMuted },
  chart: { height: CHART_HEIGHT, position: 'relative', overflow: 'hidden' },
  chartGridLine: { position: 'absolute', left: 0, right: 0, height: 1, backgroundColor: colors.borderSubtle },
  chartSegment: {
    position: 'absolute',
    height: 2,
    backgroundColor: colors.gold,
    borderRadius: radii.pill,
  },
  chartTouchSurface: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  chartPoint: {
    position: 'absolute',
    width: 9,
    height: 9,
    borderRadius: radii.pill,
    backgroundColor: colors.gold,
    borderWidth: 2,
    borderColor: colors.deepViolet,
  },
  chartAxis: { flexDirection: 'row', justifyContent: 'space-between', marginTop: spacing.xs },
  listCard: { paddingHorizontal: spacing.sm },
  rankedRow: { flexDirection: 'row', alignItems: 'center' },
  rank: { ...type.labelMd, color: colors.gold, width: 26, textAlign: 'center' },
  cardLine: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xs },
  cardImageFrame: {
    width: 44,
    height: 60,
    borderRadius: radii.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  cardImageFrameCompact: { width: 36, height: 50 },
  cardImage: { width: '100%', height: '100%' },
  cardFallback: { ...type.headlineSm },
  cardInfo: { flex: 1, minWidth: 0, gap: 2 },
  cardName: { ...type.labelMd, color: colors.textPrimary },
  cardMeta: { ...type.bodySm, color: colors.textSecondary },
  cardPrice: { ...type.labelMd, color: colors.gold, textAlign: 'right' },
  movementColumns: { flexDirection: 'row', gap: spacing.xs },
  movementCard: { flex: 1, minWidth: 0, padding: spacing.sm },
  movementHeading: { ...type.labelSm, color: colors.textSecondary, marginBottom: spacing.xs },
  movement: { gap: spacing.xs },
  movementChange: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.xxs },
  movementPercent: { ...type.labelSm },
  movementDelta: { ...type.bodySm, textAlign: 'right' },
  setCard: { padding: spacing.md },
  setHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  setImage: { width: 54, height: 68, borderRadius: radii.sm, backgroundColor: colors.surface },
  setInfo: { flex: 1, gap: spacing.xxs },
  setName: { ...type.labelLg, color: colors.textPrimary },
  setCount: { ...type.bodySm, color: colors.textSecondary },
  setPercent: { ...type.labelMd, color: colors.gold },
  progressTrack: { height: 8, backgroundColor: colors.surface, borderRadius: radii.pill, overflow: 'hidden', marginTop: spacing.md },
  progressFill: { height: '100%', borderRadius: radii.pill, backgroundColor: colors.gold },
  setFooter: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm, marginTop: spacing.sm },
  setMissing: { ...type.bodySm, color: colors.textSecondary },
  completionCost: { ...type.labelMd, color: colors.gold },
  disclaimer: { ...type.bodySm, color: colors.textMuted, textAlign: 'center', marginHorizontal: spacing.lg, marginTop: spacing.lg },
  statusState: { alignItems: 'center', gap: spacing.sm, padding: spacing.xl },
  statusText: { ...type.bodySm, color: colors.textSecondary },
  statusCard: { margin: spacing.md, gap: spacing.sm },
  errorText: { ...type.bodySm, color: colors.danger, textAlign: 'center' },
  retryText: { ...type.labelMd, color: colors.gold, textAlign: 'center' },
  emptyText: { ...type.bodySm, color: colors.textMuted, paddingVertical: spacing.sm },
});
