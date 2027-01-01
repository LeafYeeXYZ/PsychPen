// Only the encoding operations used here, without a dependency on DOM or Node types.
export interface Decoder {
  decode(bytes: ArrayBuffer | Uint8Array | DataView, options?: { stream: boolean }): string
}
declare const TextDecoder: new (encoding?: string, options?: { fatal: boolean }) => Decoder
declare const TextEncoder: new () => { encode(text: string): Uint8Array<ArrayBuffer> }
export const Decoder = TextDecoder
export const Encoder = TextEncoder
