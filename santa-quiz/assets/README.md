Painted art overrides, generated from prompts/gemini-art-prompts.md.

None are required: any missing file falls back to the built-in
code-drawn pixel art for that slot (see js/images.js). Resize each image to
the exact pixel size the game draws it at, so nothing is stretched:

  320x240  title, stable_backdrop, ending_{perfect,win,cancelled}
  280x220  santa_{jolly,laugh,worried,despair,cheer}
  312x118  reindeer_<name>_{asleep,awake}  (dasher dancer prancer vixen
           comet cupid donner blitzen rudolph)
