export interface Point2D {
  x: number; // normalized 0..1 from left
  y: number; // normalized 0..1 from top
}

export interface PlateProjectionConfig {
  topLeft: Point2D;     // Table 1 (row=0, col=0)
  topRight: Point2D;    // Table 8 (row=0, col=7)
  bottomLeft: Point2D;  // Table 49 (row=6, col=0)
  bottomRight: Point2D; // Table 56 (row=6, col=7)
  spriteWidthTopPct: number;    // Sprite width in % of container width at row 0
  spriteWidthBottomPct: number; // Sprite width in % of container width at row 6
  depthExponent: number;        // >1 compresses back rows slightly for perspective foreshortening
}

export const OVERVIEW_PLATE_CONFIG: PlateProjectionConfig = {
  topLeft: { x: 0.215, y: 0.304 },
  topRight: { x: 0.849, y: 0.304 },
  bottomLeft: { x: 0.215, y: 0.825 },
  bottomRight: { x: 0.887, y: 0.825 },
  spriteWidthTopPct: 6.8,
  spriteWidthBottomPct: 7.2,
  depthExponent: 1.0,
};

export const HALL_3D_PLATE_CONFIG: PlateProjectionConfig = {
  topLeft: { x: 0.285, y: 0.435 },
  topRight: { x: 0.715, y: 0.435 },
  bottomLeft: { x: 0.225, y: 0.815 },
  bottomRight: { x: 0.775, y: 0.815 },
  spriteWidthTopPct: 4.8,
  spriteWidthBottomPct: 6.1,
  depthExponent: 1.08,
};

export interface ProjectedTablePos {
  leftPct: number;
  topPct: number;
  widthPct: number;
  row: number;
  col: number;
}

/**
 * Projects a 1-based table index (1..56) onto normalized percentage coordinates
 * using bilinear interpolation between the 4 calibrated corner anchors and
 * depth-based foreshortening.
 */
export function projectTableIndex(
  tableNum: number,
  cfg: PlateProjectionConfig
): ProjectedTablePos {
  const idx = Math.max(0, Math.min(55, tableNum - 1));
  const row = Math.floor(idx / 8); // 0..6
  const col = idx % 8;             // 0..7

  const u = col / 7;
  const vLinear = row / 6;
  const v = Math.pow(vLinear, cfg.depthExponent);

  const topX = cfg.topLeft.x + (cfg.topRight.x - cfg.topLeft.x) * u;
  const topY = cfg.topLeft.y + (cfg.topRight.y - cfg.topLeft.y) * u;
  const botX = cfg.bottomLeft.x + (cfg.bottomRight.x - cfg.bottomLeft.x) * u;
  const botY = cfg.bottomLeft.y + (cfg.bottomRight.y - cfg.bottomLeft.y) * u;

  const x = topX + (botX - topX) * v;
  const y = topY + (botY - topY) * v;
  const widthPct =
    cfg.spriteWidthTopPct + (cfg.spriteWidthBottomPct - cfg.spriteWidthTopPct) * v;

  return {
    leftPct: x * 100,
    topPct: y * 100,
    widthPct,
    row,
    col,
  };
}
