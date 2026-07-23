# Markd Comic Maker

A local-first comic page editor for importing structured story JSON, assigning images to fixed panel layouts, reframing those images non-destructively, and exporting a finished page as PNG.

## Run locally

1. Install dependencies with `npm install`.
2. Start the editor with `npm run dev`.
3. Open the local address shown in the terminal.

## Import a story

Choose **Import JSON** in the top bar and select a version `1.0` story file. A downloadable example is available from **Sample JSON** in the Story sidebar and at `public/sample-story.json`.

Each page must contain between one and six panels. Missing IDs, page titles, panel order, and page size use safe defaults. Invalid files produce a readable message in the editor status bar.

## Place and crop images

- Choose **Add image** inside any empty panel.
- Reuse an uploaded image by dragging it from **Assets** onto another panel.
- Select a filled panel and drag the image to reposition it.
- Use **Image scale** in the Inspector to crop more tightly.
- Use **Reset crop** to return to the centered source image.

The original image is never modified. Project JSON and image blobs are stored separately in IndexedDB and restored when the browser refreshes.

## Export

Choose **Export PNG** to render the current page at the page dimensions stored in the project. Editor controls and placeholder text are excluded.

## Validation

- `npm run typecheck`
- `npm test`
- `npm run build`

## Milestone 1 limits

This version intentionally excludes speech bubbles, PDF export, multi-page ZIP export, freeform panel shapes, custom layout resizing, cloud accounts, and collaboration.
