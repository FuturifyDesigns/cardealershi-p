import PDFDocument from "npm:pdfkit@0.15.2";
import * as docx from "npm:docx@9.16.2";
import { Buffer } from "node:buffer";
import { buildWord, documentBrand, drawPdf, WORD_MIME } from "./document-layout.mjs";
import { printLogo } from "./print-logo.mjs";

type Brand = { name?: string; location?: string; email?: string; phone?: string; logo?: string };

async function resolveLogo(brand: Brand) {
  const fallback = printLogo(Buffer);
  const project = Deno.env.get("SUPABASE_URL");
  if (!brand.logo?.startsWith("https://") || !project) return fallback;
  try {
    const url = new URL(brand.logo);
    if (url.origin !== new URL(project).origin || !url.pathname.startsWith("/storage/v1/object/public/vehicle-photos/brand/")) return fallback;
    const response = await fetch(url, { signal: AbortSignal.timeout(3000), redirect: "error" });
    const mime = response.headers.get("content-type");
    const size = Number(response.headers.get("content-length"));
    if (!response.ok || size < 1 || size > 5 * 1024 * 1024 || !["image/jpeg", "image/png"].includes(mime || "")) return fallback;
    const data = Buffer.from(await response.arrayBuffer());
    const probe = new PDFDocument({ autoFirstPage: false });
    const { width, height } = probe.openImage(data);
    const scale = Math.min(156 / width, 88 / height);
    return {
      data, type: mime === "image/png" ? "png" : "jpg",
      transformation: { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) },
    };
  } catch {
    return fallback;
  }
}

export async function exportDocument(
  title: string, reference: string, lines: [string, unknown][], settings: Brand,
  generated: string, format: string, cors: HeadersInit,
) {
  const brand = documentBrand(settings);
  const logo = await resolveLogo(brand);
  const payload = { title, reference, lines, brand, generated };
  let bytes: Uint8Array;
  if (format === "docx") {
    bytes = await buildWord(docx, { ...payload, logo });
  } else {
    const document = new PDFDocument({
      size: "A4", margin: 50, bufferPages: true, info: { Title: title, Author: brand.name },
    });
    const chunks: Uint8Array[] = [];
    document.on("data", (chunk: Uint8Array) => chunks.push(chunk));
    const finished = new Promise<Uint8Array>((resolve, reject) => {
      document.on("error", reject);
      document.on("end", () => resolve(Buffer.concat(chunks)));
    });
    drawPdf(document, { ...payload, logo: logo.data });
    document.end();
    bytes = await finished;
  }
  const headers = new Headers(cors);
  headers.set("Content-Type", format === "docx" ? WORD_MIME : "application/pdf");
  headers.set("Content-Disposition", "attachment; filename=\"" + reference.toLowerCase() + "." + format + "\"");
  headers.set("Cache-Control", "private, no-store");
  return new Response(new Uint8Array(bytes), { headers });
}
