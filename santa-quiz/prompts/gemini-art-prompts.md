# Gemini art prompts — Santa's Wake-Up Call

The game runs with code-drawn pixel art and works with no images at all.
These prompts get Gemini to make painted **16-bit-style** replacements. Save
each image into `assets/` under the exact filename listed, and the game uses
it automatically instead of the built-in drawing (see `js/images.js`). There's
nothing to wire up, and you can add them one at a time.

## Before you generate anything

**Style anchor**: paste this at the start of every prompt below so every
image looks like it belongs to the same game:

> Cosy painterly 16-bit-era console game cutscene art, in the visual
> tradition of Secret of Mana, Chrono Trigger and A Link to the Past box art
> — NOT flat 8-bit blocks, NOT a vector "retro" cartoon, NOT a smooth modern
> digital painting. Hand-placed pixel shading with soft dithered gradients,
> warm candle and lantern light against cool moonlit snow-blue, confident
> silhouettes, a storybook Christmas Eve mood that's funny and warm rather
> than saccharine. Rich but disciplined palette of deep reds, pine greens,
> honey-gold lamplight, warm wood browns and night blues. No modern UI
> elements, no readable text or lettering anywhere in the image, no
> photorealism, no 3D render look.

**Ask Gemini for the closest supported aspect ratio, then crop/resize to the
exact pixel size listed:**

| Asset type | Ask Gemini for | Then resize/crop to |
|---|---|---|
| Title / stable backdrop / endings | `4:3` | 320×240 |
| Santa portraits | `4:3` (or `1:1` and crop) | 280×220 |
| Reindeer stall banners | `16:9`, then crop top and bottom to widen it further | 312×118 (~2.6:1) |

Use **nearest-neighbour** resizing (often called "pixelate"), not
bicubic/smooth, so the pixel art stays crisp instead of looking like a
shrunk photo.

**Keep the reindeer consistent.** Generate each reindeer's *asleep* banner
first. Then, in the same Gemini chat, ask it to **edit that image** so the
same reindeer is awake (prompt below). Editing keeps the same animal, stall
and lighting, which makes the wake-up land on screen.

**Leave room for the nameplate.** The game draws the reindeer's name in a
small plaque at the top centre of every stall banner, so keep the top-centre
strip free of important detail.

---

## 1. Title screen — `assets/title.png`
**Aspect:** 4:3 → 320×240

> A snowy North Pole Christmas Eve night seen from outside a cosy wooden
> reindeer stable. The stable sits right of centre with a thick snow-laden
> roof, one small window glowing honey-gold, and a few comic sleepy "z"
> shapes of frosted breath drifting from a gap in the boards (shapes only,
> no letters). Santa's red-and-gold sleigh is parked in the snow at left,
> piled high with wrapped presents, harness lying slack with no reindeer
> attached. Snow-covered pine trees, gently falling snow, a full moon low
> on the right, deep blue starry sky. Keep the top third of the image
> mostly open sky, because a logo will be overlaid there. No characters.

## 2. Stable backdrop — `assets/stable_backdrop.png`
**Aspect:** 4:3 → 320×240

> The inside of a cosy wooden reindeer stable at night, used as a
> recurring background behind dialogue. Warm plank walls, a heavy roof
> beam hung with a pine garland and red and gold baubles, a frosted window
> upper-right showing falling snow and a crescent moon. Straw on the floor,
> a hay bale lower-left, a row of empty stalls fading into shadow. Warm
> lantern glow from off-frame, cool moonlight through the window. Empty
> foreground and centre, no characters: this is a background plate, and
> Santa's portrait and text boxes will be laid over the middle.

## 3–7. Santa portraits (five moods)
**Aspect:** 4:3 (or 1:1 cropped) → 280×220

Shared base: paste this, then add the one mood line under it:

> Painterly 16-bit character portrait of Santa Claus: head and upper
> shoulders, facing camera, filling most of the frame like a JRPG
> dialogue-box portrait. Classic red velvet coat and hat with white fur
> trim, a huge soft white beard and moustache, rosy cheeks, round
> gold-rimmed spectacles pushed up on his forehead, kind crinkled eyes. An
> original, warm, slightly comic take on Santa, like a beloved game
> character, not a greeting-card painting and not modelled on any film or
> advert's Santa. Plain dark warm stable-wood background kept simple so
> the face reads clearly at small size, lantern light from lower-left.

- `assets/santa_jolly.png`: add **Jolly and expectant**. A warm closed-mouth smile and twinkling eyes, one eyebrow raised as if waiting for an answer.
- `assets/santa_laugh.png`: add **Belly laugh**. Head tipped back, mouth open mid-"ho ho ho", eyes squeezed shut into happy crescents, beard bouncing.
- `assets/santa_worried.png`: add **Worried**. Brows pinched upward, a nervous little "o" mouth, a bead of sweat at the temple, glancing sideways at a pocket watch held up near his face.
- `assets/santa_despair.png`: add **Despair, played for comedy**. Hat drooping over one eye, beard limp, eyes downcast, one tear, cheek squished against his own fist, the picture of a man whose Christmas is in ruins.
- `assets/santa_cheer.png`: add **Triumphant cheer**. Both fists raised, huge open grin, hat askew, sparkles of gold light around him.

## 8–25. Reindeer stall banners (asleep + awake, nine reindeer)
**Aspect:** 16:9, cropped wider → 312×118

**Asleep:** paste this shared framing, then the reindeer's own line:

> Wide painterly 16-bit cutscene banner: a single reindeer fast asleep in
> its own wooden stable stall, curled up on golden straw, head resting on
> its forelegs, eyes closed, comically deep asleep, a soft puff of frosted
> breath. Low wooden stall gate rails at either side, warm lantern light,
> cool moonlight edge. The reindeer lies a little right of centre, and the
> top-centre strip of the image is plain wall (a nameplate goes there). No
> text.

**Awake:** then, in the same chat, send:

> Edit this image: the same reindeer, same stall, same lighting, but now
> wide awake and springing to its feet. Head up, eyes bright, ears
> perked, antlers proud, the bell on its collar mid-jingle, straw flying
> up, little sparkles of gold light. Keep the top-centre strip clear.

Per-reindeer lines (each wears a collar in their own colour):

| Files | Add to the asleep prompt |
|---|---|
| `reindeer_dasher_asleep.png` / `_awake.png` | **Dasher**: lean and athletic, a sleek racer's build, sky-blue collar. Asleep mid-sprint pose, legs still twitching as if running in a dream. |
| `reindeer_dancer_asleep.png` / `_awake.png` | **Dancer**: graceful, long-legged, a pink collar, a scrap of party streamer still caught on one antler. |
| `reindeer_prancer_asleep.png` / `_awake.png` | **Prancer**: vain and glossy-coated, a gold collar, a tiny hand mirror on the straw beside her. |
| `reindeer_vixen_asleep.png` / `_awake.png` | **Vixen**: clever and sly-looking, a purple collar, a reddish fox-tinted coat. |
| `reindeer_comet_asleep.png` / `_awake.png` | **Comet**: a dreamer, a teal collar, a pale silvery streak in the mane like a comet's tail, a few faint stars glinting around the stall. |
| `reindeer_cupid_asleep.png` / `_awake.png` | **Cupid**: sweet and round-faced, a red collar with a small heart charm. |
| `reindeer_donner_asleep.png` / `_awake.png` | **Donner** ("thunder"): the biggest and burliest, broad shoulders, a storm-grey collar, snoring hard enough to rattle the stall boards. |
| `reindeer_blitzen_asleep.png` / `_awake.png` | **Blitzen** ("lightning"): wiry and electric, fur slightly on end, a yellow collar with a zig-zag pattern. |
| `reindeer_rudolph_asleep.png` / `_awake.png` | **Rudolph**: the youngest, smaller and fuzzier than the others, a green collar, and a round red nose glowing softly even in sleep. In the awake edit, the nose blazes bright red and lights up the whole stall. |

## 26–28. Endings
**Aspect:** 4:3 → 320×240. Keep the bottom quarter fairly plain: the game
lays the result text over it.

- `assets/ending_perfect.png`:
  > Triumphant Christmas Eve finale: Santa's sleigh soaring across a huge
  > full moon, pulled by all nine reindeer in pairs with a glowing red-nosed
  > leader at the front, a trail of golden sparkles behind. Snowy village
  > rooftops and pine trees far below with warm lit windows. Joyful,
  > sweeping, cinematic.

- `assets/ending_win.png`:
  > Christmas Eve, a happy but scrappy ending: Santa's sleigh taking off
  > late through a swirling snowstorm, the reindeer team visibly a couple
  > short, gaps in the harness, Santa holding his hat on and grinning
  > anyway. Wind-blown snow, dramatic but warm, a sense of "we made it,
  > just".

- `assets/ending_cancelled.png`:
  > Comedic, not sad or bleak: inside the dim stable, Santa slumped in a
  > battered armchair with his hat over his eyes, a cold mug of cocoa
  > beside him, reindeer snoring in heaps on the straw around him, sacks of
  > presents still piled by the door, all three stable lanterns dark with
  > wisps of smoke curling up. A single moonbeam through the window.
  > Storybook humour.

---

### Checklist
- [ ] title.png, stable_backdrop.png (320×240)
- [ ] santa_jolly / santa_laugh / santa_worried / santa_despair / santa_cheer (280×220)
- [ ] reindeer_{dasher,dancer,prancer,vixen,comet,cupid,donner,blitzen,rudolph}_{asleep,awake} (312×118)
- [ ] ending_perfect / ending_win / ending_cancelled (320×240)
