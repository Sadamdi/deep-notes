// Creates (or signs in to) the given demo accounts on the demo site and puts them in one shared workspace with
// team-written material. The workspace keeps its saved visibility. Review the material before publishing it.
// RUN BY A PERSON: it creates real accounts. Run from anywhere:
//
//   node agents/tools/setup_demo_accounts.mjs --emails a@x.com,b@x.com,c@x.com --password <min 8 chars> --files <folder>
//
// An existing account is only used when the password matches; nothing is reset or deleted. Safe to run again.
import fs from "node:fs";
import path from "node:path";

const arg = (name) => {
  const i = process.argv.indexOf(`--${name}`);
  const value = i > 0 ? process.argv[i + 1] : undefined;
  if (!value) throw new Error(`missing --${name}`);
  return value;
};
const [list, password, folder] = ["emails", "password", "files"].map(arg);
// PowerShell turns an unquoted a,b,c into spaces, so both separators are accepted
const emails = list.split(/[\s,]+/).filter(Boolean);
if (password.length < 8) throw new Error("the password needs at least 8 characters");

const base = "https://deepnotes-app.vercel.app/api/v1";
async function signIn(email, name) {
  let cookie = "";
  const call = async (method, route, body) => {
    const form = body instanceof FormData;
    const res = await fetch(base + route, { method, headers: { ...(body && !form ? { "content-type": "application/json" } : {}), cookie }, body: form ? body : body ? JSON.stringify(body) : undefined });
    const set = res.headers.get("set-cookie");
    if (set) cookie = set.split(";")[0];
    const json = await res.json().catch(() => null);
    if (!res.ok) throw Object.assign(new Error(`${method} ${route} -> ${res.status} ${json?.error?.message ?? ""}`), { status: res.status });
    return json?.data;
  };
  try {
    await call("POST", "/auth/register", { email, name, password });
    console.log("created", email);
  } catch (error) {
    if (error.status !== 409) throw error;
    await call("POST", "/auth/login", { email, password });
    console.log("already exists, signed in", email);
  }
  return call;
}

const [first, ...rest] = emails;
const owner = await signIn(first, "Test 1");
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
for (const [i, email] of rest.entries()) {
  const member = await signIn(email, `Test ${i + 2}`);
  await member("POST", `/invites/${invite.token}/accept`).catch((error) => console.log(email, error.message));
}
console.log("\nDone. Sign in at https://deepnotes-app.vercel.app/login with:", emails.join(", "));
