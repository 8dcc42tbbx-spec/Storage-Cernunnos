Painted art overrides (.jpg), generated from prompts/gemini-art-prompts.md.

None are required: any missing file falls back to the built-in code-drawn
art for that slot (see js/images.js). The canvas renders at 1920x1080
(480x270 logical, x4). Images are stored at:

  1920x1080 (16:9)  title, ending_{perfect,win,cancelled}
  1920x823  (21:9)  scene_story, santa_{jolly,laugh,worried,despair,cheer},
                    reindeer_<name>_{asleep,awake}  (dasher dancer prancer
                    vixen comet cupid donner blitzen rudolph)

21:9 scenes are drawn whole, full width, with the answer panel in the
64px strip underneath. Speech overlays the top ~25px (the rafters).

fonts/chewy.woff2 is the game's lettering (Apache 2.0, see LICENSE-chewy.txt).

orchestra/ holds the music's instrument samples: recordings from the
Versilian Studios Chamber Orchestra 2 Community Edition (CC0), as trimmed
and mapped by the tiny-orchestra project. See orchestra/CREDITS.md.
