import { requestJson } from "../shared/request.js";

export async function api(path, opts) {
  let clientId = "";

  try {
    clientId = window.localStorage.getItem("busto-client-id") || "";

    if (!clientId) {
      clientId =
        window.crypto?.randomUUID?.() ||
        `busto-${Date.now()}-${Math.random().toString(36).slice(2)}`;

      window.localStorage.setItem("busto-client-id", clientId);
    }
  } catch (e) {}

  const init = {
    headers: {
      "X-Client-Id": clientId
    }
  };

  if (opts && opts.body) {
    init.method = opts.method || "POST";
    init.headers["Content-Type"] = "application/json";
    init.body = JSON.stringify(opts.body);
  }

  return requestJson(path, init, "Request failed", null);
}