import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildMyDayItems } from '../src/config/myDay';

describe('Meu Dia — Priorização e Agrupamento por Analista', () => {
  it('ordena corretamente DTE urgente, Pendências, Certificados vencendo e Fechamentos em aberto', () => {
    const ref = new Date(2026, 11, 10); // 10/12/2026
    const { items, counts } = buildMyDayItems({
      referenceDate: ref,
      columnLabelMap: { 'FISCAL:mit': 'MIT', mit: 'MIT' },
      companies: [
        {
          id: 'c1',
          code: '10',
          name: 'Empresa Alfa',
          cnpj: '11222333000144',
          hasClientCertificate: true,
          certificateType: 'A1',
          certificateExpiration: '14/12/2026', // +4d -> CRITICAL
          targetProxyDate: '22/12/2026', // +12d -> HIGH
        },
        {
          id: 'c2',
          code: '20',
          name: 'Empresa Beta',
          cnpj: '99888777000166',
        },
      ],
      closings: [
        {
          id: 'cl1',
          companyId: 'c1',
          type: 'FISCAL',
          status: 'IN_PROGRESS',
          columnsData: { mit: { status: 'PENDENCIA', reason: 'Falta extrato' } },
          company: { id: 'c1', code: '10', name: 'Empresa Alfa' },
        },
        {
          id: 'cl2',
          companyId: 'c2',
          type: 'DP',
          status: 'PENDING',
          columnsData: {},
          company: { id: 'c2', code: '20', name: 'Empresa Beta' },
        },
        {
          id: 'cl3',
          companyId: 'c2',
          type: 'CONTABIL',
          status: 'COMPLETED',
          columnsData: {},
          company: { id: 'c2', code: '20', name: 'Empresa Beta' },
        },
      ],
      dteNotifications: [
        {
          id: 'd1',
          companyId: 'c1',
          companyName: 'Empresa Alfa',
          agency: 'Receita Federal',
          subject: 'Termo de Intimação',
          deadlineDate: '2026-12-12T00:00:00.000Z', // +2d -> CRITICAL
          status: 'PENDENTE',
        },
      ],
    });

    assert.equal(counts.total, 5);
    assert.equal(counts.dte, 1);
    assert.equal(counts.pendencies, 1);
    assert.equal(counts.expirations, 2);
    assert.equal(counts.closings, 1); // COMPLETED não entra
    assert.equal(counts.critical, 3); // DTE (+2d), Pendência MIT, Certificado (+4d)

    // Ordem de prioridade: DTE -> PENDENCY -> EXPIRATION (CRITICAL) -> EXPIRATION (HIGH) -> CLOSING (HIGH)
    assert.equal(items[0].category, 'DTE');
    assert.equal(items[1].category, 'PENDENCY');
    assert.match(items[1].title, /MIT/);
    assert.equal(items[1].subtitle, 'Falta extrato');
    assert.equal(items[2].category, 'EXPIRATION');
    assert.equal(items[2].priority, 'CRITICAL');
    assert.ok(items[2].whatsappMessage && items[2].whatsappMessage.includes('Empresa Alfa'));
    assert.equal(items[3].category, 'EXPIRATION');
    assert.equal(items[3].priority, 'HIGH');
    assert.equal(items[4].category, 'CLOSING');
    assert.equal(items[4].sector, 'DP');
  });
});
