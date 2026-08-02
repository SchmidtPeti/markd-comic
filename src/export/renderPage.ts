import { editorialBackdropOrigin, fontString, leaderGeometry, letteringLayout, LETTERING_FONT_FAMILY, presentationForType, thoughtMarkerGeometry } from "@/src/editor/letteringModel";
import { clampOffset, getCropGeometry } from "@/src/editor/cropMath";
import { resolveLetteringColors } from "@/src/project/letteringPalettes";
import { resolvePageTheme } from "@/src/project/pageThemes";
import type { ComicPage, ComicProject, LetteringPalette, TextElement } from "@/src/project/types";

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    if (/^https?:/i.test(url)) image.crossOrigin = "anonymous";
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("An assigned image could not be loaded."));
    image.src = url;
  });
}

function roundedRect(context: CanvasRenderingContext2D, x: number, y: number, width: number, height: number, radius: number) {
  const r = Math.min(radius, width / 2, height / 2);
  context.beginPath();
  context.moveTo(x + r, y);
  context.arcTo(x + width, y, x + width, y + height, r);
  context.arcTo(x + width, y + height, x, y + height, r);
  context.arcTo(x, y + height, x, y, r);
  context.arcTo(x, y, x + width, y, r);
  context.closePath();
}

function rgba(color: string, opacity: number): string {
  const hex = color.replace("#", "");
  if (/^[0-9a-f]{3}$/i.test(hex)) {
    const [r, g, b] = hex.split("").map((value) => Number.parseInt(value + value, 16));
    return `rgba(${r},${g},${b},${opacity})`;
  }
  if (/^[0-9a-f]{6}$/i.test(hex)) {
    const value = Number.parseInt(hex, 16);
    return `rgba(${value >> 16},${value >> 8 & 255},${value & 255},${opacity})`;
  }
  return color;
}

function drawEditorialVignette(context: CanvasRenderingContext2D, element: TextElement, colors: ReturnType<typeof resolveLetteringColors>, x: number, y: number, width: number, height: number) {
  const origin = editorialBackdropOrigin(element);
  context.save();
  context.translate(x, y);
  context.scale(width, height);
  const gradient = context.createRadialGradient(origin.x, origin.y, 0, origin.x, origin.y, .78);
  gradient.addColorStop(0, rgba(colors.fillColor, Math.min(.7, colors.fillOpacity * .8)));
  gradient.addColorStop(.42, rgba(colors.fillColor, Math.min(.48, colors.fillOpacity * .52)));
  gradient.addColorStop(.68, rgba(colors.fillColor, Math.min(.18, colors.fillOpacity * .2)));
  gradient.addColorStop(1, rgba(colors.fillColor, 0));
  context.fillStyle = gradient;
  context.fillRect(-.18, -.32, 1.36, 1.64);
  context.restore();
}

function drawLeader(context: CanvasRenderingContext2D, element: TextElement, accentColor: string, panelX: number, panelY: number, panelWidth: number, panelHeight: number) {
  const geometry = leaderGeometry(element);
  if (!geometry) return;
  const toCanvas = (point: { x: number; y: number }) => ({ x: panelX + point.x * panelWidth, y: panelY + point.y * panelHeight });
  const attach = toCanvas(geometry.attach);
  const end = toCanvas(geometry.end);
  const unit = Math.min(panelWidth, panelHeight);
  context.save();
  context.globalAlpha *= element.style.opacity * .72;
  context.strokeStyle = accentColor;
  context.lineCap = "round";
  context.lineWidth = Math.max(.8, unit * (element.leader?.lineWidth ?? .0022));
  context.beginPath();
  context.moveTo(attach.x, attach.y);
  context.lineTo(end.x, end.y);
  context.stroke();
  context.restore();
}

function drawThoughtMarker(context: CanvasRenderingContext2D, element: TextElement, accentColor: string, panelX: number, panelY: number, panelWidth: number, panelHeight: number) {
  const marker = thoughtMarkerGeometry(element, panelWidth, panelHeight);
  if (!marker) return;
  const x = panelX + marker.center.x * panelWidth;
  const y = panelY + marker.center.y * panelHeight;
  context.save();
  context.globalAlpha = element.style.opacity;
  context.fillStyle = accentColor;
  context.beginPath();
  context.arc(x, y, marker.radius, 0, Math.PI * 2);
  context.fill();
  context.restore();
}

function drawTextElement(context: CanvasRenderingContext2D, element: TextElement, palettes: LetteringPalette[], panelX: number, panelY: number, panelWidth: number, panelHeight: number) {
  if (element.hidden) return;
  const x = panelX + element.position.x * panelWidth;
  const y = panelY + element.position.y * panelHeight;
  const width = element.position.width * panelWidth;
  const height = element.position.height * panelHeight;
  const preset = element.presentationPreset ?? presentationForType(element.type);
  const layout = letteringLayout(element, panelWidth, panelHeight, width);
  const colors = resolveLetteringColors(element, palettes);

  context.save();
  context.globalAlpha = element.style.opacity;
  if (preset === "minimal-thought") {
    context.fillStyle = rgba(colors.fillColor, colors.fillOpacity);
    roundedRect(context, x, y, width, height, height * .42);
    context.fill();
    context.strokeStyle = rgba(colors.accentColor, .62);
    context.lineWidth = Math.max(1, Math.min(panelWidth, panelHeight) * .0015);
    context.stroke();
    drawThoughtMarker(context, element, colors.accentColor, panelX, panelY, panelWidth, panelHeight);
  } else {
    drawEditorialVignette(context, element, colors, x, y, width, height);
    if (preset === "editorial-narration") {
      context.strokeStyle = colors.accentColor;
      context.lineCap = "round";
      context.lineWidth = Math.max(3, Math.min(panelWidth, panelHeight) * .006);
      context.beginPath();
      context.moveTo(x + layout.paddingX * .42, y + layout.paddingY * .72);
      context.lineTo(x + layout.paddingX * .42, y + height - layout.paddingY * .72);
      context.stroke();
    } else drawLeader(context, element, colors.accentColor, panelX, panelY, panelWidth, panelHeight);
  }

  context.fillStyle = colors.textColor;
  context.textAlign = element.style.textAlign;
  context.textBaseline = "middle";
  context.font = fontString(element, layout.fontSize);
  context.shadowColor = "rgba(0,0,0,.72)";
  context.shadowBlur = Math.max(2, Math.min(panelWidth, panelHeight) * .008);
  context.shadowOffsetY = Math.max(1, Math.min(panelWidth, panelHeight) * .0015);
  if ("letterSpacing" in context) (context as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${(element.style.letterSpacing ?? .006) * layout.fontSize}px`;
  const innerStart = preset === "editorial-narration" ? layout.paddingX * 1.18 : layout.paddingX;
  const textX = element.style.textAlign === "left" ? x + innerStart : element.style.textAlign === "right" ? x + width - layout.paddingX : x + width / 2;
  const totalHeight = layout.lines.length * layout.lineHeight;
  let lineY = y + (height - totalHeight) / 2 + layout.lineHeight / 2;
  for (const line of layout.lines) {
    context.fillText(line, textX, lineY);
    lineY += layout.lineHeight;
  }
  context.restore();
}

export async function renderPagePngBlob(project: ComicProject, page: ComicPage, assetUrls: Record<string, string>): Promise<Blob> {
  await document.fonts?.load(`560 32px ${LETTERING_FONT_FAMILY}`);
  const canvas = document.createElement("canvas");
  canvas.width = project.project.pageSize.width;
  canvas.height = project.project.pageSize.height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("This browser cannot render the page.");
  const pageTheme = resolvePageTheme(page.themeId);
  context.fillStyle = pageTheme.paperColor;
  context.fillRect(0, 0, canvas.width, canvas.height);
  for (const panel of page.panels) {
    const x = panel.frame.x * canvas.width;
    const y = panel.frame.y * canvas.height;
    const width = panel.frame.width * canvas.width;
    const height = panel.frame.height * canvas.height;
    context.save();
    context.beginPath();
    context.rect(x, y, width, height);
    context.clip();
    if (panel.image && assetUrls[panel.image.assetId]) {
      const image = await loadImage(assetUrls[panel.image.assetId]);
      const baseScale = (panel.image.fitMode === "contain" ? Math.min : Math.max)(width / image.naturalWidth, height / image.naturalHeight) * panel.image.scale;
      const drawWidth = image.naturalWidth * baseScale;
      const drawHeight = image.naturalHeight * baseScale;
      const geometry = getCropGeometry(image.naturalWidth, image.naturalHeight, width, height, panel.image.scale, panel.image.fitMode);
      const drawX = x + (width - drawWidth) / 2 + clampOffset(panel.image.offsetX, geometry.maxOffsetX) * width;
      const drawY = y + (height - drawHeight) / 2 + clampOffset(panel.image.offsetY, geometry.maxOffsetY) * height;
      if (panel.imageTreatment === "memory") context.filter = "sepia(0.28) saturate(0.62) brightness(1.08) contrast(0.92)";
      context.drawImage(image, drawX, drawY, drawWidth, drawHeight);
      context.filter = "none";
    } else {
      context.fillStyle = pageTheme.emptyPanelColor;
      context.fillRect(x, y, width, height);
    }
    for (const element of panel.textElements) drawTextElement(context, element, project.letteringPalettes ?? [], x, y, width, height);
    context.restore();
    context.strokeStyle = panel.borderColor ?? pageTheme.panelBorderColor;
    context.lineWidth = panel.borderWidth !== undefined ? Math.max(2, canvas.width * panel.borderWidth) : Math.max(6, canvas.width * .004);
    context.strokeRect(x, y, width, height);
  }
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("The PNG could not be created.");
  return blob;
}

export async function exportPagePng(project: ComicProject, page: ComicPage, assetUrls: Record<string, string>): Promise<void> {
  const blob = await renderPagePngBlob(project, page, assetUrls);
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${project.project.title}-${page.title}.png`.replace(/[^a-z0-9.-]+/gi, "-").toLowerCase();
  link.click();
  URL.revokeObjectURL(url);
}
