import { create } from 'zustand';
import { persist, createJSONStorage, type StateStorage } from 'zustand/middleware';
import type {
  AIIntegrationState, AIIntegrationAction, AIProvider, ProviderConfig,
} from '../types/aiIntegration.types';
import { providerRegistry, ALL_PROVIDER_IDS } from '../services/providerRegistry';
import { encryptSecret, decryptSecret } from '../utils/secretCrypto';

function buildDefaultProviders(): Record<AIProvider, ProviderConfig> {
  const result = {} as Record<AIProvider, ProviderConfig>;
  const enabledByDefault = new Set<AIProvider>(['openrouter', 'gemini', 'qwen']);
  for (const pid of ALL_PROVIDER_IDS) {
    const reg = providerRegistry[pid];
    result[pid] = {
      ...reg,
      provider: pid,
      label: reg.label ?? pid,
      auth: { apiKey: '' },
      endpoints: reg.endpoints ?? {},
      capabilities: reg.capabilities ?? {
        chat: false, text_to_image: false, image_to_image: false,
        image_edit: false, prompt_enhance: false, inspire: false,
      },
      models: reg.models ?? [],
      settings: {
        enabled: enabledByDefault.has(pid),
        preferredModelByFeature: {},
        fallbackPriorityByFeature: {},
        status: 'not_configured',
      },
    };
  }
  return result;
}

// ─── Default state ────────────────────────────────────────────────────
export const defaultAIIntegrationState: AIIntegrationState = {
  activeBotProvider: 'gemini',
  studioControlMode: 'half_manual',
  globalDefaults: {
    generationFallback: ['openrouter', 'gemini', 'openai'],
    editingFallback: ['openrouter', 'gemini', 'qwen'],
    chatDefault: 'gemini',
  },
  advancedSettings: {
    maxFallbackAttempts: 3,
    streamChatResponses: false,
    imageUploadStrategy: 'base64',
    debugMode: false,
  },
  providers: buildDefaultProviders(),
};

// ─── Reducer ──────────────────────────────────────────────────────────
function reducer(state: AIIntegrationState, action: AIIntegrationAction): AIIntegrationState {
  switch (action.type) {
    case 'SET_PROVIDER_ENABLED':
      return {
        ...state,
        providers: {
          ...state.providers,
          [action.provider]: {
            ...state.providers[action.provider],
            settings: { ...state.providers[action.provider].settings, enabled: action.enabled },
          },
        },
      };
    case 'SET_PROVIDER_AUTH':
      return {
        ...state,
        providers: {
          ...state.providers,
          [action.provider]: {
            ...state.providers[action.provider],
            auth: { ...state.providers[action.provider].auth, ...action.auth },
          },
        },
      };
    case 'SET_PROVIDER_ENDPOINTS':
      return {
        ...state,
        providers: {
          ...state.providers,
          [action.provider]: {
            ...state.providers[action.provider],
            endpoints: { ...state.providers[action.provider].endpoints, ...action.endpoints },
          },
        },
      };
    case 'SET_PROVIDER_MODEL':
      return {
        ...state,
        providers: {
          ...state.providers,
          [action.provider]: {
            ...state.providers[action.provider],
            settings: {
              ...state.providers[action.provider].settings,
              preferredModelByFeature: {
                ...state.providers[action.provider].settings.preferredModelByFeature,
                [action.feature]: action.modelId,
              },
            },
          },
        },
      };
    case 'SET_PROVIDER_MODELS':
      return {
        ...state,
        providers: {
          ...state.providers,
          [action.provider]: {
            ...state.providers[action.provider],
            models: action.models,
          },
        },
      };
    case 'SET_GLOBAL_FALLBACK':
      return {
        ...state,
        globalDefaults: { ...state.globalDefaults, [action.key]: action.chain },
      };
    case 'SET_PROVIDER_STATUS':
      return {
        ...state,
        providers: {
          ...state.providers,
          [action.provider]: {
            ...state.providers[action.provider],
            settings: {
              ...state.providers[action.provider].settings,
              status: action.status,
              ...(action.error !== undefined ? { lastError: action.error } : {}),
              ...(action.status === 'connected' ? { lastTestedAt: new Date().toISOString(), lastError: undefined } : {}),
            },
          },
        },
      };
    case 'SET_ACTIVE_BOT_PROVIDER':
      return {
        ...state,
        activeBotProvider: action.provider,
        globalDefaults: { ...state.globalDefaults, chatDefault: action.provider },
      };
    case 'SET_ADVANCED':
      return {
        ...state,
        advancedSettings: { ...state.advancedSettings, ...action.settings },
      };
    case 'SET_STUDIO_CONTROL_MODE':
      return { ...state, studioControlMode: action.mode };

    case 'HYDRATE_SETTINGS':
      return action.payload;
    default:
      return state;
  }
}

// ─── Zustand store ────────────────────────────────────────────────────
interface AIIntegrationStore {
  state: AIIntegrationState;
  dispatch: (action: AIIntegrationAction) => void;
  reset: () => void;
}

// ─── Encrypted Zustand storage for BYOK API keys ─────────────────────
async function transformProviderKeys(
  rawJson: string,
  fn: (val: string) => Promise<string>
): Promise<string> {
  try {
    const parsed = JSON.parse(rawJson) as { state?: { state?: AIIntegrationState } };
    const providers = parsed?.state?.state?.providers;
    if (providers && typeof providers === 'object') {
      await Promise.all(
        Object.values(providers).map(async (cfg) => {
          if (cfg?.auth?.apiKey) {
            cfg.auth.apiKey = await fn(cfg.auth.apiKey);
          }
          if (cfg?.auth?.secretKey) {
            cfg.auth.secretKey = await fn(cfg.auth.secretKey);
          }
        })
      );
    }
    return JSON.stringify(parsed);
  } catch {
    return rawJson;
  }
}

const encryptedStateStorage: StateStorage = {
  getItem: async (name) => {
    const raw = localStorage.getItem(name);
    if (!raw) return null;
    return transformProviderKeys(raw, decryptSecret);
  },
  setItem: async (name, value) => {
    const encrypted = await transformProviderKeys(value, encryptSecret);
    localStorage.setItem(name, encrypted);
  },
  removeItem: (name) => {
    localStorage.removeItem(name);
  },
};

export const useAIIntegrationStore = create<AIIntegrationStore>()(
  persist(
    (set) => ({
      state: defaultAIIntegrationState,
      dispatch: (action) =>
        set((store) => ({ state: reducer(store.state, action) })),
      reset: () =>
        set(() => ({ state: defaultAIIntegrationState })),
    }),
    {
      name: 'avni-ai-integrations-v2',
      storage: createJSONStorage(() => encryptedStateStorage),
      partialize: (s) => ({ state: s.state }),
      merge: (persistedState, currentState) => {
        const persisted = (persistedState as { state?: Partial<AIIntegrationState> } | undefined)?.state;
        if (!persisted) return currentState;
        const mergedProviders = { ...currentState.state.providers };
        if (persisted.providers) {
          for (const pid of ALL_PROVIDER_IDS) {
            if (persisted.providers[pid]) {
              const def = currentState.state.providers[pid];
              const saved = persisted.providers[pid];
              const modelMap = new Map(def.models.map(m => [m.id, m]));
              for (const sm of saved.models ?? []) {
                const preset = modelMap.get(sm.id);
                if (!preset) {
                  modelMap.set(sm.id, sm);
                } else if (sm.price && !preset.price) {
                  modelMap.set(sm.id, { ...preset, price: sm.price });
                }
              }
              mergedProviders[pid] = {
                ...def,
                ...saved,
                endpoints: { ...def.endpoints, ...saved.endpoints },
                capabilities: { ...def.capabilities, ...saved.capabilities },
                models: Array.from(modelMap.values()),
                settings: { ...def.settings, ...saved.settings },
              };
            }
          }
        }
        return {
          ...currentState,
          state: {
            ...currentState.state,
            ...persisted,
            providers: mergedProviders,
          },
        };
      },
    }
  )
);

// ─── Helper: get store state outside React (for api.ts) ───────────────
export function getAIIntegrationState(): AIIntegrationState {
  return useAIIntegrationStore.getState().state;
}
