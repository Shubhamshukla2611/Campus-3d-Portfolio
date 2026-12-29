// Distances along the walk are measured in screens of scrolling.

// The boards with the content, in metres: how large they are, and how high their lower edge is, above the guide's head
export const BOARD = { wide: 5, high: 3.4, low: 1.78 }
// stop: screens at which the visitor stands before it; at: its middle, eye: where the visitor stands [x, z]
const EYE = 1.7
export const boards = {
  about: { stop: 4.1, at: [-9.4, -34], eye: [-4.1, -27.4] },
  projects: { stop: 15.55, at: [-6.4, -122], eye: [-2, -114.9] },
  'projects-2': { stop: 16.35, at: [6.4, -136], eye: [2, -128.9] },
  'projects-3': { stop: 17.15, at: [-6.4, -151], eye: [-2, -143.9] },
  'projects-4': { stop: 17.95, at: [6.4, -165], eye: [2, -157.9] },
  journey: { stop: 19.55, at: [6.5, -199.5], eye: [1.2, -193] },
  learning: { stop: 26.4, at: [6.3, -250], eye: [0.3, -243.8] },
  beyond: { stop: 36.75, at: [-29.4, -457], eye: [-23.5, -451.2] },
}
for (const board of Object.values(boards)) {
  const [dx, dz] = [board.eye[0] - board.at[0], board.eye[1] - board.at[1]]
  board.turn = Math.atan2(dx, dz)
  // Beside the board there is room for the guide: the visitor looks past it, towards the way.
  const look = board.turn - Math.sign(dx) * 0.23
  const far = 12
  board.key = [board.stop, board.eye[0], EYE, board.eye[1], board.eye[0] - Math.sin(look) * far, EYE + 0.8, board.eye[1] - Math.cos(look) * far]
}

// Each key: [screens, camera x y z, look-at x y z]. Metres; the walk runs from the gate at z = 0 towards negative z.
const cameraKeys = [
  [0, 0, 1.75, 36.2, 0, 2.6, 0],
  [0.1, 0, 1.75, 35.5, 0, 2.6, 0],
  // A glance at the letters on the wall to the right
  [0.7, 3, 2, 22.5, 8.2, 4.9, 0],
  [1.6, -4.4, 1.8, 11, -3.4, 4, -8],
  // A look down the left road, then the right one, before going straight on
  [2.2, -4.6, 1.8, -2.5, -13, 2.2, -25],
  [2.9, -4, 1.85, -8, 12, 2.1, -28],
  // The map at the head of the divider, then up the left lane
  [3.4, -2.6, 1.8, -13.6, -0.6, 2.5, -27],
  boards.about.key,
  [4.75, -4.3, 1.7, -50, -3, 3, -88],
  // Up to the lotus, across to the porch of the Secretariat, and on to the board on the wall beside it
  [5.35, -3.4, 1.72, -68, 0.4, 3.3, -88],
  [6.05, -8.6, 1.72, -79.6, -24, 2.6, -86],
  [6.8, -8.6, 1.75, -94.2, -23.5, 2.8, -100.4],
  [7.2, -8.8, 1.75, -95, -23.5, 2.8, -101],
  // Round behind the lotus, past the flag onto the lawn, up to the hedge letters, and back
  [8, -3.6, 1.78, -101.6, 3, 3, -124],
  [8.6, 6.4, 1.8, -98.4, 16, 3.4, -116],
  [9.1, 14.6, 1.8, -91, 24, 3.4, -108],
  [9.8, 19.5, 1.75, -85.5, 62, 3, -90],
  [10.7, 33, 1.7, -84, 74, 2.2, -86],
  [11.5, 51, 1.7, -85, 74, 1.5, -86],
  [12.2, 57.5, 1.75, -80, 72, 3, -116],
  [12.9, 56, 1.75, -76.5, 36, 6.8, -132],
  [13.8, 35, 1.75, -97.5, 4, 4.2, -90],
  // Back to the plaza past the seated figures
  [14.4, 18.6, 1.75, -100, 8.6, 1.9, -107.4],
  [14.9, 4.6, 1.75, -102, -1.2, 2.7, -130],
  // From one project to the next, now on the left of the path and now on the right
  boards.projects.key,
  boards['projects-2'].key,
  boards['projects-3'].key,
  boards['projects-4'].key,
  // The hands with the book on the wall of the library, then the board across from it
  [18.75, 0.9, 1.7, -175, -8, 3.2, -206],
  boards.journey.key,
  [20.4, -1.5, 1.75, -206, -20, 5.2, -217],
  [21.3, -15.5, 4.3, -216.5, -36, 4.5, -220],
  [22, -28.5, 4.3, -219, -45, 3.9, -223],
  [22.7, -31, 4.3, -223, -38, 4, -238],
  // Out of the doors to the top of the steps, facing the blocks across the path
  [23.4, -27.5, 4.3, -226, 8, 4.8, -232],
  [24.1, -15.4, 4.3, -226.2, 17, 2.7, -233],
  // Down the middle, between the two rows of potted plants
  [24.8, -9.2, 3.1, -226.4, 17, 1.6, -235.5],
  [25.2, -4.6, 1.95, -228.6, 6.5, 3, -244],
  [25.7, -1.5, 1.8, -235, -7, 4.6, -256],
  boards.learning.key,
  [27.1, 2.4, 1.7, -253, -1, 3.9, -286],
  // Round the stone in the middle of the crossing, then back between the seats
  [28, 2.7, 1.7, -270, 0, 4.2, -310],
  [28.4, 1.3, 1.7, -279.4, 0, 4.1, -319],
  [29.1, 0, 1.7, -296, 0, 4, -336],
  // Below the bridge to the menu on the wall of the canteen, then up the steps and round the fountain
  [29.75, 0.5, 1.7, -303.6, -1.4, 2.6, -328],
  [30.1, 0.6, 1.7, -306.6, -4.6, 1.5, -311.5],
  [30.25, 0.55, 1.7, -307, -5, 1.2, -310.2],
  [30.55, 0.45, 1.7, -307.2, -5, 1.2, -310.25],
  [30.68, 0.5, 1.7, -308.2, -4.9, 1.6, -312],
  [31, 2.1, 1.7, -318.5, -4, 7, -350],
  [31.45, 5.8, 1.7, -331.5, -7, 13, -360],
  [32.2, 0.6, 1.7, -350, -0.5, 9, -392],
  [33.4, 0, 1.7, -392, 1.5, 4.6, -450],
  [34.4, 0.4, 1.8, -428, 7, 5, -474],
  [35.1, 0, 1.9, -442, 10, 6, -474],
  [36, -8, 1.9, -450, -30, 1, -474],
  boards.beyond.key,
  [37.7, -21.6, 1.9, -458.8, -28, -1.8, -473],
  [38.6, -22.4, -0.2, -466, -54, -1, -500],
  [39.2, -24.5, 0.3, -468.6, -64, -1.3, -504],
  // Then up like a drone: backwards over the hostels, the library and the lotus, until the gate comes into the picture
  [40, -20, 17, -449, -72, -4, -522],
  [40.9, -8, 50, -398, -44, 0, -500],
  [42, 22, 84, -285, -10, 0, -440],
  [43.1, 16, 112, -115, -2, 0, -350],
  [44.3, 0, 101, 168, 0, 4, -190],
  [45.1, 0, 96, 200, 0, 6, -168],
  // Almost at rest, for the last lines
  [46, 0, 97, 206, 0, 6, -166],
]

// The menu on the wall of the canteen below the bridge: its middle and its size in metres
export const MENU = { at: [-4.94, 1.17, -309.7], wide: 2.4, high: 2.1 }

// From here on the whole campus is seen from above.
export const AIR = 39.7

export const totalLength = cameraKeys.at(-1)[0]

// Smooth curve through the keys, with speed matched on both sides of each key.
function slope(k, axis) {
  const prev = cameraKeys[Math.max(0, k - 1)]
  const next = cameraKeys[Math.min(cameraKeys.length - 1, k + 1)]
  return (next[axis] - prev[axis]) / (next[0] - prev[0])
}

// Where the guide stands the look is more level than on the way, so that he is in the picture from head to foot.
// screens: metres lower at the point the camera looks at
const LEVEL = [[0.9, 0.8], [1.6, 1.1], [2.4, 0.5], [3.4, 0.9], [30.42, 0.3]]
const round = (t) => t * t * (3 - 2 * t)
const lower = (s) => LEVEL.reduce((sum, [at, much]) => sum + much * round(Math.max(0, 1 - Math.abs(s - at) / 0.6)), 0)

export function sampleCamera(screens, position, target) {
  const s = Math.min(totalLength, Math.max(0, screens))
  let k = cameraKeys.findIndex((key) => key[0] >= s) - 1
  if (k < 0) k = 0
  const a = cameraKeys[k]
  const b = cameraKeys[k + 1]
  const span = b[0] - a[0]
  const t = (s - a[0]) / span
  const t2 = t * t
  const t3 = t2 * t
  const at = (axis) =>
    (2 * t3 - 3 * t2 + 1) * a[axis] +
    (t3 - 2 * t2 + t) * span * slope(k, axis) +
    (-2 * t3 + 3 * t2) * b[axis] +
    (t3 - t2) * span * slope(k + 1, axis)
  position.set(at(1), at(2), at(3))
  target.set(at(4), at(5) - lower(s), at(6))
}

// Where the guide has something to say: he speaks from `from` to `to`; `at` is where the visitor stands best to see it.
// show: what he points to, if that is not where the camera looks. narrow: where the camera looks on an upright screen, which
// has no room for a view past the thing. aside: how far from the middle of such a screen he stands, as a share of half its width
// signs: boxes round the things he shows (metres: x y z, x y z). A click on one opens the details; item: at which entry.
const before = (id, from, to, item) => {
  const { at: [x, z], stop } = boards[id]
  const middle = BOARD.low + BOARD.high / 2
  // On an upright screen the board fills the width, and the guide stands below it.
  return { id, from, to, at: stop, show: [x, middle, z], narrow: [x, 1.05, z], signs: [{ box: [x - 2, BOARD.low, z - 1.6, x + 2, BOARD.low + BOARD.high, z + 1.6], item }] }
}
export const sections = [
  { id: 'welcome', from: 0.032, to: 0.8 },
  { id: 'map', from: 2.95, to: 3.65, show: [0, 3, -26] },
  before('about', 3.85, 4.4),
  { id: 'skills', from: 6.6, to: 7.6, at: 7, show: [-23, 6, -101], narrow: [-23.5, 2.8, -101.1], signs: [{ box: [-23.7, 4.2, -105.5, -22.7, 8, -96.5] }] },
  before('projects', 15.3, 15.85, 0),
  before('projects-2', 16.1, 16.65, 1),
  before('projects-3', 16.9, 17.45, 2),
  before('projects-4', 17.7, 18.3, 3),
  before('journey', 19.25, 19.9),
  before('learning', 26.1, 26.85),
  { id: 'canteen', from: 30.1, to: 30.72, at: 30.42, show: MENU.at, narrow: [-4.83, 1, -310.2], aside: 0.74, signs: [{ box: [-5.1, 0, -311, -4.75, 2.4, -308.4] }] },
  before('beyond', 36.4, 37.15),
  { id: 'goodbye', from: 38.5, to: 39.8 },
]

export const where = (id) => sections.find((s) => s.id === id).at / totalLength

const sectionOn = (s) => sections.find(({ from, to }) => s >= from && s <= to)

// At the gate the look is lower, so that the guide stands above the name and not behind it; it rises on the first steps.
const views = [{ from: -1, to: 0.05, narrow: [0, 1.4, 0], after: 0.9 }, ...sections]

// How far one of them has set in: from 0 to 1 and back
const shareOf = ({ from, to, after = 0.15 }, s) => (s <= from - 0.35 || s >= to + after ? 0 : round(Math.min((s - from + 0.35) / 0.35, 1)) * round(Math.min((to + after - s) / after, 1)))

// How far from the middle the guide stands on an upright screen, so that he does not hide what he shows
const ASIDE = 0.55
export const asideAt = (s) => views.reduce((sum, view) => sum + ((view.aside ?? ASIDE) - ASIDE) * shareOf(view, s), ASIDE)

// Turns the look of the camera to what matters on an upright screen. share: how upright it is, from 0 to 1
export function turnNarrow(s, share, target) {
  if (!share) return
  for (const view of views) {
    const { narrow } = view
    const part = narrow ? share * shareOf(view, s) : 0
    if (!part) continue
    target.set(target.x + (narrow[0] - target.x) * part, target.y + (narrow[1] - target.y) * part, target.z + (narrow[2] - target.z) * part)
  }
}

export const shownAt = (s) => sectionOn(s)?.show

export const sectionAt = (progress) => sectionOn(progress * totalLength)?.id ?? null

// Screens at which the last picture starts to give way to the contact details
export const ending = { from: 45.15 }

export const heroEnd = 1.3 / totalLength

export const stops = [
  { id: 'gate', place: 'Main gate', label: 'Start', until: 2.8, at: 0 },
  // short: the label where the bar is narrow. Stops without a label are named on the way past, and have no button
  { id: 'map', place: 'Campus map', until: 3.75 },
  { id: 'about', place: 'Palm avenue', label: 'About', until: 4.45, at: where('about') },
  { id: 'avenue', place: 'Palm avenue', until: 5 },
  { id: 'lotus', place: 'Lotus fountain', until: 5.65 },
  { id: 'skills', place: 'Secretariat', label: 'Skills', until: 7.8, at: where('skills') },
  { id: 'lawn', place: 'Flag and main lawn', until: 15 },
  { id: 'projects', place: 'Main path', label: 'Projects', until: 15.95, at: where('projects') },
  { id: 'projects-2', place: 'Main path', until: 16.75, at: where('projects-2') },
  { id: 'projects-3', place: 'Main path', until: 17.55, at: where('projects-3') },
  { id: 'projects-4', place: 'Main path', until: 18.7, at: where('projects-4') },
  { id: 'journey', place: 'Library', label: 'Experience', short: 'Work', until: 25.1, at: where('journey') },
  { id: 'learning', place: 'Wisdom Tree', label: 'Learning', until: 28.3, at: where('learning') },
  { id: 'plaza', place: 'Hostels', until: 29.6 },
  { id: 'canteen', place: 'Canteen', until: 30.8, at: where('canteen') },
  { id: 'hostels', place: 'Hostels', until: 34.3 },
  { id: 'beyond', place: 'Sports ground', label: 'Interests', until: AIR, at: where('beyond') },
  { id: 'contact', place: 'The whole campus', label: 'Contact', until: Infinity, at: 1 },
]

export const stopAt = (progress) => stops.findIndex((s) => progress * totalLength < s.until)

// --- The page and the walk ---
// The page is longer than the walk: at the gate and at every stop scrolling hardly moves the visitor on for a while, so
// that there is time to talk to the guide.
const holds = [0, ...sections.filter(({ at }) => at).map(({ at }) => at)]
const SLOWER = 5
const AT_GATE = 12 // he greets before he sets off
const FINE = 0.005 // screens
const page = [0] // screens of scrolling it takes to get to each point of the walk
for (let i = 1; i <= Math.round(totalLength / FINE); i++) {
  const s = (i - 0.5) * FINE
  const hold = holds.reduce((most, at) => Math.max(most, 1 - round(Math.min(Math.max((Math.abs(s - at) - 0.04) / 0.09, 0), 1))), 0)
  page.push(page[i - 1] + FINE * (1 + (s < 1 ? AT_GATE : SLOWER) * hold))
}
export const pageLength = page.at(-1)

// Both ways as shares from 0 to 1
export function scrollOf(progress) {
  const t = Math.min(Math.max(progress, 0), 1) * (page.length - 1)
  const i = Math.min(Math.floor(t), page.length - 2)
  return (page[i] + (page[i + 1] - page[i]) * (t - i)) / pageLength
}
export function walkOf(scroll) {
  const x = Math.min(Math.max(scroll, 0), 1) * pageLength
  let [low, high] = [0, page.length - 1]
  while (high - low > 1) {
    const middle = (low + high) >> 1
    if (page[middle] <= x) low = middle
    else high = middle
  }
  return (low + (x - page[low]) / (page[high] - page[low])) / (page.length - 1)
}

// The guide keeps his place while the visitor draws up to a stop and sets off again.
export function standAt(s) {
  for (const at of holds) {
    const off = s - at
    if (Math.abs(off) < 0.24) return at + off * round(Math.max((Math.abs(off) - 0.06) / 0.18, 0))
  }
  return s
}

// --- The lens ---
// At the gate a wide window shows a little more, with everything moved to the right: the name stands on the left.
// shift: how far to the right the camera's middle lies, as a share of the width. aspect: width by height of the window
const between = (x, a, b) => round(Math.min(Math.max((x - a) / (b - a), 0), 1))
export const uprightOf = (aspect) => Math.min(Math.max(1.25 - aspect, 0), 0.7)
export function lensOf(s, aspect) {
  const aside = (1 - between(s, 0, 1.1)) * between(aspect, 1.25, 1.5)
  // From high up a longer lens, as the drone has, brings the campus closer.
  return { aside, shift: 0.105 * aside, fov: 50 - 9 * between(s, 41.5, 44.6) + uprightOf(aspect) * 26 + aside * 11 }
}
