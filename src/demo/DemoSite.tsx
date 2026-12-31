import { Link } from 'react-router-dom'
import { REM_LOGO } from '../lib/brand'
import { ASK_EVENT, formatPrice, PROPERTIES, type Property } from '../lib/properties'
import { WidgetHost } from '../widget/WidgetHost'

const STEPS = [
  { title: 'Tell us what you need', text: 'Share your area, budget, and bedrooms in the chat, in English or Urdu.' },
  { title: 'See your matches', text: 'REM Assist ranks our homes and shows how closely each one fits.' },
  { title: 'Book a visit', text: 'Pick a time on the home you like. Our team confirms it with you.' },
  { title: 'Make an offer', text: 'A teammate helps you with the offer and the paperwork.' },
]

const AREAS = [...new Set(PROPERTIES.map((home) => home.area))].map((area) => {
  const homes = PROPERTIES.filter((home) => home.area === area)
  return { area, count: homes.length, from: Math.min(...homes.map((home) => home.price)) }
})

function ask(question: string) {
  window.dispatchEvent(new CustomEvent(ASK_EVENT, { detail: question }))
}

export function DemoSite() {
  return (
    <div className="min-h-screen bg-paper text-ink">
      <div className="bg-ink px-4 py-2 text-center text-xs text-white/80">
        Internship demo with sample listings. Open{' '}
        <Link to="/admin" target="_blank" className="font-semibold text-white underline">
          the admin inbox
        </Link>{' '}
        (opens in a new tab), then chat here. Messages sync live in this browser.
      </div>
      <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5">
        <img src={REM_LOGO} alt="REM Real Estate Matchmaker" className="h-10 w-auto" />
        <nav className="hidden gap-6 text-sm font-medium md:flex">
          <a href="#homes">Homes</a>
          <a href="#how">How it works</a>
          <a href="#areas">Areas</a>
        </nav>
        <Link
          to="/admin"
          target="_blank"
          className="rounded-full border border-black/10 bg-white px-4 py-2 text-sm font-semibold"
        >
          Open admin
        </Link>
      </header>

      <main>
        <section className="mx-auto grid max-w-6xl items-center gap-10 px-5 py-12 md:grid-cols-2 md:py-20">
          <div>
            <h1 className="font-display text-5xl leading-[1.05] md:text-6xl">
              Find the home in Dubai that fits you.
            </h1>
            <p className="mt-5 max-w-xl text-base leading-7 text-black/65">
              Tell REM Assist your area, budget, and bedrooms. It shows the closest homes in seconds,
              and our team is one message away when you want to talk to a person.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => ask('I am looking for a 2 bed apartment in Dubai Marina under 2.2 million')}
                className="rounded-full bg-teal px-5 py-3 text-sm font-bold text-white"
              >
                Find my match
              </button>
              <a href="#homes" className="rounded-full border border-black/10 bg-white px-5 py-3 text-sm font-bold">
                Browse homes
              </a>
            </div>
          </div>
          <HomeCard home={PROPERTIES[0]} large />
        </section>

        <section id="homes" className="bg-white py-16">
          <div className="mx-auto max-w-6xl px-5">
            <h2 className="font-display text-4xl">Homes for sale</h2>
            <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {PROPERTIES.map((home) => (
                <HomeCard key={home.id} home={home} />
              ))}
            </div>
          </div>
        </section>

        <section id="how" className="py-16">
          <div className="mx-auto max-w-6xl px-5">
            <h2 className="font-display text-4xl">From first message to front door</h2>
            <ol className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {STEPS.map((step, index) => (
                <li key={step.title}>
                  <p className="font-display text-3xl text-teal">{index + 1}</p>
                  <h3 className="mt-2 font-semibold">{step.title}</h3>
                  <p className="mt-1 text-sm leading-6 text-black/60">{step.text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section id="areas" className="bg-ink py-16 text-white">
          <div className="mx-auto max-w-6xl px-5">
            <h2 className="font-display text-4xl">Explore by area</h2>
            <ul className="mt-8 divide-y divide-white/15">
              {AREAS.map((item) => (
                <li key={item.area}>
                  <button
                    type="button"
                    onClick={() => ask(`Show me homes in ${item.area}`)}
                    className="flex w-full flex-wrap items-baseline justify-between gap-2 py-4 text-left hover:text-white/75"
                  >
                    <span className="font-display text-2xl">{item.area}</span>
                    <span className="text-sm text-white/75">
                      {item.count} {item.count === 1 ? 'home' : 'homes'} from {formatPrice(item.from)}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </section>
      </main>

      <footer className="px-5 py-8 text-center text-sm text-black/50">
        REM Real Estate Matchmaker. Demo site: homes and prices are samples.
      </footer>
      <WidgetHost />
    </div>
  )
}

function HomeCard({ home, large }: { home: Property; large?: boolean }) {
  return (
    <article className={`flex flex-col overflow-hidden rounded-3xl ${large ? 'bg-white shadow-sm' : 'bg-sand'}`}>
      <div
        className={`grid place-items-center bg-teal/15 ${large ? 'h-64 text-8xl' : 'h-36 text-6xl'}`}
        aria-hidden="true"
      >
        {home.art}
      </div>
      <div className="flex flex-1 flex-col p-5">
        <p className="font-display text-2xl">{formatPrice(home.price)}</p>
        <h3 className="mt-1 font-semibold">{home.title}</h3>
        <p className="mt-1 text-sm text-black/60">
          {home.area} · {home.beds ? `${home.beds} bed` : 'Studio'} · {home.size}
        </p>
        <button
          type="button"
          onClick={() => ask(`I would like to visit ${home.title} in ${home.area}`)}
          aria-label={`Ask about ${home.title}`}
          className="mt-4 self-start rounded-full bg-teal px-4 py-2 text-sm font-semibold text-white"
        >
          Ask about this home
        </button>
      </div>
    </article>
  )
}
