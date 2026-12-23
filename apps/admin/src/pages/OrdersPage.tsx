import { useEffect, useState, useCallback } from 'react';
import {
  formatNPR,
  ORDER_STATUSES,
  ORDER_STATUS_LABELS,
  OrderStatus,
} from '@matina/shared';
import { adminFetch } from '../lib/api';
import { SearchableSelect } from '../components/SearchableSelect';
import { safeUrl } from '../lib/safeUrl';

interface OrderSummary {
  id: string;
  orderNumber: string;
  customerName: string;
  phone: string;
  email?: string | null;
  province: string;
  district: string;
  municipality: string;
  wardNo: string;
  streetTole: string;
  deliveryNotes?: string | null;
  discountNpr?: number;
  deliveryFeeNpr?: number;
  totalNpr: number;
  actualCostNpr?: number | null;
  status: OrderStatus;
  source?: string;
  paymentMethod?: string;
  paymentStatus?: string;
  fonepayTraceId?: string | null;
  paymentProofUrl?: string | null;
  trackingUrl: string | null;
  pathaoCityId?: number | null;
  pathaoCityName?: string | null;
  pathaoZoneId?: number | null;
  pathaoZoneName?: string | null;
  pathaoAreaId?: number | null;
  pathaoAreaName?: string | null;
  pathaoConsignmentId?: string | null;
  pathaoOrderStatus?: string | null;
  internalNotes: string | null;
  createdAt: string;
  items: Array<{
    id: string;
    variantId?: string | null;
    productTypeId?: string | null;
    productTypeName?: string | null;
    blankStockId?: string | null;
    unitPriceSnapshot?: number;
    productNameSnapshot: string;
    colourSnapshot: string;
    sizeSnapshot: string;
    quantity: number;
    lineTotalNpr: number;
    actualCostNpr?: number | null;
  }>;
}

export function OrdersPage() {
  const [orders, setOrders] = useState<OrderSummary[]>([]);
  const [q, setQ] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [sourceFilter, setSourceFilter] = useState('');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editingOrderId, setEditingOrderId] = useState<string | null>(null);
  const [products, setProducts] = useState<
    Array<{
      id: string;
      name: string;
      basePriceNpr: number;
      variants: Array<{
        id: string;
        sku: string;
        colourName: string;
        size: string;
        priceOverrideNpr?: number | null;
        blankStock?: { availableQty: number } | null;
        inventory?: { availableQty: number } | null;
      }>;
      productTypes?: Array<{
        productTypeId: string;
        priceNpr: number;
        productType: { id: string; name: string };
      }>;
    }>
  >([]);
  const [blankStocks, setBlankStocks] = useState<
    Array<{
      id: string;
      colourName: string;
      size: string;
      availableQty: number;
      category: { name: string };
      productType?: { name: string } | null;
    }>
  >([]);
  const [newSource, setNewSource] = useState('instagram');
  const [newCustomerName, setNewCustomerName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newAddress, setNewAddress] = useState('');
  const [newDeliveryNotes, setNewDeliveryNotes] = useState('');
  const [newCityId, setNewCityId] = useState<number | ''>('');
  const [newZoneId, setNewZoneId] = useState<number | ''>('');
  const [newAreaId, setNewAreaId] = useState<number | ''>('');
  const [newZones, setNewZones] = useState<Array<{ zone_id: number; zone_name: string }>>([]);
  const [newAreas, setNewAreas] = useState<Array<{ area_id: number; area_name: string }>>([]);
  const [newPaymentMethod, setNewPaymentMethod] = useState<'COD' | 'FONEPAY' | 'CASH' | 'BANK_TRANSFER'>('COD');
  const [newPaymentStatus, setNewPaymentStatus] = useState<'pending' | 'paid'>('pending');
  const [newDeliveryFee, setNewDeliveryFee] = useState('100');
  const [newDiscount, setNewDiscount] = useState('0');
  const [newInternalNotes, setNewInternalNotes] = useState('');
  const [newItems, setNewItems] = useState<
    Array<{
      isCustom: boolean;
      variantId: string;
      productTypeId: string;
      customName: string;
      colourName: string;
      size: string;
      productTypeName: string;
      unitPriceNpr: string;
      blankStockId: string;
      quantity: number;
    }>
  >([
    {
      isCustom: false,
      variantId: '',
      productTypeId: '',
      customName: '',
      colourName: '',
      size: 'M',
      productTypeName: '',
      unitPriceNpr: '0',
      blankStockId: '',
      quantity: 1,
    },
  ]);
  const [createError, setCreateError] = useState('');
  const [creatingOrder, setCreatingOrder] = useState(false);
  const [selected, setSelected] = useState<OrderSummary | null>(null);
  const [nextStatus, setNextStatus] = useState<OrderStatus>('confirmed');
  const [statusNote, setStatusNote] = useState('');
  const [trackingUrl, setTrackingUrl] = useState('');
  const [actualCostNpr, setActualCostNpr] = useState('');
  const [itemCostMap, setItemCostMap] = useState<Record<string, string>>({});
  const [dispatchToPathao, setDispatchToPathao] = useState(true);
  const [statusError, setStatusError] = useState('');
  const [savingStatus, setSavingStatus] = useState(false);
  const [cities, setCities] = useState<Array<{ city_id: number; city_name: string }>>([]);
  const [zones, setZones] = useState<Array<{ zone_id: number; zone_name: string }>>([]);
  const [areas, setAreas] = useState<Array<{ area_id: number; area_name: string }>>([]);
  const [overrideCityId, setOverrideCityId] = useState<number | ''>('');
  const [overrideZoneId, setOverrideZoneId] = useState<number | ''>('');
  const [overrideAreaId, setOverrideAreaId] = useState<number | ''>('');
  const [recipientName, setRecipientName] = useState('');
  const [recipientPhone, setRecipientPhone] = useState('');
  const [recipientAddress, setRecipientAddress] = useState('');
  const [specialInstruction, setSpecialInstruction] = useState('');
  const [itemQuantity, setItemQuantity] = useState(1);
  const [itemWeight, setItemWeight] = useState('0.5');
  const [itemDescription, setItemDescription] = useState('');
  const [amountToCollect, setAmountToCollect] = useState(0);

  const loadOrders = useCallback(async () => {
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    if (statusFilter) params.set('status', statusFilter);
    if (sourceFilter) params.set('source', sourceFilter);
    const data = await adminFetch<OrderSummary[]>(`/admin/orders?${params.toString()}`);
    setOrders(data);
  }, [q, statusFilter, sourceFilter]);

  const ensureCreateResourcesLoaded = () => {
    if (products.length === 0) {
      adminFetch<typeof products>('/admin/products').then(setProducts).catch(() => {});
    }
    if (blankStocks.length === 0) {
      adminFetch<typeof blankStocks>('/admin/inventory').then(setBlankStocks).catch(() => {});
    }
    const apiBase = import.meta.env.VITE_API_URL || 'http://localhost:4000/api/v1';
    if (cities.length === 0) {
      fetch(`${apiBase}/storefront/pathao/cities`)
        .then((r) => r.json())
        .then((d) => {
          if (Array.isArray(d)) setCities(d);
        })
        .catch(() => {});
    }
  };

  const openCreateModal = () => {
    setEditingOrderId(null);
    setCreateError('');
    setNewSource('instagram');
    setNewCustomerName('');
    setNewPhone('');
    setNewEmail('');
    setNewAddress('');
    setNewDeliveryNotes('');
    setNewCityId('');
    setNewZoneId('');
    setNewAreaId('');
    setNewZones([]);
    setNewAreas([]);
    setNewPaymentMethod('COD');
    setNewPaymentStatus('pending');
    setNewDeliveryFee('100');
    setNewDiscount('0');
    setNewInternalNotes('');
    setNewItems([
      {
        isCustom: false,
        variantId: '',
        productTypeId: '',
        customName: '',
        colourName: '',
        size: 'M',
        productTypeName: '',
        unitPriceNpr: '0',
        blankStockId: '',
        quantity: 1,
      },
    ]);
    setShowCreateModal(true);
    ensureCreateResourcesLoaded();
  };

  const openEditModal = (order: OrderSummary) => {
    setEditingOrderId(order.id);
    setCreateError('');
    setNewSource(order.source || 'website');
    setNewCustomerName(order.customerName);
    setNewPhone(order.phone);
    setNewEmail(order.email || '');
    setNewAddress(
      [order.streetTole, order.municipality].filter(Boolean).join(', ') || order.municipality || ''
    );
    setNewDeliveryNotes(order.deliveryNotes || '');
    setNewCityId(order.pathaoCityId ?? '');
    setNewZoneId(order.pathaoZoneId ?? '');
    setNewAreaId(order.pathaoAreaId ?? '');
    setNewZones([]);
    setNewAreas([]);
    setNewPaymentMethod(
      (order.paymentMethod as 'COD' | 'FONEPAY' | 'CASH' | 'BANK_TRANSFER') || 'COD'
    );
    setNewPaymentStatus(order.paymentStatus === 'paid' ? 'paid' : 'pending');
    setNewDeliveryFee(String(order.deliveryFeeNpr ?? 0));
    setNewDiscount(String(order.discountNpr ?? 0));
    setNewInternalNotes(order.internalNotes || '');
    setNewItems(
      order.items.length > 0
        ? order.items.map((it) =>
            it.variantId
              ? {
                  isCustom: false,
                  variantId: it.variantId,
                  productTypeId: it.productTypeId || '',
                  customName: '',
                  colourName: '',
                  size: 'M',
                  productTypeName: '',
                  unitPriceNpr: '0',
                  blankStockId: '',
                  quantity: it.quantity,
                }
              : {
                  isCustom: true,
                  variantId: '',
                  productTypeId: '',
                  customName: it.productNameSnapshot,
                  colourName: it.colourSnapshot,
                  size: it.sizeSnapshot,
                  productTypeName: it.productTypeName || '',
                  unitPriceNpr: String(
                    it.unitPriceSnapshot ?? Math.round(it.lineTotalNpr / Math.max(1, it.quantity))
                  ),
                  blankStockId: it.blankStockId || '',
                  quantity: it.quantity,
                }
          )
        : [
            {
              isCustom: false,
              variantId: '',
              productTypeId: '',
              customName: '',
              colourName: '',
              size: 'M',
              productTypeName: '',
              unitPriceNpr: '0',
              blankStockId: '',
              quantity: 1,
            },
          ]
    );
    setShowCreateModal(true);
    ensureCreateResourcesLoaded();

    const apiBase = import.meta.env.VITE_API_URL || 'http://localhost:4000/api/v1';
    if (order.pathaoCityId) {
      fetch(`${apiBase}/storefront/pathao/cities/${order.pathaoCityId}/zones`)
        .then((r) => r.json())
        .then((d) => {
          if (Array.isArray(d)) setNewZones(d);
        })
        .catch(() => {});
    }
    if (order.pathaoZoneId) {
      fetch(`${apiBase}/storefront/pathao/zones/${order.pathaoZoneId}/areas`)
        .then((r) => r.json())
        .then((d) => {
          if (Array.isArray(d)) setNewAreas(d);
        })
        .catch(() => {});
    }
  };

  const allVariantOptions = products.flatMap((p) =>
    p.variants.map((v) => {
      const stock = v.blankStock?.availableQty ?? v.inventory?.availableQty ?? 0;
      const price = v.priceOverrideNpr ?? p.basePriceNpr;
      return {
        value: v.id,
        label: `${p.name} — ${v.colourName}/${v.size} (Stock: ${stock}) — ${formatNPR(price)}`,
        price,
        stock,
        productTypes: p.productTypes || [],
      };
    })
  );

  const createSubtotal = newItems.reduce((sum, it) => {
    if (it.isCustom) {
      return sum + (Number(it.unitPriceNpr) || 0) * it.quantity;
    }
    const opt = allVariantOptions.find((v) => v.value === it.variantId);
    if (!opt) return sum;
    const pt = it.productTypeId
      ? opt.productTypes.find((t) => t.productTypeId === it.productTypeId)
      : undefined;
    return sum + (pt ? pt.priceNpr : opt.price) * it.quantity;
  }, 0);
  const createTotal = Math.max(
    0,
    createSubtotal - (Number(newDiscount) || 0) + (Number(newDeliveryFee) || 0)
  );

  const handleCreateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (creatingOrder) return;
    const validItems = newItems
      .filter((i) =>
        i.isCustom
          ? i.customName.trim() && i.colourName.trim() && i.size.trim() && i.quantity > 0
          : Boolean(i.variantId) && i.quantity > 0
      )
      .map((i) =>
        i.isCustom
          ? {
              isCustom: true as const,
              customName: i.customName.trim(),
              colourName: i.colourName.trim(),
              size: i.size.trim(),
              productTypeName: i.productTypeName.trim() || null,
              unitPriceNpr: Math.max(0, Number(i.unitPriceNpr) || 0),
              blankStockId: i.blankStockId || null,
              quantity: i.quantity,
            }
          : {
              isCustom: false as const,
              variantId: i.variantId,
              ...(i.productTypeId ? { productTypeId: i.productTypeId } : {}),
              quantity: i.quantity,
            }
      );
    if (validItems.length === 0) {
      setCreateError('Please add at least one valid catalog or custom item.');
      return;
    }
    setCreateError('');
    setCreatingOrder(true);
    try {
      const selectedCity = cities.find((c) => c.city_id === Number(newCityId));
      const selectedZone = newZones.find((z) => z.zone_id === Number(newZoneId));
      const selectedArea = newAreas.find((a) => a.area_id === Number(newAreaId));
      const endpoint = editingOrderId ? `/admin/orders/${editingOrderId}` : '/admin/orders';
      const method = editingOrderId ? 'PATCH' : 'POST';
      const saved = await adminFetch<OrderSummary>(endpoint, {
        method,
        body: JSON.stringify({
          source: newSource,
          customerName: newCustomerName,
          phone: newPhone,
          email: newEmail,
          address: newAddress,
          deliveryNotes: newDeliveryNotes,
          ...(selectedCity
            ? { pathaoCityId: selectedCity.city_id, pathaoCityName: selectedCity.city_name }
            : {}),
          ...(selectedZone
            ? { pathaoZoneId: selectedZone.zone_id, pathaoZoneName: selectedZone.zone_name }
            : {}),
          ...(selectedArea
            ? { pathaoAreaId: selectedArea.area_id, pathaoAreaName: selectedArea.area_name }
            : {}),
          paymentMethod: newPaymentMethod,
          paymentStatus: newPaymentStatus,
          deliveryFeeNpr: Number(newDeliveryFee) || 0,
          discountNpr: Number(newDiscount) || 0,
          internalNotes: newInternalNotes,
          items: validItems,
        }),
      });
      setShowCreateModal(false);
      if (editingOrderId && selected?.id === editingOrderId) {
        setSelected(saved);
      }
      setEditingOrderId(null);
      await loadOrders();
    } catch (err) {
      setCreateError(
        err instanceof Error
          ? err.message
          : editingOrderId
          ? 'Failed to update order'
          : 'Failed to create order'
      );
    } finally {
      setCreatingOrder(false);
    }
  };

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  const handleUpdateStatus = async () => {
    if (!selected || savingStatus) return;
    setStatusError('');
    setSavingStatus(true);
    try {
      const selectedCity = cities.find((c) => c.city_id === Number(overrideCityId));
      const selectedZone = zones.find((z) => z.zone_id === Number(overrideZoneId));
      const selectedArea = areas.find((a) => a.area_id === Number(overrideAreaId));
      const willDispatch =
        nextStatus === 'shipped' && !selected.pathaoConsignmentId && dispatchToPathao;

      await adminFetch(`/admin/orders/${selected.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: nextStatus,
          note: statusNote,
          trackingUrl: trackingUrl.trim(),
          ...(nextStatus === 'delivered' &&
          (actualCostNpr.trim() !== '' ||
            Object.values(itemCostMap).some((v) => v.trim() !== ''))
            ? {
                ...(actualCostNpr.trim() !== ''
                  ? { actualCostNpr: Math.max(0, Math.round(Number(actualCostNpr) || 0)) }
                  : {}),
                itemCosts: selected.items.map((it) => ({
                  orderItemId: it.id,
                  actualCostNpr:
                    (itemCostMap[it.id] ?? '').trim() !== ''
                      ? Math.max(0, Math.round(Number(itemCostMap[it.id]) || 0))
                      : null,
                })),
              }
            : {}),
          dispatchToPathao: willDispatch,
          ...(overrideCityId ? { pathaoCityId: Number(overrideCityId) } : {}),
          ...(selectedCity ? { pathaoCityName: selectedCity.city_name } : {}),
          ...(overrideZoneId ? { pathaoZoneId: Number(overrideZoneId) } : {}),
          ...(selectedZone ? { pathaoZoneName: selectedZone.zone_name } : {}),
          ...(overrideAreaId ? { pathaoAreaId: Number(overrideAreaId) } : {}),
          ...(selectedArea ? { pathaoAreaName: selectedArea.area_name } : {}),
          ...(willDispatch
            ? {
                recipientName,
                recipientPhone,
                recipientAddress,
                specialInstruction,
                itemQuantity: Number(itemQuantity) || 1,
                itemWeight,
                itemDescription,
                amountToCollect: Number(amountToCollect) || 0,
              }
            : {}),
        }),
      });
      setStatusNote('');
      setTrackingUrl('');
      setSelected(null);
      loadOrders();
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'Failed to update status');
    } finally {
      setSavingStatus(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('Delete this order? Stock will be restored if not cancelled.')) return;
    await adminFetch(`/admin/orders/${id}`, { method: 'DELETE' });
    loadOrders();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold">Orders</h1>
        <div className="flex flex-wrap gap-2">
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search order #, name, phone, source..."
            className="border border-gray-300 bg-white px-3 py-1.5 text-sm"
          />
          <select
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value)}
            className="border border-gray-300 bg-white px-3 py-1.5 text-sm"
          >
            <option value="">All Sources</option>
            <option value="website">Website</option>
            <option value="instagram">Instagram</option>
            <option value="facebook">Facebook</option>
            <option value="tiktok">TikTok</option>
            <option value="whatsapp">WhatsApp</option>
            <option value="phone">Phone</option>
            <option value="walk_in">Walk-in</option>
            <option value="other">Other</option>
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="border border-gray-300 bg-white px-3 py-1.5 text-sm"
          >
            <option value="">All Statuses</option>
            {ORDER_STATUSES.map((s) => (
              <option key={s} value={s}>{ORDER_STATUS_LABELS[s]}</option>
            ))}
          </select>
          <button
            type="button"
            onClick={openCreateModal}
            className="bg-terracotta px-4 py-1.5 text-xs font-semibold uppercase tracking-wider text-ivory"
          >
            + Create Order
          </button>
        </div>
      </div>

      <div className="overflow-x-auto border bg-white">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b bg-gray-50 text-xs uppercase text-gray-500">
              <th className="p-3">Order #</th>
              <th className="p-3">Source</th>
              <th className="p-3">Customer</th>
              <th className="p-3">Location</th>
              <th className="p-3">Total</th>
              <th className="p-3">Payment</th>
              <th className="p-3">Status</th>
              <th className="p-3">Date</th>
              <th className="p-3">Action</th>
            </tr>
          </thead>
          <tbody>
            {orders.map((o) => (
              <tr key={o.id} className="border-b last:border-0">
                <td className="p-3 font-medium">{o.orderNumber}</td>
                <td className="p-3">
                  <span className="inline-block rounded bg-stone px-2 py-0.5 text-[11px] font-semibold uppercase text-charcoal">
                    {o.source || 'website'}
                  </span>
                </td>
                <td className="p-3">{o.customerName}<br /><span className="text-xs text-gray-500">{o.phone}</span></td>
                <td className="p-3 text-xs">{o.district}, {o.province}</td>
                <td className="p-3 font-medium">{formatNPR(o.totalNpr)}</td>
                <td className="p-3">
                  <div className="flex flex-col items-start gap-1">
                    <span className="text-[11px] font-medium text-gray-600">
                      {o.paymentMethod || 'COD'}
                    </span>
                    <span
                      className={`inline-block rounded px-2 py-0.5 text-[10px] font-semibold uppercase ${
                        o.paymentStatus === 'paid'
                          ? 'bg-emerald-100 text-emerald-800'
                          : o.paymentStatus === 'failed'
                          ? 'bg-red-100 text-red-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {o.paymentStatus || 'pending'}
                    </span>
                  </div>
                </td>
                <td className="p-3 text-xs font-semibold">{ORDER_STATUS_LABELS[o.status]}</td>
                <td className="p-3 text-xs text-gray-500">{new Date(o.createdAt).toLocaleDateString()}</td>
                <td className="p-3">
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setSelected(o);
                        setNextStatus(o.status);
                        setActualCostNpr(o.actualCostNpr != null ? String(o.actualCostNpr) : '');
                        const nextItemCosts: Record<string, string> = {};
                        for (const it of o.items) {
                          nextItemCosts[it.id] =
                            it.actualCostNpr != null ? String(it.actualCostNpr) : '';
                        }
                        setItemCostMap(nextItemCosts);
                        setTrackingUrl(o.trackingUrl || '');
                        setStatusNote('');
                        setStatusError('');
                        setDispatchToPathao(!o.pathaoConsignmentId);
                        setOverrideCityId(o.pathaoCityId ?? '');
                        setOverrideZoneId(o.pathaoZoneId ?? '');
                        setOverrideAreaId(o.pathaoAreaId ?? '');
                        setRecipientName(o.customerName);
                        setRecipientPhone(o.phone);
                        setRecipientAddress(
                          [
                            o.streetTole,
                            o.municipality,
                            o.pathaoAreaName,
                            o.pathaoZoneName,
                            o.pathaoCityName || o.district,
                          ]
                            .filter(Boolean)
                            .join(', ')
                        );
                        setSpecialInstruction(o.deliveryNotes || '');
                        setItemQuantity(o.items.reduce((s, it) => s + it.quantity, 0) || 1);
                        setItemWeight('0.5');
                        setItemDescription(
                          o.items
                            .map(
                              (it) =>
                                `${it.quantity}x ${it.productNameSnapshot} (${it.colourSnapshot}/${it.sizeSnapshot})`
                            )
                            .join(', ')
                        );
                        setAmountToCollect(o.paymentMethod === 'COD' ? o.totalNpr : 0);

                        const apiBase = import.meta.env.VITE_API_URL || 'http://localhost:4000/api/v1';
                        if (cities.length === 0) {
                          fetch(`${apiBase}/storefront/pathao/cities`)
                            .then((r) => r.json())
                            .then((d) => {
                              if (Array.isArray(d)) setCities(d);
                            })
                            .catch(() => {});
                        }
                        if (o.pathaoCityId) {
                          fetch(`${apiBase}/storefront/pathao/cities/${o.pathaoCityId}/zones`)
                            .then((r) => r.json())
                            .then((d) => {
                              if (Array.isArray(d)) setZones(d);
                            })
                            .catch(() => setZones([]));
                        } else {
                          setZones([]);
                        }
                        if (o.pathaoZoneId) {
                          fetch(`${apiBase}/storefront/pathao/zones/${o.pathaoZoneId}/areas`)
                            .then((r) => r.json())
                            .then((d) => {
                              if (Array.isArray(d)) setAreas(d);
                            })
                            .catch(() => setAreas([]));
                        } else {
                          setAreas([]);
                        }
                      }}
                      className="text-xs font-semibold text-terracotta hover:underline"
                    >
                      Manage
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(o.id)}
                      className="text-xs text-red-600 hover:underline"
                    >
                      Delete
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b pb-3">
              <h2 className="text-lg font-semibold">Order {selected.orderNumber}</h2>
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => openEditModal(selected)}
                  className="border border-charcoal px-2.5 py-1 text-xs font-semibold text-charcoal hover:bg-charcoal hover:text-ivory"
                >
                  Edit Order
                </button>
                <button type="button" onClick={() => window.print()} className="text-xs underline">
                  Print Packing Slip
                </button>
                <button type="button" onClick={() => setSelected(null)} className="text-xs">
                  Close
                </button>
              </div>
            </div>

            <div className="mt-4 space-y-2 text-sm">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="rounded bg-stone px-2 py-0.5 font-semibold uppercase text-charcoal">
                  Source: {selected.source || 'website'}
                </span>
                <span className="rounded bg-gray-100 px-2 py-0.5 font-semibold uppercase text-gray-700">
                  Method: {selected.paymentMethod || 'COD'}
                </span>
                <span
                  className={`rounded px-2 py-0.5 font-semibold uppercase ${
                    selected.paymentStatus === 'paid'
                      ? 'bg-emerald-100 text-emerald-800'
                      : selected.paymentStatus === 'failed'
                      ? 'bg-red-100 text-red-800'
                      : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  Payment: {selected.paymentStatus || 'pending'}
                </span>
                {selected.fonepayTraceId && (
                  <span className="rounded bg-emerald-50 px-2 py-0.5 font-mono text-emerald-800">
                    Trace ID: {selected.fonepayTraceId}
                  </span>
                )}
                {selected.actualCostNpr != null && (
                  <span className="rounded bg-amber-50 px-2 py-0.5 font-semibold text-amber-900">
                    Actual Cost: {formatNPR(selected.actualCostNpr)}
                  </span>
                )}
              </div>
              <p><strong>Customer:</strong> {selected.customerName} ({selected.phone})</p>
              <p>
                <strong>Address:</strong>{' '}
                {[
                  selected.streetTole,
                  selected.municipality,
                  selected.wardNo ? `Ward ${selected.wardNo}` : '',
                  selected.district,
                  selected.province,
                ]
                  .filter(Boolean)
                  .join(', ')}
              </p>
              {(selected.pathaoCityName || selected.pathaoConsignmentId) && (
                <div className="mt-2 space-y-1 border border-cream bg-stone/30 p-2.5 text-xs">
                  {selected.pathaoCityName && (
                    <p>
                      <strong>Pathao Location:</strong>{' '}
                      {[selected.pathaoCityName, selected.pathaoZoneName, selected.pathaoAreaName]
                        .filter(Boolean)
                        .join(' / ')}
                    </p>
                  )}
                  {selected.pathaoConsignmentId && (
                    <p>
                      <strong>Pathao Consignment:</strong>{' '}
                      <span className="font-mono font-semibold text-emerald-800">
                        {selected.pathaoConsignmentId}
                      </span>{' '}
                      ({selected.pathaoOrderStatus || 'Pending'})
                    </p>
                  )}
                </div>
              )}
              {safeUrl(selected.paymentProofUrl) && (
                <div className="mt-3 border border-emerald-200 bg-emerald-50/40 p-3">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase text-emerald-900">
                      Fonepay QR Payment Screenshot
                    </span>
                    <a
                      href={safeUrl(selected.paymentProofUrl) ?? undefined}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs font-semibold text-terracotta underline"
                    >
                      Open Full Image
                    </a>
                  </div>
                  <img
                    src={safeUrl(selected.paymentProofUrl) ?? undefined}
                    alt="Customer payment proof"
                    className="max-h-56 w-auto border bg-white object-contain"
                  />
                </div>
              )}
            </div>

            <div className="mt-4 border-t pt-3">
              <p className="text-xs font-semibold uppercase text-gray-500">Items</p>
              <ul className="mt-2 space-y-1 text-sm">
                {selected.items.map((it) => (
                  <li key={it.id} className="flex justify-between gap-2">
                    <span>
                      {it.productNameSnapshot} ({it.colourSnapshot} / {it.sizeSnapshot}) &times;{' '}
                      {it.quantity}
                      {it.actualCostNpr != null && (
                        <span className="ml-2 text-xs text-amber-800">
                          (Cost: {formatNPR(it.actualCostNpr)})
                        </span>
                      )}
                    </span>
                    <span>{formatNPR(it.lineTotalNpr)}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="mt-5 space-y-3 border-t pt-4">
              <label className="block text-xs font-semibold uppercase">Update Status</label>
              <select
                value={nextStatus}
                onChange={(e) => setNextStatus(e.target.value as OrderStatus)}
                className="w-full border px-3 py-2 text-sm"
              >
                {ORDER_STATUSES.map((s) => (
                  <option key={s} value={s}>{ORDER_STATUS_LABELS[s]}</option>
                ))}
              </select>
              {nextStatus === 'shipped' && !selected.pathaoConsignmentId && (
                <div className="space-y-3 border border-amber-200 bg-amber-50/50 p-3">
                  <label className="flex items-center gap-2 text-xs font-semibold text-charcoal">
                    <input
                      type="checkbox"
                      checked={dispatchToPathao}
                      onChange={(e) => setDispatchToPathao(e.target.checked)}
                      className="accent-terracotta"
                    />
                    Create Parcel Order in Pathao &amp; Autofetch Tracking Link
                  </label>
                  {dispatchToPathao && (
                    <div className="space-y-2 pt-1">
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="mb-0.5 block text-[10px] font-semibold uppercase text-gray-600">
                            Recipient Name
                          </label>
                          <input
                            value={recipientName}
                            onChange={(e) => setRecipientName(e.target.value)}
                            className="w-full border bg-white px-2 py-1.5 text-xs"
                          />
                        </div>
                        <div>
                          <label className="mb-0.5 block text-[10px] font-semibold uppercase text-gray-600">
                            Recipient Phone
                          </label>
                          <input
                            value={recipientPhone}
                            onChange={(e) => setRecipientPhone(e.target.value)}
                            className="w-full border bg-white px-2 py-1.5 text-xs"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-2">
                        <div>
                          <label className="mb-0.5 block text-[10px] font-semibold uppercase text-gray-600">
                            City
                          </label>
                          <SearchableSelect
                            value={overrideCityId}
                            placeholder="Select City..."
                            searchPlaceholder="Search city..."
                            options={cities.map((c) => ({
                              value: c.city_id,
                              label: c.city_name,
                            }))}
                            onChange={(val) => {
                              const cid = val ? Number(val) : '';
                              setOverrideCityId(cid);
                              setOverrideZoneId('');
                              setOverrideAreaId('');
                              setAreas([]);
                              if (cid) {
                                const apiBase = import.meta.env.VITE_API_URL || 'http://localhost:4000/api/v1';
                                fetch(`${apiBase}/storefront/pathao/cities/${cid}/zones`)
                                  .then((r) => r.json())
                                  .then((d) => {
                                    if (Array.isArray(d)) setZones(d);
                                  })
                                  .catch(() => {});
                              } else {
                                setZones([]);
                              }
                            }}
                          />
                        </div>
                        <div>
                          <label className="mb-0.5 block text-[10px] font-semibold uppercase text-gray-600">
                            Zone
                          </label>
                          <SearchableSelect
                            value={overrideZoneId}
                            disabled={!overrideCityId}
                            placeholder="Select Zone..."
                            searchPlaceholder="Search zone..."
                            options={zones.map((z) => ({
                              value: z.zone_id,
                              label: z.zone_name,
                            }))}
                            onChange={(val) => {
                              const zid = val ? Number(val) : '';
                              setOverrideZoneId(zid);
                              setOverrideAreaId('');
                              if (zid) {
                                const apiBase = import.meta.env.VITE_API_URL || 'http://localhost:4000/api/v1';
                                fetch(`${apiBase}/storefront/pathao/zones/${zid}/areas`)
                                  .then((r) => r.json())
                                  .then((d) => {
                                    if (Array.isArray(d)) setAreas(d);
                                  })
                                  .catch(() => setAreas([]));
                              } else {
                                setAreas([]);
                              }
                            }}
                          />
                        </div>
                        <div>
                          <label className="mb-0.5 block text-[10px] font-semibold uppercase text-gray-600">
                            Area
                          </label>
                          <SearchableSelect
                            value={overrideAreaId}
                            disabled={!overrideZoneId || areas.length === 0}
                            placeholder="Optional..."
                            searchPlaceholder="Search area..."
                            options={areas.map((a) => ({
                              value: a.area_id,
                              label: a.area_name,
                            }))}
                            onChange={(val) => setOverrideAreaId(val ? Number(val) : '')}
                          />
                        </div>
                      </div>

                      <div>
                        <label className="mb-0.5 block text-[10px] font-semibold uppercase text-gray-600">
                          Recipient Address
                        </label>
                        <input
                          value={recipientAddress}
                          onChange={(e) => setRecipientAddress(e.target.value)}
                          className="w-full border bg-white px-2 py-1.5 text-xs"
                        />
                      </div>

                      <div className="grid grid-cols-3 gap-2">
                        <div>
                          <label className="mb-0.5 block text-[10px] font-semibold uppercase text-gray-600">
                            Quantity
                          </label>
                          <input
                            type="number"
                            min={1}
                            value={itemQuantity}
                            onChange={(e) => setItemQuantity(Number(e.target.value))}
                            className="w-full border bg-white px-2 py-1.5 text-xs"
                          />
                        </div>
                        <div>
                          <label className="mb-0.5 block text-[10px] font-semibold uppercase text-gray-600">
                            Weight (kg)
                          </label>
                          <input
                            value={itemWeight}
                            onChange={(e) => setItemWeight(e.target.value)}
                            className="w-full border bg-white px-2 py-1.5 text-xs"
                          />
                        </div>
                        <div>
                          <label className="mb-0.5 block text-[10px] font-semibold uppercase text-gray-600">
                            Collect (NPR)
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={amountToCollect}
                            onChange={(e) => setAmountToCollect(Number(e.target.value))}
                            className="w-full border bg-white px-2 py-1.5 text-xs"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="mb-0.5 block text-[10px] font-semibold uppercase text-gray-600">
                            Item Description
                          </label>
                          <input
                            value={itemDescription}
                            onChange={(e) => setItemDescription(e.target.value)}
                            className="w-full border bg-white px-2 py-1.5 text-xs"
                          />
                        </div>
                        <div>
                          <label className="mb-0.5 block text-[10px] font-semibold uppercase text-gray-600">
                            Special Instruction
                          </label>
                          <input
                            value={specialInstruction}
                            onChange={(e) => setSpecialInstruction(e.target.value)}
                            placeholder="Optional..."
                            className="w-full border bg-white px-2 py-1.5 text-xs"
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}
              {(nextStatus === 'shipped' || trackingUrl) && (
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase text-gray-600">
                    Pathao Delivery Tracking Link {nextStatus === 'shipped' && dispatchToPathao && !selected.pathaoConsignmentId ? '(Auto-filled if blank)' : ''}
                  </label>
                  <input
                    type="url"
                    value={trackingUrl}
                    onChange={(e) => setTrackingUrl(e.target.value)}
                    placeholder="https://parcel.pathao.com/tracking?consignment_id=...&phone=..."
                    className="w-full border px-3 py-2 text-sm"
                  />
                  <p className="mt-1 text-[11px] text-gray-500">
                    Customers will see live Pathao tracking directly on their order status page.
                  </p>
                </div>
              )}
              {nextStatus === 'delivered' && (
                <div className="space-y-2.5 border border-emerald-200 bg-emerald-50/40 p-3">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold uppercase text-emerald-900">
                      Actual Cost Borne per Item (NPR) — Optional
                    </label>
                    <span className="text-xs font-semibold text-emerald-900">
                      Total: {formatNPR(Number(actualCostNpr) || 0)}
                    </span>
                  </div>
                  <div className="space-y-2">
                    {selected.items.map((it) => (
                      <div key={it.id} className="flex items-center justify-between gap-2 text-xs">
                        <span className="flex-1 truncate text-charcoal">
                          {it.productNameSnapshot} ({it.colourSnapshot}/{it.sizeSnapshot}) &times;{' '}
                          {it.quantity}
                        </span>
                        <input
                          type="number"
                          min={0}
                          value={itemCostMap[it.id] ?? ''}
                          onChange={(e) => {
                            const val = e.target.value;
                            const nextMap = { ...itemCostMap, [it.id]: val };
                            setItemCostMap(nextMap);
                            const hasAny = Object.values(nextMap).some((v) => v.trim() !== '');
                            if (hasAny) {
                              const sum = Object.values(nextMap).reduce(
                                (s, v) => s + (v.trim() !== '' ? Math.max(0, Number(v) || 0) : 0),
                                0
                              );
                              setActualCostNpr(String(Math.round(sum)));
                            } else {
                              setActualCostNpr('');
                            }
                          }}
                          placeholder="Cost (NPR)"
                          className="w-32 border bg-white px-2 py-1 text-xs"
                        />
                      </div>
                    ))}
                  </div>
                  <div className="flex items-center justify-between gap-2 border-t border-emerald-200/70 pt-2">
                    <span className="text-[11px] font-medium text-emerald-900">
                      Total Order Cost Override (NPR):
                    </span>
                    <input
                      type="number"
                      min={0}
                      value={actualCostNpr}
                      onChange={(e) => setActualCostNpr(e.target.value)}
                      placeholder="Auto-summed"
                      className="w-32 border bg-white px-2 py-1 text-xs"
                    />
                  </div>
                  <p className="text-[11px] text-emerald-800">
                    Tracked in Dashboard Overview to calculate total cost &amp; delivered net profit.
                  </p>
                </div>
              )}
              <input
                value={statusNote}
                onChange={(e) => setStatusNote(e.target.value)}
                placeholder="Note or cancellation reason..."
                className="w-full border px-3 py-2 text-sm"
              />
              {statusError && (
                <p className="border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {statusError}
                </p>
              )}
              <button
                type="button"
                disabled={savingStatus}
                onClick={handleUpdateStatus}
                className="w-full bg-terracotta py-2.5 text-xs font-semibold uppercase tracking-wider text-ivory disabled:opacity-50"
              >
                {savingStatus ? 'Saving & Dispatching...' : 'Save Status Update'}
              </button>
            </div>
          </div>
        </div>
      )}

      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto bg-white p-6">
            <div className="flex items-center justify-between border-b pb-3">
              <h2 className="text-lg font-semibold">
                {editingOrderId ? 'Edit Order' : 'Create Manual Order'}
              </h2>
              <button
                type="button"
                onClick={() => {
                  setShowCreateModal(false);
                  setEditingOrderId(null);
                }}
                className="text-sm text-gray-500"
              >
                Close
              </button>
            </div>

            <form onSubmit={handleCreateOrder} className="mt-4 space-y-4 text-sm">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold uppercase text-gray-500">Order Source *</label>
                  <select
                    value={newSource}
                    onChange={(e) => setNewSource(e.target.value)}
                    className="mt-1 w-full border px-3 py-2 text-sm"
                  >
                    <option value="instagram">Instagram</option>
                    <option value="facebook">Facebook</option>
                    <option value="tiktok">TikTok</option>
                    <option value="whatsapp">WhatsApp</option>
                    <option value="phone">Phone Call</option>
                    <option value="walk_in">Walk-in / Store</option>
                    <option value="website">Website</option>
                    <option value="other">Other</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase text-gray-500">Customer Name *</label>
                  <input
                    required
                    value={newCustomerName}
                    onChange={(e) => setNewCustomerName(e.target.value)}
                    placeholder="Full Name"
                    className="mt-1 w-full border px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase text-gray-500">Phone *</label>
                  <input
                    required
                    value={newPhone}
                    onChange={(e) => setNewPhone(e.target.value)}
                    placeholder="98XXXXXXXX"
                    className="mt-1 w-full border px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase text-gray-500">Email (Optional)</label>
                  <input
                    type="email"
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                    placeholder="customer@email.com"
                    className="mt-1 w-full border px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-semibold uppercase text-gray-500">City</label>
                  <SearchableSelect
                    className="mt-1"
                    value={newCityId}
                    placeholder="Select City..."
                    searchPlaceholder="Search city..."
                    options={cities.map((c) => ({ value: c.city_id, label: c.city_name }))}
                    onChange={(val) => {
                      const cid = val ? Number(val) : '';
                      setNewCityId(cid);
                      setNewZoneId('');
                      setNewAreaId('');
                      setNewAreas([]);
                      if (cid) {
                        const cityObj = cities.find((c) => c.city_id === cid);
                        if (cityObj) {
                          const isValley = /kathmandu|lalitpur|bhaktapur|valley/i.test(cityObj.city_name);
                          setNewDeliveryFee(isValley ? '100' : '200');
                        }
                        const apiBase = import.meta.env.VITE_API_URL || 'http://localhost:4000/api/v1';
                        fetch(`${apiBase}/storefront/pathao/cities/${cid}/zones`)
                          .then((r) => r.json())
                          .then((d) => {
                            if (Array.isArray(d)) setNewZones(d);
                          })
                          .catch(() => setNewZones([]));
                      } else {
                        setNewZones([]);
                      }
                    }}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase text-gray-500">Zone</label>
                  <SearchableSelect
                    className="mt-1"
                    value={newZoneId}
                    disabled={!newCityId}
                    placeholder="Select Zone..."
                    searchPlaceholder="Search zone..."
                    options={newZones.map((z) => ({ value: z.zone_id, label: z.zone_name }))}
                    onChange={(val) => {
                      const zid = val ? Number(val) : '';
                      setNewZoneId(zid);
                      setNewAreaId('');
                      if (zid) {
                        const apiBase = import.meta.env.VITE_API_URL || 'http://localhost:4000/api/v1';
                        fetch(`${apiBase}/storefront/pathao/zones/${zid}/areas`)
                          .then((r) => r.json())
                          .then((d) => {
                            if (Array.isArray(d)) setNewAreas(d);
                          })
                          .catch(() => setNewAreas([]));
                      } else {
                        setNewAreas([]);
                      }
                    }}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase text-gray-500">Area</label>
                  <SearchableSelect
                    className="mt-1"
                    value={newAreaId}
                    disabled={!newZoneId}
                    placeholder="Select Area..."
                    searchPlaceholder="Search area..."
                    options={newAreas.map((a) => ({ value: a.area_id, label: a.area_name }))}
                    onChange={(val) => setNewAreaId(val ? Number(val) : '')}
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold uppercase text-gray-500">Full Address *</label>
                  <input
                    required
                    value={newAddress}
                    onChange={(e) => setNewAddress(e.target.value)}
                    placeholder="Street, Tole, Landmark..."
                    className="mt-1 w-full border px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase text-gray-500">Delivery Notes</label>
                  <input
                    value={newDeliveryNotes}
                    onChange={(e) => setNewDeliveryNotes(e.target.value)}
                    placeholder="Optional instructions"
                    className="mt-1 w-full border px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="space-y-3 border bg-gray-50 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold uppercase text-gray-600">
                    Order Items (Catalog or Custom) *
                  </span>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() =>
                        setNewItems((prev) => [
                          ...prev,
                          {
                            isCustom: false,
                            variantId: '',
                            productTypeId: '',
                            customName: '',
                            colourName: '',
                            size: 'M',
                            productTypeName: '',
                            unitPriceNpr: '0',
                            blankStockId: '',
                            quantity: 1,
                          },
                        ])
                      }
                      className="text-xs font-semibold text-charcoal hover:underline"
                    >
                      + Catalog Item
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setNewItems((prev) => [
                          ...prev,
                          {
                            isCustom: true,
                            variantId: '',
                            productTypeId: '',
                            customName: '',
                            colourName: 'Black',
                            size: 'L',
                            productTypeName: '',
                            unitPriceNpr: '0',
                            blankStockId: '',
                            quantity: 1,
                          },
                        ])
                      }
                      className="text-xs font-semibold text-terracotta hover:underline"
                    >
                      + Custom Item
                    </button>
                  </div>
                </div>
                {newItems.map((item, idx) => {
                  const selectedVarOpt = !item.isCustom
                    ? allVariantOptions.find((v) => v.value === item.variantId)
                    : undefined;
                  return (
                    <div key={idx} className="space-y-2 border bg-white p-2.5">
                      <div className="flex items-center justify-between text-[11px]">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              setNewItems((prev) =>
                                prev.map((row, i) =>
                                  i === idx ? { ...row, isCustom: false } : row
                                )
                              )
                            }
                            className={`px-2 py-0.5 font-semibold uppercase ${
                              !item.isCustom
                                ? 'bg-charcoal text-ivory'
                                : 'bg-gray-100 text-gray-600'
                            }`}
                          >
                            Catalog Product
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setNewItems((prev) =>
                                prev.map((row, i) =>
                                  i === idx
                                    ? { ...row, isCustom: true, colourName: row.colourName || 'Black' }
                                    : row
                                )
                              )
                            }
                            className={`px-2 py-0.5 font-semibold uppercase ${
                              item.isCustom
                                ? 'bg-terracotta text-ivory'
                                : 'bg-gray-100 text-gray-600'
                            }`}
                          >
                            Custom Order Item
                          </button>
                        </div>
                        {newItems.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setNewItems((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="text-xs text-red-600 hover:underline"
                          >
                            Remove
                          </button>
                        )}
                      </div>

                      {!item.isCustom ? (
                        <div className="flex flex-wrap items-center gap-2">
                          <div className="min-w-[220px] flex-1">
                            <SearchableSelect
                              value={item.variantId}
                              placeholder="Select product variant..."
                              searchPlaceholder="Search product, colour, size..."
                              options={allVariantOptions.map((v) => ({
                                value: v.value,
                                label: v.label,
                              }))}
                              onChange={(val) => {
                                const opt = allVariantOptions.find((v) => v.value === val);
                                setNewItems((prev) =>
                                  prev.map((row, i) =>
                                    i === idx
                                      ? {
                                          ...row,
                                          variantId: val,
                                          productTypeId: opt?.productTypes?.[0]?.productTypeId || '',
                                        }
                                      : row
                                  )
                                );
                              }}
                            />
                          </div>
                          {selectedVarOpt && selectedVarOpt.productTypes.length > 0 && (
                            <select
                              value={item.productTypeId}
                              onChange={(e) =>
                                setNewItems((prev) =>
                                  prev.map((row, i) =>
                                    i === idx ? { ...row, productTypeId: e.target.value } : row
                                  )
                                )
                              }
                              className="border bg-white px-2 py-2 text-xs"
                            >
                              {selectedVarOpt.productTypes.map((pt) => (
                                <option key={pt.productTypeId} value={pt.productTypeId}>
                                  {pt.productType.name} ({formatNPR(pt.priceNpr)})
                                </option>
                              ))}
                            </select>
                          )}
                          <input
                            type="number"
                            min={1}
                            max={100}
                            value={item.quantity}
                            onChange={(e) =>
                              setNewItems((prev) =>
                                prev.map((row, i) =>
                                  i === idx
                                    ? { ...row, quantity: Math.max(1, Number(e.target.value) || 1) }
                                    : row
                                )
                              )
                            }
                            className="w-20 border bg-white px-2 py-2 text-sm"
                          />
                        </div>
                      ) : (
                        <div className="space-y-2">
                          <div className="grid gap-2 sm:grid-cols-4">
                            <input
                              required
                              value={item.customName}
                              onChange={(e) =>
                                setNewItems((prev) =>
                                  prev.map((row, i) =>
                                    i === idx ? { ...row, customName: e.target.value } : row
                                  )
                                )
                              }
                              placeholder="Custom Item Name *"
                              className="border px-2.5 py-1.5 text-xs sm:col-span-2"
                            />
                            <input
                              required
                              value={item.colourName}
                              onChange={(e) =>
                                setNewItems((prev) =>
                                  prev.map((row, i) =>
                                    i === idx ? { ...row, colourName: e.target.value } : row
                                  )
                                )
                              }
                              placeholder="Colour (e.g. Black) *"
                              className="border px-2.5 py-1.5 text-xs"
                            />
                            <input
                              required
                              value={item.size}
                              onChange={(e) =>
                                setNewItems((prev) =>
                                  prev.map((row, i) =>
                                    i === idx ? { ...row, size: e.target.value } : row
                                  )
                                )
                              }
                              placeholder="Size (e.g. L) *"
                              className="border px-2.5 py-1.5 text-xs"
                            />
                          </div>
                          <div className="grid gap-2 sm:grid-cols-4">
                            <input
                              value={item.productTypeName}
                              onChange={(e) =>
                                setNewItems((prev) =>
                                  prev.map((row, i) =>
                                    i === idx ? { ...row, productTypeName: e.target.value } : row
                                  )
                                )
                              }
                              placeholder="Type / Fit (Optional)"
                              className="border px-2.5 py-1.5 text-xs"
                            />
                            <input
                              type="number"
                              min={0}
                              required
                              value={item.unitPriceNpr}
                              onChange={(e) =>
                                setNewItems((prev) =>
                                  prev.map((row, i) =>
                                    i === idx ? { ...row, unitPriceNpr: e.target.value } : row
                                  )
                                )
                              }
                              placeholder="Unit Price (NPR) *"
                              className="border px-2.5 py-1.5 text-xs"
                            />
                            <input
                              type="number"
                              min={1}
                              max={100}
                              value={item.quantity}
                              onChange={(e) =>
                                setNewItems((prev) =>
                                  prev.map((row, i) =>
                                    i === idx
                                      ? { ...row, quantity: Math.max(1, Number(e.target.value) || 1) }
                                      : row
                                  )
                                )
                              }
                              placeholder="Qty"
                              className="border px-2.5 py-1.5 text-xs"
                            />
                            <SearchableSelect
                              value={item.blankStockId}
                              placeholder="Blank Pool (Optional)..."
                              searchPlaceholder="Deduct blank stock..."
                              options={[
                                { value: '', label: 'No stock deduction' },
                                ...blankStocks.map((b) => ({
                                  value: b.id,
                                  label: `${b.category.name}${b.productType ? ` (${b.productType.name})` : ''} — ${b.colourName}/${b.size} (${b.availableQty})`,
                                })),
                              ]}
                              onChange={(val) =>
                                setNewItems((prev) =>
                                  prev.map((row, i) =>
                                    i === idx ? { ...row, blankStockId: val } : row
                                  )
                                )
                              }
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="grid gap-3 sm:grid-cols-4">
                <div>
                  <label className="block text-xs font-semibold uppercase text-gray-500">Payment Method</label>
                  <select
                    value={newPaymentMethod}
                    onChange={(e) => setNewPaymentMethod(e.target.value as any)}
                    className="mt-1 w-full border px-3 py-2 text-sm"
                  >
                    <option value="COD">COD</option>
                    <option value="FONEPAY">Fonepay</option>
                    <option value="BANK_TRANSFER">Bank Transfer</option>
                    <option value="CASH">Cash</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase text-gray-500">Payment Status</label>
                  <select
                    value={newPaymentStatus}
                    onChange={(e) => setNewPaymentStatus(e.target.value as any)}
                    className="mt-1 w-full border px-3 py-2 text-sm"
                  >
                    <option value="pending">Pending</option>
                    <option value="paid">Paid</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase text-gray-500">Delivery Fee</label>
                  <input
                    type="number"
                    min={0}
                    value={newDeliveryFee}
                    onChange={(e) => setNewDeliveryFee(e.target.value)}
                    className="mt-1 w-full border px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase text-gray-500">Discount</label>
                  <input
                    type="number"
                    min={0}
                    value={newDiscount}
                    onChange={(e) => setNewDiscount(e.target.value)}
                    className="mt-1 w-full border px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <input
                value={newInternalNotes}
                onChange={(e) => setNewInternalNotes(e.target.value)}
                placeholder="Internal notes (e.g. IG handle @username, DM link)..."
                className="w-full border px-3 py-2 text-sm"
              />

              <div className="flex items-center justify-between border-t pt-3 text-sm font-semibold">
                <span>Subtotal: {formatNPR(createSubtotal)}</span>
                <span>Total: {formatNPR(createTotal)}</span>
              </div>

              {createError && (
                <p className="border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {createError}
                </p>
              )}

              <button
                type="submit"
                disabled={creatingOrder}
                className="w-full bg-terracotta py-2.5 text-xs font-semibold uppercase tracking-wider text-ivory disabled:opacity-50"
              >
                {creatingOrder
                  ? editingOrderId
                    ? 'Saving Changes...'
                    : 'Creating Order...'
                  : editingOrderId
                  ? 'Save Order & Adjust Inventory'
                  : 'Create Order & Deduct Inventory'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
