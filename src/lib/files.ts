import { uid } from './format'
import type { AttachmentMeta } from '../types'

// Old name, kept so files already shared in chats still open.
const DB_NAME = 'lumen-chat-files'
const STORE = 'files'
const MAX_BYTES = 2 * 1024 * 1024
const urlCache = new Map<string, string>()

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1)
    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE)
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

export function formatBytes(size: number): string {
  if (size < 1024) return `${size} B`
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`
  return `${(size / (1024 * 1024)).toFixed(1)} MB`
}

export function validateFile(file: File): string | null {
  if (file.size > MAX_BYTES) return `${file.name} is larger than 2 MB.`
  return null
}

export async function saveAttachment(file: File): Promise<AttachmentMeta> {
  const error = validateFile(file)
  if (error) throw new Error(error)
  const id = uid('f')
  const db = await openDb()
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite')
    tx.objectStore(STORE).put(file, id)
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
  })
  return {
    id,
    name: file.name,
    mime: file.type || 'application/octet-stream',
    size: file.size,
    kind: file.type.startsWith('image/') ? 'image' : file.type.startsWith('audio/') ? 'audio' : 'file',
  }
}

export async function getAttachmentBlob(id: string): Promise<Blob | null> {
  const db = await openDb()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readonly')
    const request = tx.objectStore(STORE).get(id)
    request.onsuccess = () => resolve((request.result as Blob | undefined) ?? null)
    request.onerror = () => reject(request.error)
  })
}

export async function getAttachmentUrl(id: string): Promise<string | null> {
  const cached = urlCache.get(id)
  if (cached) return cached
  const blob = await getAttachmentBlob(id)
  if (!blob) return null
  const url = URL.createObjectURL(blob)
  urlCache.set(id, url)
  return url
}

export async function downloadAttachment(meta: AttachmentMeta) {
  const url = await getAttachmentUrl(meta.id)
  if (!url) return
  const link = document.createElement('a')
  link.href = url
  link.download = meta.name
  link.click()
}
