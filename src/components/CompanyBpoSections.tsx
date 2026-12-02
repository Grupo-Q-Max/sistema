import { DollarSign, Plus, Receipt, Trash2 } from 'lucide-react';
import { DEFAULT_BPO_FISCAL_ITEMS, type BpoFiscalItem } from '../config/bpoFiscal';
import type { BpoBankAccount } from '../shared/types';

export interface CompanyBpoSectionsProps {
  hasBpo: boolean;
  onHasBpoChange: (checked: boolean) => void;
  bpoSystemName: string;
  onBpoSystemNameChange: (val: string) => void;
  bpoSystemUser: string;
  onBpoSystemUserChange: (val: string) => void;
  bpoSystemPass: string;
  onBpoSystemPassChange: (val: string) => void;
  bpoBankPhone: string;
  onBpoBankPhoneChange: (val: string) => void;
  bpoImplementation: string;
  onBpoImplementationChange: (val: string) => void;
  bpoCostCenter: string;
  onBpoCostCenterChange: (val: string) => void;
  bpoBanks: BpoBankAccount[];
  onBpoBanksChange: (banks: BpoBankAccount[]) => void;

  hasBpoFiscal: boolean;
  onHasBpoFiscalChange: (checked: boolean) => void;
  bpoFiscalItems: BpoFiscalItem[];
  onBpoFiscalItemsChange: (items: BpoFiscalItem[]) => void;
}

export function CompanyBpoSections({
  hasBpo,
  onHasBpoChange,
  bpoSystemName,
  onBpoSystemNameChange,
  bpoSystemUser,
  onBpoSystemUserChange,
  bpoSystemPass,
  onBpoSystemPassChange,
  bpoBankPhone,
  onBpoBankPhoneChange,
  bpoImplementation,
  onBpoImplementationChange,
  bpoCostCenter,
  onBpoCostCenterChange,
  bpoBanks,
  onBpoBanksChange,
  hasBpoFiscal,
  onHasBpoFiscalChange,
  bpoFiscalItems,
  onBpoFiscalItemsChange,
}: CompanyBpoSectionsProps) {
  return (
    <>
      {/* SEÇÃO 7: BPO FINANCEIRO */}
      <div className="form-section">
        <div className="form-section-title" style={{ color: '#22d3ee' }}>
          <DollarSign size={15} />
          <span>7. BPO Financeiro</span>
        </div>

        <div style={{ padding: '12px', background: 'rgba(6, 182, 212, 0.08)', borderRadius: '8px', border: '1px solid rgba(6, 182, 212, 0.25)', marginBottom: '14px' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontWeight: 600, color: '#67e8f9' }}>
            <input
              type="checkbox"
              checked={hasBpo}
              onChange={(e) => onHasBpoChange(e.target.checked)}
              style={{ accentColor: '#06b6d4', width: 16, height: 16 }}
            />
            <span>Cliente possui contratação de BPO Financeiro</span>
          </label>
        </div>

        {hasBpo && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div className="grid-3">
              <div className="input-field">
                <label>Sistema Financeiro</label>
                <input
                  type="text"
                  placeholder="Ex: Conta Azul, Omie, Bling..."
                  value={bpoSystemName}
                  onChange={(e) => onBpoSystemNameChange(e.target.value)}
                />
              </div>

              <div className="input-field">
                <label>Usuário Sistema</label>
                <input
                  type="text"
                  placeholder="Login / E-mail de acesso"
                  value={bpoSystemUser}
                  onChange={(e) => onBpoSystemUserChange(e.target.value)}
                />
              </div>

              <div className="input-field">
                <label>Senha Sistema</label>
                <input
                  type="password"
                  placeholder="Senha de acesso"
                  value={bpoSystemPass}
                  onChange={(e) => onBpoSystemPassChange(e.target.value)}
                />
              </div>
            </div>

            <div className="grid-3">
              <div className="input-field">
                <label>Cel Banco (Aparelho)</label>
                <input
                  type="text"
                  placeholder="Ex: (11) 99999-9999 - Cel 01"
                  value={bpoBankPhone}
                  onChange={(e) => onBpoBankPhoneChange(e.target.value)}
                />
              </div>

              <div className="input-field">
                <label>Implantação</label>
                <select
                  value={bpoImplementation}
                  onChange={(e) => onBpoImplementationChange(e.target.value)}
                >
                  <option value="SIM">SIM</option>
                  <option value="NÃO">NÃO</option>
                  <option value="OBSERVAÇÃO">OBSERVAÇÃO</option>
                </select>
              </div>

              <div className="input-field">
                <label>Centro de Custo</label>
                <select
                  value={bpoCostCenter}
                  onChange={(e) => onBpoCostCenterChange(e.target.value)}
                >
                  <option value="SIM">SIM</option>
                  <option value="N/A">N/A</option>
                </select>
              </div>
            </div>

            <div style={{ background: 'rgba(30, 41, 59, 0.5)', padding: '12px', borderRadius: '8px', border: '1px solid rgba(255, 255, 255, 0.08)' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                <span style={{ fontSize: '13px', fontWeight: 600, color: '#38bdf8' }}>
                  Contas Bancárias ({bpoBanks.length})
                </span>
                <button
                  type="button"
                  onClick={() =>
                    onBpoBanksChange([
                      ...bpoBanks,
                      { id: String(Date.now()), bank: '', agency: '', account: '', user: '', pass: '' },
                    ])
                  }
                  style={{ background: 'none', border: 'none', color: '#38bdf8', cursor: 'pointer', fontSize: '12px', display: 'flex', alignItems: 'center', gap: '4px' }}
                >
                  <Plus size={14} /> Adicionar Banco
                </button>
              </div>

              {bpoBanks.map((b, idx) => (
                <div key={b.id || idx} style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr 1fr 1fr auto', gap: '6px', marginBottom: '6px', alignItems: 'center' }}>
                  <input
                    type="text"
                    placeholder="Banco"
                    value={b.bank}
                    onChange={(e) => {
                      const list = [...bpoBanks];
                      list[idx] = { ...list[idx], bank: e.target.value };
                      onBpoBanksChange(list);
                    }}
                    style={{ padding: '4px 6px', fontSize: '11px' }}
                  />
                  <input
                    type="text"
                    placeholder="Agência"
                    value={b.agency}
                    onChange={(e) => {
                      const list = [...bpoBanks];
                      list[idx] = { ...list[idx], agency: e.target.value };
                      onBpoBanksChange(list);
                    }}
                    style={{ padding: '4px 6px', fontSize: '11px' }}
                  />
                  <input
                    type="text"
                    placeholder="C.C"
                    value={b.account}
                    onChange={(e) => {
                      const list = [...bpoBanks];
                      list[idx] = { ...list[idx], account: e.target.value };
                      onBpoBanksChange(list);
                    }}
                    style={{ padding: '4px 6px', fontSize: '11px' }}
                  />
                  <input
                    type="text"
                    placeholder="Usuário"
                    value={b.user}
                    onChange={(e) => {
                      const list = [...bpoBanks];
                      list[idx] = { ...list[idx], user: e.target.value };
                      onBpoBanksChange(list);
                    }}
                    style={{ padding: '4px 6px', fontSize: '11px' }}
                  />
                  <input
                    type="password"
                    placeholder="Senha"
                    value={b.pass}
                    onChange={(e) => {
                      const list = [...bpoBanks];
                      list[idx] = { ...list[idx], pass: e.target.value };
                      onBpoBanksChange(list);
                    }}
                    style={{ padding: '4px 6px', fontSize: '11px' }}
                  />
                  <button
                    type="button"
                    onClick={() => onBpoBanksChange(bpoBanks.filter((_, i) => i !== idx))}
                    style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer' }}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* SEÇÃO 8: BPO FISCAL */}
      <div className="form-section">
        <div className="form-section-title" style={{ color: '#34d399' }}>
          <Receipt size={15} />
          <span>8. BPO Fiscal</span>
        </div>

        <div style={{ padding: '12px', background: 'rgba(16, 185, 129, 0.08)', borderRadius: '8px', border: '1px solid rgba(16, 185, 129, 0.25)', marginBottom: '14px' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontWeight: 600, color: '#6ee7b7' }}>
            <input
              type="checkbox"
              checked={hasBpoFiscal}
              onChange={(e) => {
                const checked = e.target.checked;
                onHasBpoFiscalChange(checked);
                if (checked && bpoFiscalItems.length === 0) {
                  onBpoFiscalItemsChange(DEFAULT_BPO_FISCAL_ITEMS.map((item) => ({ ...item })));
                }
              }}
              style={{ accentColor: '#10b981', width: 16, height: 16 }}
            />
            <span>Cliente possui contratação de BPO Fiscal (habilita na aba Fechamento BPO Fiscal)</span>
          </label>
        </div>

        {hasBpoFiscal && (
          <div style={{ background: 'rgba(30, 41, 59, 0.5)', padding: '12px', borderRadius: '8px', border: '1px solid rgba(255, 255, 255, 0.08)' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
              <div>
                <span style={{ fontSize: '13px', fontWeight: 600, color: '#34d399', display: 'block' }}>
                  Tabela Padrão de Cobrança ({bpoFiscalItems.length} itens)
                </span>
                <span style={{ fontSize: '11px', color: '#94a3b8' }}>
                  Os valores fixos e unitários ficam salvos aqui; todo mês no fechamento basta alterar a quantidade.
                </span>
              </div>
              <button
                type="button"
                onClick={() =>
                  onBpoFiscalItemsChange([
                    ...bpoFiscalItems,
                    {
                      id: `item-${Date.now()}`,
                      description: '',
                      quantity: 0,
                      unitValue: 0,
                      isFixed: false,
                      fixedValue: 0,
                    },
                  ])
                }
                style={{ background: 'none', border: 'none', color: '#34d399', cursor: 'pointer', fontSize: '12px', display: 'flex', alignItems: 'center', gap: '4px', fontWeight: 600 }}
              >
                <Plus size={14} /> Adicionar Item
              </button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '2fr 1.2fr 1.2fr auto', gap: '6px', marginBottom: '6px', fontSize: '11px', fontWeight: 600, color: '#94a3b8', padding: '0 2px' }}>
              <span>Descrição</span>
              <span>Tipo de Cálculo</span>
              <span>Valor Fixo / Unitário (R$)</span>
              <span />
            </div>

            {bpoFiscalItems.map((item, idx) => (
              <div key={item.id || idx} style={{ display: 'grid', gridTemplateColumns: '2fr 1.2fr 1.2fr auto', gap: '6px', marginBottom: '6px', alignItems: 'center' }}>
                <input
                  type="text"
                  placeholder="Ex: CONTRATO, AVULSA NFE..."
                  value={item.description}
                  onChange={(e) => {
                    const list = [...bpoFiscalItems];
                    list[idx] = { ...list[idx], description: e.target.value };
                    onBpoFiscalItemsChange(list);
                  }}
                  style={{ padding: '6px 8px', fontSize: '12px' }}
                />
                <select
                  value={item.isFixed ? 'FIXED' : 'UNIT'}
                  onChange={(e) => {
                    const isFixed = e.target.value === 'FIXED';
                    const list = [...bpoFiscalItems];
                    list[idx] = {
                      ...list[idx],
                      isFixed,
                      fixedValue: isFixed ? (list[idx].fixedValue || list[idx].unitValue) : 0,
                      unitValue: isFixed ? 0 : (list[idx].unitValue || list[idx].fixedValue),
                    };
                    onBpoFiscalItemsChange(list);
                  }}
                  style={{ padding: '6px 8px', fontSize: '12px' }}
                >
                  <option value="FIXED">Valor Fixo (Contrato)</option>
                  <option value="UNIT">Valor Unitário (× Qtde)</option>
                </select>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  placeholder="0,00"
                  value={item.isFixed ? item.fixedValue : item.unitValue}
                  onChange={(e) => {
                    const val = Number(e.target.value) || 0;
                    const list = [...bpoFiscalItems];
                    list[idx] = item.isFixed
                      ? { ...list[idx], fixedValue: val, unitValue: 0 }
                      : { ...list[idx], unitValue: val, fixedValue: 0 };
                    onBpoFiscalItemsChange(list);
                  }}
                  style={{ padding: '6px 8px', fontSize: '12px' }}
                />
                <button
                  type="button"
                  onClick={() => onBpoFiscalItemsChange(bpoFiscalItems.filter((_, i) => i !== idx))}
                  disabled={bpoFiscalItems.length <= 1}
                  style={{ background: 'none', border: 'none', color: bpoFiscalItems.length <= 1 ? '#475569' : '#ef4444', cursor: bpoFiscalItems.length <= 1 ? 'not-allowed' : 'pointer' }}
                  title="Remover item"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
