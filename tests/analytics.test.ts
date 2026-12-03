import assert from 'node:assert/strict';
import {test} from 'node:test';
import {invalidateAnalyticsCache, registerAnalytics} from '../server/analytics';
import {latestOpenPeriod} from '../src/config/competenceCalendar';
import {computeInstallmentsProgressForPeriods} from '../src/config/installments';

test('o painel agrega todos os lotes e compartilha consultas simultâneas do mesmo escopo', async () => {
  const period = latestOpenPeriod();
  const previousPeriod = new Date(Date.UTC(period.getUTCFullYear(), period.getUTCMonth() - 1, 1));
  const outsideScope = Array.from({length: 499}, (_, i) => ({
    id: String(i).padStart(4, '0'),
    companyId: String(i),
    referencePeriod: period,
    type: 'FISCAL',
    status: 'COMPLETED',
  }));
  const closings = [
    ...outsideScope,
    {id: '0499', companyId: 'visible', referencePeriod: period, type: 'DP', status: 'IN_PROGRESS', dashboardMetrics: {employees: '7'}},
    {id: '0500', companyId: 'visible', referencePeriod: period, type: 'FISCAL', status: 'COMPLETED'},
    {id: '0501', companyId: 'visible', referencePeriod: previousPeriod, type: 'FISCAL', status: 'NOT_APPLICABLE'},
  ];

  const pageBoundaries: (string | undefined)[] = [];
  const prisma = {
    company: {findMany: async () => [{id: 'visible', taxRegime: 'SIMPLES_NACIONAL'}]},
    closing: {
      findMany: async ({where, take, orderBy}: any) => {
        assert.deepEqual(orderBy, {id: 'asc'});
        assert.equal(take, 500);
        const afterId = where.id?.gt;
        pageBoundaries.push(afterId);
        return closings.filter(row => !afterId || row.id > afterId).slice(0, take);
      },
    },
    installmentPlan: {findMany: async () => []},
    installmentSetting: {findUnique: async () => null},
    user: {count: async () => 0},
  };

  let handler!: (req: any, res: any) => Promise<void>;
  registerAnalytics({get: (_path: string, callback: typeof handler) => {handler = callback;}}, prisma);
  const request = async () => {
    let body: any;
    await handler({query: {months: '3'}}, {
      json: (value: unknown) => {body = value;},
      status: (code: number) => assert.fail('Resposta HTTP inesperada: ' + code),
    });
    return body;
  };

  try {
    const [first, second] = await Promise.all([request(), request()]);
    assert.deepEqual(pageBoundaries, [undefined, '0499']);
    assert.deepEqual(first, second);
    assert.deepEqual(first, await request());
    assert.equal(pageBoundaries.length, 2);

    const current = first.timeline.at(-1);
    const previous = first.timeline.at(-2);
    assert.equal(current.active, 1);
    assert.equal(current.employees, 7);
    assert.deepEqual(current.sectors.FISCAL, {completed: 1, inProgress: 0, pending: 0, total: 1, percent: 100});
    assert.deepEqual(current.sectors.DP, {completed: 0, inProgress: 1, pending: 0, total: 1, percent: 0});
    assert.equal(previous.active, 1);
    assert.equal(previous.sectors.FISCAL.total, 0);
  } finally {
    invalidateAnalyticsCache();
  }
});

test('o parcelamento mantém pagamentos, atrasos anteriores e o escopo em várias competências', () => {
  const january = new Date(Date.UTC(2025, 0, 1));
  const february = new Date(Date.UTC(2025, 1, 1));
  const march = new Date(Date.UTC(2025, 2, 1));
  const paidPlan = {
    companyId: 'visible', totalAmount: '200.00', status: 'QUITADO', installmentCount: 2, startsAt: january,
  };
  const plans = [
    paidPlan,
    {
      companyId: 'visible', totalAmount: '100.00', status: 'ATIVO', installmentCount: 1, startsAt: january,
      payments: [{installmentNumber: 1, status: 'OVERDUE'}],
    },
    {...paidPlan, companyId: 'outside-scope'},
  ];
  const progress = computeInstallmentsProgressForPeriods(
    plans, {closingLinkMode: 'COMPETENCE'}, [january, february, march], new Set(['visible'])
  );

  assert.deepEqual(progress.map(({total, completed, inProgress, pending, percent, totalFields}) =>
    [total, completed, inProgress, pending, percent, totalFields]
  ), [
    [1, 0, 1, 0, 50, 2],
    [1, 0, 1, 0, 100, 1],
    [1, 0, 0, 1, 0, 1],
  ]);
});
