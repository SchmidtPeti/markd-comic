import { fontString, leaderGeometry, letteringLayout, LETTERING_FONT_FAMILY, linkedBubblePairs, presentationForType, thoughtTrailGeometry } from "@/src/editor/letteringModel";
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

function drawNarrationCaption(context: CanvasRenderingContext2D, colors: ReturnType<typeof resolveLetteringColors>, x: number, y: number, width: number, height: number, unit: number) {
  context.save();
  context.translate(x + width / 2, y + height / 2);
  context.rotate(-.35 * Math.PI / 180);
  context.fillStyle = rgba(colors.fillColor, 1);
  context.strokeStyle = colors.accentColor;
  context.lineWidth = Math.max(2, unit * .0042);
  context.lineJoin = "round";
  context.shadowColor = "rgba(0,0,0,.42)";
  context.shadowBlur = Math.max(2, unit * .006);
  context.shadowOffsetX = Math.max(1, unit * .003);
  context.shadowOffsetY = Math.max(1, unit * .004);
  context.beginPath();
  context.rect(-width / 2, -height / 2, width, height);
  context.fill();
  context.shadowColor = "transparent";
  context.stroke();
  context.restore();
}

function traceClassicSpeechBalloon(context: CanvasRenderingContext2D, x: number, y: number, width: number, height: number) {
  const px = (value: number) => x + width * value;
  const py = (value: number) => y + height * value;
  context.beginPath();
  context.moveTo(px(0), py(.5));
  context.bezierCurveTo(px(0), py(.15), px(.23), py(0), px(.5), py(0));
  context.bezierCurveTo(px(.77), py(0), px(1), py(.15), px(1), py(.5));
  context.bezierCurveTo(px(1), py(.85), px(.77), py(1), px(.5), py(1));
  context.bezierCurveTo(px(.23), py(1), px(0), py(.85), px(0), py(.5));
  context.closePath();
}

function traceClassicThoughtBalloon(context: CanvasRenderingContext2D, x: number, y: number, width: number, height: number) {
  const px = (value: number) => x + width * value;
  const py = (value: number) => y + height * value;
  context.beginPath();
  context.moveTo(px(.08), py(.54));
  context.bezierCurveTo(px(0), py(.46), px(.04), py(.29), px(.16), py(.27));
  context.bezierCurveTo(px(.12), py(.15), px(.27), py(.06), px(.38), py(.14));
  context.bezierCurveTo(px(.45), py(0), px(.62), py(.02), px(.68), py(.15));
  context.bezierCurveTo(px(.8), py(.05), px(.96), py(.14), px(.93), py(.29));
  context.bezierCurveTo(px(1), py(.33), px(1), py(.5), px(.93), py(.56));
  context.bezierCurveTo(px(1), py(.68), px(.9), py(.82), px(.78), py(.78));
  context.bezierCurveTo(px(.73), py(.96), px(.56), py(1), px(.47), py(.87));
  context.bezierCurveTo(px(.36), py(1), px(.19), py(.94), px(.18), py(.79));
  context.bezierCurveTo(px(.05), py(.82), px(0), py(.67), px(.08), py(.54));
  context.closePath();
}

function paintClassicBalloon(context: CanvasRenderingContext2D, trace: () => void, unit: number, colors: ReturnType<typeof resolveLetteringColors>) {
  context.save();
  context.fillStyle = rgba(colors.fillColor, colors.fillOpacity);
  context.shadowColor = "rgba(0,0,0,.42)";
  context.shadowBlur = Math.max(2, unit * .008);
  context.shadowOffsetY = Math.max(1, unit * .004);
  trace();
  context.fill();
  context.shadowColor = "transparent";
  context.strokeStyle = colors.accentColor;
  context.lineWidth = Math.max(2, unit * .0045);
  context.lineJoin = "round";
  trace();
  context.stroke();
  context.restore();
}

function drawClassicSpeechTail(context: CanvasRenderingContext2D, element: TextElement, panelX: number, panelY: number, panelWidth: number, panelHeight: number, colors: ReturnType<typeof resolveLetteringColors>) {
  const geometry = leaderGeometry(element);
  if (!geometry) return;
  const toCanvas = (point: { x: number; y: number }) => ({ x: panelX + point.x * panelWidth, y: panelY + point.y * panelHeight });
  const start = toCanvas(geometry.accentStart);
  const tip = toCanvas(geometry.end);
  const end = toCanvas(geometry.accentEnd);
  const unit = Math.min(panelWidth, panelHeight);
  context.save();
  context.fillStyle = rgba(colors.fillColor, colors.fillOpacity);
  context.strokeStyle = colors.accentColor;
  context.lineWidth = Math.max(2, unit * .0045);
  context.lineJoin = "round";
  context.beginPath();
  context.moveTo(start.x, start.y);
  context.lineTo(tip.x, tip.y);
  context.lineTo(end.x, end.y);
  context.closePath();
  context.fill();
  context.beginPath();
  context.moveTo(start.x, start.y);
  context.lineTo(tip.x, tip.y);
  context.lineTo(end.x, end.y);
  context.stroke();
  context.restore();
}

function drawClassicThoughtTrail(context: CanvasRenderingContext2D, element: TextElement, panelX: number, panelY: number, panelWidth: number, panelHeight: number, colors: ReturnType<typeof resolveLetteringColors>) {
  const markers = thoughtTrailGeometry(element, panelWidth, panelHeight);
  if (!markers.length) return;
  const unit = Math.min(panelWidth, panelHeight);
  context.save();
  context.fillStyle = rgba(colors.fillColor, colors.fillOpacity);
  context.strokeStyle = colors.accentColor;
  context.lineWidth = Math.max(1.5, unit * .0035);
  for (const marker of markers) {
    const x = panelX + marker.center.x * panelWidth;
    const y = panelY + marker.center.y * panelHeight;
    context.beginPath();
    context.arc(x, y, marker.radius, 0, Math.PI * 2);
    context.fill();
    context.stroke();
  }
  context.restore();
}

function drawLinkedBubbleBridges(context: CanvasRenderingContext2D, panel: ComicPage["panels"][number], palettes: LetteringPalette[], panelX: number, panelY: number, panelWidth: number, panelHeight: number) {
  const unit = Math.min(panelWidth, panelHeight);
  for (const pair of linkedBubblePairs(panel.textElements)) {
    const colors = resolveLetteringColors(pair.to, palettes);
    const from = { x: panelX + (pair.from.position.x + pair.from.position.width / 2) * panelWidth, y: panelY + (pair.from.position.y + pair.from.position.height / 2) * panelHeight };
    const to = { x: panelX + (pair.to.position.x + pair.to.position.width / 2) * panelWidth, y: panelY + (pair.to.position.y + pair.to.position.height / 2) * panelHeight };
    context.save();
    context.globalAlpha = pair.to.style.opacity;
    context.lineCap = "round";
    context.strokeStyle = colors.accentColor;
    context.lineWidth = Math.max(7, unit * .026);
    context.beginPath();
    context.moveTo(from.x, from.y);
    context.lineTo(to.x, to.y);
    context.stroke();
    context.strokeStyle = rgba(colors.fillColor, colors.fillOpacity);
    context.lineWidth = Math.max(4.5, unit * .016);
    context.stroke();
    context.restore();
  }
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
  const unit = Math.min(panelWidth, panelHeight);

  context.save();
  context.globalAlpha = element.style.opacity;
  if (preset === "minimal-thought") {
    drawClassicThoughtTrail(context, element, panelX, panelY, panelWidth, panelHeight, colors);
    paintClassicBalloon(context, () => traceClassicThoughtBalloon(context, x, y, width, height), unit, colors);
  } else if (preset === "editorial-speech") {
    drawClassicSpeechTail(context, element, panelX, panelY, panelWidth, panelHeight, colors);
    paintClassicBalloon(context, () => traceClassicSpeechBalloon(context, x, y, width, height), unit, colors);
  } else {
    drawNarrationCaption(context, colors, x, y, width, height, unit);
  }

  context.fillStyle = colors.textColor;
  context.textAlign = element.style.textAlign;
  context.textBaseline = "middle";
  context.font = fontString(element, layout.fontSize);
  context.shadowColor = "transparent";
  context.shadowBlur = 0;
  context.shadowOffsetY = 0;
  if ("letterSpacing" in context) (context as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${(element.style.letterSpacing ?? .006) * layout.fontSize}px`;
  const textX = element.style.textAlign === "left" ? x + layout.paddingX : element.style.textAlign === "right" ? x + width - layout.paddingX : x + width / 2;
  const totalHeight = layout.lines.length * layout.lineHeight;
  let lineY = y + (height - totalHeight) / 2 + layout.lineHeight / 2;
  for (const line of layout.lines) {
    context.fillText(line, textX, lineY);
    lineY += layout.lineHeight;
  }
  context.restore();
}

export function pageHasTranslation(page: ComicPage, language: string): boolean {
  return page.panels.some((panel) => panel.textElements.some((element) => Boolean(element.translations?.[language])));
}

export async function renderPagePngBlob(project: ComicProject, page: ComicPage, assetUrls: Record<string, string>, language = "en"): Promise<Blob> {
  await Promise.all([document.fonts?.load(`400 32px ${LETTERING_FONT_FAMILY}`), document.fonts?.load(`700 32px ${LETTERING_FONT_FAMILY}`)]);
  const canvas = document.createElement("canvas");
  canvas.width = project.project.pageSize.width;
  canvas.height = project.project.pageSize.height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("This browser cannot render the page.");
  const pageTheme = resolvePageTheme(page.themeId);
  context.fillStyle = pageTheme.paperColor;
  context.fillRect(0, 0, canvas.width, canvas.height);

  // Paint and crop every panel first. Lettering is a page-level layer so a
  // balloon can cross gutters or sit over another panel without being clipped.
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
    context.restore();
    context.strokeStyle = panel.borderColor ?? pageTheme.panelBorderColor;
    context.lineWidth = panel.borderWidth !== undefined ? Math.max(2, canvas.width * panel.borderWidth) : Math.max(6, canvas.width * .004);
    context.strokeRect(x, y, width, height);
  }
  for (const panel of page.panels) {
    const x = panel.frame.x * canvas.width;
    const y = panel.frame.y * canvas.height;
    const width = panel.frame.width * canvas.width;
    const height = panel.frame.height * canvas.height;
    drawLinkedBubbleBridges(context, panel, project.letteringPalettes ?? [], x, y, width, height);
    for (const element of panel.textElements) {
      const localizedText = language === "en" ? element.text : element.translations?.[language] ?? element.text;
      drawTextElement(context, localizedText === element.text ? element : { ...element, text: localizedText }, project.letteringPalettes ?? [], x, y, width, height);
    }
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
