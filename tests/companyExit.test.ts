import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { companyExitAllowsPeriod } from '../src/config/companyExit';

describe('CompanyExit — Regras de Saída de Empresas', () => {
  const oct2026 = new Date(Date.UTC(2026, 9, 1));
  const nov2026 = new Date(Date.UTC(2026, 10, 1));
  const dec2026 = new Date(Date.UTC(2026, 11, 1));

  it('permite qualquer competência quando não há data de saída', () => {
    const company = { exitDate: null, exitMonthHasObligations: false };
    assert.equal(companyExitAllowsPeriod(company, oct2026), true);
    assert.equal(companyExitAllowsPeriod(company, dec2026), true);
  });

  it('bloqueia o mês de saída quando exitMonthHasObligations = false', () => {
    const company = { exitDate: '2026-11-15T00:00:00.000Z', exitMonthHasObligations: false };
    assert.equal(companyExitAllowsPeriod(company, oct2026), true);
    assert.equal(companyExitAllowsPeriod(company, nov2026), false);
    assert.equal(companyExitAllowsPeriod(company, dec2026), false);
  });

  it('permite o mês de saída mas bloqueia o seguinte quando exitMonthHasObligations = true', () => {
    const company = { exitDate: '2026-11-15T00:00:00.000Z', exitMonthHasObligations: true };
    assert.equal(companyExitAllowsPeriod(company, oct2026), true);
    assert.equal(companyExitAllowsPeriod(company, nov2026), true);
    assert.equal(companyExitAllowsPeriod(company, dec2026), false);
  });
});
