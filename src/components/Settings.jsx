import React, { useEffect, useMemo, useState } from 'react';
import Layout from './Layout';
import { CONFIG_LABELS, CONFIG_TYPES, SQUARE_INCHES_PER_SQUARE_FOOT } from '../lib/constants';
import { deleteConfigOption, getShopSettings, saveConfigOption, saveShopSettings, subscribeConfig } from '../lib/data';
import { materialArea, ratesPerSquareInch } from '../lib/productionRates';

const empty = type => ({ type, name: '', description: '', costPerSquareInch: 0, timePerSquareInch: 0, pressIds: [] });
const rateFormat = new Intl.NumberFormat('en-US', { maximumSignificantDigits: 10 });

function converterDefaults(basis) {
  return {
    basis, length: '', lengthUnit: basis === 'Roll' ? 'ft' : 'in',
    width: '', widthUnit: 'in', cost: '', minutes: '',
  };
}

function DimensionField({ label, name, values, onChange }) {
  const unit = name + 'Unit';
  return (
    <div className="rate-dimension">
      <label>{label}
        <input type="number" name={name} min="0" step="any" value={values[name]} onChange={onChange} />
      </label>
      <select aria-label={label + ' unit'} name={unit} value={values[unit]} onChange={onChange}>
        <option value="in">in</option>
        <option value="ft">ft</option>
      </select>
    </div>
  );
}

function RateConverter({ isMaterial, onApply }) {
  const [values, setValues] = useState(() => converterDefaults('Square foot'));
  const { basis, length, width, cost, minutes } = values;
  const bySize = basis !== 'Square foot';
  const area = bySize ? materialArea(values) : SQUARE_INCHES_PER_SQUARE_FOOT;
  const invalidSize = bySize && length !== '' && width !== '' && !area;
  const rates = ratesPerSquareInch(area, cost, minutes);

  function change(event) {
    const { name, value } = event.target;
    setValues(current => ({ ...current, [name]: value }));
  }

  function applyOnEnter(event) {
    if (event.key !== 'Enter' || event.target.type !== 'number') return;
    event.preventDefault();
    if (rates) onApply(rates);
  }

  return (
    <fieldset className="rate-converter" onKeyDown={applyOnEnter}>
      <legend>{isMaterial ? 'Rate Converter' : 'Square Foot Rate Converter'}</legend>
      {isMaterial && (
        <div className="rate-basis">
          {['Square foot', 'Roll', 'Sheet'].map(option => (
            <label key={option}>
              <input type="radio" name="rateBasis" checked={basis === option}
                onChange={() => setValues(converterDefaults(option))} />
              {option}
            </label>
          ))}
        </div>
      )}
      {bySize && (
        <>
          <div className="form-grid">
            <DimensionField label="Length" name="length" values={values} onChange={change} />
            <DimensionField label="Width" name="width" values={values} onChange={change} />
          </div>
          <output className="block rate-area">
            {invalidSize ? 'Enter a positive length and width.' : `${basis} area: ${area ? rateFormat.format(area) : '—'} in²`}
          </output>
        </>
      )}
      <div className="form-grid">
        <div>
          <label>{bySize ? basis + ' price ($)' : 'Cost / square foot'}
            <input type="number" name="cost" min="0" step="any" value={cost} onChange={change} />
          </label>
          <output className="block">{rates?.costPerSquareInch == null ? '—' : rateFormat.format(rates.costPerSquareInch)} $/in²</output>
        </div>
        <div>
          <label>{bySize ? 'Minutes per ' + basis.toLowerCase() : 'Minutes / square foot'}
            <input type="number" name="minutes" min="0" step="any" value={minutes} onChange={change} />
          </label>
          <output className="block">{rates?.timePerSquareInch == null ? '—' : rateFormat.format(rates.timePerSquareInch)} min/in²</output>
        </div>
      </div>
      <div className="actions">
        <button type="button" className="secondary" disabled={!rates} onClick={() => onApply(rates)}>Use Converted Rates</button>
      </div>
    </fieldset>
  );
}

export default function Settings() {
  const [config, setConfig] = useState([]);
  const [type, setType] = useState('press');
  const [edit, setEdit] = useState(null);
  const [newOptionKey, setNewOptionKey] = useState(0);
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
    setNewOptionKey(key => key + 1);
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
          <RateConverter
            key={edit ?? newOptionKey}
            isMaterial={type === 'substrate' || type === 'laminate'}
            onApply={updateDraft}
          />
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
