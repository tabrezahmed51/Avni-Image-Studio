/**
 * providerClientFactory.ts
 * Builds real, working API clients for each external provider.
 * All requests go directly from the browser to the external API.
 */

import type {
  AIProvider, AIFeature, ProviderConfig, ProviderClient,
  AIRouteRequest, AIRouteResponse, ModelOption,
} from '../types/aiIntegration.types';

const DEBUG_PREFIX = '[ProviderClient]';

function log(provider: string, ...args: unknown[]) {
  console.log(`${DEBUG_PREFIX} [${provider}]`, ...args);
}

// ─── Base URL Allowlist Validation ─────────────────────────────────────
const ALLOWED_BASE_URLS: Record<AIProvider, string[]> = {
  gemini: ['https://generativelanguage.googleapis.com'],
  openrouter: ['https://openrouter.ai/api/v1'],
  openai: ['https://api.openai.com/v1'],
  grok: ['https://api.x.ai/v1'],
  qwen: ['https://dashscope.aliyuncs.com/api/v1'],
  huggingface: ['https://api.huggingface.co/v1', 'https://api-inference.huggingface.co'],
  comfyui: [], // User-provided local/cloud, will validate
  nvidia: ['https://integrate.api.nvidia.com/v1', 'https://build.nvidia.com'],
  cheaperinference: ['https://api.cheaperinference.com/v1'],
  anthropic: ['https://api.anthropic.com/v1', 'https://api.claude.ai/v1'],
  mistral: ['https://api.mistral.ai/v1'],
  deepseek: ['https://api.deepseek.com/v1'],
  gpt4all: ['https://api.gpt4all.ai/v1'],
  stability: ['https://api.stability.ai/v1'],
  suno: ['https://api.suno.com/v1'],
  ollama: ['https://api.ollama.com/v1'],
};

function validateBaseUrl(provider: AIProvider, url: string): boolean {
  const allowed = ALLOWED_BASE_URLS[provider] || [];
  if (allowed.length === 0) {
    // For user-provided endpoints, enforce HTTPS and basic URL validity
    try {
      const parsed = new URL(url);
      return parsed.protocol === 'https:' ||
             (parsed.protocol === 'http:' && parsed.hostname === 'localhost');
    } catch {
      return false;
    }
  }
  return allowed.some(a => url.startsWith(a));
}

function getSafeBaseUrl(provider: AIProvider, config: ProviderConfig): string {
  const configured = config.endpoints.baseUrl;
  const defaults: Record<AIProvider, string> = {
    gemini: 'https://generativelanguage.googleapis.com',
    openrouter: 'https://openrouter.ai/api/v1',
    openai: 'https://api.openai.com/v1',
    grok: 'https://api.x.ai/v1',
    qwen: 'https://dashscope.aliyuncs.com/api/v1',
    huggingface: 'https://api.huggingface.co/v1',
    comfyui: '',
    nvidia: 'https://integrate.api.nvidia.com/v1',
    cheaperinference: 'https://api.cheaperinference.com/v1',
    anthropic: 'https://api.anthropic.com/v1',
    mistral: 'https://api.mistral.ai/v1',
    deepseek: 'https://api.deepseek.com/v1',
    gpt4all: 'https://api.gpt4all.ai/v1',
    stability: 'https://api.stability.ai/v1',
    suno: 'https://api.suno.com/v1',
    ollama: 'https://api.ollama.com/v1',
  };
  
  if (configured && validateBaseUrl(provider, configured)) {
    return configured;
  }
  if (configured && !validateBaseUrl(provider, configured)) {
    console.warn(`[ProviderClient] [${provider}] Blocked untrusted baseUrl: ${configured}. Using default.`);
  }
  return defaults[provider] || '';
}

// ─── Gemini Client ────────────────────────────────────────────────────
function createGeminiClient(config: ProviderConfig): ProviderClient {
  const apiKey = config.auth.apiKey || import.meta.env.VITE_GEMINI_API_KEY || '';
  const base = 'https://generativelanguage.googleapis.com';

  return {
    async testConnection() {
      if (!apiKey) return { ok: false, error: 'API key is required. Get yours at https://aistudio.google.com/apikey' };
      if (!apiKey.startsWith('AIza')) {
        return { ok: false, error: 'Invalid Gemini key format — should start with "AIza"' };
      }
      // Gemini uses ?key= query param NOT Bearer header
      const url = `${base}/v1beta/models?key=${apiKey}`;
      log('gemini', 'Testing connection:', url.replace(apiKey, 'AIza***'));
      try {
        const res = await fetch(url, {
          signal: AbortSignal.timeout(10000),
        });
        const body = await res.json().catch(() => ({}));
        log('gemini', 'Test response status:', res.status, JSON.stringify(body).slice(0, 200));
        if (res.status === 400 && body?.error?.message?.includes('API_KEY_INVALID')) {
          return { ok: false, error: 'API key is invalid — check it in Google AI Studio' };
        }
        if (res.status === 401 || res.status === 403) {
          return { ok: false, error: `Auth failed (${res.status}) — verify key permissions` };
        }
        if (res.status === 429) return { ok: false, error: 'Rate limited (429) — try again later' };
        if (res.ok) return { ok: true };
        return { ok: false, error: body?.error?.message ?? `HTTP ${res.status}` };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unknown error';
        if (msg.includes('abort') || msg.includes('timeout')) return { ok: false, error: 'Connection timed out' };
        return { ok: false, error: msg };
      }
    },

    async chat(req: AIRouteRequest): Promise<AIRouteResponse> {
      const model = config.settings.preferredModelByFeature['chat'] ?? 'gemini-3-flash-preview';
      const url = `${base}/v1beta/models/${model}:generateContent?key=${apiKey}`;
      log('gemini', 'Chat request to model:', model);
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: req.prompt }] }],
        }),
        signal: AbortSignal.timeout(30000),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(`Gemini chat error: ${err?.error?.message ?? res.status}`);
      }
      const data = await res.json();
      const text = data.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
      return { provider: 'gemini', model, output: text, text, usedFallback: false };
    },

    async generateTextToImage(req: AIRouteRequest): Promise<AIRouteResponse> {
      const model = config.settings.preferredModelByFeature['text_to_image'] ?? 'gemini-2.5-flash-image';
      const fullPrompt = req.stylePreset ? `${req.prompt}, ${req.stylePreset}` : (req.prompt ?? '');
      const url = `${base}/v1beta/models/${model}:generateContent?key=${apiKey}`;
      log('gemini', 'T2I request model:', model, 'prompt:', fullPrompt.slice(0, 80));

      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: `Generate a high-quality image: ${fullPrompt}` }] }],
          generationConfig: { responseModalities: ['TEXT', 'IMAGE'] },
        }),
        signal: AbortSignal.timeout(60000),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(`Gemini T2I error: ${err?.error?.message ?? res.status}`);
      }
      const data = await res.json();
      const parts = data.candidates?.[0]?.content?.parts ?? [];
      const imagePart = parts.find((p: { inlineData?: { mimeType: string; data: string } }) => p.inlineData);
      if (!imagePart) throw new Error('Gemini returned no image');
      const imageUrl = `data:${imagePart.inlineData.mimeType};base64,${imagePart.inlineData.data}`;
      return { provider: 'gemini', model, output: imageUrl, imageUrl, usedFallback: false };
    },

    async generateImageEdit(req: AIRouteRequest): Promise<AIRouteResponse> {
      const model = config.settings.preferredModelByFeature['image_edit'] ?? 'gemini-2.5-flash-image';
      const url = `${base}/v1beta/models/${model}:generateContent?key=${apiKey}`;
      const imageData = req.image as string;
      const mimeType = imageData.match(/data:(image\/\w+);/)?.[1] ?? 'image/png';
      const base64 = imageData.replace(/^data:image\/\w+;base64,/, '');
      log('gemini', 'ImageEdit request model:', model);

      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{
            parts: [
              { inlineData: { mimeType, data: base64 } },
              { text: `Edit this image: ${req.prompt}. Preserve the composition.` },
            ],
          }],
          generationConfig: { responseModalities: ['TEXT', 'IMAGE'] },
        }),
        signal: AbortSignal.timeout(60000),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(`Gemini image edit error: ${err?.error?.message ?? res.status}`);
      }
      const data = await res.json();
      const parts = data.candidates?.[0]?.content?.parts ?? [];
      const imagePart = parts.find((p: { inlineData?: { mimeType: string; data: string } }) => p.inlineData);
      if (!imagePart) throw new Error('Gemini returned no edited image');
      const imageUrl = `data:${imagePart.inlineData.mimeType};base64,${imagePart.inlineData.data}`;
      return { provider: 'gemini', model, output: imageUrl, imageUrl, usedFallback: false };
    },
  };
}

// ─── OpenRouter Client ────────────────────────────────────────────────
async function handleOpenRouterError(res: Response, prefix: string): Promise<never> {
  const status = res.status;
  let message = '';
  try {
    const errJson = await res.json();
    message = errJson?.error?.message || errJson?.message || '';
  } catch {
    // Ignore JSON parsing failure
  }

  if (status === 401) {
    throw new Error(`${prefix}: Invalid OpenRouter API Key (401).`);
  }
  if (status === 402) {
    throw new Error(`${prefix}: Insufficient OpenRouter credits or balance (402).`);
  }
  if (status === 403) {
    throw new Error(`${prefix}: Request forbidden or flagged by content moderation filters (403).`);
  }
  if (status === 429) {
    throw new Error(`${prefix}: OpenRouter rate limit reached (429). Please wait and try again.`);
  }

  const detail = message ? ` - ${message}` : '';
  throw new Error(`${prefix} failed (HTTP ${status})${detail}`);
}

function createOpenRouterClient(config: ProviderConfig): ProviderClient {
  const apiKey = config.auth.apiKey ?? '';
  const base = getSafeBaseUrl('openrouter', config);

  const headers = () => ({
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${apiKey}`,
    'HTTP-Referer': window.location.origin,
    'X-Title': 'Avni Image Studio',
  });

  return {
    async testConnection() {
      if (!apiKey) return { ok: false, error: 'API key required. Get one at https://openrouter.ai/keys' };
      if (!apiKey.startsWith('sk-or-')) {
        return { ok: false, error: 'OpenRouter keys should start with "sk-or-"' };
      }
      log('openrouter', 'Testing connection...');
      try {
        const res = await fetch(`${base}/models`, {
          headers: headers(),
          signal: AbortSignal.timeout(10000),
        });
        if (res.status === 401) return { ok: false, error: 'Invalid API key (401)' };
        if (res.status === 403) return { ok: false, error: 'Forbidden — check key permissions (403)' };
        if (res.ok) { log('openrouter', 'Connected ✓'); return { ok: true }; }
        return { ok: false, error: `HTTP ${res.status}` };
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : 'Connection failed' };
      }
    },

    async listModels(): Promise<ModelOption[]> {
      if (!apiKey) return config.models ?? [];
      try {
        const res = await fetch(`${base}/models`, {
          headers: headers(),
          signal: AbortSignal.timeout(12000),
        });
        if (!res.ok) return config.models ?? [];
        const json = await res.json();
        const rows = Array.isArray(json?.data) ? json.data : [];
        if (!rows.length) return config.models ?? [];

        const mapped: ModelOption[] = rows.map((m: {
          id: string;
          name?: string;
          architecture?: { input_modalities?: string[]; output_modalities?: string[] };
          pricing?: { prompt?: string; image?: string };
        }) => {
          const outMods = m.architecture?.output_modalities ?? [];
          const inMods = m.architecture?.input_modalities ?? [];
          const isImageOut = outMods.includes('image') || /image|flux|dall-e|sdxl|imagen/i.test(m.id);
          const isImageIn = inMods.includes('image');
          const features: AIFeature[] = isImageOut
            ? (isImageIn ? ['text_to_image', 'image_edit', 'image_to_image'] : ['text_to_image'])
            : ['chat', 'prompt_enhance', 'inspire'];

          let priceLabel: string | undefined;
          const imgPrice = Number(m.pricing?.image ?? 0);
          const promptPerTok = Number(m.pricing?.prompt ?? 0);
          if (imgPrice > 0) {
            priceLabel = `$${imgPrice.toFixed(3)} / img`;
          } else if (promptPerTok === 0 && m.pricing?.prompt !== undefined) {
            priceLabel = 'Free';
          } else if (promptPerTok > 0) {
            priceLabel = `$${(promptPerTok * 1_000_000).toFixed(2)} / 1M tok`;
          }

          return {
            id: m.id,
            label: m.name || m.id,
            feature: features,
            price: priceLabel,
            supportsImageInput: isImageIn,
            supportsImageOutput: isImageOut,
            supportsStreaming: !isImageOut,
          };
        });

        // Merge with curated defaults so default flags remain intact
        const byId = new Map<string, ModelOption>();
        for (const preset of config.models ?? []) byId.set(preset.id, preset);
        for (const live of mapped) {
          const existing = byId.get(live.id);
          byId.set(live.id, existing ? { ...live, isDefault: existing.isDefault, feature: Array.from(new Set([...existing.feature, ...live.feature])) } : live);
        }
        return Array.from(byId.values());
      } catch {
        return config.models ?? [];
      }
    },

    async chat(req: AIRouteRequest): Promise<AIRouteResponse> {
      const preferred = config.settings.preferredModelByFeature['chat'] ?? 'google/gemini-3-flash-preview';
      const compatible = (config.models ?? [])
        .filter(m => m.feature.includes('chat'))
        .map(m => m.id);
      const fallbackModels = Array.from(new Set([preferred, ...compatible])).slice(0, 2);

      log('openrouter', 'Chat fallback models:', fallbackModels);
      try {
        const res = await fetch(`${base}/chat/completions`, {
          method: 'POST',
          headers: headers(),
          body: JSON.stringify({
            models: fallbackModels,
            messages: [{ role: 'user', content: req.prompt }],
            provider: { allow_fallbacks: true, require_parameters: true },
          }),
          signal: AbortSignal.timeout(40000),
        });
        if (!res.ok) {
          await handleOpenRouterError(res, 'OpenRouter chat');
        }
        const data = await res.json();
        const text = data.choices?.[0]?.message?.content ?? '';
        const actualModel = data.model || preferred;
        const usedFallback = actualModel !== preferred;
        return { provider: 'openrouter', model: actualModel, output: text, text, usedFallback };
      } catch (err) {
        if (err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError')) {
          throw new Error('OpenRouter chat request timed out (40s limit exceeded).', { cause: err });
        }
        throw err;
      }
    },

    async generateTextToImage(req: AIRouteRequest): Promise<AIRouteResponse> {
      const preferred = config.settings.preferredModelByFeature['text_to_image'] ?? 'google/gemini-2.5-flash-image';
      const compatible = (config.models ?? [])
        .filter(m => m.feature.includes('text_to_image'))
        .map(m => m.id);
      const fallbackModels = Array.from(new Set([preferred, ...compatible])).slice(0, 2);

      const fullPrompt = req.stylePreset ? `${req.prompt}, ${req.stylePreset}` : (req.prompt ?? '');
      log('openrouter', 'T2I fallback models:', fallbackModels, 'prompt:', fullPrompt.slice(0, 80));
      try {
        const res = await fetch(`${base}/chat/completions`, {
          method: 'POST',
          headers: headers(),
          body: JSON.stringify({
            models: fallbackModels,
            messages: [{ role: 'user', content: [{ type: 'text', text: `Generate a stunning image: ${fullPrompt}` }] }],
            modalities: ['image', 'text'],
            image_config: { aspect_ratio: req.aspectRatio ?? '1:1', image_size: '1K' },
            provider: { allow_fallbacks: true, require_parameters: true },
          }),
          signal: AbortSignal.timeout(40000),
        });
        if (!res.ok) {
          await handleOpenRouterError(res, 'OpenRouter T2I');
        }
        const data = await res.json();
        const imageUrl = data.choices?.[0]?.message?.images?.[0]?.image_url?.url;
        if (!imageUrl) throw new Error('OpenRouter returned no image');
        const actualModel = data.model || preferred;
        const usedFallback = actualModel !== preferred;
        return { provider: 'openrouter', model: actualModel, output: imageUrl, imageUrl, usedFallback };
      } catch (err) {
        if (err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError')) {
          throw new Error('OpenRouter T2I request timed out (40s limit exceeded).', { cause: err });
        }
        throw err;
      }
    },

    async generateImageEdit(req: AIRouteRequest): Promise<AIRouteResponse> {
      const preferred = config.settings.preferredModelByFeature['image_edit'] ?? 'google/gemini-2.5-flash-image';
      const compatible = (config.models ?? [])
        .filter(m => m.feature.includes('image_edit'))
        .map(m => m.id);
      const fallbackModels = Array.from(new Set([preferred, ...compatible])).slice(0, 2);

      log('openrouter', 'ImageEdit fallback models:', fallbackModels);
      const contentParts: object[] = [];
      if (req.image) contentParts.push({ type: 'image_url', image_url: { url: req.image } });
      contentParts.push({ type: 'text', text: `Edit this image: ${req.prompt}` });
      try {
        const res = await fetch(`${base}/chat/completions`, {
          method: 'POST',
          headers: headers(),
          body: JSON.stringify({
            models: fallbackModels,
            messages: [{ role: 'user', content: contentParts }],
            modalities: ['image', 'text'],
            image_config: { aspect_ratio: '1:1', image_size: '1K' },
            provider: { allow_fallbacks: true, require_parameters: true },
          }),
          signal: AbortSignal.timeout(40000),
        });
        if (!res.ok) {
          await handleOpenRouterError(res, 'OpenRouter image edit');
        }
        const data = await res.json();
        const imageUrl = data.choices?.[0]?.message?.images?.[0]?.image_url?.url;
        if (!imageUrl) throw new Error('OpenRouter returned no edited image');
        const actualModel = data.model || preferred;
        const usedFallback = actualModel !== preferred;
        return { provider: 'openrouter', model: actualModel, output: imageUrl, imageUrl, usedFallback };
      } catch (err) {
        if (err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError')) {
          throw new Error('OpenRouter image edit request timed out (40s limit exceeded).', { cause: err });
        }
        throw err;
      }
    },
  };
}

// ─── OpenAI Client ────────────────────────────────────────────────────
function createOpenAIClient(config: ProviderConfig): ProviderClient {
  const apiKey = config.auth.apiKey ?? '';
  const base = getSafeBaseUrl('openai', config);
  const headers = () => ({
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${apiKey}`,
    ...(config.auth.organizationId ? { 'OpenAI-Organization': config.auth.organizationId } : {}),
  });

  return {
    async testConnection() {
      if (!apiKey) return { ok: false, error: 'API key required. Get one at https://platform.openai.com/api-keys' };
      if (!apiKey.startsWith('sk-')) return { ok: false, error: 'OpenAI keys should start with "sk-"' };
      log('openai', 'Testing connection...');
      try {
        const res = await fetch(`${base}/models`, { headers: headers(), signal: AbortSignal.timeout(10000) });
        if (res.status === 401) return { ok: false, error: 'Invalid API key (401)' };
        if (res.status === 429) return { ok: false, error: 'Rate limited (429)' };
        if (res.ok) return { ok: true };
        return { ok: false, error: `HTTP ${res.status}` };
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : 'Connection failed' };
      }
    },

    async listModels(): Promise<ModelOption[]> {
      if (!apiKey) return config.models ?? [];
      try {
        const res = await fetch(`${base}/models`, {
          headers: headers(),
          signal: AbortSignal.timeout(12000),
        });
        if (!res.ok) return config.models ?? [];
        const json = await res.json();
        const rows = Array.isArray(json?.data) ? json.data : [];
        if (!rows.length) return config.models ?? [];

        const mapped: ModelOption[] = rows.map((m: {
          id: string;
          name?: string;
          architecture?: { input_modalities?: string[]; output_modalities?: string[] };
          pricing?: { prompt?: string; image?: string };
        }) => {
          const outMods = m.architecture?.output_modalities ?? [];
          const inMods = m.architecture?.input_modalities ?? [];
          const isImageOut = outMods.includes('image') || /image|flux|dall-e|sdxl|imagen/i.test(m.id);
          const isImageIn = inMods.includes('image');
          const features: AIFeature[] = isImageOut
            ? (isImageIn ? ['text_to_image', 'image_edit', 'image_to_image'] : ['text_to_image'])
            : ['chat', 'prompt_enhance', 'inspire'];

          let priceLabel: string | undefined;
          const imgPrice = Number(m.pricing?.image ?? 0);
          const promptPerTok = Number(m.pricing?.prompt ?? 0);
          if (imgPrice > 0) {
            priceLabel = `$${imgPrice.toFixed(3)} / img`;
          } else if (promptPerTok === 0 && m.pricing?.prompt !== undefined) {
            priceLabel = 'Free';
          } else if (promptPerTok > 0) {
            priceLabel = `$${(promptPerTok * 1_000_000).toFixed(2)} / 1M tok`;
          }

          return {
            id: m.id,
            label: m.name || m.id,
            feature: features,
            price: priceLabel,
            supportsImageInput: isImageIn,
            supportsImageOutput: isImageOut,
            supportsStreaming: !isImageOut,
          };
        });

        // Merge with curated defaults so default flags remain intact
        const byId = new Map<string, ModelOption>();
        for (const preset of config.models ?? []) byId.set(preset.id, preset);
        for (const live of mapped) {
          const existing = byId.get(live.id);
          byId.set(live.id, existing ? { ...live, isDefault: existing.isDefault, feature: Array.from(new Set([...existing.feature, ...live.feature])) } : live);
        }
        return Array.from(byId.values());
      } catch {
        return config.models ?? [];
      }
    },

    async chat(req: AIRouteRequest): Promise<AIRouteResponse> {
      const model = config.settings.preferredModelByFeature['chat'] ?? 'gpt-4o-mini';
      const res = await fetch(`${base}/chat/completions`, {
        method: 'POST', headers: headers(),
        body: JSON.stringify({ model, messages: [{ role: 'user', content: req.prompt }] }),
        signal: AbortSignal.timeout(30000),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(`OpenAI chat error: ${err?.error?.message ?? res.status}`);
      }
      const data = await res.json();
      const text = data.choices?.[0]?.message?.content ?? '';
      return { provider: 'openai', model, output: text, text, usedFallback: false };
    },

    async generateTextToImage(req: AIRouteRequest): Promise<AIRouteResponse> {
      const model = config.settings.preferredModelByFeature['text_to_image'] ?? 'dall-e-3';
      const fullPrompt = req.stylePreset ? `${req.prompt}, ${req.stylePreset}` : (req.prompt ?? '');
      log('openai', 'T2I model:', model);
      const [w, h] = (() => {
        const ar = req.aspectRatio ?? '1:1';
        if (ar === '16:9') return [1792, 1024];
        if (ar === '9:16') return [1024, 1792];
        return [1024, 1024];
      })();
      const res = await fetch(`${base}/images/generations`, {
        method: 'POST', headers: headers(),
        body: JSON.stringify({ model, prompt: fullPrompt, n: 1, size: `${w}x${h}`, response_format: 'url' }),
        signal: AbortSignal.timeout(60000),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(`OpenAI DALL·E error: ${err?.error?.message ?? res.status}`);
      }
      const data = await res.json();
      const imageUrl = data.data?.[0]?.url;
      if (!imageUrl) throw new Error('OpenAI returned no image');
      return { provider: 'openai', model, output: imageUrl, imageUrl, usedFallback: false };
    },
  };
}

// ─── Grok Client ──────────────────────────────────────────────────────
function createGrokClient(config: ProviderConfig): ProviderClient {
  const apiKey = config.auth.apiKey ?? '';
  const base = getSafeBaseUrl('grok', config);
  const headers = () => ({ 'Content-Type': 'application/json', 'Authorization': `Bearer ${apiKey}` });

  return {
    async testConnection() {
      if (!apiKey) return { ok: false, error: 'API key required. Get one at https://console.x.ai' };
      log('grok', 'Testing connection...');
      try {
        const res = await fetch(`${base}/models`, { headers: headers(), signal: AbortSignal.timeout(10000) });
        if (res.status === 401) return { ok: false, error: 'Invalid API key (401)' };
        if (res.ok) return { ok: true };
        return { ok: false, error: `HTTP ${res.status}` };
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : 'Connection failed' };
      }
    },

    async listModels(): Promise<ModelOption[]> {
      if (!apiKey) return config.models ?? [];
      try {
        const res = await fetch(`${base}/models`, {
          headers: headers(),
          signal: AbortSignal.timeout(12000),
        });
        if (!res.ok) return config.models ?? [];
        const json = await res.json();
        const rows = Array.isArray(json?.data) ? json.data : [];
        if (!rows.length) return config.models ?? [];

        const mapped: ModelOption[] = rows.map((m: {
          id: string;
          name?: string;
          architecture?: { input_modalities?: string[]; output_modalities?: string[] };
          pricing?: { prompt?: string; image?: string };
        }) => {
          const outMods = m.architecture?.output_modalities ?? [];
          const inMods = m.architecture?.input_modalities ?? [];
          const isImageOut = outMods.includes('image') || /image|flux|dall-e|sdxl|imagen/i.test(m.id);
          const isImageIn = inMods.includes('image');
          const features: AIFeature[] = isImageOut
            ? (isImageIn ? ['text_to_image', 'image_edit', 'image_to_image'] : ['text_to_image'])
            : ['chat', 'prompt_enhance', 'inspire'];

          let priceLabel: string | undefined;
          const imgPrice = Number(m.pricing?.image ?? 0);
          const promptPerTok = Number(m.pricing?.prompt ?? 0);
          if (imgPrice > 0) {
            priceLabel = `$${imgPrice.toFixed(3)} / img`;
          } else if (promptPerTok === 0 && m.pricing?.prompt !== undefined) {
            priceLabel = 'Free';
          } else if (promptPerTok > 0) {
            priceLabel = `$${(promptPerTok * 1_000_000).toFixed(2)} / 1M tok`;
          }

          return {
            id: m.id,
            label: m.name || m.id,
            feature: features,
            price: priceLabel,
            supportsImageInput: isImageIn,
            supportsImageOutput: isImageOut,
            supportsStreaming: !isImageOut,
          };
        });

        // Merge with curated defaults so default flags remain intact
        const byId = new Map<string, ModelOption>();
        for (const preset of config.models ?? []) byId.set(preset.id, preset);
        for (const live of mapped) {
          const existing = byId.get(live.id);
          byId.set(live.id, existing ? { ...live, isDefault: existing.isDefault, feature: Array.from(new Set([...existing.feature, ...live.feature])) } : live);
        }
        return Array.from(byId.values());
      } catch {
        return config.models ?? [];
      }
    },
    async chat(req: AIRouteRequest): Promise<AIRouteResponse> {
      const model = config.settings.preferredModelByFeature['chat'] ?? 'grok-2-1212';
      const res = await fetch(`${base}/chat/completions`, {
        method: 'POST', headers: headers(),
        body: JSON.stringify({ model, messages: [{ role: 'user', content: req.prompt }] }),
        signal: AbortSignal.timeout(30000),
      });
      if (!res.ok) { const e = await res.json().catch(() => ({})); throw new Error(`Grok: ${e?.error?.message ?? res.status}`); }
      const data = await res.json();
      return { provider: 'grok', model, output: data.choices?.[0]?.message?.content ?? '', text: data.choices?.[0]?.message?.content ?? '', usedFallback: false };
    },
  };
}

// ─── Qwen Client ──────────────────────────────────────────────────────
function createQwenClient(config: ProviderConfig): ProviderClient {
  const apiKey = config.auth.apiKey ?? '';
  const base = getSafeBaseUrl('qwen', config);
  const headers = () => ({ 'Content-Type': 'application/json', 'Authorization': `Bearer ${apiKey}` });

  return {
    async testConnection() {
      if (!apiKey) return { ok: false, error: 'API key required. Get one at https://dashscope.aliyuncs.com' };
      // Qwen doesn't have an open /models endpoint — try a lightweight chat
      log('qwen', 'Testing connection via lightweight request...');
      try {
        const res = await fetch(`${base}/services/aigc/text-generation/generation`, {
          method: 'POST',
          headers: headers(),
          body: JSON.stringify({
            model: 'qwen-turbo',
            input: { messages: [{ role: 'user', content: 'hi' }] },
            parameters: { max_tokens: 1 },
          }),
          signal: AbortSignal.timeout(10000),
        });
        if (res.status === 401) return { ok: false, error: 'Invalid API key (401)' };
        if (res.status === 403) return { ok: false, error: 'Forbidden (403) — check key permissions' };
        if (res.ok || res.status === 400) return { ok: true }; // 400 can mean valid key but bad model
        return { ok: false, error: `HTTP ${res.status}` };
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : 'Connection failed' };
      }
    },

    async listModels(): Promise<ModelOption[]> {
      if (!apiKey) return config.models ?? [];
      try {
        const res = await fetch(`${base}/models`, {
          headers: headers(),
          signal: AbortSignal.timeout(12000),
        });
        if (!res.ok) return config.models ?? [];
        const json = await res.json();
        const rows = Array.isArray(json?.data) ? json.data : [];
        if (!rows.length) return config.models ?? [];

        const mapped: ModelOption[] = rows.map((m: {
          id: string;
          name?: string;
          architecture?: { input_modalities?: string[]; output_modalities?: string[] };
          pricing?: { prompt?: string; image?: string };
        }) => {
          const outMods = m.architecture?.output_modalities ?? [];
          const inMods = m.architecture?.input_modalities ?? [];
          const isImageOut = outMods.includes('image') || /image|flux|dall-e|sdxl|imagen/i.test(m.id);
          const isImageIn = inMods.includes('image');
          const features: AIFeature[] = isImageOut
            ? (isImageIn ? ['text_to_image', 'image_edit', 'image_to_image'] : ['text_to_image'])
            : ['chat', 'prompt_enhance', 'inspire'];

          let priceLabel: string | undefined;
          const imgPrice = Number(m.pricing?.image ?? 0);
          const promptPerTok = Number(m.pricing?.prompt ?? 0);
          if (imgPrice > 0) {
            priceLabel = `$${imgPrice.toFixed(3)} / img`;
          } else if (promptPerTok === 0 && m.pricing?.prompt !== undefined) {
            priceLabel = 'Free';
          } else if (promptPerTok > 0) {
            priceLabel = `$${(promptPerTok * 1_000_000).toFixed(2)} / 1M tok`;
          }

          return {
            id: m.id,
            label: m.name || m.id,
            feature: features,
            price: priceLabel,
            supportsImageInput: isImageIn,
            supportsImageOutput: isImageOut,
            supportsStreaming: !isImageOut,
          };
        });

        // Merge with curated defaults so default flags remain intact
        const byId = new Map<string, ModelOption>();
        for (const preset of config.models ?? []) byId.set(preset.id, preset);
        for (const live of mapped) {
          const existing = byId.get(live.id);
          byId.set(live.id, existing ? { ...live, isDefault: existing.isDefault, feature: Array.from(new Set([...existing.feature, ...live.feature])) } : live);
        }
        return Array.from(byId.values());
      } catch {
        return config.models ?? [];
      }
    },
    async chat(req: AIRouteRequest): Promise<AIRouteResponse> {
      const model = config.settings.preferredModelByFeature['chat'] ?? 'qwen-turbo';
      const res = await fetch(`${base}/services/aigc/text-generation/generation`, {
        method: 'POST', headers: headers(),
        body: JSON.stringify({ model, input: { messages: [{ role: 'user', content: req.prompt }] } }),
        signal: AbortSignal.timeout(30000),
      });
      if (!res.ok) { const e = await res.json().catch(() => ({})); throw new Error(`Qwen: ${e?.message ?? res.status}`); }
      const data = await res.json();
      const text = data.output?.text ?? data.output?.choices?.[0]?.message?.content ?? '';
      return { provider: 'qwen', model, output: text, text, usedFallback: false };
    },
  };
}

// ─── Hugging Face Client ──────────────────────────────────────────────
function createHuggingFaceClient(config: ProviderConfig): ProviderClient {
  const apiKey = config.auth.apiKey ?? '';
  const endpoint = getSafeBaseUrl('huggingface', config);

  return {
    async testConnection() {
      if (!apiKey) return { ok: false, error: 'API key required. Get one at https://huggingface.co/settings/tokens' };
      if (!endpoint) return { ok: false, error: 'Inference endpoint URL is required' };
      log('huggingface', 'Testing endpoint:', endpoint);
      try {
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ inputs: 'test' }),
          signal: AbortSignal.timeout(15000),
        });
        if (res.status === 401) return { ok: false, error: 'Invalid HuggingFace token (401)' };
        if (res.status === 403) return { ok: false, error: 'Forbidden — check token permissions (403)' };
        if (res.ok || res.status === 503) return { ok: true }; // 503 means model loading
        return { ok: false, error: `HTTP ${res.status}` };
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : 'Cannot reach endpoint' };
      }
    },
    async generateTextToImage(req: AIRouteRequest): Promise<AIRouteResponse> {
      if (!endpoint) throw new Error('HuggingFace: endpoint URL not configured');
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ inputs: req.prompt }),
        signal: AbortSignal.timeout(90000),
      });
      if (!res.ok) throw new Error(`HuggingFace error: HTTP ${res.status}`);
      const blob = await res.blob();
      const imageUrl = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as string);
        reader.readAsDataURL(blob);
      });
      return { provider: 'huggingface', model: 'custom', output: imageUrl, imageUrl, usedFallback: false };
    },
  };
}

// ─── ComfyUI Client ───────────────────────────────────────────────────
function createComfyUIClient(config: ProviderConfig): ProviderClient {
  const base = getSafeBaseUrl('comfyui', config);

  return {
    async testConnection() {
      if (!base) return { ok: false, error: 'ComfyUI base URL is required (e.g. http://localhost:8188)' };
      const healthPath = config.endpoints.healthPath ?? '/system_stats';
      log('comfyui', 'Testing:', `${base}${healthPath}`);
      try {
        const res = await fetch(`${base}${healthPath}`, { signal: AbortSignal.timeout(5000) });
        if (res.ok) return { ok: true };
        return { ok: false, error: `HTTP ${res.status} — is ComfyUI running at ${base}?` };
      } catch {
        return { ok: false, error: `Cannot reach ComfyUI at ${base} — check URL and that server is running` };
      }
    },
    async generateTextToImage(): Promise<AIRouteResponse> {
      return { provider: 'comfyui', model: 'workflow_t2i', output: null, usedFallback: false };
    },
  };
}

// ─── Generic OpenAI-Compatible Client ─────────────────────────────────
function createOpenAICompatibleClient(provider: AIProvider, config: ProviderConfig): ProviderClient {
  const apiKey = config.auth.apiKey ?? '';
  const base = getSafeBaseUrl(provider, config);

  const authHeaders = () => ({
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${apiKey}`,
  });

  return {
    async testConnection() {
      if (!apiKey) return { ok: false, error: `API key is required for ${config.label}` };
      if (!base) return { ok: false, error: `Base URL is required for ${config.label}` };
      try {
        const res = await fetch(`${base}/models`, {
          headers: authHeaders(),
          signal: AbortSignal.timeout(10000),
        });
        if (res.status === 401) return { ok: false, error: 'Invalid API key (401)' };
        if (res.status === 403) return { ok: false, error: 'Forbidden — check key permissions (403)' };
        if (res.ok) return { ok: true };
        return { ok: false, error: `HTTP ${res.status}` };
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : 'Connection failed' };
      }
    },

    async listModels(): Promise<ModelOption[]> {
      if (!apiKey || !base) return config.models ?? [];
      try {
        const res = await fetch(`${base}/models`, {
          headers: authHeaders(),
          signal: AbortSignal.timeout(10000),
        });
        if (!res.ok) return config.models ?? [];
        const json = await res.json();
        const rows = Array.isArray(json?.data) ? json.data : [];
        if (!rows.length) return config.models ?? [];
        const byId = new Map<string, ModelOption>();
        for (const preset of config.models ?? []) byId.set(preset.id, preset);
        for (const m of rows as { id: string }[]) {
          if (!byId.has(m.id)) {
            const isImg = /flux|sdxl|stable-diffusion|dall-e|image/i.test(m.id);
            byId.set(m.id, {
              id: m.id,
              label: m.id,
              feature: isImg ? ['text_to_image'] : ['chat', 'prompt_enhance', 'inspire'],
              supportsImageOutput: isImg,
              supportsStreaming: !isImg,
            });
          }
        }
        return Array.from(byId.values());
      } catch {
        return config.models ?? [];
      }
    },

    async chat(req: AIRouteRequest): Promise<AIRouteResponse> {
      const model = req.userSelectedModel ?? config.settings.preferredModelByFeature[req.feature] ?? config.models[0]?.id ?? 'default';
      const res = await fetch(`${base}/chat/completions`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ model, messages: [{ role: 'user', content: req.prompt }] }),
        signal: AbortSignal.timeout(config.endpoints.timeoutMs ?? 45000),
      });
      if (!res.ok) throw new Error(`${config.label} chat failed: HTTP ${res.status}`);
      const data = await res.json();
      const text = data.choices?.[0]?.message?.content ?? '';
      return { provider, model: data.model || model, output: text, text, usedFallback: false };
    },
  };
}

// ─── Anthropic (Claude) Client ────────────────────────────────────────
function createAnthropicClient(config: ProviderConfig): ProviderClient {
  const apiKey = config.auth.apiKey ?? '';
  const base = getSafeBaseUrl('anthropic', config);

  const authHeaders = () => ({
    'Content-Type': 'application/json',
    'x-api-key': apiKey,
    'anthropic-version': '2023-06-01',
    'anthropic-dangerous-direct-browser-access': 'true',
  });

  return {
    async testConnection() {
      if (!apiKey) return { ok: false, error: 'Anthropic API key is required' };
      try {
        const res = await fetch(`${base}/models`, {
          headers: authHeaders(),
          signal: AbortSignal.timeout(10000),
        });
        if (res.status === 401) return { ok: false, error: 'Invalid Anthropic API key (401)' };
        if (res.ok) return { ok: true };
        return { ok: false, error: `HTTP ${res.status}` };
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : 'Connection failed' };
      }
    },
    async chat(req: AIRouteRequest): Promise<AIRouteResponse> {
      const model = req.userSelectedModel ?? config.settings.preferredModelByFeature[req.feature] ?? 'claude-sonnet-4-20250514';
      const res = await fetch(`${base}/messages`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ model, max_tokens: 1024, messages: [{ role: 'user', content: req.prompt }] }),
        signal: AbortSignal.timeout(45000),
      });
      if (!res.ok) throw new Error(`Anthropic chat failed: HTTP ${res.status}`);
      const data = await res.json();
      const text = data.content?.[0]?.text ?? '';
      return { provider: 'anthropic', model: data.model || model, output: text, text, usedFallback: false };
    },
  };
}

// ─── Stability AI Client ──────────────────────────────────────────────
function createStabilityClient(config: ProviderConfig): ProviderClient {
  const apiKey = config.auth.apiKey ?? '';
  const base = getSafeBaseUrl('stability', config);
  return {
    async testConnection() {
      if (!apiKey) return { ok: false, error: 'Stability AI key is required' };
      try {
        const res = await fetch(`${base}/engines/list`, {
          headers: { 'Authorization': `Bearer ${apiKey}` },
          signal: AbortSignal.timeout(10000),
        });
        if (res.status === 401) return { ok: false, error: 'Invalid Stability AI key (401)' };
        if (res.ok) return { ok: true };
        return { ok: false, error: `HTTP ${res.status}` };
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : 'Connection failed' };
      }
    },
  };
}

// ─── Factory entry point ──────────────────────────────────────────────
export function providerClientFactory(provider: AIProvider, config: ProviderConfig): ProviderClient {
  log(provider, 'Creating client...');
  switch (provider) {
    case 'gemini': return createGeminiClient(config);
    case 'openrouter': return createOpenRouterClient(config);
    case 'openai': return createOpenAIClient(config);
    case 'grok': return createGrokClient(config);
    case 'qwen': return createQwenClient(config);
    case 'huggingface': return createHuggingFaceClient(config);
    case 'comfyui': return createComfyUIClient(config);
    case 'anthropic': return createAnthropicClient(config);
    case 'stability': return createStabilityClient(config);
    case 'nvidia':
    case 'cheaperinference':
    case 'mistral':
    case 'deepseek':
    case 'gpt4all':
    case 'suno':
    case 'ollama':
      return createOpenAICompatibleClient(provider, config);
    default: {
      return {
        async testConnection() { return { ok: false, error: `No client implementation for provider: ${provider}` }; },
      };
    }
  }
}
