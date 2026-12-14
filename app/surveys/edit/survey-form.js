'use client'

import { useState } from 'react'
import { countFields, culmTotal, limits, sections, surveyDateInput } from '../../inventory'

export default function SurveyForm({ record, busy, error, onSave, onRemove }) {
  const [counts, setCounts] = useState(Object.fromEntries(countFields.map(([key]) => [key, record[key] ?? null])))
  const calculated = culmTotal(counts)
  const countsChanged = countFields.some(([key]) => counts[key] !== (record[key] ?? null))
  const displayedTotal = record.id && !countsChanged ? record.total : calculated
  return <form className="panel survey-editor" onSubmit={onSave}>
      <fieldset disabled={busy}>
        {sections.map(([heading, fields]) => <section className="form-section" key={heading}>
          <h3>{heading}</h3>
          <div className="form-fields">
            {fields.map(([key, , label, type]) => <label key={key}>{label}
              {key === 'total' ? <output className="calculated">{displayedTotal ?? '—'}</output> : <input
                name={key} type={type === 'datetime-local' ? type : type ? 'number' : 'text'}
                required={key === 'quadrat' || key === 'clump'} maxLength={type ? undefined : 250}
                step={type === 'datetime-local' ? 1 : undefined} {...limits[type]}
                defaultValue={key === 'surveyedAt' ? surveyDateInput(record.id ? record[key] : Date.now()) : record[key] ?? ''}
                onChange={key in counts ? (event) => {
                  const value = event.target.value === '' ? null : event.target.valueAsNumber
                  setCounts((previous) => ({ ...previous, [key]: value }))
                } : undefined} />}
            </label>)}
          </div>
          {heading === 'Bamboo measurements' && <p className="chart-note">Total culms sum young, matured, decayed, and cut culms once all four counts are entered. Shoots are tracked separately.</p>}
        </section>)}
        <section className="form-section">
          <h3>Surveyor</h3><p className="description">{record.legacySurveyor ? 'Imported surveyor: ' + record.legacySurveyor : 'Surveyor assignment pending.'}</p>
          {record.encoder && <p className="description">Encoder: {record.encoder.email || record.encoder.uid}</p>}
        </section>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="dialog-actions">
          {record.id && <button type="button" className="button danger" onClick={onRemove}>Delete</button>}
          <button className="button primary" type="submit">{busy ? 'Saving…' : 'Save survey'}</button>
        </div>
      </fieldset>
    </form>
}
