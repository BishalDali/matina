import { useEffect, useState, useCallback } from 'react';
import {
  formatNPR,
  ORDER_STATUSES,
  ORDER_STATUS_LABELS,
  OrderStatus,
} from '@matina/shared';
import { adminFetch } from '../lib/api';

interface OrderSummary {
  id: string;
  orderNumber: string;
  customerName: string;
  phone: string;
  province: string;
  district: string;
  municipality: string;
  wardNo: string;
  streetTole: string;
  deliveryNotes?: string | null;
  totalNpr: number;
  status: OrderStatus;
  paymentMethod?: string;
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
    productNameSnapshot: string;
    colourSnapshot: string;
    sizeSnapshot: string;
    quantity: number;
    lineTotalNpr: number;
  }>;
}

export function OrdersPage() {
  const [orders, setOrders] = useState<OrderSummary[]>([]);
  const [q, setQ] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [selected, setSelected] = useState<OrderSummary | null>(null);
  const [nextStatus, setNextStatus] = useState<OrderStatus>('confirmed');
  const [statusNote, setStatusNote] = useState('');
  const [trackingUrl, setTrackingUrl] = useState('');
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
    const data = await adminFetch<OrderSummary[]>(`/admin/orders?${params.toString()}`);
    setOrders(data);
  }, [q, statusFilter]);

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
        <div className="flex gap-2">
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search order #, name, phone..."
            className="border border-gray-300 bg-white px-3 py-1.5 text-sm"
          />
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
        </div>
      </div>

      <div className="overflow-x-auto border bg-white">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b bg-gray-50 text-xs uppercase text-gray-500">
              <th className="p-3">Order #</th>
              <th className="p-3">Customer</th>
              <th className="p-3">Location</th>
              <th className="p-3">Total (COD)</th>
              <th className="p-3">Status</th>
              <th className="p-3">Date</th>
              <th className="p-3">Action</th>
            </tr>
          </thead>
          <tbody>
            {orders.map((o) => (
              <tr key={o.id} className="border-b last:border-0">
                <td className="p-3 font-medium">{o.orderNumber}</td>
                <td className="p-3">{o.customerName}<br /><span className="text-xs text-gray-500">{o.phone}</span></td>
                <td className="p-3 text-xs">{o.district}, {o.province}</td>
                <td className="p-3 font-medium">{formatNPR(o.totalNpr)}</td>
                <td className="p-3 text-xs font-semibold">{ORDER_STATUS_LABELS[o.status]}</td>
                <td className="p-3 text-xs text-gray-500">{new Date(o.createdAt).toLocaleDateString()}</td>
                <td className="p-3">
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setSelected(o);
                        setNextStatus(o.status);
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
                <button type="button" onClick={() => window.print()} className="text-xs underline">
                  Print Packing Slip
                </button>
                <button type="button" onClick={() => setSelected(null)} className="text-xs">
                  Close
                </button>
              </div>
            </div>

            <div className="mt-4 space-y-2 text-sm">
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
              {selected.paymentProofUrl && (
                <div className="mt-3 border border-emerald-200 bg-emerald-50/40 p-3">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase text-emerald-900">
                      Fonepay QR Payment Screenshot
                    </span>
                    <a
                      href={selected.paymentProofUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs font-semibold text-terracotta underline"
                    >
                      Open Full Image
                    </a>
                  </div>
                  <img
                    src={selected.paymentProofUrl}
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
                  <li key={it.id} className="flex justify-between">
                    <span>{it.productNameSnapshot} ({it.colourSnapshot} / {it.sizeSnapshot}) &times; {it.quantity}</span>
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
                          <select
                            value={overrideCityId}
                            onChange={(e) => {
                              const cid = e.target.value ? Number(e.target.value) : '';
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
                            className="w-full border bg-white px-2 py-1.5 text-xs"
                          >
                            <option value="">Select City...</option>
                            {cities.map((c) => (
                              <option key={c.city_id} value={c.city_id}>
                                {c.city_name}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="mb-0.5 block text-[10px] font-semibold uppercase text-gray-600">
                            Zone
                          </label>
                          <select
                            value={overrideZoneId}
                            disabled={!overrideCityId}
                            onChange={(e) => {
                              const zid = e.target.value ? Number(e.target.value) : '';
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
                            className="w-full border bg-white px-2 py-1.5 text-xs disabled:opacity-50"
                          >
                            <option value="">Select Zone...</option>
                            {zones.map((z) => (
                              <option key={z.zone_id} value={z.zone_id}>
                                {z.zone_name}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="mb-0.5 block text-[10px] font-semibold uppercase text-gray-600">
                            Area
                          </label>
                          <select
                            value={overrideAreaId}
                            disabled={!overrideZoneId || areas.length === 0}
                            onChange={(e) =>
                              setOverrideAreaId(e.target.value ? Number(e.target.value) : '')
                            }
                            className="w-full border bg-white px-2 py-1.5 text-xs disabled:opacity-50"
                          >
                            <option value="">Optional...</option>
                            {areas.map((a) => (
                              <option key={a.area_id} value={a.area_id}>
                                {a.area_name}
                              </option>
                            ))}
                          </select>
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
    </div>
  );
}
