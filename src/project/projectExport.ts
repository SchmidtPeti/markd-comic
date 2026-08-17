import type { ComicPage, ComicProject } from "./types";

const slug = (value: string) => value.trim().toLocaleLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "markd";

export function projectJsonSnapshot(project: ComicProject, updatedAt = new Date().toISOString()): ComicProject {
  return { ...project, updatedAt };
}

export function serializeProjectJson(project: ComicProject, updatedAt?: string): string {
  return `${JSON.stringify(projectJsonSnapshot(project, updatedAt), null, 2)}\n`;
}

export function pageJsonFilename(project: ComicProject, page: ComicPage, pageNumber: number): string {
  const pageLabel = page.kind === "cover" ? "cover" : `page-${String(Math.max(1, pageNumber)).padStart(2, "0")}`;
  return `${slug(project.project.title)}-${pageLabel}.json`;
}
