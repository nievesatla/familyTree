import { useCallback, useEffect, useRef, useState, type PointerEvent, type WheelEvent } from 'react';
import type { FamilyGraph } from '../lib/graph';
import type { VisiblePerson } from '../lib/kinship';
import { NODE_H, NODE_W, type Layout } from '../lib/layout';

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
 * Pan by dragging the background (mouse, pen or one finger), zoom with the
 * wheel, pinch, or the buttons. Click a person to select them.
 */
export function TreeCanvas({ graph, layout, visible, selectedId, focusId, onSelect }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<View>({ x: 40, y: 40, scale: 1 });
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const drag = useRef<{ startX: number; startY: number; view: View; moved: boolean; pinch?: number; personId: string | null } | null>(null);

  const centerOn = useCallback(
    (id?: string | null) => {
      const wrap = wrapRef.current;
      if (!wrap) return;
      const { width, height } = wrap.getBoundingClientRect();
      const node = id ? layout.nodes.get(id) : undefined;
      if (node) {
        setView((v) => ({
          scale: v.scale,
          x: width / 2 - (node.x + NODE_W / 2) * v.scale,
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
    [layout],
  );

  // Center on "you" (or fit) when the tree first appears or changes shape.
  const layoutKey = `${layout.nodes.size}:${focusId ?? ''}`;
  useEffect(() => {
    centerOn(focusId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layoutKey]);

  const zoomAt = (factor: number, cx: number, cy: number) =>
    setView((v) => {
      const scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, v.scale * factor));
      const k = scale / v.scale;
      return { scale, x: cx - (cx - v.x) * k, y: cy - (cy - v.y) * k };
    });

  const onWheel = (e: WheelEvent) => {
    const rect = wrapRef.current!.getBoundingClientRect();
    zoomAt(Math.exp(-e.deltaY * 0.0015), e.clientX - rect.left, e.clientY - rect.top);
  };

  const onPointerDown = (e: PointerEvent) => {
    // Read the person under the pointer before capture retargets later events.
    const personId = (e.target as Element).closest('[data-person]')?.getAttribute('data-person') ?? null;
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const pts = [...pointers.current.values()];
    drag.current = {
      startX: e.clientX,
      startY: e.clientY,
      view,
      moved: false,
      personId,
      pinch: pts.length === 2 ? Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) : undefined,
    };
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
    if (Math.abs(dx) + Math.abs(dy) > 4) drag.current.moved = true;
    const start = drag.current.view;
    setView((v) => ({ ...v, x: start.x + dx, y: start.y + dy }));
  };

  const onPointerUp = (e: PointerEvent) => {
    pointers.current.delete(e.pointerId);
    const d = drag.current;
    if (pointers.current.size === 0) drag.current = null;
    if (d && !d.moved) {
      // A click, not a drag: select the person under the pointer, if any.
      onSelect(d.personId);
    }
  };

  const rect = wrapRef.current?.getBoundingClientRect();

  return (
    <div className="canvas" ref={wrapRef}>
      <svg
        className="canvas-svg"
        onWheel={onWheel}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        <g transform={`translate(${view.x},${view.y}) scale(${view.scale})`}>
          {layout.edges.map((edge, i) => (
            <path key={i} d={edge.path} className={`edge edge-${edge.kind}${edge.dim ? ' dim' : ''}`} />
          ))}
          {[...layout.nodes.values()].map((placed) => {
            const node = graph.nodes.get(placed.id);
            if (!node) return null;
            const p = node.primary;
            const info = visible?.get(placed.id);
            const connector = info?.kind === 'connector';
            const classes = [
              'person',
              info ? `kind-${info.kind}` : '',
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
      <div className="canvas-controls">
        <button onClick={() => rect && zoomAt(1.2, rect.width / 2, rect.height / 2)} aria-label="Zoom in">
          +
        </button>
        <button onClick={() => rect && zoomAt(1 / 1.2, rect.width / 2, rect.height / 2)} aria-label="Zoom out">
          −
        </button>
        <button onClick={() => centerOn(null)}>Fit</button>
        {focusId ? <button onClick={() => centerOn(focusId)}>Me</button> : null}
      </div>
    </div>
  );
}

function truncate(s: string, n: number) {
  return s.length > n ? `${s.slice(0, n - 1)}…` : s;
}
