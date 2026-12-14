import Papa from 'papaparse'

export const countFields = [
  ['young', 'number of young culm', 'Young'],
  ['matured', 'number of matured culm', 'Matured'],
  ['decayed', 'number of decayed culm', 'Decayed'],
  ['cut', 'number of culm cut (1.3m or lower)', 'Cut (≤1.3 m)'],
]

export const sections = [
  ['Clump identification', [
    ['quadrat', 'quadrat number', 'Quadrat number'],
    ['clump', 'clump number', 'Clump number'],
    ['species', 'species', 'Scientific name'],
    ['localName', 'local name', 'Local name'],
    ['standClass', 'standClass', 'Stand class'],
    ['surveyedAt', 'date and time', 'Survey date and time (PHT)', 'datetime-local'],
  ]],
  ['Location and position', [
    ['region', 'region', 'Region'], ['province', 'province', 'Province'],
    ['municipality', 'municipality', 'Municipality'], ['barangay', 'barangay/sitio', 'Barangay / sitio'],
    ['azimuth', 'azimuth', 'Azimuth', 'angle'], ['distance', 'distance from the center', 'Distance from center', 'positive'],
    ['latitude', 'latitude', 'Latitude', 'latitude'], ['longitude', 'longitude', 'Longitude', 'longitude'],
    ['elevation', 'elevation', 'Elevation', 'number'],
  ]],
  ['Bamboo measurements', [
    ['clumpDiameter', 'clump diameter', 'Clump diameter', 'positive'],
    ['shoots', 'number of shoots', 'Shoots', 'count'],
    ...countFields.map(([key, header, label]) => [key, header, label, 'count']),
    ['total', 'total culm', 'Total culms', 'totalCount'],
    ['harvestDiameter', 'average culm diameter (harvestable)', 'Average harvestable culm diameter', 'positive'],
    ['culmLength', 'average culm length', 'Average culm length', 'positive'],
  ]],
  ['Land ownership', [
    ['owner', 'owner', 'Owner'], ['ownershipType', 'ownershipType', 'Ownership type'],
  ]],
]

const fields = sections.flatMap(([, entries]) => entries)
const byKey = Object.fromEntries(fields.map((field) => [field[0], field]))
const csvKeys = [
  'quadrat','clump','species','localName','azimuth','distance','latitude','longitude','elevation',
  'clumpDiameter','shoots','young','matured','decayed','cut','total','harvestDiameter','culmLength',
  'region','province','municipality','barangay','owner','ownershipType','surveyor','surveyedAt','standClass',
]
const headerFor = (key) => byKey[key]?.[1] ?? key

export const limits = {
  totalCount: { min: 0, max: 4000000, step: 1 },
  count: { min: 0, max: 1000000, step: 1 },
  positive: { min: 0, step: 'any' },
  angle: { min: 0, max: 360, step: 'any' },
  latitude: { min: -90, max: 90, step: 'any' },
  longitude: { min: -180, max: 180, step: 'any' },
  number: { step: 'any' },
}

export function culmTotal(record) {
  return countFields.every(([key]) => record[key] != null)
    ? countFields.reduce((sum, [key]) => sum + Number(record[key]), 0)
    : null
}

export function hasTotalMismatch(record) {
  const calculated = culmTotal(record)
  return calculated != null && record.total != null && record.total !== calculated
}

export function surveyDateInput(timestamp) {
  return timestamp == null ? '' : new Date(timestamp + 8 * 3600000).toISOString().slice(0, 19)
}

function parseSurveyDate(value) {
  const legacy = value.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4}),\s*(\d{1,2}):(\d{2}):(\d{2})\s*(AM|PM)$/i)
  const pad = (number) => String(number).padStart(2, '0')
  if (legacy) {
    const [, month, day, year, hour, minute, second, meridiem] = legacy
    if (+hour < 1 || +hour > 12) return NaN
    const localHour = +hour % 12 + (meridiem.toUpperCase() === 'PM' ? 12 : 0)
    value = year + '-' + pad(month) + '-' + pad(day) + 'T' + pad(localHour) + ':' + minute + ':' + second
  }
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(value)) return NaN
  const timestamp = Date.parse(value + '+08:00')
  if (!Number.isFinite(timestamp) || !surveyDateInput(timestamp).startsWith(value)) return NaN
  return timestamp
}

export function normalizeRecord(get, imported = false) {
  const record = {}
  for (const [key, , label, type] of fields) {
    const value = String(get(key) ?? '').trim()
    if (!value && ['quadrat', 'clump'].includes(key)) throw new Error(label + ' is required.')
    if (!type) {
      if (value.length > 250) throw new Error(label + ' must be 250 characters or fewer.')
      record[key] = value
      continue
    }
    if (!value) {
      record[key] = null
      continue
    }
    if (type === 'datetime-local') {
      record[key] = parseSurveyDate(value)
      if (!Number.isFinite(record[key])) throw new Error('Enter a valid survey date and time.')
      continue
    }
    const number = Number(value)
    const { min = -Infinity, max = Infinity } = limits[type]
    if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(value)
      || !Number.isFinite(number) || number < min || number > max || (['count', 'totalCount'].includes(type) && !Number.isInteger(number))) {
      throw new Error(label + ' has an invalid number.')
    }
    record[key] = number
  }
  record.total = imported && record.total != null ? record.total : culmTotal(record)
  record.legacySurveyor = imported ? String(get('surveyor') ?? '').trim() : ''
  if (record.legacySurveyor.length > 250) throw new Error('Surveyor must be 250 characters or fewer.')
  record.surveyorUid = null
  return record
}

export function recordKey(record) {
  return JSON.stringify([...fields.map(([key]) => record[key]), record.legacySurveyor])
}

export function readInventory(csv, existing) {
  const { data, errors, meta } = Papa.parse(csv, { header: true, skipEmptyLines: 'greedy', transformHeader: (header) => header.trim().toLowerCase() })
  if (errors.length) throw new Error('CSV could not be read. ' + errors[0].message)
  const missing = csvKeys.map(headerFor).filter((header) => !meta.fields?.includes(header.toLowerCase()))
  if (missing.length) throw new Error('Missing CSV columns: ' + missing.join(', '))
  if (meta.renamedHeaders) throw new Error('CSV headers must be unique.')
  const seen = new Set(existing.map(recordKey))
  const records = []
  let duplicates = 0
  data.forEach((row, index) => {
    let record
    try {
      record = normalizeRecord((key) => row[headerFor(key).toLowerCase()], true)
    } catch (error) {
      throw new Error('Record ' + (index + 1) + ': ' + error.message)
    }
    const key = recordKey(record)
    if (seen.has(key)) {
      duplicates++
      return
    }
    seen.add(key)
    records.push(record)
  })
  if (records.length > 450) throw new Error('Import up to 450 new records at a time.')
  return { records, duplicates }
}

export function exportInventory(records) {
  const csv = Papa.unparse({
    fields: csvKeys.map(headerFor),
    data: records.map((record) => csvKeys.map((key) => {
      if (key === 'surveyor') return record.legacySurveyor ?? ''
      if (key === 'surveyedAt') return surveyDateInput(record.surveyedAt)
      return record[key]
    })),
  }, { escapeFormulae: true })
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = 'britemapp-inventory.csv'
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export const locationKey = (record) => [record.region, record.province, record.municipality, record.barangay].join('|')
export const locationLabel = (record) => [record.barangay, record.municipality, record.province, record.region].filter(Boolean).join(', ') || 'Location unrecorded'
export const speciesKey = (record) => record.species ? record.species.toLowerCase() : ''
