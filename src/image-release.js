
async function json(url){
  const headers=url.startsWith("https://api.github.com/") && process.env.GITHUB_TOKEN ? {Authorization:"Bearer "+process.env.GITHUB_TOKEN} : {}
  const res=await fetch(url,{headers,signal:AbortSignal.timeout(30000)})
  if(!res.ok) throw Error(url+' '+res.status)
  return res.json()
}
async function release(repo){
  if(repo){
    const r=await json('https://api.github.com/repos/'+repo+'/releases/latest')
    return {version:r.tag_name.replace(/^v/,''),url:'https://github.com/'+repo+'/releases/latest'}
  }
  const {results}=await json('https://hub.docker.com/v2/repositories/collabora/code/tags?page_size=100')
  const digest=results.find(t=>t.name==='latest')?.digest
  const tag=results.find(t=>digest && t.digest===digest && /^[0-9.]+$/.test(t.name))
  return {version:tag?.name,url:'https://hub.docker.com/r/collabora/code/tags'}
}
const [image,repo]={
  onlyoffice:['onlyoffice/documentserver','ONLYOFFICE/DocumentServer'],
  collabora:['collabora/code',null],
  eurooffice:['ghcr.io/euro-office/documentserver','Euro-Office/DocumentServer']
}[process.argv[2]]
const {version}=await release(repo)
if(!/^\d+(\.\d+)+$/.test(version)) throw Error('Release unavailable')
console.log(image+':'+(image.startsWith('ghcr')?'v':'')+version)
