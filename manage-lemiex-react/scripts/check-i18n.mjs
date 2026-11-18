import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sourceRoot = path.join(projectRoot, 'src');

const flatten = (value, prefix = '', result = {}) => {
  for (const [key, child] of Object.entries(value)) {
    const fullKey = prefix ? `${prefix}.${key}` : key;
    if (child && typeof child === 'object' && !Array.isArray(child)) {
      flatten(child, fullKey, result);
    } else {
      result[fullKey] = child;
    }
  }
  return result;
};

const readLocale = language => flatten(JSON.parse(
  fs.readFileSync(path.join(sourceRoot, 'locales', language, 'translation.json'), 'utf8')
));

const sourceFiles = directory => fs.readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
  const filePath = path.join(directory, entry.name);
  if (entry.isDirectory()) return sourceFiles(filePath);
  return /\.(js|jsx|ts|tsx)$/.test(entry.name) ? [filePath] : [];
});

const en = readLocale('en');
const vi = readLocale('vi');
const usedKeys = new Set();
const keyPattern = /\bt\s*\(\s*(["'])([A-Za-z0-9_.:-]+)\1|i18nKey\s*=\s*(["'])([A-Za-z0-9_.:-]+)\3/g;

for (const filePath of sourceFiles(sourceRoot)) {
  const source = fs.readFileSync(filePath, 'utf8');
  for (const match of source.matchAll(keyPattern)) usedKeys.add(match[2] || match[4]);
}

const onlyInEnglish = Object.keys(en).filter(key => !(key in vi));
const onlyInVietnamese = Object.keys(vi).filter(key => !(key in en));
const missingUsedEnglish = [...usedKeys].filter(key => !(key in en));
const missingUsedVietnamese = [...usedKeys].filter(key => !(key in vi));

const errors = [
  ['Only in English', onlyInEnglish],
  ['Only in Vietnamese', onlyInVietnamese],
  ['Used but missing in English', missingUsedEnglish],
  ['Used but missing in Vietnamese', missingUsedVietnamese],
].filter(([, keys]) => keys.length > 0);

if (errors.length > 0) {
  for (const [label, keys] of errors) {
    console.error(`${label} (${keys.length}):`);
    for (const key of keys) console.error(`  - ${key}`);
  }
  process.exit(1);
}

console.log(`i18n check passed: ${Object.keys(en).length} synchronized keys.`);
