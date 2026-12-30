import React, { useEffect, useMemo, useState } from 'react';
import Layout from './Layout';
import TicketLinks from './TicketLinks';
import OrderAddresses from './OrderAddresses';
import OrderApprover from './OrderApprover';
import OrderActionIcon from './OrderActionIcon';
import LineItemCsvImport from './LineItemCsvImport';
import LineItemEditor from './LineItemEditor';
import LineItemThumbnail from './LineItemThumbnail';
import { emptyOrder } from '../lib/orderDefaults';
import { formatPrintSquareFeet } from '../lib/estimator';
import { orderCommands } from '../lib/commands';
import { ORDER_STATUSES } from '../lib/constants';
import { addLineItem, addLineItems, createOrder, deleteOrder, duplicateLineItem, duplicateOrder, getOrder, getShopSettings, removeLineItem, saveLineItem, saveOrder, subscribeConfig, subscribeCustomers, subscribeLineItems, syncOrderSummary } from '../lib/data';
import { calculateOrderTotals, money } from '../lib/money';
const base = import.meta.env.BASE_URL;

export default function OrderEditor({ isNew=false }) {
  const [orderId, setOrderId] = useState(null);
  const [order, setOrder] = useState(emptyOrder);
  const [items, setItems] = useState([]);
  const [itemsConfirmed, setItemsConfirmed] = useState(false);
  const [customers, setCustomers] = useState([]);
  const [config, setConfig] = useState([]);
  const [laborRate, setLaborRate] = useState(75);
  const [editingItem, setEditingItem] = useState(null);
  const [showItemEditor, setShowItemEditor] = useState(false);
  const [showCsvImport, setShowCsvImport] = useState(false);
  const [importedCount, setImportedCount] = useState(0);
  const [saving, setSaving] = useState(false);
  const [duplicating, setDuplicating] = useState(false);
  const [loaded, setLoaded] = useState(isNew);
  const totals = useMemo(()=>calculateOrderTotals(order,items),[order,items]);

  useEffect(()=>{ const a=subscribeCustomers(setCustomers); const b=subscribeConfig(setConfig); getShopSettings().then(x=>setLaborRate(Number(x.laborRatePerHour||75))); return ()=>{a();b();}; },[]);
  useEffect(()=>{
    if (isNew) return;
    const id = new URLSearchParams(location.search).get('id'); setOrderId(id);
    if (!id) return;
    getOrder(id).then(current => {
      if (!current) return;
      setOrder(current);
      setLoaded(true);
      const url = new URL(location.href);
      if (url.searchParams.get('action') === 'add-line-item') {
        url.searchParams.delete('action');
        history.replaceState(history.state, '', url);
        setShowItemEditor(true);
      }
    });
    return subscribeLineItems(id, (rows, metadata) => {
      setItems(rows);
      setItemsConfirmed(!metadata.fromCache && !metadata.hasPendingWrites);
    }, undefined, { includeMetadataChanges: true });
  },[isNew]);

  useEffect(() => {
    if (orderId && loaded && itemsConfirmed) syncOrderSummary(orderId, totals, items.length).catch(() => {});
  }, [orderId, totals.grandTotal, totals.subtotal, items.length, loaded, itemsConfirmed]);

  const set = (k,v)=>setOrder(x=>({...x,[k]:v}));

  async function saveHeader() {
    setSaving(true);
    try {
      if (isNew && !orderId) { const id=await createOrder(order); location.href=`${base}orders/edit/?id=${id}`; return; }
      await saveOrder(orderId,order);
    } catch (error) {
      alert(`Unable to save order: ${error.message}`);
    } finally { setSaving(false); }
  }
  async function saveItem(item) { if (!orderId) return; editingItem ? await saveLineItem(orderId,editingItem.id,item) : await addLineItem(orderId,item); setEditingItem(null); setShowItemEditor(false); }
  async function importItems(newItems) {
    await addLineItems(orderId, newItems);
    setImportedCount(newItems.length);
    setShowCsvImport(false);
  }
  function openNewItem() { setEditingItem(null); setShowItemEditor(true); }
  function openCsvImport() { setImportedCount(0); setShowCsvImport(true); }
  async function duplicateThisOrder() {
    if (duplicating) return;
    setDuplicating(true);
    try {
      const id = await duplicateOrder(order, itemsConfirmed ? items : undefined);
      location.href = `${base}orders/edit/?id=${id}`;
    } catch (error) {
      setDuplicating(false);
      alert(`Unable to duplicate order: ${error.message}`);
    }
  }
  async function deleteThisOrder(){if(confirm('Delete this order and all of its line items?')){await deleteOrder(orderId);location.href=base;}}

  if (!loaded) return <Layout><p>Loading order…</p></Layout>;
  const commands = isNew ? [] : [
    ...orderCommands({ order, addItem: openNewItem, duplicate: duplicating ? null : duplicateThisOrder }),
    { label: 'Import CSV', run: openCsvImport },
  ];
  if (!saving) commands.push({ label: 'Save Order', run: saveHeader });
  const saveButton = <button type="button" onClick={saveHeader} disabled={saving}>{saving ? 'Saving…' : 'Save Order'}</button>;
  return <Layout commands={commands}><div className="page-heading">
    <div><h1>{isNew ? 'New Order' : `Order #${order.orderNumber}`}</h1><p>{isNew ? 'Save the order before adding line items.' : `${items.length} line item${items.length===1?'':'s'}`}</p></div>
    <div className="actions">
      {saveButton}
      {!isNew && <>
        <TicketLinks orderId={orderId} />
        <button className="secondary" disabled={duplicating} onClick={duplicateThisOrder}>{duplicating ? 'Duplicating…' : 'Duplicate Order'}</button>
        <button className="danger" onClick={deleteThisOrder}>Delete</button>
      </>}
    </div>
  </div>

    <div className="two-col order-detail-cards">
      <section className="card">
        <h2>Order Details</h2>
        <div className="form-grid">
          <label>Status
            <select value={order.status} onChange={e => set('status', e.target.value)}>
              {ORDER_STATUSES.map(status => <option key={status}>{status}</option>)}
            </select>
          </label>
          <label>Due Date<input type="date" value={order.dueDate || ''} onChange={e => set('dueDate', e.target.value)} /></label>
          <label className="span-2">Job Name<input value={order.clientReference1 || ''} onChange={e => set('clientReference1', e.target.value)} /></label>
          <label>Client Reference<input value={order.clientReference2 || ''} onChange={e => set('clientReference2', e.target.value)} /></label>
          <label>FOB<input value={order.fob || ''} onChange={e => set('fob', e.target.value)} /></label>
        </div>
      </section>

      <section className="card">
        <h2>Shipping Details</h2>
        <div className="form-grid">
          <label>Shipping Method<input value={order.shippingMethod || ''} onChange={e => set('shippingMethod', e.target.value)} /></label>
          <label>Shipping Cost<input type="number" step="0.01" value={order.shippingCost ?? 0} onChange={e => set('shippingCost', e.target.value)} /></label>
          <label className="span-2">Tracking Number<input value={order.trackingNumber || ''} onChange={e => set('trackingNumber', e.target.value)} /></label>
          <label className="span-2">Order Packaging and Handling
            <textarea value={order.packagingNotes || ''} onChange={e => set('packagingNotes', e.target.value)}
              placeholder="Enter packaging and handling instructions" />
          </label>
        </div>
      </section>
    </div>

    <OrderApprover contact={order.approverContact} onApply={contact => set('approverContact', contact)} />

    {order.infigo && <section className="card">
      <strong>Infigo · {order.infigo.site} #{order.infigo.orderId}</strong>
      {order.infigo.originalTotal != null && <div className="form-grid">
        <label>Infigo adjustment <small>Original total {money(order.infigo.originalTotal)}</small>
          <input type="number" step="0.01" value={order.infigoAdjustment ?? 0} onChange={e => set('infigoAdjustment', e.target.value)} />
        </label>
      </div>}
      {order.infigo.completedAt
        ? <p>Completed in Infigo with tracking {order.infigo.sentTracking}. Further edits stay local.</p>
        : <p>To complete this order in Infigo, save a tracking number and set the status to shipped or closed. Then run the local Infigo sync.</p>}
    </section>}

    <OrderAddresses order={order} customers={customers} setOrder={setOrder} isNew={isNew} />

    <section className="card"><h2>Pricing & Notes</h2><div className="form-grid"><label>Tax Rate %<input type="number" step="0.001" value={order.taxRate||0} onChange={e=>set('taxRate',e.target.value)}/></label><label>Markup %<input type="number" step="0.01" value={order.markupPct||0} onChange={e=>set('markupPct',e.target.value)}/></label><label>Discount % <small>(after markup)</small><input type="number" step="0.01" value={order.discountPct||0} onChange={e=>set('discountPct',e.target.value)}/></label><span></span><label className="span-2">Notes<textarea value={order.notes||''} onChange={e=>set('notes',e.target.value)}/></label><label className="span-2">Shop Notes <small>(internal)</small><textarea value={order.shopNotes||''} onChange={e=>set('shopNotes',e.target.value)}/></label></div></section>

    {!isNew && <section className="card">
      <div className="section-heading line-item-heading">
        <h2>Line Items</h2>
        <div className="actions">
          <button type="button" className="secondary" onClick={openCsvImport}>Import CSV</button>
          <button type="button" onClick={openNewItem}>Add Line Item</button>
        </div>
      </div>
      {importedCount > 0 && <p role="status">Imported {importedCount} line {importedCount === 1 ? 'item' : 'items'}.</p>}
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Type</th><th>Name</th><th>Status</th><th>Qty / Hours</th>
              <th title="Total square feet including bleed for all copies">Total sq ft</th>
              <th>Cost</th><th>Taxable</th><th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {items.map(item => (
              <tr key={item.id}>
                <td>{item.type}</td>
                <td>
                  <div className="line-item-display">
                    <LineItemThumbnail src={item.thumbnail} />
                    <div><strong>{item.name}</strong>{item.description && <small className="block">{item.description}</small>}</div>
                  </div>
                </td>
                <td><span className="status">{item.status}</span></td>
                <td>{item.type === 'service' ? `${item.hours} hr` : item.quantity}</td>
                <td>{formatPrintSquareFeet(item)}</td>
                <td>{money(item.totalCost)}</td>
                <td>{item.taxable ? 'Yes' : 'No'}</td>
                <td>
                  <div className="order-actions" role="group" aria-label={`Actions for ${item.name}`}>
                    <button type="button" className="secondary" aria-label="Edit"
                      onClick={() => { setEditingItem(item); setShowItemEditor(true); }}>
                      <OrderActionIcon name="edit" />
                    </button>
                    <button type="button" className="secondary" aria-label="Duplicate"
                      onClick={() => duplicateLineItem(orderId, item)}>
                      <OrderActionIcon name="duplicate" />
                    </button>
                    <button type="button" className="secondary danger-text" aria-label="Delete"
                      onClick={() => confirm('Delete line item?') && removeLineItem(orderId, item.id)}>
                      <OrderActionIcon name="delete" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="totals"><div><span>Line items</span><strong>{money(totals.subtotal)}</strong></div><div><span>Markup</span><strong>{money(totals.markup)}</strong></div><div><span>Discount</span><strong>-{money(totals.discount)}</strong></div><div><span>Tax</span><strong>{money(totals.tax)}</strong></div>{!!totals.adjustment && <div><span>Infigo adjustment</span><strong>{money(totals.adjustment)}</strong></div>}<div><span>Total before shipping</span><strong>{money(totals.totalBeforeShipping)}</strong></div><div><span>Shipping</span><strong>{money(totals.shipping)}</strong></div><div className="grand"><span>Grand Total</span><strong>{money(totals.grandTotal)}</strong></div></div>
    </section>}
    {!isNew && saveButton}
    {showItemEditor && <LineItemEditor item={editingItem} config={config} laborRate={laborRate} onSave={saveItem} onCancel={()=>{setShowItemEditor(false);setEditingItem(null)}}/>}
    {showCsvImport && <LineItemCsvImport onImport={importItems} onCancel={() => setShowCsvImport(false)} />}
  </Layout>;
}
