import { useState, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, ArrowDownLeft, ArrowUpRight, Search, Filter, Loader2, MessageSquare } from 'lucide-react';
import type { MessageLog } from '../services/api';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { useSessionMessagesQuery, useSessionsQuery } from '../hooks/queries';
import { PageHeader } from '../components/PageHeader';
import './SessionMessages.css';

const TEXT_TYPES = new Set(['text', 'chat']);

export function SessionMessages() {
  const { sessionId = '' } = useParams();
  const navigate = useNavigate();
  const { t } = useTranslation();

  const { data: sessions } = useSessionsQuery();
  const session = sessions?.find(s => s.id === sessionId);
  const connectedNumber = session?.phone || '—';

  useDocumentTitle(t('sessionMessages.title'));

  const [searchQuery, setSearchQuery] = useState('');
  const [directionFilter, setDirectionFilter] = useState<'all' | 'incoming' | 'outgoing'>('all');
  const [page, setPage] = useState(1);
  const limit = 20;

  const { data, isLoading: loading } = useSessionMessagesQuery(sessionId, { page, limit });
  const messages: MessageLog[] = data?.messages ?? [];
  const total: number = data?.total ?? 0;
  const totalPages = Math.ceil(total / limit);

  const filteredMessages = useMemo(
    () =>
      messages.filter(msg => {
        const matchesDirection = directionFilter === 'all' || msg.direction === directionFilter;
        const q = searchQuery.toLowerCase();
        const matchesSearch =
          !q ||
          msg.from.toLowerCase().includes(q) ||
          msg.to.toLowerCase().includes(q) ||
          (msg.body || '').toLowerCase().includes(q);
        return matchesDirection && matchesSearch;
      }),
    [messages, directionFilter, searchQuery],
  );

  const formatTimestamp = (date: string) => new Date(date).toLocaleString();

  const cleanNumber = (value: string) => value.replace(/@c\.us$|@g\.us$|@s\.whatsapp\.net$|@lid$/i, '');

  const renderMessageContent = (msg: MessageLog) => {
    if (TEXT_TYPES.has(msg.type)) {
      return <span className="message-text">{msg.body || '—'}</span>;
    }
    return <span className="media-badge">{t('sessionMessages.mediaPlaceholder', { type: msg.type })}</span>;
  };

  if (loading && messages.length === 0) {
    return (
      <div
        className="session-messages-page"
        style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '400px' }}
      >
        <Loader2 className="animate-spin" size={32} />
      </div>
    );
  }

  return (
    <div className="session-messages-page">
      <button className="btn-back" onClick={() => navigate('/sessions')}>
        <ArrowLeft size={18} />
        {t('common.back')}
      </button>

      <PageHeader
        title={session ? `${session.name}` : t('sessionMessages.title')}
        subtitle={t('sessionMessages.subtitle', { name: session?.name || sessionId })}
        actions={
          <div className="connected-number">
            <span className="connected-label">{t('sessionMessages.connectedNumber')}</span>
            <span className="connected-value">{connectedNumber}</span>
          </div>
        }
      />

      <div className="filters-bar">
        <div className="search-input">
          <Search size={18} />
          <input
            type="text"
            placeholder={t('sessionMessages.searchPlaceholder')}
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
          />
        </div>

        <div className="filter-group">
          <Filter size={16} />
          <select
            value={directionFilter}
            onChange={e => {
              setDirectionFilter(e.target.value as 'all' | 'incoming' | 'outgoing');
              setPage(1);
            }}
          >
            <option value="all">{t('sessionMessages.direction.all')}</option>
            <option value="incoming">{t('sessionMessages.direction.incoming')}</option>
            <option value="outgoing">{t('sessionMessages.direction.outgoing')}</option>
          </select>
        </div>
      </div>

      <div className="messages-table-container">
        <div className="messages-table">
          <div className="table-row header">
            <span>{t('sessionMessages.columns.timestamp')}</span>
            <span>{t('sessionMessages.columns.direction')}</span>
            <span>{t('sessionMessages.columns.from')}</span>
            <span>{t('sessionMessages.columns.to')}</span>
            <span>{t('sessionMessages.columns.type')}</span>
            <span>{t('sessionMessages.columns.message')}</span>
          </div>
          {filteredMessages.length === 0 ? (
            <div className="empty-table-state">
              <MessageSquare size={48} strokeWidth={1} />
              <h3>{t('sessionMessages.empty.title')}</h3>
              <p>{t('sessionMessages.empty.description')}</p>
            </div>
          ) : (
            filteredMessages.map(msg => (
              <div key={msg.id} className="table-row">
                <span className="timestamp">{formatTimestamp(msg.createdAt)}</span>
                <span>
                  <span className={`direction-badge ${msg.direction}`}>
                    {msg.direction === 'incoming' ? <ArrowDownLeft size={14} /> : <ArrowUpRight size={14} />}
                    {t(`sessionMessages.badge.${msg.direction}`)}
                  </span>
                </span>
                <span className="number" title={msg.from}>
                  {cleanNumber(msg.from)}
                </span>
                <span className="number" title={msg.to}>
                  {cleanNumber(msg.to)}
                </span>
                <span className="type">{msg.type}</span>
                <span className="message-cell">{renderMessageContent(msg)}</span>
              </div>
            ))
          )}
        </div>
      </div>

      {totalPages > 1 && (
        <div className="pagination">
          <button disabled={page === 1} onClick={() => setPage(p => p - 1)}>
            {t('common.previous')}
          </button>
          <span className="page-numbers">
            {Array.from({ length: Math.min(totalPages, 5) }, (_, i) => i + 1).map(p => (
              <button key={p} className={p === page ? 'active' : ''} onClick={() => setPage(p)}>
                {p}
              </button>
            ))}
          </span>
          <button disabled={page >= totalPages} onClick={() => setPage(p => p + 1)}>
            {t('common.next')}
          </button>
        </div>
      )}
    </div>
  );
}
