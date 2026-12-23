/** A point on the globe: [longitude, latitude], in degrees. */
export type Point = [number, number]

export const MIN_ZOOM = 1
export const MAX_ZOOM = 8

const DEGREES = 180 / Math.PI

export function clampZoom(zoom: number): number {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom))
}

/** The point facing the viewer after dragging by [dx, dy] pixels, on a globe of this radius. */
export function dragged(center: Point, [dx, dy]: [number, number], radius: number): Point {
  const [lon, lat] = center
  // Meridians crowd together away from the equator, so the same drag covers more of them there.
  const squeeze = Math.max(0.3, Math.cos(lat / DEGREES))
  return [
    wrap(lon - (dx / radius / squeeze) * DEGREES),
    // Stops at the poles, so north stays up.
    Math.min(90, Math.max(-90, lat + (dy / radius) * DEGREES)),
  ]
}

/** A longitude brought back between -180 and 180. */
function wrap(lon: number): number {
  return ((((lon + 180) % 360) + 360) % 360) - 180
}
