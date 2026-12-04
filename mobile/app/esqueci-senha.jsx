import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text } from 'react-native';
import { forgotPassword } from '../api/client';
import { AuthForm, AuthFeedback, authStyles, Button, Field } from '../components';
import useAuthAction from '../hooks/useAuthAction';
import { isValidEmail } from '../utils/auth';

export default function ForgotPasswordScreen() {
  const { t } = useTranslation();
  const [email, setEmail] = useState('');
  const [sentTo, setSentTo] = useState('');
  const { run, error, setError, isLoading } = useAuthAction();
  function send() {
    if (!isValidEmail(email)) { setError(t('auth.invalidEmail')); return; }
    run(async (isActive) => {
      const recipient = email.trim().toLowerCase();
      setSentTo('');
      await forgotPassword(recipient);
      if (isActive()) setSentTo(recipient);
    });
  }
  return (
    <AuthForm title={t('auth.recoverTitle')} subtitle={t('auth.recoverIntro')}>
      <Field label={t('email')} accessibilityLabel={t('email')} value={email} onChangeText={(value) => { setEmail(value); setSentTo(''); setError(''); }} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" maxLength={255} placeholder="voce@exemplo.com" editable={!isLoading} onSubmitEditing={send} />
      <AuthFeedback message={error} />
      {sentTo ? <>
        <AuthFeedback message={t('auth.recoverySent', { email: sentTo })} success />
        <Text style={authStyles.helper}>{t('auth.recoveryInstructions')}</Text>
        <Button label={t('auth.haveLink')} onPress={() => router.push('/redefinir-senha')} disabled={isLoading} />
      </> : null}
      <Button label={t(isLoading ? 'auth.working' : sentTo ? 'auth.resendLink' : 'auth.sendLink')} variant={sentTo ? 'outline' : 'primary'} onPress={send} disabled={isLoading} accessibilityState={{ busy: isLoading }} />
      <Button label={t('auth.backToLogin')} variant="ghost" onPress={() => router.replace('/login')} disabled={isLoading} />
    </AuthForm>
  );
}
