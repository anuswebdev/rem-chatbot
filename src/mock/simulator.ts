import { uid } from '../lib/format'
import { emptyPageContext } from '../lib/pageContext'
import { publishPresence, removePresence, type Presence } from './presence'
import {
  createConversation,
  getState,
  sendCustomerMessage,
  setConversationTags,
  setCustomerTyping,
} from './store'

const PERSONAS = [
  {
    name: 'Usman Tariq',
    section: 'Homes',
    messages: ['Hi, I need a 3 bed townhouse in JVC under 2.8 million', 'Can I talk to a person about a visit?'],
  },
  {
    name: 'Fatima Noor',
    section: 'Areas',
    messages: ['Looking for a 2 bed apartment in Dubai Marina under 2.2 million', 'How do I book a site visit?'],
  },
  {
    name: 'Zain Abbas',
    section: 'Home',
    messages: ['Do you have a 4 bed villa in Arabian Ranches?', 'What documents do I need to buy?'],
  },
]

let next = 0

const sleep = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms))
const find = (id: string) => getState().conversations.find((item) => item.id === id)

export async function startSimulatedVisitor(): Promise<void> {
  const persona = PERSONAS[next++ % PERSONAS.length]
  const conversation = createConversation(
    uid('sim'),
    persona.name,
    {},
    'en',
    { ...emptyPageContext(), section: persona.section, path: persona.section === 'Home' ? '/' : `/#${persona.section.toLowerCase()}` },
  )
  const id = conversation.id
  setConversationTags(id, ['Demo'])

  const presence: Presence = {
    id: `sim_${id}`,
    conversationId: id,
    name: persona.name,
    section: persona.section,
    since: Date.now(),
    seenAt: Date.now(),
    widgetOpen: true,
    draft: '',
    simulated: true,
  }
  const publish = (draft = presence.draft) => {
    presence.draft = draft
    presence.seenAt = Date.now()
    publishPresence({ ...presence })
  }
  publish('')
  const heartbeat = window.setInterval(() => publish(), 3000)

  try {
    await sleep(1500)
    for (const text of persona.messages) {
      for (let index = 2; index < text.length + 2; index += 2) {
        if (!find(id)) return
        setCustomerTyping(id, true)
        publish(getState().config.typingPreview ? text.slice(0, index) : '')
        await sleep(140)
      }
      await sleep(600)
      publish('')
      sendCustomerMessage(id, text)
      do await sleep(500)
      while (find(id)?.botBusy)
      await sleep(5000)
    }
    await sleep(45_000)
  } finally {
    window.clearInterval(heartbeat)
    removePresence(presence.id)
  }
}
