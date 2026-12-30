# Campus 3D Portfolio

The portfolio of **Shubham Shukla, AI Engineer**, as a walk through a 3D model of my university campus, GGSIPU in Dwarka, New Delhi. You scroll, and my avatar leads you from the main gate to the sports ground. My profile, skills, projects and certificates stand on boards along the way.

<!-- Live site: put the address here once it is deployed, for example **[Open the live site](https://your-domain)** -->

![The avatar walking through the main gate into the campus](docs/walk.webp)

## Screenshots

| | |
|---|---|
| ![Main gate at dusk with the name and the start button](docs/hero.webp)<br>**Main gate.** The walk starts here, at dusk. | ![About board beside the palm avenue](docs/about.webp)<br>**Palm avenue.** A short profile. |
| ![Skills board on the brick wall of the Secretariat](docs/skills.webp)<br>**Secretariat.** The tools I work with. | ![Project board beside the main path](docs/projects.webp)<br>**Main path.** Four projects, one board each. |
| ![Panel with the details of a project](docs/panel.webp)<br>**Details.** Every board opens into the full story. | ![Experience board across from the library](docs/experience.webp)<br>**Library.** Work and education. |
| ![Certificates on the canteen's menu at night](docs/canteen.webp)<br>**Canteen, at night.** Certificates, as a menu. | ![The whole campus from the air](docs/air.webp)<br>**From the air.** The walk ends with a drone shot. |

![Three phone screens: main gate, a project board and the contact page](docs/phone.webp)

## What it does

- **Scroll to walk.** The camera follows a fixed route, and the avatar walks, runs, stops and points at the boards.
- **Watch tour.** One button plays the whole walk by itself.
- **Day, dusk and night.** The sun, sky, lamps, lit windows and stars change with the switch at the top.
- **Jump anywhere.** The menu leads straight to each section.
- **Campus sounds.** Soft piano, birds, footsteps and a fountain. They are off until you turn them on.
- **Works on phones**, with its own layout and picture settings.
- **Respects reduced motion.** With that setting on, smooth scrolling, the tour and the moving scenery are switched off.

## Projects shown on the walk

| Project | What it is | Built with |
|---|---|---|
| [Shubham AI](https://shubham-ai-omega.vercel.app/) | RAG and voice assistant that answers from its documents and books interviews | Python, FastAPI, LangChain, ChromaDB, Vapi |
| NavDrishti | Real-time computer vision on a Raspberry Pi 4, with audio feedback | PyTorch, YOLOv8, FastAPI, ZeroMQ |
| Visitor Management System | Access control platform for a government unit, delivered as an Android app | React Native, Node.js, JWT |
| [IMDX](https://imdx1.vercel.app/) | Website of the India Mobility Data Exchange | React, TypeScript, Tailwind CSS |

## Built with

| Part | Tools |
|---|---|
| 3D | Three.js, React Three Fiber, drei |
| Picture effects | postprocessing, N8AO and custom GLSL shaders |
| Scrolling | GSAP ScrollTrigger, Lenis |
| Interface | React 19, Zustand, plain CSS |
| Build | Vite 8, Oxlint |

## How it works

**The campus is code.** The buildings, paths, lamps and boards are built from JavaScript in `src/scene/places`. Only the trees and the avatar are model files.

**The page is there before the 3D is.** The build writes the first view into `index.html`. A still of the gate shows at once, and a short film follows your scrolling until the real campus is ready.

**It stays smooth on weak graphics cards.** If a card is slow, each picture is drawn in three parts over three screen refreshes. In between, the last finished picture is moved to where the camera is now. The avatar is drawn separately on every refresh, so it stays sharp while walking. On my laptop with integrated graphics, scrolling went from about 25 to about 45 frames per second.

**It is sharpest when you stop.** Resolution drops a little while you move and rises when you stop.

## Run it yourself

You need Node.js 20.19 or later in version 20, or 22.12 or later.

```bash
git clone https://github.com/Shubhamshukla2611/Campus-3d-Portfolio.git
cd Campus-3d-Portfolio
npm install
npm run dev
```

Then open http://localhost:5173.

| Command | What it does |
|---|---|
| `npm run dev` | Starts the development server |
| `npm run build` | Builds the site into `dist` |
| `npm run preview` | Serves the finished build |
| `npm run lint` | Checks the code |
| `npm run assets:textures` | Downloads the textures again |
| `npm run assets:trees` | Generates the tree models again (needs Chrome) |
| `npm run assets:opening` | Records the opening film again (needs the development server, Chrome and ffmpeg) |

On Vercel no settings are needed. On another host, build with `SITE_URL=https://your-domain npm run build`, so that shared links show their preview picture.

## Where things are

```text
src/
  data/        profile.js holds all the text, route.js the walk and its stops
  scene/       the campus: places, light, materials, avatar, effects
  components/  the interface on top: menu, buttons, panels
  hooks/       scrolling and the tour
  sound/       music and campus sounds
  store/       shared state
scripts/       tools that make the textures, trees, avatar, sounds and film
public/        files the site loads
docs/          pictures for this README
```

To change what the boards say, edit `src/data/profile.js`.

## Credits

- Textures: [Poly Haven](https://polyhaven.com), CC0
- Trees: generated with [EZ-Tree](https://github.com/dgreenheck/ez-tree)
- Avatar: made with [MetaPerson Creator](https://avatarsdk.com/metaperson-creator/) by Avatar SDK
- Sounds: CC0 and public domain, listed in [credits.txt](public/credits.txt)

This is a personal student project and not an official website of Guru Gobind Singh Indraprastha University. The university's name and emblem belong to the university.

## Contact

[Email](mailto:shubhamshu382@gmail.com) · [LinkedIn](https://www.linkedin.com/in/shubham-shukla-7839b1325/) · [GitHub](https://github.com/Shubhamshukla2611)
