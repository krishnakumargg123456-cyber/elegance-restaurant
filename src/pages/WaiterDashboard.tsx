import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, BellRing, CheckCircle2, CupSoda, Smartphone, Utensils } from 'lucide-react';
import { motion } from 'motion/react';
import { SanjuLogo } from '../components/SanjuLogo';
import { apiRequest } from '../lib/api';
import { useSanjuSocket } from '../lib/socket';
import type { OrderRecord, ServiceRequestRecord, UserProfile } from '../types/sanju';

export function WaiterDashboard({
  restaurantId,
  user,
  onNavigate,
}: {
  restaurantId: string;
  user: UserProfile | null;
  onNavigate: (path: string) => void;
}) {
  const [requests, setRequests] = useState<ServiceRequestRecord[]>([]);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [tables, setTables] = useState<Array<{ id: string; code: string; status: string; capacity: number; assigned_waiter_id: string | null }>>([]);
  const [error, setError] = useState('');

  const loadData = useCallback(async () => {
    if (!user) return;
    try {
      const [reqRes, ordRes, strRes] = await Promise.all([
        apiRequest<{ requests: ServiceRequestRecord[] }>(`/api/ops/${restaurantId}/service-requests`),
        apiRequest<{ orders: OrderRecord[] }>(`/api/ops/${restaurantId}/orders`),
        apiRequest<{ tables: Array<{ id: string; code: string; status: string; capacity: number; assigned_waiter_id: string | null }> }>(
          `/api/restaurants/${restaurantId}/structure`
        ),
      ]);
      setRequests(reqRes.requests);
      setOrders(ordRes.orders);
      setTables(strRes.tables);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load waiter tasks');
    }
  }, [restaurantId, user]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useSanjuSocket({
    enabled: Boolean(user),
    restaurantId,
    onEvent: () => {
      loadData();
    },
  });

  async function resolveRequest(id: string) {
    await apiRequest(`/api/ops/${restaurantId}/service-requests/${id}`, {
      method: 'PATCH',
      body: { status: 'RESOLVED' },
    });
    await loadData();
  }

  async function markServed(orderId: string) {
    await apiRequest(`/api/ops/${restaurantId}/orders/${orderId}/status`, {
      method: 'PATCH',
      body: { status: 'SERVED' },
    });
    await loadData();
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-[#F6EFE4] text-[#2B1710] flex items-center justify-center p-6">
        <div className="max-w-md w-full soft-card rounded-3xl bg-[#FAF5ED] border border-[#2B1710]/12 p-8 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-[#2B1710] text-[#E6B15C] flex items-center justify-center mx-auto">
            <Smartphone className="w-6 h-6" />
          </div>
          <h1 className="font-editorial text-2xl">Waiter Sign-In Required</h1>
          <button
            type="button"
            onClick={() => onNavigate('/auth')}
            className="px-6 py-3 rounded-full bg-[#B4532A] hover:bg-[#933F1D] text-[#F6EFE4] font-bold text-xs cursor-pointer"
          >
            Sign In
          </button>
        </div>
      </div>
    );
  }

  const openRequests = requests.filter((r) => r.status !== 'RESOLVED');
  const readyOrders = orders.filter((o) => o.status === 'READY');
  const resolvedByMe = requests.filter((r) => r.status === 'RESOLVED').length;

  return (
    <div className="min-h-screen bg-[#F6EFE4] text-[#2B1710] pb-12">
      <header className="sticky top-0 z-30 border-b border-[#2B1710]/12 bg-[#2B1710] text-[#F6EFE4] px-4 sm:px-6 py-3.5 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => onNavigate('/auth')}
            className="p-2 rounded-full bg-[#3A2118] text-[#E6B15C] hover:text-[#F6EFE4] cursor-pointer min-h-[44px] min-w-[44px] flex items-center justify-center"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <SanjuLogo size={26} showWordmark={false} variant="cream" />
          <div>
            <h1 className="text-sm font-extrabold text-[#F6EFE4]">Waiter Floor Companion</h1>
            <p className="text-[11px] text-[#D8C7B4]">{user.full_name} · Resolved today: {resolvedByMe}</p>
          </div>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 sm:px-6 pt-6 space-y-6">
        {error && <div className="p-3 rounded-2xl bg-[#DC2626]/10 border border-[#DC2626]/30 text-xs text-[#991B1B]">{error}</div>}

        {/* Urgent Service Calls on Top */}
        <section className="space-y-3">
          <h2 className="font-editorial text-lg text-[#2B1710]">Urgent Guest Requests ({openRequests.length})</h2>
          {openRequests.length === 0 ? (
            <div className="soft-card rounded-3xl bg-[#FAF5ED] border border-[#2B1710]/10 p-6 text-center text-xs text-[#6B4E42]">
              No pending waiter calls or water requests.
            </div>
          ) : (
            <div className="space-y-3">
              {openRequests.map((req) => (
                <motion.div
                  key={req.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="soft-card rounded-3xl bg-[#FAF5ED] border border-[#B4532A]/40 p-4 flex items-center justify-between gap-4"
                >
                  <div className="flex items-center gap-3">
                    {req.type === 'WATER_REQUEST' ? (
                      <CupSoda className="w-6 h-6 text-[#2563EB] shrink-0" />
                    ) : (
                      <BellRing className="w-6 h-6 text-[#B4532A] shrink-0" />
                    )}
                    <div>
                      <div className="text-sm font-extrabold text-[#2B1710]">
                        {req.table_code} · {req.type.replace('_', ' ')}
                      </div>
                      <div className="text-xs text-[#6B4E42]">{req.note || 'Guest requested assistance'}</div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => resolveRequest(req.id)}
                    className="px-5 py-3 rounded-full bg-[#15803D] hover:bg-[#166534] text-[#F6EFE4] font-bold text-xs cursor-pointer min-h-[44px] whitespace-nowrap"
                  >
                    Mark Done
                  </button>
                </motion.div>
              ))}
            </div>
          )}
        </section>

        {/* Ready Dishes to Serve */}
        <section className="space-y-3">
          <h2 className="font-editorial text-lg text-[#2B1710]">Ready at Kitchen Pass ({readyOrders.length})</h2>
          {readyOrders.length === 0 ? (
            <div className="soft-card rounded-3xl bg-[#FAF5ED] border border-[#2B1710]/10 p-6 text-center text-xs text-[#6B4E42]">
              No ready dishes waiting for pickup.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {readyOrders.map((ord) => (
                <motion.div
                  key={ord.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="soft-card rounded-3xl bg-[#FAF5ED] border border-[#15803D]/35 p-5 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-bold text-sm text-[#2B1710]">{ord.order_number} · {ord.table_code}</span>
                    <Utensils className="w-4 h-4 text-[#15803D]" />
                  </div>
                  <div className="text-xs text-[#44261B]">
                    {ord.items.map((i) => `${i.name} ×${i.quantity}`).join(', ')}
                  </div>
                  <button
                    type="button"
                    onClick={() => markServed(ord.id)}
                    className="w-full py-3 rounded-full bg-[#15803D] hover:bg-[#166534] text-[#F6EFE4] font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer min-h-[44px]"
                  >
                    <CheckCircle2 className="w-4 h-4" /> Delivered to Table
                  </button>
                </motion.div>
              ))}
            </div>
          )}
        </section>

        {/* Floor Table Snapshot */}
        <section className="space-y-3">
          <h2 className="font-editorial text-lg text-[#2B1710]">Floor Tables ({tables.length})</h2>
          <div className="grid grid-cols-3 sm:grid-cols-4 gap-3">
            {tables.map((t) => (
              <div
                key={t.id}
                className={`rounded-2xl border p-3.5 text-center transition-colors ${
                  t.status === 'IN_SERVICE'
                    ? 'bg-[#B4532A]/12 border-[#B4532A]'
                    : t.status === 'OCCUPIED'
                    ? 'bg-[#2B1710] text-[#F6EFE4] border-[#2B1710]'
                    : 'bg-[#FAF5ED] border-[#2B1710]/12 text-[#2B1710]'
                }`}
              >
                <div className="font-mono font-extrabold text-sm">{t.code}</div>
                <div className={`text-[10px] mt-0.5 font-semibold ${t.status === 'OCCUPIED' ? 'text-[#E6B15C]' : 'text-[#6B4E42]'}`}>
                  {t.status}
                </div>
              </div>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
