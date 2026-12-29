// One set of line drawings, 24 units square. Their stroke is set in main.css (.icon).
const SHAPES = {
  gate: <path d="M3.5 11.2 12 4l8.5 7.2M5.8 9.5V20h12.4V9.5M10 20v-5.5h4V20" />,
  about: <path d="M12 11.5a3.9 3.9 0 1 0 0-7.8 3.9 3.9 0 0 0 0 7.8ZM4.8 20.3c.4-3.7 3.3-5.9 7.2-5.9s6.8 2.2 7.2 5.9Z" />,
  skills: <path d="m7.3 7.5-4.8 4.5 4.8 4.5M16.7 7.5l4.8 4.5-4.8 4.5M13.9 5l-3.8 14" />,
  projects: <path d="M3 19V5.5h6.2l2 2.5H21v11ZM3 11h18" />,
  journey: <path d="M12 6.6C10 5 7 4.5 3 4.7v13.6c4-.2 7 .3 9 1.9 2-1.6 5-2.1 9-1.9V4.7c-4-.2-7 .3-9 1.9ZM12 6.6v13.6" />,
  learning: <path d="M12 4.5 1.8 9.5 12 14.5l10.2-5ZM6 11.8v4.7c1.5 1.6 3.5 2.4 6 2.4s4.5-.8 6-2.4v-4.7M22.2 9.5v5.3" />,
  beyond: <path d="m12 3.3 2.7 5.6 6.1.8-4.5 4.3 1.1 6.1-5.4-3-5.4 3 1.1-6.1-4.5-4.3 6.1-.8Z" />,
  contact: <path d="M2.8 5.3h18.4v13.4H2.8ZM3.3 6l8.7 7 8.7-7" />,
  pin: <path d="M12 21.5S5 15 5 9.7a7 7 0 0 1 14 0c0 5.3-7 11.8-7 11.8ZM12 12.3a2.6 2.6 0 1 0 0-5.2 2.6 2.6 0 0 0 0 5.2Z" />,
  arrow: <path d="M3.5 12h16.5M14 6l6 6-6 6" />,
  play: <path className="solid" d="M8.5 5.8v12.4L18.5 12Z" />,
  pause: <path d="M9 6v12M15 6v12" />,
  sound: <path d="M4 9.5v5h3.4L12 18.6V5.4L7.4 9.5ZM15.2 9.2a4 4 0 0 1 0 5.6M17.8 6.6a7.6 7.6 0 0 1 0 10.8" />,
  silent: <path d="M4 9.5v5h3.4L12 18.6V5.4L7.4 9.5ZM15.5 9.6l4.8 4.8M20.3 9.6l-4.8 4.8" />,
  sun: <path d="M12 16.2a4.2 4.2 0 1 0 0-8.4 4.2 4.2 0 0 0 0 8.4ZM12 2.5v2.4M12 19.1v2.4M2.5 12h2.4M19.1 12h2.4M5.3 5.3 7 7M17 17l1.7 1.7M18.7 5.3 17 7M7 17l-1.7 1.7" />,
  moon: <path d="M20 14.3A8.3 8.3 0 0 1 9.7 4a8.3 8.3 0 1 0 10.3 10.3Z" />,
  sunset: <path d="M2.5 17.5h19M6 21h12M7.3 17.5a4.7 4.7 0 0 1 9.4 0M12 4v4.5M9.7 6.5 12 8.8l2.3-2.3M4.3 10.5l1.8 1.5M19.7 10.5 17.9 12" />,
}

export const Icon = ({ name }) => (
  <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
    {SHAPES[name]}
  </svg>
)
