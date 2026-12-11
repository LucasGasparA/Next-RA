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

if (typeof module !== "undefined") module.exports = { pickToken };
