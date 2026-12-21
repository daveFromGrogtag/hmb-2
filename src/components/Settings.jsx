import React, { useEffect, useMemo, useState } from 'react';
import Layout from './Layout';
import { CONFIG_LABELS, CONFIG_TYPES, SQUARE_INCHES_PER_SQUARE_FOOT } from '../lib/constants';
import { deleteConfigOption, getShopSettings, saveConfigOption, saveShopSettings, subscribeConfig } from '../lib/data';

const empty = type => ({ type, name: '', description: '', costPerSquareInch: 0, timePerSquareInch: 0, pressIds: [] });
const rateFormat = new Intl.NumberFormat('en-US', { maximumSignificantDigits: 10 });

function perSquareInch(value) {
  return value === '' || !Number.isFinite(Number(value)) ? null : Number(value) / SQUARE_INCHES_PER_SQUARE_FOOT;
}

function SquareFootRateConverter({ onApply }) {
  const [cost, setCost] = useState('');
  const [minutes, setMinutes] = useState('');
  const costPerSquareInch = perSquareInch(cost);
  const timePerSquareInch = perSquareInch(minutes);
  const canApply = costPerSquareInch !== null || timePerSquareInch !== null;

  function apply() {
    const rates = {};
    if (costPerSquareInch !== null) rates.costPerSquareInch = costPerSquareInch;
    if (timePerSquareInch !== null) rates.timePerSquareInch = timePerSquareInch;
    if (canApply) onApply(rates);
  }

  function applyOnEnter(event) {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    apply();
  }

  return (
    <fieldset className="rate-converter">
      <legend>Square Foot Rate Converter</legend>
      <div className="form-grid">
        <div>
          <label>Cost / square foot<input type="number" step="any" value={cost} onChange={event => setCost(event.target.value)} onKeyDown={applyOnEnter} /></label>
          <output className="block">{costPerSquareInch === null ? '—' : rateFormat.format(costPerSquareInch)} $/in²</output>
        </div>
        <div>
          <label>Minutes / square foot<input type="number" step="any" value={minutes} onChange={event => setMinutes(event.target.value)} onKeyDown={applyOnEnter} /></label>
          <output className="block">{timePerSquareInch === null ? '—' : rateFormat.format(timePerSquareInch)} min/in²</output>
        </div>
      </div>
      <div className="actions">
        <button type="button" className="secondary" disabled={!canApply} onClick={apply}>Use Converted Rates</button>
      </div>
    </fieldset>
  );
}

export default function Settings() {
  const [config, setConfig] = useState([]);
  const [type, setType] = useState('press');
  const [edit, setEdit] = useState(null);
  const [draft, setDraft] = useState(empty('press'));
  const [labor, setLabor] = useState(75);

  useEffect(() => {
    const stop = subscribeConfig(setConfig);
    getShopSettings().then(settings => setLabor(settings.laborRatePerHour || 75));
    return stop;
  }, []);

  const presses = useMemo(() => config.filter(option => option.type === 'press'), [config]);
  const shown = config.filter(option => option.type === type);
  const updateDraft = patch => setDraft(current => ({ ...current, ...patch }));

  function reset(nextType = type) {
    setEdit(null);
    setDraft(empty(nextType));
  }

  function switchType(nextType) {
    setType(nextType);
    reset(nextType);
  }

  function start(option) {
    setEdit(option.id);
    setDraft({ ...empty(type), ...option });
  }

  async function submit(event) {
    event.preventDefault();
    await saveConfigOption(edit, { ...draft, type });
    reset();
  }

  return (
    <Layout>
      <div className="page-heading">
        <div><h1>Production Setup</h1><p>These values feed the print estimator. Production rates are stored per square inch.</p></div>
      </div>
      <section className="card">
        <div className="section-heading">
          <h2>Shop Pricing</h2>
          <div className="inline-form">
            <label>Labor rate / hour<input type="number" step="0.01" value={labor} onChange={event => setLabor(event.target.value)} /></label>
            <button onClick={() => saveShopSettings({ laborRatePerHour: Number(labor) })}>Save</button>
          </div>
        </div>
      </section>
      <div className="settings-tabs">
        {CONFIG_TYPES.map(value => (
          <button className={value === type ? 'active secondary' : 'secondary'} key={value} onClick={() => switchType(value)}>
            {CONFIG_LABELS[value]}
          </button>
        ))}
      </div>
      <div className="two-col">
        <section className="card">
          <h2>{CONFIG_LABELS[type]}</h2>
          <table>
            <thead><tr><th>Name</th><th>$/in²</th><th>min/in²</th><th></th></tr></thead>
            <tbody>
              {shown.map(option => (
                <tr key={option.id}>
                  <td>{option.name}<small className="block">{option.description}</small></td>
                  <td>{rateFormat.format(Number(option.costPerSquareInch || 0))}</td>
                  <td>{rateFormat.format(Number(option.timePerSquareInch || 0))}</td>
                  <td className="row-actions">
                    <button className="link-button" onClick={() => start(option)}>Edit</button>
                    <button className="link-button danger-text" onClick={() => confirm('Delete option?') && deleteConfigOption(option.id)}>Delete</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
        <form className="card" onSubmit={submit}>
          <h2>{edit ? 'Edit' : 'Add'} {CONFIG_LABELS[type].replace(/s$/, '')}</h2>
          <label>Name<input required value={draft.name} onChange={event => updateDraft({ name: event.target.value })} /></label>
          <label>Description<textarea value={draft.description} onChange={event => updateDraft({ description: event.target.value })} /></label>
          <div className="form-grid">
            <label>Cost / square inch<input type="number" step="any" value={draft.costPerSquareInch} onChange={event => updateDraft({ costPerSquareInch: event.target.value })} /></label>
            <label>Minutes / square inch<input type="number" step="any" value={draft.timePerSquareInch} onChange={event => updateDraft({ timePerSquareInch: event.target.value })} /></label>
          </div>
          <SquareFootRateConverter onApply={updateDraft} />
          {['printMode', 'printQuality'].includes(type) && (
            <fieldset>
              <legend>Compatible Presses</legend>
              {presses.map(press => (
                <label key={press.id}>
                  <input
                    type="checkbox"
                    checked={(draft.pressIds || []).includes(press.id)}
                    onChange={event => updateDraft({
                      pressIds: event.target.checked
                        ? [...(draft.pressIds || []), press.id]
                        : (draft.pressIds || []).filter(id => id !== press.id),
                    })}
                  />
                  {press.name}
                </label>
              ))}
            </fieldset>
          )}
          <div className="actions">
            <button type="submit">Save</button>
            {edit && <button type="button" className="secondary" onClick={() => reset()}>Cancel</button>}
          </div>
        </form>
      </div>
    </Layout>
  );
}
