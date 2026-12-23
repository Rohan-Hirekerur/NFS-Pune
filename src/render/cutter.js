// Decodes a large picture beside the game and hands it over in strips (Packer.strips in pack.js). The page cannot cut it itself: for the first strip the browser
// would get the whole picture ready, which holds the game up for 0.2 s on a phone.
let whole;
const as = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' };
onmessage = async ({ data: { blob, y, h } }) => {
  try {
    if (blob) {
      whole = await createImageBitmap(blob, { ...as, imageOrientation: 'flipY' });
      return postMessage({ w: whole.width, h: whole.height });
    }
    const strip = await createImageBitmap(whole, 0, y, whole.width, h, as);
    postMessage({ strip }, [strip]);
  } catch (e) {
    postMessage({ error: e.message });
  }
};
