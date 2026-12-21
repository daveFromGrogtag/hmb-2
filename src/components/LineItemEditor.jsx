import React, { useId, useMemo, useState } from 'react';
import EditorDialog from './EditorDialog';
import LineItemThumbnail from './LineItemThumbnail';
import { PRINT_JOB_STATUSES, PROOF_TYPES } from '../lib/constants';
import { estimatePrintItem } from '../lib/estimator';
import { LINE_ITEM_DEFAULTS } from '../lib/lineItemDefaults';
import { money } from '../lib/money';
import { createThumbnail, THUMBNAIL_FILE_TYPES } from '../lib/thumbnails';

const typeFilter = (config, type) => config.filter(x => x.type === type);

export default function LineItemEditor({ item, config, laborRate, onSave, onCancel }) {
  const [value, setValue] = useState(item || LINE_ITEM_DEFAULTS.print);
  const [estimate, setEstimate] = useState(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [thumbnail, setThumbnail] = useState(item?.thumbnail ?? null);
  const [thumbnailBusy, setThumbnailBusy] = useState(false);
  const [thumbnailError, setThumbnailError] = useState('');
  const titleId = useId();
  const set = (k,v) => setValue(x => ({...x,[k]:v}));
  const compatible = (type) => typeFilter(config,type).filter(x => !['printMode','printQuality'].includes(type) || !value.pressId || !x.pressIds?.length || x.pressIds.includes(value.pressId));
  const selectedTags = useMemo(()=>new Set(value.finishingTagIds||[]),[value.finishingTagIds]);

  function changeType(type) { setValue({ ...LINE_ITEM_DEFAULTS[type] }); setEstimate(null); }
  function recalcTotals(nextCostPer=value.costPer, nextQty=value.quantity) { return Number(nextCostPer||0) * Number(nextQty||0); }
  function runEstimate() { const e = estimatePrintItem(value, config, laborRate); setEstimate(e); setValue(v=>({...v,costPer:e.costPer,totalCost:e.totalCost})); }

  async function chooseThumbnail(event) {
    const [file] = event.target.files;
    event.target.value = '';
    if (!file) return;

    setThumbnailBusy(true);
    setThumbnailError('');
    try {
      setThumbnail(await createThumbnail(file));
    } catch (error) {
      setThumbnailError(`Unable to create a thumbnail. ${error.message}`);
    } finally {
      setThumbnailBusy(false);
    }
  }

  async function submit(event) {
    event.preventDefault();
    if (saving || thumbnailBusy) return;
    setSaving(true);
    setSaveError('');
    try {
      await onSave({ ...value, thumbnail });
    } catch {
      setSaveError('Unable to save the line item. Please try again.');
    } finally {
      setSaving(false);
    }
  }

  function cancel() {
    if (!saving) onCancel();
  }

  return <EditorDialog titleId={titleId} onCancel={cancel}><form onSubmit={submit}>
    <div className="section-heading">
      <h3 id={titleId}>{item ? 'Edit Line Item' : 'Add Line Item'}</h3>
      <select aria-label="Line item type" value={value.type} onChange={e=>changeType(e.target.value)}>
        <option value="print">Print / Manufacturing</option>
        <option value="fulfillment">Fulfillment</option>
        <option value="service">Service</option>
      </select>
    </div>
    <div className="thumbnail-editor">
      <LineItemThumbnail src={thumbnail} alt="Line item thumbnail preview" />
      <div>
        <label>
          Thumbnail (JPEG, TIFF, PNG, or PDF)
          <input type="file" accept={THUMBNAIL_FILE_TYPES} disabled={saving || thumbnailBusy} onChange={chooseThumbnail} />
        </label>
        {thumbnail && (
          <button type="button" className="link-button" disabled={saving || thumbnailBusy} onClick={() => {
            setThumbnail(null);
            setThumbnailError('');
          }}>
            Remove thumbnail
          </button>
        )}
        {thumbnailBusy && <small className="block" role="status">Creating thumbnail…</small>}
        {thumbnailError && <small className="error" role="alert">{thumbnailError}</small>}
      </div>
    </div>
    {value.type === 'print' && <>
      <div className="form-grid"><label>Name<input required value={value.name} onChange={e=>set('name',e.target.value)}/></label><label>Status<select value={value.status} onChange={e=>set('status',e.target.value)}>{PRINT_JOB_STATUSES.map(x=><option key={x}>{x}</option>)}</select></label><label className="span-2">Description<textarea value={value.description||''} onChange={e=>set('description',e.target.value)}/></label>
      <label>Press<select value={value.pressId} onChange={e=>setValue(v=>({...v,pressId:e.target.value,printModeId:'',printQualityId:''}))}><option value="">None</option>{typeFilter(config,'press').map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
      <label>Print Mode<select value={value.printModeId} onChange={e=>set('printModeId',e.target.value)}><option value="">None</option>{compatible('printMode').map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
      <label>Print Quality<select value={value.printQualityId} onChange={e=>set('printQualityId',e.target.value)}><option value="">None</option>{compatible('printQuality').map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
      <label>Cutter<select value={value.cutterId} onChange={e=>set('cutterId',e.target.value)}><option value="">None</option>{typeFilter(config,'cutter').map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
      <label>Substrate<select value={value.substrateId} onChange={e=>set('substrateId',e.target.value)}><option value="">None</option>{typeFilter(config,'substrate').map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
      <label>Laminate<select value={value.laminateId} onChange={e=>set('laminateId',e.target.value)}><option value="">None</option>{typeFilter(config,'laminate').map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
      <label>Width (in)<input type="number" step="0.001" value={value.width} onChange={e=>set('width',e.target.value)}/></label><label>Height (in)<input type="number" step="0.001" value={value.height} onChange={e=>set('height',e.target.value)}/></label><label>Bleed (in/side)<input type="number" step="0.001" value={value.bleed} onChange={e=>set('bleed',e.target.value)}/></label><label>Quantity<input type="number" min="1" value={value.quantity} onChange={e=>{const q=e.target.value;setValue(v=>({...v,quantity:q,totalCost:recalcTotals(v.costPer,q)}))}}/></label>
      <label>Proof<select value={value.proof} onChange={e=>set('proof',e.target.value)}>{PROOF_TYPES.map(x=><option key={x}>{x}</option>)}</select></label><label>Taxable<select value={value.taxable?'yes':'no'} onChange={e=>set('taxable',e.target.value==='yes')}><option value="yes">Yes</option><option value="no">No</option></select></label>
      </div>
      <fieldset><legend>Finishing Tags</legend><div className="tag-checks">{typeFilter(config,'finishingTag').map(x=><label key={x.id}><input type="checkbox" checked={selectedTags.has(x.id)} onChange={e=>set('finishingTagIds',e.target.checked?[...(value.finishingTagIds||[]),x.id]:(value.finishingTagIds||[]).filter(id=>id!==x.id))}/>{x.name}</label>)}</div><label>Custom tags (comma separated)<input value={(value.customFinishingTags||[]).join(', ')} onChange={e=>set('customFinishingTags',e.target.value.split(',').map(x=>x.trim()).filter(Boolean))}/></label></fieldset>
      <div className="form-grid"><label>Cost Per<input type="number" step="0.01" value={value.costPer} onChange={e=>{const c=e.target.value;setValue(v=>({...v,costPer:c,totalCost:recalcTotals(c,v.quantity)}))}}/></label><label>Total Cost<input type="number" step="0.01" value={value.totalCost} onChange={e=>{const total=e.target.value;setValue(v=>({...v,totalCost:total,costPer:Number(v.quantity||0)?Number(total)/Number(v.quantity):0}))}}/></label><label className="span-2">Notes<textarea value={value.notes||''} onChange={e=>set('notes',e.target.value)}/></label><label className="span-2">Shop Notes<textarea value={value.shopNotes||''} onChange={e=>set('shopNotes',e.target.value)}/></label></div>
      <div className="estimator">
        <button type="button" className="secondary" onClick={runEstimate}>Estimate Price</button>
        {estimate && (
          <span>
            Area {estimate.totalArea.toFixed(2)} in² · machine/material {money(estimate.materialAndMachineCost)}
            {' · '}{estimate.totalMinutes.toFixed(1)} min · labor {money(estimate.laborCost)}
            {' · '}estimate <strong>{money(estimate.totalCost)}</strong>
            {estimate.costPerSquareFoot !== null && <> · <strong>{money(estimate.costPerSquareFoot)} / ft²</strong></>}
          </span>
        )}
      </div>
    </>}
    {value.type === 'fulfillment' && <div className="form-grid"><label>Name<input required value={value.name} onChange={e=>set('name',e.target.value)}/></label><label>SKU<input value={value.sku} onChange={e=>set('sku',e.target.value)}/></label><label className="span-2">Description<textarea value={value.description||''} onChange={e=>set('description',e.target.value)}/></label><label>Quantity<input type="number" min="1" value={value.quantity} onChange={e=>{const q=e.target.value;setValue(v=>({...v,quantity:q,totalCost:recalcTotals(v.costPer,q)}))}}/></label><label>Cost Each<input type="number" step="0.01" value={value.costPer} onChange={e=>{const c=e.target.value;setValue(v=>({...v,costPer:c,totalCost:recalcTotals(c,v.quantity)}))}}/></label><label>Location<input value={value.location} onChange={e=>set('location',e.target.value)}/></label><label>Taxable<select value={value.taxable?'yes':'no'} onChange={e=>set('taxable',e.target.value==='yes')}><option value="yes">Yes</option><option value="no">No</option></select></label></div>}
    {value.type === 'service' && <div className="form-grid"><label>Name<input required value={value.name} onChange={e=>set('name',e.target.value)}/></label><label>Taxable<select value={value.taxable?'yes':'no'} onChange={e=>set('taxable',e.target.value==='yes')}><option value="yes">Yes</option><option value="no">No</option></select></label><label className="span-2">Description<textarea value={value.description||''} onChange={e=>set('description',e.target.value)}/></label><label>Hourly Cost<input type="number" step="0.01" value={value.hourlyCost} onChange={e=>{const r=e.target.value;setValue(v=>({...v,hourlyCost:r,costPer:r,totalCost:Number(r||0)*Number(v.hours||0)}))}}/></label><label>Hours<input type="number" step="0.25" value={value.hours} onChange={e=>{const h=e.target.value;setValue(v=>({...v,hours:h,totalCost:Number(v.hourlyCost||0)*Number(h||0)}))}}/></label><label>Total Cost<input type="number" step="0.01" value={value.totalCost} onChange={e=>set('totalCost',e.target.value)}/></label></div>}
    {saveError && <p className="error" role="alert">{saveError}</p>}
    <div className="actions">
      <button type="submit" disabled={saving || thumbnailBusy}>{saving ? 'Saving…' : 'Save Line Item'}</button>
      <button type="button" className="secondary" onClick={cancel} disabled={saving}>Cancel</button>
    </div>
  </form></EditorDialog>;
}
