import { copyFileSync, existsSync, mkdirSync, statSync } from 'node:fs';
import { execFileSync, execSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MAX_BINARY_BYTES = 12 * 1024 * 1024;
const BUILD_DIR = path.join(ROOT_DIR, 'build');
const IS_WIN = process.platform === 'win32';
const IS_MAC = process.platform === 'darwin';

function run(cmd, cwd = ROOT_DIR) {
  execSync(cmd, { cwd, stdio: 'inherit' });
}

function main() {
  const skipWeb = process.argv.includes('--skip-web');
  if (!skipWeb) {
    run('pnpm --filter app run build');
  }

  run('cargo build --release -p formulaflash-desktop');

  const binName = IS_WIN ? 'FormulaFlash.exe' : 'FormulaFlash';
  const binPath = path.join(ROOT_DIR, 'target', 'release', binName);
  if (!existsSync(binPath)) {
    throw new Error(`Expected Tauri binary not found at ${binPath}`);
  }

  const sizeBytes = statSync(binPath).size;
  process.stdout.write(`Built ${binPath} (${sizeBytes} bytes)\n`);
  if (sizeBytes > MAX_BINARY_BYTES) {
    throw new Error(`Desktop binary size ${sizeBytes} exceeds 12 MB budget (${MAX_BINARY_BYTES})`);
  }

  execFileSync(binPath, ['--self-test'], { cwd: ROOT_DIR, stdio: 'inherit' });

  mkdirSync(BUILD_DIR, { recursive: true });
  if (IS_WIN) {
    copyFileSync(binPath, path.join(BUILD_DIR, 'FormulaFlash-Windows.exe'));
  } else if (IS_MAC) {
    const macBin = path.join(BUILD_DIR, 'FormulaFlash-macOS');
    copyFileSync(binPath, macBin);
    execFileSync('zip', ['-j', path.join(BUILD_DIR, 'FormulaFlash-macOS.zip'), macBin], {
      cwd: ROOT_DIR,
      stdio: 'inherit',
    });
  } else {
    const linuxBin = path.join(BUILD_DIR, 'FormulaFlash-Linux');
    copyFileSync(binPath, linuxBin);
    execFileSync('tar', ['-C', BUILD_DIR, '-czf', path.join(BUILD_DIR, 'FormulaFlash-Linux.tar.gz'), 'FormulaFlash-Linux'], {
      cwd: ROOT_DIR,
      stdio: 'inherit',
    });
  }
}

main();
