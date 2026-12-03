// Texto para pegar en Instagram/Facebook: descripción (hook en la 1.ª línea, cuerpo, CTA) y los hashtags al final
function postText(k) {
  return [k.caption || '', '', k.hashtags || ''].join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

// Versión para Facebook: con el link de "Post description" en los vídeos de venta
function fbText(k) {
  return [k.captionFb || k.caption || '', '', k.hashtags || ''].join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

// Lo que se guarda junto al vídeo: los textos para pegar y, aparte, las notas para publicar
function driveText(k, av) {
  const acc = (av && av.accounts) || {};
  return ['=== INSTAGRAM (' + (acc.instagram || '') + ') ===', postText(k), '',
    '=== FACEBOOK (' + (acc.facebook || '') + ') ===', fbText(k), '',
    '────────── (esto no se pega) ──────────',
    k.comentario ? '📌 Comentario para fijar: ' + k.comentario : '',
    k.ubicacion ? '📍 Ubicación: ' + k.ubicacion : '',
    '🤖 Al publicar: activa la etiqueta de IA ("AI info" / "Hecho con IA"). Siempre.'].filter((x) => x !== null && x !== undefined).join('\n');
}

module.exports = { postText, fbText, driveText };
