import type { Doc } from './types'
import { validateDoc } from './validate'

/** The share URL carries the whole doc: JSON, deflated, base64url, in the hash. */

const toB64url = (bytes: Uint8Array): string => {
  let s = ''
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]!)
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

const fromB64url = (s: string): Uint8Array => {
  const b = atob(s.replace(/-/g, '+').replace(/_/g, '/'))
  const out = new Uint8Array(b.length)
  for (let i = 0; i < b.length; i++) out[i] = b.charCodeAt(i)
  return out
}

async function pipe(bytes: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const res = new Response(new Response(bytes as BodyInit).body!.pipeThrough(stream))
  return new Uint8Array(await res.arrayBuffer())
}

export async function encodeDoc(doc: Doc): Promise<string> {
  const json = new TextEncoder().encode(JSON.stringify(doc))
  return toB64url(await pipe(json, new CompressionStream('deflate-raw')))
}

export async function decodeDoc(s: string): Promise<Doc | null> {
  try {
    const raw = await pipe(fromB64url(s), new DecompressionStream('deflate-raw'))
    return validateDoc(JSON.parse(new TextDecoder().decode(raw)))
  } catch {
    return null
  }
}

export async function shareUrl(doc: Doc, base = location.href): Promise<string> {
  const u = new URL(base)
  u.hash = `d=${await encodeDoc(doc)}`
  return u.toString()
}

export function hashPayload(hash = location.hash): string | null {
  const m = /[#&]d=([A-Za-z0-9_-]+)/.exec(hash)
  return m ? m[1]! : null
}
