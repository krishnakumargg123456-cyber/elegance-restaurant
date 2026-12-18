import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Bell,
  LifeBuoy,
  Lock,
  Megaphone,
  MessageSquare,
  Plus,
  Send,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { apiRequest } from '../../lib/api';
import type { UserProfile } from '../../types/sanju';
import {
  canManagerDo,
  formatMoneyOrMasked,
  ManagerEmptyState,
  ManagerStatusBadge,
  type ManagerBranch,
  type ManagerPolicy,
} from './managerTypes';

// ============================================================================
// 16. NOTIFICATIONS
// ============================================================================
export function ManagerNotificationsModule({
  restaurantId,
  policy,
  onRunAction,
  refreshSignal,
}: {
  restaurantId: string;
  policy: ManagerPolicy;
  onRunAction: (fn: () => Promise<void>, msg: string) => Promise<void>;
  refreshSignal: number;
}) {
  const [items, setItems] = useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = useState(true);
  const canEdit = canManagerDo(policy, 'notifications', 'edit');

  const loadData = useCallback(async () => {
    try {
      const res = await apiRequest<{ notifications: Array<Record<string, unknown>> }>(
        `/api/manager/${restaurantId}/notifications`
      );
      setItems(res.notifications);
    } finally {
      setLoading(false);
    }
  }, [restaurantId]);

  useEffect(() => {
    loadData();
  }, [loadData, refreshSignal]);

  if (loading) return <div className="h-48 rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] animate-pulse" />;

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <div className="text-xs text-[#6B4E42]">Operational & shift alerts for your restaurant.</div>
        {canEdit && items.some((n) => Number(n.is_read) === 0) && (
          <button
            type="button"
            onClick={() =>
              onRunAction(
                () => apiRequest(`/api/manager/${restaurantId}/notifications/read-all`, { method: 'PATCH' }),
                'All notifications marked read.'
              ).then(loadData)
            }
            className="px-3 py-1.5 rounded-xl bg-[#B4532A] text-white text-xs font-bold cursor-pointer"
          >
            Mark All Read
          </button>
        )}
      </div>

      {items.length === 0 ? (
        <ManagerEmptyState
          icon={<Bell className="w-5 h-5" />}
          title="No Notifications"
          description="Live service, inventory, and Owner notifications will appear here."
        />
      ) : (
        <div className="rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] divide-y divide-[#EFE5D5]">
          {items.map((n) => (
            <div key={String(n.id)} className={`p-4 flex items-start justify-between gap-3 text-xs ${Number(n.is_read) === 0 ? 'bg-[#FAF5ED]' : ''}`}>
              <div>
                <div className="font-bold text-[#2B1710]">{String(n.title)}</div>
                <p className="text-[#44261B] mt-0.5">{String(n.message)}</p>
                <div className="text-[11px] font-mono text-[#6B4E42] mt-1">
                  {String(n.category)} · {new Date(String(n.created_at)).toLocaleString()}
                </div>
              </div>
              <ManagerStatusBadge status={String(n.severity || 'INFO')} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 17. ANNOUNCEMENTS
// ============================================================================
export function ManagerAnnouncementsModule({
  restaurantId,
  policy,
  onRunAction,
  refreshSignal,
}: {
  restaurantId: string;
  policy: ManagerPolicy;
  onRunAction: (fn: () => Promise<void>, msg: string) => Promise<void>;
  refreshSignal: number;
}) {
  const [items, setItems] = useState<Array<Record<string, unknown>>>([]);
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [audience, setAudience] = useState<'STAFF' | 'ALL'>('STAFF');
  const [loading, setLoading] = useState(true);

  const canCreate = policy.isOwner || (policy.canCreateAnnouncements && canManagerDo(policy, 'announcements', 'create'));

  const loadData = useCallback(async () => {
    try {
      const res = await apiRequest<{ announcements: Array<Record<string, unknown>> }>(
        `/api/manager/${restaurantId}/announcements`
      );
      setItems(res.announcements);
    } finally {
      setLoading(false);
    }
  }, [restaurantId]);

  useEffect(() => {
    loadData();
  }, [loadData, refreshSignal]);

  if (loading) return <div className="h-48 rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] animate-pulse" />;

  return (
    <div className="space-y-5">
      {canCreate && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await onRunAction(async () => {
              await apiRequest(`/api/manager/${restaurantId}/announcements`, {
                method: 'POST',
                body: { title, message, audience },
              });
              setTitle('');
              setMessage('');
              await loadData();
            }, 'Shift announcement published.');
          }}
          className="rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-5 space-y-3 text-xs"
        >
          <div className="font-bold text-sm text-[#2B1710] flex items-center gap-2">
            <Megaphone className="w-4 h-4 text-[#B4532A]" /> Publish Shift Briefing
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Announcement title"
              className="sm:col-span-2 px-3 py-2 rounded-xl border border-[#DFD1BE]"
            />
            <select value={audience} onChange={(e) => setAudience(e.target.value as 'STAFF' | 'ALL')} className="px-3 py-2 rounded-xl border border-[#DFD1BE]">
              <option value="STAFF">Floor & Kitchen Staff</option>
              <option value="ALL">All Restaurant Teams</option>
            </select>
          </div>
          <textarea
            required
            rows={2}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Share VIP arrival notes, 86'd items, or service priorities..."
            className="w-full px-3 py-2 rounded-xl border border-[#DFD1BE]"
          />
          <button type="submit" className="px-4 py-2 rounded-xl bg-[#B4532A] hover:bg-[#B4532A] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer">
            <Plus className="w-3.5 h-3.5" /> Broadcast Notice
          </button>
        </form>
      )}

      {items.length === 0 ? (
        <ManagerEmptyState
          icon={<Megaphone className="w-5 h-5" />}
          title="No Announcements Yet"
          description="Owner briefings and Manager shift notices appear here."
        />
      ) : (
        <div className="space-y-3">
          {items.map((a) => (
            <div key={String(a.id)} className="rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-4 space-y-1 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-sm text-[#2B1710]">{String(a.title)}</span>
                <span className="font-mono text-[11px] text-[#B4532A] font-bold">{String(a.audience)}</span>
              </div>
              <p className="text-[#44261B]">{String(a.message)}</p>
              <div className="text-[11px] font-mono text-[#6B4E42]">{new Date(String(a.created_at)).toLocaleString()}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 18. INTERNAL TEAM MESSAGES
// ============================================================================
export function ManagerMessagesModule({
  restaurantId,
  policy,
  onRunAction,
  refreshSignal,
}: {
  restaurantId: string;
  policy: ManagerPolicy;
  onRunAction: (fn: () => Promise<void>, msg: string) => Promise<void>;
  refreshSignal: number;
}) {
  const [channel, setChannel] = useState<'ALL' | 'FLOOR' | 'KITCHEN' | 'MANAGERS'>('ALL');
  const [messages, setMessages] = useState<Array<Record<string, unknown>>>([]);
  const [text, setText] = useState('');
  const canSend = canManagerDo(policy, 'messages', 'create');

  const loadMessages = useCallback(async () => {
    const res = await apiRequest<{ messages: Array<Record<string, unknown>> }>(
      `/api/manager/${restaurantId}/messages?channel=${channel}`
    );
    setMessages(res.messages);
  }, [restaurantId, channel]);

  useEffect(() => {
    loadMessages();
  }, [loadMessages, refreshSignal]);

  return (
    <div className="rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] overflow-hidden flex flex-col h-[560px]">
      <div className="px-5 py-3.5 border-b border-[#E5D9C8] flex flex-wrap items-center justify-between gap-2">
        <div className="text-sm font-bold text-[#2B1710] flex items-center gap-2">
          <MessageSquare className="w-4 h-4 text-[#B4532A]" /> Team Coordination Channels
        </div>
        <div className="flex gap-1.5">
          {(['ALL', 'FLOOR', 'KITCHEN', 'MANAGERS'] as const).map((ch) => (
            <button
              key={ch}
              type="button"
              onClick={() => setChannel(ch)}
              className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                channel === ch ? 'bg-[#B4532A] text-white' : 'bg-[#F6EFE4] text-[#44261B]'
              }`}
            >
              {ch}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-5 space-y-3 bg-[#F6EFE4]">
        {messages.length === 0 ? (
          <div className="text-center text-xs text-[#6B4E42] py-16">No messages in #{channel} yet. Start the coordination thread below.</div>
        ) : (
          messages.map((m) => (
            <div key={String(m.id)} className="rounded-xl bg-[#FAF5ED] border border-[#E5D9C8] p-3 text-xs space-y-1">
              <div className="flex items-center justify-between">
                <span className="font-bold text-[#2B1710]">
                  {String(m.sender_name)} <span className="text-[11px] font-mono text-[#B4532A]">({String(m.sender_role)})</span>
                </span>
                <span className="text-[10px] font-mono text-[#6B4E42]">{new Date(String(m.created_at)).toLocaleTimeString()}</span>
              </div>
              <p className="text-[#2B1710]">{String(m.message)}</p>
            </div>
          ))
        )}
      </div>

      {canSend && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!text.trim()) return;
            const body = text.trim();
            setText('');
            await onRunAction(async () => {
              await apiRequest(`/api/manager/${restaurantId}/messages`, {
                method: 'POST',
                body: { channel, message: body },
              });
              await loadMessages();
            }, 'Message sent.');
          }}
          className="p-3 border-t border-[#E5D9C8] bg-[#FAF5ED] flex gap-2"
        >
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={`Message #${channel} team...`}
            className="flex-1 px-3 py-2 rounded-xl border border-[#DFD1BE] text-xs"
          />
          <button type="submit" className="px-4 py-2 rounded-xl bg-[#B4532A] hover:bg-[#B4532A] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer">
            <Send className="w-3.5 h-3.5" /> Send
          </button>
        </form>
      )}
    </div>
  );
}

// ============================================================================
// 19. MY PROFILE (Cannot Alter Permissions, Branches, Role, Email, or Password)
// ============================================================================
export function ManagerProfileModule({
  restaurantId,
  branches,
  policy,
  onUserChange,
  onRunAction,
}: {
  restaurantId: string;
  branches: ManagerBranch[];
  policy: ManagerPolicy;
  onUserChange: (u: UserProfile) => void;
  onRunAction: (fn: () => Promise<void>, msg: string) => Promise<void>;
}) {
  const [profile, setProfile] = useState<Record<string, unknown> | null>(null);
  const [sessions, setSessions] = useState<Array<Record<string, unknown>>>([]);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [languagePref, setLanguagePref] = useState('en');

  const canEdit = canManagerDo(policy, 'profile', 'edit');

  const loadProfile = useCallback(async () => {
    const res = await apiRequest<{ profile: Record<string, unknown>; sessions: Array<Record<string, unknown>> }>(
      `/api/manager/${restaurantId}/profile`
    );
    setProfile(res.profile);
    setSessions(res.sessions);
    setFullName(String(res.profile.full_name || ''));
    setPhone(String(res.profile.phone || ''));
    setLanguagePref(String(res.profile.language_pref || 'en'));
  }, [restaurantId]);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  if (!profile) return <div className="h-52 rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] animate-pulse" />;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      <div className="lg:col-span-7 rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-5 space-y-4 text-xs">
        <div className="flex items-center gap-2 font-bold text-sm text-[#2B1710]">
          <UserCheck className="w-4 h-4 text-[#B4532A]" /> Manager Account Profile
        </div>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await onRunAction(async () => {
              const res = await apiRequest<{ user: UserProfile }>(`/api/manager/${restaurantId}/profile`, {
                method: 'PATCH',
                body: { fullName, phone: phone || undefined, languagePref },
              });
              if (res.user) onUserChange(res.user);
              await loadProfile();
            }, 'Profile details updated.');
          }}
          className="space-y-3"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-[#44261B] mb-1">Display Name</label>
              <input disabled={!canEdit} value={fullName} onChange={(e) => setFullName(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-[#DFD1BE]" />
            </div>
            <div>
              <label className="block font-semibold text-[#44261B] mb-1">Phone</label>
              <input disabled={!canEdit} value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-[#DFD1BE] font-mono" />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-[#44261B] mb-1">Login Identifier (Owner Controlled)</label>
              <input disabled value={String(profile.email || profile.username || '')} className="w-full px-3 py-2 rounded-xl border border-[#E5D9C8] bg-[#F6EFE4] text-[#6B4E42] font-mono" />
            </div>
            <div>
              <label className="block font-semibold text-[#44261B] mb-1">Language Preference</label>
              <select disabled={!canEdit} value={languagePref} onChange={(e) => setLanguagePref(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-[#DFD1BE]">
                <option value="en">English</option>
                <option value="hi">Hindi</option>
                <option value="mr">Marathi</option>
              </select>
            </div>
          </div>
          {canEdit && (
            <button type="submit" className="px-4 py-2 rounded-xl bg-[#B4532A] hover:bg-[#B4532A] text-white font-bold cursor-pointer">
              Save Profile Changes
            </button>
          )}
        </form>

        <div className="pt-3 border-t border-[#EFE5D5] text-[11px] text-[#6B4E42] flex items-center gap-2">
          <Lock className="w-3.5 h-3.5 text-[#B4532A]" /> Role, branch scope, password changes, and approval limits are strictly controlled by your Restaurant Owner.
        </div>
      </div>

      <div className="lg:col-span-5 space-y-5 text-xs">
        <div className="rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-5 space-y-3">
          <div className="font-bold text-sm text-[#2B1710] flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#B4532A]" /> Owner-Assigned Authority Scope
          </div>
          <div className="space-y-2">
            <div className="flex justify-between">
              <span className="text-[#6B4E42]">Assigned Branches</span>
              <span className="font-bold text-[#2B1710]">{branches.map((b) => b.name).join(', ') || 'None'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#6B4E42]">Financial Access</span>
              <span className="font-bold text-[#2B1710]">{policy.financialAccess ? 'Granted' : 'Restricted'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#6B4E42]">Max Refund Approval</span>
              <span className="font-mono font-bold text-[#2B1710]">{formatMoneyOrMasked(policy.refundLimitPaise)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#6B4E42]">Max Discount Cap</span>
              <span className="font-mono font-bold text-[#2B1710]">{(policy.discountLimitBps / 100).toFixed(1)}%</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#6B4E42]">Shift Hours</span>
              <span className="font-mono font-bold text-[#2B1710]">
                {policy.workHoursStart && policy.workHoursEnd ? `${policy.workHoursStart} – ${policy.workHoursEnd}` : 'Unrestricted'}
              </span>
            </div>
          </div>
        </div>

        <div className="rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-5 space-y-2.5">
          <div className="font-bold text-sm text-[#2B1710]">Active Sessions ({sessions.length})</div>
          {sessions.map((s) => (
            <div key={String(s.id)} className="p-2.5 rounded-xl bg-[#F6EFE4] flex items-center justify-between">
              <div>
                <div className="font-semibold text-[#2B1710]">{String(s.device_label || 'Web Session')}</div>
                <div className="text-[11px] font-mono text-[#6B4E42]">{String(s.ip_address || 'unknown')}</div>
              </div>
              {Number(s.is_current) === 1 && <ManagerStatusBadge status="ACTIVE" />}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 20. MY ACTIVITY & LOGIN HISTORY
// ============================================================================
export function ManagerActivityModule({ restaurantId, refreshSignal }: { restaurantId: string; refreshSignal: number }) {
  const [logs, setLogs] = useState<Array<Record<string, unknown>>>([]);
  const [events, setEvents] = useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiRequest<{ logs: Array<Record<string, unknown>>; loginEvents: Array<Record<string, unknown>> }>(
      `/api/manager/${restaurantId}/activity`
    )
      .then((res) => {
        setLogs(res.logs);
        setEvents(res.loginEvents);
      })
      .finally(() => setLoading(false));
  }, [restaurantId, refreshSignal]);

  if (loading) return <div className="h-52 rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] animate-pulse" />;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
      <div className="rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E5D9C8] font-bold text-sm text-[#2B1710] flex items-center gap-2">
          <Activity className="w-4 h-4 text-[#B4532A]" /> Operational Action Audit Log
        </div>
        {logs.length === 0 ? (
          <div className="p-8 text-center text-xs text-[#6B4E42]">No operational actions logged yet.</div>
        ) : (
          <div className="divide-y divide-[#EFE5D5]">
            {logs.map((l) => (
              <div key={String(l.id)} className="px-5 py-3 flex items-center justify-between text-xs gap-2">
                <div>
                  <div className="font-mono font-bold text-[#2B1710]">{String(l.action)}</div>
                  <div className="text-[11px] text-[#6B4E42]">
                    {String(l.target_type)} {l.reason ? `· ${String(l.reason)}` : ''} · {new Date(String(l.created_at)).toLocaleString()}
                  </div>
                </div>
                <ManagerStatusBadge status={String(l.result || 'SUCCESS')} />
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E5D9C8] font-bold text-sm text-[#2B1710]">Sign-In & Security History</div>
        {events.length === 0 ? (
          <div className="p-8 text-center text-xs text-[#6B4E42]">No sign-in events recorded yet.</div>
        ) : (
          <div className="divide-y divide-[#EFE5D5]">
            {events.map((e) => (
              <div key={String(e.id)} className="px-5 py-3 flex items-center justify-between text-xs">
                <div>
                  <div className="font-mono font-bold text-[#2B1710]">{String(e.event_type)}</div>
                  <div className="text-[11px] font-mono text-[#6B4E42]">
                    {String(e.ip_address || 'unknown')} · {new Date(String(e.created_at)).toLocaleString()}
                  </div>
                </div>
                <ManagerStatusBadge status={String(e.severity || 'INFO')} />
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// ============================================================================
// 21. HELP & SUPPORT ESCALATION
// ============================================================================
export function ManagerSupportModule({
  restaurantId,
  policy,
  onRunAction,
  refreshSignal,
}: {
  restaurantId: string;
  policy: ManagerPolicy;
  onRunAction: (fn: () => Promise<void>, msg: string) => Promise<void>;
  refreshSignal: number;
}) {
  const [tickets, setTickets] = useState<Array<Record<string, unknown>>>([]);
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<'LOW' | 'MEDIUM' | 'HIGH'>('MEDIUM');
  const [loading, setLoading] = useState(true);
  const canCreate = canManagerDo(policy, 'support', 'create');

  const loadTickets = useCallback(async () => {
    try {
      const res = await apiRequest<{ tickets: Array<Record<string, unknown>> }>(`/api/manager/${restaurantId}/support`);
      setTickets(res.tickets);
    } finally {
      setLoading(false);
    }
  }, [restaurantId]);

  useEffect(() => {
    loadTickets();
  }, [loadTickets, refreshSignal]);

  if (loading) return <div className="h-48 rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] animate-pulse" />;

  return (
    <div className="space-y-5">
      {canCreate && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await onRunAction(async () => {
              await apiRequest(`/api/manager/${restaurantId}/support`, {
                method: 'POST',
                body: { subject, description, priority, category: 'RESTAURANT_OPERATIONS' },
              });
              setSubject('');
              setDescription('');
              await loadTickets();
            }, 'Support ticket & Owner escalation submitted.');
          }}
          className="rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-5 space-y-3 text-xs"
        >
          <div className="font-bold text-sm text-[#2B1710] flex items-center gap-2">
            <LifeBuoy className="w-4 h-4 text-[#B4532A]" /> Raise Support or Owner Escalation
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input required value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Issue subject" className="sm:col-span-2 px-3 py-2 rounded-xl border border-[#DFD1BE]" />
            <select value={priority} onChange={(e) => setPriority(e.target.value as 'LOW' | 'MEDIUM' | 'HIGH')} className="px-3 py-2 rounded-xl border border-[#DFD1BE]">
              <option value="LOW">LOW Priority</option>
              <option value="MEDIUM">MEDIUM Priority</option>
              <option value="HIGH">HIGH Priority</option>
            </select>
          </div>
          <textarea required rows={3} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Describe operational issue, hardware status, or Owner permission escalation..." className="w-full px-3 py-2 rounded-xl border border-[#DFD1BE]" />
          <button type="submit" className="px-4 py-2 rounded-xl bg-[#B4532A] hover:bg-[#B4532A] text-white font-bold cursor-pointer">
            Submit Ticket
          </button>
        </form>
      )}

      {tickets.length === 0 ? (
        <ManagerEmptyState
          icon={<LifeBuoy className="w-5 h-5" />}
          title="No Support Tickets"
          description="Your submitted operational escalations and platform support tickets appear here."
        />
      ) : (
        <div className="rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] divide-y divide-[#EFE5D5]">
          {tickets.map((t) => (
            <div key={String(t.id)} className="p-4 flex items-start justify-between gap-3 text-xs">
              <div>
                <div className="font-bold text-[#2B1710] text-sm">{String(t.subject)}</div>
                <p className="text-[#44261B] mt-0.5">{String(t.description)}</p>
                <div className="text-[11px] font-mono text-[#6B4E42] mt-1">{new Date(String(t.created_at)).toLocaleString()}</div>
              </div>
              <ManagerStatusBadge status={String(t.status || 'OPEN')} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
