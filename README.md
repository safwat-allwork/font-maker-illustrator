# Font Maker for Adobe Illustrator

A CEP panel for Adobe Illustrator that turns outlined letters into an installable OpenType font. It also reads existing fonts so you can edit their glyphs in Illustrator and write them back. It is built for Arabic and Latin lettering, and it ships as plain JavaScript and ExtendScript with no dependencies.

**Status: early, experimental (v1.4).** The font writer and reader were written and checked outside Illustrator. On Illustrator CC 2015.2, drawing glyphs into the document was still failing at the last report, so treat the Illustrator side as unfinished. Bug reports are welcome.

## The problem it solves

Print shops and lettering artists draw letters in Illustrator, then need a real font to type with. Doing that normally means a separate font tool. This panel keeps the workflow inside Illustrator: draw or select outlines, assign them to character slots, export a font.

## What it does

- Assign the selected outlines to a character slot, or distribute a selection across consecutive slots in order
- Set the baseline and height reference from a selected letter (Alef or "A")
- Import an existing font (TTF, OTF, WOFF, TTC) so its glyphs can be edited
- Open a glyph in Illustrator for editing, then save the edit back into the font
- Preview text in normal, lowercase and capital modes
- Save and reopen a project file
- Export an OpenType (CFF) font. The writer builds the CFF, cmap, head, hhea, hmtx, maxp, name, OS/2 and post tables itself.
- A connection check button that reports whether Illustrator answers

The panel labels are in Arabic (right to left).

## Requirements

- Adobe Illustrator CC 2015.2 or newer (manifest host range 16.0 and up)
- Windows for the install command below. On macOS, copy the folder by hand to `~/Library/Application Support/Adobe/CEP/extensions/` and set `PlayerDebugMode` to `1` for each `com.adobe.CSXS.<n>` (n = 5 to 13).

## Install (Windows)

1. Close Illustrator.
2. Open PowerShell inside this folder and run the command in `install/INSTALL.txt`. It copies the panel to `%APPDATA%\Adobe\CEP\extensions\FV-FontMaker` and turns on `PlayerDebugMode` for CSXS 5 to 13, which Illustrator needs for unsigned panels.
3. Start Illustrator and open Window > Extensions > FV Font Maker.

## Use

1. Draw or paste outlined letters in Illustrator.
2. Select a reference letter and press the baseline button.
3. Select outlines, pick a slot, and assign them. Repeat per character.
4. Press the export button to write the OpenType font, then install it as usual.

To edit an existing font, import it, open a glyph in Illustrator, edit, and save the edit back.

## Tested

- Illustrator CC 2015.2: panel loads; glyph drawing failed at the last report (v1.3), and v1.4 was not confirmed there.
- Illustrator 2026: not tested for this panel.
- The font builder and reader logic were exercised outside Illustrator only.

## Layout

```
CSXS/manifest.xml   CEP manifest
index.html          panel UI
js/app.js           UI logic
js/model.js         glyph model
js/fontbuilder.js   OpenType (CFF) writer
js/fontreader.js    TTF/OTF/WOFF/TTC reader
jsx/main.jsx        ExtendScript that talks to Illustrator
install/INSTALL.txt Windows install command
```

## License

MIT. See `LICENSE`.
