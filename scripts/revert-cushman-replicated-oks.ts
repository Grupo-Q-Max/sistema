import 'dotenv/config';
import mariadb from 'mariadb';
import { calculateColumnProgress, isColumnActive } from '../src/config/columnVisibility';
import { resolveCushmanKey } from '../src/config/cushmanColumns';

const OBLIGATION_KEYS = new Set([
  'cush_iss',
  'cush_devec',
  'cush_sped_fiscal',
  'cush_reinf',
  'cush_esocial',
]);

function canonicalJson(val: any): string {
  if (val === null || val === undefined || typeof val !== 'object') return JSON.stringify(val);
  if (Array.isArray(val)) return '[' + val.map(canonicalJson).join(',') + ']';
  const keys = Object.keys(val).sort();
  return '{' + keys.map((k) => JSON.stringify(k) + ':' + canonicalJson(val[k])).join(',') + '}';
}

function isNaOrNtem(val: any): boolean {
  const s =
    typeof val === 'string'
      ? val.trim().toUpperCase()
      : val && typeof val === 'object' && typeof val.status === 'string'
        ? val.status.trim().toUpperCase()
        : '';
  return s === 'N/A' || s === 'N/TEM' || s === 'NÃO TEM' || s === 'NAO TEM';
}

function isOkOrDateLike(val: any): boolean {
  if (typeof val === 'string') {
    const s = val.trim().toUpperCase();
    return s.startsWith('OK') || /^\d{2}\/\d{2}(\/\d{2,4})?$/.test(s);
  }
  if (val && typeof val === 'object' && typeof val.status === 'string') {
    const s = val.status.trim().toUpperCase();
    return ['CONCLUIDO', 'CONCLUÍDO', 'OK', 'OK - DATA', 'OK - SEM MOVIMENTO'].includes(s);
  }
  return false;
}

async function main() {
  const u = new URL(process.env.DATABASE_URL!);
  const conn = await mariadb.createConnection({
    host: u.hostname,
    port: Number(u.port || 3306),
    user: decodeURIComponent(u.username),
    password: decodeURIComponent(u.password),
    database: u.pathname.slice(1),
    ssl: { rejectUnauthorized: false },
  });

  try {
    await conn.beginTransaction();

    // 1. Desativa replicates=1 nas 5 colunas mensais de obrigação da Cushman (mantém apenas cush_observacao)
    const colUpdate = await conn.query(
      "UPDATE departmentcolumn SET replicates = 0 WHERE department = 'CUSHMAN' AND columnKey IN ('cush_iss','cush_devec','cush_sped_fiscal','cush_reinf','cush_esocial')"
    );
    console.log(`Colunas Cushman atualizadas (replicates = 0): ${colUpdate.affectedRows}`);

    // Carregar definições de colunas Cushman para recálculo preciso de status
    const storedCols = await conn.query(
      "SELECT * FROM departmentcolumn WHERE department = 'CUSHMAN' ORDER BY orderIndex ASC"
    );
    const parsedCols = storedCols.map((col: any) => ({
      ...col,
      isActive: Boolean(col.isActive),
      countsProgress: Boolean(col.countsProgress),
      visibilityConfig:
        typeof col.visibilityConfig === 'string' && col.visibilityConfig
          ? JSON.parse(col.visibilityConfig)
          : col.visibilityConfig,
    }));

    // 2. Carregar fechamentos Cushman de 2026-10 em diante
    const rows = await conn.query(
      "SELECT id, referencePeriod, companyId, status, columnsData FROM closing WHERE type='CUSHMAN' AND referencePeriod >= '2026-10-01' ORDER BY referencePeriod ASC"
    );

    const byPeriod = new Map<string, Map<string, any>>();
    for (const r of rows) {
      const pKey = new Date(r.referencePeriod).toISOString().slice(0, 7);
      if (!byPeriod.has(pKey)) byPeriod.set(pKey, new Map());
      const data = typeof r.columnsData === 'string' ? JSON.parse(r.columnsData) : r.columnsData || {};
      byPeriod.get(pKey)!.set(r.companyId, {
        id: r.id,
        referencePeriod: new Date(r.referencePeriod),
        status: r.status,
        data,
      });
    }

    const periodPairs: Array<[string, string]> = [
      ['2026-10', '2026-11'],
      ['2026-11', '2026-12'],
      ['2026-12', '2027-01'],
    ];

    // Importante: guardar snapshot ORIGINAL de cada mês antes de limpar, para comparar 12 vs 11 original e 01 vs 12 original
    const originalSnapshot = new Map<string, Map<string, Record<string, any>>>();
    for (const [pKey, map] of byPeriod.entries()) {
      const snap = new Map<string, Record<string, any>>();
      for (const [cid, entry] of map.entries()) {
        snap.set(cid, structuredClone(entry.data));
      }
      originalSnapshot.set(pKey, snap);
    }

    const summary: Record<string, { closingsUpdated: number; cellsRemoved: number }> = {};

    for (const [prevKey, currKey] of periodPairs) {
      const prevSnap = originalSnapshot.get(prevKey);
      const currMap = byPeriod.get(currKey);
      if (!prevSnap || !currMap) continue;

      let closingsUpdated = 0;
      let cellsRemoved = 0;

      for (const [cid, entry] of currMap.entries()) {
        const prevData = prevSnap.get(cid) || {};
        const nextData = { ...entry.data };
        let changed = false;

        for (const [k, v] of Object.entries(entry.data)) {
          if (!OBLIGATION_KEYS.has(k)) continue;
          if (isNaOrNtem(v)) continue;
          if (isOkOrDateLike(v) && canonicalJson(v) === canonicalJson(prevData[k])) {
            delete nextData[k];
            changed = true;
            cellsRemoved++;
          }
        }

        if (changed) {
          const activeProgressCols = parsedCols.filter(
            (c: any) => c.countsProgress && isColumnActive(c, entry.referencePeriod)
          );
          const progress = calculateColumnProgress(
            activeProgressCols,
            nextData,
            (col: any) => resolveCushmanKey(col) || col.id
          );

          await conn.query(
            'UPDATE closing SET columnsData = ?, status = ? WHERE id = ?',
            [JSON.stringify(nextData), progress.calculatedStatus, entry.id]
          );
          closingsUpdated++;
        }
      }

      summary[currKey] = { closingsUpdated, cellsRemoved };
    }

    await conn.commit();
    console.log('=== REVERSÃO CONCLUÍDA COM SUCESSO ===');
    console.table(summary);
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    await conn.end();
  }
}

main().catch((err) => {
  console.error('Erro na reversão Cushman:', err);
  process.exit(1);
});
