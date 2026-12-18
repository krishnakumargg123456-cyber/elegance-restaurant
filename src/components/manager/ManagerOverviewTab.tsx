import {
  AlertTriangle,
  BellRing,
  CalendarClock,
  ChefHat,
  CheckCircle2,
  ClipboardList,
  Clock,
  Flame,
  LayoutGrid,
  Package,
  ShoppingBag,
  Users,
  Wallet,
} from 'lucide-react';
import {
  canManagerDo,
  formatMoneyOrMasked,
  ManagerStatusBadge,
  type ManagerModuleId,
  type ManagerOverviewPayload,
  type ManagerWorkspacePayload,
} from './managerTypes';

export function ManagerOverviewTab({
  workspace,
  overview,
  managerName,
  selectedBranchName,
  onNavigateModule,
  onAdvanceOrderStatus,
  onResolveRequest,
}: {
  workspace: ManagerWorkspacePayload;
  overview: ManagerOverviewPayload;
  managerName: string;
  selectedBranchName: string;
  onNavigateModule: (mod: ManagerModuleId) => void;
  onAdvanceOrderStatus: (orderId: string, nextStatus: string) => Promise<void>;
  onResolveRequest: (reqId: string) => Promise<void>;
}) {
  const { policy, restaurant } = workspace;
  const { kpis } = overview;

  const canOrders = canManagerDo(policy, 'orders', 'view');
  const canEditOrders = canManagerDo(policy, 'orders', 'edit');
  const canTables = canManagerDo(policy, 'tables', 'view');
  const canRequests = canManagerDo(policy, 'requests', 'view');
  const canEditRequests = canManagerDo(policy, 'requests', 'edit');
  const canReservations = canManagerDo(policy, 'reservations', 'view');
  const canKitchen = canManagerDo(policy, 'kitchen', 'view');
  const canTasks = canManagerDo(policy, 'tasks', 'view');

  const kpiCards: Array<{
    label: string;
    value: string | number;
    sub: string;
    icon: typeof ShoppingBag;
    accent?: string;
    onClick?: () => void;
  }> = [
    {
      label: 'Active Orders',
      value: kpis.activeOrders,
      sub: `${kpis.pendingOrders} pending · ${kpis.preparingOrders} preparing · ${kpis.readyOrders} ready`,
      icon: ShoppingBag,
      onClick: canOrders ? () => onNavigateModule('orders') : undefined,
    },
    {
      label: 'Occupied Tables',
      value: `${kpis.occupiedTables} / ${kpis.totalTables}`,
      sub: `${kpis.availableTables} free · ${kpis.reservedTables} reserved · ${kpis.cleaningTables} cleaning`,
      icon: LayoutGrid,
      onClick: canTables ? () => onNavigateModule('tables') : undefined,
    },
    {
      label: 'Open Requests',
      value: kpis.openRequests,
      sub: `Avg response ${kpis.avgResponseSeconds > 0 ? `${kpis.avgResponseSeconds}s` : '—'}`,
      icon: BellRing,
      accent: kpis.openRequests > 0 ? 'text-[#D97706]' : undefined,
      onClick: canRequests ? () => onNavigateModule('requests') : undefined,
    },
    {
      label: 'Staff On Duty',
      value: kpis.staffOnDuty,
      sub: `${kpis.staffPresentToday} marked present today`,
      icon: Users,
      onClick: canManagerDo(policy, 'attendance', 'view') ? () => onNavigateModule('attendance') : undefined,
    },
    {
      label: 'Delayed Tickets',
      value: kpis.delayedOrders,
      sub: `Avg prep ${kpis.avgPrepMinutes > 0 ? `${kpis.avgPrepMinutes} min` : '—'}`,
      icon: Flame,
      accent: kpis.delayedOrders > 0 ? 'text-[#DC4545]' : undefined,
      onClick: canKitchen ? () => onNavigateModule('kitchen') : undefined,
    },
    {
      label: 'Reservations Today',
      value: kpis.reservationsToday,
      sub: `${kpis.completedToday} orders completed today`,
      icon: CalendarClock,
      onClick: canReservations ? () => onNavigateModule('reservations') : undefined,
    },
  ];

  if (policy.financialAccess) {
    kpiCards.push({
      label: 'Branch Revenue Today',
      value: formatMoneyOrMasked(kpis.revenueTodayPaise),
      sub: `AOV ${formatMoneyOrMasked(kpis.avgOrderValuePaise)}`,
      icon: Wallet,
      accent: 'text-[#16A36A]',
      onClick: canManagerDo(policy, 'pos', 'view') ? () => onNavigateModule('pos') : undefined,
    });
  }

  return (
    <div className="space-y-5">
      {/* Welcome & Operational Status Strip */}
      <div className="rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#6B4E42]">
            <span className="font-bold text-[#B4532A]">{restaurant.name}</span>
            <span>·</span>
            <span>{selectedBranchName}</span>
            <span>·</span>
            <span className="inline-flex items-center gap-1.5 font-semibold text-[#2B1710]">
              <span className={`w-2 h-2 rounded-full ${restaurant.liveStatus.isOpen ? 'bg-[#16A36A]' : 'bg-[#DC4545]'}`} />
              {restaurant.liveStatus.isOpen ? 'Service Open' : 'Store Closed'}
            </span>
          </div>
          <h2 className="text-lg font-extrabold text-[#2B1710]">Welcome back, {managerName}</h2>
          <p className="text-xs text-[#6B4E42]">
            Shift window:{' '}
            <span className="font-mono font-semibold text-[#2B1710]">
              {policy.workHoursStart && policy.workHoursEnd ? `${policy.workHoursStart} – ${policy.workHoursEnd}` : 'Unrestricted (Owner policy)'}
            </span>
            {' · '}
            {policy.financialAccess ? 'Financial visibility enabled' : 'Operational mode (financial totals restricted by Owner)'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canOrders && (
            <button
              type="button"
              onClick={() => onNavigateModule('orders')}
              className="px-3.5 py-2 rounded-xl bg-[#B4532A] hover:bg-[#B4532A] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <ShoppingBag className="w-3.5 h-3.5" /> Live Orders
            </button>
          )}
          {canTables && (
            <button
              type="button"
              onClick={() => onNavigateModule('tables')}
              className="px-3.5 py-2 rounded-xl border border-[#E5D9C8] bg-[#F6EFE4] hover:bg-[#EFE5D5] text-[#2B1710] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <LayoutGrid className="w-3.5 h-3.5 text-[#B4532A]" /> Floor Map
            </button>
          )}
          {canTasks && (
            <button
              type="button"
              onClick={() => onNavigateModule('tasks')}
              className="px-3.5 py-2 rounded-xl border border-[#E5D9C8] bg-[#F6EFE4] hover:bg-[#EFE5D5] text-[#2B1710] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <ClipboardList className="w-3.5 h-3.5 text-[#B4532A]" /> Tasks
            </button>
          )}
        </div>
      </div>

      {/* Real-Time KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              onClick={card.onClick}
              className={`rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-4 flex flex-col justify-between gap-2 transition-colors ${
                card.onClick ? 'cursor-pointer hover:border-[#E6B15C]' : ''
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#6B4E42]">{card.label}</span>
                <div className="w-8 h-8 rounded-xl bg-[#F6EFE4] flex items-center justify-center text-[#B4532A]">
                  <Icon className="w-4 h-4" />
                </div>
              </div>
              <div className={`text-2xl font-extrabold font-mono tabular-nums ${card.accent || 'text-[#2B1710]'}`}>
                {card.value}
              </div>
              <div className="text-[11px] text-[#6B4E42] truncate">{card.sub}</div>
            </div>
          );
        })}
      </div>

      {/* Main Operational Split */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Urgent Orders & Kitchen Queue */}
        {canOrders && (
          <section className="xl:col-span-7 rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#E5D9C8] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShoppingBag className="w-4 h-4 text-[#B4532A]" />
                <h3 className="text-sm font-bold text-[#2B1710]">Active & Urgent Order Queue</h3>
              </div>
              <button
                type="button"
                onClick={() => onNavigateModule('orders')}
                className="text-xs font-bold text-[#B4532A] hover:underline cursor-pointer"
              >
                View All Orders
              </button>
            </div>
            {overview.urgentOrders.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#6B4E42]">
                No active orders right now across your assigned branches.
              </div>
            ) : (
              <div className="divide-y divide-[#EFE5D5]">
                {overview.urgentOrders.slice(0, 7).map((o) => {
                  const nextMap: Record<string, string> = {
                    CREATED: 'ACCEPTED',
                    ACCEPTED: 'PREPARING',
                    PREPARING: 'READY',
                    READY: 'SERVED',
                  };
                  const next = nextMap[o.status];
                  const delayed = o.elapsed_minutes > 20 && o.status !== 'READY';
                  return (
                    <div key={o.id} className="px-5 py-3 flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-xs text-[#2B1710]">{o.order_number}</span>
                          <span className="text-xs font-semibold text-[#44261B]">Table {o.table_code}</span>
                          <span className="text-[11px] text-[#6B4E42]">({o.branch_name})</span>
                          {o.is_priority === 1 && (
                            <span className="text-[10px] font-bold uppercase text-[#DC4545]">Priority</span>
                          )}
                        </div>
                        <div className="text-[11px] text-[#6B4E42] mt-0.5 flex items-center gap-2 font-mono tabular-nums">
                          <span>{o.source}</span>
                          <span>·</span>
                          <span className={delayed ? 'text-[#DC4545] font-bold' : ''}>
                            {o.elapsed_minutes}m elapsed {delayed ? '(Delayed)' : ''}
                          </span>
                          {o.total_paise !== null && (
                            <>
                              <span>·</span>
                              <span className="text-[#2B1710] font-semibold">{formatMoneyOrMasked(o.total_paise)}</span>
                            </>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <ManagerStatusBadge status={o.status} />
                        {canEditOrders && next && (
                          <button
                            type="button"
                            onClick={() => onAdvanceOrderStatus(o.id, next)}
                            className="px-2.5 py-1 rounded-lg bg-[#B4532A] hover:bg-[#B4532A] text-white text-[11px] font-bold cursor-pointer whitespace-nowrap"
                          >
                            Mark {next}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* Open Service Requests + Kitchen Health */}
        <div className={`${canOrders ? 'xl:col-span-5' : 'xl:col-span-12'} space-y-5`}>
          {canRequests && (
            <section className="rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] overflow-hidden">
              <div className="px-5 py-3.5 border-b border-[#E5D9C8] flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <BellRing className="w-4 h-4 text-[#D97706]" />
                  <h3 className="text-sm font-bold text-[#2B1710]">Open Customer Requests</h3>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateModule('requests')}
                  className="text-xs font-bold text-[#B4532A] hover:underline cursor-pointer"
                >
                  Manage Queue
                </button>
              </div>
              {overview.recentRequests.length === 0 ? (
                <div className="p-6 text-center text-xs text-[#6B4E42]">All guest table requests are resolved.</div>
              ) : (
                <div className="divide-y divide-[#EFE5D5]">
                  {overview.recentRequests.slice(0, 5).map((r) => (
                    <div key={r.id} className="px-5 py-3 flex items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-bold text-[#2B1710]">
                          Table {r.table_code} · {r.type.replace(/_/g, ' ')}
                        </div>
                        <div className="text-[11px] text-[#6B4E42] font-mono tabular-nums">
                          {r.branch_name} · Waiting {r.waiting_minutes}m {r.waiter_name ? `· ${r.waiter_name}` : ''}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <ManagerStatusBadge status={r.status} />
                        {canEditRequests && (
                          <button
                            type="button"
                            onClick={() => onResolveRequest(r.id)}
                            className="px-2.5 py-1 rounded-lg bg-[#16A36A] hover:bg-[#15803D] text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <CheckCircle2 className="w-3 h-3" /> Resolve
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {canKitchen && (
            <section className="rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-[#2B1710] flex items-center gap-2">
                  <ChefHat className="w-4 h-4 text-[#B4532A]" /> Kitchen Load & Prep Health
                </h3>
                <button
                  type="button"
                  onClick={() => onNavigateModule('kitchen')}
                  className="text-xs font-bold text-[#B4532A] hover:underline cursor-pointer"
                >
                  Open Monitor
                </button>
              </div>
              <div className="grid grid-cols-3 gap-3 text-center">
                <div className="rounded-xl bg-[#F6EFE4] p-3">
                  <div className="text-[11px] text-[#6B4E42] font-semibold">Preparing</div>
                  <div className="text-lg font-extrabold font-mono text-[#2B1710] mt-0.5 tabular-nums">{kpis.preparingOrders}</div>
                </div>
                <div className="rounded-xl bg-[#F6EFE4] p-3">
                  <div className="text-[11px] text-[#6B4E42] font-semibold">Ready</div>
                  <div className="text-lg font-extrabold font-mono text-[#16A36A] mt-0.5 tabular-nums">{kpis.readyOrders}</div>
                </div>
                <div className="rounded-xl bg-[#F6EFE4] p-3">
                  <div className="text-[11px] text-[#6B4E42] font-semibold">Delayed (&gt;20m)</div>
                  <div className={`text-lg font-extrabold font-mono mt-0.5 tabular-nums ${kpis.delayedOrders > 0 ? 'text-[#DC4545]' : 'text-[#2B1710]'}`}>
                    {kpis.delayedOrders}
                  </div>
                </div>
              </div>
            </section>
          )}
        </div>
      </div>

      {/* Bottom Operational Trio: Reservations, Active Staff, Low Stock */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {canReservations && (
          <section className="rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#E5D9C8] flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#2B1710] flex items-center gap-2">
                <CalendarClock className="w-4 h-4 text-[#B4532A]" /> Upcoming Reservations
              </h3>
              <button
                type="button"
                onClick={() => onNavigateModule('reservations')}
                className="text-xs font-bold text-[#B4532A] hover:underline cursor-pointer"
              >
                All
              </button>
            </div>
            {overview.upcomingReservations.length === 0 ? (
              <div className="p-6 text-xs text-[#6B4E42] text-center">No upcoming table reservations.</div>
            ) : (
              <div className="divide-y divide-[#EFE5D5]">
                {overview.upcomingReservations.slice(0, 5).map((r) => (
                  <div key={r.id} className="px-5 py-3 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <div className="font-bold text-[#2B1710] truncate">
                        {r.customer_name} ({r.party_size}p)
                      </div>
                      <div className="text-[11px] font-mono text-[#6B4E42] tabular-nums">
                        {r.reserved_for.replace('T', ' ')} {r.table_code ? `· ${r.table_code}` : ''}
                      </div>
                    </div>
                    <ManagerStatusBadge status={r.status} />
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {(canManagerDo(policy, 'staff', 'view') || canManagerDo(policy, 'attendance', 'view')) && (
          <section className="rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#E5D9C8] flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#2B1710] flex items-center gap-2">
                <Clock className="w-4 h-4 text-[#16A36A]" /> Active Staff On Shift
              </h3>
              <button
                type="button"
                onClick={() => onNavigateModule('attendance')}
                className="text-xs font-bold text-[#B4532A] hover:underline cursor-pointer"
              >
                Shifts
              </button>
            </div>
            {overview.activeStaffOnDuty.length === 0 ? (
              <div className="p-6 text-xs text-[#6B4E42] text-center">No active shifts clocked in right now.</div>
            ) : (
              <div className="divide-y divide-[#EFE5D5]">
                {overview.activeStaffOnDuty.slice(0, 5).map((s) => (
                  <div key={s.id} className="px-5 py-3 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <div className="font-bold text-[#2B1710] truncate">{s.full_name}</div>
                      <div className="text-[11px] text-[#6B4E42] truncate">
                        {s.role} · {s.shift_name} · {s.branch_name}
                      </div>
                    </div>
                    <ManagerStatusBadge status="ACTIVE" />
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {canManagerDo(policy, 'inventory', 'view') && (
          <section className="rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#E5D9C8] flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#2B1710] flex items-center gap-2">
                <Package className="w-4 h-4 text-[#D97706]" /> Low Stock Alerts
              </h3>
              <button
                type="button"
                onClick={() => onNavigateModule('inventory')}
                className="text-xs font-bold text-[#B4532A] hover:underline cursor-pointer"
              >
                Stock
              </button>
            </div>
            {overview.lowStockAlerts.length === 0 ? (
              <div className="p-6 text-xs text-[#6B4E42] text-center">All tracked ingredients are above reorder level.</div>
            ) : (
              <div className="divide-y divide-[#EFE5D5]">
                {overview.lowStockAlerts.slice(0, 5).map((ing) => (
                  <div key={ing.id} className="px-5 py-3 flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <AlertTriangle className="w-3.5 h-3.5 text-[#D97706] shrink-0" />
                      <span className="font-bold text-[#2B1710] truncate">{ing.name}</span>
                    </div>
                    <span className="font-mono font-bold text-[#DC4545] tabular-nums whitespace-nowrap">
                      {ing.stock_qty} / {ing.reorder_level} {ing.unit}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
