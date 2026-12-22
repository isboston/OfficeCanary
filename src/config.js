export class CheckError extends Error {}
export function config(env) {
  const { OC_URL, OC_USER, OC_PASSWORD, OC_EDITOR, OC_TARGET = 'default',
    OC_RELEASE = 'unlabelled', OC_CHANNEL, OC_SAVE_SECONDS = '90' } = env
  const fail = message => { throw new CheckError(message) }
  if (!OC_URL || !OC_PASSWORD || !OC_USER || /[:/\\]/.test(OC_USER) || /^\.{1,2}$/.test(OC_USER))
    fail('Set OC_URL, OC_USER (Nextcloud ID) and OC_PASSWORD in .env')
  if (!URL.canParse(OC_URL)) fail('Invalid OC_URL')
  const url = new URL(OC_URL)
  if (url.username || url.password || url.search || url.hash ||
      (url.protocol !== 'https:' && !(url.protocol === 'http:' && ['localhost','127.0.0.1','[::1]'].includes(url.hostname))))
    fail('Use an HTTPS Nextcloud base URL without credentials, query or fragment')
  if (!['onlyoffice','eurooffice','collabora'].includes(OC_EDITOR))
    fail('OC_EDITOR must be onlyoffice, eurooffice or collabora')
  if (![OC_TARGET,OC_RELEASE].every(x => /^[a-zA-Z0-9._-]{1,64}$/.test(x)))
    fail('Use short public labels for OC_TARGET and OC_RELEASE')
  const format = env.OC_FORMAT || 'docx'
  if (!['docx','xlsx','pptx'].includes(format)) fail('OC_FORMAT must be docx, xlsx or pptx')
  const seconds = Number(OC_SAVE_SECONDS)
  if (!Number.isInteger(seconds) || seconds < 1 || seconds > 600) fail('OC_SAVE_SECONDS must be 1..600')
  return { format, url: url.href.replace(/\/$/, ''), user: OC_USER, password: OC_PASSWORD,
    davPassword: env.OC_DAV_PASSWORD || OC_PASSWORD, editor: OC_EDITOR, target: OC_TARGET,
    release: OC_RELEASE, saveMs: seconds * 1000, channel: OC_CHANNEL || undefined }
}
