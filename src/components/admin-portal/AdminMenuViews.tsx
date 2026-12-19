import { useCallback, useEffect, useState } from 'react';
import {
  Edit3,
  Eye,
  EyeOff,
  LayoutGrid,
  List,
  Plus,
  Trash2,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { notifyStorefrontMutation } from '../../lib/useWebsiteSettings';
import { formatPaise } from '../../types/sanju';
import { LuxuryConfirmDialog, LuxuryEmptyState, LuxuryLoadingSkeleton } from '../dashboards/EleganceDashboardShell';
import { CouponsPanel, MenuManagementPanel, type CategoryRow } from '../dashboards/EleganceManagementPanels';
import { DISH_IMAGE_PRESETS, type DishRow } from './adminTypes';

/* ============================================================================
 * 1. PHOTO-FIRST MENU CATALOGUE (Reference 00:12–00:13: Stock Health Bar + Grid/Table)
 * ============================================================================ */
export function AdminMenuCatalogueView({
  searchQuery,
  canDelete,
  openAddTrigger,
  refreshKey,
  onNotify,
  onAfterMutation,
}: {
  searchQuery: string;
  canDelete: boolean;
  openAddTrigger: number;
  refreshKey: number;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
  onAfterMutation: () => void;
}) {
  const [categories, setCategories] = useState<CategoryRow[]>([]);
  const [items, setItems] = useState<DishRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedCat, setSelectedCat] = useState('ALL');
  const [dietFilter, setDietFilter] = useState<'ALL' | 'VEG' | 'NON_VEG'>('ALL');
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('grid');

  // Add/Edit Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<DishRow | null>(null);
  const [name, setName] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [cuisine, setCuisine] = useState('Indian');
  const [priceInr, setPriceInr] = useState('');
  const [description, setDescription] = useState('');
  const [imageUrl, setImageUrl] = useState(DISH_IMAGE_PRESETS[0].url);
  const [isVeg, setIsVeg] = useState(true);
  const [isPopular, setIsPopular] = useState(false);
  const [isBestseller, setIsBestseller] = useState(false);
  const [stockQty, setStockQty] = useState('');
  const [prepMinutes, setPrepMinutes] = useState('15');
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<DishRow | null>(null);

  const load = useCallback(() => {
    setLoading(true);
    apiRequest<{ categories: CategoryRow[]; items: DishRow[] }>('/api/admin/restaurant/menu')
      .then((res) => {
        setCategories(res.categories || []);
        setItems(res.items || []);
        if (!categoryId && res.categories?.[0]?.id) {
          setCategoryId(res.categories[0].id);
        }
      })
      .catch((err) => onNotify('error', err instanceof Error ? err.message : 'Unable to load menu.'))
      .finally(() => setLoading(false));
  }, [categoryId, onNotify]);

  useEffect(() => {
    load();
  }, [load, refreshKey]);

  const openCreateModal = useCallback(() => {
    setEditing(null);
    setName('');
    setCategoryId(categories[0]?.id || '');
    setCuisine('Indian');
    setPriceInr('');
    setDescription('');
    setImageUrl(DISH_IMAGE_PRESETS[0].url);
    setIsVeg(true);
    setIsPopular(false);
    setIsBestseller(false);
    setStockQty('20');
    setPrepMinutes('15');
    setModalOpen(true);
  }, [categories]);

  useEffect(() => {
    if (openAddTrigger > 0) {
      openCreateModal();
    }
  }, [openAddTrigger, openCreateModal]);

  function openEditModal(d: DishRow) {
    setEditing(d);
    setName(d.name);
    setCategoryId(d.categoryId || categories[0]?.id || '');
    setCuisine(d.cuisine || 'Indian');
    setPriceInr(String(Math.round(d.pricePaise / 100)));
    setDescription(d.description || '');
    setImageUrl(d.imageUrl || DISH_IMAGE_PRESETS[0].url);
    setIsVeg(d.isVeg);
    setIsPopular(d.isPopular);
    setIsBestseller(Boolean(d.isBestseller));
    setStockQty(d.stockQty !== null && d.stockQty !== undefined ? String(d.stockQty) : '');
    setPrepMinutes(String(d.prepMinutes || 15));
    setModalOpen(true);
  }

  async function submitDish(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    const parsedStock = stockQty.trim() === '' ? null : Math.max(0, Number(stockQty));
    const body = {
      name: name.trim(),
      categoryId,
      cuisine,
      priceInr: Number(priceInr),
      description: description.trim(),
      imageUrl: imageUrl.trim(),
      isVeg,
      isPopular,
      isBestseller,
      prepMinutes: Math.max(1, Number(prepMinutes || 15)),
      stockQty: parsedStock,
      isAvailable: parsedStock === 0 ? false : true,
    };
    try {
      if (editing) {
        await apiRequest(`/api/admin/restaurant/menu/${editing.id}`, { method: 'PATCH', body });
        onNotify('success', `${name.trim()} updated.`);
      } else {
        await apiRequest('/api/admin/restaurant/menu', { method: 'POST', body });
        onNotify('success', `${name.trim()} added to menu.`);
      }
      setModalOpen(false);
      notifyStorefrontMutation('menu.updated');
      load();
      onAfterMutation();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to save dish.');
    } finally {
      setSaving(false);
    }
  }

  async function toggleAvailability(d: DishRow) {
    try {
      await apiRequest(`/api/admin/restaurant/menu/${d.id}`, {
        method: 'PATCH',
        body: { isAvailable: !d.isAvailable },
      });
      onNotify('info', `${d.name} marked ${!d.isAvailable ? 'available' : 'sold out'}.`);
      notifyStorefrontMutation('menu.updated');
      load();
      onAfterMutation();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Update failed.');
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    try {
      await apiRequest(`/api/admin/restaurant/menu/${deleteTarget.id}`, { method: 'DELETE' });
      onNotify('success', `${deleteTarget.name} removed from catalogue.`);
      setDeleteTarget(null);
      notifyStorefrontMutation('menu.updated');
      load();
      onAfterMutation();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Delete failed.');
    }
  }

  const totalCount = items.length;
  const outCount = items.filter((d) => !d.isAvailable || d.stockQty === 0).length;
  const lowCount = items.filter(
    (d) =>
      d.isAvailable &&
      typeof d.stockQty === 'number' &&
      d.stockQty > 0 &&
      d.stockQty <= (d.lowStockThreshold || 5)
  ).length;
  const healthyCount = Math.max(0, totalCount - outCount - lowCount);

  const healthyPct = totalCount > 0 ? Math.round((healthyCount / totalCount) * 100) : 100;
  const lowPct = totalCount > 0 ? Math.round((lowCount / totalCount) * 100) : 0;
  const outPct = totalCount > 0 ? Math.max(0, 100 - healthyPct - lowPct) : 0;

  const q = searchQuery.trim().toLowerCase();
  const filtered = items.filter((d) => {
    if (selectedCat !== 'ALL' && d.categoryId !== selectedCat) return false;
    if (dietFilter === 'VEG' && !d.isVeg) return false;
    if (dietFilter === 'NON_VEG' && d.isVeg) return false;
    if (!q) return true;
    return (
      d.name.toLowerCase().includes(q) ||
      d.cuisine.toLowerCase().includes(q) ||
      (d.categoryName || '').toLowerCase().includes(q)
    );
  });

  const avgMenuPrice =
    totalCount > 0
      ? Math.round(items.reduce((s, d) => s + d.pricePaise, 0) / totalCount)
      : 0;

  return (
    <div className="space-y-5">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="font-luxury text-2xl sm:text-3xl text-[#111111]">Menu Catalogue</h1>
          <p className="text-xs text-[#74785A] mt-0.5 tabular-nums">
            {totalCount} curated signature dishes across {categories.length} categories
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-0.5 rounded-xl border border-[#E7E0D3] bg-white p-1">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium cursor-pointer ${
                viewMode === 'grid' ? 'bg-[#111111] text-[#F8F5EF]' : 'text-[#74785A]'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              <span>Cards</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium cursor-pointer ${
                viewMode === 'table' ? 'bg-[#111111] text-[#F8F5EF]' : 'text-[#74785A]'
              }`}
            >
              <List className="h-3.5 w-3.5" />
              <span>Table</span>
            </button>
          </div>

          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#111111] px-4 py-2 text-xs font-semibold text-[#F8F5EF] cursor-pointer whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5 text-[#C6A15B]" />
            <span>Add Dish</span>
          </button>
        </div>
      </div>

      {/* Reference Stock Health Segmented Card (00:12–00:13) */}
      <div className="rounded-2xl border border-[#E7E0D3] bg-white p-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
        <div className="lg:col-span-7 space-y-3">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-[#111111]">Stock Health</span>
            <span className="text-[#74785A] tabular-nums">
              {healthyCount} healthy · {lowCount} low stock · {outCount} sold out
            </span>
          </div>
          <div className="h-3 w-full rounded-full overflow-hidden bg-[#F5F2EC] flex gap-0.5">
            {healthyPct > 0 && (
              <div className="bg-[#5F6C50] h-full rounded-l-full" style={{ width: `${healthyPct}%` }} />
            )}
            {lowPct > 0 && <div className="bg-[#C6A15B] h-full" style={{ width: `${lowPct}%` }} />}
            {outPct > 0 && (
              <div className="bg-[#B85D3B] h-full rounded-r-full" style={{ width: `${outPct}%` }} />
            )}
          </div>
        </div>

        <div className="lg:col-span-5 grid grid-cols-2 gap-4 lg:border-l lg:border-[#E7E0D3] lg:pl-6">
          <div>
            <p className="text-xs text-[#74785A]">Live Dishes</p>
            <p className="font-luxury text-2xl text-[#111111] tabular-nums mt-0.5">
              {healthyCount + lowCount}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#74785A]">Avg. Plate Price</p>
            <p className="font-luxury text-2xl text-[#111111] tabular-nums mt-0.5">
              {formatPaise(avgMenuPrice)}
            </p>
          </div>
        </div>
      </div>

      {/* Category & Diet Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedCat('ALL')}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer whitespace-nowrap ${
              selectedCat === 'ALL'
                ? 'bg-[#111111] text-[#F8F5EF]'
                : 'bg-white border border-[#E7E0D3] text-[#242424]'
            }`}
          >
            All Categories
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCat(cat.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer whitespace-nowrap ${
                selectedCat === cat.id
                  ? 'bg-[#111111] text-[#F8F5EF]'
                  : 'bg-white border border-[#E7E0D3] text-[#242424]'
              }`}
            >
              {cat.name}
            </button>
          ))}
        </div>

        <div className="inline-flex items-center gap-0.5 rounded-xl border border-[#E7E0D3] bg-white p-1">
          {(['ALL', 'VEG', 'NON_VEG'] as const).map((df) => (
            <button
              key={df}
              type="button"
              onClick={() => setDietFilter(df)}
              className={`rounded-lg px-2.5 py-1 text-[11px] font-medium cursor-pointer ${
                dietFilter === df ? 'bg-[#111111] text-[#C6A15B]' : 'text-[#74785A]'
              }`}
            >
              {df === 'ALL' ? 'All Diet' : df === 'VEG' ? 'Veg' : 'Non-Veg'}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <LuxuryLoadingSkeleton rows={4} />
      ) : filtered.length === 0 ? (
        <LuxuryEmptyState
          icon={<UtensilsCrossed className="h-5 w-5" />}
          title="No Matching Dishes"
          description="Add a new signature course or clear category filters to inspect dishes."
          action={
            <button
              type="button"
              onClick={openCreateModal}
              className="rounded-xl bg-[#111111] px-4 py-2 text-xs font-semibold text-[#F8F5EF] cursor-pointer"
            >
              + Add Signature Dish
            </button>
          }
        />
      ) : viewMode === 'grid' ? (
        /* 3-Column Photo Catalogue Grid (Reference 00:12–00:13) */
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {filtered.map((dish) => {
            const low =
              typeof dish.stockQty === 'number' &&
              dish.stockQty <= (dish.lowStockThreshold || 5);
            return (
              <div
                key={dish.id}
                className="group rounded-2xl border border-[#E7E0D3] bg-white overflow-hidden hover:border-[#C6A15B] transition-colors flex flex-col"
              >
                <div className="aspect-[16/10] w-full bg-[#FAF8F4] overflow-hidden relative">
                  {dish.imageUrl ? (
                    <img
                      src={dish.imageUrl}
                      alt={dish.name}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  ) : (
                    <div className="h-full w-full flex items-center justify-center text-[#C6A15B]">
                      <UtensilsCrossed className="h-8 w-8" />
                    </div>
                  )}
                </div>

                <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-semibold text-sm text-[#111111]">{dish.name}</h3>
                      <span className="font-mono text-sm font-semibold text-[#111111] tabular-nums shrink-0">
                        {formatPaise(dish.pricePaise)}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#74785A] mt-0.5">
                      {dish.categoryName || dish.cuisine} · {dish.isVeg ? 'Vegetarian' : 'Non-Veg'} ·{' '}
                      {dish.prepMinutes}m prep
                    </p>
                    <p className="text-xs text-[#74785A] mt-2 line-clamp-2 leading-relaxed">
                      {dish.description}
                    </p>
                  </div>

                  <div className="flex items-center justify-between pt-3 border-t border-[#E7E0D3]/70 text-xs">
                    <span
                      className={`font-medium tabular-nums ${
                        !dish.isAvailable
                          ? 'text-[#B85D3B]'
                          : low
                          ? 'text-[#9C7632]'
                          : 'text-[#5F6C50]'
                      }`}
                    >
                      {!dish.isAvailable
                        ? 'Sold Out'
                        : typeof dish.stockQty === 'number'
                        ? `${dish.stockQty} portions`
                        : 'Available'}
                    </span>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => toggleAvailability(dish)}
                        title={dish.isAvailable ? 'Mark Sold Out' : 'Mark Available'}
                        className="rounded-lg border border-[#E7E0D3] p-1.5 text-[#242424] hover:border-[#C6A15B] cursor-pointer"
                      >
                        {dish.isAvailable ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditModal(dish)}
                        title="Edit Dish"
                        className="rounded-lg border border-[#E7E0D3] p-1.5 text-[#242424] hover:border-[#C6A15B] cursor-pointer"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(dish)}
                          title="Delete Dish"
                          className="rounded-lg border border-[#E7E0D3] p-1.5 text-[#9E2A2B] hover:border-[#9E2A2B]/50 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="rounded-2xl border border-[#E7E0D3] bg-white overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#FAF8F4] text-[11px] font-medium text-[#74785A] border-b border-[#E7E0D3]">
                <tr>
                  <th className="px-4 py-3">Dish</th>
                  <th className="px-4 py-3">Category &amp; Diet</th>
                  <th className="px-4 py-3 text-right">Stock</th>
                  <th className="px-4 py-3 text-right">Price</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E7E0D3]/65">
                {filtered.map((dish) => (
                  <tr key={dish.id} className="hover:bg-[#FAF8F4]">
                    <td className="px-4 py-3 flex items-center gap-3">
                      {dish.imageUrl && (
                        <img
                          src={dish.imageUrl}
                          alt={dish.name}
                          referrerPolicy="no-referrer"
                          className="h-10 w-10 rounded-lg object-cover shrink-0"
                        />
                      )}
                      <span className="font-semibold text-[#111111]">{dish.name}</span>
                    </td>
                    <td className="px-4 py-3 text-[#74785A]">
                      {dish.categoryName || dish.cuisine} · {dish.isVeg ? 'Veg' : 'Non-Veg'}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">
                      {!dish.isAvailable ? 'Sold Out' : dish.stockQty ?? '∞'}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums">
                      {formatPaise(dish.pricePaise)}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openEditModal(dish)}
                        className="rounded-lg border border-[#E7E0D3] px-2.5 py-1 text-[11px] font-medium mr-1.5 cursor-pointer"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleAvailability(dish)}
                        className="rounded-lg border border-[#E7E0D3] px-2.5 py-1 text-[11px] font-medium cursor-pointer"
                      >
                        {dish.isAvailable ? 'Disable' : 'Enable'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add / Edit Dish Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#111111]/65 p-4 backdrop-blur-xs">
          <form
            onSubmit={submitDish}
            className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-2xl border border-[#E7E0D3] bg-white p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#E7E0D3] pb-3">
              <h3 className="font-luxury text-2xl text-[#111111]">
                {editing ? `Edit ${editing.name}` : 'Add Signature Dish'}
              </h3>
              <button type="button" onClick={() => setModalOpen(false)} className="cursor-pointer text-[#74785A]">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block text-[11px] font-medium mb-1">Dish Name</label>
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
                <select
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className="w-full rounded-xl border border-[#E7E0D3] bg-[#FAF8F4] px-3 py-2"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium mb-1">Cuisine</label>
                <input
                  type="text"
                  required
                  value={cuisine}
                  onChange={(e) => setCuisine(e.target.value)}
                  className="w-full rounded-xl border border-[#E7E0D3] bg-[#FAF8F4] px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium mb-1">Price (INR)</label>
                <input
                  type="number"
                  min={10}
                  required
                  value={priceInr}
                  onChange={(e) => setPriceInr(e.target.value)}
                  className="w-full rounded-xl border border-[#E7E0D3] bg-[#FAF8F4] px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium mb-1">Stock Portions (blank = unlimited)</label>
                <input
                  type="number"
                  min={0}
                  value={stockQty}
                  onChange={(e) => setStockQty(e.target.value)}
                  className="w-full rounded-xl border border-[#E7E0D3] bg-[#FAF8F4] px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium mb-1">Prep Minutes</label>
                <input
                  type="number"
                  min={1}
                  max={120}
                  value={prepMinutes}
                  onChange={(e) => setPrepMinutes(e.target.value)}
                  className="w-full rounded-xl border border-[#E7E0D3] bg-[#FAF8F4] px-3 py-2"
                />
              </div>
            </div>

            <div className="text-xs">
              <label className="block text-[11px] font-medium mb-1">Culinary Description</label>
              <textarea
                rows={2}
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full rounded-xl border border-[#E7E0D3] bg-[#FAF8F4] px-3 py-2"
              />
            </div>

            <div className="text-xs space-y-2">
              <label className="block text-[11px] font-medium">Dish Photography</label>
              <input
                type="text"
                value={imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
                className="w-full rounded-xl border border-[#E7E0D3] bg-[#FAF8F4] px-3 py-2"
              />
              <div className="flex flex-wrap gap-1.5">
                {DISH_IMAGE_PRESETS.map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => setImageUrl(p.url)}
                    className={`rounded-lg border px-2.5 py-1 text-[11px] cursor-pointer ${
                      imageUrl === p.url
                        ? 'border-[#C6A15B] bg-[#111111] text-[#F8F5EF]'
                        : 'border-[#E7E0D3] bg-[#FAF8F4] text-[#242424]'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap gap-4 text-xs pt-1">
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={isVeg} onChange={(e) => setIsVeg(e.target.checked)} />
                <span>Vegetarian</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={isPopular} onChange={(e) => setIsPopular(e.target.checked)} />
                <span>Featured Popular</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={isBestseller} onChange={(e) => setIsBestseller(e.target.checked)} />
                <span>Bestseller</span>
              </label>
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
                disabled={saving}
                className="rounded-xl bg-[#111111] px-5 py-2 text-xs font-semibold text-[#F8F5EF] cursor-pointer"
              >
                {saving ? 'Saving...' : editing ? 'Save Changes' : 'Add to Menu'}
              </button>
            </div>
          </form>
        </div>
      )}

      <LuxuryConfirmDialog
        open={Boolean(deleteTarget)}
        title="Remove Dish from Menu"
        message={`Are you sure you want to permanently remove "${deleteTarget?.name || ''}"?`}
        confirmLabel="Remove Dish"
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}

export function AdminCategoriesView({
  onNotify,
}: {
  onNotify: (type: 'success' | 'error', text: string) => void;
}) {
  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-luxury text-2xl sm:text-3xl text-[#111111]">Cuisine Categories</h1>
        <p className="text-xs text-[#74785A] mt-0.5">
          Organize menu sections, display sort order, and section visibility
        </p>
      </div>
      <MenuManagementPanel mode="categories" onNotify={onNotify} />
    </div>
  );
}

export function AdminOffersView({
  onNotify,
}: {
  onNotify: (type: 'success' | 'error', text: string) => void;
}) {
  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-luxury text-2xl sm:text-3xl text-[#111111]">Offers &amp; Coupons</h1>
        <p className="text-xs text-[#74785A] mt-0.5">
          Create and manage promo codes, minimum spend rules, and seasonal dining offers
        </p>
      </div>
      <CouponsPanel onNotify={onNotify} />
    </div>
  );
}
