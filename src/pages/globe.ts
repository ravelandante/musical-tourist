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

/**
 * The point facing the viewer part of the way (0 to 1) through a turn, starting and ending gently.
 * Turns the short way round, straight in longitude and latitude: a great circle would swing past
 * the poles and spin the globe on the spot there.
 */
export function partWay([lon, lat]: Point, to: Point, part: number): Point {
  const eased = part < 0.5 ? 2 * part ** 2 : 1 - 2 * (1 - part) ** 2
  return [wrap(lon + wrap(to[0] - lon) * eased), lat + (to[1] - lat) * eased]
}

/** A longitude brought back between -180 and 180. */
function wrap(lon: number): number {
  return ((((lon + 180) % 360) + 360) % 360) - 180
}
