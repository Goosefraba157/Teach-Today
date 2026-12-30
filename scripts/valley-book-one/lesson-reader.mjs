// Import the reviewed Book 1 playback functions verbatim. No lesson HTML,
// recordings, assessment data or passage strings enter the adapter.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
export function lessonReader(file){
 if(!file)throw Error('Supply the approved Book 1 lesson as the final argument');
 const html=readFileSync(file,'utf8');
 function extract(from,until,digest){
  const a=html.indexOf(from),b=html.indexOf(until,a);
  const code=html.slice(a,b);
  if(a<0||b<a||createHash('sha256').update(code).digest('hex')!==digest)
   throw Error('Review changed lesson reader before packaging: '+from);
  return code
 }
 const pace=extract('<nav id=pace','</nav>','f364ff0fd993641ecc2380a06c2df0427efa7e88db8f8d79e41b6ce7d4a88e8b')+'</nav>';
 const functions=[
  extract('function ending(', 'function blend(', '54d4e325beead5badef51d88d49885a2f5ec0b914a07ae40dd1849f478576cee'),
  extract('function chunks(', 'function teachSkill(', 'dee79e32c004e7f24e7b182ae6b73ce3e981b52d258da969c3884134422ff381'),
  extract('function readFrom(',"get('narrate').onclick",'1256b61dfa9f2bde684401ca1fef9f6cca23f3c7468575b1f4b2992cf3ca1d24'),
  extract('function whole(', 'window.speechSynthesis?.getVoices()\nasync function reveal','294efd4d12463b8ba37d9f338320c1c80a878e2eb8f185ed60547067e5e813bd'),
  extract("for(const btn of get('pace')","paintScore()",'42bf5625472106a803e1e7206567dfc9dbf570239a143ba6d9817908145b8e59')
 ];
 return readFileSync(new URL('reader-adapter.js',import.meta.url),'utf8')
  .replace('/*pace*/null',()=>JSON.stringify(pace))
  .replace('/*lesson playback*/',()=>functions.join('\n'))
}
