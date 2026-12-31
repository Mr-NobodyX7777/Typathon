/** Run npm run release:prepare, then upload both files in release/ to GitHub Release vX.Y.Z. */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const pkg=JSON.parse(fs.readFileSync(path.join(ROOT,'package.json'),'utf8'));
const version=pkg.version;
if(!/^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/.test(version)) throw new Error(`Invalid version: ${version}`);
const dir=path.join(ROOT,'release'); fs.mkdirSync(dir,{recursive:true});
const assetName=`Typathon-v${version}-source.tar.gz`, assetPath=path.join(dir,assetName);
// tar is available on current Windows (bsdtar), macOS and Linux systems.
const result=spawnSync('tar',['-czf',assetPath,'--exclude=node_modules','--exclude=.git','--exclude=release','--exclude=dist','--exclude=.env','--exclude=.env.local','--exclude=.env.production','--exclude=.typathon-version.json','--exclude=user-data','--exclude=userdata','--exclude=saves','--exclude=logs','--exclude=.data','--exclude=.typathon-backup','--exclude=.typathon-failed','--exclude=*.log','--exclude=.DS_Store','-C',path.dirname(ROOT),path.basename(ROOT)],{stdio:'inherit',windowsHide:true});
if(result.error||result.status!==0) throw new Error(`Could not create release archive: ${result.error?.message||result.status}`);
const bytes=fs.readFileSync(assetPath), sha256=crypto.createHash('sha256').update(bytes).digest('hex');
const manifest={schemaVersion:1,product:'Typathon',version,tag:`v${version}`,assetName,assetUrl:`https://github.com/Mr-NobodyX7777/Typathon/releases/download/v${version}/${assetName}`,sizeBytes:bytes.length,sha256,generatedAt:new Date().toISOString()};
fs.writeFileSync(path.join(dir,'release-manifest.json'),JSON.stringify(manifest,null,2)+'\n');
console.log(`Prepared ${assetName}, ${bytes.length} bytes; SHA-256 ${sha256}`);
