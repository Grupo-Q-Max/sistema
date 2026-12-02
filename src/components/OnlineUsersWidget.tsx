import { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { usePresence } from '../hooks/usePresence';
import type { CurrentUser } from '../types/auth';
import './OnlineUsersWidget.css';

interface OnlineUsersWidgetProps {
  currentView: string;
  currentUser?: CurrentUser | null;
  collapsed?: boolean;
}

const VIEW_LABELS: Record<string, string> = {
  dashboard: 'Visão Geral',
  analytics: 'Gráficos e Indicadores',
  closings: 'Fechamento Fiscal',
  'closings-dp': 'Fechamento DP',
  'closings-accounting': 'Fechamento Contábil',
  'closings-bpo': 'BPO Financeiro',
  'closings-bpo-fiscal': 'BPO Fiscal',
  'closings-cushman': 'Fechamento Cushman',
  companies: 'Empresas',
  certificates: 'Certificados',
  suspended: 'Clientes Suspensos',
  logs: 'Logs do Sistema',
  'settings-permissions': 'Permissões',
  'settings-columns': 'Config. Colunas',
  'settings-fiscal-rules': 'Regras Fiscais',
  'settings-catalogs': 'Listas de Cadastro',
  'settings-installments': 'Parcelamentos',
  'settings-data-quality': 'Avisos de Cadastro',
};

const SECTOR_PRETTY: Record<string, string> = {
  FISCAL: 'Fechamento Fiscal',
  DP: 'Fechamento DP',
  CONTABIL: 'Fechamento Contábil',
  BPO: 'BPO Financeiro',
  BPO_FISCAL: 'BPO Fiscal',
  CUSHMAN: 'Fechamento Cushman',
};

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function OnlineUsersWidget({ currentView, currentUser, collapsed = false }: OnlineUsersWidgetProps) {
  const [isOpen, setIsOpen] = useState(false);

  const sectorLabel = VIEW_LABELS[currentView] || currentView || 'Sistema';
  const { activeUsers } = usePresence({
    sector: sectorLabel,
    currentUserId: currentUser?.id,
    enabled: Boolean(currentUser?.id),
  });

  const sortedUsers = useMemo(() => {
    const map = new Map<string, (typeof activeUsers)[number]>();
    for (const u of activeUsers) {
      map.set(u.userId, u);
    }
    return Array.from(map.values()).sort((a, b) => {
      if (a.userId === currentUser?.id) return -1;
      if (b.userId === currentUser?.id) return 1;
      return (a.userName || a.userEmail).localeCompare(b.userName || b.userEmail);
    });
  }, [activeUsers, currentUser?.id]);

  if (!currentUser) return null;

  const count = Math.max(1, sortedUsers.length);

  return (
    <div className={`online-users-widget ${collapsed ? 'online-users-widget--collapsed' : ''}`}>
      <button
        type="button"
        className="online-users-trigger"
        onClick={() => setIsOpen((prev) => !prev)}
        title={`${count} usuário(s) online agora`}
      >
        <span className="online-users-trigger-left">
          <span className="online-dot" />
          {!collapsed && <span>Online agora</span>}
        </span>
        <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          <span className="online-count-pill">{count}</span>
          {!collapsed && (isOpen ? <ChevronUp size={13} /> : <ChevronDown size={13} />)}
        </span>
      </button>

      {isOpen && !collapsed && (
        <div className="online-users-list">
          {sortedUsers.length === 0 ? (
            <div className="online-user-row">
              <div className="online-user-avatar">{getInitials(currentUser.name || currentUser.email)}</div>
              <div className="online-user-meta">
                <span className="online-user-name">{currentUser.name || currentUser.email} (você)</span>
                <span className="online-user-sector">{sectorLabel}</span>
              </div>
            </div>
          ) : (
            sortedUsers.map((u) => {
              const isMe = u.userId === currentUser.id;
              const displayName = u.userName || u.userEmail;
              const where = SECTOR_PRETTY[u.sector] || u.sector || 'Online';
              return (
                <div key={u.userId} className="online-user-row">
                  <div className="online-user-avatar">{getInitials(displayName)}</div>
                  <div className="online-user-meta">
                    <span className="online-user-name">
                      {displayName}
                      {isMe ? ' (você)' : ''}
                    </span>
                    <span className="online-user-sector">{where}</span>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
