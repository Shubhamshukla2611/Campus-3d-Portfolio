import { profile } from '../../data/profile'
import { Links } from '../ui/Links'
import { Reach } from './Reach'

const List = ({ items }) => items.length > 0 && (
  <ul className="did">
    {items.map((text) => (
      <li key={text}>{text}</li>
    ))}
  </ul>
)

const Chips = ({ items }) => (
  <ul className="chips">
    {items.map((text) => (
      <li key={text}>{text}</li>
    ))}
  </ul>
)

function About() {
  return (
    <>
      {profile.about.paragraphs.map((text) => (
        <p key={text} className="lead">{text}</p>
      ))}
      <dl className="facts">
        {profile.about.facts.map(([name, value]) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <Links links={profile.about.links} />
    </>
  )
}

function Skills() {
  return profile.skills.groups.map(({ name, items }) => (
    <section key={name} className="skill-group">
      <h4>{name}</h4>
      <Chips items={items} />
    </section>
  ))
}

function Projects() {
  return profile.projects.entries.map(({ title, kind, does, did, result, stack, links }) => (
    <article key={title} className="entry project" data-entry>
      <h3>{title}</h3>
      <p className="when">{kind}</p>
      <h4>What it does</h4>
      <p>{does}</p>
      <h4>What I built</h4>
      <List items={did} />
      <h4>Result</h4>
      <p className="result">{result}</p>
      <h4>Tech stack</h4>
      <Chips items={stack} />
      <Links links={links} about={title} />
    </article>
  ))
}

function Journey() {
  return profile.journey.entries.map(({ what, where, when, note, did }) => (
    <article key={what} className="entry" data-entry>
      <h3>{what}</h3>
      <p>{where}</p>
      <p className="when">{when}</p>
      {note && <p className="note">{note}</p>}
      <List items={did} />
    </article>
  ))
}

function Learning({ onWalk }) {
  const { paragraphs, onward } = profile.learning
  return (
    <>
      {paragraphs.map((text) => (
        <p key={text} className="lead">{text}</p>
      ))}
      <p className="onward">
        <button type="button" className="button is-line" onClick={() => onWalk('canteen')}>
          {onward}
        </button>
      </p>
    </>
  )
}

// The menu of the canteen, with the date or the hours where the price would stand
function Canteen() {
  return (
    <div className="menu">
      {profile.canteen.menu.map(({ title, from, when, href, link = 'View certificate' }) => (
        <article key={title}>
          <h3>{title}</h3>
          <p>{from}</p>
          <p className="when">{when}</p>
          <Links links={[{ label: link, icon: 'arrow', href }]} about={title} />
        </article>
      ))}
    </div>
  )
}

function Beyond() {
  return profile.beyond.items.map(({ what, body }) => (
    <article key={what} className="entry">
      <h3>{what}</h3>
      <p>{body}</p>
    </article>
  ))
}

const parts = { about: About, skills: Skills, projects: Projects, journey: Journey, learning: Learning, canteen: Canteen, beyond: Beyond, contact: Reach }

export function Details({ of, onWalk }) {
  const Part = parts[of]
  return <Part onWalk={onWalk} />
}
