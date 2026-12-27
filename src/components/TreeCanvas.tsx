import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react';
import type { FamilyGraph } from '../lib/graph';
import { isMarriedIn, type VisiblePerson } from '../lib/kinship';
import { NODE_H, NODE_W, type Layout } from '../lib/layout';
import { ExportButton } from './ExportButton';

interface Props {
  graph: FamilyGraph;
  layout: Layout;
  /** Kinship info per node, when showing one person's view. */
  visible?: Map<string, VisiblePerson>;
  selectedId?: string | null;
  focusId?: string | null;
  onSelect: (id: string | null) => void;
}

interface View {
  x: number;
  y: number;
  scale: number;
}

const MIN_SCALE = 0.2;
const MAX_SCALE = 2.5;

/**
 * Pan by dragging (mouse, pen or one finger), zoom with the wheel, trackpad
 * or two-finger pinch, double tap, or the buttons. Tap a person to open them.
 */
export function TreeCanvas({ graph, layout, visible, selectedId, focusId, onSelect }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  // Phones start a little zoomed out, so you and your partner both fit.
  const [view, setViewState] = useState<View>(() => ({
    x: 40,
    y: 40,
    scale: typeof window !== 'undefined' && window.innerWidth < 700 ? 0.7 : 1,
  }));
  const viewRef = useRef(view);
  const setView = useCallback((next: View | ((v: View) => View)) => {
    setViewState((v) => {
      const value = typeof next === 'function' ? next(v) : next;
      viewRef.current = value;
      return value;
    });
  }, []);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const drag = useRef<{
    startX: number;
    startY: number;
    view: View;
    moved: boolean;
    pinch?: number;
    personId: string | null;
    touch: boolean;
  } | null>(null);
  const lastTap = useRef<{ t: number; x: number; y: number } | null>(null);

  const centerOn = useCallback(
    (id?: string | null) => {
      const wrap = wrapRef.current;
      if (!wrap) return;
      const { width, height } = wrap.getBoundingClientRect();
      const node = id ? layout.nodes.get(id) : undefined;
      if (node) {
        // Center on you and your partner together, when they're side by side.
        const partners = [...(graph.nodes.get(node.id)?.partners ?? [])]
          .map((p) => layout.nodes.get(p))
          .filter((p) => p && p.generation === node.generation);
        const xs = [node, ...partners].map((p) => p!.x + NODE_W / 2);
        const midX = xs.reduce((a, b) => a + b, 0) / xs.length;
        setView((v) => ({
          scale: v.scale,
          x: width / 2 - midX * v.scale,
          y: height / 2 - (node.y + NODE_H / 2) * v.scale,
        }));
      } else {
        // Fit everything.
        const scale = Math.max(
          MIN_SCALE,
          Math.min(1, (width - 80) / Math.max(layout.width, 1), (height - 80) / Math.max(layout.height, 1)),
        );
        setView({ scale, x: (width - layout.width * scale) / 2, y: (height - layout.height * scale) / 2 });
      }
    },
    [layout, graph, setView],
  );

  // Center on "you" (or fit) when the tree first appears or changes shape.
  const layoutKey = `${layout.nodes.size}:${focusId ?? ''}`;
  useEffect(() => {
    centerOn(focusId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layoutKey]);

  // Keep the same spot in the middle when the canvas changes size (rotating
  // an iPad, opening the side panel, the phone keyboard).
  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap || typeof ResizeObserver === 'undefined') return;
    let last = wrap.getBoundingClientRect();
    const ro = new ResizeObserver(() => {
      const now = wrap.getBoundingClientRect();
      const dx = (now.width - last.width) / 2;
      const dy = (now.height - last.height) / 2;
      last = now;
      if (dx || dy) setView((v) => ({ ...v, x: v.x + dx, y: v.y + dy }));
    });
    ro.observe(wrap);
    return () => ro.disconnect();
  }, [setView]);

  const zoomAt = useCallback(
    (factor: number, cx: number, cy: number) =>
      setView((v) => {
        const scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, v.scale * factor));
        const k = scale / v.scale;
        return { scale, x: cx - (cx - v.x) * k, y: cy - (cy - v.y) * k };
      }),
    [setView],
  );

  // Native listeners: the wheel needs preventDefault (trackpad pinch on iPad
  // and Mac would otherwise zoom the page), and Safari's own pinch gesture
  // events must not zoom the page either.
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const onWheel = (e: globalThis.WheelEvent) => {
      e.preventDefault();
      const rect = svg.getBoundingClientRect();
      // Trackpad pinch arrives as ctrl+wheel with small deltas: zoom faster.
      const speed = e.ctrlKey ? 0.01 : 0.0015;
      zoomAt(Math.exp(-e.deltaY * speed), e.clientX - rect.left, e.clientY - rect.top);
    };
    const stop = (e: Event) => e.preventDefault();
    svg.addEventListener('wheel', onWheel, { passive: false });
    svg.addEventListener('gesturestart', stop);
    svg.addEventListener('gesturechange', stop);
    return () => {
      svg.removeEventListener('wheel', onWheel);
      svg.removeEventListener('gesturestart', stop);
      svg.removeEventListener('gesturechange', stop);
    };
  }, [zoomAt]);

  const startDrag = (x: number, y: number, personId: string | null, touch: boolean, moved = false) => {
    const pts = [...pointers.current.values()];
    drag.current = {
      startX: x,
      startY: y,
      view: viewRef.current,
      moved,
      personId,
      touch,
      pinch: pts.length === 2 ? Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) : undefined,
    };
  };

  const onPointerDown = (e: PointerEvent) => {
    // Read the person under the pointer before capture retargets later events.
    const personId = (e.target as Element).closest('[data-person]')?.getAttribute('data-person') ?? null;
    capture(e);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    // A second finger turns a drag into a pinch and is never a tap.
    startDrag(e.clientX, e.clientY, personId, e.pointerType === 'touch', pointers.current.size > 1);
  };

  const onPointerMove = (e: PointerEvent) => {
    if (!drag.current || !pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const pts = [...pointers.current.values()];
    if (pts.length === 2 && drag.current.pinch) {
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      const rect = wrapRef.current!.getBoundingClientRect();
      const cx = (pts[0].x + pts[1].x) / 2 - rect.left;
      const cy = (pts[0].y + pts[1].y) / 2 - rect.top;
      zoomAt(dist / drag.current.pinch, cx, cy);
      drag.current.pinch = dist;
      drag.current.moved = true;
      return;
    }
    const dx = e.clientX - drag.current.startX;
    const dy = e.clientY - drag.current.startY;
    // Fingers wobble more than a mouse, so taps get more slack.
    if (Math.hypot(dx, dy) > (drag.current.touch ? 10 : 4)) drag.current.moved = true;
    const start = drag.current.view;
    setView({ ...start, x: start.x + dx, y: start.y + dy });
  };

  const onPointerUp = (e: PointerEvent) => {
    pointers.current.delete(e.pointerId);
    const d = drag.current;
    if (pointers.current.size > 0) {
      // One finger lifted from a pinch: keep panning from where the other is,
      // without a jump.
      const [rest] = [...pointers.current.values()];
      if (d) startDrag(rest.x, rest.y, null, d.touch, true);
      return;
    }
    drag.current = null;
    if (!d || d.moved || e.type === 'pointercancel') return;
    if (d.personId) {
      onSelect(d.personId);
      lastTap.current = null;
      return;
    }
    // Double tap (or double click) on the background zooms in there.
    const now = Date.now();
    const prev = lastTap.current;
    const rect = wrapRef.current!.getBoundingClientRect();
    if (prev && now - prev.t < 320 && Math.hypot(e.clientX - prev.x, e.clientY - prev.y) < 30) {
      zoomAt(1.6, e.clientX - rect.left, e.clientY - rect.top);
      lastTap.current = null;
    } else {
      lastTap.current = { t: now, x: e.clientX, y: e.clientY };
      onSelect(null);
    }
  };

  const rect = wrapRef.current?.getBoundingClientRect();

  return (
    <div className="canvas" ref={wrapRef}>
      <svg
        ref={svgRef}
        className="canvas-svg"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        <g transform={`translate(${view.x},${view.y}) scale(${view.scale})`}>
          {layout.edges.map((edge, i) => (
            <g key={i} className={`edge-group tone-${edge.tone}${edge.dim ? ' dim' : ''}`}>
              <path d={edge.path} className={`edge edge-${edge.kind}`} />
              {edge.marker ? (
                // Two linked rings: the spouse marker.
                <g className="spouse-marker" transform={`translate(${edge.marker.x},${edge.marker.y})`}>
                  <circle r={11} className="spouse-marker-bg" />
                  <circle cx={-3.5} r={5} />
                  <circle cx={3.5} r={5} />
                </g>
              ) : null}
            </g>
          ))}
          {[...layout.nodes.values()].map((placed) => {
            const node = graph.nodes.get(placed.id);
            if (!node) return null;
            const p = node.primary;
            const info = visible?.get(placed.id);
            const connector = info?.kind === 'connector';
            const marriedIn = !!info && isMarriedIn(info.kind);
            const classes = [
              'person',
              info ? `kind-${info.kind}` : '',
              marriedIn ? 'married-in' : info && !connector ? 'blood-line' : '',
              p.isLiving ? 'living' : 'deceased',
              selectedId === placed.id ? 'selected' : '',
            ].join(' ');
            const initials = `${p.firstName[0] ?? ''}${p.lastName[0] ?? ''}`.toUpperCase();
            const clipId = `clip-${placed.id.replace(/[^a-zA-Z0-9]/g, '')}`;
            return (
              <g key={placed.id} data-person={placed.id} className={classes} transform={`translate(${placed.x},${placed.y})`}>
                <rect width={NODE_W} height={NODE_H} rx={12} />
                <clipPath id={clipId}>
                  <circle cx={32} cy={NODE_H / 2} r={22} />
                </clipPath>
                <circle className="avatar-bg" cx={32} cy={NODE_H / 2} r={22} />
                <circle className="avatar-ring" cx={32} cy={NODE_H / 2} r={23.5} />
                {p.photoUrl && !connector ? (
                  <image href={p.photoUrl} x={10} y={NODE_H / 2 - 22} width={44} height={44} clipPath={`url(#${clipId})`} preserveAspectRatio="xMidYMid slice" />
                ) : (
                  <text className="initials" x={32} y={NODE_H / 2 + 5} textAnchor="middle">
                    {initials}
                  </text>
                )}
                <text className="name" x={62} y={26}>
                  {truncate(p.firstName, 14)}
                </text>
                <text className="name" x={62} y={42}>
                  {truncate(p.lastName, 14)}
                  {!p.isLiving ? ' †' : ''}
                </text>
                {info && info.kind !== 'self' ? (
                  <text className="label" x={62} y={56}>
                    {truncate(info.label, 22)}
                  </text>
                ) : null}
                {marriedIn ? (
                  <g className="inlaw-badge" transform={`translate(${NODE_W - 58},-9)`}>
                    <rect width={52} height={18} rx={9} />
                    <text x={26} y={12.5} textAnchor="middle">
                      IN-LAW
                    </text>
                  </g>
                ) : null}
                {info?.kind === 'self' ? (
                  <text className="label" x={62} y={56}>
                    You
                  </text>
                ) : null}
              </g>
            );
          })}
        </g>
      </svg>
      {visible ? (
        <div className="legend" aria-label="Legend">
          <span><i className="sw sw-self" /> You</span>
          <span><i className="sw sw-blood" /> Blood relative</span>
          <span><i className="sw sw-inlaw" /> In-law</span>
          <span><i className="sw sw-spouse" /> Spouse</span>
          <span><i className="sw sw-connector" /> Outside your view</span>
        </div>
      ) : null}
      <div className="canvas-controls">
        <button onClick={() => rect && zoomAt(1.2, rect.width / 2, rect.height / 2)} aria-label="Zoom in">
          +
        </button>
        <button onClick={() => rect && zoomAt(1 / 1.2, rect.width / 2, rect.height / 2)} aria-label="Zoom out">
          −
        </button>
        <button onClick={() => centerOn(null)}>Fit</button>
        {focusId ? <button onClick={() => centerOn(focusId)}>Me</button> : null}
        <ExportButton svgRef={svgRef} options={() => exportOptions(graph, layout, visible, focusId)} />
      </div>
    </div>
  );
}

function exportOptions(graph: FamilyGraph, layout: Layout, visible?: Map<string, VisiblePerson>, focusId?: string | null) {
  const me = focusId ? graph.nodes.get(focusId)?.primary : undefined;
  const date = new Date().toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
  // Faded people who only connect the family aren't counted, as on screen.
  const count = [...layout.nodes.keys()].filter((id) => visible?.get(id)?.kind !== 'connector').length;
  return {
    title: me ? `${me.firstName} ${me.lastName}'s family tree`.replace(/\s+'/, "'") : 'Family tree',
    subtitle: `${count} ${count === 1 ? 'person' : 'people'} · ${date}`,
  };
}

function truncate(s: string, n: number) {
  return s.length > n ? `${s.slice(0, n - 1)}…` : s;
}

/** Keep receiving a pointer's events after it leaves the element. Can throw for a pointer the browser already dropped. */
function capture(e: PointerEvent) {
  try {
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
  } catch {
    // ignore
  }
}
