import { useEffect, useState } from 'react'

/* Shared calm motion vocabulary: fast arrival, long settle, zero overshoot. */
export const EXPO: [number, number, number, number] = [0.16, 1, 0.3, 1]
export const IN_OUT: [number, number, number, number] = [0.65, 0, 0.35, 1]
export const CALM: [number, number, number, number] = [0.22, 1, 0.36, 1]

/** Measures an element smoothly via ResizeObserver. */
export function useElementSize<T extends HTMLElement>() {
  const [el, setEl] = useState<T | null>(null)
  const [size, setSize] = useState({ w: 0, h: 0 })

  useEffect(() => {
    if (!el) return
    const ro = new ResizeObserver(([entry]) => {
      if (entry) setSize({ w: entry.contentRect.width, h: entry.contentRect.height })
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [el])

  return [setEl, size] as const
}
