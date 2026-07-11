import type { Technique } from '../types'

const BELT_CLASS: Record<string, string> = {
  white: 'belt-white',
  blue: 'belt-blue',
  purple: 'belt-purple',
  brown: 'belt-brown',
  black: 'belt-black',
}

interface Props {
  techniques: Technique[]
}

export function TechniqueInventory({ techniques }: Props) {
  if (!techniques.length) return null

  const families = [...new Set(techniques.map((t) => t.family))]

  return (
    <aside className="panel inventory-panel">
      <header className="panel-head">
        <h2>Belt-rated inventory</h2>
        <p>Personal technique list scored by belt comfort. Black = A-game, blue = developing.</p>
      </header>

      {families.map((family) => {
        const items = techniques.filter((t) => t.family === family)
        const familyBelt = items[0]?.familyBelt
        return (
          <section key={family} className="inventory-family">
            <h3>
              {family}
              {familyBelt && <span className={`belt-pill ${BELT_CLASS[familyBelt] ?? ''}`}>{familyBelt}</span>}
            </h3>
            <ul>
              {items
                .slice()
                .sort((a, b) => b.proficiency - a.proficiency || a.name.localeCompare(b.name))
                .map((t) => (
                  <li key={t.id}>
                    <span>{t.name}</span>
                    <span className={`belt-pill ${BELT_CLASS[t.belt] ?? ''}`}>{t.belt}</span>
                  </li>
                ))}
            </ul>
          </section>
        )
      })}
    </aside>
  )
}
