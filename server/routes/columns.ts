import { ACCOUNTING_COLUMNS } from '../../src/config/accountingColumns';

export interface ColumnRoutesDeps {
  resolveColumnKey: (col: any) => string | null;
  validateFieldConfig: (cfg: any) => string | null;
  effectiveFieldConfig: (col: any) => { options: any[] };
  validateVisibility: (cfg: any) => string | null;
  validatePopup: (cfg: any) => string | null;
  invalidateDashboardCache: () => void;
  broadcastRealtimeEvent: (type: string, payload: any) => void;
}

export function registerColumnRoutes(app: any, prisma: any, deps: ColumnRoutesDeps) {
  const {
    resolveColumnKey,
    validateFieldConfig,
    effectiveFieldConfig,
    validateVisibility,
    validatePopup,
    invalidateDashboardCache,
    broadcastRealtimeEvent,
  } = deps;

  app.get('/api/columns', async (_req: any, res: any) => {
    try {
      const columns = await prisma.departmentColumn.findMany({
        orderBy: { orderIndex: 'asc' },
      });
      res.json(columns.map((col: any) => ({ ...col, columnKey: resolveColumnKey(col) })));
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: 'Erro ao buscar colunas' });
    }
  });

  app.post('/api/columns', async (req: any, res: any) => {
    try {
      const {
        department,
        name,
        inputType = 'TEXT',
        replicates = false,
        countsProgress = false,
        isEditable = true,
        orderIndex,
        popupConfig,
        visibilityConfig,
        fieldConfig,
        isActive,
      } = req.body;

      if (fieldConfig !== undefined) {
        const error = validateFieldConfig(fieldConfig);
        if (error) return res.status(400).json({ error });
      }
      if (inputType === 'SELECT' && !effectiveFieldConfig({ department, name, fieldConfig }).options.length) {
        return res.status(400).json({ error: 'Informe as opções da lista.' });
      }
      if (visibilityConfig !== undefined) {
        const error = validateVisibility(visibilityConfig);
        if (error) return res.status(400).json({ error });
      }
      if (popupConfig !== undefined) {
        const error = validatePopup(popupConfig);
        if (error) return res.status(400).json({ error });
      }

      if (!department || !name) {
        return res.status(400).json({ error: 'Departamento e Nome são obrigatórios' });
      }

      let nextOrder = orderIndex;
      if (nextOrder === undefined) {
        const last = await prisma.departmentColumn.findFirst({
          where: { department },
          orderBy: { orderIndex: 'desc' },
        });
        nextOrder = (last?.orderIndex ?? 0) + 1;
      }

      const key = resolveColumnKey({ department, name, inputType });
      if (key) {
        const existing = await prisma.departmentColumn.findMany({ where: { department } });
        if (existing.some((col: any) => resolveColumnKey(col) === key)) {
          return res.status(400).json({ error: 'Já existe uma coluna vinculada a este campo do setor.' });
        }
      }

      const column = await prisma.departmentColumn.create({
        data: {
          department,
          name,
          inputType,
          columnKey: key,
          isActive: isActive !== false,
          ...(fieldConfig !== undefined ? { fieldConfig } : {}),
          ...(visibilityConfig !== undefined ? { visibilityConfig } : {}),
          ...(popupConfig !== undefined ? { popupConfig } : {}),
          replicates: Boolean(replicates),
          countsProgress: Boolean(countsProgress),
          isEditable: Boolean(isEditable),
          orderIndex: Number(nextOrder),
        },
      });

      invalidateDashboardCache();
      res.status(201).json(column);
    } catch (error) {
      console.error('Erro ao criar coluna:', error);
      res.status(500).json({ error: 'Erro ao criar coluna' });
    }
  });

  app.put('/api/columns/:id', async (req: any, res: any) => {
    try {
      const { id } = req.params;
      const {
        department,
        name,
        inputType,
        replicates,
        countsProgress,
        isEditable,
        orderIndex,
        popupConfig,
        visibilityConfig,
        fieldConfig,
        isActive,
      } = req.body;

      const existing = await prisma.departmentColumn.findUnique({ where: { id } });
      if (!existing) return res.status(404).json({ error: 'Coluna não encontrada.' });
      const stableKey = resolveColumnKey(existing);

      if (existing.department === 'CONTABIL' && stableKey) {
        const template = ACCOUNTING_COLUMNS.find((column) => column.key === stableKey);
        if (department !== undefined && department !== 'CONTABIL') {
          return res.status(400).json({ error: 'Mantenha o setor Contábil deste campo anual.' });
        }
        if (template && inputType !== undefined && inputType !== template.inputType) {
          return res.status(400).json({ error: 'Mantenha o tipo original deste campo contábil.' });
        }
      }

      if (
        ['FISCAL', 'CUSHMAN'].includes(existing.department) &&
        stableKey &&
        existing.inputType === 'POPUP' &&
        ((department !== undefined && department !== existing.department) ||
          (inputType !== undefined && inputType !== 'POPUP'))
      ) {
        return res.status(400).json({ error: 'Mantenha o setor e o tipo Popup desta obrigação para preservar seus dados.' });
      }
      if (visibilityConfig !== undefined) {
        const error = validateVisibility(visibilityConfig);
        if (error) return res.status(400).json({ error });
      }
      if (popupConfig !== undefined) {
        const error = validatePopup(popupConfig);
        if (error) return res.status(400).json({ error });
      }
      if (fieldConfig !== undefined) {
        const error = validateFieldConfig(fieldConfig);
        if (error) return res.status(400).json({ error });
      }
      if (
        (inputType ?? existing.inputType) === 'SELECT' &&
        !effectiveFieldConfig({ ...existing, fieldConfig: fieldConfig ?? existing.fieldConfig }).options.length
      ) {
        return res.status(400).json({ error: 'Informe as opções da lista.' });
      }
      if (existing.department === 'DP' && stableKey) {
        if (department !== undefined && department !== 'DP') {
          return res.status(400).json({ error: 'Mantenha esta coluna no DP para preservar seus dados.' });
        }
        const fixedTypes: Record<string, string> = {
          dp_reinf_fiscal: 'READONLY',
          dp_qtde_funcionarios: 'NUMBER',
          dp_sd_senha: 'PASSWORD',
        };
        if (fixedTypes[stableKey] && inputType !== undefined && inputType !== fixedTypes[stableKey]) {
          return res.status(400).json({ error: 'O tipo desta coluna DP precisa ser preservado.' });
        }
        if (stableKey === 'dp_reinf_fiscal' && (isEditable === true || countsProgress === true || replicates === true)) {
          return res.status(400).json({ error: 'REINF do Fiscal deve permanecer somente leitura, sem progresso ou replicação no DP.' });
        }
      }

      const data: any = {};
      if (isActive !== undefined) data.isActive = Boolean(isActive);
      if (fieldConfig !== undefined) data.fieldConfig = fieldConfig;
      const nextKey =
        stableKey ||
        resolveColumnKey({
          ...existing,
          department: department ?? existing.department,
          inputType: inputType ?? existing.inputType,
          name: name ?? existing.name,
        });
      if (nextKey) {
        const others = await prisma.departmentColumn.findMany({
          where: { department: department ?? existing.department, id: { not: id } },
        });
        if (others.some((col: any) => resolveColumnKey(col) === nextKey)) {
          return res.status(400).json({ error: 'Já existe uma coluna vinculada a este campo do setor.' });
        }
        data.columnKey = nextKey;
      }
      if (visibilityConfig !== undefined) data.visibilityConfig = visibilityConfig;
      if (popupConfig !== undefined) data.popupConfig = popupConfig;
      if (department !== undefined) data.department = department;
      if (name !== undefined) data.name = name;
      if (inputType !== undefined) data.inputType = inputType;
      if (replicates !== undefined) data.replicates = Boolean(replicates);
      if (countsProgress !== undefined) data.countsProgress = Boolean(countsProgress);
      if (isEditable !== undefined) data.isEditable = Boolean(isEditable);
      if (orderIndex !== undefined) data.orderIndex = Number(orderIndex);

      const column = await prisma.departmentColumn.update({
        where: { id },
        data,
      });

      if (column.department === 'CONTABIL' && column.columnKey?.startsWith('cont_mes_') && data.fieldConfig !== undefined) {
        await prisma.departmentColumn.updateMany({
          where: { department: 'CONTABIL', columnKey: { startsWith: 'cont_mes_' }, id: { not: column.id } },
          data: { fieldConfig: data.fieldConfig },
        });
      }

      invalidateDashboardCache();
      res.json(column);
    } catch (error) {
      console.error('Erro ao atualizar coluna:', error);
      res.status(500).json({ error: 'Erro ao atualizar coluna' });
    }
  });

  app.delete('/api/columns/:id', async (req: any, res: any) => {
    try {
      const { id } = req.params;
      await prisma.departmentColumn.delete({ where: { id } });
      invalidateDashboardCache();
      broadcastRealtimeEvent('COLUMNS_CHANGED', { columnId: id });
      res.json({ success: true, message: 'Coluna excluída com sucesso' });
    } catch (error) {
      console.error('Erro ao excluir coluna:', error);
      res.status(500).json({ error: 'Erro ao excluir coluna' });
    }
  });

  app.post('/api/columns/reorder', async (req: any, res: any) => {
    try {
      const { columnIds } = req.body;
      if (!Array.isArray(columnIds)) {
        return res.status(400).json({ error: 'columnIds deve ser um array' });
      }

      await Promise.all(
        columnIds.map((id: any, idx: number) =>
          typeof id === 'string' && id
            ? prisma.departmentColumn
                .update({
                  where: { id },
                  data: { orderIndex: idx + 1 },
                })
                .catch((e: any) => console.warn(`Falha ao reordenar coluna ${id}:`, e.message))
            : Promise.resolve()
        )
      );

      invalidateDashboardCache();
      broadcastRealtimeEvent('COLUMNS_CHANGED', {});
      res.json({ success: true });
    } catch (error) {
      console.error('Erro ao reordenar colunas:', error);
      res.status(500).json({ error: 'Erro ao reordenar colunas' });
    }
  });
}
