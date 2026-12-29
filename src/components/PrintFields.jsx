import React, { useState } from 'react';
import { PROOF_TYPES } from '../lib/constants';

const choices = [
  ['press', 'Press'], ['printMode', 'Print Mode'], ['printQuality', 'Print Quality'],
  ['cutter', 'Cutter'], ['substrate', 'Substrate'], ['laminate', 'Laminate'],
];

export function PrintDimensions({ value, setValue, required = false }) {
  const dimensions = [
    ['width', 'Width (in)', 0.001],
    ['height', 'Height (in)', 0.001],
    ['bleed', 'Bleed (in/side)', 0],
    ['quantity', 'Quantity', 1],
  ];
  function change(field, input) {
    setValue(current => ({
      ...current, [field]: input,
      ...(field === 'quantity' && { totalCost: Number(current.costPer || 0) * Number(input || 0) }),
    }));
  }

  return <>
    {dimensions.map(([field, label, minimum]) => (
      <label key={field}>{label}
        <input type="number" value={value[field] ?? ''} required={required && field !== 'bleed'}
          min={field === 'quantity' || required ? minimum : undefined}
          step={field === 'quantity' ? 1 : 0.001} onChange={event => change(field, event.target.value)} />
      </label>
    ))}
  </>;
}

export function PrintOptions({ value, setValue, config }) {
  function change(type, id) {
    setValue(current => ({
      ...current, [type + 'Id']: id,
      ...(type === 'press' && { printModeId: '', printQualityId: '' }),
    }));
  }

  return <>
    {choices.map(([type, label]) => {
      const options = config.filter(option => option.type === type && (
        !['printMode', 'printQuality'].includes(type) || !value.pressId ||
        !option.pressIds?.length || option.pressIds.includes(value.pressId)
      ));
      return <label key={type}>{label}
        <select value={value[type + 'Id'] || ''} onChange={event => change(type, event.target.value)}>
          <option value="">None</option>
          {options.map(option => <option key={option.id} value={option.id}>{option.name}</option>)}
        </select>
      </label>;
    })}
  </>;
}

export function ProofSelect({ value, setValue }) {
  return <label>Proof
    <select value={value.proof} onChange={event => setValue({ ...value, proof: event.target.value })}>
      {PROOF_TYPES.map(proof => <option key={proof}>{proof}</option>)}
    </select>
  </label>;
}

export function FinishingTags({ value, setValue, config }) {
  const [customText, setCustomText] = useState(() => (value.customFinishingTags || []).join(', '));
  const tags = value.finishingTagIds || [];

  function changeCustom(text) {
    setCustomText(text);
    setValue({ ...value, customFinishingTags: text.split(',').map(tag => tag.trim()).filter(Boolean) });
  }

  return <fieldset>
    <legend>Finishing Tags</legend>
    <div className="tag-checks">
      {config.filter(option => option.type === 'finishingTag').map(tag => (
        <label key={tag.id}>
          <input type="checkbox" checked={tags.includes(tag.id)} onChange={event => setValue({
            ...value, finishingTagIds: event.target.checked ? [...tags, tag.id] : tags.filter(id => id !== tag.id),
          })} />
          {tag.name}
        </label>
      ))}
    </div>
    <label>Custom tags (comma separated)
      <input value={customText} onChange={event => changeCustom(event.target.value)} />
    </label>
  </fieldset>;
}
