import type { Express, Request, Response } from 'express';
import { latestOpenPeriod } from '../src/config/competenceCalendar';
import {
  canUserViewCompany,
  hasSectorPermission,
  isPrivilegedUser,
  isUserResponsibleForCompany,
  type SectorKey,
} from '../src/config/companyPermissions';
import { buildMyDayItems, type MyDayResponse } from '../src/config/myDay';

const MONITORED_SECTORS: SectorKey[] = [
  'FISCAL',
  'DP',
  'CONTABIL',
  'CUSHMAN',
  'BPO',
  'BPO_FISCAL',
];

export function registerMyDayRoutes(
  app: Express,
  prisma: any,
  deps: {
    resolveAuthenticatedUser: (prisma: any, req: Request) => Promise<any>;
  }
) {
  app.get('/api/my-day', async (req: Request, res: Response) => {
    try {
      const actor = await deps.resolveAuthenticatedUser(prisma, req);
      if (!actor) {
        return res.status(401).json({ error: 'Sessão inválida ou expirada.' });
      }

      const defaultPeriod = latestOpenPeriod();
      const year = Number(req.query.year) || defaultPeriod.getUTCFullYear();
      const month = Number(req.query.month) || defaultPeriod.getUTCMonth() + 1;
      const monthStart = new Date(Date.UTC(year, month - 1, 1));
      const yearStart = new Date(Date.UTC(year, 0, 1));
      const monthLabel = `${String(month).padStart(2, '0')}/${year}`;

      const isAdmin = isPrivilegedUser(actor);
      const requestedScope = String(req.query.scope || '').toLowerCase();

      // Carrega empresas ativas, colunas e DTE em paralelo
      const [allCompanies, columns, dteRow] = await Promise.all([
        prisma.company.findMany({
          where: { exitDate: null, isSuspended: false },
          select: {
            id: true,
            code: true,
            name: true,
            cnpj: true,
            activeSectors: true,
            hasBpo: true,
            hasBpoFiscal: true,
            hasClientCertificate: true,
            certificateType: true,
            certificateExpiration: true,
            targetProxyDate: true,
            fgtsProxyDate: true,
            decProxyDate: true,
            empregadorProxyDate: true,
            responsibles: {
              select: { userId: true, sector: true },
            },
          },
        }),
        prisma.departmentColumn.findMany({
          select: { id: true, department: true, columnKey: true, name: true },
        }),
        prisma.appConfig.findUnique({ where: { id: 'DTE_NOTIFICATIONS' } }).catch(() => null),
      ]);

      // Empresas visíveis ao usuário
      const viewableCompanies = allCompanies.filter((c: any) =>
        canUserViewCompany(actor, c, null)
      );
      const assignedCompanies = viewableCompanies.filter((c: any) =>
        isUserResponsibleForCompany(actor, c, null)
      );

      const hasAssignedCompanies = assignedCompanies.length > 0;
      const effectiveScope: 'mine' | 'all' =
        requestedScope === 'all' && (isAdmin || !hasAssignedCompanies)
          ? 'all'
          : requestedScope === 'mine'
            ? 'mine'
            : hasAssignedCompanies
              ? 'mine'
              : 'all';

      const targetCompanies =
        effectiveScope === 'mine' ? assignedCompanies : viewableCompanies;
      const targetCompanyIds = targetCompanies.map((c: any) => c.id);

      // Setores que o usuário tem permissão de visualizar
      const allowedSectors = MONITORED_SECTORS.filter((sec) =>
        hasSectorPermission(actor, sec, false)
      );

      let closings: any[] = [];
      if (targetCompanyIds.length > 0 && allowedSectors.length > 0) {
        const monthlySectors = allowedSectors.filter((s) => s !== 'CONTABIL');
        const queries: Promise<any[]>[] = [];

        if (monthlySectors.length > 0) {
          queries.push(
            prisma.closing.findMany({
              where: {
                companyId: { in: targetCompanyIds },
                type: { in: monthlySectors },
                referencePeriod: monthStart,
              },
              select: {
                id: true,
                companyId: true,
                type: true,
                status: true,
                columnsData: true,
                company: { select: { id: true, code: true, name: true } },
              },
            })
          );
        }

        if (allowedSectors.includes('CONTABIL')) {
          queries.push(
            prisma.closing.findMany({
              where: {
                companyId: { in: targetCompanyIds },
                type: 'CONTABIL',
                referencePeriod: yearStart,
              },
              select: {
                id: true,
                companyId: true,
                type: true,
                status: true,
                columnsData: true,
                company: { select: { id: true, code: true, name: true } },
              },
            })
          );
        }

        const results = await Promise.all(queries);
        closings = results.flat();
      }

      // Mapa de rótulos amigáveis para as colunas
      const columnLabelMap: Record<string, string> = {};
      for (const col of columns || []) {
        if (col.columnKey) {
          columnLabelMap[`${col.department}:${col.columnKey}`] = col.name;
          columnLabelMap[col.columnKey] = col.name;
        }
        columnLabelMap[col.id] = col.name;
      }

      // Filtra notificações DTE para empresas do escopo (ou todas se admin/all)
      const targetCompanyIdSet = new Set(targetCompanyIds);
      const targetCompanyNameSet = new Set(
        targetCompanies.map((c: any) => String(c.name || '').trim().toLowerCase())
      );
      const rawDtes = Array.isArray(dteRow?.value) ? dteRow.value : [];
      const scopedDtes =
        effectiveScope === 'all' && isAdmin
          ? rawDtes
          : rawDtes.filter(
              (d: any) =>
                (d.companyId && targetCompanyIdSet.has(d.companyId)) ||
                (d.companyName &&
                  targetCompanyNameSet.has(String(d.companyName).trim().toLowerCase()))
            );

      const { items, counts } = buildMyDayItems({
        companies: targetCompanies,
        closings,
        dteNotifications: scopedDtes,
        columnLabelMap,
      });

      const payload: MyDayResponse = {
        period: { year, month, label: monthLabel },
        scope: effectiveScope,
        canToggleScope: isAdmin || hasAssignedCompanies,
        hasAssignedCompanies,
        counts,
        items,
      };

      res.json(payload);
    } catch (error) {
      console.error('Erro ao carregar Meu Dia:', error);
      res.status(500).json({ error: 'Não foi possível carregar o resumo do Meu Dia.' });
    }
  });
}
