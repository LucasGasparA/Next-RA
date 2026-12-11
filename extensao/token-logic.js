// Quem pode falar com a extensão. Carregada no service worker via importScripts e nos
// testes via `module`.

// Só a página do Next RA (produção ou localhost em qualquer porta) fala com a extensão.
function isAllowedOrigin(origin) {
  if (typeof origin !== "string") return false;
  return origin === "https://nextra.up.railway.app" || /^http:\/\/localhost(:\d+)?$/.test(origin);
}

function senderOrigin(sender) {
  if (!sender) return null;
  if (sender.origin) return sender.origin;
  try {
    return new URL(sender.url).origin;
  } catch (e) {
    return null;
  }
}

if (typeof module !== "undefined") module.exports = { isAllowedOrigin, senderOrigin };
