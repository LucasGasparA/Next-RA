// Decisão pura de "getToken": devolve o refresh_token só se foi capturado
// depois do pedido (requestedAt, em ms). Carregada no service worker via
// importScripts e nos testes via require.
function pickToken(record, requestedAt) {
  if (!record || !record.refresh_token) return null;
  const at = Date.parse(record.captured_at);
  const req = Number(requestedAt);
  if (Number.isNaN(at) || Number.isNaN(req)) return null;
  return at >= req ? record.refresh_token : null;
}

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

if (typeof module !== "undefined") module.exports = { pickToken, isAllowedOrigin, senderOrigin };
