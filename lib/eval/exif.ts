/**
 * Detects an EXIF block (APP1 "Exif\0\0") in a JPEG. Eval photos are committed and sent to
 * the AI provider, so they must carry no metadata: EXIF can hold GPS location, time and device.
 * Walks the JPEG markers up to the start of the image data.
 */
export function hasExifMetadata(bytes: Uint8Array): boolean {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) {
    return false;
  }
  let offset = 2;
  while (offset + 4 <= bytes.length && bytes[offset] === 0xff) {
    const marker = bytes[offset + 1];
    if (marker === 0xda || marker === 0xd9) {
      return false; // start of scan / end of image: no more metadata segments
    }
    const length = (bytes[offset + 2] << 8) | bytes[offset + 3];
    if (length < 2) {
      return false;
    }
    if (marker === 0xe1 && offset + 10 <= bytes.length) {
      const id = String.fromCharCode(...bytes.subarray(offset + 4, offset + 10));
      if (id === "Exif\0\0") {
        return true;
      }
    }
    offset += 2 + length;
  }
  return false;
}
