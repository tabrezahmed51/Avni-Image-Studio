import { describe, it, expect, vi } from 'vitest';
import {
  isRetryableProviderError,
  isNonRetryableError,
  routeRequest,
} from '../providerRouter';
import { defaultAIIntegrationState } from '../../store/aiIntegrationStore';
import type { AIIntegrationState } from '../../types/aiIntegration.types';

describe('providerRouter error classification', () => {
  it('classifies OpenRouter 402, 429, 5xx, and timeouts as retryable', () => {
    expect(isRetryableProviderError(new Error('OpenRouter chat: Insufficient OpenRouter credits or balance (402).'))).toBe(true);
    expect(isRetryableProviderError(new Error('OpenRouter chat: OpenRouter rate limit reached (429).'))).toBe(true);
    expect(isRetryableProviderError(new Error('OpenRouter chat request timed out (40s limit exceeded).'))).toBe(true);
    expect(isRetryableProviderError(new Error('HTTP 503 service unavailable'))).toBe(true);
    expect(isRetryableProviderError(new Error('Network connection failed'))).toBe(true);
  });

  it('classifies 401, 403 moderation, and no-image errors as non-retryable', () => {
    expect(isNonRetryableError(new Error('OpenRouter chat: Invalid OpenRouter API Key (401).'))).toBe(true);
    expect(isNonRetryableError(new Error('OpenRouter chat: Request forbidden or flagged by content moderation filters (403).'))).toBe(true);
    expect(isNonRetryableError(new Error('OpenRouter returned no image'))).toBe(true);
    expect(isNonRetryableError(new Error('OpenRouter chat: Insufficient OpenRouter credits or balance (402).'))).toBe(false);
  });
});

describe('routeRequest fallback behavior', () => {
  const makeState = (): AIIntegrationState => ({
    ...defaultAIIntegrationState,
    globalDefaults: {
      ...defaultAIIntegrationState.globalDefaults,
      chatDefault: 'openrouter',
    },
    providers: {
      ...defaultAIIntegrationState.providers,
      openrouter: {
        ...defaultAIIntegrationState.providers.openrouter,
        auth: { apiKey: 'sk-or-test' },
        settings: { ...defaultAIIntegrationState.providers.openrouter.settings, enabled: true },
      },
      gemini: {
        ...defaultAIIntegrationState.providers.gemini,
        auth: { apiKey: 'AIza-test' },
        settings: { ...defaultAIIntegrationState.providers.gemini.settings, enabled: true },
      },
    },
  });

  it('falls back to gemini when openrouter fails with retryable 402 error', async () => {
    const orChat = vi.fn().mockRejectedValue(new Error('Insufficient credits (402)'));
    const geminiChat = vi.fn().mockResolvedValue({
      provider: 'gemini',
      model: 'gemini-2.5-flash',
      output: 'ok',
      text: 'ok',
      usedFallback: false,
    });

    const result = await routeRequest(
      { feature: 'chat', prompt: 'hello' },
      makeState(),
      (p) => (p === 'openrouter' ? { chat: orChat } : { chat: geminiChat })
    );

    expect(orChat).toHaveBeenCalledTimes(1);
    expect(geminiChat).toHaveBeenCalledTimes(1);
    expect(result.provider).toBe('gemini');
    expect(result.usedFallback).toBe(true);
  });

  it('halts immediately when openrouter fails with non-retryable 403 moderation error', async () => {
    const orChat = vi.fn().mockRejectedValue(new Error('Request forbidden or flagged by content moderation filters (403)'));
    const geminiChat = vi.fn();

    await expect(
      routeRequest(
        { feature: 'chat', prompt: 'hello' },
        makeState(),
        (p) => (p === 'openrouter' ? { chat: orChat } : { chat: geminiChat })
      )
    ).rejects.toThrow('403');

    expect(orChat).toHaveBeenCalledTimes(1);
    expect(geminiChat).not.toHaveBeenCalled();
  });
});
