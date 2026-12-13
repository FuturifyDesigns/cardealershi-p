import PDFDocument from "npm:pdfkit@0.15.2";

export const money = (value: number) =>
  "BWP " + (value / 100).toLocaleString("en-BW", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

type Brand = { name?: string; location?: string; email?: string; phone?: string; logo?: string };

export async function buildPdf(title: string, reference: string, lines: [string, unknown][], brand: Brand, generated: string) {
  const chunks: Uint8Array[] = [];
  const document = new PDFDocument({ size: "A4", margin: 50, bufferPages: true, info: { Title: title, Author: brand.name || "Motorhouse" } });
  document.on("data", (chunk: Uint8Array) => chunks.push(chunk));
  const done = new Promise<Uint8Array>((resolve) => {
    document.on("end", () => {
      const total = chunks.reduce((n, c) => n + c.length, 0);
      const out = new Uint8Array(total);
      let offset = 0;
      for (const c of chunks) { out.set(c, offset); offset += c.length; }
      resolve(out);
    });
  });
  document.rect(0, 0, 595, 124).fill("#17231e");
  document.fillColor("#ffffff").font("Helvetica-Bold").fontSize(21).text(brand.name || "Motorhouse", 50, 42);
  document.font("Helvetica").fontSize(10).fillColor("#d9e2d8").text([brand.location, brand.email, brand.phone].filter(Boolean).join("   |   "));
  document.y = 151;
  document.fillColor("#17231e").fontSize(24).font("Helvetica-Bold").text(title);
  document.font("Helvetica").fontSize(10).text(reference + "   |   Generated " + generated).moveDown(1.6);
  for (const [label, value] of lines) {
    document.font("Helvetica-Bold").fontSize(10).text(label);
    document.font("Helvetica").fontSize(11).text(String(value ?? "—")).moveDown(0.67);
  }
  const pages = document.bufferedPageRange();
  for (let page = pages.start; page < pages.start + pages.count; page++) {
    document.switchToPage(page);
    const bottom = document.page.margins.bottom;
    document.page.margins.bottom = 0;
    document.fontSize(8).fillColor("#57685f").text((brand.name || "Motorhouse") + "  /  " + reference + "  /  " + (page + 1), 50, document.page.height - 35);
    document.page.margins.bottom = bottom;
  }
  document.end();
  return done;
}