import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { register, requestRegistrationCode } from '../api/client';
import { AuthForm, AuthFeedback, authStyles, Button, Field } from '../components';
import useAuthAction from '../hooks/useAuthAction';
import { isValidEmail, getPasswordError } from '../utils/auth';

export default function Cadastro() {
  const { t } = useTranslation();
  const [nickname, setNickname] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [verificationId, setVerificationId] = useState('');
  const [code, setCode] = useState('');
  const [message, setMessage] = useState('');
  const { run, error, setError, isLoading } = useAuthAction();

  function validateDetails() {
    if (!nickname.trim() || nickname.trim().length > 50) return t('auth.nameRequired');
    if (!isValidEmail(email)) return t('auth.invalidEmail');
    const passwordError = getPasswordError(password);
    if (passwordError) return t('auth.' + passwordError);
    if (password !== confirmation) return t('auth.passwordMismatch');
    if (!acceptedTerms) return t('auth.acceptTerms');
    return '';
  }

  function sendCode() {
    const validation = validateDetails();
    if (validation) { setError(validation); return; }
    run(async (isActive) => {
      // Um reenvio invalida o desafio anterior também no backend.
      setVerificationId('');
      setCode('');
      setMessage('');
      const response = await requestRegistrationCode(email.trim().toLowerCase());
      if (!isActive()) return;
      setVerificationId(response.verificationId);
      setConfirming(true);
      setMessage(t('auth.codeDelivered'));
    });
  }

  function completeRegistration() {
    if (!/^\d{6}$/.test(code) || !verificationId) { setError(t('auth.invalidCode')); return; }
    run(async (isActive) => {
      await register({ nickname: nickname.trim(), email: email.trim().toLowerCase(), password, acceptedTerms, verificationId, code });
      if (!isActive()) return;
      setPassword('');
      setConfirmation('');
      setCode('');
      router.replace('/(agrupamento)/home');
    });
  }

  function editDetails() {
    setConfirming(false);
    setVerificationId('');
    setCode('');
    setMessage('');
    setError('');
  }

  return (
    <AuthForm title={t(confirming ? 'auth.verifyEmail' : 'criar_conta')} subtitle={t(confirming ? 'auth.codeSentTo' : 'auth.signupIntro', { email: email.trim() })}>
      <Text style={authStyles.helper}>{t(confirming ? 'auth.stepTwo' : 'auth.stepOne')}</Text>
      {confirming ? (
        <>
          <Field label={t('auth.verificationCode')} accessibilityLabel={t('auth.verificationCode')} value={code} onChangeText={(value) => setCode(value.replace(/\D/g, '').slice(0, 6))} placeholder="000000" keyboardType="number-pad" autoComplete="one-time-code" textContentType="oneTimeCode" maxLength={6} editable={!isLoading} onSubmitEditing={completeRegistration} />
          <Text style={authStyles.helper}>{t('auth.codeExpiry')}</Text>
          <AuthFeedback message={message} success />
          <AuthFeedback message={error} />
          <Button label={t(isLoading ? 'auth.working' : 'auth.confirmSignup')} onPress={completeRegistration} disabled={isLoading || code.length !== 6 || !verificationId} accessibilityState={{ busy: isLoading }} />
          <Button label={t('auth.resendCode')} variant="outline" onPress={sendCode} disabled={isLoading} />
          <Button label={t('auth.editDetails')} variant="ghost" onPress={editDetails} disabled={isLoading} />
        </>
      ) : (
        <>
          <Field label={t('nome')} accessibilityLabel={t('nome')} value={nickname} onChangeText={setNickname} placeholder={t('auth.namePlaceholder')} autoComplete="nickname" maxLength={50} editable={!isLoading} />
          <Field label={t('email')} accessibilityLabel={t('email')} value={email} onChangeText={setEmail} placeholder="voce@exemplo.com" keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" maxLength={255} editable={!isLoading} />
          <Field label={t('senha')} accessibilityLabel={t('senha')} value={password} onChangeText={setPassword} secure autoCapitalize="none" autoCorrect={false} autoComplete="new-password" editable={!isLoading} />
          <Text style={authStyles.helper}>{t('auth.passwordHint')}</Text>
          <Field label={t('auth.confirmPassword')} accessibilityLabel={t('auth.confirmPassword')} value={confirmation} onChangeText={setConfirmation} secure autoCapitalize="none" autoCorrect={false} autoComplete="new-password" editable={!isLoading} />
          <Pressable style={authStyles.terms} onPress={() => setAcceptedTerms(!acceptedTerms)} disabled={isLoading} accessibilityRole="checkbox" accessibilityState={{ checked: acceptedTerms }} accessibilityLabel={t('auth.terms')}>
            <View style={[authStyles.checkbox, acceptedTerms && authStyles.checked]}>{acceptedTerms ? <Text style={authStyles.check}>✓</Text> : null}</View>
            <Text style={authStyles.helper}>{t('auth.terms')}</Text>
          </Pressable>
          <AuthFeedback message={error} />
          <Button label={t(isLoading ? 'auth.working' : 'auth.sendCode')} onPress={sendCode} disabled={isLoading} accessibilityState={{ busy: isLoading }} />
        </>
      )}
      <Button label={t('auth.backToLogin')} variant="ghost" onPress={() => router.replace('/login')} disabled={isLoading} />
    </AuthForm>
  );
}
