// Unpacks the pictures of the walls (walls.js) beside the game, so that it does not wait for them. The graphics chip wants the numbers of all their squares in one row.
export async function unpack(blob) {
  const m = await createImageBitmap(blob, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }),
    { width: w, height: h } = m,
    g = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true });
  g.drawImage(m, 0, 0);
  m.close();
  return new Uint8Array(g.getImageData(0, 0, w, h).data.buffer);
}
if (globalThis.WorkerGlobalScope)
  globalThis.onmessage = async ({ data: { blob } }) => {
    try {
      const data = await unpack(blob);
      postMessage({ data }, [data.buffer]);
    } catch (e) {
      postMessage({ error: e.message });
    }
  };
