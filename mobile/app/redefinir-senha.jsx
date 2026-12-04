import { router } from 'expo-router';
import * as Linking from 'expo-linking';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text } from 'react-native';
import { resetPassword } from '../api/client';
import { AuthForm, AuthFeedback, authStyles, Button, Field } from '../components';
import useAuthAction from '../hooks/useAuthAction';
import { extractResetToken, getPasswordError } from '../utils/auth';

export default function ResetPasswordScreen() {
  const { t } = useTranslation();
  const url = Linking.useURL();
  const [tokenInput, setTokenInput] = useState(() => extractResetToken(globalThis.location?.href));
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [completed, setCompleted] = useState(false);
  const { run, error, setError, isLoading } = useAuthAction();

  useEffect(() => {
    const token = extractResetToken(url);
    if (token && !completed) setTokenInput(token);
  }, [url, completed]);

  useEffect(() => {
    // No web, abrir outro fragmento não remonta necessariamente a rota.
    function captureFragment() {
      const token = extractResetToken(globalThis.location?.href);
      if (!token) return;
      setTokenInput(token);
      setPassword('');
      setConfirmation('');
      setCompleted(false);
      setError('');
    }
    if (!globalThis.location || !globalThis.addEventListener) return undefined;
    globalThis.addEventListener('hashchange', captureFragment);
    return () => globalThis.removeEventListener('hashchange', captureFragment);
  }, [setError]);

  function submit() {
    const token = extractResetToken(tokenInput);
    if (!token) { setError(t('auth.invalidResetLink')); return; }
    const passwordError = getPasswordError(password);
    if (passwordError) { setError(t('auth.' + passwordError)); return; }
    if (password !== confirmation) { setError(t('auth.passwordMismatch')); return; }
    run(async (isActive) => {
      await resetPassword({ token, password, passwordConfirmation: confirmation });
      if (!isActive()) return;
      setTokenInput(''); setPassword(''); setConfirmation(''); setCompleted(true);
      if (globalThis.location && globalThis.history?.replaceState) {
        globalThis.history.replaceState(null, '', globalThis.location.pathname);
      }
    });
  }

  return (
    <AuthForm title={t(completed ? 'auth.resetDoneTitle' : 'auth.resetTitle')} subtitle={t(completed ? 'auth.resetDoneIntro' : 'auth.resetIntro')}>
      {completed ? <>
        <AuthFeedback message={t('auth.resetDone')} success />
        <Button label={t('auth.backToLogin')} onPress={() => router.replace('/login')} />
      </> : <>
        <Field label={t('auth.resetLink')} accessibilityLabel={t('auth.resetLink')} value={tokenInput} onChangeText={setTokenInput} placeholder={t('auth.resetLinkPlaceholder')} autoCapitalize="none" autoCorrect={false} autoComplete="off" secure showLabel={t('auth.showLink')} hideLabel={t('auth.hideLink')} editable={!isLoading} />
        <Text style={authStyles.helper}>{t('auth.resetLinkHelp')}</Text>
        <Field label={t('auth.newPassword')} accessibilityLabel={t('auth.newPassword')} value={password} onChangeText={setPassword} secure autoCapitalize="none" autoCorrect={false} autoComplete="new-password" editable={!isLoading} />
        <Text style={authStyles.helper}>{t('auth.passwordHint')}</Text>
        <Field label={t('auth.confirmPassword')} accessibilityLabel={t('auth.confirmPassword')} value={confirmation} onChangeText={setConfirmation} secure autoCapitalize="none" autoCorrect={false} autoComplete="new-password" editable={!isLoading} onSubmitEditing={submit} />
        <AuthFeedback message={error} />
        <Button label={t(isLoading ? 'auth.working' : 'auth.savePassword')} onPress={submit} disabled={isLoading} accessibilityState={{ busy: isLoading }} />
        <Button label={t('auth.requestNewLink')} variant="outline" onPress={() => router.replace('/esqueci-senha')} disabled={isLoading} />
        <Button label={t('auth.backToLogin')} variant="ghost" onPress={() => router.replace('/login')} disabled={isLoading} />
      </>}
    </AuthForm>
  );
}
