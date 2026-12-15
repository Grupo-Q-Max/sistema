import fs from 'fs';
import path from 'path';
import zlib from 'zlib';

const BACKUP_DIR = path.resolve(process.cwd(), 'backups');

export interface BackupMetadata {
  filename: string;
  sizeBytes: number;
  sizeFormatted: string;
  createdAt: string;
  recordsCount: Record<string, number>;
  totalRecords: number;
}

export function ensureBackupDirectory(): void {
  if (!fs.existsSync(BACKUP_DIR)) {
    fs.mkdirSync(BACKUP_DIR, { recursive: true });
  }
}

function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${(bytes / Math.pow(k, i)).toFixed(2)} ${sizes[i]}`;
}

function writeStreamChunk(stream: zlib.Gzip, chunk: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const ok = stream.write(chunk, 'utf-8', (err) => {
      if (err) reject(err);
    });
    if (ok) {
      resolve();
    } else {
      stream.once('drain', resolve);
    }
  });
}

/**
 * Realiza backup completo de todas as entidades via STREAMING (.json.gz)
 * Lê uma tabela por vez em lotes paginados para manter o uso de RAM baixo (~30-50 MB).
 */
export async function createDatabaseBackup(prisma: any, triggeredBy = 'SISTEMA'): Promise<BackupMetadata> {
  ensureBackupDirectory();

  const createdAt = new Date().toISOString();
  const timestamp = createdAt.replace(/[:.]/g, '-');
  const filename = `backup-fechamento-${timestamp}.json.gz`;
  const filePath = path.join(BACKUP_DIR, filename);

  const gzip = zlib.createGzip({ level: 6 });
  const fileStream = fs.createWriteStream(filePath);
  const streamDone = new Promise<void>((resolve, reject) => {
    fileStream.on('finish', resolve);
    fileStream.on('error', reject);
    gzip.on('error', reject);
  });
  gzip.pipe(fileStream);

  const recordsCount: Record<string, number> = {};
  const tables: Array<{ key: string; fetchBatch: (skip: number, take: number) => Promise<any[]>; maxRows?: number }> = [
    { key: 'users', fetchBatch: (skip, take) => prisma.user.findMany({ skip, take }) },
    { key: 'userSectorPermissions', fetchBatch: (skip, take) => prisma.userSectorPermission.findMany({ skip, take }) },
    { key: 'userScreenPermissions', fetchBatch: (skip, take) => prisma.userScreenPermission.findMany({ skip, take }) },
    { key: 'userCompanyAccess', fetchBatch: (skip, take) => prisma.userCompanyAccess.findMany({ skip, take }) },
    { key: 'companyResponsibles', fetchBatch: (skip, take) => prisma.companyResponsible.findMany({ skip, take }) },
    { key: 'companies', fetchBatch: (skip, take) => prisma.company.findMany({ skip, take, omit: { fiscalNotes: false } }) },
    { key: 'departmentColumns', fetchBatch: (skip, take) => prisma.departmentColumn.findMany({ skip, take }) },
    { key: 'closings', fetchBatch: (skip, take) => prisma.closing.findMany({ skip, take }) },
    { key: 'installmentTypes', fetchBatch: (skip, take) => prisma.installmentType.findMany({ skip, take }) },
    { key: 'installmentPlans', fetchBatch: (skip, take) => prisma.installmentPlan.findMany({ skip, take }) },
    { key: 'installmentPayments', fetchBatch: (skip, take) => prisma.installmentPayment.findMany({ skip, take }) },
    { key: 'installmentEvents', fetchBatch: (skip, take) => prisma.installmentEvent.findMany({ skip, take }) },
    { key: 'installmentSettings', fetchBatch: (skip, take) => prisma.installmentSetting.findMany({ skip, take }) },
    {
      key: 'systemLogs',
      fetchBatch: (skip, take) => prisma.systemLog.findMany({ skip, take, orderBy: { createdAt: 'desc' } }),
      maxRows: 25000,
    },
    { key: 'automationTasks', fetchBatch: (skip, take) => prisma.automationTask.findMany({ skip, take }) },
    { key: 'appConfigs', fetchBatch: (skip, take) => prisma.appConfig.findMany({ skip, take }) },
    { key: 'dominioStagingChanges', fetchBatch: (skip, take) => prisma.dominioStagingChange.findMany({ skip, take }) },
    { key: 'competenceSnapshots', fetchBatch: (skip, take) => prisma.competenceSnapshot.findMany({ skip, take }) },
  ];

  const BATCH_SIZE = 400;

  try {
    await writeStreamChunk(
      gzip,
      `{"version":"fechamento-pro-v2","createdAt":${JSON.stringify(createdAt)},"triggeredBy":${JSON.stringify(triggeredBy)},"data":{`
    );

    for (let tIdx = 0; tIdx < tables.length; tIdx++) {
      const table = tables[tIdx];
      const prefix = tIdx === 0 ? '' : ',';
      await writeStreamChunk(gzip, `${prefix}${JSON.stringify(table.key)}:[`);

      let skip = 0;
      let count = 0;
      let firstRow = true;

      while (true) {
        const remaining = table.maxRows ? table.maxRows - count : BATCH_SIZE;
        if (remaining <= 0) break;
        const take = Math.min(BATCH_SIZE, remaining);
        const batch = await table.fetchBatch(skip, take);
        if (!batch.length) break;

        for (const row of batch) {
          await writeStreamChunk(gzip, `${firstRow ? '' : ','}${JSON.stringify(row)}`);
          firstRow = false;
        }

        count += batch.length;
        skip += batch.length;
        if (batch.length < take) break;
      }

      recordsCount[table.key] = count;
      await writeStreamChunk(gzip, ']');
    }

    const totalRecords = Object.values(recordsCount).reduce((acc, curr) => acc + curr, 0);
    await writeStreamChunk(
      gzip,
      `},"recordsCount":${JSON.stringify(recordsCount)},"totalRecords":${totalRecords}}`
    );
    gzip.end();
    await streamDone;

    const stats = fs.statSync(filePath);

    try {
      await prisma.systemLog.create({
        data: {
          action: 'DATABASE_BACKUP_CREATED',
          entity: 'SISTEMA',
          details: {
            filename,
            triggeredBy,
            totalRecords,
            sizeFormatted: formatBytes(stats.size),
          },
        },
      });
    } catch (err) {
      console.error('Erro ao registrar log do backup:', err);
    }

    cleanOldBackups(30);

    return {
      filename,
      sizeBytes: stats.size,
      sizeFormatted: formatBytes(stats.size),
      createdAt,
      recordsCount,
      totalRecords,
    };
  } catch (err) {
    gzip.destroy();
    fileStream.destroy();
    try {
      if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    } catch {
      // ignora limpeza de arquivo parcial
    }
    throw err;
  }
}

/**
 * Lista todos os backups locais existentes
 */
export function listDatabaseBackups(): BackupMetadata[] {
  ensureBackupDirectory();

  const files = fs.readdirSync(BACKUP_DIR).filter((f) => f.startsWith('backup-') && f.endsWith('.json.gz'));
  const backups: BackupMetadata[] = [];

  for (const file of files) {
    try {
      const fullPath = path.join(BACKUP_DIR, file);
      const stat = fs.statSync(fullPath);
      backups.push({
        filename: file,
        sizeBytes: stat.size,
        sizeFormatted: formatBytes(stat.size),
        createdAt: stat.mtime.toISOString(),
        recordsCount: {},
        totalRecords: 0,
      });
    } catch {
      // Ignorar arquivo corrompido ou inacessível
    }
  }

  return backups.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

/**
 * Remove backups com mais de X dias
 */
export function cleanOldBackups(daysToKeep = 30): number {
  ensureBackupDirectory();
  const files = fs.readdirSync(BACKUP_DIR).filter((f) => f.startsWith('backup-') && f.endsWith('.json.gz'));
  const maxAgeMs = daysToKeep * 24 * 60 * 60 * 1000;
  const now = Date.now();
  let deletedCount = 0;

  for (const file of files) {
    try {
      const fullPath = path.join(BACKUP_DIR, file);
      const stat = fs.statSync(fullPath);
      if (now - stat.mtimeMs > maxAgeMs) {
        fs.unlinkSync(fullPath);
        deletedCount++;
      }
    } catch {
      // Ignorar erro ao tentar remover arquivo específico
    }
  }

  return deletedCount;
}

/**
 * Inicia o agendador de backup diário às 03:00 da madrugada
 */
let dailyBackupTimer: NodeJS.Timeout | null = null;
export function initDailyBackupScheduler(prisma: any): void {
  if (dailyBackupTimer) return;

  const scheduleNext = () => {
    const now = new Date();
    const target = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 3, 0, 0, 0);
    if (now >= target) {
      target.setDate(target.getDate() + 1);
    }

    const delayMs = target.getTime() - now.getTime();
    dailyBackupTimer = setTimeout(async () => {
      try {
        console.log('[BACKUP DIÁRIO] Iniciando rotina automática de backup às 03:00...');
        await createDatabaseBackup(prisma, 'ROTINA_DIARIA_AUTOMATICA');
        console.log('[BACKUP DIÁRIO] Backup concluído com sucesso.');
      } catch (err) {
        console.error('[BACKUP DIÁRIO] Falha ao executar backup diário:', err);
      } finally {
        scheduleNext();
      }
    }, delayMs);
    dailyBackupTimer.unref?.();
  };

  scheduleNext();
}
