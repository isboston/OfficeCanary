import {readFileSync} from 'node:fs'
function snapshot(){
  const read=name=>readFileSync(process.env.OC_PROFILE_DIR+'/'+name,'utf8')
  const io=read('io.stat')
  const bytes=key=>[...io.matchAll(new RegExp(key+'=([0-9]+)','g'))].reduce((n,m)=>n+Number(m[1]),0)
  return {cpu:Number(read('cpu.stat').match(/^usage_usec (\d+)/m)[1]),memory:Number(read('memory.current')),read:bytes('rbytes'),write:bytes('wbytes')}
}
export function profile(format,step){
  const start=snapshot()
  return elapsed=>{
    const end=snapshot()
    console.log('RESOURCE',format,step,JSON.stringify({elapsed,cpuMs:(end.cpu-start.cpu)/1000,memoryBytes:end.memory,readBytes:end.read-start.read,writeBytes:end.write-start.write}))
  }
}
