import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ChatWidget } from './ChatWidget'
import widgetCss from './widget.css?raw'

export function WidgetHost() {
  const hostRef = useRef<HTMLDivElement>(null)
  const [mount, setMount] = useState<HTMLElement | null>(null)

  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    const shadow = host.shadowRoot ?? host.attachShadow({ mode: 'open' })
    const style = document.createElement('style')
    style.textContent = widgetCss
    const node = document.createElement('div')
    shadow.replaceChildren(style, node)
    setMount(node)
  }, [])

  return (
    <>
      <div ref={hostRef} />
      {mount ? createPortal(<ChatWidget />, mount) : null}
    </>
  )
}
