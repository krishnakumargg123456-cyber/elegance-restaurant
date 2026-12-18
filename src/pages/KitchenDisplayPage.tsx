import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  ChefHat,
  Clock,
  Flame,
  Printer,
  X,
} from 'lucide-react';
import { motion } from 'motion/react';
import { SanjuLogo } from '../components/SanjuLogo';
import { apiRequest, getKitchenDeviceToken } from '../lib/api';
import { useSanjuSocket } from '../lib/socket';
import type { OrderRecord, UserProfile } from '../types/sanju';

export function KitchenDisplayPage({
  restaurantId,
  user,
  onNavigate,
}: {
  restaurantId: string;
  user: UserProfile | null;
  onNavigate: (path: string) => void;
}) {
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [nowTick, setNowTick] = useState(Date.now());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activityFeed, setActivityFeed] = useState<string[]>([]);
  const [rejectModalOrder, setRejectModalOrder] = useState<OrderRecord | null>(null);
  const [rejectReason, setRejectReason] = useState('Item temporarily out of stock');
  const [kotOrder, setKotOrder] = useState<OrderRecord | null>(null);
  const [showServedDrawer, setShowServedDrawer] = useState(false);

  const hasAccess = Boolean(user || getKitchenDeviceToken());

  const loadOrders = useCallback(async () => {
    if (!hasAccess) {
      setLoading(false);
      return;
    }
    try {
      const res = await apiRequest<{ orders: OrderRecord[] }>(`/api/ops/${restaurantId}/orders`);
      setOrders(res.orders);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load kitchen orders');
    } finally {
      setLoading(false);
    }
  }, [restaurantId, hasAccess]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  useEffect(() => {
    const id = setInterval(() => setNowTick(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const { connected } = useSanjuSocket({
    enabled: hasAccess,
    restaurantId,
    onEvent: (eventName, payload) => {
      if (eventName.startsWith('order.')) {
        loadOrders();
        const ord = payload as { order_number?: string; tableCode?: string };
        const stamp = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        setActivityFeed((prev) => [`${stamp} · ${eventName} ${ord.order_number || ''}`, ...prev].slice(0, 8));
      }
    },
  });

  async function transitionOrder(orderId: string, status: string, reason?: string) {
    try {
      await apiRequest(`/api/ops/${restaurantId}/orders/${orderId}/status`, {
        method: 'PATCH',
        body: { status, reason },
      });
      setRejectModalOrder(null);
      await loadOrders();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Transition failed');
    }
  }

  async function togglePriority(order: OrderRecord) {
    await apiRequest(`/api/ops/${restaurantId}/orders/${order.id}/priority`, {
      method: 'PATCH',
      body: { isPriority: !order.is_priority },
    });
    await loadOrders();
  }

  function elapsedText(createdAt: string): { text: string; delayed: boolean } {
    const startMs = new Date(createdAt.includes('T') ? createdAt : `${createdAt}Z`).getTime();
    const diffSec = Math.max(0, Math.floor((nowTick - startMs) / 1000));
    const m = Math.floor(diffSec / 60);
    const s = diffSec % 60;
    return {
      text: `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`,
      delayed: m >= 12,
    };
  }

  if (!hasAccess) {
    return (
      <div className="min-h-screen bg-[#1C0E09] text-[#F6EFE4] flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-3xl bg-[#2B1710] border border-[#E6B15C]/25 p-8 text-center space-y-4 shadow-2xl">
          <ChefHat className="w-10 h-10 text-[#E6B15C] mx-auto" />
          <h1 className="font-editorial text-2xl">Kitchen Display Authentication Required</h1>
          <p className="text-xs text-[#D8C7B4]">Sign in with a Kitchen / Manager / Owner account or pair this tablet with a KDS device token.</p>
          <button
            type="button"
            onClick={() => onNavigate('/auth')}
            className="px-6 py-3 rounded-full bg-[#B4532A] hover:bg-[#933F1D] text-[#F6EFE4] font-bold text-xs cursor-pointer"
          >
            Go to Workspace Sign-In
          </button>
        </div>
      </div>
    );
  }

  const newOrders = orders.filter((o) => o.status === 'CREATED' || o.status === 'ACCEPTED');
  const preparingOrders = orders.filter((o) => o.status === 'PREPARING');
  const readyOrders = orders.filter((o) => o.status === 'READY');
  const servedOrders = orders.filter((o) => o.status === 'SERVED' || o.status === 'COMPLETED');

  return (
    <div className="min-h-screen bg-[#1C0E09] text-[#F6EFE4] flex flex-col">
      {/* KDS Top Bar */}
      <header className="border-b border-[#F6EFE4]/12 bg-[#2B1710] px-6 py-3.5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => onNavigate('/auth')}
            className="p-2 rounded-full bg-[#3A2118] text-[#E6B15C] hover:text-[#F6EFE4] cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <SanjuLogo size={28} variant="cream" />
          <div>
            <h1 className="text-base font-extrabold text-[#F6EFE4]">Kitchen Display System (KDS)</h1>
            <p className="text-xs text-[#D8C7B4]">
              Live Socket: {connected ? 'Connected' : 'Syncing'} · {new Date(nowTick).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 text-xs">
          <span className="font-mono tabular-nums text-[#E6B15C] font-semibold">
            New {newOrders.length} · Preparing {preparingOrders.length} · Ready {readyOrders.length}
          </span>
          <button
            type="button"
            onClick={() => setShowServedDrawer((s) => !s)}
            className="px-4 py-2 rounded-full bg-[#3A2118] hover:bg-[#B4532A] border border-[#F6EFE4]/15 font-semibold text-[#F6EFE4] transition-colors cursor-pointer"
          >
            History ({servedOrders.length})
          </button>
        </div>
      </header>

      {error && (
        <div className="mx-6 mt-4 p-3 rounded-2xl bg-[#DC2626]/20 border border-[#DC2626]/40 text-xs text-[#FECACA]">
          {error}
        </div>
      )}

      {/* Three Primary Columns: New / Preparing / Ready */}
      <main className="flex-1 p-6 grid grid-cols-1 lg:grid-cols-3 gap-6">
        {[
          { title: 'New Orders', list: newOrders },
          { title: 'Preparing', list: preparingOrders },
          { title: 'Ready to Serve', list: readyOrders },
        ].map((col) => (
          <section key={col.title} className="rounded-3xl bg-[#2B1710] border border-[#F6EFE4]/12 p-4 flex flex-col gap-4">
            <div className="flex items-center justify-between border-b border-[#F6EFE4]/12 pb-3">
              <h2 className="font-editorial text-base text-[#F6EFE4] tracking-tight">{col.title}</h2>
              <span className="font-mono tabular-nums text-xs font-bold px-3 py-0.5 rounded-full bg-[#3A2118] text-[#E6B15C]">
                {col.list.length}
              </span>
            </div>

            {loading ? (
              <div className="py-12 text-center text-xs text-[#D8C7B4]">Loading tickets...</div>
            ) : col.list.length === 0 ? (
              <div className="py-12 text-center text-xs text-[#D8C7B4]">No tickets in {col.title}.</div>
            ) : (
              <div className="space-y-4">
                {col.list.map((ord) => {
                  const timer = elapsedText(ord.created_at);
                  return (
                    <motion.div
                      key={ord.id}
                      layout
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      className={`rounded-2xl bg-[#3A2118] border p-4 space-y-3 ${
                        timer.delayed ? 'border-[#EF4444]' : ord.is_priority ? 'border-[#E6B15C]' : 'border-[#F6EFE4]/12'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-extrabold text-sm text-[#F6EFE4]">{ord.order_number}</span>
                          <span className="text-xs font-bold text-[#E6B15C]">{ord.table_code || ord.tableCode}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span
                            className={`inline-flex items-center gap-1 font-mono tabular-nums text-xs font-bold ${
                              timer.delayed ? 'text-[#FCA5A5]' : 'text-[#D8C7B4]'
                            }`}
                          >
                            {timer.delayed && <AlertTriangle className="w-3.5 h-3.5" />}
                            <Clock className="w-3.5 h-3.5" />
                            {timer.text}
                          </span>
                          <button
                            type="button"
                            onClick={() => togglePriority(ord)}
                            title="Toggle Priority"
                            className={`p-1.5 rounded-full cursor-pointer ${
                              ord.is_priority ? 'bg-[#B4532A] text-[#F6EFE4]' : 'bg-[#2B1710] text-[#D8C7B4]'
                            }`}
                          >
                            <Flame className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setKotOrder(ord)}
                            title="Print KOT"
                            className="p-1.5 rounded-full bg-[#2B1710] text-[#E6B15C] hover:text-[#F6EFE4] cursor-pointer"
                          >
                            <Printer className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="space-y-1.5 border-y border-[#F6EFE4]/12 py-2.5 text-xs">
                        {ord.items.map((it) => (
                          <div key={it.id} className="space-y-0.5">
                            <div className="flex justify-between font-semibold text-[#F6EFE4]">
                              <span>{it.name}</span>
                              <span className="font-mono tabular-nums">× {it.quantity}</span>
                            </div>
                            {(it.variant || it.spice_level || it.instructions) && (
                              <div className="text-[11px] text-[#E6B15C]">
                                {[it.variant, it.spice_level, it.instructions].filter(Boolean).join(' · ')}
                              </div>
                            )}
                          </div>
                        ))}
                        {ord.notes && <div className="text-[11px] text-[#F4D08A] pt-1">Order note: {ord.notes}</div>}
                      </div>

                      <div className="flex items-center gap-2">
                        {ord.status === 'CREATED' && (
                          <>
                            <button
                              type="button"
                              onClick={() => transitionOrder(ord.id, 'PREPARING')}
                              className="flex-1 py-2.5 rounded-full bg-[#B4532A] hover:bg-[#933F1D] text-[#F6EFE4] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" /> Accept & Start
                            </button>
                            <button
                              type="button"
                              onClick={() => setRejectModalOrder(ord)}
                              className="px-3.5 py-2.5 rounded-full bg-[#DC2626]/20 hover:bg-[#DC2626]/35 text-[#FCA5A5] text-xs font-bold cursor-pointer"
                            >
                              Reject
                            </button>
                          </>
                        )}
                        {ord.status === 'ACCEPTED' && (
                          <>
                            <button
                              type="button"
                              onClick={() => transitionOrder(ord.id, 'PREPARING')}
                              className="flex-1 py-2.5 rounded-full bg-[#E6B15C] text-[#2B1710] text-xs font-extrabold cursor-pointer"
                            >
                              Start Preparing
                            </button>
                            <button
                              type="button"
                              onClick={() => setRejectModalOrder(ord)}
                              className="px-3.5 py-2.5 rounded-full bg-[#DC2626]/20 text-[#FCA5A5] text-xs font-bold cursor-pointer"
                            >
                              Reject
                            </button>
                          </>
                        )}
                        {ord.status === 'PREPARING' && (
                          <button
                            type="button"
                            onClick={() => transitionOrder(ord.id, 'READY')}
                            className="w-full py-2.5 rounded-full bg-[#16A34A] hover:bg-[#15803D] text-[#F6EFE4] text-xs font-extrabold cursor-pointer"
                          >
                            Mark as Ready
                          </button>
                        )}
                        {ord.status === 'READY' && (
                          <button
                            type="button"
                            onClick={() => transitionOrder(ord.id, 'SERVED')}
                            className="w-full py-2.5 rounded-full bg-[#E6B15C] hover:bg-[#F4D08A] text-[#2B1710] text-xs font-extrabold cursor-pointer"
                          >
                            Mark as Served
                          </button>
                        )}
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            )}
          </section>
        ))}
      </main>

      {/* Bottom Live Feed */}
      <footer className="border-t border-[#F6EFE4]/12 bg-[#2B1710] px-6 py-2.5 text-xs text-[#D8C7B4] flex items-center justify-between gap-4">
        <span className="truncate">
          {activityFeed.length > 0 ? activityFeed[0] : 'Waiting for live kitchen updates...'}
        </span>
        <span className="font-mono tabular-nums shrink-0 text-[#E6B15C]">Total Active: {newOrders.length + preparingOrders.length + readyOrders.length}</span>
      </footer>

      {/* Reject Order Modal */}
      {rejectModalOrder && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-3xl bg-[#2B1710] border border-[#F6EFE4]/15 p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-editorial text-base text-[#F6EFE4]">Reject Order {rejectModalOrder.order_number}</h3>
              <button type="button" onClick={() => setRejectModalOrder(null)} className="text-[#D8C7B4] cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-[#D8C7B4]">Customer will be notified immediately with this reason.</p>
            <input
              type="text"
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#1C0E09] border border-[#F6EFE4]/15 text-xs text-[#F6EFE4]"
            />
            <button
              type="button"
              onClick={() => transitionOrder(rejectModalOrder.id, 'CANCELLED', rejectReason)}
              className="w-full py-3 rounded-full bg-[#DC2626] text-white font-bold text-xs cursor-pointer"
            >
              Confirm Rejection
            </button>
          </div>
        </div>
      )}

      {/* Served History Drawer */}
      {showServedDrawer && (
        <div className="fixed inset-0 z-40 bg-black/70 flex justify-end">
          <div className="w-full max-w-md bg-[#2B1710] border-l border-[#F6EFE4]/15 p-6 overflow-y-auto space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-editorial text-base text-[#F6EFE4]">Served & Completed History</h3>
              <button type="button" onClick={() => setShowServedDrawer(false)} className="text-[#D8C7B4] cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            {servedOrders.map((o) => (
              <div key={o.id} className="rounded-2xl bg-[#3A2118] border border-[#F6EFE4]/12 p-3.5 text-xs space-y-1">
                <div className="flex justify-between font-bold text-[#F6EFE4]">
                  <span>{o.order_number} · {o.table_code}</span>
                  <span className="text-[#34D399]">{o.status}</span>
                </div>
                <div className="text-[#D8C7B4]">{o.items.map((i) => `${i.name} ×${i.quantity}`).join(', ')}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* KOT Print Modal */}
      {kotOrder && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="w-full max-w-xs rounded-2xl bg-white text-black p-6 font-mono text-xs space-y-3">
            <div className="text-center border-b border-dashed border-black pb-2">
              <div className="font-bold text-sm">SANJU KOT TICKET</div>
              <div>{kotOrder.order_number} · TABLE {kotOrder.table_code}</div>
              <div>{new Date(kotOrder.created_at).toLocaleString()}</div>
            </div>
            <div className="space-y-1.5 border-b border-dashed border-black pb-2">
              {kotOrder.items.map((i) => (
                <div key={i.id} className="flex justify-between">
                  <span>{i.name}</span>
                  <span>x{i.quantity}</span>
                </div>
              ))}
            </div>
            <div className="flex gap-2 no-print">
              <button
                type="button"
                onClick={() => window.print()}
                className="flex-1 py-2 rounded-lg bg-black text-white font-bold cursor-pointer"
              >
                Print KOT
              </button>
              <button
                type="button"
                onClick={() => setKotOrder(null)}
                className="px-3 py-2 rounded-lg border border-black cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
