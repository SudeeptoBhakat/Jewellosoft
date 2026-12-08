const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const backendDistDir = path.join(__dirname, '../backend/dist/backend');
const backendExePath = path.join(backendDistDir, 'backend.exe');

if (!fs.existsSync(backendExePath)) {
  console.log('\n[PREBUILD] Backend executable not found at: ' + backendExePath);
  console.log('[PREBUILD] Building it automatically using our highly-configured build_backend.py script...');
  try {
    const backendDir = path.join(__dirname, '../backend');
    execSync('python build_backend.py', { cwd: backendDir, stdio: 'inherit' });
    if (!fs.existsSync(backendExePath)) {
      console.error('\n[PREBUILD ERROR] Build script completed but backend.exe still not found!');
      process.exit(1);
    }
    console.log('[PREBUILD] Backend compiled successfully!\n');
  } catch (err) {
    console.error('\n[PREBUILD ERROR] Failed to build backend', err);
    process.exit(1);
  }
} else {
  console.log('\n[PREBUILD] Backend folder executable found. Running security checks...');
}

// Security guardrail: fail if sensitive/dev artifacts exist in backend/dist/backend
const forbiddenFiles = [
  'db.sqlite3',
  '.config_key',
  'config.json',
  'license.key',
  path.join('_internal', 'db.sqlite3'),
  path.join('_internal', '.config_key'),
  path.join('_internal', 'config.json'),
  path.join('_internal', 'license.key'),
];

for (const rel of forbiddenFiles) {
  const full = path.join(backendDistDir, rel);
  if (fs.existsSync(full)) {
    console.error(`\n[SECURITY ERROR] Forbidden file found in backend dist: ${full}`);
    console.error('Remove it and rebuild the backend before packaging!');
    process.exit(1);
  }
}
console.log('[PREBUILD] Security checks passed.\n');
