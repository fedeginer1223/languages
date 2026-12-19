import fs from 'fs';
import path from 'path';
import { prisma } from '../utils/prisma';
import { addDays } from '../utils/srsSchedule';
import { DEFAULT_SESSION_SIZE } from '../utils/sessionComposer';

/** Reviews per day we aim for (half of a default session). */
export const REVIEWS_PER_DAY = Math.ceil(DEFAULT_SESSION_SIZE / 2);
const MAX_DAYS_AHEAD = 120;
const CHUNK = 100;
const BACKUP_DIR = path.resolve(__dirname, '../../backups');

export type SrsModule = 'vocab' | 'structures' | 'verbs';
export const SRS_MODULES: SrsModule[] = ['vocab', 'structures', 'verbs'];

/**
 * Daily caps per module (tweak here). `max` = items we aim to have due per day;
 * `rebalanceAbove` = only rebalance when more than this many are due.
 *  - vocab: REVIEWS_PER_DAY per day, rebalanced when due > 2x that.
 *  - structures: more intense, 5 per day, rebalanced whenever due > 5.
 *  - verbs: 1 distinct VERB per day (all its conjugations together).
 */
export const MODULE_DAILY_CAPS: Record<SrsModule, { max: number; rebalanceAbove: number }> = {
  vocab: { max: REVIEWS_PER_DAY, rebalanceAbove: 2 * REVIEWS_PER_DAY },
  structures: { max: 5, rebalanceAbove: 5 },
  verbs: { max: 1, rebalanceAbove: 1 },
};

export interface ModuleReport {
  due: number;
  moved: number;
  perDay: Record<string, number>;
}
export type RebalanceReport = Record<SrsModule, ModuleReport> & { skipped?: boolean };

interface Item { id: string; level: number; at: Date; name: string; verbId?: string; successRate?: number }

function endOfDay(d: Date): Date { const r = new Date(d); r.setHours(23, 59, 59, 999); return r; }
function dayKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const wordTopic = (languageId: string) => ({ languageId, name: { not: 'Errores de redacción' } });

/** Per-module data access: items level 1-5 scheduled in [from, to]. */
async function fetchScheduled(module: SrsModule, languageId: string, from: Date | null, to: Date): Promise<Item[]> {
  if (module === 'vocab') {
    const rows = await prisma.word.findMany({
      where: {
        topic: wordTopic(languageId), source: 'vocabulary',
        srsLevel: { gte: 1, lte: 5 },
        nextReviewAt: from ? { gte: from, lte: to } : { lte: to },
      },
      select: { id: true, srsLevel: true, nextReviewAt: true, term: true },
    });
    return rows.map((r) => ({ id: r.id, level: r.srsLevel, at: r.nextReviewAt!, name: r.term }));
  }
  if (module === 'verbs') {
    const rows = await prisma.verbConjugation.findMany({
      where: {
        verb: { languageId },
        srsLevel: { gte: 1, lte: 5 },
        nextReviewAt: from ? { gte: from, lte: to } : { lte: to },
      },
      select: { id: true, srsLevel: true, nextReviewAt: true, verbId: true, successRate: true, verb: { select: { infinitive: true } } },
    });
    return rows.map((r) => ({ id: r.id, level: r.srsLevel, at: r.nextReviewAt!, name: r.verb.infinitive, verbId: r.verbId, successRate: r.successRate }));
  }
  const rows = await prisma.structure.findMany({
    where: {
      languageId,
      srsLevel: { gte: 1, lte: 5 },
      nextReviewAt: from ? { gte: from, lte: to } : { lte: to },
    },
    select: { id: true, srsLevel: true, nextReviewAt: true, pattern: true },
  });
  return rows.map((r) => ({ id: r.id, level: r.srsLevel, at: r.nextReviewAt!, name: r.pattern }));
}

async function writeDates(module: SrsModule, updates: { id: string; at: Date }[]) {
  for (let i = 0; i < updates.length; i += CHUNK) {
    const chunk = updates.slice(i, i + CHUNK);
    await prisma.$transaction(chunk.map((u) => {
      if (module === 'vocab') return prisma.word.update({ where: { id: u.id }, data: { nextReviewAt: u.at } });
      if (module === 'verbs') return prisma.verbConjugation.update({ where: { id: u.id }, data: { nextReviewAt: u.at } });
      return prisma.structure.update({ where: { id: u.id }, data: { nextReviewAt: u.at } });
    }));
  }
}

/** Backup of original dates + log line, then write the new dates. */
async function persist(module: SrsModule, languageId: string, report: ModuleReport,
  updates: { id: string; at: Date }[], original: Map<string, Date>) {
  fs.mkdirSync(BACKUP_DIR, { recursive: true });
  const ts = new Date().toISOString().replace(/[:.]/g, '-');
  const file = path.join(BACKUP_DIR, `rebalance-${module}-${ts}.json`);
  fs.writeFileSync(file, JSON.stringify(updates.map((u) => ({ id: u.id, nextReviewAt: original.get(u.id)!.toISOString() })), null, 2));
  await writeDates(module, updates);
  fs.appendFileSync(
    path.join(BACKUP_DIR, 'rebalance.log'),
    `${new Date().toISOString()} language=${languageId} module=${module} due=${report.due} moved=${report.moved} backup=${path.basename(file)}\n`,
  );
}

/**
 * Verbs: only MODULE_DAILY_CAPS.verbs.max distinct verb(s) due per day. Overdue verbs are not
 * penalised, so they pile up; whenever more than one verb is due we keep the
 * most urgent one today and move every other due verb (ALL its due conjugations,
 * together) to its own future day, skipping days that already have a verb.
 * Urgency: oldest due date first (longest unreviewed = most forgetting risk),
 * then lowest SRS level, then lowest success rate (weakest), then name.
 * report.due / report.moved count VERBS; the backup holds one row per conjugation.
 */
async function rebalanceVerbs(languageId: string, now: Date, dryRun: boolean): Promise<ModuleReport> {
  const todayEnd = endOfDay(now);
  const due = await fetchScheduled('verbs', languageId, null, todayEnd);
  const byVerb = new Map<string, Item[]>();
  for (const c of due) byVerb.set(c.verbId!, [...(byVerb.get(c.verbId!) || []), c]);
  const report: ModuleReport = { due: byVerb.size, moved: 0, perDay: {} };
  if (byVerb.size <= MODULE_DAILY_CAPS.verbs.max) return report;

  const stat = (items: Item[]) => ({
    at: Math.min(...items.map((i) => i.at.getTime())),
    level: Math.min(...items.map((i) => i.level)),
    rate: items.reduce((a, i) => a + (i.successRate ?? 0), 0) / items.length,
    name: items[0].name,
  });
  const ranked = [...byVerb.values()]
    .map((items) => ({ items, s: stat(items) }))
    .sort((a, b) => a.s.at - b.s.at || a.s.level - b.s.level || a.s.rate - b.s.rate || a.s.name.localeCompare(b.s.name));
  const toMove = ranked.slice(MODULE_DAILY_CAPS.verbs.max);

  // Distinct verbs already scheduled per future day.
  const horizonEnd = endOfDay(addDays(now, MAX_DAYS_AHEAD));
  const future = await fetchScheduled('verbs', languageId, addDays(now, 1), horizonEnd);
  const verbsPerDay: Record<string, Set<string>> = {};
  for (const f of future) (verbsPerDay[dayKey(f.at)] ||= new Set()).add(f.verbId!);

  const updates: { id: string; at: Date }[] = [];
  const original = new Map<string, Date>();
  let d = 1;
  for (const { items } of toMove) {
    let day = addDays(now, Math.min(d, MAX_DAYS_AHEAD));
    while (d < MAX_DAYS_AHEAD && (verbsPerDay[dayKey(day)]?.size || 0) >= MODULE_DAILY_CAPS.verbs.max) {
      d++;
      day = addDays(now, d);
    }
    const key = dayKey(day);
    (verbsPerDay[key] ||= new Set()).add(items[0].verbId!);
    report.perDay[key] = (report.perDay[key] || 0) + 1;
    for (const c of items) { updates.push({ id: c.id, at: day }); original.set(c.id, c.at); }
  }
  report.moved = toMove.length;

  if (!dryRun) await persist('verbs', languageId, report, updates, original);
  return report;
}

async function rebalanceModule(module: SrsModule, languageId: string, now: Date, dryRun: boolean): Promise<ModuleReport> {
  if (module === 'verbs') return rebalanceVerbs(languageId, now, dryRun);
  const R = MODULE_DAILY_CAPS[module].max;
  const todayEnd = endOfDay(now);
  const due = await fetchScheduled(module, languageId, null, todayEnd);
  const report: ModuleReport = { due: due.length, moved: 0, perDay: {} };
  if (due.length <= MODULE_DAILY_CAPS[module].rebalanceAbove) return report;

  due.sort((a, b) => b.level - a.level || a.at.getTime() - b.at.getTime() || a.name.localeCompare(b.name));
  const toMove = due.slice(R);

  // Capacity of future days, from what is already scheduled there.
  const horizonEnd = endOfDay(addDays(now, MAX_DAYS_AHEAD));
  const future = await fetchScheduled(module, languageId, addDays(now, 1), horizonEnd);
  const scheduled: Record<string, number> = {};
  for (const f of future) scheduled[dayKey(f.at)] = (scheduled[dayKey(f.at)] || 0) + 1;

  const updates: { id: string; at: Date }[] = [];
  let d = 1;
  for (const item of toMove) {
    let day = addDays(now, Math.min(d, MAX_DAYS_AHEAD));
    while (d < MAX_DAYS_AHEAD && R - (scheduled[dayKey(day)] || 0) <= 0) {
      d++;
      day = addDays(now, d);
    }
    const key = dayKey(day);
    scheduled[key] = (scheduled[key] || 0) + 1;
    report.perDay[key] = (report.perDay[key] || 0) + 1;
    updates.push({ id: item.id, at: day });
  }
  report.moved = updates.length;

  if (!dryRun) await persist(module, languageId, report, updates, new Map(toMove.map((i) => [i.id, i.at])));
  return report;
}

// In-memory "already ran today" guard. A restart just allows one more (harmless) run.
const lastRun = new Map<string, string>();

export const srsBacklogService = {
  async rebalanceIfNeeded(languageId: string, opts: { dryRun?: boolean } = {}): Promise<RebalanceReport> {
    const now = new Date();
    const today = dayKey(now);
    const empty = (): ModuleReport => ({ due: 0, moved: 0, perDay: {} });
    if (!opts.dryRun && lastRun.get(languageId) === today) {
      return { vocab: empty(), structures: empty(), verbs: empty(), skipped: true };
    }
    const report = {} as RebalanceReport;
    for (const m of SRS_MODULES) report[m] = await rebalanceModule(m, languageId, now, !!opts.dryRun);
    if (!opts.dryRun) lastRun.set(languageId, today);
    return report;
  },

  /** Read-only: due today + per-day counts for the next `days` days, per module. */
  async getBacklog(languageId: string, days = 7) {
    const now = new Date();
    const out: Record<string, { dueToday: number; next: Record<string, number> }> = {};
    for (const m of SRS_MODULES) {
      // Verbs are counted as distinct verbs (the daily unit), not conjugations.
      const count = (items: Item[]) => (m === 'verbs' ? new Set(items.map((i) => i.verbId)).size : items.length);
      const dueToday = count(await fetchScheduled(m, languageId, null, endOfDay(now)));
      const future = await fetchScheduled(m, languageId, addDays(now, 1), endOfDay(addDays(now, days)));
      const next: Record<string, number> = {};
      for (let i = 1; i <= days; i++) next[dayKey(addDays(now, i))] = 0;
      const perDay: Record<string, Item[]> = {};
      for (const f of future) { const k = dayKey(f.at); if (k in next) (perDay[k] ||= []).push(f); }
      for (const k of Object.keys(perDay)) next[k] = count(perDay[k]);
      out[m] = { dueToday, next };
    }
    return out;
  },
};
