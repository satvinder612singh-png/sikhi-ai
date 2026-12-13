/* Minimal stand-in for the Firebase Auth emulator REST API, used ONLY to reproduce the sign-in redirect in
 * environments where the real emulator jar cannot be downloaded. It issues unsigned emulator-style tokens
 * (accepted by firebase-admin only when FIREBASE_AUTH_EMULATOR_HOST is set). Synthetic accounts only.
 * Usage: PROJECT=demo-learnsikhi-preview node tests/auth-stub/fake-auth-emulator.cjs [port] */
const http = require("node:http");
const PORT = Number(process.argv[2] || 9099);
const PROJECT = process.env.PROJECT || "demo-learnsikhi-preview";
const ACCOUNTS = {
  "founder@preview.example.test": { localId: "uid-founder", password: "PreviewPass!2026" },
  "member@preview.example.test": { localId: "uid-member", password: "PreviewPass!2026" },
};
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
function idToken(email, uid) {
  const now = Math.floor(Date.now() / 1000);
  return b64({ alg: "none", typ: "JWT" }) + "." + b64({
    iss: `https://securetoken.google.com/${PROJECT}`, aud: PROJECT, auth_time: now, user_id: uid, sub: uid,
    iat: now, exp: now + 3600, email, email_verified: true,
    firebase: { identities: { email: [email] }, sign_in_provider: "password" },
  }) + ".";
}
const byUid = (uid) => Object.entries(ACCOUNTS).find(([, a]) => a.localId === uid);
const log = [];
http.createServer((req, res) => {
  res.setHeader("Access-Control-Allow-Origin", req.headers.origin || "*");
  res.setHeader("Access-Control-Allow-Headers", req.headers["access-control-request-headers"] || "*");
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
  if (req.method === "OPTIONS") { res.writeHead(204); return res.end(); }
  let body = ""; req.on("data", (c) => (body += c));
  req.on("end", () => {
    const url = new URL(req.url, "http://x"); const p = url.pathname;
    let data = {}; try { data = body ? (req.headers["content-type"] || "").includes("json") ? JSON.parse(body) : Object.fromEntries(new URLSearchParams(body)) : {}; } catch {}
    const send = (code, o) => { res.writeHead(code, { "Content-Type": "application/json" }); res.end(JSON.stringify(o)); };
    log.push(p);
    if (p.endsWith("accounts:signInWithPassword")) {
      const a = ACCOUNTS[data.email];
      if (!a || a.password !== data.password) return send(400, { error: { code: 400, message: "INVALID_LOGIN_CREDENTIALS" } });
      return send(200, { kind: "identitytoolkit#VerifyPasswordResponse", localId: a.localId, email: data.email, displayName: "", idToken: idToken(data.email, a.localId), registered: true, refreshToken: "rt:" + a.localId, expiresIn: "3600" });
    }
    if (p.endsWith("accounts:lookup")) {
      let uid = null;
      if (data.idToken) { try { uid = JSON.parse(Buffer.from(data.idToken.split(".")[1], "base64url")).sub; } catch {} }
      if (!uid && Array.isArray(data.localId)) uid = data.localId[0];
      const hit = uid && byUid(uid);
      if (!hit) return send(400, { error: { code: 400, message: "USER_NOT_FOUND" } });
      const now = String(Date.now());
      return send(200, { kind: "identitytoolkit#GetAccountInfoResponse", users: [{ localId: uid, email: hit[0], emailVerified: true, passwordUpdatedAt: Date.now(), providerUserInfo: [{ providerId: "password", email: hit[0], federatedId: hit[0], rawId: hit[0] }], validSince: "0", lastLoginAt: now, createdAt: now, lastRefreshAt: new Date().toISOString() }] });
    }
    if (p.endsWith("/v1/token")) {
      const uid = String(data.refresh_token || "").replace(/^rt:/, ""); const hit = byUid(uid);
      if (!hit) return send(400, { error: { code: 400, message: "INVALID_REFRESH_TOKEN" } });
      return send(200, { access_token: idToken(hit[0], uid), expires_in: "3600", token_type: "Bearer", refresh_token: "rt:" + uid, id_token: idToken(hit[0], uid), user_id: uid, project_id: PROJECT });
    }
    if (p.includes(":createSessionCookie")) return send(400, { error: { code: 400, message: "NOT_SUPPORTED_IN_STUB" } });
    if (p === "/__log") return send(200, log);
    return send(200, {});
  });
}).listen(PORT, "127.0.0.1", () => console.log("fake auth emulator on", PORT));
