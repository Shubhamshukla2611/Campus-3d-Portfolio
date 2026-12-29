// The first steps of the walk as a short film, shown until the campus itself stands. Made by scripts/render-opening.mjs.
export const FILM = {
  until: 4.15, // screens of the walk it covers, in even steps
  rate: 24, // pictures a second in the file; how fast it goes is up to the scrolling
  shapes: {
    // As wide as the widest usual window; narrower ones cut off the sides, see Opening.jsx
    wide: { width: 1664, height: 780, kept: 126 },
    tall: { width: 720, height: 1290, kept: 100 },
  },
}
