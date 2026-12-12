import {copyFile,mkdir,readFile} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const tool=path.join(root,'tools/icons/node_modules/@capacitor/assets');
let manifest;
try { manifest=JSON.parse(await readFile(path.join(tool,'package.json'),'utf8')); }
catch { throw Error('Install isolated icon tools first: npm ci --prefix tools/icons --ignore-scripts'); }
const bin=typeof manifest.bin==='string'?manifest.bin:manifest.bin?.['capacitor-assets'];
if(manifest.version!=='4.0.0'||typeof bin!=='string'||path.resolve(tool,bin)!==path.resolve(tool,'bin/capacitor-assets')) throw Error('Unexpected icon tooling metadata: '+JSON.stringify({version:manifest.version,bin}));
await mkdir(path.join(root,'resources'),{recursive:true});
await copyFile(path.join(root,'../../assets/Sgeul Icon Square.png'),path.join(root,'resources/icon.png'));
const result=spawnSync(process.execPath,[path.join(tool,'bin/capacitor-assets'),'generate','--android','--assetPath','resources','--iconBackgroundColor','#0e2028','--iconBackgroundColorDark','#0e2028','--splashBackgroundColor','#101820','--splashBackgroundColorDark','#101820'],{cwd:root,stdio:'inherit'});
process.exitCode=result.status??1;
