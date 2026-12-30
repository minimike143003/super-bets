/* Dependency-free pre-release gate. Run from any directory with Node >=20. */
const fs=require('node:fs'),path=require('node:path'),{spawnSync}=require('node:child_process');
const root=path.resolve(__dirname,'..');
const checks=[['Asset fingerprints',['scripts/refresh-public-assets.cjs','--check']],...fs.readdirSync(path.join(root,'tests')).filter(f=>/\.(?:cjs|mjs)$/.test(f)).sort().map(f=>[f,[path.join('tests',f)]])];
let passed=0;
for(const [name,args] of checks){
 const result=spawnSync(process.execPath,args,{cwd:root,encoding:'utf8',timeout:60000,maxBuffer:2*1024*1024});
 if(result.status===0&&!result.error){passed++;console.log('PASS '+name);}
 else{console.error('FAIL '+name);if(result.stdout)console.error(result.stdout.trim());if(result.stderr)console.error(result.stderr.trim());if(result.error)console.error(result.error.message);}
}
console.log(`\nRelease checks: ${passed}/${checks.length} passed.`);
if(passed!==checks.length)process.exitCode=1;
