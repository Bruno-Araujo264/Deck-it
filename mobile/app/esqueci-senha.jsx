import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text } from 'react-native';
import { forgotPassword, resetPassword } from '../api/client';
import { AuthForm, AuthFeedback, authStyles, Button, Field } from '../components';
import useAuthAction from '../hooks/useAuthAction';
import { isValidEmail, isValidCode, getPasswordError } from '../utils/auth';

export default function ForgotPasswordScreen() {
  const { t } = useTranslation();
  const [phase, setPhase] = useState('email');
  const [email, setEmail] = useState('');
  const [verificationId, setVerificationId] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [message, setMessage] = useState('');
  const { run, error, setError, isLoading } = useAuthAction();

  function sendCode() {
    if (!isValidEmail(email)) { setError(t('auth.invalidEmail')); return; }
    run(async (isActive) => {
      // Reenvio substitui o desafio anterior; não permitir envio de código antigo.
      setVerificationId(''); setCode(''); setMessage('');
      const result = await forgotPassword(email.trim().toLowerCase());
      if (!isActive()) return;
      setVerificationId(result.verificationId);
      setPhase('code');
      setMessage(t('auth.recoverySent', { email: email.trim() }));
    });
  }

  function submit() {
    if (!verificationId || !isValidCode(code)) { setError(t('auth.invalidCode')); return; }
    const passwordError = getPasswordError(password);
    if (passwordError) { setError(t('auth.' + passwordError)); return; }
    if (password !== confirmation) { setError(t('auth.passwordMismatch')); return; }
    run(async (isActive) => {
      await resetPassword({ verificationId, code, password, passwordConfirmation: confirmation });
      if (!isActive()) return;
      setPassword(''); setConfirmation(''); setCode(''); setVerificationId(''); setMessage('');
      setPhase('done');
    });
  }

  function changeEmail() {
    setPhase('email'); setVerificationId(''); setCode(''); setPassword(''); setConfirmation(''); setMessage(''); setError('');
  }

  return (
    <AuthForm
      title={t(phase === 'done' ? 'auth.resetDoneTitle' : phase === 'code' ? 'auth.resetTitle' : 'auth.recoverTitle')}
      subtitle={phase === 'done' ? t('auth.resetDoneIntro') : phase === 'code' ? t('auth.codeSentTo', { email: email.trim() }) : t('auth.recoverIntro')}
    >
      {phase === 'done' ? <>
        <AuthFeedback message={t('auth.resetDone')} success />
        <Button label={t('auth.backToLogin')} onPress={() => router.replace('/login')} />
      </> : <>
        <Text style={authStyles.helper}>{t(phase === 'email' ? 'auth.recoveryStepOne' : 'auth.recoveryStepTwo')}</Text>
        {phase === 'email' ? <>
          <Field label={t('email')} accessibilityLabel={t('email')} value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" maxLength={255} placeholder="voce@exemplo.com" editable={!isLoading} onSubmitEditing={sendCode} />
          <AuthFeedback message={error} />
          <Button label={t(isLoading ? 'auth.working' : 'auth.sendRecoveryCode')} onPress={sendCode} disabled={isLoading} accessibilityState={{ busy: isLoading }} />
        </> : <>
          <AuthFeedback message={message} success />
          <Field label={t('auth.verificationCode')} accessibilityLabel={t('auth.verificationCode')} value={code} onChangeText={(value) => setCode(value.replace(/\D/g, '').slice(0, 6))} placeholder="000000" keyboardType="number-pad" autoComplete="one-time-code" textContentType="oneTimeCode" maxLength={6} editable={!isLoading} />
          <Text style={authStyles.helper}>{t('auth.codeExpiry')}</Text>
          <Field label={t('auth.newPassword')} accessibilityLabel={t('auth.newPassword')} value={password} onChangeText={setPassword} secure autoCapitalize="none" autoCorrect={false} autoComplete="new-password" editable={!isLoading} />
          <Text style={authStyles.helper}>{t('auth.passwordHint')}</Text>
          <Field label={t('auth.confirmPassword')} accessibilityLabel={t('auth.confirmPassword')} value={confirmation} onChangeText={setConfirmation} secure autoCapitalize="none" autoCorrect={false} autoComplete="new-password" editable={!isLoading} onSubmitEditing={submit} />
          <AuthFeedback message={error} />
          <Button label={t(isLoading ? 'auth.working' : 'auth.savePassword')} onPress={submit} disabled={isLoading || !verificationId || code.length !== 6} accessibilityState={{ busy: isLoading }} />
          <Button label={t('auth.resendCode')} variant="outline" onPress={sendCode} disabled={isLoading} />
          <Button label={t('auth.changeEmail')} variant="ghost" onPress={changeEmail} disabled={isLoading} />
        </>}
        <Button label={t('auth.backToLogin')} variant="ghost" onPress={() => router.replace('/login')} disabled={isLoading} />
      </>}
    </AuthForm>
  );
}
