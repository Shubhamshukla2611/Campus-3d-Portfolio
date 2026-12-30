# The guide

`python metaperson.py metaperson.glb ../../public/models/avatar.glb` (in this folder; needs numpy, scipy, Pillow) makes
the figure that walks ahead of the visitor. `metaperson.glb` is the avatar as it was downloaded from MetaPerson Creator.
The script gives it a skeleton of 21 bones, every bone at rest in line with the world axes. To change his looks or
clothes, put a new download in its place and run it again. Then `node scripts/avatar/pack.mjs public/models/avatar.glb`
(in the project's folder) makes the file a quarter smaller without changing him.
The expressions he speaks and blinks with are mixed from those of the download, see `FACES` in the script.
How he moves is worked out in `src/scene/avatar.js`, how his mouth follows the words in `src/scene/speech.js`.

The first guide was made from MakeHuman parts with `python build.py avatar.glb`:

- `face.py` shape of the face and body, `skin.py` skin and beard, `clothes.py` clothes, logo and watch, `hair.py` hair
- `node shot.mjs avatar.glb out.png "[[angle,height,distance,look-at height,fov]]"` takes a picture of a model in this folder
- `way/` made `src/data/walkway.json`, the way he takes: `heights.mjs` measures the campus from above, `route.py` finds a
  clear way through it. Needed again only if the camera's walk or the things that stand along it change.
  After the walk was led past the board beside the Secretariat, only the stretch from 4.8 to 10 screens was taken from a new run.
  The same goes for 28.6 to 32.9, for the menu at the canteen. At the stops he was then moved a little further ahead by hand,
  so that he stands whole above the bar at the bottom.
  `near.py` made the present way out of that one: close to the visitor at the gate and at the stops, up and down the front
  steps of the library, and past the menu on the wall under the bridge. Its distances stand in the table `near`.

Sources and licences are in `public/credits.txt`.
