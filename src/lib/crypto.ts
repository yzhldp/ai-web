/**
 * 用户 API Key 加密存储
 *
 * - AES-256-GCM 认证加密，密钥由 JWT_SECRET / API_KEY_ENCRYPTION_SECRET 派生；
 * - 数据库只保存密文与脱敏提示，接口永不返回明文；
 * - 更换密钥派生来源会导致旧密文无法解密，需要用户重新填写。
 */

import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
  scryptSync,
} from "node:crypto";

const VERSION = "v1";
const SALT = "creative-prototype-api-key";
const ALGORITHM = "aes-256-gcm";

function deriveKey(): Buffer {
  const secret =
    process.env.API_KEY_ENCRYPTION_SECRET || process.env.JWT_SECRET || "";
  if (!secret) {
    throw new Error(
      "缺少 API_KEY_ENCRYPTION_SECRET 或 JWT_SECRET，无法加密保存用户 API Key"
    );
  }
  return scryptSync(secret, SALT, 32);
}

export function encryptSecret(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv(ALGORITHM, deriveKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [
    VERSION,
    iv.toString("base64url"),
    tag.toString("base64url"),
    encrypted.toString("base64url"),
  ].join(".");
}

export function decryptSecret(payload: string): string {
  const [version, ivPart, tagPart, dataPart] = payload.split(".");
  if (version !== VERSION || !ivPart || !tagPart || !dataPart) {
    throw new Error("密文格式不正确");
  }
  const decipher = createDecipheriv(
    ALGORITHM,
    deriveKey(),
    Buffer.from(ivPart, "base64url")
  );
  decipher.setAuthTag(Buffer.from(tagPart, "base64url"));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataPart, "base64url")),
    decipher.final(),
  ]);
  return decrypted.toString("utf8");
}

/** 脱敏展示：只保留前缀与后四位 */
export function maskSecret(secret: string): string {
  const trimmed = secret.trim();
  if (trimmed.length <= 8) return "****";
  return `${trimmed.slice(0, 3)}...${trimmed.slice(-4)}`;
}
