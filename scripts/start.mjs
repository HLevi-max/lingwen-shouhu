import {fileURLToPath} from 'node:url'
import {execFile} from 'node:child_process'
import {startStaticServer} from './static-server.mjs'
const {origin}=await startStaticServer(fileURLToPath(new URL('../dist/',import.meta.url)),Number(process.env.PORT||4173))
console.log('灵纹守护战  '+origin+'/ar.html\n数字展厅  '+origin+'/gallery.html\n按 Ctrl+C 停止本机服务。')
if(process.argv.includes('--open')&&!process.argv.includes('--no-open')&&process.platform==='win32'){
 execFile('rundll32.exe',['url.dll,FileProtocolHandler',origin+'/ar.html'],{windowsHide:true},err=>{
  if(err)console.log('请在浏览器打开上方本机地址。')
 })
}
