import { useEffect, useRef, useState } from 'react'

const MAX_SECONDS = 60

export function useRecorder(onDone: (file: File) => void) {
  const [recording, setRecording] = useState(false)
  const [seconds, setSeconds] = useState(0)
  const [failed, setFailed] = useState(false)
  const recorder = useRef<MediaRecorder | null>(null)
  const keep = useRef(false)
  const alive = useRef(true)
  const done = useRef(onDone)

  useEffect(() => {
    done.current = onDone
  })

  function stop(send: boolean) {
    keep.current = send
    if (recorder.current?.state === 'recording') recorder.current.stop()
  }

  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
      stop(false)
    }
  }, [])

  useEffect(() => {
    if (!recording) return
    const timer = window.setInterval(() => setSeconds((value) => value + 1), 1000)
    return () => window.clearInterval(timer)
  }, [recording])

  useEffect(() => {
    if (seconds >= MAX_SECONDS) stop(true)
  }, [seconds])

  async function start() {
    setFailed(false)
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      if (!alive.current) {
        stream.getTracks().forEach((track) => track.stop())
        return
      }
      const chunks: Blob[] = []
      const next = new MediaRecorder(stream, { audioBitsPerSecond: 32_000 })
      next.ondataavailable = (event) => chunks.push(event.data)
      next.onstop = () => {
        stream.getTracks().forEach((track) => track.stop())
        setRecording(false)
        if (!keep.current) return
        const type = next.mimeType || 'audio/webm'
        const extension = type.includes('mp4') ? 'm4a' : 'webm'
        done.current(new File(chunks, `voice-${Date.now()}.${extension}`, { type }))
      }
      recorder.current = next
      keep.current = false
      next.start()
      setSeconds(0)
      setRecording(true)
    } catch {
      setFailed(true)
    }
  }

  const clock = `0:${String(Math.min(seconds, 59)).padStart(2, '0')}`
  return { recording, clock, failed, start, stop }
}
