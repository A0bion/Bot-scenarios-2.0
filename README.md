# Bot scenario book

A static page. No build step, no server code, no outside requests.

## Put it on GitHub Pages

1. Copy everything in this folder to the root of your repository, including the hidden `.nojekyll` file.
2. In the repository, go to Settings, then Pages. Choose "Deploy from a branch", your main branch and `/ (root)`.

You can also open `index.html` by double-clicking it.

## Add a scenario

1. Put the picture in `pics/`, named by number: `163.webp`. 520 by 780 pixels fits best.
2. Add a row to `scenarios.json` with the same fields as the others and `"n": 163`. `"tags"` takes as many tags as you like, spelled as in `assets/tags.js`.

That is enough for the page to show it. To give it a small, fast picture and a place in the painted edge as well, run:

```
pip install pillow numpy
python tools/refresh.py
```

The script writes `thumbs/` and three files in `assets/`: `edge.webp`, `tints.js` and `local-copy.js`. It never changes `scenarios.json` or `pics/`. Run it after editing a scenario too, because the double-click version reads `local-copy.js`.

## Change the tags

Names, icons, hover notes and order are all in `assets/tags.js`. Which scenario has which tag is in `scenarios.json`.

## Links you can share

- One scenario: `#s42`
- A filtered page: `?tags=Magical,Comedy`, also `q=`, `order=title`, `order=colour`, `view=text`

## Fonts

Mona Sans and Alegreya, under the SIL Open Font License (`assets/fonts/OFL.txt`).
