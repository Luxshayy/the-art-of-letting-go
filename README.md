# The Art of Letting Go

*Every world has something to release.*

A quiet, browser-based experience in five 3D worlds. In each one you can write something you are ready to let go of, and watch it change into part of the world: a butterfly, a glowing fish, a rising lantern, a petal on a river, or words softly covered by snow.

Everything runs in the browser. There is no server-side code, no account, and no tracking.

## Run it locally

Any static file server works. The project includes a small one that turns off caching:

```
python serve.py
```

Then open http://localhost:8417. Pass a port to use another one: `python serve.py 9000`.

The page uses ES modules, so opening `index.html` straight from disk (`file://`) will not work. It needs a server.

## Deploy

Upload the folder as it is to any static host. There is no build step.

- **GitHub Pages:** push the folder to a repository, then under *Settings → Pages* serve from the branch root.
- **Netlify, Cloudflare Pages, Vercel (static):** point them at the folder, with no build command and the root as the output directory.

All paths are relative, so the site also works from a sub-path such as `username.github.io/letting-go/`.

## Privacy

What a visitor writes:

- stays in memory on their device only for the length of the release animation;
- is never sent over the network, written to localStorage, cookies or URLs, or logged;
- is cleared from the text box and from the canvases used to draw it once the release ends or the visitor cancels.

localStorage holds only these settings: `aolg.visited` (to skip the intro next time), `aolg.audio` (sound on/off and volume), `aolg.quality` and `aolg.calm`.

## Worlds

| World | What happens to the words |
|---|---|
| The Deep Blue | They glow in an orb. A fish absorbs the light and swims off with a luminous school. |
| The Butterfly Garden | Luminous text breaks into fragments that form a butterfly. It circles you, then flies into the sunset. |
| The Sky of Lanterns | They are inked on a paper lantern, which lights up and rises among hundreds of others until it becomes a star. |
| The River of Memories | They are written on a petal. It falls into the river and drifts downstream into the mist. |
| The Quiet Winter | They are pressed into the snow. A breeze comes up and heavier snow fills them until the surface is smooth again. |

Every world also lets you release without writing anything, and has a "Skip ahead" button during the animation.

## Controls

- **Look around:** drag, or use the arrow keys. Scroll or pinch to zoom.
- **Interact:** tap or click things (fish, jellyfish, flowers, lanterns, the water, the snow). In the Quiet Winter, tapping the snow walks you there and leaves footprints.
- **Keyboard:** every control can be reached with Tab. Escape closes the writing panel or the menu.
- **Settings menu (⋯):** reset the view, restart the world, choose another world, volume, detail level (auto, low, medium, high) and calmer motion. Calmer motion follows the system's reduced-motion setting by default.

## Project layout

```
index.html              the single page, with all UI markup
css/                    main (tokens, shared UI), home, worlds, responsive
js/main.js              boots the App
js/core/                App (state machine), SceneManager, WorldManager, CameraManager,
                        InputManager, AudioManager, UIManager
js/worlds/registry.js   world list: names, questions, farewells, lazy loaders
js/worlds/<world>/      one folder per world, each a BaseWorld subclass
js/effects/             sky, ridges, motes, grass, trees, text canvas, release effects
js/audio/soundscapes.js procedural ambience recipes per world
js/utils/               math, noise, device detection, geometry
vendor/                 three.js r187 (plus postprocessing addons) and GSAP
assets/fonts/           Cormorant Garamond and Jost (woff2)
serve.py                no-cache local server
```

### Adding a world

1. Create `js/worlds/my-world/MyWorld.js` exporting a default class that extends `BaseWorld`. Implement `build()`, `enter()`, `update(dt)`, `onTap`/`onHover`, `focusInteraction()`, `unfocusInteraction()`, `release(text)` and `afterFarewell()`.
2. Add an entry to `js/worlds/registry.js`: id, name, tagline, question, farewell, labels, and `load: () => import('./my-world/MyWorld.js')`.
3. Add a soundscape recipe in `js/audio/soundscapes.js`, a theme block in `css/worlds.css` (`body[data-world="my-world"]`), and an island builder in `js/worlds/home/islands.js` (the entrance shows every world as a floating island).

## Performance

- The device is sorted into a low, medium or high tier from the GPU, memory and screen size. If the frame rate stays low, it steps down a tier on its own. Visitors can override this in the menu.
- Grass, flowers, fish, lanterns, petals and trees are drawn as instanced meshes, and most motion runs on the GPU.
- Each world is loaded only when it is entered. Leaving a world disposes its geometries, materials, textures and animations.
- Bloom is turned off on the low tier, and pixel ratio is capped for each tier.

## Audio

All sound is synthesized live with the Web Audio API: ambient beds, birds, crickets, whale calls, bells, water and wind, plus effects for touch, paper, flame, ripples and snow crunch. There are no audio files to license or to go missing. Sound starts muted and only plays after the visitor turns it on.

## Licenses

- **three.js:** MIT (`vendor/three/LICENSE`)
- **GSAP:** standard no-charge GreenSock license (free for commercial and non-commercial use)
- **Cormorant Garamond and Jost:** SIL Open Font License 1.1 (`assets/fonts/OFL-*.txt`)
- All other visuals (textures, islands, models) are generated in code.

This project is a reflective experience, not therapy or medical care.
