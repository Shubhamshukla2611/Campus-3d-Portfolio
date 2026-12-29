import { Mark } from '../content/Mark'

// A link without an address is not shown. about: what the link belongs to, for those who only hear "Live demo".
export function Links({ links, about }) {
  const there = links.filter(({ href }) => href)
  if (!there.length) return null
  return (
    <ul className="links">
      {there.map(({ label, icon, href, download }) => (
        <li key={label}>
          <a
            className={download ? 'button' : 'button is-line'}
            href={href}
            download={download}
            aria-label={about && `${label}: ${about}`}
            {...(href.startsWith('http') && { target: '_blank', rel: 'noopener noreferrer' })}
          >
            {icon && <Mark name={icon} />}
            {label}
          </a>
        </li>
      ))}
    </ul>
  )
}
