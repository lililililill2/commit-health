// 위젯 테마(사이버/우주 톤의 청록색 오브)와 어울리는 .ico 앱 아이콘을 직접 생성한다.
// 외부 이미지 툴 없이 순수 Node로 PNG를 만들고, 그 PNG들을 하나의 .ico로 묶는다.
const zlib = require('zlib');
const fs = require('fs');
const path = require('path');

let crcTable;
function crc32(buf) {
  if (!crcTable) {
    crcTable = [];
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      crcTable[n] = c >>> 0;
    }
  }
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) crc = crcTable[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

// 배경: 짙은 남색 원판. 오브: 시안색 원 + 옅은 하이라이트 + 어두운 테두리 링.
function drawIcon(size) {
  const raw = Buffer.alloc(size * (1 + size * 4));
  const cx = size / 2,
    cy = size / 2;
  const outerR = size / 2 - Math.max(1, size * 0.03);
  const ringR = outerR - Math.max(1, size * 0.06);

  for (let y = 0; y < size; y++) {
    const rowStart = y * (1 + size * 4);
    raw[rowStart] = 0;
    for (let x = 0; x < size; x++) {
      const dx = x - cx + 0.5,
        dy = y - cy + 0.5;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const off = rowStart + 1 + x * 4;

      if (dist > outerR) {
        raw[off + 3] = 0; // 원 밖은 투명
        continue;
      }

      let r, g, b;
      if (dist > ringR) {
        // 테두리 링: 짙은 남색
        r = 8;
        g = 14;
        b = 28;
      } else {
        // 안쪽 오브: 시안 베이스 + 좌상단 하이라이트
        const hl = Math.max(
          0,
          1 - Math.hypot(dx + outerR * 0.35, dy + outerR * 0.35) / (outerR * 0.9),
        );
        r = Math.round(45 + hl * 140);
        g = Math.round(190 + hl * 60);
        b = Math.round(215 + hl * 40);
      }

      raw[off] = r;
      raw[off + 1] = g;
      raw[off + 2] = b;
      raw[off + 3] = 255;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const idat = zlib.deflateSync(raw);

  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function buildIco(sizes) {
  const images = sizes.map((size) => ({ size, png: drawIcon(size) }));

  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type: icon
  header.writeUInt16LE(images.length, 4);

  let offset = 6 + images.length * 16;
  const dirEntries = [];
  const dataParts = [];

  for (const { size, png } of images) {
    const entry = Buffer.alloc(16);
    entry.writeUInt8(size >= 256 ? 0 : size, 0);
    entry.writeUInt8(size >= 256 ? 0 : size, 1);
    entry.writeUInt8(0, 2); // color count
    entry.writeUInt8(0, 3); // reserved
    entry.writeUInt16LE(1, 4); // planes
    entry.writeUInt16LE(32, 6); // bit count
    entry.writeUInt32LE(png.length, 8);
    entry.writeUInt32LE(offset, 12);
    dirEntries.push(entry);
    dataParts.push(png);
    offset += png.length;
  }

  return Buffer.concat([header, ...dirEntries, ...dataParts]);
}

const outDir = path.join(__dirname, '..', 'build');
fs.mkdirSync(outDir, { recursive: true });
const ico = buildIco([16, 32, 48, 256]);
fs.writeFileSync(path.join(outDir, 'icon.ico'), ico);
console.log('wrote', path.join(outDir, 'icon.ico'), ico.length, 'bytes');
