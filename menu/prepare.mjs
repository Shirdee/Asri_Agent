import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

// Run after clasp creates/clones the workbook-bound project in an isolated directory.
const menuDir = path.dirname(fileURLToPath(import.meta.url));
const [targetDir, version] = process.argv.slice(2);
if (!targetDir || !/^[1-9]\d*$/.test(version || '')) throw new Error('Usage: node menu/prepare.mjs <bound-project-directory> <runtime-version>');
const target = path.resolve(targetDir);
const runtime = JSON.parse(fs.readFileSync(path.join(menuDir, '../.clasp.json'), 'utf8'));
const bound = JSON.parse(fs.readFileSync(path.join(target, '.clasp.json'), 'utf8'));
if (!runtime.scriptId || !bound.scriptId || runtime.scriptId === bound.scriptId) throw new Error('Use separate runtime and workbook-bound project bindings.');
if (target === path.dirname(menuDir)) throw new Error('Do not overwrite the runtime directory.');
const manifest = JSON.parse(fs.readFileSync(path.join(menuDir, 'appsscript.template.json'), 'utf8'));
Object.assign(manifest.dependencies.libraries[0], {libraryId: runtime.scriptId, version});
fs.writeFileSync(path.join(target, 'appsscript.json'), JSON.stringify(manifest, null, 2) + '\n');
for (const file of ['Menu.gs', 'Running.gs']) fs.copyFileSync(path.join(menuDir, file), path.join(target, file));
fs.writeFileSync(path.join(target, 'DeploymentConfig.gs'), 'const ASRI_MENU_RUNTIME_ID = ' + JSON.stringify(runtime.scriptId) + ';\n');
fs.writeFileSync(path.join(target, '.claspignore'), '**/**\n!appsscript.json\n!Menu.gs\n!Running.gs\n!DeploymentConfig.gs\n');
console.log('Prepared workbook menu using runtime version ' + version + '.');
