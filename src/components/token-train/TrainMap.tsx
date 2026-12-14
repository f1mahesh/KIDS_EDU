import { useCallback, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import {
  ConnectionMode, Handle, MarkerType, Position, ReactFlow,
  type Connection, type CoordinateExtent, type Edge, type Node, type NodeProps, type OnNodesChange, type XYPosition
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';

const shapes = [
  { id: 'rounded', icon: '▢', label: 'Rounded' },
  { id: 'circle', icon: '○', label: 'Circle' },
  { id: 'triangle', icon: '△', label: 'Triangle' }
] as const;
export type StationShape = typeof shapes[number]['id'];
const stationSize = 92;
const stationStyle = { width: stationSize, height: stationSize };
const mapPadding = 17;
const arrowMoves: Record<string, XYPosition> = {
  ArrowLeft: { x: -8, y: 0 }, ArrowRight: { x: 8, y: 0 }, ArrowUp: { x: 0, y: -8 }, ArrowDown: { x: 0, y: 8 }
};
const clamp = (value: number) => Math.max(0, Math.min(1, value));

type StationData = {
  label: string;
  picture?: string;
  note?: string;
  order?: number;
  train?: boolean;
  selected?: boolean;
  choose?: () => void;
  shape?: StationShape;
  move?: (delta: XYPosition) => void;
};

export type StationNode = Node<StationData, 'station'>;

function Station({ data }: NodeProps<StationNode>) {
  const content = <>
    {data.picture && <span className="tt-station-picture" aria-hidden="true">{data.picture}</span>}
    <strong>{data.label}</strong>
    {data.note && <span className="tt-station-note">{data.note}</span>}
    {data.order ? <span className="tt-order" aria-label={`Stop ${data.order}`}>{data.order}</span> : null}
    {data.train && <span className="tt-engine" aria-hidden="true">🚂</span>}
  </>;

  return <div className="tt-node" data-shape={data.shape}>
    <Handle type="source" id="left" position={Position.Left} />
    <button className="tt-grip nopan" type="button" aria-label={`Move ${data.label} with arrow keys`} onKeyDown={(event) => {
      const delta = arrowMoves[event.key];
      if (!delta) return;
      event.preventDefault();
      data.move?.(delta);
    }}><span aria-hidden="true">⠿</span></button>
    {data.choose ? <button type="button" className="tt-station nodrag nopan" aria-pressed={data.selected ?? false}
      onClick={data.choose}>{content}</button>
      : <div className="tt-station">{content}</div>}
    <Handle type="source" id="right" position={Position.Right} />
  </div>;
}

const nodeTypes = { station: Station };

export function track(source: string, target: string, { active = false } = {}): Edge {
  const color = active ? '#975018' : '#48736b';
  return {
    id: `${source}-${target}`,
    source,
    target,
    className: active ? 'tt-track-used' : undefined,
    markerEnd: { type: MarkerType.ArrowClosed, color, width: 16, height: 16, markerUnits: 'userSpaceOnUse' },
    style: { strokeWidth: 3.4, stroke: color }
  };
}

export function TrainMap({ nodes, edges, mode, shape, onShapeChange, onLink, settings }: {
  nodes: StationNode[];
  edges: Edge[];
  mode: 'word' | 'routes';
  shape: StationShape;
  onShapeChange: (shape: StationShape) => void;
  onLink?: (source: string, target: string) => void;
  settings?: ReactNode;
}) {
  const map = useRef<HTMLDivElement>(null);
  const settingsId = useId();
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [positions, setPositions] = useState<Record<string, XYPosition>>({});
  const [measurements, setMeasurements] = useState<Record<string, { width: number; height: number }>>({});
  const [frontStation, setFrontStation] = useState<string>();
  const [connection, setConnection] = useState<Connection>();
  const moveWidth = Math.max(1, size.width - stationSize - 2 * mapPadding);
  const moveHeight = Math.max(1, size.height - stationSize - 2 * mapPadding);
  const extent: CoordinateExtent = [[mapPadding, mapPadding], [size.width - mapPadding, size.height - mapPadding]];

  useLayoutEffect(() => {
    const element = map.current;
    if (!element) return;
    const measure = () => {
      const { clientWidth: width, clientHeight: height } = element;
      setSize((current) => current.width === width && current.height === height ? current : { width, height });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const updateStations: OnNodesChange<StationNode> = useCallback((changes) => {
    for (const change of changes) {
      if (change.type === 'dimensions' && change.dimensions) {
        // Keep React Flow's measurements on controlled nodes so position updates preserve their handles and visibility.
        const dimensions = change.dimensions;
        setMeasurements((current) => ({ ...current, [change.id]: dimensions }));
      } else if (change.type === 'position' && change.position) {
        const { x, y } = change.position;
        const next = { x: clamp((x - mapPadding) / moveWidth), y: clamp((y - mapPadding) / moveHeight) };
        setPositions((current) => current[change.id]?.x === next.x && current[change.id]?.y === next.y
          ? current : { ...current, [change.id]: next });
        if (change.dragging) setFrontStation(change.id);
      }
    }
  }, [moveWidth, moveHeight]);

  const placed = nodes.map((node) => {
    const { x, y } = positions[node.id] ?? node.position;
    return {
      ...node,
      style: stationStyle,
      initialWidth: stationSize,
      initialHeight: stationSize,
      measured: measurements[node.id],
      zIndex: node.id === frontStation ? 1 : 0,
      dragHandle: '.tt-grip',
      position: { x: mapPadding + x * moveWidth, y: mapPadding + y * moveHeight },
      data: {
        ...node.data,
        shape,
        move: (delta: XYPosition) => {
          setFrontStation(node.id);
          setPositions((current) => {
            const last = current[node.id] ?? node.position;
            return { ...current, [node.id]: { x: clamp(last.x + delta.x / moveWidth), y: clamp(last.y + delta.y / moveHeight) } };
          });
        }
      }
    };
  });
  const placedEdges = edges.map((edge) => {
    const source = nodes.find((node) => node.id === edge.source);
    const target = nodes.find((node) => node.id === edge.target);
    const backwards = (source?.position.x ?? 0) > (target?.position.x ?? 0);
    const chosen = connection?.source === edge.source && connection.target === edge.target ? connection : undefined;
    return {
      ...edge,
      sourceHandle: chosen?.sourceHandle ?? (backwards ? 'left' : 'right'),
      targetHandle: chosen?.targetHandle ?? (backwards ? 'right' : 'left')
    };
  });

  return <>
    <div className="tt-map-bar">
      <p className="tt-map-help">{onLink ? 'Drag from dot to dot, or tap a stop.' : 'Grab the top of a stop to move it.'}</p>
      <details className="tt-map-settings" onKeyDown={(event) => {
        if (event.key === 'Escape' && event.currentTarget.open) {
          event.currentTarget.open = false;
          event.currentTarget.querySelector('summary')?.focus();
        }
      }}>
        <summary aria-label="Map settings" className="tt-light"><span aria-hidden="true">⚙</span></summary>
        <div className="tt-map-tools">
          {settings}
          <span className="tt-shape-label" id={settingsId}>Shape for all stops</span>
          <div className="tt-shapes" role="group" aria-labelledby={settingsId}>
            {shapes.map(({ id, icon, label }) => <button type="button" key={id} className="tt-light"
              aria-pressed={shape === id} onClick={() => onShapeChange(id)}>
              <span aria-hidden="true">{icon}</span> {label}
            </button>)}
          </div>
          <button type="button" className="tt-light" disabled={Object.keys(positions).length === 0} onClick={() => {
            setPositions({});
            setFrontStation(undefined);
          }}>Reset layout</button>
          <small>Grab the top of a stop to move it.</small>
        </div>
      </details>
    </div>
    <div ref={map} className={`tt-map tt-map-${mode}`} role="group" aria-label="Train map">
      {size.width > 0 && <ReactFlow nodes={placed} edges={placedEdges} nodeTypes={nodeTypes} nodeExtent={extent}
        connectionMode={ConnectionMode.Loose} nodesConnectable={Boolean(onLink)} connectionRadius={23}
        onNodesChange={updateStations} nodeDragThreshold={5} onConnect={(link) => {
          setConnection(link);
          onLink?.(link.source, link.target);
        }}
        isValidConnection={({ source, target }) => source !== target && (mode === 'word' || source === 'start')}
        elementsSelectable={false} edgesReconnectable={false} nodesFocusable={false} edgesFocusable={false}
        autoPanOnNodeDrag={false} autoPanOnConnect={false} panOnDrag={false} panOnScroll={false}
        zoomOnDoubleClick={false} zoomOnScroll={false} zoomOnPinch={false} />}
    </div>
  </>;
}
