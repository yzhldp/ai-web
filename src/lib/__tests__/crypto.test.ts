import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { decryptSecret, encryptSecret, maskSecret } from "@/lib/crypto";

describe("API Key encryption", () => {
  beforeEach(() => {
    process.env.JWT_SECRET = "unit-test-secret-for-encryption";
  });

  afterEach(() => {
    delete process.env.JWT_SECRET;
    delete process.env.API_KEY_ENCRYPTION_SECRET;
  });

  it("encrypts and decrypts a secret", () => {
    const plain = "sk-1234567890abcdef";
    const encrypted = encryptSecret(plain);
    expect(encrypted).not.toContain(plain);
    expect(decryptSecret(encrypted)).toBe(plain);
  });

  it("uses a random IV so identical inputs produce different ciphertext", () => {
    const a = encryptSecret("same-key");
    const b = encryptSecret("same-key");
    expect(a).not.toBe(b);
    expect(decryptSecret(a)).toBe("same-key");
    expect(decryptSecret(b)).toBe("same-key");
  });

  it("rejects tampered ciphertext", () => {
    const encrypted = encryptSecret("secret-value");
    const parts = encrypted.split(".");
    parts[3] = `${parts[3].slice(0, -2)}aa`;
    expect(() => decryptSecret(parts.join("."))).toThrow();
  });

  it("masks keys for display", () => {
    expect(maskSecret("sk-1234567890abcd")).toBe("sk-...abcd");
    expect(maskSecret("short")).toBe("****");
  });
});
