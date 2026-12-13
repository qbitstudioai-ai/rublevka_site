import http from 'node:http';
import crypto from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import { isAbsolute } from 'node:path';

// Closed transport. No arbitrary destinations, no signing oracle, no logs of payloads or secrets.
const OP = new Set(['/dialog/state','/dialog/memory','/dialog/topic','/operator','/callback/staff','/consultation/result',
 '/lead/begin','/lead/status','/lead/cancel','/lead/approve','/lead/feedback']);
const CB = new Set(['/callback','/consultation/deliver']);
const TG = new Set(['createForumTopic','sendMessage','answerCallbackQuery']);
const GUEST = new Set(['settings', 'session', 'state', 'reset', 'message', 'typing', 'health']);
const MAX_IN = 65536, MAX_OUT = 524288;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const adminTypes = new Set(['lead', 'consultation', 'handoff', 'confirmation', 'reply']);
const adminActions = new Map([['takeover', 'Перехватить'], ['release', 'Вернуть ИИ'], ['close', 'Завершить']]);
const adminReceiptLifetime = 7 * 86400_000;
const require = createRequire(import.meta.url);
const equal = (a,b) => {const x=Buffer.from(a||''),y=Buffer.from(b||'');return x.length===y.length && crypto.timingSafeEqual(x,y);};
function respond(res,status,body){if(res.destroyed||res.headersSent)return;res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(typeof body==='string'?body:JSON.stringify(body));}
function validTelegram(method,b,group){
 if(!b||typeof b!=='object'||Array.isArray(b))return false;
 const keys=Object.keys(b);const only=allowed=>keys.every(k=>allowed.includes(k));
 if(method==='answerCallbackQuery')return only(['callback_query_id','text'])&&typeof b.callback_query_id==='string'&&b.callback_query_id.length>0&&b.callback_query_id.length<128&&(b.text===undefined||(typeof b.text==='string'&&b.text.length<=200));
 if(String(b.chat_id)!==group)return false;
 if(method==='createForumTopic')return only(['chat_id','name'])&&typeof b.name==='string'&&/^(?:Гость|WEB|TELEGRAM) • [0-9a-f]{8}$/i.test(b.name);
 if(method!=='sendMessage'||!only(['chat_id','message_thread_id','text','link_preview_options','reply_markup']))return false;
 if(!Number.isSafeInteger(b.message_thread_id)||b.message_thread_id<2||typeof b.text!=='string'||!b.text.trim()||b.text.length>4000)return false;
 if(b.link_preview_options!==undefined&&(Object.keys(b.link_preview_options||{}).length!==1||b.link_preview_options.is_disabled!==true))return false;
 if(b.reply_markup!==undefined){const k=b.reply_markup?.inline_keyboard;if(Object.keys(b.reply_markup||{}).length!==1||!Array.isArray(k)||k.length!==1||!Array.isArray(k[0])||k[0].length<1||k[0].length>2)return false;for(const x of k[0])if(!x||Object.keys(x).length!==2||typeof x.text!=='string'||x.text.length>100||!/^(takeover|release|close):[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x.callback_data||''))return false;}
 return true;
}
function config(env){
 const required=k=>{const v=env[k];if(typeof v!=='string'||!v||v.trim()!==v)throw new Error('Missing/invalid setting '+k);return v;};
 const origin=new URL(required('RUBLEVKA_SITE_ORIGIN'));
 if(origin.protocol!=='https:'||origin.username||origin.password||origin.pathname!=='/'||origin.search||origin.hash)throw new Error('Invalid site origin');
 const tokens={operator:required('TRANSPORT_OPERATOR_TOKEN'),callback:required('TRANSPORT_CALLBACK_TOKEN'),telegram:required('TRANSPORT_TELEGRAM_TOKEN')};
 if(Object.values(tokens).some(v=>!/^[A-Za-z0-9_-]{43,128}$/.test(v))||new Set(Object.values(tokens)).size!==3)throw new Error('Transport tokens must be independent random values, minimum 43 characters');
 const hmac={operator:required('ASSISTANT_OPERATOR_KEY'),callback:required('ASSISTANT_N8N_CALLBACK_KEY')};
 if(Object.values(hmac).some(v=>v.length<32)||hmac.operator===hmac.callback||Object.values(hmac).some(v=>Object.values(tokens).includes(v)))throw new Error('HMAC keys must be independent');
 const bot=required('RUBLEVKA_TELEGRAM_BOT_TOKEN'),group=required('RUBLEVKA_TELEGRAM_GROUP_ID');
 if(!/^\d{5,20}:[A-Za-z0-9_-]{20,}$/.test(bot)||!/^-[1-9]\d{0,19}$/.test(group))throw new Error('Invalid Telegram configuration');
 const guestToken = env.TRANSPORT_GUEST_TOKEN;
 const guestClient = env.ASSISTANT_TELEGRAM_CLIENT_KEY;
 const guestDelivery = env.ASSISTANT_TELEGRAM_DELIVERY_KEY;
 const guestKeys = [guestToken, guestClient, guestDelivery];
 const independent = [...Object.values(tokens), ...Object.values(hmac), bot, ...guestKeys];
 const guest = /^[A-Za-z0-9_-]{43,128}$/.test(guestToken ?? '') &&
   guestKeys.every(key => typeof key === 'string' && key.length >= 32 && key.trim() === key) &&
   new Set(independent).size === independent.length
   ? { token: guestToken, client: guestClient, delivery: guestDelivery, worker: env.TRANSPORT_GUEST_WORKER === 'true' } : null;
 const admin = adminConfig(env, group, independent);
 const lead = env.ASSISTANT_LEAD_DELIVERY_KEY;
 const leadKey = /^[A-Za-z0-9_-]{43,128}$/.test(lead ?? '') &&
   ![...independent, admin?.token].includes(lead) ? lead : null;
 return {origin:origin.origin,tokens,hmac,bot,group,guest,admin,leadKey};
}

function signedHeaders(key, body, path) {
 const timestamp = String(Math.floor(Date.now() / 1000));
 return {
  'Content-Type': 'application/json',
  'X-Assistant-Timestamp': timestamp,
  'X-Assistant-Signature': crypto.createHmac('sha256', key).update(timestamp + '.' + (path ? path + '.' : '')).update(body).digest('hex'),
 };
}

async function postJson(upstreamFetch, url, body, headers, timeout) {
 const response = await upstreamFetch(url, { method: 'POST', headers, body, redirect: 'error',
  signal: AbortSignal.timeout(timeout) });
 const reader = response.body?.getReader();
 if (!reader) throw new Error('Empty upstream response');
 const chunks = [];
 let size = 0;
 for (;;) {
  const { done, value } = await reader.read();
  if (done) break;
  size += value.byteLength;
  if (size > MAX_OUT) {
   await reader.cancel();
   throw new Error('Oversized upstream response');
  }
  chunks.push(value);
 }
 return { status: response.status, data: JSON.parse(Buffer.concat(chunks).toString('utf8')) };
}

function guestApi(c, upstreamFetch) {
 const site = (operation, key, payload) => {
  const body = JSON.stringify(payload);
  return postJson(upstreamFetch, c.origin + '/api/assistant/v1/telegram/' + operation, body, signedHeaders(key, body), 6500);
 };
 const telegram = (method, payload) => postJson(upstreamFetch, 'https://api.telegram.org/bot' + c.bot + '/' + method,
  JSON.stringify(payload), { 'Content-Type': 'application/json' }, 5000);
 return { site, telegram };
}

const privateChat = chat => typeof chat === 'string' && /^[1-9]\d{0,15}$/.test(chat) && Number(chat) < 2 ** 52;

function adminConfig(env, group, existingSecrets) {
 const token = env.TRANSPORT_ADMIN_TOKEN;
 const path = env.TRANSPORT_ADMIN_RECEIPTS_PATH;
 const entries = (env.TRANSPORT_ADMIN_RECIPIENTS ?? '').split(',').map(entry => entry.trim().split(':'));
 if (!/^[A-Za-z0-9_-]{43,128}$/.test(token ?? '') || existingSecrets.includes(token) ||
     !path || !isAbsolute(path) || !/^-100[1-9]\d{0,15}$/.test(group) || entries.length > 50 ||
     entries.some(([id, role, ...extra]) => !privateChat(id) || extra.length || !['manage', 'notify'].includes(role))) return null;
 const recipients = new Map(entries);
 if (recipients.size !== entries.length) return null;
 return { token, path, recipients };
}

function adminNotification(input) {
 const { notificationId, dialogId, type, version, recipientIds, text, actions = [], replyToMessageId = null, leadId } = input;
 const allowed = ['notificationId', 'dialogId', 'type', 'version', 'recipientIds', 'text', 'actions', 'replyToMessageId', 'leadId'];
 if (Object.keys(input).some(key => !allowed.includes(key)) || typeof notificationId !== 'string' || !uuid.test(notificationId) ||
     typeof dialogId !== 'string' || !uuid.test(dialogId) || !adminTypes.has(type) ||
     (type === 'lead' ? typeof leadId !== 'string' || !uuid.test(leadId) : Object.hasOwn(input, 'leadId')) ||
     !Number.isInteger(version) || version < 1 || version > 2147483647 ||
     !Array.isArray(recipientIds) || recipientIds.length < 1 || recipientIds.length > 8 ||
     !recipientIds.every(privateChat) || new Set(recipientIds).size !== recipientIds.length ||
     typeof text !== 'string' || !text.trim() || text.length > 3500 || !Array.isArray(actions) ||
     actions.length > 3 || !actions.every(action => adminActions.has(action)) || new Set(actions).size !== actions.length ||
     (replyToMessageId !== null && (!Number.isSafeInteger(replyToMessageId) || replyToMessageId < 1 || recipientIds.length !== 1)) ||
     (['confirmation', 'reply'].includes(type) && (recipientIds.length !== 1 || actions.length))) return null;
 return { notificationId: notificationId.toLowerCase(), dialogId: dialogId.toLowerCase(), type, version,
  recipientIds, text: text.trim(), actions, replyToMessageId, ...(leadId ? { leadId: leadId.toLowerCase() } : {}) };
}

function adminReceipts(path) {
 const { DatabaseSync } = require('node:sqlite');
 const db = new DatabaseSync(path);
 try {
  db.exec(`PRAGMA journal_mode = WAL;
    PRAGMA synchronous = FULL;
    CREATE TABLE IF NOT EXISTS notification_receipts (
      id TEXT PRIMARY KEY, fingerprint TEXT NOT NULL, expires_at INTEGER NOT NULL, results TEXT NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS receipt_metadata (name TEXT PRIMARY KEY, value TEXT NOT NULL) STRICT;
    CREATE INDEX IF NOT EXISTS notification_receipts_expiry ON notification_receipts(expires_at);`);
  db.prepare("INSERT OR IGNORE INTO receipt_metadata VALUES ('fingerprint_key', ?)").run(crypto.randomBytes(32).toString('hex'));
  const fingerprintKey = db.prepare("SELECT value FROM receipt_metadata WHERE name = 'fingerprint_key'").get().value;
  if (!/^[a-f0-9]{64}$/.test(fingerprintKey)) throw new Error('Invalid receipt key');
  const sweep = db.prepare('DELETE FROM notification_receipts WHERE expires_at <= ?');
  sweep.run(Date.now());
  return {
   sweep, fingerprintKey, close: () => db.close(),
   find: db.prepare('SELECT fingerprint, results FROM notification_receipts WHERE id = ?'),
   count: db.prepare('SELECT count(*) AS total FROM notification_receipts'),
   claim: db.prepare('INSERT OR IGNORE INTO notification_receipts VALUES (?, ?, ?, ?)'),
   save: db.prepare('UPDATE notification_receipts SET results = ? WHERE id = ?'),
  };
 } catch (error) {
  db.close();
  throw error;
 }
}

const uncertain = { status: 'unknown', error: 'delivery_uncertain' };
async function sendAdmin(c, telegram, input, topic, recipientId) {
 const inline_keyboard = [[{ text: 'Открыть тему', url: `https://t.me/c/${c.group.slice(4)}/${topic}` }]];
 if (c.admin.recipients.get(recipientId) === 'manage' && input.actions.length)
  inline_keyboard.push(input.actions.map(action => ({ text: adminActions.get(action),
   callback_data: `admin:${action}:${input.dialogId}:${input.version}` })));
 try {
  const { status, data } = await telegram('sendMessage', {
   chat_id: Number(recipientId), text: input.text, link_preview_options: { is_disabled: true }, reply_markup: { inline_keyboard },
   ...(input.replyToMessageId ? { reply_parameters: { message_id: input.replyToMessageId, allow_sending_without_reply: false } } : {}),
  });
  const messageId = data?.result?.message_id;
  if (status === 200 && data?.ok === true && String(data.result?.chat?.id) === recipientId &&
      Number.isSafeInteger(messageId) && messageId > 0) return { status: 'sent', messageId };
  const code = data?.error_code;
  if (status < 500 && data?.ok === false && Number.isInteger(code) && code >= 400 && code <= 499) {
   const retryAfter = data.parameters?.retry_after;
   return { status: 'failed', error: 'telegram_rejected', telegramCode: code,
    ...(code === 429 && Number.isSafeInteger(retryAfter) && retryAfter > 0 ? { retryAfter } : {}) };
  }
 } catch { /* An interrupted request may already have reached Telegram. */ }
 return uncertain;
}

function adminRoute(c, upstreamFetch, telegram, receipts) {
 const pending = new Set();
 return async (res, payload) => {
  const input = adminNotification(payload);
  if (!input) return respond(res, 400, { error: 'invalid_input' });
  if (!input.recipientIds.every(id => c.admin.recipients.has(id))) return respond(res, 403, { error: 'recipient_forbidden' });
  if (!receipts) return respond(res, 503, { error: 'receipts_unavailable' });
  const id = input.notificationId;
  if (pending.has(id)) return respond(res, 409, { error: 'notification_in_progress' });
  if (pending.size >= 4) return respond(res, 429, { error: 'busy' });
  pending.add(id);
  const fingerprint = crypto.createHmac('sha256', receipts.fingerprintKey).update(JSON.stringify(input)).digest('hex');
  const finish = (results, duplicate) => respond(res, 200, { notificationId: id, duplicate,
   results: input.recipientIds.map((recipientId, index) => ({ recipientId, ...results[index] })) });
  try {
   receipts.sweep.run(Date.now());
   const receipt = receipts.find.get(id);
   if (receipt) {
    if (receipt.fingerprint !== fingerprint) return respond(res, 409, { error: 'id_conflict' });
    return finish(JSON.parse(receipt.results), true);
   }
   if (receipts.count.get().total >= 10000) return respond(res, 429, { error: 'receipts_limit' });
   const body = JSON.stringify({ dialogId: input.dialogId });
   const state = await postJson(upstreamFetch, c.origin + '/api/assistant/v1/dialog/state',
    body, signedHeaders(c.hmac.operator, body), 6500).catch(() => null);
   if (!state) return respond(res, 502, { error: 'dialog_unavailable' });
   const { status, data } = state;
   if (status === 404) return respond(res, 404, { error: 'dialog_not_found' });
   if (status !== 200 || data?.dialogId !== input.dialogId) return respond(res, 502, { error: 'dialog_unavailable' });
   if (input.version !== data.version || (input.actions.length && data.status !== 'active'))
    return respond(res, 409, { error: 'stale_state' });
   const topic = data.telegramTopic;
   if (typeof topic !== 'string' || !/^[1-9]\d{0,15}$/.test(topic) || !Number.isSafeInteger(Number(topic)) || Number(topic) < 2)
    return respond(res, 409, { error: 'topic_required' });
   let outbound = input;
   if (input.type === 'lead') {
    if (!c.leadKey) return respond(res, 503, { error: 'lead_contact_unavailable' });
    const body = JSON.stringify({ dialogId: input.dialogId, version: input.version, leadId: input.leadId, notificationId: id,
     text: input.text });
    const path = '/api/assistant/v1/lead/contact';
    const contact = await postJson(upstreamFetch, c.origin + path, body, signedHeaders(c.leadKey, body, path), 6500).catch(() => null);
    if (contact?.status === 404 || contact?.status === 409) return respond(res, 409, { error: 'lead_contact_required' });
    if (contact?.status !== 200 || typeof contact.data?.phone !== 'string' || !/^\+[1-9]\d{6,14}$/.test(contact.data.phone) ||
        typeof contact.data?.text !== 'string' || !contact.data.text.trim() || contact.data.text.length > 3900)
     return respond(res, 503, { error: 'lead_contact_unavailable' });
    outbound = { ...input, text: contact.data.text + '\n\nКонтактный телефон: ' + contact.data.phone };
   }
   const results = input.recipientIds.map(() => uncertain);
   if (!receipts.claim.run(id, fingerprint, Date.now() + adminReceiptLifetime, JSON.stringify(results)).changes)
    return respond(res, 409, { error: 'notification_in_progress' });
   const saves = await Promise.allSettled(input.recipientIds.map(async (recipientId, index) => {
    results[index] = await sendAdmin(c, telegram, outbound, topic, recipientId);
    receipts.save.run(JSON.stringify(results), id);
   }));
   if (saves.some(save => save.status === 'rejected')) return respond(res, 503, { error: 'receipts_unavailable' });
   return finish(results, false);
  } catch {
   return respond(res, 503, { error: 'receipts_unavailable' });
  } finally { pending.delete(id); }
 };
}

function ownUrl(value, origin) {
 if (typeof value !== 'string' || value.length > 2000) return null;
 try {
  const url = new URL(value, origin);
  return url.origin === origin && !url.username && !url.password ? url.href : null;
 } catch { return null; }
}

const guestActions = new Map([
 ['details', ['Подробнее', /^\/miniapp(?:\/(?:prozhivanie(?:\/(?:room|cottage|bedrooms|family|modular|dom-banya))?|besedki|banketnye-zaly|banya|uslugi|galereya|kontakty))?$/]],
 ['dates', ['Выбрать даты', /^\/miniapp\/bronirovanie$/]],
 ['map', ['На карте', /^\/miniapp\/karta$/]],
 ['event', ['О мероприятии', /^\/miniapp\/meropriyatiya\/event\/[a-z\d]+(?:-[a-z\d]+)*$/]],
 ['events', ['Афиша', /^\/miniapp\/meropriyatiya$/]],
]);

function guestKeyboard(part, url, origin) {
 if (!Array.isArray(part.actions)) return url ? [[{ text: 'Открыть на сайте', url }]] : [];
 const buttons = new Map();
 for (const action of part.actions.slice(0, 3)) {
  const allowed = guestActions.get(action?.kind);
  const href = ownUrl(action?.path, origin);
  if (!allowed || !href) continue;
  const target = new URL(href);
  if (target.protocol !== 'https:' || !allowed[1].test(target.pathname)) continue;
  buttons.set(href, { text: allowed[0], web_app: { url: href } });
 }
 const [first, second, third] = buttons.values();
 return first ? [second ? [first, second] : [first], ...(third ? [[third]] : [])] : [];
}

async function sendGuestPart(c, telegram, job) {
 const part = job.part;
 if (!privateChat(job.chatId) || typeof part?.text !== 'string' || !part.text.trim() || part.text.length > 3500)
  return { result: 'failed' };
 const photo = ownUrl(part.photo, c.origin);
 const url = ownUrl(part.url, c.origin);
 const phone = typeof part.url === 'string' && /^tel:\+?\d{7,15}$/.test(part.url) ? part.url.slice(4) : null;
 const text = part.text + (phone ? '\n' + phone : '');
 const keyboard = guestKeyboard(part, url, c.origin);
 const button = keyboard.length ? { reply_markup: { inline_keyboard: keyboard } } : {};
 const entities = Number.isInteger(part.titleLength) && part.titleLength > 0 && part.titleLength <= part.text.length
  ? [{ type: 'bold', offset: 0, length: part.titleLength }] : null;
 const usePhoto = photo && text.length <= 1024;
 try {
  const { status, data } = usePhoto
   ? await telegram('sendPhoto', { chat_id: Number(job.chatId), photo, caption: text, ...(entities && { caption_entities: entities }), ...button })
   : await telegram('sendMessage', { chat_id: Number(job.chatId), text, ...(entities && { entities }), link_preview_options: { is_disabled: true }, ...button });
  if (status === 200 && data?.ok === true && String(data.result?.chat?.id) === job.chatId) return { result: 'sent' };
  if (status === 429 || data?.error_code === 429) {
   const retry = data?.parameters?.retry_after;
   return { result: 'retry', ...(Number.isInteger(retry) && retry > 0 ? { retryAfter: Math.min(retry, 86400) } : {}) };
  }
  if (status === 400 && usePhoto) return { result: 'photo_rejected' };
  if (status === 200 || status >= 500) return { result: 'retry' };
  return { result: 'failed' };
 } catch {
  return { result: 'retry' };
 }
}

export async function deliverGuest(c, api) {
 const claim = await api.site('claim', c.guest.delivery, {});
 if (claim.status === 503 && claim.data?.error === 'channel_unavailable') return 'disabled';
 if (claim.status !== 200) return 'site_error';
 if (!claim.data.job) return 'idle';
 const start = await api.site('start', c.guest.delivery, claim.data.job);
 if (start.status === 404 || start.status === 409) return 'cancelled';
 if (start.status === 503 && start.data?.error === 'channel_unavailable') return 'disabled';
 if (start.status !== 200 || !start.data.job) return 'site_error';
 const job = start.data.job;
 const result = await sendGuestPart(c, api.telegram, job);
 const details = { dialogId: job.dialogId, messageId: job.messageId, lease: job.lease, ...result };
 for (let attempt = 0; attempt < 2; attempt++) {
  try {
   const ack = await api.site('ack', c.guest.delivery, details);
   if (ack.status === 200) return result.result;
   if (ack.status < 500) return 'site_error';
  } catch { /* Retry only the acknowledgement with the same lease. */ }
 }
 return 'site_error';
}

export function createTransport(env=process.env,upstreamFetch=fetch){
 const c=config(env);let inflight=0;
 const guestApiClient = guestApi(c, upstreamFetch);
 let receipts;
 if (c.admin) {
  try { receipts = adminReceipts(c.admin.path); }
  catch { console.error('Admin notification receipts unavailable'); }
 }
 const notifyAdmin = adminRoute(c, upstreamFetch, guestApiClient.telegram, receipts);
 const health = { worker: Boolean(c.guest?.worker), lastPoll: null, counts: {} };
 let running = false;
 let timer;
 const server = http.createServer({requestTimeout:12000,headersTimeout:5000,maxHeaderSize:8192},async(req,res)=>{
  if(req.method==='GET'&&req.url==='/healthz')return respond(res,200,{ok:true});
  const route=/^\/v1\/site\/(operator|callback)(\/[a-z/]+)$/.exec(req.url||'');
  const tg=/^\/v1\/telegram\/([A-Za-z]+)$/.exec(req.url||'');
  const guest=/^\/v1\/guest\/([a-z]+)$/.exec(req.url||'');
  const admin=req.url==='/v1/admin/notifications';
  const scope=route?.[1]||(tg?'telegram':guest?'guest':admin&&c.admin?'admin':null);
  if(req.method!=='POST'||!scope||(route&&!(scope==='operator'?OP:CB).has(route[2]))||(tg&&!TG.has(tg[1]))||
     (guest&&(!c.guest||!GUEST.has(guest[1]))))return respond(res,404,{error:'route_not_found'});
  const token=admin?c.admin.token:guest?c.guest.token:c.tokens[scope];
  if(!equal(req.headers.authorization,'Bearer '+token))return respond(res,401,{error:'unauthorized'});
  if(!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type']||''))return respond(res,415,{error:'invalid_content_type'});
  if(inflight>=16)return respond(res,429,{error:'busy'});
  inflight++;
  try{
   if(Number(req.headers['content-length']||0)>MAX_IN)return respond(res,413,{error:'too_large'});
   let size=0;const chunks=[];
   for await(const part of req){size+=part.length;if(size>MAX_IN){respond(res,413,{error:'too_large'});req.destroy();return;}chunks.push(part);}
   const raw=Buffer.concat(chunks);let payload;
   try{payload=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw));}catch{return respond(res,400,{error:'invalid_json'});}
   if(!payload||typeof payload!=='object'||Array.isArray(payload))return respond(res,400,{error:'invalid_input'});
   if(admin)return await notifyAdmin(res,payload);
   if(guest){
    if(guest[1]==='health')return Object.keys(payload).length
     ? respond(res,400,{error:'invalid_input'}) : respond(res,200,health);
    const result=await guestApiClient.site(guest[1],c.guest.client,payload);
    if(guest[1]==='typing'&&result.status===200&&result.data?.allowed===true){
     if(!privateChat(payload.chatId))return respond(res,400,{error:'invalid_input'});
     const action=await guestApiClient.telegram('sendChatAction',{chat_id:Number(payload.chatId),action:'typing'});
     return action.status===200&&action.data?.ok===true
      ? respond(res,200,{status:'accepted'}) : respond(res,502,{error:'telegram_unavailable'});
    }
    const serialized=JSON.stringify(result.data);
    if([c.bot,c.guest.token,c.guest.client,c.guest.delivery,c.admin?.token,c.leadKey,...Object.values(c.hmac),...Object.values(c.tokens)]
      .some(secret=>secret&&serialized.includes(secret)))return respond(res,502,{error:'upstream_response_redacted'});
    return respond(res,result.status,serialized);
   }
   let url;const headers={'Content-Type':'application/json','Accept':'application/json'};
   if(route){
    const path='/api/assistant/v1'+route[2];
    url=c.origin+path;
    Object.assign(headers,signedHeaders(c.hmac[scope],raw,route[2].startsWith('/lead/')?path:undefined));
   }
   else{if(!validTelegram(tg[1],payload,c.group))return respond(res,400,{error:'telegram_payload_blocked'});url='https://api.telegram.org/bot'+c.bot+'/'+tg[1];}
   const upstream=await upstreamFetch(url,{method:'POST',headers,body:raw,redirect:'manual',signal:AbortSignal.timeout(tg?5000:6500)});
   if(upstream.status>=300&&upstream.status<400)return respond(res,502,{error:'redirect_blocked'});
   if(!upstream.body)return respond(res,502,{error:'empty_upstream_response'});
   const reader=upstream.body.getReader(),out=[];let total=0;
   while(true){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>MAX_OUT){await reader.cancel();return respond(res,502,{error:'upstream_response_too_large'});}out.push(Buffer.from(value));}
   let body;try{body=JSON.parse(Buffer.concat(out).toString('utf8'));}catch{return respond(res,502,{error:'invalid_upstream_response'});}
   // Defensive check: upstream error must not echo any secret in the response.
   const serialized=JSON.stringify(body);if([...Object.values(c.tokens),...Object.values(c.hmac),c.bot,c.admin?.token,c.leadKey].some(k=>k&&serialized.includes(k)))return respond(res,502,{error:'upstream_response_redacted'});
   return respond(res,upstream.status,serialized);
  }catch{return respond(res,502,{error:'upstream_unavailable'});}finally{inflight--;}
 });
 server.once('close', () => receipts?.close());
 if (c.guest?.worker) {
  server.once('listening', () => {
   timer = setInterval(async () => {
    if (running) return;
    running = true;
    try {
     const result = await deliverGuest(c, guestApiClient);
     health.counts[result] = (health.counts[result] ?? 0) + 1;
    } catch {
     health.counts.site_error = (health.counts.site_error ?? 0) + 1;
    } finally {
     health.lastPoll = new Date().toISOString();
     running = false;
    }
   }, 1100);
   timer.unref();
  });
  server.once('close', () => clearInterval(timer));
 }
 return server;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
 if (process.env.RUBLEVKA_N8N_INGRESS_SOCKET !== undefined) {
  const { createWebhookGateway } = await import("./webhook-gateway.mjs");
  createWebhookGateway().listen(8081, "0.0.0.0");
 }
 createTransport().listen(8080, "0.0.0.0");
}
