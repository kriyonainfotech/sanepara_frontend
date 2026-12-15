const dateFormat = new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' });
const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
const pageWidth = 595;
const pageHeight = 842;
const margin = 42;
const scale = 2;

function wrapText(context, text) {
  const lines = [];
  const fits = (line) => context.measureText(line).width <= pageWidth - margin * 2;
  for (const paragraph of text.split(/\r?\n/)) {
    let line = '';
    for (const word of paragraph.match(/\S+\s*|\s+/gu) || []) {
      if (line && !fits(line + word.trimEnd())) {
        lines.push(line.trimEnd());
        line = '';
      }
      if (fits(word.trimEnd())) {
        line += word;
        continue;
      }
      for (const { segment } of graphemes.segment(word)) {
        if (line && !fits(line + segment)) {
          lines.push(line.trimEnd());
          line = '';
        }
        line += segment;
      }
    }
    lines.push(line.trimEnd());
  }
  return lines;
}

function capturePage(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((image) => image ? resolve(image) : reject(new Error('Could not render the PDF page')), 'image/jpeg', 0.9);
  });
}

async function renderPages(title, calls) {
  if (!calls.length) throw new Error('No calls match the selected filters');
  const canvas = document.createElement('canvas');
  canvas.width = pageWidth * scale;
  canvas.height = pageHeight * scale;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Could not prepare the PDF');
  context.scale(scale, scale);
  context.textBaseline = 'top';
  const pages = [];
  let y;

  function startPage() {
    context.fillStyle = '#fff';
    context.fillRect(0, 0, pageWidth, pageHeight);
    context.fillStyle = '#18181b';
    context.font = 'bold 21px Arial, sans-serif';
    context.fillText(title, margin, margin);
    context.font = '10px Arial, sans-serif';
    context.fillText(`${calls.length} ${calls.length === 1 ? 'call' : 'calls'} · Page ${pages.length + 1}`, margin, margin + 27);
    y = margin + 51;
  }

  async function nextPage() {
    pages.push(await capturePage(canvas));
    startPage();
  }

  async function paragraph(text, font, lineHeight) {
    context.font = font;
    for (const line of wrapText(context, text)) {
      if (y + lineHeight > pageHeight - margin) await nextPage();
      context.font = font;
      context.fillText(line, margin, y);
      y += lineHeight;
    }
  }

  startPage();
  for (const call of calls) {
    if (y + 69 > pageHeight - margin) await nextPage();
    context.fillStyle = '#d4d4d8';
    context.fillRect(margin, y, pageWidth - margin * 2, 0.5);
    y += 10;
    context.fillStyle = '#18181b';
    await paragraph(call.customerName, 'bold 13px Arial, sans-serif', 17);
    const direction = call.direction === 'outgoing' ? 'Outgoing' : 'Incoming';
    const metadata = `${dateFormat.format(new Date(call.calledAt))} IST · ${direction} · Logged by ${call.loggedByName}`;
    await paragraph(metadata, '10px Arial, sans-serif', 15);
    y += 3;
    await paragraph(call.notes, '12px Arial, sans-serif', 16);
    y += 12;
  }
  pages.push(await capturePage(canvas));
  return pages;
}

function pdfBlob(images) {
  const chunks = [];
  const offsets = [0];
  const encoder = new TextEncoder();
  let length = 0;

  function append(...parts) {
    for (const part of parts) {
      const chunk = typeof part === 'string' ? encoder.encode(part) : part;
      length += chunk instanceof Blob ? chunk.size : chunk.byteLength;
      chunks.push(chunk);
    }
  }

  function object(...parts) {
    const number = offsets.length;
    offsets.push(length);
    append(`${number} 0 obj\n`, ...parts, '\nendobj\n');
  }

  append('%PDF-1.4\n%', Uint8Array.of(0xe2, 0xe3, 0xcf, 0xd3), '\n');
  object('<< /Type /Catalog /Pages 2 0 R >>');
  const pages = images.map((_, index) => `${index * 3 + 3} 0 R`).join(' ');
  object(`<< /Type /Pages /Count ${images.length} /Kids [${pages}] >>`);
  for (const image of images) {
    const pageId = offsets.length;
    const draw = `q\n${pageWidth} 0 0 ${pageHeight} 0 0 cm\n/Im0 Do\nQ\n`;
    object(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /XObject << /Im0 ${pageId + 1} 0 R >> >> /Contents ${pageId + 2} 0 R >>`);
    object(`<< /Type /XObject /Subtype /Image /Width ${pageWidth * scale} /Height ${pageHeight * scale} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${image.size} >>\nstream\n`, image, '\nendstream');
    object(`<< /Length ${draw.length} >>\nstream\n${draw}endstream`);
  }
  const xref = length;
  append(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`);
  for (const offset of offsets.slice(1)) append(`${String(offset).padStart(10, '0')} 00000 n \n`);
  append(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(chunks, { type: 'application/pdf' });
}

export async function downloadCallLogPdf(calls, filename, title = 'Call Log') {
  const pdf = pdfBlob(await renderPages(title, calls));
  const url = URL.createObjectURL(pdf);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
