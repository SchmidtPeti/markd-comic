"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { exportPagePng } from "@/src/export/renderPage";
import { assignLayout, layoutPresets, presetForCount } from "@/src/layouts/layoutPresets";
import { loadAssetBlobs, loadProject, saveAssetBlob, saveProject } from "@/src/persistence/database";
import { importStoryJson } from "@/src/project/projectImport";
import { sampleStory } from "@/src/project/sampleProject";
import type { ComicPage, ComicPanel, ComicProject } from "@/src/project/types";

type SaveState = "loading" | "saved" | "saving" | "error";
const makeId = (prefix: string) => `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

export function ComicEditor() {
  const [project, setProject] = useState<ComicProject>(() => importStoryJson(sampleStory));
  const [selectedPageId, setSelectedPageId] = useState("page-1");
  const [selectedPanelId, setSelectedPanelId] = useState<string | null>(null);
  const [assetUrls, setAssetUrls] = useState<Record<string, string>>({});
  const [saveState, setSaveState] = useState<SaveState>("loading");
  const [message, setMessage] = useState("Loading your local workspace…");
  const [isDragging, setIsDragging] = useState<string | null>(null);
  const pointerRef = useRef<{ id: number; x: number; y: number; panelId: string; width: number; height: number } | null>(null);
  const importInputRef = useRef<HTMLInputElement>(null);

  const pages = useMemo(() => project.chapters.flatMap((chapter) => chapter.pages), [project]);
  const selectedPage = pages.find((page) => page.id === selectedPageId) ?? pages[0];
  const selectedPanel = selectedPage?.panels.find((panel) => panel.id === selectedPanelId) ?? null;
  const filledPanels = selectedPage?.panels.filter((panel) => panel.image).length ?? 0;

  useEffect(() => {
    let live = true;
    loadProject().then(async (stored) => {
      if (!live) return;
      if (stored) {
        setProject(stored); setSelectedPageId(stored.chapters[0]?.pages[0]?.id ?? "");
        const blobs = await loadAssetBlobs(stored.assets.map((asset) => asset.id));
        if (!live) return;
        setAssetUrls(Object.fromEntries(Object.entries(blobs).map(([id, blob]) => [id, URL.createObjectURL(blob)])));
        setMessage("Restored from this device");
      } else setMessage("Sample project ready");
      setSaveState("saved");
    }).catch(() => { setSaveState("error"); setMessage("Local recovery is unavailable"); });
    return () => { live = false; };
  }, []);

  useEffect(() => {
    if (saveState === "loading") return;
    setSaveState("saving");
    const timer = window.setTimeout(() => saveProject({ ...project, updatedAt: new Date().toISOString() }).then(() => setSaveState("saved")).catch(() => setSaveState("error")), 450);
    return () => window.clearTimeout(timer);
  }, [project]); // eslint-disable-line react-hooks/exhaustive-deps

  function updatePage(pageId: string, updater: (page: ComicPage) => ComicPage) {
    setProject((current) => ({ ...current, chapters: current.chapters.map((chapter) => ({ ...chapter, pages: chapter.pages.map((page) => page.id === pageId ? updater(page) : page) })) }));
  }

  function updatePanel(panelId: string, updater: (panel: ComicPanel) => ComicPanel) {
    if (!selectedPage) return;
    updatePage(selectedPage.id, (page) => ({ ...page, panels: page.panels.map((panel) => panel.id === panelId ? updater(panel) : panel) }));
  }

  async function importFile(file: File) {
    try {
      const imported = importStoryJson(JSON.parse(await file.text()) as unknown);
      Object.values(assetUrls).forEach(URL.revokeObjectURL);
      setAssetUrls({}); setProject(imported); setSelectedPageId(imported.chapters[0].pages[0].id); setSelectedPanelId(null);
      setMessage(`Imported ${imported.chapters.length} chapter${imported.chapters.length === 1 ? "" : "s"}`);
    } catch (error) { setMessage(error instanceof Error ? error.message : "The story file could not be imported."); }
  }

  async function addImage(panelId: string, file: File) {
    if (!file.type.startsWith("image/")) { setMessage("Choose a PNG, JPEG, or WebP image."); return; }
    try {
      const bitmap = await createImageBitmap(file); const id = makeId("asset");
      await saveAssetBlob(id, file);
      const url = URL.createObjectURL(file);
      setAssetUrls((current) => ({ ...current, [id]: url }));
      setProject((current) => ({ ...current, assets: [...current.assets, { id, name: file.name, mimeType: file.type, width: bitmap.width, height: bitmap.height }] }));
      bitmap.close();
      updatePanel(panelId, (panel) => ({ ...panel, image: { assetId: id, scale: 1, offsetX: 0, offsetY: 0, rotation: 0, fitMode: "cover" } }));
      setSelectedPanelId(panelId); setMessage(`${file.name} placed in panel`);
    } catch { setMessage("That image could not be opened."); }
  }

  function assignExisting(panelId: string, assetId: string) {
    updatePanel(panelId, (panel) => ({ ...panel, image: { assetId, scale: 1, offsetX: 0, offsetY: 0, rotation: 0, fitMode: "cover" } }));
    setSelectedPanelId(panelId); setMessage("Image assigned — drag to reframe");
  }

  function changeLayout(layoutId: string) {
    if (!selectedPage) return;
    const layout = layoutPresets.find((candidate) => candidate.id === layoutId) ?? presetForCount(selectedPage.panels.length);
    updatePage(selectedPage.id, (page) => ({ ...page, layoutId: layout.id, panels: assignLayout(page.panels, layout) }));
  }

  function beginPan(event: React.PointerEvent<HTMLElement>, panel: ComicPanel) {
    if (!panel.image) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    pointerRef.current = { id: event.pointerId, x: event.clientX, y: event.clientY, panelId: panel.id, width: bounds.width, height: bounds.height };
    event.currentTarget.setPointerCapture(event.pointerId); setIsDragging(panel.id); setSelectedPanelId(panel.id);
  }

  function movePan(event: React.PointerEvent<HTMLElement>) {
    const pointer = pointerRef.current; if (!pointer || pointer.id !== event.pointerId) return;
    const dx = (event.clientX - pointer.x) / pointer.width, dy = (event.clientY - pointer.y) / pointer.height;
    pointer.x = event.clientX; pointer.y = event.clientY;
    updatePanel(pointer.panelId, (panel) => panel.image ? ({ ...panel, image: { ...panel.image, offsetX: panel.image.offsetX + dx, offsetY: panel.image.offsetY + dy } }) : panel);
  }

  function endPan() { pointerRef.current = null; setIsDragging(null); }

  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="brand"><span className="brand-mark">M</span><div><strong>MARKD</strong><small>COMIC MAKER</small></div></div>
        <div className="project-title"><span>PROJECT</span><strong>{project.project.title}</strong></div>
        <div className="toolbar-actions">
          <span className={`save-state ${saveState}`}>{saveState === "saving" ? "Saving…" : saveState === "error" ? "Save issue" : "Saved locally"}</span>
          <button className="button ghost" onClick={() => importInputRef.current?.click()}>Import JSON</button>
          <button className="button primary" onClick={() => selectedPage && exportPagePng(project, selectedPage, assetUrls).then(() => setMessage("PNG exported")).catch((error: unknown) => setMessage(error instanceof Error ? error.message : "Export failed"))}>Export PNG</button>
          <input ref={importInputRef} hidden type="file" accept="application/json,.json" onChange={(event) => { const file = event.target.files?.[0]; if (file) void importFile(file); event.currentTarget.value = ""; }} />
        </div>
      </header>

      <aside className="sidebar left-sidebar">
        <div className="sidebar-heading"><span>STORY</span><a href="/sample-story.json" download>Sample JSON</a></div>
        <div className="story-tree">
          {project.chapters.map((chapter) => <section key={chapter.id} className="chapter"><h2>{chapter.title}</h2>{chapter.pages.map((page, pageIndex) => <div key={page.id} className="page-group">
            <button className={`page-link ${page.id === selectedPage?.id ? "active" : ""}`} onClick={() => { setSelectedPageId(page.id); setSelectedPanelId(null); }}><span>{String(pageIndex + 1).padStart(2, "0")}</span><div><strong>{page.title}</strong><small>{page.panels.length} panels</small></div></button>
            {page.id === selectedPage?.id && <div className="panel-list">{page.panels.map((panel) => <button key={panel.id} className={panel.id === selectedPanelId ? "selected" : ""} onClick={() => setSelectedPanelId(panel.id)}><span>Panel {panel.order}</span><i className={panel.image ? "complete" : "empty"}>{panel.image ? "Ready" : "No image"}</i></button>)}</div>}
          </div>)}</section>)}
        </div>
        <div className="asset-tray"><div className="tray-title"><span>ASSETS</span><small>{project.assets.length} images</small></div>{project.assets.length === 0 ? <p>Images you add to panels will appear here for reuse.</p> : <div className="asset-grid">{project.assets.map((asset) => <button key={asset.id} draggable onDragStart={(event) => event.dataTransfer.setData("text/asset-id", asset.id)} title={`Drag ${asset.name} into a panel`}><img src={assetUrls[asset.id]} alt="" /><span>{asset.name}</span></button>)}</div>}</div>
      </aside>

      <section className="workspace">
        <div className="canvas-toolbar"><div><span className="eyebrow">PAGE {Math.max(1, pages.findIndex((page) => page.id === selectedPage?.id) + 1)} / {pages.length}</span><h1>{selectedPage?.title}</h1></div><div className="completion"><span>{filledPanels}/{selectedPage?.panels.length ?? 0} images</span><div><i style={{ width: `${selectedPage ? filledPanels / selectedPage.panels.length * 100 : 0}%` }} /></div></div></div>
        <div className="canvas-stage">
          {selectedPage && <div className="comic-page" style={{ aspectRatio: `${project.project.pageSize.width}/${project.project.pageSize.height}` }}>
            {selectedPage.panels.map((panel) => <article key={panel.id} className={`comic-panel ${panel.id === selectedPanelId ? "selected" : ""} ${isDragging === panel.id ? "dragging" : ""}`} style={{ left: `${panel.frame.x * 100}%`, top: `${panel.frame.y * 100}%`, width: `${panel.frame.width * 100}%`, height: `${panel.frame.height * 100}%` }} onPointerDown={(event) => beginPan(event, panel)} onPointerMove={movePan} onPointerUp={endPan} onPointerCancel={endPan} onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); const assetId = event.dataTransfer.getData("text/asset-id"); if (assetId) assignExisting(panel.id, assetId); }} onClick={() => setSelectedPanelId(panel.id)}>
              {panel.image && assetUrls[panel.image.assetId] ? <img src={assetUrls[panel.image.assetId]} alt="" draggable={false} style={{ transform: `translate(calc(-50% + ${panel.image.offsetX * 100}%), calc(-50% + ${panel.image.offsetY * 100}%)) scale(${panel.image.scale})` }} /> : <div className="panel-placeholder"><span>{String(panel.order).padStart(2, "0")}</span><p>{panel.description}</p><label onPointerDown={(event) => event.stopPropagation()}>Add image<input type="file" accept="image/png,image/jpeg,image/webp" onChange={(event) => { const file = event.target.files?.[0]; if (file) void addImage(panel.id, file); }} /></label></div>}
              <b className="panel-number">{panel.order}</b>
            </article>)}
          </div>}
        </div>
        <footer className="statusbar"><span><i />{message}</span><span>Drag an image to reposition · Use scale to crop</span></footer>
      </section>

      <aside className="sidebar right-sidebar">
        <div className="inspector-title"><span>INSPECTOR</span><small>{selectedPanel ? `PANEL ${selectedPanel.order}` : "PAGE"}</small></div>
        {selectedPanel ? <div className="inspector-section">
          <span className="eyebrow">VISUAL INTENT</span><h3>{selectedPanel.shotType || "Panel"}</h3><p>{selectedPanel.description}</p>
          {selectedPanel.image ? <><label className="range-label"><span>Image scale</span><output>{selectedPanel.image.scale.toFixed(2)}×</output></label><input className="range" type="range" min="1" max="3" step="0.05" value={selectedPanel.image.scale} onChange={(event) => updatePanel(selectedPanel.id, (panel) => panel.image ? ({ ...panel, image: { ...panel.image, scale: Number(event.target.value) } }) : panel)} /><button className="text-button" onClick={() => updatePanel(selectedPanel.id, (panel) => panel.image ? ({ ...panel, image: { ...panel.image, scale: 1, offsetX: 0, offsetY: 0 } }) : panel)}>Reset crop</button><label className="replace-button">Replace image<input type="file" accept="image/png,image/jpeg,image/webp" onChange={(event) => { const file = event.target.files?.[0]; if (file) void addImage(selectedPanel.id, file); }} /></label></> : <div className="empty-inspector"><span>+</span><strong>No image assigned</strong><p>Add one directly on the page or drag from Assets.</p></div>}
        </div> : <div className="inspector-section"><span className="eyebrow">LAYOUT</span><h3>{selectedPage?.panels.length ?? 0}-panel page</h3><label className="select-label">Preset<select value={selectedPage?.layoutId} onChange={(event) => changeLayout(event.target.value)}>{layoutPresets.filter((layout) => layout.slots.length === selectedPage?.panels.length).map((layout) => <option key={layout.id} value={layout.id}>{layout.name}</option>)}</select></label><div className="layout-miniatures">{layoutPresets.map((layout) => <div key={layout.id} className={layout.id === selectedPage?.layoutId ? "active" : ""} title={layout.name}>{layout.slots.map((slot, index) => <i key={index} style={{ left: `${slot.x * 100}%`, top: `${slot.y * 100}%`, width: `${slot.width * 100}%`, height: `${slot.height * 100}%` }} />)}<span>{layout.slots.length}</span></div>)}</div></div>}
      </aside>
    </main>
  );
}
