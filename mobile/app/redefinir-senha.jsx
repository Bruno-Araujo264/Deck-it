import { Redirect } from 'expo-router';

// Mantém a rota antiga acessível; a recuperação agora ocorre por código no app.
export default function ResetPasswordScreen() {
  return <Redirect href="/esqueci-senha" />;
}
