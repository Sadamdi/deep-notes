// Sets one password for the four demo accounts on the demo server and fills a shared workspace with team-written
// material. RUN BY A PERSON: it changes real accounts. Only the four demo emails listed below are touched.
//
//   node agents/tools/setup_demo_accounts.mjs --password <new> --ssh root@<host> --port <port> --key <ssh key> --files <folder>
//
// The password is hashed on this machine; only the hash travels to the server.
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const arg = (name) => {
  const i = process.argv.indexOf(`--${name}`);
  const value = i > 0 ? process.argv[i + 1] : undefined;
  if (!value) throw new Error(`missing --${name}`);
  return value;
};
const [password, ssh, port, key, folder] = ["password", "ssh", "port", "key", "files"].map(arg);
if (password.length < 8) throw new Error("the password needs at least 8 characters");

const emails = fs.readFileSync("docs/local/DEMO_SERVER_ACCOUNTS.local.md", "utf8").match(/demo[1-4]\.[a-z0-9]+@example\.com/g);
const accounts = [...new Set(emails ?? [])].sort();
if (accounts.length !== 4) throw new Error(`expected 4 demo accounts, found ${accounts.length}`);

const salt = crypto.randomBytes(16);
const hash = `scrypt$16384$${salt.toString("base64url")}$${crypto.scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1 }).toString("base64url")}`;

// runs inside the server's backend folder, so it can use its database driver and settings
const remote = `
const pg = require("pg");
const client = new pg.Client({ connectionString: process.env.DATABASE_URL, ssl: process.env.DATABASE_SSL === "require" ? { rejectUnauthorized: false } : false });
client.connect().then(async () => {
  const done = await client.query("UPDATE users SET password_hash = $1 WHERE email = ANY($2) RETURNING email", [${JSON.stringify(hash)}, ${JSON.stringify(accounts)}]);
  console.log("password updated for", done.rowCount, "accounts");
  await client.end();
}).catch((error) => { console.error(error.message); process.exit(1); });
`;
const result = spawnSync("ssh", ["-i", key, "-p", port, "-o", "BatchMode=yes", ssh, "cd /opt/deepnotes/app/backend && node --env-file=/opt/deepnotes/.env -"], { input: remote, stdio: ["pipe", "inherit", "inherit"] });
if (result.status !== 0) throw new Error("could not update the passwords on the server");

const base = "https://deepnotes-app.vercel.app/api/v1";
async function signIn(email) {
  let cookie = "";
  const call = async (method, route, body) => {
    const form = body instanceof FormData;
    const res = await fetch(base + route, { method, headers: { ...(body && !form ? { "content-type": "application/json" } : {}), cookie }, body: form ? body : body ? JSON.stringify(body) : undefined });
    const set = res.headers.get("set-cookie");
    if (set) cookie = set.split(";")[0];
    const json = await res.json().catch(() => null);
    if (!res.ok) throw new Error(`${method} ${route} -> ${res.status} ${json?.error?.message ?? ""}`);
    return json?.data;
  };
  await call("POST", "/auth/login", { email, password });
  return call;
}

const owner = await signIn(accounts[0]);
const title = "Jaringan Komputer - Bahan Demo";
let notebook = (await owner("GET", "/notebooks")).find((item) => item.title === title);
if (!notebook) notebook = await owner("POST", "/notebooks", { title, course: "Jaringan Komputer" });

const present = new Set((await owner("GET", `/notebooks/${notebook.id}/sources`)).map((source) => source.title));
for (const name of fs.readdirSync(folder)) {
  if (present.has(name) || present.has(name.replace(/\.[^.]+$/, ""))) continue;
  const form = new FormData();
  form.append("file", new Blob([fs.readFileSync(path.join(folder, name))]), name);
  await owner("POST", `/notebooks/${notebook.id}/sources/file`, form);
  console.log("uploaded", name);
}

const invite = await owner("POST", `/notebooks/${notebook.id}/invites`, {});
for (const email of accounts.slice(1)) {
  const member = await signIn(email);
  await member("POST", `/invites/${invite.token}/accept`).catch((error) => console.log(email, error.message));
}
console.log("\nDone. Sign in at https://deepnotes-app.vercel.app/login with:");
for (const email of accounts) console.log(" ", email);
