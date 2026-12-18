import { useCallback, useEffect, useState } from 'react';
import {
  Bell,
  CheckCheck,
  Inbox,
  LifeBuoy,
  MessageSquare,
  RefreshCw,
  Send,
} from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { AdminModal, StatusBadge } from './adminTypes';

interface TicketRow {
  id: string;
  restaurant_id: string;
  restaurant_name: string;
  owner_name: string | null;
  owner_email: string | null;
  assigned_to_user_id: string | null;
  assigned_agent_name: string | null;
  subject: string;
  description: string;
  category: string;
  priority: 'LOW' | 'MEDIUM' | 'HIGH';
  status: 'OPEN' | 'IN_PROGRESS' | 'RESOLVED';
  resolution_notes: string | null;
  created_at: string;
}

interface TicketMessage {
  id: string;
  sender_name: string;
  sender_role: string;
  message: string;
  is_internal_note: number;
  created_at: string;
}

interface InquiryRow {
  id: string;
  name: string;
  email: string;
  restaurant_name: string;
  branch_count: string;
  plan_interest: string | null;
  message: string;
  status: string;
  created_at: string;
}

interface NotificationRow {
  id: string;
  category: string;
  title: string;
  message: string;
  restaurant_id: string | null;
  severity: string;
  is_read: number;
  created_at: string;
}

export function AdminSupportAndNotificationsTab({
  mode,
  onToast,
  onReloadOverview,
}: {
  mode: 'support' | 'notifications';
  onToast: (msg: string, isError?: boolean) => void;
  onReloadOverview: () => Promise<void>;
}) {
  const [tickets, setTickets] = useState<TicketRow[]>([]);
  const [inquiries, setInquiries] = useState<InquiryRow[]>([]);
  const [agents, setAgents] = useState<Array<{ user_id: string; full_name: string; role: string }>>([]);
  const [ticketDetail, setTicketDetail] = useState<{ ticket: TicketRow; messages: TicketMessage[] } | null>(null);
  const [replyText, setReplyText] = useState('');
  const [isInternalNote, setIsInternalNote] = useState(false);
  const [resolutionNotes, setResolutionNotes] = useState('');

  const [notifications, setNotifications] = useState<NotificationRow[]>([]);
  const [notifCategory, setNotifCategory] = useState('ALL');
  const [unreadCount, setUnreadCount] = useState(0);

  const loadData = useCallback(async () => {
    try {
      if (mode === 'support') {
        const [tRes, pRes] = await Promise.all([
          apiRequest<{ tickets: TicketRow[]; contactInquiries: InquiryRow[] }>('/api/admin/tickets'),
          apiRequest<{ users: Array<{ user_id: string; full_name: string; role: string }> }>('/api/admin/platform-users'),
        ]);
        setTickets(tRes.tickets);
        setInquiries(tRes.contactInquiries);
        setAgents(pRes.users);
      } else {
        const res = await apiRequest<{ notifications: NotificationRow[]; unreadCount: number }>(
          `/api/admin/notifications?category=${encodeURIComponent(notifCategory)}`
        );
        setNotifications(res.notifications);
        setUnreadCount(res.unreadCount);
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to load feed', true);
    }
  }, [mode, notifCategory, onToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function openTicket(ticketId: string) {
    try {
      const res = await apiRequest<{ ticket: TicketRow; messages: TicketMessage[] }>(`/api/admin/tickets/${ticketId}`);
      setTicketDetail(res);
      setResolutionNotes(res.ticket.resolution_notes || '');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not load ticket conversation', true);
    }
  }

  async function sendTicketMessage(e: React.FormEvent) {
    e.preventDefault();
    if (!ticketDetail || !replyText.trim()) return;
    try {
      await apiRequest(`/api/admin/tickets/${ticketDetail.ticket.id}/messages`, {
        method: 'POST',
        body: { message: replyText.trim(), isInternalNote },
      });
      setReplyText('');
      await openTicket(ticketDetail.ticket.id);
      onToast(isInternalNote ? 'Internal note logged.' : 'Reply added to ticket thread.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to post message', true);
    }
  }

  async function updateTicketMeta(patch: {
    status?: 'OPEN' | 'IN_PROGRESS' | 'RESOLVED';
    priority?: 'LOW' | 'MEDIUM' | 'HIGH';
    assignedToUserId?: string | null;
    resolutionNotes?: string;
  }) {
    if (!ticketDetail) return;
    try {
      await apiRequest(`/api/admin/tickets/${ticketDetail.ticket.id}`, {
        method: 'PATCH',
        body: patch,
      });
      await Promise.all([openTicket(ticketDetail.ticket.id), loadData(), onReloadOverview()]);
      onToast('Ticket updated.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Ticket update failed', true);
    }
  }

  async function updateInquiryStatus(id: string, status: 'NEW' | 'CONTACTED' | 'ARCHIVED') {
    try {
      await apiRequest(`/api/admin/contact-inquiries/${id}`, { method: 'PATCH', body: { status } });
      await Promise.all([loadData(), onReloadOverview()]);
      onToast(`Inquiry marked ${status}.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not update inquiry', true);
    }
  }

  async function markNotificationRead(id?: string) {
    try {
      await apiRequest('/api/admin/notifications/read', { method: 'PATCH', body: id ? { id } : {} });
      await Promise.all([loadData(), onReloadOverview()]);
      if (!id) onToast('All notifications marked as read.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to update notifications', true);
    }
  }

  if (mode === 'notifications') {
    const categories = ['ALL', 'RESTAURANT', 'OWNER', 'SUBSCRIPTION', 'PAYMENT', 'SECURITY', 'SYSTEM', 'SUPPORT'];
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-extrabold text-[#F6EFE4] flex items-center gap-2">
              <Bell className="w-5 h-5 text-[#E6B15C]" /> Platform Notification Center
            </h1>
            <p className="text-xs text-[#D8C7B4] mt-0.5">
              Centralized operational alerts across provisioning, security, subscriptions, and support. ({unreadCount} unread)
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => markNotificationRead()}
              className="px-3.5 py-2 rounded-xl bg-[#B4532A] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <CheckCheck className="w-3.5 h-3.5" /> Mark All Read
            </button>
            <button
              type="button"
              onClick={loadData}
              className="p-2 rounded-xl bg-[#2B1710] border border-[#4E2F23] text-[#D8C7B4] hover:text-white cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setNotifCategory(cat)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                notifCategory === cat
                  ? 'bg-[#B4532A] border-[#E6B15C] text-white'
                  : 'bg-[#2B1710] border-[#4E2F23] text-[#D8C7B4] hover:text-white'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="space-y-2.5">
          {notifications.length === 0 ? (
            <div className="rounded-2xl bg-[#2B1710] border border-[#4E2F23] p-10 text-center text-xs text-[#D8C7B4]">
              No notifications in this category yet.
            </div>
          ) : (
            notifications.map((n) => (
              <div
                key={n.id}
                className={`rounded-2xl border p-4 flex flex-wrap items-start justify-between gap-4 ${
                  n.is_read
                    ? 'bg-[#2B1710]/60 border-[#4E2F23]'
                    : 'bg-[#2B1710] border-[#E6B15C]/50'
                }`}
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <StatusBadge value={n.severity} />
                    <span className="text-[11px] font-mono text-[#E6B15C]">{n.category}</span>
                    {!n.is_read && <span className="w-2 h-2 rounded-full bg-[#E6B15C]" />}
                  </div>
                  <div className="text-sm font-bold text-[#F6EFE4]">{n.title}</div>
                  <p className="text-xs text-[#D8C7B4]">{n.message}</p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-[11px] font-mono text-[#D8C7B4]">{n.created_at}</span>
                  {!n.is_read && (
                    <button
                      type="button"
                      onClick={() => markNotificationRead(n.id)}
                      className="px-2.5 py-1 rounded-lg bg-[#1C0E09] border border-[#4E2F23] text-[11px] text-[#F4D08A] hover:text-white cursor-pointer"
                    >
                      Mark Read
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    );
  }

  // =========================================================================
  // MODE: SUPPORT CENTER & HOMEPAGE CONTACT INQUIRIES
  // =========================================================================
  const openCount = tickets.filter((t) => t.status === 'OPEN').length;
  const inProgCount = tickets.filter((t) => t.status === 'IN_PROGRESS').length;
  const resolvedCount = tickets.filter((t) => t.status === 'RESOLVED').length;
  const highCount = tickets.filter((t) => t.priority === 'HIGH' && t.status !== 'RESOLVED').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-extrabold text-[#F6EFE4]">Support Center & Contact Inquiries</h1>
          <p className="text-xs text-[#D8C7B4] mt-0.5">
            Tenant support escalation queue, internal agent notes, and public onboarding inquiries from the SANJU homepage.
          </p>
        </div>
        <button
          type="button"
          onClick={loadData}
          className="px-3.5 py-2 rounded-xl bg-[#2B1710] border border-[#4E2F23] text-xs font-semibold text-[#F6EFE4] hover:border-[#E6B15C] inline-flex items-center gap-2 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Refresh
        </button>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        {[
          { label: 'Total Tickets', value: tickets.length, color: 'text-[#F6EFE4]' },
          { label: 'Open Queue', value: openCount, color: 'text-[#F59E0B]' },
          { label: 'In Progress', value: inProgCount, color: 'text-[#E6B15C]' },
          { label: 'Resolved', value: resolvedCount, color: 'text-[#22C55E]' },
          { label: 'High Priority Active', value: highCount, color: 'text-[#EF4444]' },
        ].map((k) => (
          <div key={k.label} className="rounded-2xl bg-[#2B1710] border border-[#4E2F23] p-4">
            <div className="text-[11px] text-[#D8C7B4]">{k.label}</div>
            <div className={`text-2xl font-extrabold font-mono mt-1 ${k.color}`}>{k.value}</div>
          </div>
        ))}
      </div>

      {/* Restaurant Support Tickets Table */}
      <section className="rounded-2xl bg-[#2B1710] border border-[#4E2F23] overflow-hidden">
        <div className="p-5 border-b border-[#4E2F23] flex items-center justify-between">
          <h2 className="text-sm font-bold text-[#F6EFE4] flex items-center gap-2">
            <LifeBuoy className="w-4 h-4 text-[#E6B15C]" /> Tenant Support Queue ({tickets.length})
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#1C0E09] text-[#D8C7B4] border-b border-[#4E2F23]">
              <tr>
                <th className="px-4 py-3 font-semibold">Subject</th>
                <th className="px-4 py-3 font-semibold">Restaurant</th>
                <th className="px-4 py-3 font-semibold">Category</th>
                <th className="px-4 py-3 font-semibold">Priority</th>
                <th className="px-4 py-3 font-semibold">Assigned To</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold text-right">Thread</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#4E2F23]">
              {tickets.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-[#D8C7B4]">
                    No restaurant support tickets filed yet.
                  </td>
                </tr>
              ) : (
                tickets.map((t) => (
                  <tr key={t.id} className="hover:bg-[#1C0E09]/60">
                    <td className="px-4 py-3">
                      <div className="font-bold text-[#F6EFE4]">{t.subject}</div>
                      <div className="text-[11px] text-[#D8C7B4] truncate max-w-xs">{t.description}</div>
                    </td>
                    <td className="px-4 py-3 text-[#F6EFE4]">{t.restaurant_name}</td>
                    <td className="px-4 py-3 font-mono text-[11px] text-[#D8C7B4]">{t.category}</td>
                    <td className="px-4 py-3">
                      <StatusBadge value={t.priority} />
                    </td>
                    <td className="px-4 py-3 text-[#D8C7B4]">{t.assigned_agent_name || 'Unassigned'}</td>
                    <td className="px-4 py-3">
                      <StatusBadge value={t.status} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => openTicket(t.id)}
                        className="px-3 py-1.5 rounded-lg bg-[#B4532A]/20 border border-[#E6B15C]/40 text-[#F4D08A] hover:text-white font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <MessageSquare className="w-3.5 h-3.5" /> Open
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Public Contact Inquiries */}
      <section className="rounded-2xl bg-[#2B1710] border border-[#4E2F23] overflow-hidden">
        <div className="p-5 border-b border-[#4E2F23]">
          <h2 className="text-sm font-bold text-[#F6EFE4] flex items-center gap-2">
            <Inbox className="w-4 h-4 text-[#E6B15C]" /> Public Homepage Contact Inquiries ({inquiries.length})
          </h2>
        </div>
        <div className="divide-y divide-[#4E2F23]">
          {inquiries.length === 0 ? (
            <p className="p-6 text-center text-xs text-[#D8C7B4]">No public contact inquiries submitted yet.</p>
          ) : (
            inquiries.map((inq) => (
              <div key={inq.id} className="p-4 flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-1 max-w-2xl">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-sm text-[#F6EFE4]">{inq.restaurant_name}</span>
                    <StatusBadge value={inq.status} />
                    {inq.plan_interest && (
                      <span className="text-[11px] font-mono text-[#E6B15C]">{inq.plan_interest}</span>
                    )}
                  </div>
                  <div className="text-xs text-[#D8C7B4]">
                    {inq.name} · {inq.email} · Branches: {inq.branch_count}
                  </div>
                  <p className="text-xs text-[#F6EFE4] pt-1">{inq.message}</p>
                </div>
                <div className="flex items-center gap-1.5">
                  {(['NEW', 'CONTACTED', 'ARCHIVED'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => updateInquiryStatus(inq.id, st)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                        inq.status === st ? 'bg-[#B4532A] text-white' : 'bg-[#1C0E09] text-[#D8C7B4]'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      </section>

      {/* Ticket Detail & Conversation Modal */}
      {ticketDetail && (
        <AdminModal
          title={ticketDetail.ticket.subject}
          subtitle={`${ticketDetail.ticket.restaurant_name} · ${ticketDetail.ticket.category} · Created ${ticketDetail.ticket.created_at}`}
          onClose={() => setTicketDetail(null)}
          maxWidth="max-w-3xl"
        >
          <div className="space-y-5">
            <div className="p-4 rounded-xl bg-[#1C0E09] border border-[#4E2F23] text-xs text-[#F6EFE4]">
              {ticketDetail.ticket.description}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] text-[#D8C7B4] mb-1">Status</label>
                <select
                  value={ticketDetail.ticket.status}
                  onChange={(e) => updateTicketMeta({ status: e.target.value as TicketRow['status'] })}
                  className="w-full px-3 py-2 rounded-xl bg-[#1C0E09] border border-[#4E2F23] text-xs text-[#F6EFE4]"
                >
                  <option value="OPEN">OPEN</option>
                  <option value="IN_PROGRESS">IN_PROGRESS</option>
                  <option value="RESOLVED">RESOLVED</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-[#D8C7B4] mb-1">Priority</label>
                <select
                  value={ticketDetail.ticket.priority}
                  onChange={(e) => updateTicketMeta({ priority: e.target.value as TicketRow['priority'] })}
                  className="w-full px-3 py-2 rounded-xl bg-[#1C0E09] border border-[#4E2F23] text-xs text-[#F6EFE4]"
                >
                  <option value="LOW">LOW</option>
                  <option value="MEDIUM">MEDIUM</option>
                  <option value="HIGH">HIGH</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-[#D8C7B4] mb-1">Assigned Support Agent</label>
                <select
                  value={ticketDetail.ticket.assigned_to_user_id || ''}
                  onChange={(e) => updateTicketMeta({ assignedToUserId: e.target.value || null })}
                  className="w-full px-3 py-2 rounded-xl bg-[#1C0E09] border border-[#4E2F23] text-xs text-[#F6EFE4]"
                >
                  <option value="">Unassigned</option>
                  {agents.map((a) => (
                    <option key={a.user_id} value={a.user_id}>
                      {a.full_name} ({a.role})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Thread Messages */}
            <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
              {ticketDetail.messages.length === 0 ? (
                <p className="text-xs text-[#D8C7B4] text-center py-4">No replies or internal notes yet.</p>
              ) : (
                ticketDetail.messages.map((m) => (
                  <div
                    key={m.id}
                    className={`p-3 rounded-xl border text-xs ${
                      m.is_internal_note
                        ? 'bg-[#F59E0B]/10 border-[#F59E0B]/30'
                        : 'bg-[#1C0E09] border-[#4E2F23]'
                    }`}
                  >
                    <div className="flex justify-between items-center text-[11px] mb-1">
                      <span className="font-bold text-[#F6EFE4]">
                        {m.sender_name} ({m.sender_role})
                        {m.is_internal_note ? ' · INTERNAL NOTE' : ''}
                      </span>
                      <span className="font-mono text-[#D8C7B4]">{m.created_at}</span>
                    </div>
                    <p className="text-[#F6EFE4]">{m.message}</p>
                  </div>
                ))
              )}
            </div>

            <form onSubmit={sendTicketMessage} className="space-y-3 border-t border-[#4E2F23] pt-4">
              <textarea
                rows={2}
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                placeholder="Write a reply to the restaurant owner or log an internal ops note..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#1C0E09] border border-[#4E2F23] text-xs text-[#F6EFE4]"
              />
              <div className="flex flex-wrap items-center justify-between gap-3">
                <label className="flex items-center gap-2 text-xs text-[#F59E0B]">
                  <input
                    type="checkbox"
                    checked={isInternalNote}
                    onChange={(e) => setIsInternalNote(e.target.checked)}
                  />
                  Mark as internal staff note (hidden from owner)
                </label>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-[#E6B15C] hover:bg-[#F4D08A] text-[#1C0E09] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" /> {isInternalNote ? 'Add Internal Note' : 'Send Reply'}
                </button>
              </div>
            </form>

            <div className="border-t border-[#4E2F23] pt-4 flex flex-wrap gap-2 items-center">
              <input
                type="text"
                value={resolutionNotes}
                onChange={(e) => setResolutionNotes(e.target.value)}
                placeholder="Resolution summary notes..."
                className="flex-1 px-3 py-2 rounded-xl bg-[#1C0E09] border border-[#4E2F23] text-xs text-[#F6EFE4]"
              />
              <button
                type="button"
                onClick={() => updateTicketMeta({ status: 'RESOLVED', resolutionNotes })}
                className="px-4 py-2 rounded-xl bg-[#22C55E] text-[#1C0E09] text-xs font-bold cursor-pointer"
              >
                Resolve Ticket
              </button>
            </div>
          </div>
        </AdminModal>
      )}
    </div>
  );
}
