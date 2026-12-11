import { ref, computed } from 'vue';
import { defineStore } from 'pinia';
import { type InternalAxiosRequestConfig } from 'axios';

import { decodeJWT } from '@/lib/utils';
import { ClaimChecker } from '@/lib/claimChecker';
import useNetworks from '@/composables/api/useNetworks';
import { clearAllHistoryStores } from './history';
import useAuthentication from '@/composables/api/useAuthentication';
import useUserProxy from '@/composables/api/useUserProxy';
import type {
  AccessTokenClaims,
  CreateUserProxyDto,
  LoginDto,
  NetworkDto,
  NetworkLightDto,
  NetworkPermissionsCollectionDto,
  UserProxyDto,
} from '@/types';

const ACCESS_TOKEN_KEY = 'access_token';

function isTokenExpired(token: string): boolean {
  const decodedPayload = decodeJWT<AccessTokenClaims>(token);
  return decodedPayload.exp < Math.floor(Date.now() / 1000);
}

export const useAuthStore = defineStore('auth', () => {
  const auth = useAuthentication();
  const proxyState = useUserProxy();

  const isInitialized = ref(false);
  let initPromise: Promise<void> | null = null;

  const isModalOpen = ref<boolean>(false);
  const isUnauthModalOpen = ref<boolean>(false);
  const { execute: fetchMainNetwork, data: mainNetwork } = useNetworks().fetchMainNetwork;

  const claimChecker = new ClaimChecker();

  const modalMode = ref<'signup' | 'login'>('signup');

  const currentUserProxy = ref<UserProxyDto | null>(null);
  const loading = computed(() => auth.loading.value);
  const error = computed(() => auth.error.value);
  const accessToken = ref<string | null>(null);
  const permissionCollection = ref<NetworkPermissionsCollectionDto[]>([]);

  const isAuthenticated = computed(() => {
    loadTokens();
    if (!accessToken.value) return false;
    return !isTokenExpired(accessToken.value);
  });

  const canI = {
    bypassEverything: (network: NetworkDto | NetworkLightDto) =>
      claimChecker.hasPermission(
        permissionCollection.value,
        network.id,
        claimChecker.permissions.Administrator,
      ),
    readNetwork: (network: NetworkDto | NetworkLightDto) =>
      claimChecker.hasPermission(
        permissionCollection.value,
        network.id,
        claimChecker.permissions['Read Network'],
      ),
    manageNetwork: (network: NetworkDto | NetworkLightDto) =>
      claimChecker.hasPermission(
        permissionCollection.value,
        network.id,
        claimChecker.permissions['Manage Network'],
      ),
    readAccess: (network: NetworkDto | NetworkLightDto) =>
      claimChecker.hasPermission(
        permissionCollection.value,
        network.id,
        claimChecker.permissions['Read Access'],
      ),
    manageAccess: (network: NetworkDto | NetworkLightDto) =>
      claimChecker.hasPermission(
        permissionCollection.value,
        network.id,
        claimChecker.permissions['Manage Access'],
      ),
    readPermission: (network: NetworkDto | NetworkLightDto) =>
      claimChecker.hasPermission(
        permissionCollection.value,
        network.id,
        claimChecker.permissions['Read Permission'],
      ),
    managePermission: (network: NetworkDto | NetworkLightDto) =>
      claimChecker.hasPermission(
        permissionCollection.value,
        network.id,
        claimChecker.permissions['Manage Permission'],
      ),
    readRole: (network: NetworkDto | NetworkLightDto) =>
      claimChecker.hasPermission(
        permissionCollection.value,
        network.id,
        claimChecker.permissions['Read Role'],
      ),
    manageRole: (network: NetworkDto | NetworkLightDto) =>
      claimChecker.hasPermission(
        permissionCollection.value,
        network.id,
        claimChecker.permissions['Manage Role'],
      ),
    readUser: (network: NetworkDto | NetworkLightDto) =>
      claimChecker.hasPermission(
        permissionCollection.value,
        network.id,
        claimChecker.permissions['Read User'],
      ),
    manageUser: (network: NetworkDto | NetworkLightDto) =>
      claimChecker.hasPermission(
        permissionCollection.value,
        network.id,
        claimChecker.permissions['Manage User'],
      ),
    readCustomPage: (network: NetworkDto | NetworkLightDto) =>
      claimChecker.hasPermission(
        permissionCollection.value,
        network.id,
        claimChecker.permissions['Read CustomPage'],
      ),
    manageCustomPage: (network: NetworkDto | NetworkLightDto) =>
      claimChecker.hasPermission(
        permissionCollection.value,
        network.id,
        claimChecker.permissions['Manage CustomPage'],
      ),
    readPageBlock: (network: NetworkDto | NetworkLightDto) =>
      claimChecker.hasPermission(
        permissionCollection.value,
        network.id,
        claimChecker.permissions['Read PageBlock'],
      ),
    managePageBlock: (network: NetworkDto | NetworkLightDto) =>
      claimChecker.hasPermission(
        permissionCollection.value,
        network.id,
        claimChecker.permissions['Manage PageBlock'],
      ),
    readFile: (network: NetworkDto | NetworkLightDto) =>
      claimChecker.hasPermission(
        permissionCollection.value,
        network.id,
        claimChecker.permissions['Read File'],
      ),
    manageFile: (network: NetworkDto | NetworkLightDto) =>
      claimChecker.hasPermission(
        permissionCollection.value,
        network.id,
        claimChecker.permissions['Manage File'],
      ),
    readConfiguration: (network: NetworkDto | NetworkLightDto) =>
      claimChecker.hasPermission(
        permissionCollection.value,
        network.id,
        claimChecker.permissions['Read Configuration'],
      ),
    manageConfiguration: (network: NetworkDto | NetworkLightDto) =>
      claimChecker.hasPermission(
        permissionCollection.value,
        network.id,
        claimChecker.permissions['Manage Configuration'],
      ),
    readBlog: (network: NetworkDto | NetworkLightDto) =>
      claimChecker.hasPermission(
        permissionCollection.value,
        network.id,
        claimChecker.permissions['Read Blog'],
      ),
    manageBlog: (network: NetworkDto | NetworkLightDto) =>
      claimChecker.hasPermission(
        permissionCollection.value,
        network.id,
        claimChecker.permissions['Manage Blog'],
      ),
  };

  const isSuperAdmin = async () => {
    await initialize();
    if (!isAuthenticated.value) return false;
    if (!mainNetwork.value) return false;

    const coll = await getPermissions();
    return claimChecker.hasPermission(
      coll,
      mainNetwork.value.id,
      claimChecker.permissions.Administrator,
    );
  };

  async function getPermissions() {
    await initialize();

    const {
      execute: fetchPermissionCollection,
      error: err,
      data: collection,
    } = proxyState.fetchPermissionCollection;
    await fetchPermissionCollection();

    if (!collection.value) throw new Error(`Abnormal: Collection not found ${err.value}`);
    permissionCollection.value = collection.value;

    return collection.value;
  }

  // --- Core Methods ---
  function loadTokens() {
    const aToken = localStorage.getItem(ACCESS_TOKEN_KEY);

    if (accessToken.value !== aToken) {
      accessToken.value = aToken;
    }
  }

  function saveTokens(aToken: string) {
    accessToken.value = aToken;
    localStorage.setItem(ACCESS_TOKEN_KEY, aToken);
  }

  function clearTokens() {
    accessToken.value = null;
    localStorage.removeItem(ACCESS_TOKEN_KEY);
    currentUserProxy.value = null;
  }

  // --- Authentication Flow ---
  async function login(form: LoginDto) {
    console.log("into login now")
    await auth.login(form.email, form.password);
    console.log("The error is:", auth.error.value)
    await handleAuthenticated();
  }

  async function signUp(form: CreateUserProxyDto) {
    await auth.signUp(form.username, form.email, form.firstName, form.lastName, form.password);
    await handleAuthenticated();
  }

  async function networkLogin(networkId: string, form: LoginDto) {
    await auth.networkLogin(networkId, form.email, form.password);
    await handleAuthenticated();
  }

  async function networkSignUp(networkId: string, form: CreateUserProxyDto) {
    await auth.networkSignUp(
      networkId,
      form.username,
      form.email,
      form.firstName,
      form.lastName,
      form.password,
    );
    await handleAuthenticated();
  }

  async function handleAuthenticated() {
    if (error.value) return;
    if (!auth.tokenPair.value) return console.warn('TokenPair was null');

    const tokenPair = auth.tokenPair.value;
    saveTokens(tokenPair.accessToken);
    await getPermissions();
    clearAllHistoryStores();
  }

  function logout() {
    clearAllHistoryStores();
    permissionCollection.value = [];
    clearTokens();
  }

  async function refreshTokens() {
    await auth.refreshTokens();

    if (error.value) {
      clearTokens();
      return;
    }
    if (!auth.tokenPair.value) return console.warn('TokenPair was null');

    const tokenPair = auth.tokenPair.value;
    saveTokens(tokenPair.accessToken);
  }

  async function applyHeaders(
    config: InternalAxiosRequestConfig,
  ): Promise<InternalAxiosRequestConfig> {
    loadTokens();

    const tokenIsExpired = accessToken.value && isTokenExpired(accessToken.value);

    if (tokenIsExpired) {
      await refreshTokens();
    }

    if (accessToken.value) {
      config.headers.Authorization = `Bearer ${accessToken.value}`;
    }

    return config;
  }

  // --- User Data ---
  async function getUserProxy() {
    await initialize();

    if (currentUserProxy.value) return currentUserProxy.value;
    if (!isAuthenticated.value) throw new Error('Cannot call this while unauthenticated.');

    const { execute: fetchMe, data: userProxy } = proxyState.fetchMe;
    await fetchMe();
    if (!userProxy.value) throw new Error('Abnormality: Logged in UserProxy not found.');

    currentUserProxy.value = userProxy.value;
    return currentUserProxy.value;
  }

  function getUserProxyId() {
    if (!accessToken.value || !isAuthenticated.value)
      throw new Error('User not authenticated or access token is missing/expired');

    const decodedPayload = decodeJWT<AccessTokenClaims>(accessToken.value);
    return decodedPayload.uid;
  }

  // --- Modal Functions ---
  function setModalMode(newModalMode: 'signup' | 'login') {
    modalMode.value = newModalMode;
  }

  function setModalOpen(newModalState: boolean) {
    isModalOpen.value = newModalState;
  }

  function setUnauthModalOpen(newModelState: boolean) {
    isUnauthModalOpen.value = newModelState;
  }

  // --- State Management ---
  async function initialize() {
    if (initPromise) return initPromise;

    loadTokens();

    initPromise = (async () => {
      try {
        await fetchMainNetwork();
        if (!mainNetwork.value) throw new Error('MAIN NETWORK NOT FOUND');
        isInitialized.value = true;
      } catch (e) {
        console.error(e);
        throw e;
      }
    })();

    return initPromise;
  }

  return {
    // State
    accessToken,
    isModalOpen,
    isUnauthModalOpen,
    claimChecker,
    modalMode,
    loading,
    error,

    // Data
    currentUserProxy,
    getUserProxyId,
    getUserProxy,

    // Computed
    isAuthenticated,
    isSuperAdmin,
    canI,

    // Actions
    login,
    signUp,
    networkLogin,
    networkSignUp,
    logout,
    loadTokens,
    clearTokens,
    refreshTokens,
    applyHeaders,
    initialize,

    // Modal Functions
    setModalOpen,
    setModalMode,
    setUnauthModalOpen,
  };
});
