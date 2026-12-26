/**
 * Turn the tree on screen into a standalone picture for sharing.
 *
 * The live SVG gets its look from styles.css, which a standalone file can't
 * see, so every element's computed style is copied onto its clone. That way
 * the export always matches what's on screen, whatever the stylesheet says.
 * The whole tree is drawn (not just the part in view), with a title and a
 * legend of the styles actually used.
 */

const SVG_NS = 'http://www.w3.org/2000/svg';
const XLINK_NS = 'http://www.w3.org/1999/xlink';

/** Style properties that change how an SVG element is drawn. */
const STYLE_PROPS = [
  'fill',
  'fill-opacity',
  'stroke',
  'stroke-width',
  'stroke-dasharray',
  'stroke-opacity',
  'stroke-linecap',
  'stroke-linejoin',
  'opacity',
  'font-family',
  'font-size',
  'font-weight',
  'font-style',
  'letter-spacing',
  'visibility',
  'display',
];

const PAD = 32;
const HEADER_H = 64;
const LEGEND_H = 44;
/** Retina sharpness, but kept under the ~16.7 million pixel canvas cap of iPhone Safari. */
const MAX_SCALE = 2;
const MAX_PIXELS = 16_000_000;

export interface ExportOptions {
  title: string;
  subtitle?: string;
}

export interface TreeExport {
  svg: string;
  width: number;
  height: number;
}

interface LegendEntry {
  label: string;
  selector: string;
  line?: boolean;
}

// Selectors cover both the current styling and the planned in-law styling.
const LEGEND: LegendEntry[] = [
  { label: 'You', selector: '.person.kind-self > rect' },
  { label: 'Blood relative', selector: '.person.blood-line > rect, .person.kind-blood > rect' },
  {
    label: 'In-law',
    selector:
      '.person.married-in > rect, .person.kind-inlaw > rect, .person.kind-partner > rect, .person.kind-relativePartner > rect',
  },
  { label: 'Spouse', selector: '.edge-partner', line: true },
  { label: 'Outside your view', selector: '.person.kind-connector > rect' },
];

/** Build a standalone SVG of the whole tree drawn in `svg`. */
export async function buildTreeSvg(svg: SVGSVGElement, opts: ExportOptions): Promise<TreeExport> {
  const content = svg.querySelector(':scope > g') as SVGGElement | null;
  if (!content) throw new Error('There is no tree to export yet.');

  // Draw nobody as selected: take the highlight off while styles are read.
  const selected = [...svg.querySelectorAll('.selected')];
  selected.forEach((el) => el.classList.remove('selected'));
  let clone: SVGGElement;
  let legend: SVGGElement;
  let legendWidth: number;
  try {
    clone = content.cloneNode(true) as SVGGElement;
    copyStyles(content, clone);
    ({ group: legend, width: legendWidth } = buildLegend(svg));
  } finally {
    selected.forEach((el) => el.classList.add('selected'));
  }

  const box = safeBBox(content);
  const rootStyle = getComputedStyle(svg.ownerDocument.documentElement);
  const background = rootStyle.getPropertyValue('--bg').trim() || '#f6f4ef';
  const ink = rootStyle.getPropertyValue('--ink').trim() || '#1f2a24';
  const muted = rootStyle.getPropertyValue('--muted').trim() || '#6b746f';
  const font = rootStyle.fontFamily || 'system-ui, -apple-system, sans-serif';

  const titleWidth = Math.max(measure(opts.title, 22, 700, font), measure(opts.subtitle ?? '', 13, 400, font));
  const width = Math.ceil(Math.max(box.width, legendWidth, titleWidth) + PAD * 2);
  const height = Math.ceil(HEADER_H + box.height + (legendWidth ? LEGEND_H : 0) + PAD * 2);

  const out = document.createElementNS(SVG_NS, 'svg');
  // The serializer adds the SVG namespace itself; setting it too duplicates it.
  out.setAttributeNS('http://www.w3.org/2000/xmlns/', 'xmlns:xlink', XLINK_NS);
  out.setAttribute('width', String(width));
  out.setAttribute('height', String(height));
  out.setAttribute('viewBox', `0 0 ${width} ${height}`);
  out.setAttribute('font-family', font);

  const bg = el('rect', { width, height, fill: background });
  out.appendChild(bg);

  out.appendChild(el('text', { x: PAD, y: PAD + 20, fill: ink, 'font-size': 22, 'font-weight': 700 }, opts.title));
  if (opts.subtitle) {
    out.appendChild(el('text', { x: PAD, y: PAD + 42, fill: muted, 'font-size': 13 }, opts.subtitle));
  }

  // Center the tree when the title or legend is wider than it.
  const offsetX = PAD + (width - PAD * 2 - box.width) / 2 - box.x;
  const offsetY = PAD + HEADER_H - box.y;
  clone.setAttribute('transform', `translate(${offsetX},${offsetY})`);
  out.appendChild(clone);

  if (legendWidth) {
    legend.setAttribute('transform', `translate(${PAD},${PAD + HEADER_H + box.height + 24})`);
    legend.setAttribute('fill', muted);
    out.appendChild(legend);
  }

  await inlineImages(out);
  return { svg: new XMLSerializer().serializeToString(out), width, height };
}

/** Render the SVG to a PNG, as sharp as the device allows. */
export async function svgToPng({ svg, width, height }: TreeExport): Promise<Blob> {
  const scale = Math.min(MAX_SCALE, Math.sqrt(MAX_PIXELS / (width * height)));
  const img = new Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await img.decode();
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.floor(width * scale));
  canvas.height = Math.max(1, Math.floor(height * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('This browser cannot make images.');
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('The image was too large to make.'))), 'image/png'),
  );
}

export function exportFileName(ext: 'png' | 'svg', date = new Date()): string {
  const d = `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
  return `family-tree-${d}.${ext}`;
}

/**
 * Hand the file to the share sheet on phones and tablets that support it,
 * otherwise download it. Returns 'shared', 'downloaded' or 'cancelled'.
 */
export async function shareOrDownload(file: File, preferShare: boolean): Promise<'shared' | 'downloaded' | 'cancelled'> {
  if (preferShare && canShareFile(file)) {
    try {
      await navigator.share({ files: [file], title: file.name });
      return 'shared';
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return 'cancelled';
      // NotAllowedError: the tap "expired" while the picture was being made.
      if (e instanceof DOMException && e.name === 'NotAllowedError') throw e;
    }
  }
  download(file);
  return 'downloaded';
}

export function canShareFile(file: File): boolean {
  return typeof navigator !== 'undefined' && !!navigator.canShare && navigator.canShare({ files: [file] });
}

export function download(file: Blob & { name?: string }, name = file.name ?? 'family-tree') {
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

// ---- helpers ----------------------------------------------------------------

function copyStyles(live: Element, clone: Element) {
  const cs = getComputedStyle(live);
  const style = STYLE_PROPS.map((p) => {
    const v = cs.getPropertyValue(p);
    return v ? `${p}:${v}` : '';
  })
    .filter(Boolean)
    .join(';');
  if (style) clone.setAttribute('style', style);
  clone.removeAttribute('class');
  const a = live.children;
  const b = clone.children;
  for (let i = 0; i < a.length && i < b.length; i++) copyStyles(a[i], b[i]);
}

function buildLegend(svg: SVGSVGElement): { group: SVGGElement; width: number } {
  const group = el('g', { 'font-size': 12 }) as SVGGElement;
  const font = getComputedStyle(svg).fontFamily;
  let x = 0;
  const entries: { label: string; swatch: SVGElement }[] = [];
  for (const entry of LEGEND) {
    // Prefer a living person's card, so the swatch shows the plain color.
    const matches = [...svg.querySelectorAll(entry.selector)];
    const sample = matches.find((m) => !m.parentElement?.classList.contains('deceased')) ?? matches[0];
    if (!sample) continue;
    const cs = getComputedStyle(sample);
    // A faded person fades their whole card, so carry the card's opacity over.
    const parentOpacity = sample.parentElement ? getComputedStyle(sample.parentElement).opacity : '1';
    const opacity = String(Number(cs.opacity || 1) * Number(parentOpacity || 1));
    const swatch = entry.line
      ? el('line', { x1: 0, y1: 7, x2: 24, y2: 7, stroke: cs.stroke, 'stroke-width': cs.strokeWidth, 'stroke-dasharray': cs.strokeDasharray, opacity })
      : el('rect', { x: 1, y: 1, width: 22, height: 13, rx: 3, fill: cs.fill, stroke: cs.stroke, 'stroke-width': cs.strokeWidth, 'stroke-dasharray': cs.strokeDasharray, opacity });
    entries.push({ label: entry.label, swatch });
  }
  if (svg.querySelector('.person.deceased')) entries.push({ label: '† Deceased', swatch: el('g', {}) });
  for (const { label, swatch } of entries) {
    const hasSwatch = swatch.tagName !== 'g';
    const g = el('g', { transform: `translate(${x},0)` });
    g.appendChild(swatch);
    g.appendChild(el('text', { x: hasSwatch ? 30 : 0, y: 12 }, label));
    group.appendChild(g);
    x += (hasSwatch ? 30 : 0) + measure(label, 12, 400, font) + 22;
  }
  return { group, width: entries.length ? x - 22 : 0 };
}

/** Photos must be inside the file, or the picture shows blanks. */
async function inlineImages(root: SVGSVGElement) {
  const images = [...root.querySelectorAll('image')];
  await Promise.all(
    images.map(async (img) => {
      const href = img.getAttribute('href') ?? img.getAttributeNS(XLINK_NS, 'href') ?? '';
      if (!href) return;
      let data = href.startsWith('data:') ? href : null;
      if (!data) {
        try {
          const res = await fetch(href, { mode: 'cors' });
          if (!res.ok) throw new Error(String(res.status));
          data = await blobToDataUrl(await res.blob());
        } catch {
          data = null;
        }
      }
      if (data) {
        img.setAttribute('href', data);
        img.setAttributeNS(XLINK_NS, 'xlink:href', data);
      } else {
        img.replaceWith(initialsFor(img));
      }
    }),
  );
}

/** When a photo can't be fetched, show initials like people without one. */
function initialsFor(img: SVGImageElement): SVGElement {
  const card = img.parentElement;
  const names = card ? [...card.querySelectorAll('text')].slice(0, 2).map((t) => t.textContent?.trim()[0] ?? '') : [];
  const x = Number(img.getAttribute('x') ?? 0) + Number(img.getAttribute('width') ?? 0) / 2;
  const y = Number(img.getAttribute('y') ?? 0) + Number(img.getAttribute('height') ?? 0) / 2 + 5;
  return el('text', { x, y, 'text-anchor': 'middle', 'font-size': 15, 'font-weight': 600, fill: '#2f6b4f' }, names.join('').toUpperCase());
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

function safeBBox(g: SVGGElement) {
  try {
    const b = g.getBBox();
    if (b.width && b.height) return { x: b.x, y: b.y, width: b.width, height: b.height };
  } catch {
    // jsdom and hidden elements
  }
  return { x: 0, y: 0, width: 0, height: 0 };
}

let measureCtx: CanvasRenderingContext2D | null | undefined;
function measure(text: string, size: number, weight: number, font: string): number {
  if (!text) return 0;
  if (measureCtx === undefined) {
    try {
      measureCtx = document.createElement('canvas').getContext('2d');
    } catch {
      measureCtx = null;
    }
  }
  if (!measureCtx) return text.length * size * 0.6;
  measureCtx.font = `${weight} ${size}px ${font}`;
  return measureCtx.measureText(text).width;
}

function el(tag: string, attrs: Record<string, string | number>, text?: string): SVGElement {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v !== '' && v !== undefined) node.setAttribute(k, String(v));
  }
  if (text !== undefined) node.textContent = text;
  return node;
}

function pad2(n: number) {
  return String(n).padStart(2, '0');
}
