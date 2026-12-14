'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { Camera, MapPin, Pencil, Sprout, X } from 'lucide-react'
import { countFields, hasTotalMismatch, locationLabel } from './inventory'
import { firebaseConfigured } from './firebase'
import { preparePhoto, readPhoto, savePhoto } from './survey-storage'

const dateFormat = new Intl.DateTimeFormat('en-PH', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Manila',
})

export default function SurveySummary({ record, collection, canEdit, close }) {
  const dialog = useRef(null)
  const picker = useRef(null)
  const [photo, setPhoto] = useState(null)
  const [loaded, setLoaded] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  useEffect(() => { dialog.current.showModal() }, [])
  useEffect(() => {
    if (firebaseConfigured && !collection) return
    let active = true
    readPhoto(collection, record.id).then((value) => {
      if (!active) return
      setPhoto(value)
      setLoaded(true)
    }).catch((problem) => {
      if (active) setError('Could not load photo. ' + problem.message)
    })
    return () => { active = false }
  }, [collection, record.id])

  async function selectPhoto(event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file || !canEdit || saving || !loaded) return
    setSaving(true)
    setError('')
    setMessage('')
    try {
      const image = await preparePhoto(file)
      await savePhoto(collection, record.id, image)
      setPhoto(image)
      setMessage(photo ? 'Photo replaced.' : 'Photo uploaded.')
    } catch (problem) {
      setError(problem.message)
    } finally {
      setSaving(false)
    }
  }

  const name = record.localName || record.species || 'Unidentified clump'
  return <dialog ref={dialog} className="survey-receipt" aria-labelledby="survey-receipt-title"
    onCancel={(event) => { event.preventDefault(); if (!saving) close() }}>
    <div className="receipt-banner">
      {photo ? <img src={photo} alt={'Field photo of ' + name} />
        : <div className="receipt-placeholder"><Sprout size={27} aria-hidden="true" /><span>{loaded ? 'No photo yet' : 'Photo unavailable'}</span></div>}
      <button className="icon-button receipt-close" aria-label="Close" disabled={saving} onClick={close}><X size={19} /></button>
      <input className="hidden" ref={picker} type="file" accept="image/jpeg,image/png,image/webp" onChange={selectPhoto} />
      {loaded && <button className="button secondary receipt-upload" disabled={!canEdit || saving} onClick={() => picker.current.click()}>
        <Camera size={17} />{saving ? 'Saving photo…' : photo ? 'Replace photo' : 'Upload photo'}
      </button>}
    </div>
    <div className="receipt-body">
      {error && <p className="error" role="alert">{error}</p>}
      {message && <p className="success-message" role="status">{message}</p>}
      <header>
        <p className="eyebrow">Quadrat {record.quadrat} · Clump {record.clump}</p>
        <h2 id="survey-receipt-title">{name}</h2>
        {record.species && record.localName && <p className="receipt-species">{record.species}</p>}
        <p className="site"><MapPin size={16} />{locationLabel(record)}</p>
      </header>
      <dl className="receipt-lines">
        <div><dt>Surveyed (PHT)</dt><dd>{record.surveyedAt == null ? '—' : dateFormat.format(record.surveyedAt)}</dd></div>
        <div><dt>Stand class</dt><dd>{record.standClass || '—'}</dd></div>
        {record.legacySurveyor && <div><dt>Surveyor (imported)</dt><dd>{record.legacySurveyor}</dd></div>}
        <div><dt>Encoder</dt><dd>{record.encoder?.email || record.encoder?.uid || 'Unrecorded'}</dd></div>
      </dl>
      <dl className="receipt-counts">
        {countFields.map(([key, , label]) => <div key={key}><dt>{label}</dt><dd>{record[key] ?? '—'}</dd></div>)}
        <div><dt>Shoots</dt><dd>{record.shoots ?? '—'}</dd></div>
      </dl>
      <div className="receipt-total"><span>Reported total culms</span><strong>{record.total ?? '—'}</strong></div>
      {hasTotalMismatch(record) && <p className="chart-note">The reported total differs from the recorded culm breakdown.</p>}
      <footer className="receipt-footer">
        {canEdit && !saving && <Link className="button primary" href={'/surveys/edit?id=' + encodeURIComponent(record.id)}>
          <Pencil size={16} /> Edit survey
        </Link>}
      </footer>
    </div>
  </dialog>
}
