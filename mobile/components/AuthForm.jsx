import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { colors, radii, spacing, type } from '../theme';
import Screen from './Screen';
import Logo from './Logo';

export default function AuthForm({ title, subtitle, children }) {
  return (
    <Screen edges={['top', 'bottom']}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView style={styles.flex} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.form}>
            <Logo size={72} withWordmark stacked wordmarkSize={24} style={styles.brand} />
            <Text accessibilityRole="header" style={styles.title}>{title}</Text>
            {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
            <View style={styles.fields}>{children}</View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

export function AuthFeedback({ message, success = false }) {
  if (!message) return null;
  return <Text accessibilityRole={success ? 'text' : 'alert'} accessibilityLiveRegion="polite" style={[styles.feedback, { color: success ? colors.success : colors.danger }]}>{message}</Text>;
}

export const authStyles = StyleSheet.create({
  helper: { ...type.bodySm, color: colors.textSecondary, lineHeight: 22 },
  terms: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 48 },
  checkbox: { width: 22, height: 22, borderRadius: radii.sm, borderWidth: 1, borderColor: colors.borderStrong, alignItems: 'center', justifyContent: 'center' },
  checked: { backgroundColor: colors.gold, borderColor: colors.gold },
  check: { color: colors.textOnLight },
});

const styles = StyleSheet.create({
  flex: { flex: 1, minHeight: 0 },
  content: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: spacing.lg, paddingVertical: spacing.xl },
  form: { width: '100%', maxWidth: 420, alignSelf: 'center' },
  brand: { marginBottom: spacing.md },
  title: { ...type.headlineMd, color: colors.textPrimary, textAlign: 'center', marginBottom: spacing.sm },
  subtitle: { ...type.bodyMd, color: colors.textSecondary, textAlign: 'center', lineHeight: 24, marginBottom: spacing.lg },
  fields: { gap: spacing.md },
  feedback: { ...type.bodySm, lineHeight: 22 },
});
