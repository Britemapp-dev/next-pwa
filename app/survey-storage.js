import { doc, getDoc, setDoc } from 'firebase/firestore'

export const localKey = 'britemapp-survey-inventory-v1'
const photoKey = (id) => localKey + ':photo:' + id

export function readLocalSurveys() {
  return JSON.parse(localStorage.getItem(localKey) ?? '[]')
}

export function saveLocalSurveys(records) {
  localStorage.setItem(localKey, JSON.stringify(records))
}

export function photoReference(collection, id) {
  return doc(collection, id, 'media', 'photo')
}

export async function readPhoto(collection, id) {
  if (!collection) return localStorage.getItem(photoKey(id))
  const snapshot = await getDoc(photoReference(collection, id))
  return snapshot.data()?.dataUrl ?? null
}

export async function savePhoto(collection, id, dataUrl) {
  if (!collection) {
    if (!readLocalSurveys().some((record) => record.id === id)) throw new Error('This survey was deleted.')
    localStorage.setItem(photoKey(id), dataUrl)
    return
  }
  await setDoc(photoReference(collection, id), { dataUrl })
}

export function removeLocalPhoto(id) {
  localStorage.removeItem(photoKey(id))
}

export async function preparePhoto(file) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    throw new Error('Choose a JPEG, PNG, or WebP photo.')
  }
  if (file.size > 20 * 1024 * 1024) throw new Error('Choose a photo smaller than 20 MB.')

  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.src = url
    await image.decode().catch(() => { throw new Error('This photo could not be opened.') })
    const canvas = document.createElement('canvas')
    const context = canvas.getContext('2d', { alpha: false })
    if (!context) throw new Error('Photo processing is unavailable in this browser.')

    for (const size of [960, 720, 480]) {
      const scale = Math.min(1, size / Math.max(image.naturalWidth, image.naturalHeight))
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale))
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale))
      context.fillStyle = '#fff'
      context.fillRect(0, 0, canvas.width, canvas.height)
      context.drawImage(image, 0, 0, canvas.width, canvas.height)
      const dataUrl = canvas.toDataURL('image/jpeg', 0.8)
      if (dataUrl.length <= 220000 && dataUrl.startsWith('data:image/jpeg;base64,')) return dataUrl
    }
    throw new Error('This photo could not be resized for upload.')
  } finally {
    URL.revokeObjectURL(url)
  }
}
