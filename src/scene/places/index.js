import { buildAvenue } from './avenue'
import { buildForecourt } from './forecourt'
import { buildFountain } from './fountain'
import { buildGate } from './gate'
import { buildGround } from './ground'
import { buildHostels } from './hostels'
import { buildLawn } from './lawn'
import { buildLibrary } from './library'
import { buildPath } from './path'
import { buildPlaza } from './plaza'
import { buildQuarters } from './quarters'
import { buildSchools } from './schools'
import { buildWisdom } from './wisdom'

// from/to: the stretch of the walk, in screens, during which a place can be seen. Each begins and ends where nothing of
// it is in the picture, so that nothing appears out of nowhere: the lawn and the path show through the gate already.
export const places = [
  { id: 'gate', build: buildGate, from: 0, to: 3.2 },
  { id: 'forecourt', build: buildForecourt, from: 0, to: 6.3 },
  { id: 'avenue', build: buildAvenue, from: 0, to: 14.4 },
  { id: 'fountain', build: buildFountain, from: 0, to: 16.8 },
  { id: 'lawn', build: buildLawn, from: 0, to: 16.9 },
  { id: 'path', build: buildPath, from: 0, to: 26.1 },
  { id: 'library', build: buildLibrary, from: 13.8, to: 27.3 },
  { id: 'schools', build: buildSchools, from: 14.2, to: 30.1 },
  { id: 'wisdom', build: buildWisdom, from: 14.2, to: 31.1 },
  { id: 'plaza', build: buildPlaza, from: 24.5, to: 32.5 },
  { id: 'hostels', build: buildHostels, from: 24.5, to: 35.9 },
  { id: 'quarters', build: buildQuarters, from: 31, to: Infinity },
  { id: 'ground', build: buildGround, from: 30, to: Infinity },
]
