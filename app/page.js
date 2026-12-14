'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import {
  Archive, BarChart3, Download, Filter, Grid2X2, Leaf, List, MapPin, Plus, Search, Settings, Sprout, Upload, X,
} from 'lucide-react'
import { doc, onSnapshot, writeBatch } from 'firebase/firestore'
import { firebaseConfigured, surveyCollection } from './firebase'
import { SignOutButton, useEncoder } from './auth-gate'
import { InstallAppButton } from './install-app'
import { readLocalSurveys, saveLocalSurveys } from './survey-storage'
import SurveySummary from './survey-summary'
import {
  countFields, exportInventory, hasTotalMismatch, locationKey,
  locationLabel, readInventory, speciesKey,
} from './inventory'


const numberFormat = new Intl.NumberFormat('en-PH')
const dateFormat = new Intl.DateTimeFormat('en-PH', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Manila' })
const nav = [['Inventory', Archive], ['Overview', BarChart3], ['Field Sites', MapPin], ['Settings', Settings]]

function summarize(records, getKey, getLabel) {
  const groups = new Map()
  for (const record of records) {
    const key = getKey(record)
    const group = groups.get(key) ?? { key, label: getLabel(record), count: 0, total: 0 }
    group.count++
    group.total += record.total ?? 0
    groups.set(key, group)
  }
  return [...groups.values()].sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
}

export default function Dashboard() {
  const encoder = useEncoder()
  const [records, setRecords] = useState([])
  const [collection, setCollection] = useState(null)
  const [connection, setConnection] = useState(firebaseConfigured ? 'Connecting to Firebase' : 'Local workspace')
  const [view, setView] = useState('Inventory')
  const [query, setQuery] = useState('')
  const [species, setSpecies] = useState(null)
  const [site, setSite] = useState(null)
  const [stand, setStand] = useState(null)
  const [filters, setFilters] = useState(false)
  const [grid, setGrid] = useState(false)
  const [metric, setMetric] = useState('count')
  const [editing, setEditing] = useState(null)
  const [pendingImport, setPendingImport] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const search = useRef(null)
  const filePicker = useRef(null)

  useEffect(() => {
    if (!firebaseConfigured) {
      try {
        setRecords(readLocalSurveys())
      } catch {
        setError('Could not load the records saved in this browser.')
      }
      return
    }

    let active = true
    let unsubscribe
    function handleError(problem) {
      if (!active) return
      setCollection(null)
      setConnection('Firebase unavailable')
      setError(problem.message)
    }

    if (!encoder) return
    const reference = surveyCollection(encoder.uid)
    unsubscribe = onSnapshot(reference, { includeMetadataChanges: true }, (snapshot) => {
      setRecords(snapshot.docs.map((entry) => ({ ...entry.data(), id: entry.id })))
      setCollection(snapshot.metadata.fromCache ? null : reference)
      setConnection(snapshot.metadata.fromCache ? 'Waiting for Firebase' : 'Connected to Firebase')
    }, handleError)

    return () => { active = false; unsubscribe() }
  }, [encoder?.uid])

  useEffect(() => {
    function focusSearch(event) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        search.current?.focus()
      }
    }
    window.addEventListener('keydown', focusSearch)
    return () => window.removeEventListener('keydown', focusSearch)
  }, [])

  const allSites = summarize(records, locationKey, locationLabel)
  const allSpecies = summarize(records, speciesKey, (record) => record.species || 'Unidentified species')
  const allStands = [...new Set(records.map((record) => record.standClass).filter(Boolean))].sort()
  const text = query.trim().toLowerCase()
  const scoped = records.filter((record) =>
    (site === null || locationKey(record) === site) && (stand === null || record.standClass === stand)
    && [record.quadrat, record.clump, record.localName, record.species, locationLabel(record)]
      .some((value) => value.toLowerCase().includes(text)))
  const visible = scoped.filter((record) => species === null || speciesKey(record) === species)
    .sort((a, b) => (b.surveyedAt ?? 0) - (a.surveyedAt ?? 0) || a.clump.localeCompare(b.clump, undefined, { numeric: true }))
  const speciesGroups = summarize(scoped, speciesKey, (record) => record.species || 'Unidentified species')
  const totals = countFields.map(([key, , label]) => ({
    key, label, value: visible.reduce((sum, record) => sum + (record[key] ?? 0), 0),
  }))
  const canEdit = !firebaseConfigured || Boolean(collection)
  const filtered = Boolean(text || site !== null || species !== null || stand !== null)
  const mismatches = visible.filter(hasTotalMismatch).length

  function saveLocal(next) {
    saveLocalSurveys(next)
    setRecords(next)
  }

  async function commit(action, success) {
    setBusy(true)
    setError('')
    setMessage('')
    try {
      await action()
      setEditing(null)
      setPendingImport(null)
      setMessage(success)
    } catch (problem) {
      setError(problem.message)
    } finally {
      setBusy(false)
    }
  }

  async function prepareImport(event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file || !canEdit) return
    setBusy(true)
    setError('')
    setMessage('')
    try {
      if (file.size > 4 * 1024 * 1024) throw new Error('Choose a CSV smaller than 4 MB.')
      const result = readInventory(await file.text(), records)
      setPendingImport({ ...result, name: file.name })
    } catch (problem) {
      setError(problem.message)
    } finally {
      setBusy(false)
    }
  }

  function applyImport() {
    if (!canEdit || busy || !pendingImport.records.length) return
    const entries = pendingImport.records.map((record) => ({ ...record, id: crypto.randomUUID() }))
    commit(async () => {
      if (!collection) return saveLocal([...records, ...entries])
      const batch = writeBatch(collection.firestore)
      for (const { id, ...record } of entries) batch.set(doc(collection, id), { ...record, encoder })
      await batch.commit()
    }, 'Imported ' + entries.length + ' survey records.')
  }

  function resetFilters() {
    setQuery(''); setSpecies(null); setSite(null); setStand(null)
  }

  function openRecord(record) {
    setError('')
    setEditing(record)
  }

  const activeLabel = [
    species !== null && allSpecies.find((group) => group.key === species)?.label,
    site !== null && allSites.find((group) => group.key === site)?.label,
    stand, text && 'Search: ' + query,
  ].filter(Boolean).join(' · ')

  return <div className="shell">
    <aside className="sidebar">
      <button className="brand" onClick={() => { resetFilters(); setView('Inventory') }} aria-label="Britemapp inventory">
        <span className="brand-icon"><Sprout size={25} /></span>
        <span><strong>Britemapp</strong><small>Bamboo research</small></span>
      </button>
      <nav aria-label="Dashboard">
        {nav.map(([label, Icon]) => <button key={label} aria-current={view === label ? 'page' : undefined} onClick={() => setView(label)}>
          <Icon size={20} /><span>{label}</span>
        </button>)}
        <InstallAppButton />
      </nav>
      <div className="sidebar-bottom"><div className="workspace-status"><span className="status-dot" />{connection}</div></div>
    </aside>

    <div className="min-w-0">
      <header className="toolbar">
        <label className="search"><Search size={17} />
          <input ref={search} aria-label="Search surveys" placeholder="Search clump, species, or location…" value={query}
            onChange={(event) => { setQuery(event.target.value); setView('Inventory') }} /><kbd>⌘ K</kbd>
        </label>
        <div className="toolbar-actions">
          <span className="sync-pill"><span className="status-dot" />{busy ? 'Working…' : connection}</span>
          <input ref={filePicker} className="hidden" type="file" accept=".csv,text/csv" onChange={prepareImport} />
          <button className="button secondary" disabled={!canEdit || busy} onClick={() => filePicker.current.click()}><Upload size={16} /> Import CSV</button>
          {canEdit && !busy && <Link className="button primary" href="/surveys/edit"><Plus size={18} /> Add survey</Link>}
          {!busy && !editing && !pendingImport && <SignOutButton />}
        </div>
      </header>
      <main className="content">
        <div className="page-heading">
          <div>
            {view === 'Inventory' && <p className="eyebrow">Field surveys</p>}
            <h1>{view === 'Inventory' ? 'Bamboo inventory' : view}</h1>
            {view === 'Inventory' && <p className="description">Review clump measurements and culm counts across field sites.</p>}
          </div>
          {['Inventory', 'Overview'].includes(view) && <button className="button secondary" disabled={!visible.length}
            onClick={() => exportInventory(visible)}><Download size={17} /> Export inventory</button>}
        </div>
        {error && !editing && !pendingImport && <p className="error" role="alert">{error}</p>}
        {message && <p className="success-message" role="status">{message}</p>}
        {filtered && view !== 'Settings' && <div className="active-filters">
          <span>{activeLabel}</span><button className="text-button" onClick={resetFilters}>Clear filters</button>
        </div>}

        {['Inventory', 'Overview'].includes(view) && <>
          <div className="stats">
            <Stat label="Survey records" value={visible.length} detail={filtered ? 'Matching the current filters' : 'Across all surveyed clumps'} icon={Archive} />
            <Stat label="Identified species" value={new Set(visible.map(speciesKey).filter(Boolean)).size} detail="Distinct scientific names" icon={Leaf} />
            <Stat label="Reported culms" value={visible.reduce((sum, record) => sum + (record.total ?? 0), 0)} detail="Excludes shoots" icon={Sprout} />
            <Stat label="Field sites" value={new Set(visible.filter((record) => locationKey(record) !== '|||').map(locationKey)).size} detail="Distinct recorded locations" icon={MapPin} />
          </div>
          <div className="charts">
            <section className="panel chart-panel" aria-labelledby="species-chart">
              <div className="chart-heading"><h2 id="species-chart">Species breakdown</h2>
                <select aria-label="Species chart measure" value={metric} onChange={(event) => setMetric(event.target.value)}>
                  <option value="count">Survey records</option><option value="total">Reported culms</option>
                </select>
              </div>
              {speciesGroups.length ? <div className="bar-list">
                {[...speciesGroups].sort((a, b) => b[metric] - a[metric]).map((item) => <button key={item.key} className="chart-bar"
                  aria-pressed={species === item.key} onClick={() => { setSpecies(species === item.key ? null : item.key); setView('Inventory') }}>
                  <span>{item.label}</span><strong>{numberFormat.format(item[metric])}</strong>
                  <span className="bar-track"><span style={{ width: item[metric] / Math.max(1, ...speciesGroups.map((group) => group[metric])) * 100 + '%' }} /></span>
                </button>)}
              </div> : <p className="description">No species records to show.</p>}
            </section>
            <section className="panel chart-panel" aria-labelledby="culm-chart">
              <div className="chart-heading"><h2 id="culm-chart">Culm composition</h2></div>
              {visible.length ? <>
                <div className="composition-bar" aria-hidden="true">
                  {totals.filter((row) => row.value > 0).map((row) =>
                    <span key={row.key} data-series={row.key} style={{ flexGrow: row.value }} />)}
                </div>
                <dl className="composition-legend">
                  {totals.map(({ key, label, value }) => <div key={key}><dt><span data-series={key} />{label}</dt><dd>{numberFormat.format(value)}</dd></div>)}
                </dl>
                {mismatches > 0 && <p className="chart-note">{mismatches} reported {mismatches === 1 ? 'total differs' : 'totals differ'} from its recorded breakdown.</p>}
              </> : <p className="description">No culm measurements to show.</p>}
            </section>
          </div>
        </>}

        {view === 'Inventory' && <section className="panel">
          <div className="panel-toolbar">
            <h2>Survey records <span>{visible.length}</span></h2>
            <div className="record-actions">
              <button className="button secondary compact" aria-expanded={filters} onClick={() => setFilters(!filters)}><Filter size={16} /> Filters</button>
              <div className="view-toggle" aria-label="Record layout">
                <button aria-label="List view" aria-pressed={!grid} onClick={() => setGrid(false)}><List size={19} /></button>
                <button aria-label="Grid view" aria-pressed={grid} onClick={() => setGrid(true)}><Grid2X2 size={18} /></button>
              </div>
            </div>
          </div>
          {filters && <div className="filter-row">
            <label>Species <select value={species ?? '*'} onChange={(event) => setSpecies(event.target.value === '*' ? null : event.target.value)}>
              <option value="*">All species</option>{allSpecies.map(({ key, label }) => <option key={key} value={key}>{label}</option>)}
            </select></label>
            <label>Field site <select value={site ?? '*'} onChange={(event) => setSite(event.target.value === '*' ? null : event.target.value)}>
              <option value="*">All sites</option>{allSites.map(({ key, label }) => <option key={key} value={key}>{label}</option>)}
            </select></label>
            <label>Stand class <select value={stand ?? ''} onChange={(event) => setStand(event.target.value || null)}>
              <option value="">All stand classes</option>{allStands.map((label) => <option key={label}>{label}</option>)}
            </select></label>
          </div>}
          {!visible.length ? <div className="empty">
            <p>{records.length ? 'No survey records match the current filters.' : 'Add a survey or import your inventory CSV to get started.'}</p>
            {filtered && <button className="text-button" onClick={resetFilters}>Clear filters</button>}
          </div> : grid ? <div className="record-grid">
            {visible.map((record) => <article key={record.id}>
              <RecordName record={record} open={openRecord} /><span className="site"><MapPin size={16} />{locationLabel(record)}</span>
              <span>{record.total ?? '—'} culms · {record.standClass || 'Stand class unrecorded'}</span>
            </article>)}
          </div> : <div className="overflow-x-auto">
            <table>
              <thead><tr>{['Bamboo clump', 'Location', 'Culms', 'Stand class', 'Surveyed (PHT)'].map((label) => <th key={label} scope="col">{label}</th>)}</tr></thead>
              <tbody>{visible.map((record) => <tr key={record.id}>
                <td><RecordName record={record} open={openRecord} /></td>
                <td><span className="site"><MapPin size={16} />{locationLabel(record)}</span></td>
                <td className="culm-count">{record.total ?? '—'}{hasTotalMismatch(record) && <span className="total-note">Check total</span>}</td>
                <td>{record.standClass || '—'}</td>
                <td className="whitespace-nowrap">{record.surveyedAt == null ? '—' : dateFormat.format(record.surveyedAt)}</td>
              </tr>)}</tbody>
            </table>
          </div>}
        </section>}

        {view === 'Field Sites' && <section className="panel summary"><h2>Recorded locations</h2>
          {allSites.length ? allSites.map((item) => <button key={item.key} onClick={() => { resetFilters(); setSite(item.key); setView('Inventory') }}>
            <span className="site"><MapPin size={18} />{item.label}</span><span>{item.count} records</span>
          </button>) : <p>No locations recorded yet.</p>}
        </section>}
        {view === 'Settings' && <section className="panel summary"><h2>Data storage</h2>
          <p>{firebaseConfigured ? connection : 'Records are stored in this browser. Configure Firebase in .env.local to use Firestore.'}</p>
          <p>Google sign-in identifies the encoder for new surveys and imports. Surveyor information is recorded separately.</p>
        </section>}
      </main>
    </div>

    {editing && <SurveySummary record={records.find((record) => record.id === editing.id) ?? editing}
      collection={collection} canEdit={canEdit} close={() => setEditing(null)} />}
    {pendingImport && <Modal title="Review CSV import" busy={busy} close={() => { setPendingImport(null); setError('') }}>
      <p className="import-file">{pendingImport.name}</p>
      <p>{pendingImport.records.length} new records · {pendingImport.duplicates} exact duplicates skipped</p>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="dialog-actions"><button className="button primary" disabled={busy || !canEdit || !pendingImport.records.length} onClick={applyImport}>
        {busy ? 'Importing…' : 'Import records'}
      </button></div>
    </Modal>}
  </div>
}

function Stat({ label, value, detail, icon: Icon }) {
  return <article className="stat"><div><h2>{label}</h2><span><Icon size={21} /></span></div>
    <strong>{numberFormat.format(value)}</strong><p>{detail}</p></article>
}

function RecordName({ record, open }) {
  return <button className="specimen" onClick={() => open(record)}>
    <span className="specimen-icon"><Sprout size={24} /></span>
    <span><strong>{record.localName || record.species || 'Unidentified clump'}</strong>
      {record.species && <i>{record.species}</i>}<small>Quadrat {record.quadrat} · Clump {record.clump}</small></span>
  </button>
}

function Modal({ title, busy, close, children }) {
  const dialog = useRef(null)
  useEffect(() => { dialog.current.showModal() }, [])
  return <dialog ref={dialog} aria-labelledby="modal-title"
    onCancel={(event) => { event.preventDefault(); if (!busy) close() }}>
    <div className="dialog-heading"><h2 id="modal-title">{title}</h2>
      <button type="button" className="icon-button" aria-label="Close" disabled={busy} onClick={close}><X size={19} /></button>
    </div>
    {children}
  </dialog>
}

