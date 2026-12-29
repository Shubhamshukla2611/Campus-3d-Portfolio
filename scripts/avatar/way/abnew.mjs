// builds the source as it is (new) and the backup before the lighter plants (old), both with counters, without touching the source
import { createRequire } from 'module'; import { pathToFileURL } from 'url'; import fs from 'fs'; import path from 'path'
const root=process.cwd().replace(/^c:/,'C:').replaceAll('\\','/'),S=process.argv[2],req=createRequire(root+'/x.js')
const pkg=n=>{const d=root+'/node_modules/'+n,j=JSON.parse(fs.readFileSync(d+'/package.json'));const e=j.exports?.['.']??j.exports;const f=typeof e==='string'?e:(e?.import?.default??e?.import??e?.default??j.main);return import(pathToFileURL(path.join(d,typeof f==='string'?f:f.default)).href)}
const {build}=await pkg('vite'),react=(await pkg('@vitejs/plugin-react')).default
for(const [name,from] of [['new',root+'/src']]){
  const t=Date.now()
  await build({root,configFile:false,logLevel:'error',base:`/${name}/`,build:{outDir:`${S}/ab/${name}`,emptyOutDir:true},plugins:[{name:'from',enforce:'pre',load(id){
    const f=id.split('?')[0].replaceAll('\\','/'); if(!f.startsWith(root+'/src/')||!/\.jsx?$/.test(f)) return
    let s=fs.readFileSync(from+f.slice((root+'/src').length),'utf8')
    if(f.endsWith('/Campus.jsx')){const a='  useFrame(({ camera, size, gl }, delta) => {\n';s=s.replaceAll('\r\n','\n');if(s.split(a).length!==2)throw Error('hook');s=s.replace(a,a+'    window.walk_=useWalk;window.probe={guide,gl,scene,camera,advance,built};window.seen={savings:useWalk.getState().savings,tri:gl.info.render.triangles,geo:gl.info.memory.geometries,swaps:window.swaps_??0}\n')}
    if(f.endsWith('/Campus.jsx')){const c='    sampleCamera(s, camera.position, target)\n    camera.position.y -= dip(camera.position.z)\n';if(s.split(c).length!==2)throw Error('free');s=s.replace(c,'    sampleCamera(s, camera.position, target)\n    if (window.free) { camera.position.set(...window.free.slice(0,3)); target.set(...window.free.slice(3,6)) } else camera.position.y -= dip(camera.position.z)\n').replace('const visible = seen(','const visible = (window.free && !window.strict) || seen(')}
    if(f.endsWith('/Effects.jsx'))s=s.replace('<EffectComposer multisampling={0}>','<EffectComposer multisampling={0} ref={(c) => { window.composer_ = c }}>')
    if(f.endsWith('/Campus.jsx'))s=s.replace('    const place = queue.shift()\n    if (!place) return mirror()','    const place = queue.shift();(window.warm_ ??= []).push([place?.id ?? "waters", Math.round(performance.now())])\n    if (!place) return mirror()').replace('    if (!water) return target?.dispose()','    if (!water) { window.warm_.push(["end", Math.round(performance.now())]); return target?.dispose() }')
    return s}},react()]})
  console.log(name,'built',Date.now()-t,'ms')
}
