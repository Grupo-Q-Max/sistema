import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildExpirationWhatsAppMessage,
  classifyExpirationBucket,
  collectExpirationAlerts,
} from '../src/config/expirationAlerts';

describe('Alertas de Vencimento — Certificados e Procurações', () => {
  it('classifica corretamente as faixas (vencido, <=7d, 8-15d, 16-30d, >30d)', () => {
    assert.equal(classifyExpirationBucket(-5), 'EXPIRED');
    assert.equal(classifyExpirationBucket(0), 'DAYS_7');
    assert.equal(classifyExpirationBucket(7), 'DAYS_7');
    assert.equal(classifyExpirationBucket(8), 'DAYS_15');
    assert.equal(classifyExpirationBucket(15), 'DAYS_15');
    assert.equal(classifyExpirationBucket(16), 'DAYS_30');
    assert.equal(classifyExpirationBucket(30), 'DAYS_30');
    assert.equal(classifyExpirationBucket(31), null);
  });

  it('agrupa vencimentos de certificados e procurações ignorando empresas inativas ou suspensas', () => {
    const ref = new Date(2026, 11, 10); // 10/12/2026
    const companies = [
      {
        id: 'c1',
        code: '10',
        name: 'Empresa Alfa',
        cnpj: '11222333000144',
        hasClientCertificate: true,
        certificateType: 'A1',
        certificateExpiration: '05/12/2026', // vencido (-5d)
        targetProxyDate: '15/12/2026', // +5d (DAYS_7)
        fgtsProxyDate: '22/12/2026', // +12d (DAYS_15)
        decProxyDate: '05/01/2027', // +26d (DAYS_30)
        empregadorProxyDate: '20/02/2027', // > 30d (ignorado)
      },
      {
        id: 'c2',
        code: '20',
        name: 'Empresa Inativa',
        cnpj: '99888777000166',
        exitDate: '2026-11-01',
        hasClientCertificate: true,
        certificateExpiration: '01/12/2026',
      },
      {
        id: 'c3',
        code: '30',
        name: 'Empresa Suspensa',
        cnpj: '55444333000122',
        isSuspended: true,
        hasClientCertificate: true,
        certificateExpiration: '01/12/2026',
      },
    ];

    const summary = collectExpirationAlerts(companies, ref);
    assert.equal(summary.total, 4);
    assert.equal(summary.expired, 1);
    assert.equal(summary.days7, 1);
    assert.equal(summary.days15, 1);
    assert.equal(summary.days30, 1);
    assert.equal(summary.items[0].bucket, 'EXPIRED');
    assert.equal(summary.items[0].documentLabel, 'Certificado Digital (A1)');
    assert.equal(summary.items[1].documentLabel, 'Procuração Receita Federal (e-CAC)');
  });

  it('monta mensagem pronta de cobrança no WhatsApp com texto adequado para vencido e a vencer', () => {
    const expiredMsg = buildExpirationWhatsAppMessage({
      id: '1',
      companyId: 'c1',
      companyCode: '00010',
      companyName: 'Empresa Alfa',
      cnpj: '11222333000144',
      category: 'CERTIFICADO',
      documentLabel: 'Certificado Digital (A1)',
      expirationDateRaw: '05/12/2026',
      expirationDateBr: '05/12/2026',
      daysRemaining: -5,
      bucket: 'EXPIRED',
    });

    assert.match(expiredMsg, /Empresa Alfa/);
    assert.match(expiredMsg, /Certificado Digital \(A1\)/);
    assert.match(expiredMsg, /venceu em \*05\/12\/2026\*/);

    const upcomingMsg = buildExpirationWhatsAppMessage({
      id: '2',
      companyId: 'c1',
      companyCode: '00010',
      companyName: 'Empresa Alfa',
      cnpj: '11222333000144',
      category: 'PROCURACAO',
      documentLabel: 'Procuração Receita Federal (e-CAC)',
      expirationDateRaw: '15/12/2026',
      expirationDateBr: '15/12/2026',
      daysRemaining: 5,
      bucket: 'DAYS_7',
    });

    assert.match(upcomingMsg, /vence em \*15\/12\/2026\* \(em 5 dias\)/);
    assert.match(upcomingMsg, /procuração eletrônica/i);
  });
});
