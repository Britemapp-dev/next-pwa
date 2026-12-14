'use client'

import Link from 'next/link'
import { Suspense, useEffect, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import { doc, getDocFromServer, setDoc, updateDoc, writeBatch } from 'firebase/firestore'
import { surveyCollection } from '../../firebase'
import { useEncoder } from '../../auth-gate'
import { countFields, normalizeRecord } from '../../inventory'
import { photoReference, readLocalSurveys, removeLocalPhoto, saveLocalSurveys } from '../../survey-storage'
import SurveyForm from './survey-form'

export default function Page() {
  return <Suspense fallback={<main className="content">Loading survey…</main>}><SurveyEditor /></Suspense>
}

function SurveyEditor() {
  const id = useSearchParams().get('id')
  const encoder = useEncoder()
  const router = useRouter()
  const [loaded, setLoaded] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    async function load() {
      if (id !== null && (!id || id.includes('/') || id === '.' || id === '..')) throw new Error('Invalid survey ID.')
      const collection = encoder ? surveyCollection(encoder.uid) : null
      const record = id ? (collection
        ? (await getDocFromServer(doc(collection, id))).data()
        : readLocalSurveys().find((entry) => entry.id === id)) : {}
      if (!record) throw new Error('This survey was not found.')
      if (active) setLoaded({ id, collection, record: id ? { ...record, id } : record })
    }
    load().catch((problem) => { if (active) setError(problem.message) })
    return () => { active = false }
  }, [id, encoder?.uid])

  const current = loaded?.id === id ? loaded : null

  async function commit(action) {
    setBusy(true)
    setError('')
    try {
      await action()
      router.replace('/')
    } catch (problem) {
      setError(problem.message)
      setBusy(false)
    }
  }

  function save(event) {
    event.preventDefault()
    if (!current || busy) return
    const fields = new FormData(event.currentTarget)
    let entry
    try {
      entry = normalizeRecord((key) => fields.get(key))
    } catch (problem) {
      setError(problem.message)
      return
    }
    const { collection, record } = current
    if (id) {
      entry.legacySurveyor = record.legacySurveyor
      entry.surveyorUid = record.surveyorUid
      if (countFields.every(([key]) => entry[key] === record[key])) entry.total = record.total
    }
    const key = id ?? crypto.randomUUID()

    commit(async () => {
      if (collection) {
        const reference = doc(collection, key)
        if (id) await updateDoc(reference, entry)
        else await setDoc(reference, { ...entry, encoder })
      } else {
        const records = readLocalSurveys()
        if (id && !records.some((item) => item.id === id)) throw new Error('This survey was deleted.')
        saveLocalSurveys([...records.filter((item) => item.id !== key), { ...entry, id: key }])
      }
    })
  }

  function remove() {
    if (!current || busy || !id || !window.confirm('Delete this survey and its photo?')) return
    commit(async () => {
      const { collection } = current
      if (collection) {
        const batch = writeBatch(collection.firestore)
        batch.delete(doc(collection, id))
        batch.delete(photoReference(collection, id))
        await batch.commit()
      } else {
        saveLocalSurveys(readLocalSurveys().filter((record) => record.id !== id))
        removeLocalPhoto(id)
      }
    })
  }

  return <main className="content editor-content">
    <Link className="button secondary" href="/"><ArrowLeft size={16} /> Back to inventory</Link>
    <div className="page-heading"><div><h1>{id ? 'Edit survey' : 'Add survey'}</h1>
      {id && current && <p className="description">Quadrat {current.record.quadrat} · Clump {current.record.clump}</p>}</div></div>
    {current ? <SurveyForm key={id ?? 'new'} record={current.record} busy={busy} error={error} onSave={save} onRemove={remove} />
      : error ? <p className="error" role="alert">{error}</p> : <p role="status">Loading survey…</p>}
  </main>
}
