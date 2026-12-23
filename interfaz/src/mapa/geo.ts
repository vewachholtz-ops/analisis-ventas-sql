// De longitud y latitud a la escena, y al revés. La escena es un pedazo de la Tierra a tamaño real (1 unidad = 1 km), con
// el origen en el centro de Chile: x al este, y hacia arriba, z al sur.
import { Vector3 } from 'three'

export const R = 6371
const RAD = Math.PI / 180
const LON0 = -71 * RAD
const LAT0 = -36.5 * RAD
const [S0, C0] = [Math.sin(LAT0), Math.cos(LAT0)]

/** El rectángulo con relieve detallado (oeste, este, norte, sur) y el de los alrededores: los de scripts/relieve.py. */
export const DETALLE = { o: -78, e: -64.5, n: -17, s: -56.5 }
export const ALREDEDOR = { o: -90, e: -30, n: 0, s: -72 }

/** El punto de la superficie, o `altura` km más arriba. */
export function punto(lon: number, lat: number, altura = 0, en = new Vector3()): Vector3 {
  const l = lon * RAD - LON0
  const f = lat * RAD
  const [sf, cf] = [Math.sin(f), Math.cos(f)]
  const cl = Math.cos(l)
  en.set(cf * Math.sin(l), sf * S0 + cf * C0 * cl, -(sf * C0 - cf * S0 * cl))
  return en.multiplyScalar(R + altura).setY(en.y - R)
}

/** La vertical en ese punto. */
export function arriba(p: Vector3, en = new Vector3()): Vector3 {
  return en.set(p.x, p.y + R, p.z).normalize()
}

/** El este y el norte en ese lugar. */
export function rumbos(lon: number, lat: number): { este: Vector3; norte: Vector3 } {
  const l = lon * RAD - LON0
  const f = lat * RAD
  const este = new Vector3(Math.cos(l), -C0 * Math.sin(l), -S0 * Math.sin(l))
  const norte = new Vector3(-Math.sin(f) * Math.sin(l), Math.cos(f) * S0 - Math.sin(f) * C0 * Math.cos(l), -(Math.cos(f) * C0 + Math.sin(f) * S0 * Math.cos(l)))
  return { este: este.normalize(), norte: norte.normalize() }
}

export function lonLat(p: Vector3): [number, number] {
  const u = arriba(p)
  const sf = u.y * S0 - u.z * C0
  const lon = Math.atan2(u.x, u.y * C0 + u.z * S0) + LON0
  return [lon / RAD, Math.asin(Math.max(-1, Math.min(1, sf))) / RAD]
}

/** Dónde toca la esfera un rayo; null si pasa de largo. */
export function tocar(origen: Vector3, direccion: Vector3, radio = R): Vector3 | null {
  const o = new Vector3(origen.x, origen.y + R, origen.z)
  const b = o.dot(direccion)
  const d = b * b - o.lengthSq() + radio * radio
  if (d < 0) return null
  const t = -b - Math.sqrt(d)
  return t > 0 ? origen.clone().addScaledVector(direccion, t) : null
}

/** Lo mismo que `punto`, para los sombreadores. */
export const GLSL_GEO = /* glsl */ `
const float R = ${R.toFixed(1)};
vec3 vertical(vec2 lonlat) {
  vec2 a = radians(lonlat);
  float l = a.x - ${LON0.toFixed(9)};
  float sf = sin(a.y), cf = cos(a.y), cl = cos(l);
  return vec3(cf * sin(l), sf * ${S0.toFixed(9)} + cf * ${C0.toFixed(9)} * cl, -(sf * ${C0.toFixed(9)} - cf * ${S0.toFixed(9)} * cl));
}
vec3 enEscena(vec3 v, float altura) {
  vec3 p = v * (R + altura);
  p.y -= R;
  return p;
}
`
