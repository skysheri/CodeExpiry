'use strict';

const DAY = 86400000;
const DEFAULT_POLICY = Object.freeze({ warningDays: 7, maxRenewals: 2, renewalDays: 14 });
const EXTENSIONS = Object.freeze(['js','jsx','mjs','cjs','ts','tsx','py','rb','sh','bash','zsh','ps1','go','rs','java','kt','kts','cs','c','h','cpp','hpp','swift','php','lua','sql','yaml','yml','toml','r','dart','scala','vue','svelte','html','xml','css','scss','less']);
const EXCLUDED_DIRS = Object.freeze(['.git','node_modules','vendor','dist','build','out','coverage','.venv','venv','target','__pycache__']);
const MAX_BYTES = 1024 * 1024;

function dayNumber(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const ms = Date.parse(value + 'T00:00:00.000Z');
  if (!Number.isFinite(ms) || new Date(ms).toISOString().slice(0,10) !== value) return null;
  return ms / DAY;
}
function dateString(day) { return new Date(day * DAY).toISOString().slice(0,10); }
function todayUTC(now = new Date()) { return Math.floor(now.getTime() / DAY); }
function policyFrom(input = {}) {
  const result = {};
  for (const [key, def] of Object.entries(DEFAULT_POLICY)) {
    const value = input[key] ?? def;
    const min = key === 'renewalDays' ? 1 : 0;
    if (!Number.isSafeInteger(value) || value < min || value > 3650) {
      throw new Error(key + ' must be an integer from ' + min + ' to 3650');
    }
    result[key] = value;
  }
  return result;
}
function supportedFile(path) {
  const name = path.split(/[\\/]/).pop();
  const ext = name.includes('.') ? name.split('.').pop().toLowerCase() : '';
  return EXTENSIONS.includes(ext);
}
function excludedPath(relative) {
  return relative.split(/[\\/]/).slice(0,-1).some(part => EXCLUDED_DIRS.includes(part));
}
// Explicit standalone comment lines only. This is a lightweight, language-agnostic
// convention, not an AST parser. Offsets are UTF-16 code units (VS Code convention).
const PREFIX = /^\s*(?:\/\/|#|--|\/\*+|\*|<!--)\s*@expires\b/;
function scanText(text, policy = DEFAULT_POLICY, today = todayUTC()) {
  const p = policyFrom(policy);
  const entries = [];
  text.split(/\r?\n/).forEach((line, index) => {
    const start = PREFIX.exec(line);
    if (!start) return;
    const tag = line.indexOf('@expires', start.index);
    const raw = line.slice(start[0].length);
    const content = raw.replace(/\s*(?:\*\/|-->)\s*$/, '').trim();
    const match = /^(\d{4}-\d{2}-\d{2})(?:\s+owner=([\w.-]+))?(?:\s+renewals=(\d+))?\s*:\s*(\S.*)$/.exec(content);
    const base = { line: index, column: tag, endColumn: line.length, original: line };
    if (!match || dayNumber(match[1]) === null || (match[3] && !Number.isSafeInteger(Number(match[3])))) {
      entries.push({...base, status:'invalid', reason:'Use @expires YYYY-MM-DD [owner=name] [renewals=N]: reason (valid calendar date).'});
      return;
    }
    const [,date,owner,count,reason] = match;
    const renewals = Number(count ?? 0);
    const daysLeft = dayNumber(date) - today;
    const overLimit = renewals > p.maxRenewals;
    const status = overLimit ? 'over-limit' : daysLeft < 0 ? 'expired' : daysLeft <= p.warningDays ? 'due-soon' : 'active';
    entries.push({...base, date, owner:owner ?? null, renewals, reason, daysLeft, status});
  });
  return entries;
}
function renewLine(entry, policy = DEFAULT_POLICY, today = todayUTC()) {
  const p = policyFrom(policy);
  if (!entry.date || entry.renewals >= p.maxRenewals) return null;
  const next = dateString(Math.max(today,dayNumber(entry.date)) + p.renewalDays);
  if (dayNumber(next) === null) return null;
  const prefix = entry.original.slice(0,entry.column);
  const ending = /\s*(?:\*\/|-->)\s*$/.exec(entry.original)?.[0] ?? '';
  return prefix + '@expires ' + next + (entry.owner ? ' owner=' + entry.owner : '') +
    ' renewals=' + (entry.renewals + 1) + ': ' + entry.reason + ending;
}
function blocking(entry) { return ['expired','invalid','over-limit'].includes(entry.status); }
function statusMessage(e) {
  if(e.status === 'invalid') return e.reason;
  if(e.status === 'over-limit') return 'Renewal limit exceeded (' + e.renewals + ' renewals). ' + e.reason;
  const time = e.daysLeft < 0 ? 'Expired ' + (-e.daysLeft) + ' day(s) ago' : e.daysLeft === 0 ? 'Expires today' : 'Expires in ' + e.daysLeft + ' day(s)';
  return time + ' · ' + e.renewals + ' renewal(s)' + (e.owner ? ' · @' + e.owner : '') + ' — ' + e.reason;
}
module.exports = { DEFAULT_POLICY, EXTENSIONS, EXCLUDED_DIRS, MAX_BYTES, dayNumber, todayUTC, dateString, policyFrom, supportedFile, excludedPath, scanText, renewLine, blocking, statusMessage };
