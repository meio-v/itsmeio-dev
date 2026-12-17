// Small pixel icons drawn on a 16-unit grid.
type IconProps = { className?: string };

function Pixels({ rects, className }: { rects: [number, number, number, number][]; className?: string }) {
  return (
    <svg className={className} viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" shapeRendering="crispEdges" fill="currentColor">
      {rects.map(([x, y, w, h], i) => <rect key={i} x={x} y={y} width={w} height={h} />)}
    </svg>
  );
}

export const WorkIcon = (p: IconProps) => <Pixels {...p} rects={[[5, 2, 6, 1], [5, 2, 1, 3], [10, 2, 1, 3], [1, 4, 14, 1], [1, 4, 1, 10], [14, 4, 1, 10], [1, 13, 14, 1], [1, 8, 14, 1], [7, 7, 2, 3]]} />;
export const DevlogIcon = (p: IconProps) => <Pixels {...p} rects={[[11, 1, 2, 1], [10, 2, 1, 1], [13, 2, 1, 2], [9, 3, 1, 1], [12, 4, 1, 1], [8, 4, 1, 1], [11, 5, 1, 1], [7, 5, 1, 1], [10, 6, 1, 1], [6, 6, 1, 1], [9, 7, 1, 1], [5, 7, 1, 1], [8, 8, 1, 1], [4, 8, 1, 1], [7, 9, 1, 1], [3, 9, 1, 2], [6, 10, 1, 1], [3, 11, 3, 1], [2, 12, 2, 1], [1, 14, 14, 1]]} />;
export const GamesIcon = (p: IconProps) => <Pixels {...p} rects={[[3, 3, 10, 1], [2, 4, 1, 1], [13, 4, 1, 1], [1, 5, 1, 7], [14, 5, 1, 7], [2, 12, 3, 1], [11, 12, 3, 1], [5, 11, 6, 1], [4, 6, 1, 3], [3, 7, 3, 1], [10, 6, 1, 1], [12, 8, 1, 1]]} />;
export const ArchiveIcon = (p: IconProps) => <Pixels {...p} rects={[[1, 2, 14, 1], [1, 2, 1, 4], [14, 2, 1, 4], [1, 5, 14, 1], [2, 6, 1, 8], [13, 6, 1, 8], [2, 13, 12, 1], [6, 8, 4, 1]]} />;
export const PostIcon = (p: IconProps) => <Pixels {...p} rects={[[3, 1, 7, 1], [3, 1, 1, 14], [3, 14, 10, 1], [12, 4, 1, 11], [10, 1, 1, 3], [10, 3, 3, 1], [11, 2, 1, 1], [5, 5, 4, 1], [5, 7, 6, 1], [5, 9, 6, 1], [5, 11, 5, 1]]} />;
export const NoteIcon = (p: IconProps) => <Pixels {...p} rects={[[6, 2, 1, 9], [7, 2, 6, 1], [7, 3, 6, 1], [12, 4, 1, 7], [3, 10, 4, 1], [3, 11, 4, 2], [9, 11, 4, 2], [9, 10, 4, 1]]} />;
