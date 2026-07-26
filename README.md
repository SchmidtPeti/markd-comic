# Markd Comic Maker

A local-first comic page editor for importing structured story JSON, assigning images to fixed panel layouts, reframing those images non-destructively, and exporting a finished page as PNG.

## Run locally

1. Install dependencies with `npm install`.
2. Start the editor with `npm run dev`.
3. Open the local address shown in the terminal.

## Import a story

Choose **Import JSON** in the top bar and select a version `1.0` story file. A downloadable example is available from **Sample JSON** in the Story sidebar and at `public/sample-story.json`.

The Markd Page 1 split-focus layout is available at `public/projects/markd-page-1.json`. It uses a 42% establishing row, a 46/54% character row, and a 23% reaction row.

Each page must contain between one and six panels. Missing IDs, page titles, panel order, and page size use safe defaults. Invalid files produce a readable message in the editor status bar.

Text can be supplied inside any panel's `textElements` array:

```json
{
  "id": "speech-1",
  "type": "speech",
  "speaker": "Lucen",
  "text": "Your dialogue here.",
  "position": { "x": 0.08, "y": 0.08, "width": 0.52, "height": 0.24 },
  "style": {
    "fillColor": "#ffffff",
    "fillOpacity": 0.76,
    "textColor": "#171713",
    "borderColor": "#171713",
    "borderWidth": 0.012,
    "fontSize": 0.105,
    "fontWeight": 700,
    "textAlign": "center",
    "opacity": 1
  },
  "tail": { "enabled": true, "targetX": 0.5, "targetY": 1 }
}
```

Use `speech`, `thought`, or `narration` for `type`. Position, size, and font measurements are normalized to the panel from `0` to `1`; omitted values receive editable defaults.

Panel images can also load directly from JSON. Use a site-relative path, a CORS-enabled web URL, or a `data:` URL:

```json
"image": {
  "source": "/projects/markd-page-1-images/panel-1.png",
  "scale": 1,
  "offsetX": 0,
  "offsetY": 0,
  "fitMode": "cover"
}
```

The bundled `markd-page-1.json` already links all four approved Page 1 images. After import they appear immediately and remain draggable and scalable.

## Edit text objects

- Select a panel and add Speech, Thought, or Narration from the Inspector.
- Select a text object and drag it to position it.
- Drag the highlighted corner handle to resize it.
- Edit its words, speaker, type, colors, text size, and bubble tail in the Inspector.
- Imported text objects and their adjustments are saved locally and included in PNG export.

The default lettering treatment is **Floating Editorial**: translucent borderless cards, sentence-case sans-serif text, and a thin draggable speaker line. Auto-arrangement keeps a consistent safe margin and reading order; the Inspector warns when a card exceeds the recommended short-dialogue range.

## Place and crop images

- Choose **Add image** inside any empty panel.
- Reuse an uploaded image by dragging it from **Assets** onto another panel.
- Select a filled panel and drag the image to reposition it.
- Use **Image scale** in the Inspector to crop more tightly.
- Use **Reset crop** to return to the centered source image.

The original image is never modified. Project JSON and image blobs are stored separately in IndexedDB and restored when the browser refreshes.

## Export

Choose **Export PNG** to render the current page at the page dimensions stored in the project. Images and text objects are included; editor controls and panel placeholder text are excluded.

## Publish the comic

The local **Publish** button renders every complete page, updates the static reader in `published/`, commits only that folder, and pushes it to the `github` remote. GitHub Actions then deploys the folder to GitHub Pages.

One-time setup:

1. Create an empty GitHub repository and add it as a second remote named `github`.
2. In the repository's Pages settings, select **GitHub Actions** as the source.
3. Start the editor with `npm run dev:publish` instead of `npm run dev`.

Publishing stops before changing the repository if any panel is missing an image or the `github` remote is not configured. Existing unrelated working files are never included in the publish commit.

## Validation

- `npm run typecheck`
- `npm test`
- `npm run build`

## Milestone 1 limits

This version intentionally excludes PDF export, multi-page ZIP export, freeform panel shapes, custom layout resizing, cloud accounts, and collaboration.
