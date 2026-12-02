import { companyExitAllowsPeriod } from '../src/config/companyExit';
import {
  normalizeBpoFiscalItems,
  computeBpoFiscalTotals,
} from '../src/config/bpoFiscal';
import { resolveAuthenticatedUser } from './installments';
import { formatCompanyCode } from '../src/utils/codeSort';

const fail = (status: number, message: string): never => {
  throw Object.assign(new Error(message), { status });
};

export function bpoFiscalAccess(user: any, edit = false): boolean {
  if (!user || user.active === false) return false;
  if (['ADMIN', 'SOCIO'].includes(user.role)) return true;

  const perm = user.sectorPermissions?.find((item: any) => item.sector === 'BPO_FISCAL');
  if (perm) {
    return edit ? perm.access === 'EDIT' : ['VIEW', 'EDIT'].includes(perm.access);
  }

  // Se o usuário não tem permissão específica para BPO_FISCAL, herda do FISCAL
  if (user.role === 'FISCAL') return true;
  const fiscalPerm = user.sectorPermissions?.find((item: any) => item.sector === 'FISCAL');
  if (fiscalPerm) {
    return edit ? fiscalPerm.access === 'EDIT' : ['VIEW', 'EDIT'].includes(fiscalPerm.access);
  }

  return false;
}

export function registerBpoFiscal(
  app: any,
  prisma: any,
  options: {
    onCompanyUpdated?: () => void;
    onClosingUpdated?: () => void;
  }
) {
  const endpoint = (handler: any) => async (req: any, res: any) => {
    try {
      const user = await resolveAuthenticatedUser(prisma, req);
      if (!user) fail(401, 'Sua sessão expirou. Saia e entre novamente.');
      if (!user.active) fail(403, 'Usuário inativo.');
      if (!bpoFiscalAccess(user)) fail(403, 'Sem acesso ao fechamento BPO Fiscal.');
      await handler(req, res, user);
    } catch (error: any) {
      if (!error.status) console.error('Erro no BPO Fiscal:', error);
      res
        .status(error.status || 500)
        .json({ error: error.status ? error.message : 'Não foi possível concluir a operação no BPO Fiscal.' });
    }
  };

  const getPeriod = (query: any) => {
    const now = new Date();
    const defaultYear = now.getUTCFullYear();
    const defaultMonth = now.getUTCMonth() + 1;

    const year = query.year ? Number(query.year) : defaultYear;
    const month = query.month ? Number(query.month) : defaultMonth;

    if (!Number.isInteger(year) || year < 1900 || year > 9999 || !Number.isInteger(month) || month < 1 || month > 12) {
      fail(400, 'Competência inválida.');
    }
    return new Date(Date.UTC(year, month - 1, 1));
  };

  // GET /api/bpo-fiscal-closings
  app.get(
    '/api/bpo-fiscal-closings',
    endpoint(async (req: any, res: any) => {
      const period = getPeriod(req.query);

      const allCompanies = await prisma.company.findMany({
        where: {
          deletedAt: null,
          OR: [
            { hasBpoFiscal: true },
            { activeSectors: { contains: 'BPO_FISCAL' } },
          ],
        },
        include: {
          responsibles: {
            include: {
              user: {
                select: { id: true, name: true, email: true },
              },
            },
          },
        },
        orderBy: [{ code: 'asc' }, { name: 'asc' }],
      });

      const eligibleCompanies = allCompanies.filter((company: any) => {
        const nextMonth = new Date(Date.UTC(period.getUTCFullYear(), period.getUTCMonth() + 1, 1));
        const startOk = !company.obligationStartDate || new Date(company.obligationStartDate) < nextMonth;
        const exitOk = companyExitAllowsPeriod(company, period);
        return startOk && exitOk;
      });

      const companyIds = eligibleCompanies.map((c: any) => c.id);
      let closings = await prisma.closing.findMany({
        where: {
          type: 'BPO_FISCAL',
          referencePeriod: period,
          companyId: { in: companyIds },
        },
      });

      const closingMap = new Map<string, any>(closings.map((cl: any) => [cl.companyId, cl]));
      const toCreate: any[] = [];

      for (const comp of eligibleCompanies) {
        if (!closingMap.has(comp.id)) {
          const cfg = (comp.bpoFiscalConfig as any) || {};
          const initialItems = normalizeBpoFiscalItems(cfg.items, true);
          const totals = computeBpoFiscalTotals(initialItems);

          toCreate.push({
            companyId: comp.id,
            type: 'BPO_FISCAL',
            referencePeriod: period,
            status: 'PENDING',
            columnsData: {
              items: initialItems,
              notes: '',
            },
            dashboardMetrics: {
              totalQuantity: totals.totalQuantity,
              totalAmount: totals.totalAmount,
            },
          });
        }
      }

      if (toCreate.length > 0) {
        await prisma.closing.createMany({ data: toCreate });
        closings = await prisma.closing.findMany({
          where: {
            type: 'BPO_FISCAL',
            referencePeriod: period,
            companyId: { in: companyIds },
          },
        });
      }

      const prevPeriod = new Date(Date.UTC(period.getUTCFullYear(), period.getUTCMonth() - 1, 1));
      const sixMonthsAgo = new Date(Date.UTC(period.getUTCFullYear(), period.getUTCMonth() - 5, 1));

      const [users, recentClosings] = await Promise.all([
        prisma.user.findMany({
          where: { active: true },
          select: { id: true, name: true, email: true, role: true },
          orderBy: { name: 'asc' },
        }),
        prisma.closing.findMany({
          where: {
            type: 'BPO_FISCAL',
            referencePeriod: { gte: sixMonthsAgo, lte: period },
          },
          select: {
            companyId: true,
            referencePeriod: true,
            columnsData: true,
            dashboardMetrics: true,
          },
        }),
      ]);

      const prevMonthKey = prevPeriod.toISOString().slice(0, 7);
      const prevByCompany = new Map<string, any>();
      const historyMap = new Map<string, { totalAmount: number; totalQuantity: number }>();

      for (const rc of recentClosings) {
        const key = new Date(rc.referencePeriod).toISOString().slice(0, 7);
        const rcCols = (rc.columnsData as any) || {};
        const rcItems = Array.isArray(rcCols.items) ? normalizeBpoFiscalItems(rcCols.items, false) : [];
        const rcTotals =
          rcItems.length > 0
            ? computeBpoFiscalTotals(rcItems)
            : {
                totalQuantity: Number((rc.dashboardMetrics as any)?.totalQuantity) || 0,
                totalAmount: Number((rc.dashboardMetrics as any)?.totalAmount) || 0,
              };

        if (key === prevMonthKey) {
          prevByCompany.set(rc.companyId, {
            items: rcItems,
            totalQuantity: rcTotals.totalQuantity,
            totalAmount: rcTotals.totalAmount,
          });
        }

        const bucket = historyMap.get(key) || { totalAmount: 0, totalQuantity: 0 };
        bucket.totalAmount += rcTotals.totalAmount;
        bucket.totalQuantity += rcTotals.totalQuantity;
        historyMap.set(key, bucket);
      }

      const SHORT_MONTHS = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
      const history6m: Array<{
        year: number;
        month: number;
        label: string;
        totalAmount: number;
        totalQuantity: number;
      }> = [];
      for (let offset = 5; offset >= 0; offset--) {
        const d = new Date(Date.UTC(period.getUTCFullYear(), period.getUTCMonth() - offset, 1));
        const key = d.toISOString().slice(0, 7);
        const b = historyMap.get(key) || { totalAmount: 0, totalQuantity: 0 };
        history6m.push({
          year: d.getUTCFullYear(),
          month: d.getUTCMonth() + 1,
          label: `${SHORT_MONTHS[d.getUTCMonth()]}/${String(d.getUTCFullYear()).slice(-2)}`,
          totalAmount: Math.round((b.totalAmount + Number.EPSILON) * 100) / 100,
          totalQuantity: Math.round((b.totalQuantity + Number.EPSILON) * 1000) / 1000,
        });
      }

      const closingsByCompany = new Map<string, any>(closings.map((cl: any) => [cl.companyId, cl]));
      let grandTotalAmount = 0;
      let grandTotalQuantity = 0;

      const rows = eligibleCompanies.map((company: any) => {
        const closing = closingsByCompany.get(company.id) || null;
        const resp =
          company.responsibles?.find((r: any) => r.sector === 'BPO_FISCAL')?.user ||
          company.responsibles?.find((r: any) => r.sector === 'FISCAL')?.user ||
          company.responsibles?.find((r: any) => !r.sector)?.user ||
          null;

        const cols = (closing?.columnsData as any) || {};
        const items = normalizeBpoFiscalItems(cols.items || (company.bpoFiscalConfig as any)?.items, false);
        const totals = computeBpoFiscalTotals(items);
        const prevInfo = prevByCompany.get(company.id) || null;

        grandTotalAmount += totals.totalAmount;
        grandTotalQuantity += totals.totalQuantity;

        return {
          id: closing?.id || company.id,
          closingId: closing?.id,
          companyId: company.id,
          company: {
            ...company,
            code: formatCompanyCode(company.code) || null,
          },
          responsible: resp,
          status: closing?.status || 'PENDING',
          columnsData: {
            ...cols,
            items,
            notes: typeof cols.notes === 'string' ? cols.notes : '',
          },
          totalQuantity: totals.totalQuantity,
          totalAmount: totals.totalAmount,
          prevMonth: prevInfo,
          isSuspended: Boolean(company.isSuspended),
          suspendedReason: company.suspendedReason,
        };
      });

      res.json({
        period: period.toISOString(),
        year: period.getUTCFullYear(),
        month: period.getUTCMonth() + 1,
        total: rows.length,
        grandTotalAmount: Math.round((grandTotalAmount + Number.EPSILON) * 100) / 100,
        grandTotalQuantity: Math.round((grandTotalQuantity + Number.EPSILON) * 1000) / 1000,
        history6m,
        rows,
        users,
      });
    })
  );

  // PUT /api/bpo-fiscal-closings/:id
  app.put(
    '/api/bpo-fiscal-closings/:id',
    endpoint(async (req: any, res: any, user: any) => {
      if (!bpoFiscalAccess(user, true)) {
        fail(403, 'Você não possui permissão para editar o fechamento do BPO Fiscal.');
      }

      const { id } = req.params;
      const { items, notes, status, syncConfig = true } = req.body || {};

      const closing = await prisma.closing.findUnique({
        where: { id },
        include: { company: true },
      });

      if (!closing || closing.type !== 'BPO_FISCAL') {
        fail(404, 'Fechamento BPO Fiscal não encontrado.');
      }

      if (closing.company.isSuspended) {
        fail(403, 'Esta empresa está com os serviços suspensos e seu fechamento está bloqueado.');
      }

      const currentData = (closing.columnsData as any) || {};
      const nextItems =
        items !== undefined
          ? normalizeBpoFiscalItems(items, false)
          : normalizeBpoFiscalItems(currentData.items, false);
      const nextNotes = notes !== undefined ? String(notes ?? '') : String(currentData.notes ?? '');
      const totals = computeBpoFiscalTotals(nextItems);

      // Sincroniza os valores fixos / unitários no cadastro da empresa para os próximos meses
      if (items !== undefined && syncConfig !== false) {
        const existingCfg = (closing.company.bpoFiscalConfig as any) || {};
        const templateItems = normalizeBpoFiscalItems(nextItems, true);
        await prisma.company.update({
          where: { id: closing.companyId },
          data: {
            bpoFiscalConfig: {
              ...existingCfg,
              items: templateItems,
            },
          },
        });
        if (options.onCompanyUpdated) options.onCompanyUpdated();
      }

      let nextStatus = closing.status;
      if (typeof status === 'string' && ['PENDING', 'IN_PROGRESS', 'COMPLETED', 'NOT_APPLICABLE'].includes(status)) {
        nextStatus = status;
      } else if (nextStatus === 'PENDING' && totals.totalQuantity > 0) {
        nextStatus = 'IN_PROGRESS';
      }

      const updatedData = {
        ...currentData,
        items: nextItems,
        notes: nextNotes,
      };

      const updatedClosing = await prisma.closing.update({
        where: { id },
        data: {
          columnsData: updatedData,
          dashboardMetrics: {
            totalQuantity: totals.totalQuantity,
            totalAmount: totals.totalAmount,
          },
          status: nextStatus,
        },
      });

      if (options.onClosingUpdated) options.onClosingUpdated();

      res.json({
        success: true,
        closing: updatedClosing,
        totalQuantity: totals.totalQuantity,
        totalAmount: totals.totalAmount,
      });
    })
  );
}
