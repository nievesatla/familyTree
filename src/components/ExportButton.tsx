import { useEffect, useRef, useState, type RefObject } from 'react';
import { buildTreeSvg, canShareFile, download, exportFileName, shareOrDownload, svgToPng, type ExportOptions } from '../lib/exportTree';
import './ExportButton.css';

interface Props {
  svgRef: RefObject<SVGSVGElement | null>;
  options: () => ExportOptions;
}

type Busy = null | 'png' | 'svg';

/**
 * "Export" next to the zoom buttons: save the whole tree as a picture. On
 * iPhone and iPad the PNG goes to the share sheet (Messages, Photos, Mail…);
 * elsewhere it downloads.
 */
export function ExportButton({ svgRef, options }: Props) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<Busy>(null);
  const [error, setError] = useState<string | null>(null);
  // Safari sometimes refuses to share once the tap is a few seconds old; then
  // the finished picture waits behind a second tap.
  const [ready, setReady] = useState<File | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const touch = typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches;

  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      if (!menuRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [open]);

  const run = async (kind: 'png' | 'svg') => {
    const svg = svgRef.current;
    if (!svg) return;
    setBusy(kind);
    setError(null);
    setReady(null);
    try {
      const tree = await buildTreeSvg(svg, options());
      if (kind === 'svg') {
        download(new Blob([tree.svg], { type: 'image/svg+xml' }), exportFileName('svg'));
      } else {
        const file = new File([await svgToPng(tree)], exportFileName('png'), { type: 'image/png' });
        try {
          await shareOrDownload(file, touch);
        } catch {
          setReady(file);
          return;
        }
      }
      setOpen(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not make the picture.');
    } finally {
      setBusy(null);
    }
  };

  const shareReady = async () => {
    if (!ready) return;
    const file = ready;
    setReady(null);
    setOpen(false);
    try {
      await navigator.share({ files: [file], title: file.name });
    } catch (e) {
      if (!(e instanceof DOMException && e.name === 'AbortError')) download(file);
    }
  };

  const shareLabel = touch && typeof File !== 'undefined' && canShareProbe() ? 'Share as picture (PNG)' : 'Save as picture (PNG)';

  return (
    <div className="export" ref={menuRef}>
      <button onClick={() => setOpen((o) => !o)} aria-haspopup="menu" aria-expanded={open}>
        Export
      </button>
      {open ? (
        <div className="export-menu" role="menu">
          {ready ? (
            <button role="menuitem" className="primary" onClick={shareReady}>
              Your picture is ready: Share
            </button>
          ) : (
            <>
              <button role="menuitem" onClick={() => run('png')} disabled={!!busy}>
                {busy === 'png' ? 'Making picture…' : shareLabel}
              </button>
              <button role="menuitem" onClick={() => run('svg')} disabled={!!busy}>
                {busy === 'svg' ? 'Making file…' : 'Save for printing (SVG)'}
              </button>
            </>
          )}
          <p className="muted">The whole tree, with names and the legend.</p>
          {error ? <p className="error">{error}</p> : null}
        </div>
      ) : null}
    </div>
  );
}

function canShareProbe(): boolean {
  try {
    return canShareFile(new File([''], 'tree.png', { type: 'image/png' }));
  } catch {
    return false;
  }
}
