// Where the site keeps the data that must survive restarts and deployments:
//   bookings, settings, settings.previous (backup of the last save), and photos uploaded in the admin
//
// Two backends, chosen automatically:
//   • Redis (Upstash REST API) when its URL and token are in the environment. For Vercel and other
//     serverless hosts, whose disks are read-only.
//   • Files in DATA_DIR (default ./data) otherwise: your computer, or a host with a persistent disk.
// On Vercel without Redis nothing can be stored safely, so requests that save are refused (503).
//
// The rest of the site reads and writes synchronously. With files that goes straight to disk.
// With Redis, middleware loads the data before each request, and writes are kept in memory and
// saved before the response is sent. Requests that change data hold a lock shared by every server
// instance, so two people can't take the last tour of a day.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { AsyncLocalStorage } = require('async_hooks');

const DOCS = ['settings', 'settings.previous'];
const PHOTO = /^[a-f0-9]{20}\.jpg$/;
const LATER_TIMEOUT_MS = 25000;

// ---------- Files ----------
function fileStore(dir) {
  const file = (name) => path.join(dir, name + '.json');
  const read = (name, fallback = null) => {
    try {
      return JSON.parse(fs.readFileSync(file(name), 'utf8'));
    } catch (e) {
      if (e.code !== 'ENOENT') console.error(`Could not read ${file(name)}:`, e.message);
      return fallback;
    }
  };
  const write = (name, data) => {
    fs.mkdirSync(dir, { recursive: true });
    const tmp = file(name) + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
    fs.renameSync(tmp, file(name)); // atomic replace
  };

  return {
    photos: {
      list: async () => {
        try { return fs.readdirSync(path.join(dir, 'photos')).filter((n) => PHOTO.test(n)); } catch { return []; }
      },
      get: async (id) => { try { return fs.readFileSync(path.join(dir, 'photos', id)); } catch { return null; } },
      put: async (id, data) => { fs.mkdirSync(path.join(dir, 'photos'), { recursive: true }); fs.writeFileSync(path.join(dir, 'photos', id), data); },
      remove: async (id) => fs.rmSync(path.join(dir, 'photos', id), { force: true }),
    },
    kind: 'file',
    persistent: true,
    read,
    write,
    has: (name) => fs.existsSync(file(name)),
    middleware: () => (req, res, next) => next(),
    release: async () => {},
    update: async (fn) => fn(),
    later: (fn) => { Promise.resolve().then(fn).catch((e) => console.error('Background task failed:', e.message)); },
  };
}

// ---------- Redis commands (Upstash REST) ----------
function redisClient(url, token, prefix) {
  async function cmd(...args) {
    const res = await fetch(url.replace(/\/$/, ''), {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(args.map(String)),
      signal: AbortSignal.timeout(8000),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.error) throw new Error(`Redis ${args[0]} failed (${res.status}): ${data.error || 'unknown error'}`);
    return data.result;
  }
  const LOCK = prefix + 'lock:data';
  const UNLOCK = 'if redis.call("get", KEYS[1]) == ARGV[1] then return redis.call("del", KEYS[1]) else return 0 end';
  return {
    // Everything as JSON text: { docs: Map(name -> text), bookings: Map(ref -> text) }
    async load() {
      const [values, flat] = await Promise.all([cmd('MGET', ...DOCS.map((d) => prefix + d)), cmd('HGETALL', prefix + 'bookings')]);
      const docs = new Map();
      DOCS.forEach((d, i) => { if (values[i] != null) docs.set(d, values[i]); });
      const bookings = new Map();
      for (let i = 0; i < (flat || []).length; i += 2) bookings.set(flat[i], flat[i + 1]);
      return { docs, bookings };
    },
    photos: {
      list: () => cmd('HKEYS', prefix + 'photos'),
      get: async (id) => { const t = await cmd('HGET', prefix + 'photos', id); return t ? Buffer.from(t, 'base64') : null; },
      put: (id, data) => cmd('HSET', prefix + 'photos', id, data.toString('base64')),
      remove: (id) => cmd('HDEL', prefix + 'photos', id),
    },
    saveDoc: (name, text) => cmd('SET', prefix + name, text),
    saveBookings: (entries) => cmd('HSET', prefix + 'bookings', ...entries.flat()),
    async lock() {
      const id = crypto.randomBytes(12).toString('hex');
      const deadline = Date.now() + 10000;
      while ((await cmd('SET', LOCK, id, 'NX', 'PX', 30000)) !== 'OK') {
        if (Date.now() > deadline) throw new Error('Timed out waiting for the booking lock.');
        await new Promise((r) => setTimeout(r, 60 + Math.random() * 80));
      }
      return id;
    },
    unlock: (id) => cmd('EVAL', UNLOCK, 1, LOCK, id).catch((e) => console.error('Could not release the lock (it expires by itself):', e.message)),
  };
}

// ---------- Redis, or no database at all (client = null) ----------
function remoteStore(client) {
  const als = new AsyncLocalStorage();
  const context = () => {
    const ctx = als.getStore();
    if (!ctx) throw new Error('Data was used outside a request.');
    return ctx;
  };
  async function load(ctx) {
    const data = client ? await client.load() : { docs: new Map(), bookings: new Map() };
    ctx.docs = data.docs;
    ctx.bookings = data.bookings;
    ctx.dirtyDocs = new Set();
    ctx.dirtyBookings = new Map();
  }
  async function commit(ctx) {
    for (const name of ctx.dirtyDocs) await client.saveDoc(name, ctx.docs.get(name));
    if (ctx.dirtyBookings.size) await client.saveBookings([...ctx.dirtyBookings]);
    ctx.dirtyDocs.clear();
    ctx.dirtyBookings.clear();
  }
  async function open(ctx) {
    ctx.lockId = await client.lock();
    try { await load(ctx); } catch (e) { await close(ctx); throw e; }
  }
  async function close(ctx) {
    const id = ctx.lockId;
    ctx.lockId = null;
    if (id) await client.unlock(id);
  }
  // Save what changed and let other requests in.
  async function release(ctx = context()) {
    if (!ctx.lockId) return;
    try { await commit(ctx); } finally { await close(ctx); }
  }

  const store = {
    photos: client ? client.photos : { list: async () => [], get: async () => null },
    kind: client ? 'redis' : 'none',
    persistent: Boolean(client),
    read(name, fallback = null) {
      const ctx = context();
      if (name === 'bookings') {
        return [...ctx.bookings.values()].map((t) => JSON.parse(t)).sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
      }
      return ctx.docs.has(name) ? JSON.parse(ctx.docs.get(name)) : fallback;
    },
    write(name, data) {
      const ctx = context();
      if (!ctx.lockId) throw new Error(`Tried to save ${name} without the lock.`);
      if (name !== 'bookings') {
        if (!DOCS.includes(name)) throw new Error('Unknown document: ' + name);
        ctx.docs.set(name, JSON.stringify(data));
        ctx.dirtyDocs.add(name);
        return;
      }
      // Only the bookings that changed are saved. Bookings are never deleted by the site.
      for (const b of data) {
        const text = JSON.stringify(b);
        if (ctx.bookings.get(b.ref) === text) continue;
        ctx.bookings.set(b.ref, text);
        ctx.dirtyBookings.set(b.ref, text);
      }
    },
    has: (name) => context().docs.has(name),

    // `changes(req)` says whether a request may save data, and so needs the lock.
    middleware: (changes) => async (req, res, next) => {
      const ctx = { later: [], lockId: null };
      const unavailable = (e) => {
        if (e) console.error('Storage error:', e.message);
        return 'Sorry, we could not save or load this right now. Please try again, or call or WhatsApp us.';
      };
      const locking = changes(req);
      if (locking && !client) return res.status(503).json({ error: 'Online booking is not available right now. Please call or WhatsApp us to book.', storage: 'none' });
      try {
        await (locking ? open(ctx) : load(ctx));
      } catch (e) {
        return res.status(503).json({ error: unavailable(e) });
      }
      // Hold the response until the data is saved and emails are sent: a serverless host may
      // pause the server as soon as the response goes out.
      const end = res.end;
      res.end = function heldEnd(...args) {
        res.end = end;
        als.run(ctx, async () => {
          try {
            await release(ctx);
          } catch (e) {
            if (res.headersSent) { unavailable(e); return end.apply(res, args); }
            for (const h of res.getHeaderNames()) if (/^(content-|etag)/i.test(h)) res.removeHeader(h);
            res.statusCode = 503;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            return end.call(res, JSON.stringify({ error: unavailable(e) }));
          }
          if (ctx.later.length) {
            let timer;
            const timeout = new Promise((r) => { timer = setTimeout(() => { console.error('Emails or calendar took too long.'); r(); }, LATER_TIMEOUT_MS); });
            const tasks = ctx.later.map((fn) => Promise.resolve().then(fn).catch((e) => console.error('Background task failed:', e.message)));
            await Promise.race([Promise.all(tasks), timeout]);
            clearTimeout(timer);
          }
          end.apply(res, args);
        });
        return res;
      };
      als.run(ctx, next);
    },

    // Call before slow work (sending an email), so others aren't kept waiting.
    release: () => release(),
    // Run a synchronous change on fresh data, taking the lock if this request doesn't have it.
    async update(fn) {
      const ctx = context();
      if (ctx.lockId) return fn();
      await open(ctx);
      let result;
      try { result = fn(); } catch (e) { await close(ctx); throw e; }
      await release(ctx);
      return result;
    },
    // Work to do once the data is saved, such as emails.
    later: (fn) => { context().later.push(fn); },
  };
  return store;
}

const PREFIX = (env) => (env.STORAGE_PREFIX || 'dgt') + ':';
// Vercel names these differently depending on how the database was connected.
function redisSettings(env = process.env) {
  for (const [u, t] of [['UPSTASH_REDIS_REST_URL', 'UPSTASH_REDIS_REST_TOKEN'], ['KV_REST_API_URL', 'KV_REST_API_TOKEN']]) {
    const key = Object.keys(env).find((k) => (k === u || k.endsWith('_' + u)) && env[k] && env[k.slice(0, -u.length) + t]);
    if (key) return { url: env[key], token: env[key.slice(0, -u.length) + t] };
  }
  return null;
}

function createStore(env = process.env) {
  const redis = redisSettings(env);
  if (redis) return remoteStore(redisClient(redis.url, redis.token, PREFIX(env)));
  if (env.VERCEL || env.AWS_LAMBDA_FUNCTION_NAME) return remoteStore(null);
  return fileStore(env.DATA_DIR || path.join(__dirname, '..', 'data'));
}

module.exports = { createStore, fileStore, redisClient, redisSettings, PREFIX, DOCS, PHOTO };
