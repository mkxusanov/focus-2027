// Copy as config.local.mjs in a dedicated local test checkout, not the public branch.
// Bundle the pinned official SDK locally; never load a privileged key in a browser.
// Use only a publishable sb_publishable_ key and an approved test account.
import {createClient} from './vendor/supabase.mjs';
export async function createTestClient(){
  const url='https://YOUR-TEST-PROJECT.supabase.co',key='sb_publishable_REPLACE_ME';
  if(!/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(url)||!key.startsWith('sb_publishable_'))throw Error('Invalid test config');
  return createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
}
