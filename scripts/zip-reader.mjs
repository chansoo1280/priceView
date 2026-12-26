import { inflateRawSync } from "node:zlib";
const utf8 = data => new TextDecoder("utf-8", { fatal: true }).decode(data);

// ZIP central directory is authoritative, even when a local header uses a data descriptor.
export function zipEntries(bytes) {
  let end = bytes.length - 22;
  for (; end >= Math.max(0, bytes.length - 65557); end--) {
    if (bytes.readUInt32LE(end) === 0x06054b50 &&
        end + 22 + bytes.readUInt16LE(end + 20) === bytes.length) break;
  }
  if (end < 0 || bytes.readUInt32LE(end) !== 0x06054b50) throw new Error("Not a supported ZIP archive");
  const count = bytes.readUInt16LE(end + 10);
  let offset = bytes.readUInt32LE(end + 16);
  if (count === 0xffff || offset === 0xffffffff) throw new Error("ZIP64 must be reviewed separately");
  const entries = new Map();
  for (let i = 0; i < count; i++) {
    if (bytes.readUInt32LE(offset) !== 0x02014b50) throw new Error("Invalid ZIP central directory");
    const method = bytes.readUInt16LE(offset + 10);
    const compressedSize = bytes.readUInt32LE(offset + 20);
    const size = bytes.readUInt32LE(offset + 24);
    const nameLength = bytes.readUInt16LE(offset + 28);
    const extraLength = bytes.readUInt16LE(offset + 30);
    const commentLength = bytes.readUInt16LE(offset + 32);
    const local = bytes.readUInt32LE(offset + 42);
    const name = utf8(bytes.subarray(offset + 46, offset + 46 + nameLength));
    offset += 46 + nameLength + extraLength + commentLength;
    if (name.endsWith("/")) continue;
    if (entries.has(name)) throw new Error("Ambiguous ZIP entry " + name);
    entries.set(name, () => {
      if (bytes.readUInt32LE(local) !== 0x04034b50) throw new Error("Invalid ZIP local header");
      const start = local + 30 + bytes.readUInt16LE(local + 26) + bytes.readUInt16LE(local + 28);
      const packed = bytes.subarray(start, start + compressedSize);
      const content = method === 0 ? packed : method === 8 ? inflateRawSync(packed) : null;
      if (!content || content.length !== size) throw new Error("Unsupported/corrupt ZIP entry " + name);
      return content;
    });
  }
  return entries;
}
