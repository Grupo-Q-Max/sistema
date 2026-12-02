import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeBpoFiscalItemAmount,
  computeBpoFiscalTotals,
  normalizeBpoFiscalItems,
  toNumber,
} from '../src/config/bpoFiscal';

describe('BPO Fiscal — Cálculos e Normalização', () => {
  it('calcula exatamente o quadro padrão (Contrato fixo + Avulsas unitárias)', () => {
    const items = normalizeBpoFiscalItems([
      { id: '1', description: 'CONTRATO', quantity: 10, unitValue: 0, isFixed: true, fixedValue: 150 },
      { id: '2', description: 'AVULSA NFE', quantity: 1, unitValue: 15, isFixed: false, fixedValue: 0 },
      { id: '3', description: 'AVULSA NFS', quantity: 1, unitValue: 10, isFixed: false, fixedValue: 0 },
    ]);

    assert.equal(computeBpoFiscalItemAmount(items[0]), 150);
    assert.equal(computeBpoFiscalItemAmount(items[1]), 15);
    assert.equal(computeBpoFiscalItemAmount(items[2]), 10);

    const totals = computeBpoFiscalTotals(items);
    assert.equal(totals.totalQuantity, 12);
    assert.equal(totals.totalAmount, 175);
  });

  it('zera quantidades na virada do mês preservando valores fixos e unitários', () => {
    const currentMonth = normalizeBpoFiscalItems([
      { id: '1', description: 'CONTRATO', quantity: 10, unitValue: 0, isFixed: true, fixedValue: 200 },
      { id: '2', description: 'AVULSA NFE', quantity: 5, unitValue: 18.5, isFixed: false, fixedValue: 0 },
    ]);

    const nextMonthTemplate = normalizeBpoFiscalItems(currentMonth, true);
    assert.deepEqual(
      nextMonthTemplate.map((i) => i.quantity),
      [0, 0]
    );
    assert.equal(nextMonthTemplate[0].fixedValue, 200);
    assert.equal(nextMonthTemplate[0].unitValue, 0);
    assert.equal(nextMonthTemplate[1].unitValue, 18.5);
  });

  it('converte números no formato brasileiro e evita valores negativos', () => {
    assert.equal(toNumber('1.234,56'), 1234.56);
    assert.equal(toNumber('150,00'), 150);
    assert.equal(toNumber(''), 0);

    const items = normalizeBpoFiscalItems([
      { id: '1', description: 'AVULSA', quantity: -5, unitValue: -10, isFixed: false, fixedValue: 0 },
    ]);
    assert.equal(items[0].quantity, 0);
    assert.equal(items[0].unitValue, 0);
    assert.equal(computeBpoFiscalItemAmount(items[0]), 0);
  });
});
