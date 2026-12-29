import { describe, it, expect } from 'vitest';
import { encryptSecret, decryptSecret, isEncryptedSecret } from '../secretCrypto';

describe('secretCrypto AES-GCM encryption', () => {
  it('encrypts and round-trips API keys', async () => {
    const raw = 'sk-or-v1-super-secret-test-key';
    const encrypted = await encryptSecret(raw);
    expect(encrypted).not.toBe(raw);
    expect(isEncryptedSecret(encrypted)).toBe(true);

    const decrypted = await decryptSecret(encrypted);
    expect(decrypted).toBe(raw);
  });

  it('passes through empty strings and legacy plaintext safely', async () => {
    expect(await encryptSecret('')).toBe('');
    expect(await decryptSecret('')).toBe('');
    expect(await decryptSecret('legacy-plaintext-key')).toBe('legacy-plaintext-key');
  });
});
