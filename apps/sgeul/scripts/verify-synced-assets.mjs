import { readdir, readFile, lstat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const permitted = new Set(['cordova.js', 'cordova_plugins.js']);
async function inventory(root, dir=root) {
  const files=new Map();
  for (const item of await readdir(dir,{withFileTypes:true})) {
    const p=path.join(dir,item.name);
    const st=await lstat(p);
    if(st.isSymbolicLink()) throw Error('Unexpected asset symlink');
    if(st.isDirectory()) for(const [name,bytes] of await inventory(root,p)) files.set(name,bytes);
    else if(st.isFile()) files.set(path.relative(root,p).split(path.sep).join('/'),await readFile(p));
    else throw Error('Unexpected asset file type');
  }
  return files;
}
export async function verifySyncedAssets(dist,native) {
  const expected=await inventory(dist), actual=await inventory(native);
  if(!expected.size || expected.has('WP002-SYNTHETIC-ONLY') || actual.has('WP002-SYNTHETIC-ONLY')) throw Error('Empty or synthetic release inventory');
  for(const [name,bytes] of expected) if(!actual.get(name)?.equals(bytes)) throw Error('Missing or changed asset: '+name);
  for(const [name,bytes] of actual) if(!expected.has(name) && (!permitted.has(name)||bytes.length!==0)) throw Error('Unexpected native asset: '+name);
  return {distAssets:expected.size,nativeAssets:actual.size};
}
if (process.argv[1] && import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href) {
  const app=fileURLToPath(new URL('../',import.meta.url));
  console.log(JSON.stringify(await verifySyncedAssets(path.join(app,'dist'),path.join(app,'android/app/src/main/assets/public'))));
}
