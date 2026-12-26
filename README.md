<div align="center">

<img src="assets/ui/logo.webp" width="420" alt="Endless Slope">

**A ski and snowboard game with a lodge to come home to and a mountain that never ends.**<br>
Pick a trail by the fire, link your turns through the pines, throw a trick off a wind lip,<br>
and stop in at a cabin when you need to warm up.

### [Play Endless Slope](https://matt-wesney.github.io/Endless-Slope/)

No account, no install, no runtime libraries. Plays offline.

<img src="docs/readme/home.webp" width="800" alt="The lodge at night: painted boards for Endless, Daily, Zen and Tricks hang beside Finn, Mira and a sleeping cat by the fire">

</div>

<table>
<tr>
<td width="50%"><img src="docs/readme/descent-day.webp" alt="Riding a sunlit trail between snow-laden firs, with distance and score on two snowy boards that hang from the top edge"></td>
<td width="50%"><img src="docs/readme/descent-dusk.webp" alt="The same mountain at dusk with the trail lanterns lit"></td>
</tr>
<tr>
<td width="50%"><img src="docs/readme/results.webp" alt="The notice board at the end of a run, with the rider's own line drawn on a painted piste map"></td>
<td width="50%"><img src="docs/readme/lodge-cutaway.webp" alt="The lodge from above at nightfall, lit by the fire, among snow-laden firs beside the creek"></td>
</tr>
</table>

Built with native WebGL 2. Use a current browser with WebGL 2 enabled. Settings and personal records stay on your device.

## How to play

Pick **Finn** in the red parka or **Mira** in teal at the lodge, choose a **board** for wide, flowing lines or **skis** for quicker turns, and take one of the painted boards to the snow. The game remembers your choices on this device.

| Board | |
| --- | --- |
| **Endless** | Three chances and no finish line. Ride for distance and score. |
| **Daily** | One mountain a day, the same for everyone, by the UTC date. Your best on it is kept on this device; there is no online leaderboard. |
| **Zen** | Nothing ends the ride. |
| **Tricks** | 1.5 km of kickers and logs, with bronze, silver and gold medals. |

| Action | Keyboard | Touch | Gamepad |
| --- | --- | --- | --- |
| Carve | A / D or left / right arrows | Drag sideways across the slope | Left stick |
| Tuck | W or up arrow | By itself, running straight | Right trigger |
| Brake | S or down arrow | Hold a turn | Left trigger |
| Jump | Space | Tap | South button |
| Spin (in the air) | A / D | Drag sideways | Left stick |
| Backflip (in the air) | S | Tap, on a high jump | Left trigger |
| Grab (in the air) | W, with A / D to choose | Press and hold, then lean the thumb to choose | Right trigger + left stick |
| Pop off a kicker / log | Space on the lip / while sliding | Tap on the lip / while sliding | South button |
| Balance on a log | A / D; S steadies | Drag gently | Left stick; left trigger steadies |
| Boardslide / ski slide | W on a log | – | Right trigger on a log |
| Pause | Escape or the pause button | Touch the top edge, then the pause button | Start / Menu button |
| Step into a cabin | E, or select the plank | Tap the plank | North button |
| Photo mode | P, or from the pause board | From the pause board | From the pause board |
| How to play | H | From the pause board | From the pause board |

A ride keeps the screen clear: no buttons, hints or key guides over the snow. On a touchscreen the only drag is sideways. Speed follows from the line you take, faster straight down and slower through a held turn. Two boards hang from the top edge: distance, speed and your chances on the left, score and flow on the right. News gets one board over the rider. On a phone they are drawn up while you ride; touch the top edge to see them. Settings, photo mode, help and your goals are on the pause board. Settings cover graphics, picture style, camera, light, weather, lens effects, music and effects volume, vibration, and motion. The game lowers its internal resolution by itself when frames run long and restores it when they settle; choose lower graphics if your device still struggles.

Each run begins in a cleared starter lane to give you a moment to find the controls. Braking slows the ride; it does not stop the downhill motion.

### Riding well

A turn held on its edge stores energy. Change edges at the right moment and it comes back as a push down the hill. Hold on and the edge bites deeper and slows you down; it never lets go by itself. A board stores more, skis turn quicker.

**Flow** fills the two ski tracks under your score as you ride well: linked turns, flags, close passes and clean landings. It multiplies your score by up to ×4. Turns and flags carry it well past half; the rest takes lips, logs, tricks and close passes, and doing the same thing twice in a row brings half as much. Braking, skidding and drifting drain it, and a fall empties it.

**Flags** mark a good line. Each one taken in a row is worth more than the last, up to 200 points. Leave one behind and the line starts over.

The trail is laid out in pieces to read and ride: trees and boulders in midstream, rows to weave through, trunks to jump. There is always a way through, about two seconds of it in view at riding speed, and the pieces close up as you get further down. Every mountain also has wind lips to launch from and fallen logs to slide, so tricks work in every mode. Zen keeps the lips, logs and flags and leaves out the obstacles.

**Goals** come in sets of three, rated like trails from green to double black. They carry over from run to run, and finishing a set opens the next.

### The tricks course

Jump at the kicker lip for extra height. A precisely timed **perfect pop** is stronger than an early one, and a short late-input window catches a press just after the lip. A jump pressed just before touching down is buffered; holding the button does not make the rider hop repeatedly.

In the air, your controls work on the trick while your flight keeps its momentum. Hold tuck to grab: neutral gives **Indy** on a snowboard or **Safety** on skis, left gives **Melon** or **Japan**, and right gives a **Tail grab**. The rider's hands and body move into the selected pose. Release the grab and the turn before landing to spot the snow. Small rotation errors settle naturally; a sideways landing is **sketchy**, a well-aligned one is **clean** or **stomped**, and an unfinished flip is a bail. Half turns can land switch and carry that stance into the next trick.

Logs have a balance meter. Steer gently toward the centre, brake to steady yourself, or tuck for a more valuable boardslide or ski slide. Jump off the log to add an aerial finish. A spin onto the log, the slide and the pop off are one continuous scored trick. Sliding off balance is recoverable, with a sketchy landing.

The strip of felt over the rider shows what you are building; points bank on a safe landing. Fresh combinations grow your multiplier and earn a variety bonus. Repeating any of the last four combinations pays less, and repeated clean tricks hold the multiplier instead of increasing it. You have **11 seconds on the snow** to connect the next trick; the timer waits while airborne, sliding, paused or taking a photograph. A bail or expired chain leaves already banked points intact.

A board names the next feature and the next medal. Results include your best trick, highest multiplier, clean landings and variety, with a concrete suggestion for the next run. Six persistent skills reward clean technique, perfect takeoffs, log distance, variety and flow. The local journal keeps separate ski and snowboard scores; the endless-distance record stays independent.

### Come in from the cold

Select **Walk around** at base camp, or start walking with **WASD** or the **arrow keys**. Drag to look around and use the wheel to zoom. Press **E** beside an object to use it. You can also click a spot on the floor or select the cat, mug, fire, gear or door to walk there. **Q** switches between the room and a cutaway looking down on the lodge and creek. **Esc** opens the menu.

On a touchscreen, tap to walk or interact. Drag on the left to move and on the right to look around. On a gamepad, use the sticks to walk and look, then press the south button to interact.

On the mountain, follow the lanterns to a refuge. Press **E** when you see the door prompt, tap it or glide gently onto the porch. Your descent waits while you explore. Warm up to restore one missing chance, drink cocoa for 60 style points, pet the cat or change gear. Use the door to resume the ride, or choose **Ride on** in the refuge menu. Each refuge is available once per descent.

### A little room to recover

Endless and Daily descents begin with **three chances**, the lanterns under your distance. A collision blows one out and slows your rider, with **2.6 seconds of protection** to find your line again. You keep your distance and score. Ride **300 clean metres** to win one back: the dark lantern fills with light again as you go. A collision with your last chance ends the run; **Zen** remains an unlimited ride.

### A wider mountain

The camera looks down from **overhead** by default. **Panorama** is a low perspective with distant mountains and sky, available in the settings and in photo mode. Both views use the same controls and collision rules. Reduced motion disables speed framing and softens drifting accents; neither camera rolls or bobs with jumps.

The five regions now have distinct terrain: sheltered pine trails, broad powder meadows, level frozen lakes in the glacial basin, exposed granite shoulders, and quiet cabin clearings. The protected central riding line stays gentle as the surrounding land rises. The panorama extends beyond the playable slope without adding collision obstacles or growing the simulation window.

### Light, snow, and the lens

Left to itself, the mountain moves through a full day as you descend. A descent begins in the last rose light of dusk with the lanterns lit, and the first lap of the five regions rides on through moonlit meadows and an aurora over the glacial basin to a rose dawn and first light. The second runs from a golden morning through clear alpine light, a glacial afternoon and highland flurries to an amber sunset. The sun stays low, as it does in an alpine winter, so shadows are long and blue and the snow glitters.

The lodge renders at display resolution. A [baked lightmap](docs/lodge/art-direction.md#baked-lighting) holds the shadows of the furniture, soft lamplight and reflected firelight. Daylight changes through the windows, the fire flickers and the riders and tabby cast moving shadows.

The mountain is drawn at the resolution of your screen, up to 1,080 rows on high quality and 1,440 on ultra. Corduroy follows the run into drifts shaped by the wind. Tracks cut into the snow and throw up edges, spray casts its own shadow, and shadows soften the further they fall. Ice cracks and feathers at the shore, and granite stands in slabs with snow on every ledge. For the older look on a coarse grid, choose **Pixel art** as the style in the settings.

Open the settings to stay in one moment instead: alpine day, golden hour, blue hour, or **moonlit night**. Pair it with automatic regional weather, clear air, light flurries, or **snowfall**. Night keeps the slope readable with cool ambient moonlight, a softly lit rider, and warm windows and trail lanterns. These are visual choices: terrain, handling, collision rules, and the daily seed stay the same.

Lens strength controls bloom, warm halation, subtle flare, soft focus at the edge of the frame, and the film treatment. Optical effects also include light shafts through valley mist and ambient shading where trunks and boulders meet the snow; switch them off for a cleaner view. Reduced motion softens moving visual accents and limits drifting particles. Snowfall is layered and bounded by the selected graphics quality.

### Sound and score

Endless Slope has an original instrumental score and a full layer of recorded sound. Base camp has a calm piano and strings theme. The fire crackles louder as you walk closer. Endless and Daily descents alternate between two flowing downtempo pieces, and Zen has its own beatless ambient piece. Pieces crossfade when you change mode and loop seamlessly on long runs. Pausing softens the music instead of stopping it.

On the slope, wind and air rush build with speed and tuck. Your edge sounds different on packed snow, fresh powder, and ice. Jumps, landings, spins, close calls, flags, stumbles, braking, new regions, and photographs each have their own sounds. Flags in a row climb a small scale. Most sounds have several takes, so they vary from one moment to the next.

Choose **Sound** in the settings to switch everything on or off, then set **Music** and **Effects** volumes separately. The sound button at the top of the screen mutes everything; on a phone, use the settings on the pause board while riding. Browsers start audio only after you interact with the page, so the score begins on your first tap, click, or key press.

## Photo mode and shared mountains

Press **P** during a run or open photo mode from the pause board. The mountain holds still while you compose. Choose either camera, adjust framing, exposure, regional palette, time of day, weather and lens strength, drag to pan, then save a PNG without the interface. Photo choices are temporary; leaving restores your riding conditions.

Share a particular world with a URL such as [this seeded mountain](https://matt-wesney.github.io/Endless-Slope/?seed=1234). Seeds are integers from 1 through 2147483646. Daily Mountain always uses its daily seed instead.

The **Share this mountain** action on the results screen copies a link to the same terrain. It shares the seed, not your local records.

## Offline play and updates

After a successful online visit, the service worker caches the complete app, including its terrain worker and about 10 MB of music and sound, for later offline visits. Offline play requires HTTPS or localhost and a browser that supports service workers. Downloaded photographs and records remain on your device.

Each release uses a separate, complete cache. Installation fetches fresh files instead of reusing older HTTP-cache responses. A new release downloads in the background while the game is open and takes over when it is complete, so the next refresh shows it. If you have just opened the lodge and touched nothing, it reloads by itself; otherwise the lodge menu offers **Update ready**. A ride is never interrupted: an open page can still reach the files of the release before. The lodge menu shows the version; the deployed `release.json` identifies its source commit.

## Run locally

Node.js 22 or later is required for development tooling; the published game needs only a browser.

```sh
npm start
```

Open http://localhost:4173. The development server binds to `127.0.0.1` and serves only runtime files. For intentional testing on your own LAN, run `HOST=0.0.0.0 npm start`.

```sh
npm test
npm run build
```

The build creates a clean `dist/` containing the browser app, assets, license, `.nojekyll`, and `release.json`. It checks relative module references, manifest icons, and the complete versioned offline shell before replacing a previous successful build. Repository internals, development tools, tests, dependencies, and screenshot artifacts are excluded.

## Browser verification

Run the same browser checks locally when reviewing changes to rendering, gameplay, or the interface. The visual-review workflow also runs them for relevant pull requests; deployment remains a separate workflow.

For the same staged build and repository subpath used by GitHub Pages:

```sh
npm install --no-save --package-lock=false playwright@1.56.1
npx playwright install chromium
npm run build
STATIC_DIRECTORY=dist BASE_URL_PATH=/Endless-Slope/ npm run test:browser
```

The browser tests exercise the shipped files under `/Endless-Slope/` and save screenshots in `artifacts/`. The main run plays every mode, rides to a refuge cabin, steps inside and returns to the descent. The cabin review checks room lighting, material isolation and responsive action panels. The park review rides and lands a real keyboard grab, checks records and journal persistence, and stresses long trick names and results in four desktop and touch layouts. The scenic suite renders fixed shots across all five regions, both cameras, lighting and snowfall, frozen photo roundtrips, mobile layouts, and the world edges. It also checks foreground geometry coverage from the actual depth buffer. Chromium runs with software WebGL in CI. This checks browser behavior and rendering correctness; it does not establish real-device frame rates or coverage of every graphics driver.

The upgrade test exercises a release transition with a deliberately fresh HTTP cache. It checks that the old open client keeps its coherent shell while the new offline cache receives current files, and that saved data survives activation.

## Publishing to GitHub Pages

The repository's established Pages address is **https://matt-wesney.github.io/Endless-Slope/**.

The **Verify and publish** workflow runs Node tests, JavaScript syntax checks, and a production build on pull requests targeting `main` and pushes to `main`. Only a passing `main` revision deploys. The same build job uploads `dist/` for Pages, and main deployments are serialized. Feature-branch pushes do not trigger a duplicate verification run.

The **Game visual review** workflow checks pull requests that change the game, artwork, interface, or browser tests. Four independent jobs review cabin/material rendering, the desktop and mobile gameplay walkthrough with offline upgrades, fixed mountain scenery, and park riding with journal persistence and responsive feedback. They save screenshots and a preview build for review, use bounded software-WebGL timeouts, and never deploy. This keeps a slow gameplay walkthrough from hiding terrain, cabin or park results. The **Optional browser review** workflow remains available for manually requested full reruns. The live smoke script remains available for explicit troubleshooting.

For each runtime release:

1. Update `package.json`, the displayed build version, and the service worker cache name together.
2. Include every new runtime module and asset in the service worker's complete shell.
3. Review the change and pass verification before merging to `main`.
4. Wait for the Pages job to complete, then check the live app and `release.json` against the deployed commit.

The workflow uses the existing Pages settings and respects environment protection rules. GitHub's references: [custom Pages workflows](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages) and [publishing sources](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site).

## Architecture and scope

- `src/world.js`: seeded chunk generation, heightfield and surface model, fixed-step movement, collisions, and tracks.
- `src/renderer.js`: WebGL 2 renderer. Scene-referred lighting with exposure keyed to the snow, multisampled high-range targets with an eight-bit fallback, two stable shadow cascades with contact-hardening penumbrae, instanced sprites, and adaptive resolution.
- `src/shaders.js`: snow, ice, granite and canopy shading, the analytic sky with its far ranges, stars and aurora, and the optical passes.
- `src/post.js`: ambient obscurance, light shafts, bloom, the filmic develop, and the way to the screen: a clean enlargement, or the pixel-art grid.
- `src/weather.js`: the ten moods of the mountain's day, explicit light and weather, and their continuous blend.
- `src/thumb.js`: riding by touch, with a sideways drag, a tap and a hold.
- `src/camera.js`: steady panorama perspective and overhead orthographic views, responsive framing, and frozen photo composition.
- `src/landscape.js`: seeded mountain ranges, stitched distant terrain, and lightweight forest silhouettes.
- `src/sculpt.js`: a small modelling kit of smooth surfaces (balls, rounded blocks, lathes, limbs, rings, ropes) with normals taken from their own shape.
- `src/scenery.js` and `src/assets.js` model the forest, granite, cabins, lanterns and flags.
- `src/rider-model.js` sculpts both riders and their gear. `src/rider.js` poses the joints for carving, walking, grabs, sitting and cabin interactions.
- `src/lodge.js` handles entry, movement, collision, pathfinding and the two cameras.
- `src/lodge-model.js` builds the interior and grounds. `src/lodge-renderer.js` and `src/lodge-shaders.js` draw them with material maps, firelight, shadows, steam and snow.
- `tools/lodge-bake/` traces the room on GitHub Actions. `src/lodge-light.js` reads the resulting UVs and lighting from `assets/lodge/lighting.bin`.
- `src/chunk-stream.js` and `src/terrain.worker.js`: bounded terrain prefetch in a module worker with a deterministic synchronous fallback.
- `src/mountain-life.js`: sparse furnished trail stops, route maps, grounded bootprints, scenic skiers and their separate track layer.
- `src/park.js`: course chapters, feature geometry, named tricks and landing grades.
- `src/park-ui.js` and `src/park-progress.js`: live trick feedback in every mode, medal targets, post-run coaching and the local skills journal.
- `src/goals.js`: ten sets of three goals that carry over from run to run.
- `src/features.js`: the wind lips and fallen logs found on every mountain.
- `src/trail-map.js`: remembers the line of a run in bounded memory and draws it for the results board.
- `src/audio.js`: Web Audio mixer, crossfading music decks, speed- and surface-driven ambience loops, and varied one-shot sounds.
- `src/app.js`: input, game states, sound scenes, persistence, and interface integration.
- `assets/audio/`: the score (`music/`) and sound effects (`sfx/`), encoded as MP3.
- `tools/build.mjs`: allowlisted static packaging and release provenance.
- `styles.css`: the layout of every screen, with its own arrangement for wide, tall, short and very small windows.
- `src/dress.js` and `src/hours.js`: put the interface in the light it hangs in, the fire in the lodge and the hour on the mountain, and let the boards over the ride swing in the turns.
- `assets/ui/`: the wood, rope, felt, paper and lanterns of the interface, and its two typefaces.
- `tools/workshop/`: where those are made. Python scripts model and paint each piece, Blender's path tracer lights it on GitHub Actions, and `pack.py` writes the WebP files.
- `tools/ride-sim.mjs`: rides thousands of simulated descents to measure how the game plays.
- `tools/hearth/`: the source of the pixel typeface used until 0.16. It is no longer part of the game.

The living mountain includes five blended regions, procedural conifers, clearings, selectable weather and time of day, terrain-space snow tracks, powder spray, layered snowfall, cabin smoke, articulated riders, air tricks, near misses, flow and goals. Furnished trail lay-bys hold timber benches, route maps, parked skis, a flask and cup, a draped scarf, or a patrol toboggan. Bootprints lead in from the trail. Faint older ski lines and a few other skiers give the descent a sense of everyday mountain traffic. Scenic skiers use continuous seeded routes, leave their own tracks, and hold still in photo mode and with reduced motion. Refuge cabins have glowing windows, frosted sills, shutters, stacked firewood, roof snow, and icicles, and can be entered. Trail lanterns, stepping stones, a snowman by each cabin, signs, and small cairns add detail without adding collision hazards. Terrain, snow, lighting, and movement are stylized real-time approximations. Snow tracks do not simulate full snow volumes.

**0.18.0** makes the mountain rideable for people. The overhead view shows half as much snow again below the rider, runs start slower and gather pace with distance, and a tap on the keys is a small correction instead of a lurch. Edges no longer break loose by themselves, trees have to be touched to count, and the way through is wider. Messages over the rider are one slim line.

**0.17.2** brings new releases in with an ordinary refresh. The game no longer has to be closed first.

**0.17.1** takes the up and down drags out of the touch controls. You steer sideways and tap to jump; running straight speeds you up and a held turn slows you down. In the air, tap to flip and hold to grab, and neither can cost you the landing. The thumb marker, the hint line, the key guide and the on-screen buttons are gone from the ride. How to play has the controls.

**0.17.0** rebuilds the interface, the riding and the picture.

- **Interface.** Everything you press or read is now something the lodge could have made. Painted boards on ropes lead to the snow, pine planks do the rest, and two snowy boards hold the figures over the ride. Three lanterns are your chances, and a fall blows one out. A run ends at a notice board with your line drawn on a painted piste map. How to play is a ski-school poster that shows every move along one line, and the app has a new icon carved in the same workshop. The colours come from frames of the game, and outside the wood takes the light of the hour. Settings, photo mode and goals are on the pause board. Every screen has its own layout for wide, tall and small windows.
- **Riding.** Turns store energy and pay it back when you change edges. Flow multiplies the score in Endless, Daily and Zen. Flags are worth more in a row, close passes pay by how close they were, and wind lips and fallen logs bring tricks to every mode. Endless and Daily now have trees, boulders and trunks in the lane, laid out in pieces with a way through each. Ten rated sets of goals carry over from run to run.
- **Picture.** The mountain is drawn sharp, at the resolution of the screen. Snow, ice, granite, tracks, spray, sky and all ten lights of the day are redone, and so are the forest, the cabins, the cable cars and the wood around the lodge. Finn and Mira have new legs, boots and bindings, and in a grab the hand closes on the edge of the board or ski.
- The old pixel picture is a choice in the settings. Records and settings from earlier versions are kept.

**0.16.0** adds 54 Sound recordings and variations to the effects mix. Ski runners and snowboard rumble respond to edge pressure. Passing obstacles pan to the side of the rider, lift cables grow louder near crossings, and local weather changes the wind and snowfall. The lodge has footsteps, gear, cocoa and cat sounds. Use the effects slider to adjust these layers independently of the score.

**0.15.0** adds gondola crossings above the runs, blue ice towers in the Glacial Basin, frozen cascades in Granite Pass and villages with lit chalets and copper steeples. Follow the broad groomer passes down the piste. The lift cars pause with the game and stay still with reduced motion.

**0.14.0** gives Finn and Mira independent ski edging, distinct heel-side and toe-side snowboard turns, downhill goggles, and tracks that reflect their stance and braking.

**0.13.0** bakes the lodge lighting on GitHub Actions. One lightmap serves base camp, refuge cabins and the cutaway, including offline visits.

**0.12.0** adds a playable rider in a teal parka and berry knit cap. Swap riders at base camp to see each one up close. Both can walk, ski and snowboard with the same handling and scoring.

**0.11.0 — Whispering Pines** puts the rider inside a walkable lodge at base camp and at each refuge. A new articulated rider wears a quilted red parka, knitted cap and canvas pack. The camera follows on foot or lifts above the rafters. The lodge materials, fonts and fire audio work offline.

**0.10.1** keeps the desktop keyboard guide specific to the selected mode, correcting an overlap caught in the live deployment photograph. Browser and live-site checks now explicitly verify the appropriate guide. The complete offline shell receives the correction as a new release.

**0.10.0 — Living Mountain** brings the pending cabin, wind-built snow and granite work together with winter ecology, lived-in trail stops, other skiers, expressive tricks, a local skills journal, and a corrected adaptive resolution governor. Park results no longer overwrite the endless-distance record; landing into an obstacle cannot bank a trick. Browser review covers production rendering, full gameplay, offline upgrades, and mobile park feedback.

**0.9.0 — Mountain Form** adds real wind-built snow banks, scoured hollows, and broad oblique granite buttresses and gullies to the seeded mountain. Snow deposition softens the rock exposure, jointed rock faces follow the terrain's geological strike, and a denser near-to-far transition keeps those landforms legible in both cameras. The established central riding line, park features, frozen creek and glacial apron retain their original geometry; off-trail elevations have changed, so earlier off-trail runs are not physically identical. The complete offline shell is versioned together with the app. This combined release also includes the Alpine Refuge interior rebuild: an explicitly material-assigned timber cabin, open stone hearth, warm interior lighting, revised furniture and a relaxed warming pose. The room and mountain share the renderer but reset their material and exposure state on each transition.

**0.8.2** redraws the tricks course icons so they match the rest of the icon set.

**0.8.1** clears the screen while you ride on a touchscreen. The figures and buttons show for the first seconds of a run, return for a moment when you lose or regain a chance, and come back whenever you touch the top edge of the screen. A preference keeps them on for riders who want them.

**0.8.0 — Tricks Course** adds a park of snow kickers and log rails. Spin, backflip and grab in the air, slide the rails, chain different tricks together and ride for a bronze, silver or gold medal. It brings two new pieces of music, new sounds for launches, landings, rails and medals, and new icons.

**0.7.2** takes the buttons off the snow on touchscreens. You ride by gesture: drag sideways to carve, push up to tuck, pull down to brake, tap to jump. A small marker appears under your thumb only while it is down. The on-screen buttons remain as a preference.

**0.7.1** is a pass over the interface on phones. Every screen was laid out again for small screens and checked with very large numbers, so a long descent or a high score no longer runs off its panel. While riding, a phone shows a smaller display that leaves the slope clear. When a new release has been downloaded, base camp offers it with one tap instead of waiting for the game to be closed.

**0.7.0 — Alpenglow** rebuilds how the mountain is lit, modelled and drawn. Light is computed in a high dynamic range and developed through a filmic curve, with soft shadows that are crisp at the trunk, then the picture is set down as pixel art that holds still as the camera moves. Firs are tiers of narrow boughs with snow settled wherever they face the sky; cabins, lanterns, riders and stones are sculpted from smooth forms. Snow has wind-drifted relief, crystals that glitter, carved tracks, and cyan in its penumbrae; ice is glacial turquoise with wandering fractures; granite breaks into real outcrops. The sky gains far ranges, sunlit cloud, a Milky Way and an aurora, and automatic light follows a whole day, beginning in the rose light of dusk with the lanterns lit. Base camp is now a lodge seen from above with its roof lifted away, beside a creek and a lantern-lit path, and the refuge cabins along the trail can be entered to warm up, drink cocoa and meet the cat. The interface is the inside of that lodge, drawn in the same pixels as the picture: a hanging sign, log-framed parchment boards, brass and amber glass for the thing to press, carved wooden tiles, and an original pixel typeface. Rendering stays deterministic in Photo Studio, and the offline shell includes the new modules.

**0.6.0 — Alpine Sound** adds an original score for base camp, the descent, and Zen, plus recorded wind, edge, and impact sounds that follow your speed, the snow surface, and every jump, landing, and marker. Preferences have separate music and effects volume. The offline shell now includes the audio, and the service worker answers byte-range requests so music streams offline.

**0.5.1** ensures a new offline release fetches current files instead of copying an older revision from the browser's HTTP cache. It preserves open descents and saved data while the new shell waits to activate.

**0.5.0 — Into the Alps** added the Alpine panorama, world-anchored mountain ranges, a sky that follows the light and weather, open powder meadows, level glacial lakes, exposed granite, and temporary camera choices in Photo Studio. Distant geometry joins the physical slope at every boundary vertex, with bounded worker prefetch and a deterministic fallback. The release updates the complete offline shell.

**0.4.0 — Alpine Reverie** introduced sculpted spruce and granite, pitched cabin roofs, contoured equipment, snow relief and ice highlights, softer shadows, and smoother rendering. **0.3.0 — Into the Wilderness** added richer atmosphere and a more forgiving ride. Future work can build on this landscape with richer carving animation and personal ghosts.

### Interface

Everything on screen is something the lodge could have made. Painted boards lead to the snow, pine planks do the rest, dark oiled timber holds what you read, and paper keeps what you have done. A lit lantern is a chance you still have, or a setting that is on.

The colours were measured in frames of the game: the timber, fire and plaid of the lodge, and ten hours of light and shade on the snow. In the lodge the interface is lit by the same fire as the room. On the mountain it takes the light of the hour, so a board is rose at dusk and blue under the moon.

The lettering is Lodge Sign, a changed version of [Ranchers](https://fonts.google.com/specimen/Ranchers) by Pablo Impallari and Brenda Gallo with a wider word space. Everything that is read is set in [National Park](https://github.com/benhoepner/National-Park).

## License

The source is licensed under [AGPL-3.0](LICENSE). The lodge uses [CC0 materials from Poly Haven](https://polyhaven.com/license) and the interface uses two typefaces under the SIL Open Font License: Lodge Sign, made from [Ranchers](assets/ui/ranchers-license.txt), and [National Park](assets/ui/national-park-license.txt). See the [lodge art notes](docs/lodge/art-direction.md) for the individual sources, licenses and concept frames. The music was composed for this project with Suno, and the sound effects were generated for it with ElevenLabs.
