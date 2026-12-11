/**
 * 用户自带模型 Key 的解析与供应商路由
 *
 * 优先级：
 * 1. 用户为某供应商保存了 Key 时，用用户 Key 覆盖服务器同名供应商；
 * 2. 再用用户配置的供应商补充服务器未配置的供应商；
 * 3. 最后追加服务器环境变量中剩余的供应商；
 * 4. preferredProvider 显式指定时排到第一位。
 */

import { prisma } from "@/lib/db";
import { decryptSecret } from "@/lib/crypto";
import {
  buildProviderWithKey,
  describeProviders,
  listProviders,
  type ModelProvider,
} from "./providers";

export interface UserKeySummary {
  provider: string;
  hint: string;
  baseURL: string | null;
  model: string | null;
  enabled: boolean;
  updatedAt: string;
}

export interface UserKeyRecord {
  apiKey: string;
  baseURL: string | null;
  model: string | null;
}

/** 读取用户密钥摘要（不含明文），用于配置界面 */
export async function getUserKeySummaries(userId: string): Promise<UserKeySummary[]> {
  const rows = await prisma.userApiKey.findMany({
    where: { userId },
    orderBy: { updatedAt: "desc" },
    select: {
      provider: true,
      hint: true,
      baseURL: true,
      model: true,
      enabled: true,
      updatedAt: true,
    },
  });
  return rows.map((row) => ({
    provider: row.provider,
    hint: row.hint,
    baseURL: row.baseURL,
    model: row.model,
    enabled: row.enabled,
    updatedAt: row.updatedAt.toISOString(),
  }));
}

/** 解密用户全部密钥；单条损坏时跳过，不影响其他供应商 */
export async function getUserApiKeys(
  userId: string
): Promise<Map<string, UserKeyRecord>> {
  const rows = await prisma.userApiKey.findMany({
    where: { userId, enabled: true },
    select: {
      provider: true,
      encryptedKey: true,
      baseURL: true,
      model: true,
    },
  });
  const result = new Map<string, UserKeyRecord>();
  for (const row of rows) {
    try {
      result.set(row.provider, {
        apiKey: decryptSecret(row.encryptedKey),
        baseURL: row.baseURL,
        model: row.model,
      });
    } catch (error) {
      console.warn(`[user-keys] 无法解密 ${row.provider} 的密钥，请用户重新配置`, error);
    }
  }
  return result;
}

/** 读取单个供应商的用户密钥明文（仅服务端使用） */
export async function getUserApiKey(
  userId: string,
  provider: string
): Promise<UserKeyRecord | null> {
  const row = await prisma.userApiKey.findUnique({
    where: { userId_provider: { userId, provider } },
  });
  if (!row) return null;
  try {
    return {
      apiKey: decryptSecret(row.encryptedKey),
      baseURL: row.baseURL,
      model: row.model,
    };
  } catch {
    return null;
  }
}

/** 计算当前用户实际可用的供应商顺序 */
export async function resolveProvidersForUser(
  userId: string,
  preferred?: string
): Promise<ModelProvider[]> {
  const base = listProviders();
  const userKeys = await getUserApiKeys(userId);

  const replaced = base.map((provider) => {
    const record = userKeys.get(provider.id);
    if (!record) return provider;
    return buildProviderWithKey(provider.id, record.apiKey, record) ?? provider;
  });

  const baseIds = new Set(replaced.map((provider) => provider.id));
  const extra: ModelProvider[] = [];
  for (const [providerId, record] of userKeys) {
    if (baseIds.has(providerId)) continue;
    const provider = buildProviderWithKey(providerId, record.apiKey, record);
    if (provider) extra.push(provider);
  }

  let ordered = [...extra, ...replaced];
  if (preferred && preferred !== "auto") {
    const chosen = ordered.find((provider) => provider.id === preferred);
    if (chosen) {
      ordered = [chosen, ...ordered.filter((provider) => provider.id !== chosen.id)];
    }
  }
  if (process.env.AI_DISABLE_FALLBACK === "true") ordered = ordered.slice(0, 1);
  return ordered;
}

/** 供应商状态 + 用户 Key 标记，供模型选择器与配置界面使用 */
export async function describeProvidersForUser(userId: string) {
  const base = describeProviders();
  const keys = await getUserKeySummaries(userId);
  const enabledKeys = keys.filter((item) => item.enabled);
  const userKeyIds = new Set(enabledKeys.map((item) => item.provider));
  const active = await resolveProvidersForUser(userId);
  const activeIds = new Set(active.map((provider) => provider.id));

  const providers = base.providers.map((provider) => ({
    ...provider,
    userConfigured: userKeyIds.has(provider.id),
    enabled: provider.enabled || userKeyIds.has(provider.id),
    active: activeIds.has(provider.id),
    primary: active[0]?.id === provider.id,
  }));

  return {
    ...base,
    primaryProvider: active[0]?.id ?? null,
    configuredCount: providers.filter((provider) => provider.enabled).length,
    userKeyCount: enabledKeys.length,
    userKeys: keys,
    providers,
  };
}
