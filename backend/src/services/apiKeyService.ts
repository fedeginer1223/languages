import crypto from 'crypto';
import { prisma } from '../utils/prisma';

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';

export const hashKey = (raw: string) => crypto.createHash('sha256').update(raw).digest('hex');

function generateRawKey(): string {
  const bytes = crypto.randomBytes(40);
  let out = '';
  for (let i = 0; i < 40; i++) out += ALPHABET[bytes[i] % ALPHABET.length];
  return `ll_${out}`;
}

export const apiKeyService = {
  async createKey(userId: string, name: string) {
    const raw = generateRawKey();
    const row = await prisma.apiKey.create({
      data: { userId, name, keyHash: hashKey(raw), prefix: raw.slice(0, 10) },
    });
    return { id: row.id, name: row.name, prefix: row.prefix, createdAt: row.createdAt, key: raw };
  },

  listKeys(userId: string) {
    return prisma.apiKey.findMany({
      where: { userId, revokedAt: null },
      select: { id: true, name: true, prefix: true, createdAt: true, lastUsedAt: true },
      orderBy: { createdAt: 'desc' },
    });
  },

  /** Returns false when the key does not exist, is not owned by the user or is already revoked. */
  async revokeKey(userId: string, id: string): Promise<boolean> {
    const r = await prisma.apiKey.updateMany({
      where: { id, userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return r.count > 0;
  },

  async authenticate(rawKey: string): Promise<{ userId: string; keyId: string } | null> {
    const row = await prisma.apiKey.findFirst({
      where: { keyHash: hashKey(rawKey), revokedAt: null },
      select: { id: true, userId: true, lastUsedAt: true },
    });
    if (!row) return null;
    if (!row.lastUsedAt || Date.now() - row.lastUsedAt.getTime() > 60_000) {
      prisma.apiKey.update({ where: { id: row.id }, data: { lastUsedAt: new Date() } }).catch(() => {});
    }
    return { userId: row.userId, keyId: row.id };
  },
};
