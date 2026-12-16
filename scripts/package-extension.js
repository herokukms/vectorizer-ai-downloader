const { mkdir, readFile, writeFile } = require('node:fs/promises');
const path = require('node:path');

const rootDirectory = path.resolve(__dirname, '..');
const outputDirectory = path.join(rootDirectory, 'dist');

function crc32(buffer) {
  let crc = 0xffffffff;

  for (const byte of buffer) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
    }
  }

  return (crc ^ 0xffffffff) >>> 0;
}

function dosDateTime(date) {
  const year = Math.max(date.getFullYear(), 1980);
  return {
    date: ((year - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate(),
    time: (date.getHours() << 11) | (date.getMinutes() << 5) | Math.floor(date.getSeconds() / 2),
  };
}

function createLocalHeader(fileName, data, timestamp) {
  const header = Buffer.alloc(30);
  header.writeUInt32LE(0x04034b50, 0);
  header.writeUInt16LE(20, 4);
  header.writeUInt16LE(0x0800, 6);
  header.writeUInt16LE(timestamp.time, 10);
  header.writeUInt16LE(timestamp.date, 12);
  header.writeUInt32LE(crc32(data), 14);
  header.writeUInt32LE(data.length, 18);
  header.writeUInt32LE(data.length, 22);
  header.writeUInt16LE(fileName.length, 26);
  return header;
}

function createCentralDirectoryHeader(fileName, data, timestamp, offset) {
  const header = Buffer.alloc(46);
  header.writeUInt32LE(0x02014b50, 0);
  header.writeUInt16LE(20, 4);
  header.writeUInt16LE(20, 6);
  header.writeUInt16LE(0x0800, 8);
  header.writeUInt16LE(timestamp.time, 12);
  header.writeUInt16LE(timestamp.date, 14);
  header.writeUInt32LE(crc32(data), 16);
  header.writeUInt32LE(data.length, 20);
  header.writeUInt32LE(data.length, 24);
  header.writeUInt16LE(fileName.length, 28);
  header.writeUInt32LE(offset, 42);
  return header;
}

function createZip(entries) {
  const localEntries = [];
  const centralEntries = [];
  let offset = 0;

  for (const [relativePath, data] of entries) {
    const fileName = Buffer.from(relativePath.replaceAll(path.sep, '/'));
    const timestamp = dosDateTime(new Date());
    const localHeader = createLocalHeader(fileName, data, timestamp);

    localEntries.push(localHeader, fileName, data);
    centralEntries.push(
      createCentralDirectoryHeader(fileName, data, timestamp, offset),
      fileName,
    );
    offset += localHeader.length + fileName.length + data.length;
  }

  const centralDirectory = Buffer.concat(centralEntries);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(centralDirectory.length, 12);
  end.writeUInt32LE(offset, 16);

  return Buffer.concat([...localEntries, centralDirectory, end]);
}

async function packageExtension() {
  const packageJson = JSON.parse(await readFile(path.join(rootDirectory, 'package.json'), 'utf8'));
  const manifest = JSON.parse(await readFile(path.join(rootDirectory, 'manifest.json'), 'utf8'));
  const releaseVersion = process.env.RELEASE_VERSION || packageJson.version;

  if (process.env.RELEASE_VERSION) {
    if (!/^\d{14}$/.test(releaseVersion)) {
      throw new Error('RELEASE_VERSION must be a 14-digit UTC timestamp (YYYYMMDDHHMMSS).');
    }
    manifest.version = `${releaseVersion.slice(0, 4)}.${releaseVersion.slice(4, 8)}.${releaseVersion.slice(8, 12)}.${releaseVersion.slice(12)}`;
  }

  const files = new Set(['content.min.js', ...Object.values(manifest.icons ?? {})]);
  const entries = await Promise.all(
    [...files].map(async (relativePath) => [
      relativePath,
      await readFile(path.join(rootDirectory, relativePath)),
    ]),
  );
  entries.unshift(['manifest.json', Buffer.from(`${JSON.stringify(manifest, null, 2)}\n`)]);

  await mkdir(outputDirectory, { recursive: true });
  const outputPath = path.join(
    outputDirectory,
    `${packageJson.name}-${releaseVersion}.zip`,
  );
  await writeFile(outputPath, createZip(entries));
  console.log(`Created ${path.relative(rootDirectory, outputPath)}`);
}

packageExtension().catch((error) => {
  console.error('Failed to package the browser extension:', error);
  process.exitCode = 1;
});
