const fs = require("fs");
const path = require("path");
const zlib = require("zlib");
const { execFileSync } = require("child_process");

const ROOT_DIR = path.resolve(__dirname, "..");
const DIST_DIR = path.join(ROOT_DIR, "apps", "app", "dist");
const BUILD_DIR = path.join(ROOT_DIR, "build");
const ASSETS_ZIP = path.join(BUILD_DIR, "app-assets.zip");
const CS_FILE = path.join(BUILD_DIR, "DesktopHost.cs");
const EXE_OUT = path.join(BUILD_DIR, "FormulaFlash-Windows.exe");

function crc32(buffer) {
  let crc = 0xffffffff;
  for (let i = 0; i < buffer.length; i++) {
    crc ^= buffer[i];
    for (let bit = 0; bit < 8; bit++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function collectFiles(dir, prefix = "", out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    const relPath = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      collectFiles(fullPath, relPath, out);
    } else if (entry.isFile()) {
      out.push({ name: relPath, data: fs.readFileSync(fullPath) });
    }
  }
  return out;
}

function buildZipBuffer(files) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;
  for (const file of files) {
    const nameBytes = Buffer.from(file.name, "utf8");
    const raw = file.data;
    const compressed = zlib.deflateRawSync(raw, { level: 6 });
    const checksum = crc32(raw);

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0, 6);
    localHeader.writeUInt16LE(8, 8);
    localHeader.writeUInt16LE(0, 10);
    localHeader.writeUInt16LE(0, 12);
    localHeader.writeUInt32LE(checksum, 14);
    localHeader.writeUInt32LE(compressed.length, 18);
    localHeader.writeUInt32LE(raw.length, 22);
    localHeader.writeUInt16LE(nameBytes.length, 26);
    localHeader.writeUInt16LE(0, 28);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0, 8);
    centralHeader.writeUInt16LE(8, 10);
    centralHeader.writeUInt16LE(0, 12);
    centralHeader.writeUInt16LE(0, 14);
    centralHeader.writeUInt32LE(checksum, 16);
    centralHeader.writeUInt32LE(compressed.length, 20);
    centralHeader.writeUInt32LE(raw.length, 24);
    centralHeader.writeUInt16LE(nameBytes.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);

    localParts.push(localHeader, nameBytes, compressed);
    centralParts.push(centralHeader, nameBytes);
    offset += localHeader.length + nameBytes.length + compressed.length;
  }

  const centralSize = centralParts.reduce((sum, part) => sum + part.length, 0);
  const endRecord = Buffer.alloc(22);
  endRecord.writeUInt32LE(0x06054b50, 0);
  endRecord.writeUInt16LE(0, 4);
  endRecord.writeUInt16LE(0, 6);
  endRecord.writeUInt16LE(files.length, 8);
  endRecord.writeUInt16LE(files.length, 10);
  endRecord.writeUInt32LE(centralSize, 12);
  endRecord.writeUInt32LE(offset, 16);
  endRecord.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, ...centralParts, endRecord]);
}

function findCscPath() {
  const winRoot = process.env.WINDIR || process.env.SystemRoot || path.join(path.parse(process.cwd()).root, "Windows");
  const candidates = [
    path.join(winRoot, "Microsoft.NET", "Framework64", "v4.0.30319", "csc.exe"),
    path.join(winRoot, "Microsoft.NET", "Framework", "v4.0.30319", "csc.exe"),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  throw new Error("Could not find .NET Framework csc.exe compiler.");
}

const DESKTOP_HOST_CS_SRC = path.join(ROOT_DIR, "scripts", "DesktopHost.cs");

function buildDesktopExe() {
  if (!fs.existsSync(DIST_DIR) || !fs.existsSync(path.join(DIST_DIR, "index.html"))) {
    throw new Error("apps/app/dist/index.html is missing. Run 'pnpm --filter app run build' first.");
  }

  fs.mkdirSync(BUILD_DIR, { recursive: true });
  const files = collectFiles(DIST_DIR);
  fs.writeFileSync(ASSETS_ZIP, buildZipBuffer(files));
  fs.copyFileSync(DESKTOP_HOST_CS_SRC, CS_FILE);

  const brandIco = path.join(ROOT_DIR, "assets", "icon.ico");
  const cscPath = findCscPath();
  const cscArgs = [
    "/nologo",
    "/optimize+",
    "/target:winexe",
    `/out:${EXE_OUT}`,
    ...(fs.existsSync(brandIco) ? [`/win32icon:${brandIco}`] : []),
    `/resource:${ASSETS_ZIP},app-assets.zip`,
    "/reference:System.dll",
    "/reference:System.Core.dll",
    "/reference:System.IO.Compression.dll",
    "/reference:System.Net.Http.dll",
    CS_FILE,
  ];

  execFileSync(cscPath, cscArgs, { stdio: "inherit" });
  console.log(`Built ${EXE_OUT}`);
}

buildDesktopExe();
