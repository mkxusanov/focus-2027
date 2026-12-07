// Test configuration only. A local build may create config.local.mjs.
// Do not commit real project configuration until the release gates have passed.
export async function configuredClient(){
  if(location.hostname!=='127.0.0.1'&&location.hostname!=='localhost')return null;
  try{
    const {createTestClient}=await import('./config.local.mjs');
    return await createTestClient();
  }catch(error){if(error instanceof TypeError)return null;throw error}
}
