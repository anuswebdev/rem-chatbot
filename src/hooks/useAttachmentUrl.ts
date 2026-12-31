import { useEffect, useState } from 'react'
import { getAttachmentUrl } from '../lib/files'

export function useAttachmentUrl(id: string): string | null {
  const [url, setUrl] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    void getAttachmentUrl(id).then((value) => {
      if (alive) setUrl(value)
    })
    return () => {
      alive = false
    }
  }, [id])

  return url
}
