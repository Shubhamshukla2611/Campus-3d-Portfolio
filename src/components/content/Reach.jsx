import { useEffect, useRef, useState } from 'react'
import { profile } from '../../data/profile'
import { Mark } from './Mark'

const { email, line, resume, links } = profile.contact

// The address in plain sight, for everyone who writes with a program of their own
function Address() {
  const [copied, setCopied] = useState(false)
  const text = useRef(null)
  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(false), 2400)
    return () => clearTimeout(timer)
  }, [copied])
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(email)
      setCopied(true)
    } catch {
      // Not every browser allows it; then the address is marked, ready for the usual keys.
      getSelection().selectAllChildren(text.current)
    }
  }
  return (
    <span className="address">
      <span ref={text}>{email}</span>
      <button type="button" onClick={copy} aria-label="Copy the e-mail address">
        <Mark name={copied ? 'done' : 'copy'} />
      </button>
      <span className="copied" role="status">{copied ? 'Copied' : ''}</span>
    </span>
  )
}

// All the ways to get in touch: at the end of the walk, and in the panel.
export function Reach() {
  return (
    <div className="reach">
      <p className="reach-line">{line}</p>
      <div className="reach-main">
        <a className="button" href={`mailto:${email}`}>
          <Mark name="mail" />
          Email me
        </a>
        {resume.href && (
          <a className="button is-line" href={resume.href} download={resume.download}>
            <Mark name={resume.icon} />
            {resume.label}
          </a>
        )}
      </div>
      <div className="reach-ways">
        <Address />
        {links.map(({ label, icon, href }) => (
          <a key={label} className="way-out" href={href} target="_blank" rel="noopener noreferrer">
            <Mark name={icon} />
            {label}
          </a>
        ))}
      </div>
    </div>
  )
}
