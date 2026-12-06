Evently Poster & Hero Images
============================

Drop your own JPEG/PNG images into the paths below to customize event artwork.
If any image file is missing or fails to load, Evently automatically falls back
to a gradient placeholder card with the event's initials.

Hero Banner:
- public/hero/hero.jpg                  -> Full-width Home Page hero background

Event Posters (used by `poster_url` in src/mock/data.js):
- public/posters/sufi-night-live.jpg       -> Event #1: Sufi Night Live: Echoes of Maati
- public/posters/neon-monsoon.jpg          -> Event #2: Neon Monsoon Electronic Tour
- public/posters/chai-chaos-punchlines.jpg -> Event #3: Chai, Chaos & Punchlines
- public/posters/howrah-twilight-jazz.jpg  -> Event #4: Howrah Twilight Jazz Collective
- public/posters/midnight-monsoon-play.jpg -> Event #5: The Midnight Monsoon Play
- public/posters/analog-cyanotype-lab.jpg  -> Event #6: Analog Film & Cyanotype Lab
- public/posters/indipop-unplugged.jpg     -> Event #7: IndiPop Unplugged: Monsoon Diaries
- public/posters/deccan-sound-fest.jpg     -> Event #8: Deccan Sound & Craft Festival
- public/posters/bollysynth-rooftop.jpg    -> Event #9: BollySynth Midnight Rooftop
- public/posters/classical-raag-synth.jpg  -> Event #10: Classical Raag & Modular Synth

How to swap an image:
1. Overwrite the corresponding `.jpg` file in `frontend/public/posters/` (or `frontend/public/hero/`), OR
2. Update the one-line `poster_url` property on that event in `frontend/src/mock/data.js`.
