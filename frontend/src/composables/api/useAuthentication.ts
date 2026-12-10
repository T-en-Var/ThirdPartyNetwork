import api from '@/api/api';
import rawApi from '@/api/rawApi';
import type { TokenPair } from '@/types';
import { computed, ref } from 'vue';
import { useMutation } from './useApi';

export default function useAuthentication() {
  const tokenPair = ref<TokenPair | null>(null);
  const onSuccess = (data: TokenPair) => {
    tokenPair.value = data;
  };

  const loginMutation = useMutation<TokenPair, [email: string, password: string]>(
    async (email, password) => {
      let resp;
      try {
        resp = await rawApi.post<TokenPair>('/auth/login', { email: email.trim(), password });
      } catch (err) {
        console.log('we got an error!', err);
        throw err;
      }
      console.log('it was fine!');

      console.log(resp);

      return resp;
    },
    { onSuccess },
  );

  const signUpMutation = useMutation<
    TokenPair,
    [username: string, email: string, firstname: string, lastname: string, password: string]
  >(
    async (username, email, firstname, lastname, password) =>
      await rawApi.post<TokenPair>('/auth/register', {
        username: username.trim(),
        firstName: firstname.trim(),
        lastName: lastname.trim(),
        email: email.trim(),
        password,
      }),
    { onSuccess },
  );

  const networkLoginMutation = useMutation<
    TokenPair,
    [networkId: string, email: string, password: string]
  >(
    async (networkId, email, password) =>
      await rawApi.post<TokenPair>(`/auth/${networkId}/login`, {
        email: email.trim(),
        password,
      }),
    { onSuccess },
  );

  const networkSignUpMutation = useMutation<
    TokenPair,
    [
      networkId: string,
      username: string,
      email: string,
      firstname: string,
      lastname: string,
      password: string,
    ]
  >(
    async (networkId, username, email, firstname, lastname, password) =>
      await rawApi.post<TokenPair>(`/auth/${networkId}/register`, {
        username: username.trim(),
        firstName: firstname.trim(),
        lastName: lastname.trim(),
        email: email.trim(),
        password,
      }),
    { onSuccess },
  );

  const refreshMutation = useMutation<TokenPair, []>(async () => await api.refresh(), {
    onSuccess,
  });

  const loading = computed(
    () =>
      loginMutation.loading.value ||
      signUpMutation.loading.value ||
      networkLoginMutation.loading.value ||
      networkSignUpMutation.loading.value ||
      refreshMutation.loading.value,
  );

  const error = computed(
    () =>
      loginMutation.error.value ||
      signUpMutation.error.value ||
      networkLoginMutation.error.value ||
      networkSignUpMutation.error.value ||
      refreshMutation.error.value,
  );

  const resetError = () => {
    loginMutation.error.value = null;
    signUpMutation.error.value = null;
    networkLoginMutation.error.value = null;
    networkSignUpMutation.error.value = null;
    refreshMutation.error.value = null;
  };

  // if not awaiting .catch(...), network errors are thrown outside while the code thinks it was already returned succesful
  // thanks claude :)

  const login = async (email: string, password: string) => {
    resetError();
    await loginMutation.execute(email, password).catch(() => undefined);
  };

  const signUp = async (
    username: string,
    email: string,
    firstname: string,
    lastname: string,
    password: string,
  ) => {
    resetError();
    await signUpMutation.execute(username, email, firstname, lastname, password).catch(() => undefined);
  };

  const networkLogin = async (networkId: string, email: string, password: string) => {
    resetError();
    await networkLoginMutation.execute(networkId, email, password).catch(() => undefined);
  };

  const networkSignUp = async (
    networkId: string,
    username: string,
    email: string,
    firstname: string,
    lastname: string,
    password: string,
  ) => {
    resetError();
    await networkSignUpMutation
      .execute(networkId, username, email, firstname, lastname, password)
      .catch(() => undefined);
  };

  const refreshTokens = async () => {
    resetError();
    await refreshMutation.execute().catch(() => undefined);
  };

  return {
    loading,
    error,
    tokenPair,

    login,
    signUp,
    networkLogin,
    networkSignUp,

    refreshTokens,
  };
}
