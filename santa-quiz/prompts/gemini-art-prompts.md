# Gemini art prompts — Santa's Wake-Up Call

28 images in total. The game works without any of them: each missing image
falls back to simple code-drawn art. Add them in whatever order suits you.
The ones that make the biggest difference are the **title**, the **five
Santas** and the **nine asleep reindeer**.

**Easiest route:** generate the images and send them to me at any size. I'll
crop, resize and drop them in. To do it yourself instead, see "Sizes" at the
bottom.

---

## How to use these

1. **Start every prompt with the style anchor below.** It's what keeps all 28
   images looking like one game.
2. **Make Santa once, then edit him.** Generate `santa_jolly` first. For the
   other four moods, stay in the same Gemini chat and ask it to *edit that
   image*. That keeps the same Santa, the same stable and the same camera.
3. **Same trick for each reindeer.** Generate the asleep version, then in the
   same chat ask for the awake edit.
4. **Leave the top third of every scene quiet** (dark rafters, plain wall).
   The game writes Santa's speech there, adventure-game style, as coloured
   text straight over the picture.
5. **No text in any image.** The game adds every word itself.

### Style anchor (paste at the start of every prompt)

> Hand-painted cartoon adventure-game art in the style of early-1990s
> LucasArts point-and-click adventure games. Rubbery, exaggerated,
> Warner Bros.-cartoon character design: huge heads, tiny feet, noodly limbs,
> big expressive eyes, squash-and-stretch poses. Warped, wonky perspective
> where nothing is square: doors lean, walls bulge, beams sag, floors curve.
> A saturated, slightly surreal palette of deep purples, teals, magentas and
> warm oranges rather than realistic colour. Painterly backgrounds with soft
> dithered shading, and characters with crisp dark outlines, as if
> hand-painted and reduced to a 256-colour VGA palette. Mischievous, goofy
> and funny. Original characters only, not taken from any existing game,
> film or advert. No text, letters, numbers or logos anywhere in the image.
> No user interface.

### Aspect ratios to ask Gemini for

| Images | Ask for |
|---|---|
| Title and the three endings | **4:3** |
| Everything else (story scene, Santa, reindeer) | **16:9**. The game trims a little off the top and bottom, so keep important things away from those edges. |

---

## 1. Title screen — `title`
*4:3*

> [style anchor] Exterior of a lopsided, cartoonishly crooked wooden reindeer
> stable at the North Pole on Christmas Eve night. The stable leans
> dramatically to one side, its snow-heaped roof sagging like a melted
> cake, a crooked chimney puffing a curly ribbon of smoke. One round window
> glows warm orange. Giant comic "Zzz" shapes made of frosty breath curl
> out of a gap in the stable boards (puffy cloud shapes only, not letters).
> In the foreground, Santa's sleigh is parked at a goofy angle in a
> snowdrift, piled impossibly high with wobbling presents, its harness
> lying slack with no reindeer. Curly cartoon pine trees, swirly purple and
> teal night sky, a fat crescent moon, snowflakes. The **top third of the
> image is open sky with nothing important in it**, because the game's logo
> goes there. The bottom fifth is plain snow.

## 2. Story scene — `scene_story`
*16:9*

> [style anchor] Inside the crooked wooden stable at night, the morning
> after a wild elf Christmas party. Nine cartoon reindeer are fast asleep
> in a tangled heap on the straw, legs sticking out at silly angles, one
> snoring with its tongue out, one wearing a party hat over one eye, one
> hugging a deflated balloon. Party debris everywhere: streamers draped
> from the antlers, a toppled punch bowl, a disco ball dangling from a
> sagging beam. One reindeer at the edge of the pile has a glowing red
> nose. Purple moonlight through a wonky window, a warm orange lantern
> glow. The **top third is shadowy rafters with nothing important in it**.

## 3–7. Santa (five moods) — `santa_jolly`, `santa_laugh`, `santa_worried`, `santa_despair`, `santa_cheer`
*16:9*

**First, `santa_jolly`:**

> [style anchor] Santa Claus standing in the middle of the crooked wooden
> stable, shown from the knees up, centred in the **lower two-thirds** of
> the frame. An original cartoon Santa: an enormous round belly, a big
> bulbous red nose, a gigantic cloud of a white beard that's almost bigger
> than he is, tiny round spectacles, rosy apple cheeks, a floppy red hat
> with a bobble that has a mind of its own, a red suit with a wide black
> belt and a big gold buckle. Behind him: straw on the floor, a hay bale,
> stall gates, a wonky window showing snow and moon, a pine garland with
> baubles sagging along a beam. **He looks jolly and expectant**: warm
> smile, hands on his belly, one eyebrow raised as if waiting for an answer.
> The **top third of the frame is dark rafters with nothing important in
> it**.

**Then, in the same chat, one edit per mood:**

- `santa_laugh`: "Edit this image: same Santa, same stable, same framing. He's now in a huge belly laugh, head thrown back, mouth wide open, eyes squeezed shut, belly bouncing, hat bobble flying up."
- `santa_worried`: "Edit this image: same Santa, same stable, same framing. He's now very worried, sweating bullets, eyes darting sideways, biting his nails, peering at a giant pocket watch."
- `santa_despair`: "Edit this image: same Santa, same stable, same framing. He's now in comic despair, slumped with his whole body drooping like a deflated balloon, hat flopped over one eye, beard limp, a single big tear, one hand dramatically on his forehead."
- `santa_cheer`: "Edit this image: same Santa, same stable, same framing. He's now leaping in triumph, both fists in the air, feet off the ground, an enormous grin, hat flying off, gold sparkles all around him."

## 8–25. Reindeer (nine, each asleep and awake) — `reindeer_<name>_asleep`, `reindeer_<name>_awake`
*16:9*

**Asleep (paste this, then that reindeer's description from the table):**

> [style anchor] One cartoon reindeer fast asleep in its own stall in the
> crooked wooden stable, curled up on golden straw in the **lower half of
> the frame**, slightly right of centre, snoring hilariously. Big floppy
> eyelids shut, a bubble of snot ballooning from its nose, a little puff
> of frosty breath. Wonky stall gates either side, a lantern glowing warm
> orange on a hook, purple moonlight. The **top third is dark rafters with
> nothing important in it, and the bottom-left corner is plain stall wall**
> (the game puts the reindeer's name there).
> This reindeer: [description]

**Awake (same chat, straight after):**

> Edit this image: same reindeer, same stall, same framing. It's now
> jolted wide awake, springing up on all four legs in a squash-and-stretch
> cartoon take: eyes popping huge, ears shooting straight up, straw
> exploding into the air, the bell on its collar mid-jingle, little stars
> and sparkles around its head. Keep the top third and the bottom-left
> corner clear.

| Reindeer | Description |
|---|---|
| `dasher` | **Dasher**: lean and lanky with ridiculously long legs, a racing stripe down his back, a sky-blue collar, and a sweatband on one antler. Asleep, his legs still twitch as if he's sprinting in a dream. |
| `dancer` | **Dancer**: graceful and theatrical, a pink collar, a frilly tutu, ballet ribbons tied to her ankles. Asleep, she's posed in an accidental mid-pirouette. |
| `prancer` | **Prancer**: vain, with a gleaming, perfectly coiffed quiff of fur, a gold collar, and a hand mirror on the straw beside her. Asleep, she's wearing a sleep mask. |
| `vixen` | **Vixen**: sly and clever-looking, with a reddish fox-tinted coat, a purple collar, and a little pair of spectacles. Asleep, an open book lies on her face. |
| `comet` | **Comet**: a dreamy space-cadet with a long swooshing silvery mane like a comet's tail, a teal collar, and tiny stars orbiting his head. |
| `cupid` | **Cupid**: round, cuddly and soppy, with a red collar with a heart charm, big rosy cheeks, and tiny heart shapes floating up instead of a snore cloud. |
| `donner` | **Donner**: an enormous barrel-chested bruiser with a thundercloud-grey coat, a grey collar, and stubby little antlers. Snoring so loudly the stall boards rattle and dust shakes from the beams. |
| `blitzen` | **Blitzen**: wiry and electric, with fur permanently standing on end as if he's touched a socket, a yellow collar with a zig-zag pattern, and a few crackles of static. |
| `rudolph` | **Rudolph**: the youngest, small and fuzzy with oversized ears and knobbly knees, a green collar, and a round red nose glowing softly even in sleep. In the awake edit, his nose blazes like a lighthouse and floods the stall with red light. |

## 26–28. Endings — `ending_perfect`, `ending_win`, `ending_cancelled`
*4:3. For all three, keep the **bottom quarter plain**: the game writes the result there.*

- `ending_perfect`
  > [style anchor] Santa's sleigh rocketing triumphantly across a giant full
  > moon, pulled by all nine cartoon reindeer in a stretched-out conga
  > line, with a little red-nosed reindeer at the front lighting the way.
  > Santa is whooping with one arm in the air and presents are flying out
  > of the sack. Below: a crooked snowy village with wonky rooftops and warm
  > windows. Swirly purple sky, a comet-trail of sparkles behind the sleigh.

- `ending_win`
  > [style anchor] Santa's sleigh lurching off into a wild snowstorm, the
  > reindeer team noticeably a couple short with empty harness straps
  > flapping, the remaining reindeer straining comically. Santa grips his
  > hat, wind blasting his beard sideways, grinning through gritted teeth.
  > Snow streaks diagonally across everything. Scrappy but happy, "we made
  > it, just."

- `ending_cancelled`
  > [style anchor] Inside the dark crooked stable: Santa slumped in a
  > battered armchair, hat over his eyes, a cold mug of cocoa balanced on
  > his belly. Reindeer snoring in heaps all around him, sacks of
  > undelivered presents piled by the door, three lanterns hanging dark
  > with curly wisps of smoke rising from them. A single moonbeam through
  > the window. Comedic, not sad: a cartoon "oh well" moment.

---

## Sizes (only if you're adding images yourself)

Resize with a normal smooth resize (not "pixelate"). The game draws each
image pixel-for-pixel at this exact size:

| Image | Crop to aspect, then resize to |
|---|---|
| `title`, `ending_*` | 320×240 |
| `scene_story`, `santa_*`, `reindeer_*` | 320×150 (crop a little off the top and bottom of the 16:9 image) |

Save as PNG in `santa-quiz/assets/` with exactly these filenames (e.g.
`reindeer_dasher_asleep.png`).

### Checklist
- [ ] title
- [ ] scene_story
- [ ] santa_jolly, santa_laugh, santa_worried, santa_despair, santa_cheer
- [ ] reindeer_dasher_asleep / _awake
- [ ] reindeer_dancer_asleep / _awake
- [ ] reindeer_prancer_asleep / _awake
- [ ] reindeer_vixen_asleep / _awake
- [ ] reindeer_comet_asleep / _awake
- [ ] reindeer_cupid_asleep / _awake
- [ ] reindeer_donner_asleep / _awake
- [ ] reindeer_blitzen_asleep / _awake
- [ ] reindeer_rudolph_asleep / _awake
- [ ] ending_perfect, ending_win, ending_cancelled
