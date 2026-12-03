// Abre el Chrome de cada avatar (su perfil y su puerto) para que inicies sesión TÚ en Google Flow, Instagram y Facebook.
// Uso: node tools/open-chromes.js [avatar]
const avatars = require('../lib/avatars');
const chrome = require('../lib/chrome');
(async () => {
  const want = process.argv[2] ? [avatars.get(process.argv[2])] : avatars.list();
  for (const av of want.filter(Boolean)) {
    const tabs = [av.flowProjectUrl || 'https://labs.google/fx/tools/flow'];
    const port = await chrome.open(av, tabs[0]);
    console.log(`🌐 Chrome de ${av.displayName} abierto (puerto ${port}). Inicia sesión en: Google (${av.flowGoogleAccount || 'tu cuenta de Flow'}), Instagram ${(av.accounts || {}).instagram || ''} y Facebook.`);
  }
  console.log('\nCuando hayas iniciado sesión en todo, puedes cerrar esta ventana (los Chrome se quedan abiertos).');
})().catch((e) => { console.error('❌ ' + e.message); process.exit(1); });
