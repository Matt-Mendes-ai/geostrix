// A made-up multiband float32 GeoTIFF in memory (pixel-interleaved), for the spectral imports' tests: bands = [Float32Array per band], all
// w x h; noData: the GDAL_NODATA tag, or null. Placed in EPSG:32610 at a made-up origin, 10 m pixels.
import { writeArrayBuffer } from "geotiff";

export function multibandTiff(bands, w, h, { noData = null, name = "cube.tif", pixel = 10 } = {}) {
  const B = bands.length, data = new Float32Array(w * h * B);
  for (let i = 0; i < w * h; i++) for (let b = 0; b < B; b++) data[i * B + b] = bands[b][i];
  const meta = { width: w, height: h, SamplesPerPixel: B, BitsPerSample: Array(B).fill(32), SampleFormat: Array(B).fill(3), PlanarConfiguration: 1, PhotometricInterpretation: 1,
    ModelPixelScale: [pixel, pixel, 0], ModelTiepoint: [0, 0, 0, 500000, 6000000, 0], GTModelTypeGeoKey: 1, GTRasterTypeGeoKey: 1, ProjectedCSTypeGeoKey: 32610 };
  if (noData !== null) meta.GDAL_NODATA = `${noData}\0`;
  return new File([writeArrayBuffer(data, meta)], name);
}

// parseGeoTIFF in Node: a document whose canvas only holds pixels
export function stubCanvas() {
  const ctx2d = () => ({ createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }), putImageData() {} });
  globalThis.document ??= { createElement: () => ({ width: 0, height: 0, getContext: ctx2d, toDataURL: () => "data:image/png;base64,AA==" }) };
}
