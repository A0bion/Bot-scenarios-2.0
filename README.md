# Bot scenario book

A static page. No build step, no server code, no outside requests.

## Put it on GitHub Pages

1. Copy everything in this folder to the root of your repository, including the hidden `.nojekyll` file.
2. In the repository, go to Settings, then Pages. Choose "Deploy from a branch", your main branch and `/ (root)`.

You can also open `index.html` by double-clicking it.

## Add a scenario

1. Put the picture in `pics/`, named by number: `378.webp`. 520 by 780 pixels fits best.
2. Add a row to `scenarios.json` with the same fields as the others and `"n": 378`. `"tags"` takes as many tags as you like, spelled as in `assets/tags.js`.

That is enough for the page to show it. To give it a small, fast picture and a place in the painted edge as well, run:

```
pip install pillow numpy
python tools/refresh.py
```

The script writes `thumbs/` and three files in `assets/`: `edge.webp`, `tints.js` and `local-copy.js`. It never changes `scenarios.json` or `pics/`. Run it after editing a scenario too, because the double-click version reads `local-copy.js`.

## Change the tags

Names, icons, hover notes, colours and order are all in `assets/tags.js`. The colour is one number from 0 to 360 (a hue), and the pill's light, dark and selected shades follow from it. Which scenario has which tag is in `scenarios.json`.

## The wheel

- Point at a page to lift it out, click to open it.
- Drag, scroll sideways or hold Shift and scroll to turn it. The arrow buttons and the arrow keys turn one page at a time.
- The strip underneath is the whole book. Click or drag on it to jump. Gold marks are saved scenarios.

A closed page is always at least 22 pixels wide, or 16 on a phone, however many scenarios there are. To change that, look for `thin =` in `assets/book.js`.

## Zooming in a card

Pinch on a touchpad to zoom, then move with two fingers in any direction. At the top or bottom edge the text scrolls on. The furthest zoom is `MOST =` in `assets/book.js`.

## Links you can share

- One scenario: `#s42`
- A filtered page: `?tags=Magical,Comedy`, also `q=`, `order=title`, `order=colour`, `view=text`

## Fonts

Mona Sans and Alegreya, under the SIL Open Font License (`assets/fonts/OFL.txt`).
