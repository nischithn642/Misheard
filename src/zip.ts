import { crc32 } from 'node:zlib';

/** A zip file without compression. The same files always give the same bytes, so a test can tell if it is up to date. */
export function zip(files: Record<string, string | Buffer>): Buffer {
  const parts: Buffer[] = [];
  const index: Buffer[] = [];
  let at = 0;
  for (const [name, content] of Object.entries(files)) {
    const path = Buffer.from(name);
    const data = Buffer.from(content as string);
    const about = Buffer.alloc(26);
    about.writeUInt16LE(20, 0); // Version needed to open it.
    about.writeUInt16LE(0x0800, 2); // Names are UTF-8.
    about.writeUInt16LE(0x5c21, 8); // 1 January 2026. The time is midnight, and "no compression" is 0 too.
    about.writeUInt32LE(crc32(data), 10);
    about.writeUInt32LE(data.length, 14);
    about.writeUInt32LE(data.length, 18);
    about.writeUInt16LE(path.length, 22);
    parts.push(Buffer.from('PK\x03\x04', 'latin1'), about, path, data);
    const place = Buffer.alloc(14);
    place.writeUInt32LE(at, 10);
    index.push(Buffer.from('PK\x01\x02', 'latin1'), Buffer.from([20, 0]), about, place, path);
    at += 30 + path.length + data.length;
  }
  const list = Buffer.concat(index);
  const end = Buffer.alloc(18);
  const count = Object.keys(files).length;
  end.writeUInt16LE(count, 4);
  end.writeUInt16LE(count, 6);
  end.writeUInt32LE(list.length, 8);
  end.writeUInt32LE(at, 12);
  return Buffer.concat([...parts, list, Buffer.from('PK\x05\x06', 'latin1'), end]);
}
