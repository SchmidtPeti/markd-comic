import type { ComicPage, ComicProject } from "@/src/project/types";

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image(); image.onload = () => resolve(image); image.onerror = () => reject(new Error("An assigned image could not be loaded.")); image.src = url;
  });
}

export async function exportPagePng(project: ComicProject, page: ComicPage, assetUrls: Record<string, string>): Promise<void> {
  const canvas = document.createElement("canvas");
  canvas.width = project.project.pageSize.width; canvas.height = project.project.pageSize.height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("This browser cannot render the page.");
  context.fillStyle = "#f6f0e5"; context.fillRect(0, 0, canvas.width, canvas.height);
  for (const panel of page.panels) {
    const x = panel.frame.x * canvas.width, y = panel.frame.y * canvas.height, width = panel.frame.width * canvas.width, height = panel.frame.height * canvas.height;
    context.save(); context.beginPath(); context.rect(x, y, width, height); context.clip();
    if (panel.image && assetUrls[panel.image.assetId]) {
      const image = await loadImage(assetUrls[panel.image.assetId]);
      const cover = Math.max(width / image.naturalWidth, height / image.naturalHeight) * panel.image.scale;
      const drawWidth = image.naturalWidth * cover, drawHeight = image.naturalHeight * cover;
      const drawX = x + (width - drawWidth) / 2 + panel.image.offsetX * width;
      const drawY = y + (height - drawHeight) / 2 + panel.image.offsetY * height;
      context.drawImage(image, drawX, drawY, drawWidth, drawHeight);
    } else {
      context.fillStyle = "#ddd5c8"; context.fillRect(x, y, width, height);
    }
    context.restore(); context.strokeStyle = "#171612"; context.lineWidth = Math.max(6, canvas.width * .004); context.strokeRect(x, y, width, height);
  }
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("The PNG could not be created.");
  const url = URL.createObjectURL(blob); const link = document.createElement("a"); link.href = url; link.download = `${project.project.title}-${page.title}.png`.replace(/[^a-z0-9.-]+/gi, "-").toLowerCase(); link.click(); URL.revokeObjectURL(url);
}
