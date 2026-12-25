// Takes the picture of all roads and footpaths apart (tools/build-ground.mjs), beside the game: on the page this would hold up the loading.
// Gives colour with roughness, and the two directions of the surface, for all layers one after the other
onmessage = async ({ data: { blob, side: N } }) => {
  try {
    const as = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' },
      whole = await createImageBitmap(blob, as),
      rows = whole.height / N,
      px = N * N,
      colour = new Uint8Array(px * rows * 4),
      lean = new Uint8Array(px * rows * 4),
      g = new OffscreenCanvas(N * 4, N).getContext('2d', { willReadFrequently: true });
    for (let r = 0; r < rows; r++) {
      g.drawImage(whole, 0, -r * N);
      const d = g.getImageData(0, 0, N * 4, N).data;
      for (let y = 0, o = r * px * 4; y < N; y++)
        for (let x = 0, i = y * N * 16; x < N; x++, o += 4, i += 4) {
          colour[o] = d[i];
          colour[o + 1] = d[i + 1];
          colour[o + 2] = d[i + 2];
          colour[o + 3] = d[i + N * 12];
          lean[o] = d[i + N * 4];
          lean[o + 1] = d[i + N * 8];
          lean[o + 2] = lean[o + 3] = 255;
        }
    }
    whole.close();
    postMessage({ colour, lean }, [colour.buffer, lean.buffer]);
  } catch (e) {
    postMessage({ error: e.message });
  }
};
