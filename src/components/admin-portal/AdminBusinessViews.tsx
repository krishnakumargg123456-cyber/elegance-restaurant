import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Edit3,
  Lock,
  Minus,
  Package,
  Plus,
  RefreshCw,
  Trash2,
  UserCheck,
  Warehouse,
  X,
} from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { formatPaise } from '../../types/sanju';
import {
  LuxuryConfirmDialog,
  LuxuryEmptyState,
  LuxuryLoadingSkeleton,
} from '../dashboards/EleganceDashboardShell';
import { formatShortTime } from './adminTypes';

interface InventoryPayload {
  ingredients: Array<Record<string, unknown>>;
  suppliers: Array<Record<string, unknown>>;
  transactions: Array<Record<string, unknown>>;
  menuStockLogs: Array<Record<string, unknown>>;
  lowStockDishes: Array<{
    id: string;
    name: string;
    cuisine: string;
    pricePaise: number;
    isAvailable: number;
    stockQty: number | null;
    lowStockThreshold: number;
    imageUrl: string | null;
  }>;
  ingredientAlerts: Array<Record<string, unknown>>;
}

function isExpiringSoon(expiryDate: unknown): boolean {
  if (!expiryDate) return false;
  const ms = Date.parse(String(expiryDate));
  return Number.isFinite(ms) && ms <= Date.now() + 7 * 86_400_000;
}

/* ============================================================================
 * 1. INVENTORY & PANTRY MANAGEMENT VIEW (CRUD + Expiry + Stock Logs)
 * ============================================================================ */
export function AdminInventoryView({
  searchQuery,
  refreshKey,
  onNotify,
  onAfterMutation,
}: {
  searchQuery: string;
  refreshKey: number;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
  onAfterMutation: () => void;
}) {
  const [data, setData] = useState<InventoryPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Record<string, unknown> | null>(null);
  const [delTarget, setDelTarget] = useState<Record<string, unknown> | null>(null);

  const [name, setName] = useState('');
  const [category, setCategory] = useState('Produce');
  const [unit, setUnit] = useState('kg');
  const [stockQty, setStockQty] = useState('10');
  const [reorderLevel, setReorderLevel] = useState('4');
  const [maxStock, setMaxStock] = useState('50');
  const [unitCostInr, setUnitCostInr] = useState('150');
  const [supplierId, setSupplierId] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [storageLocation, setStorageLocation] = useState('Cold Store A');

  const load = useCallback(() => {
    setLoading(true);
    apiRequest<InventoryPayload>('/api/admin/restaurant/inventory')
      .then(setData)
      .catch((err) => onNotify('error', err instanceof Error ? err.message : 'Unable to load inventory.'))
      .finally(() => setLoading(false));
  }, [onNotify]);

  useEffect(() => {
    load();
  }, [load, refreshKey]);

  function openAddModal() {
    setEditing(null);
    setName('');
    setCategory('Produce');
    setUnit('kg');
    setStockQty('15');
    setReorderLevel('5');
    setMaxStock('50');
    setUnitCostInr('180');
    setSupplierId(String(data?.suppliers?.[0]?.id || ''));
    setExpiryDate('');
    setStorageLocation('Dry Pantry');
    setModalOpen(true);
  }

  function openEditModal(ing: Record<string, unknown>) {
    setEditing(ing);
    setName(String(ing.name || ''));
    setCategory(String(ing.category || 'Produce'));
    setUnit(String(ing.unit || 'kg'));
    setStockQty(String(ing.stock_qty ?? 0));
    setReorderLevel(String(ing.reorder_level ?? 5));
    setMaxStock(String(ing.max_stock ?? 50));
    setUnitCostInr(String(Math.round(Number(ing.unit_cost_paise || 0) / 100)));
    setSupplierId(String(ing.supplier_id || ''));
    setExpiryDate(String(ing.expiry_date || ''));
    setStorageLocation(String(ing.storage_location || ''));
    setModalOpen(true);
  }

  async function saveIngredient(e: React.FormEvent) {
    e.preventDefault();
    const payload = {
      name: name.trim(),
      category: category.trim(),
      unit: unit.trim(),
      stockQty: Number(stockQty),
      reorderLevel: Number(reorderLevel),
      maxStock: Number(maxStock || 50),
      unitCostInr: Number(unitCostInr || 0),
      supplierId: supplierId || null,
      expiryDate: expiryDate || null,
      storageLocation: storageLocation.trim() || null,
    };
    try {
      if (editing) {
        await apiRequest(`/api/admin/restaurant/inventory/${editing.id}`, {
          method: 'PATCH',
          body: payload,
        });
        onNotify('success', `${name.trim()} updated.`);
      } else {
        await apiRequest('/api/admin/restaurant/inventory', {
          method: 'POST',
          body: payload,
        });
        onNotify('success', `${name.trim()} added to inventory.`);
      }
      setModalOpen(false);
      load();
      onAfterMutation();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to save ingredient.');
    }
  }

  async function adjustQty(ing: Record<string, unknown>, delta: number) {
    try {
      await apiRequest(`/api/admin/restaurant/inventory/${ing.id}`, {
        method: 'PATCH',
        body: {
          deltaQty: delta,
          reason: delta > 0 ? 'Quick Admin Restock' : 'Kitchen Usage Deduction',
        },
      });
      onNotify('info', `${String(ing.name)} adjusted by ${delta > 0 ? `+${delta}` : delta} ${String(ing.unit)}.`);
      load();
      onAfterMutation();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Adjustment failed.');
    }
  }

  async function confirmDelete() {
    if (!delTarget) return;
    try {
      await apiRequest(`/api/admin/restaurant/inventory/${delTarget.id}`, { method: 'DELETE' });
      onNotify('success', `${String(delTarget.name)} deleted.`);
      setDelTarget(null);
      load();
      onAfterMutation();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Delete failed.');
    }
  }

  const q = searchQuery.trim().toLowerCase();
  const ingredients = (data?.ingredients || []).filter((i) =>
    !q
      ? true
      : String(i.name || '').toLowerCase().includes(q) ||
        String(i.category || '').toLowerCase().includes(q) ||
        String(i.supplier_name || i.linked_supplier_name || '').toLowerCase().includes(q)
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="font-luxury text-2xl sm:text-3xl text-[#111111]">Pantry &amp; Inventory</h1>
          <p className="text-xs text-[#74785A] mt-0.5 tabular-nums">
            {ingredients.length} tracked ingredients · real-time batch expiry &amp; stock audit trail
          </p>
        </div>
        <button
          type="button"
          onClick={openAddModal}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#111111] px-4 py-2 text-xs font-semibold text-[#F8F5EF] cursor-pointer self-start"
        >
          <Plus className="h-3.5 w-3.5 text-[#C6A15B]" />
          <span>Add Ingredient</span>
        </button>
      </div>

      {loading || !data ? (
        <LuxuryLoadingSkeleton rows={5} />
      ) : ingredients.length === 0 ? (
        <LuxuryEmptyState
          icon={<Package className="h-5 w-5" />}
          title="No Matching Ingredients"
          description="Add ingredients with reorder levels and supplier links to monitor pantry stock."
        />
      ) : (
        <div className="rounded-2xl border border-[#E7E0D3] bg-white overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#FAF8F4] text-[11px] font-medium text-[#74785A] border-b border-[#E7E0D3]">
                <tr>
                  <th className="px-4 py-3">Ingredient</th>
                  <th className="px-4 py-3">Supplier &amp; Zone</th>
                  <th className="px-4 py-3">Expiry</th>
                  <th className="px-4 py-3 text-right">Stock</th>
                  <th className="px-4 py-3 text-right">Quick Adjust</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E7E0D3]/65">
                {ingredients.map((ing) => {
                  const qty = Number(ing.stock_qty || 0);
                  const reorder = Number(ing.reorder_level || 0);
                  const low = qty <= reorder;
                  const expSoon = isExpiringSoon(ing.expiry_date);

                  return (
                    <tr key={String(ing.id)} className="hover:bg-[#FAF8F4]">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-[#111111]">{String(ing.name)}</p>
                        <p className="text-[11px] text-[#74785A]">
                          {String(ing.category || 'Pantry')} · Reorder ≤ {reorder} {String(ing.unit)}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-[#242424]">
                        <p>{String(ing.linked_supplier_name || ing.supplier_name || 'Direct Market')}</p>
                        <p className="text-[11px] text-[#74785A]">
                          {String(ing.storage_location || 'Main Kitchen')}
                        </p>
                      </td>
                      <td
                        className={`px-4 py-3 tabular-nums ${
                          expSoon ? 'text-[#B85D3B] font-semibold' : 'text-[#74785A]'
                        }`}
                      >
                        {ing.expiry_date ? String(ing.expiry_date) : 'No Expiry'}
                      </td>
                      <td
                        className={`px-4 py-3 text-right font-mono font-semibold tabular-nums ${
                          low ? 'text-[#B85D3B]' : 'text-[#111111]'
                        }`}
                      >
                        {qty} {String(ing.unit)}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => adjustQty(ing, -1)}
                            className="h-7 w-7 rounded-lg border border-[#E7E0D3] bg-white inline-flex items-center justify-center cursor-pointer hover:border-[#C6A15B]"
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => adjustQty(ing, 5)}
                            className="h-7 px-2 rounded-lg bg-[#111111] text-white text-[11px] font-medium inline-flex items-center justify-center cursor-pointer"
                          >
                            +5
                          </button>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openEditModal(ing)}
                          className="rounded-lg border border-[#E7E0D3] p-1.5 mr-1 cursor-pointer hover:border-[#C6A15B]"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDelTarget(ing)}
                          className="rounded-lg border border-[#E7E0D3] p-1.5 text-[#9E2A2B] cursor-pointer hover:border-[#9E2A2B]/50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Stock Adjustment History */}
      {data && data.transactions.length > 0 && (
        <div className="rounded-2xl border border-[#E7E0D3] bg-white p-5 space-y-3">
          <h2 className="font-luxury text-lg text-[#111111]">Recent Pantry Stock Logs</h2>
          <div className="divide-y divide-[#E7E0D3]/65 text-xs">
            {data.transactions.slice(0, 8).map((tx) => (
              <div key={String(tx.id)} className="py-2 flex items-center justify-between gap-2">
                <div>
                  <span className="font-semibold text-[#111111]">{String(tx.ingredient_name)}</span>
                  <span className="text-[#74785A]"> · {String(tx.reason)}</span>
                </div>
                <div className="text-right font-mono tabular-nums">
                  <span className={Number(tx.delta_qty) >= 0 ? 'text-[#5F6C50]' : 'text-[#B85D3B]'}>
                    {Number(tx.delta_qty) >= 0 ? '+' : ''}
                    {Number(tx.delta_qty)} {String(tx.unit)}
                  </span>
                  <span className="text-[#74785A] ml-3">{formatShortTime(String(tx.created_at))}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Ingredient Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#111111]/65 p-4 backdrop-blur-xs">
          <form
            onSubmit={saveIngredient}
            className="w-full max-w-lg rounded-2xl border border-[#E7E0D3] bg-white p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#E7E0D3] pb-3">
              <h3 className="font-luxury text-xl text-[#111111]">
                {editing ? `Edit ${String(editing.name)}` : 'Add Pantry Ingredient'}
              </h3>
              <button type="button" onClick={() => setModalOpen(false)} className="cursor-pointer text-[#74785A]">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block text-[11px] font-medium mb-1">Ingredient Name</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-xl border border-[#E7E0D3] bg-[#FAF8F4] px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium mb-1">Category</label>
                <input
                  type="text"
                  required
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full rounded-xl border border-[#E7E0D3] bg-[#FAF8F4] px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium mb-1">Unit (kg, L, pcs, g)</label>
                <input
                  type="text"
                  required
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                  className="w-full rounded-xl border border-[#E7E0D3] bg-[#FAF8F4] px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium mb-1">Current Stock</label>
                <input
                  type="number"
                  step="0.1"
                  required
                  value={stockQty}
                  onChange={(e) => setStockQty(e.target.value)}
                  className="w-full rounded-xl border border-[#E7E0D3] bg-[#FAF8F4] px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium mb-1">Reorder Alert Threshold</label>
                <input
                  type="number"
                  step="0.1"
                  required
                  value={reorderLevel}
                  onChange={(e) => setReorderLevel(e.target.value)}
                  className="w-full rounded-xl border border-[#E7E0D3] bg-[#FAF8F4] px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium mb-1">Expiry Date</label>
                <input
                  type="date"
                  value={expiryDate}
                  onChange={(e) => setExpiryDate(e.target.value)}
                  className="w-full rounded-xl border border-[#E7E0D3] bg-[#FAF8F4] px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium mb-1">Supplier</label>
                <select
                  value={supplierId}
                  onChange={(e) => setSupplierId(e.target.value)}
                  className="w-full rounded-xl border border-[#E7E0D3] bg-[#FAF8F4] px-3 py-2"
                >
                  <option value="">Direct Purchase</option>
                  {(data?.suppliers || []).map((s) => (
                    <option key={String(s.id)} value={String(s.id)}>
                      {String(s.name)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium mb-1">Storage Location</label>
                <input
                  type="text"
                  value={storageLocation}
                  onChange={(e) => setStorageLocation(e.target.value)}
                  className="w-full rounded-xl border border-[#E7E0D3] bg-[#FAF8F4] px-3 py-2"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-xl border border-[#E7E0D3] px-4 py-2 text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-xl bg-[#111111] px-5 py-2 text-xs font-semibold text-[#F8F5EF] cursor-pointer"
              >
                {editing ? 'Save Changes' : 'Add Ingredient'}
              </button>
            </div>
          </form>
        </div>
      )}

      <LuxuryConfirmDialog
        open={Boolean(delTarget)}
        title="Delete Ingredient"
        message={`Remove "${String(delTarget?.name || '')}" from pantry inventory?`}
        confirmLabel="Delete"
        onConfirm={confirmDelete}
        onCancel={() => setDelTarget(null)}
      />
    </div>
  );
}

/* ============================================================================
 * 2. SUPPLIERS MANAGEMENT VIEW
 * ============================================================================ */
export function AdminSuppliersView({
  refreshKey,
  onNotify,
  onAfterMutation,
}: {
  refreshKey: number;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
  onAfterMutation: () => void;
}) {
  const [suppliers, setSuppliers] = useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Record<string, unknown> | null>(null);
  const [delTarget, setDelTarget] = useState<Record<string, unknown> | null>(null);

  const [name, setName] = useState('');
  const [contactName, setContactName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [categoriesText, setCategoriesText] = useState('Dairy, Spices');

  const load = useCallback(() => {
    setLoading(true);
    apiRequest<{ suppliers: Array<Record<string, unknown>> }>('/api/admin/restaurant/suppliers')
      .then((res) => setSuppliers(res.suppliers || []))
      .catch((err) => onNotify('error', err instanceof Error ? err.message : 'Unable to load suppliers.'))
      .finally(() => setLoading(false));
  }, [onNotify]);

  useEffect(() => {
    load();
  }, [load, refreshKey]);

  function openAdd() {
    setEditing(null);
    setName('');
    setContactName('');
    setPhone('');
    setEmail('');
    setAddress('');
    setCategoriesText('Produce, Spices');
    setModalOpen(true);
  }

  function openEdit(s: Record<string, unknown>) {
    setEditing(s);
    setName(String(s.name || ''));
    setContactName(String(s.contact_name || ''));
    setPhone(String(s.phone || ''));
    setEmail(String(s.email || ''));
    setAddress(String(s.address || ''));
    setCategoriesText(Array.isArray(s.categories) ? s.categories.join(', ') : '');
    setModalOpen(true);
  }

  async function submitSupplier(e: React.FormEvent) {
    e.preventDefault();
    const categories = categoriesText
      .split(',')
      .map((c) => c.trim())
      .filter(Boolean);
    const body = {
      name: name.trim(),
      contactName: contactName.trim() || undefined,
      phone: phone.trim() || undefined,
      email: email.trim() || '',
      address: address.trim() || undefined,
      categories,
    };
    try {
      if (editing) {
        await apiRequest(`/api/admin/restaurant/suppliers/${editing.id}`, { method: 'PATCH', body });
        onNotify('success', `${name.trim()} updated.`);
      } else {
        await apiRequest('/api/admin/restaurant/suppliers', { method: 'POST', body });
        onNotify('success', `${name.trim()} added.`);
      }
      setModalOpen(false);
      load();
      onAfterMutation();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to save supplier.');
    }
  }

  async function confirmDelete() {
    if (!delTarget) return;
    try {
      await apiRequest(`/api/admin/restaurant/suppliers/${delTarget.id}`, { method: 'DELETE' });
      onNotify('success', `${String(delTarget.name)} removed.`);
      setDelTarget(null);
      load();
      onAfterMutation();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to delete supplier.');
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="font-luxury text-2xl sm:text-3xl text-[#111111]">Culinary Suppliers</h1>
          <p className="text-xs text-[#74785A] mt-0.5">
            Artisanal spice merchants, dairy partners, and specialty importers
          </p>
        </div>
        <button
          type="button"
          onClick={openAdd}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#111111] px-4 py-2 text-xs font-semibold text-[#F8F5EF] cursor-pointer self-start"
        >
          <Plus className="h-3.5 w-3.5 text-[#C6A15B]" />
          <span>Add Supplier</span>
        </button>
      </div>

      {loading ? (
        <LuxuryLoadingSkeleton rows={4} />
      ) : suppliers.length === 0 ? (
        <LuxuryEmptyState
          icon={<Warehouse className="h-5 w-5" />}
          title="No Suppliers Listed"
          description="Add your trusted ingredient vendors to link them with pantry inventory."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {suppliers.map((s) => (
            <div key={String(s.id)} className="rounded-2xl border border-[#E7E0D3] bg-white p-5 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-luxury text-lg text-[#111111]">{String(s.name)}</h3>
                  <p className="text-xs text-[#74785A]">
                    {String(s.contact_name || 'Account Desk')} · {String(s.status || 'ACTIVE')}
                  </p>
                </div>
                <div className="flex gap-1">
                  <button
                    type="button"
                    onClick={() => openEdit(s)}
                    className="rounded-lg border border-[#E7E0D3] p-1.5 cursor-pointer hover:border-[#C6A15B]"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDelTarget(s)}
                    className="rounded-lg border border-[#E7E0D3] p-1.5 text-[#9E2A2B] cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              <div className="text-xs text-[#242424] space-y-1">
                {Boolean(s.phone) && <p>{String(s.phone)}</p>}
                {Boolean(s.email) && <p className="text-[#74785A]">{String(s.email)}</p>}
                {Boolean(s.address) && <p className="text-[#74785A]">{String(s.address)}</p>}
              </div>
              {Array.isArray(s.categories) && s.categories.length > 0 && (
                <p className="text-[11px] font-medium text-[#9C7632] pt-2 border-t border-[#E7E0D3]/60">
                  Supplies: {s.categories.join(' · ')}
                </p>
              )}
            </div>
          ))}
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#111111]/65 p-4 backdrop-blur-xs">
          <form
            onSubmit={submitSupplier}
            className="w-full max-w-md rounded-2xl border border-[#E7E0D3] bg-white p-6 space-y-4 shadow-2xl text-xs"
          >
            <div className="flex items-center justify-between border-b border-[#E7E0D3] pb-3">
              <h3 className="font-luxury text-xl text-[#111111]">
                {editing ? 'Edit Supplier' : 'Add Supplier'}
              </h3>
              <button type="button" onClick={() => setModalOpen(false)} className="cursor-pointer text-[#74785A]">
                <X className="h-4 w-4" />
              </button>
            </div>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Supplier Company Name"
              className="w-full rounded-xl border border-[#E7E0D3] bg-[#FAF8F4] px-3 py-2"
            />
            <input
              type="text"
              value={contactName}
              onChange={(e) => setContactName(e.target.value)}
              placeholder="Contact Person"
              className="w-full rounded-xl border border-[#E7E0D3] bg-[#FAF8F4] px-3 py-2"
            />
            <div className="grid grid-cols-2 gap-3">
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Phone"
                className="w-full rounded-xl border border-[#E7E0D3] bg-[#FAF8F4] px-3 py-2"
              />
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Email"
                className="w-full rounded-xl border border-[#E7E0D3] bg-[#FAF8F4] px-3 py-2"
              />
            </div>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="City / Warehouse Address"
              className="w-full rounded-xl border border-[#E7E0D3] bg-[#FAF8F4] px-3 py-2"
            />
            <input
              type="text"
              value={categoriesText}
              onChange={(e) => setCategoriesText(e.target.value)}
              placeholder="Categories (comma-separated: Dairy, Spices)"
              className="w-full rounded-xl border border-[#E7E0D3] bg-[#FAF8F4] px-3 py-2"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-xl border border-[#E7E0D3] px-4 py-2 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-xl bg-[#111111] px-5 py-2 font-semibold text-[#F8F5EF] cursor-pointer"
              >
                Save Supplier
              </button>
            </div>
          </form>
        </div>
      )}

      <LuxuryConfirmDialog
        open={Boolean(delTarget)}
        title="Delete Supplier"
        message={`Remove "${String(delTarget?.name || '')}" from your supplier directory?`}
        confirmLabel="Remove"
        onConfirm={confirmDelete}
        onCancel={() => setDelTarget(null)}
      />
    </div>
  );
}

/* ============================================================================
 * 3. STOCK ALERTS VIEW (Menu Dishes + Pantry Ingredients Quick Restock)
 * ============================================================================ */
export function AdminStockAlertsView({
  refreshKey,
  onNotify,
  onAfterMutation,
}: {
  refreshKey: number;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
  onAfterMutation: () => void;
}) {
  const [data, setData] = useState<InventoryPayload | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => {
    setLoading(true);
    apiRequest<InventoryPayload>('/api/admin/restaurant/inventory')
      .then(setData)
      .catch((err) => onNotify('error', err instanceof Error ? err.message : 'Unable to load alerts.'))
      .finally(() => setLoading(false));
  }, [onNotify]);

  useEffect(() => {
    load();
  }, [load, refreshKey]);

  async function restockDish(dishId: string, name: string) {
    try {
      await apiRequest(`/api/admin/restaurant/menu/${dishId}`, {
        method: 'PATCH',
        body: { isAvailable: true, stockQty: 20 },
      });
      onNotify('success', `${name} restocked to 20 portions & enabled.`);
      load();
      onAfterMutation();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Restock failed.');
    }
  }

  async function restockIngredient(id: string, name: string, unit: string) {
    try {
      await apiRequest(`/api/admin/restaurant/inventory/${id}`, {
        method: 'PATCH',
        body: { deltaQty: 10, reason: 'Stock Alert Replenishment' },
      });
      onNotify('success', `Added +10 ${unit} of ${name}.`);
      load();
      onAfterMutation();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Replenishment failed.');
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="font-luxury text-2xl sm:text-3xl text-[#111111]">Stock &amp; Expiry Alerts</h1>
          <p className="text-xs text-[#74785A] mt-0.5">
            Dishes nearing sell-out and pantry batches below reorder threshold or expiring soon
          </p>
        </div>
        <button
          type="button"
          onClick={load}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#E7E0D3] bg-white px-3.5 py-2 text-xs font-medium cursor-pointer self-start"
        >
          <RefreshCw className="h-3.5 w-3.5 text-[#C6A15B]" />
          <span>Refresh Alerts</span>
        </button>
      </div>

      {loading || !data ? (
        <LuxuryLoadingSkeleton rows={4} />
      ) : data.lowStockDishes.length === 0 && data.ingredientAlerts.length === 0 ? (
        <LuxuryEmptyState
          icon={<CheckCircle2 className="h-5 w-5" />}
          title="Zero Active Stock Alerts"
          description="All signature menu dishes and kitchen ingredients are stocked above threshold."
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-2xl border border-[#E7E0D3] bg-white p-5 space-y-4">
            <h2 className="font-luxury text-lg text-[#111111] flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-[#B85D3B]" />
              <span>Menu Dish Alerts ({data.lowStockDishes.length})</span>
            </h2>
            {data.lowStockDishes.length === 0 ? (
              <p className="text-xs text-[#74785A]">All menu dishes are currently stocked.</p>
            ) : (
              <div className="divide-y divide-[#E7E0D3]/65 text-xs">
                {data.lowStockDishes.map((d) => (
                  <div key={d.id} className="py-3 flex items-center justify-between gap-3">
                    <div>
                      <p className="font-semibold text-[#111111]">{d.name}</p>
                      <p className="text-[11px] text-[#74785A]">
                        {d.cuisine} · {formatPaise(d.pricePaise)} ·{' '}
                        {!d.isAvailable || d.stockQty === 0
                          ? 'Sold Out'
                          : `${d.stockQty} portions left`}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => restockDish(d.id, d.name)}
                      className="rounded-xl bg-[#111111] px-3 py-1.5 text-[11px] font-semibold text-[#F8F5EF] cursor-pointer whitespace-nowrap"
                    >
                      Restock +20
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-[#E7E0D3] bg-white p-5 space-y-4">
            <h2 className="font-luxury text-lg text-[#111111] flex items-center gap-2">
              <Package className="h-4 w-4 text-[#9C7632]" />
              <span>Pantry &amp; Expiry Alerts ({data.ingredientAlerts.length})</span>
            </h2>
            {data.ingredientAlerts.length === 0 ? (
              <p className="text-xs text-[#74785A]">All pantry ingredients are healthy.</p>
            ) : (
              <div className="divide-y divide-[#E7E0D3]/65 text-xs">
                {data.ingredientAlerts.map((ing) => (
                  <div key={String(ing.id)} className="py-3 flex items-center justify-between gap-3">
                    <div>
                      <p className="font-semibold text-[#111111]">{String(ing.name)}</p>
                      <p className="text-[11px] text-[#74785A]">
                        Stock: {Number(ing.stock_qty)} {String(ing.unit)} (Min:{' '}
                        {Number(ing.reorder_level)})
                        {ing.expiry_date ? ` · Exp ${String(ing.expiry_date)}` : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        restockIngredient(String(ing.id), String(ing.name), String(ing.unit))
                      }
                      className="rounded-xl border border-[#C6A15B] px-3 py-1.5 text-[11px] font-semibold text-[#9C7632] hover:bg-[#111111] hover:text-[#F8F5EF] cursor-pointer whitespace-nowrap"
                    >
                      +10 {String(ing.unit)}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/* ============================================================================
 * 4. STAFF ROSTER & RBAC OVERVIEW (Respecting Owner Exclusivity)
 * ============================================================================ */
export function AdminStaffView({
  refreshKey,
}: {
  refreshKey: number;
}) {
  const [staff, setStaff] = useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    apiRequest<{ staff: Array<Record<string, unknown>> }>('/api/admin/restaurant/staff')
      .then((res) => setStaff(res.staff || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [refreshKey]);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-luxury text-2xl sm:text-3xl text-[#111111]">Staff Roster</h1>
        <p className="text-xs text-[#74785A] mt-0.5">
          Active hospitality leadership, kitchen team, and dining room shifts
        </p>
      </div>

      <div className="rounded-2xl border border-[#C6A15B]/35 bg-[#FFFDF8] p-4 text-xs text-[#9C7632] flex items-center gap-2.5">
        <Lock className="h-4 w-4 shrink-0" />
        <span>
          Role invitations, promotions, and permission changes are strictly governed by the Restaurant
          Owner portal.
        </span>
      </div>

      {loading ? (
        <LuxuryLoadingSkeleton rows={4} />
      ) : staff.length === 0 ? (
        <LuxuryEmptyState
          icon={<UserCheck className="h-5 w-5" />}
          title="No Active Staff Found"
          description="Active restaurant team members will appear here."
        />
      ) : (
        <div className="rounded-2xl border border-[#E7E0D3] bg-white overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#FAF8F4] text-[11px] font-medium text-[#74785A] border-b border-[#E7E0D3]">
                <tr>
                  <th className="px-4 py-3">Team Member</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Status &amp; Shift</th>
                  <th className="px-4 py-3">Permissions Scope</th>
                  <th className="px-4 py-3 text-right">Last Sign-In</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E7E0D3]/65">
                {staff.map((m) => {
                  const perms = Array.isArray(m.permissions) ? (m.permissions as string[]) : [];
                  const shift = m.activeShift as { shift_name?: string } | null;
                  return (
                    <tr key={String(m.id)} className="hover:bg-[#FAF8F4]">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-[#111111]">{String(m.full_name)}</p>
                        <p className="text-[11px] text-[#74785A]">{String(m.email || m.phone || '—')}</p>
                      </td>
                      <td className="px-4 py-3 font-semibold text-[#9C7632]">{String(m.role)}</td>
                      <td className="px-4 py-3">
                        <span className={m.isActive ? 'text-[#5F6C50]' : 'text-[#9E2A2B]'}>
                          {m.isActive ? 'Active' : 'Suspended'}
                        </span>
                        {shift?.shift_name && (
                          <span className="text-[#74785A]"> · {shift.shift_name} Shift</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-[11px] text-[#74785A] max-w-xs truncate">
                        {perms.includes('*')
                          ? 'Full Restaurant Authority'
                          : perms.length > 0
                          ? perms.join(', ')
                          : 'Station Access'}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-[11px] text-[#74785A] tabular-nums">
                        {formatShortTime(m.last_login_at ? String(m.last_login_at) : null)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
