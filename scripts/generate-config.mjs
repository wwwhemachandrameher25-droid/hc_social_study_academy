import { cpSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
const e = process.env;
const config = {
  firebase: {
    apiKey: e.FIREBASE_API_KEY || "",
    authDomain: e.FIREBASE_AUTH_DOMAIN || "",
    projectId: e.FIREBASE_PROJECT_ID || "",
    storageBucket: e.FIREBASE_STORAGE_BUCKET || "",
    messagingSenderId: e.FIREBASE_MESSAGING_SENDER_ID || "",
    appId: e.FIREBASE_APP_ID || ""
  },
  googleClientId: e.GOOGLE_CLIENT_ID || "",
  adminEmail: e.ADMIN_EMAIL || ""
};
rmSync("dist", { recursive: true, force: true });
mkdirSync("dist", { recursive: true });
const skip = new Set([".git","node_modules","dist","netlify","scripts","package.json","package-lock.json","netlify.toml","README.md",".gitignore"]);
cpSync(".", "dist", { recursive: true, filter: (src) => !skip.has(src.split("/")[1] || src) });
const out = "// Generated file: public browser configuration only.\nwindow.HC_CONFIG = " + JSON.stringify(config) + ";\n";
writeFileSync("dist/runtime-config.js", out);
writeFileSync("runtime-config.js", out);
console.log("Config generated, dist ready");
