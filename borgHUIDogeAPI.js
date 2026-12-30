'use strict';

/*
 * BorgHUI-side DOGE account cache.
 *
 * BorgHUI never holds Dogecoin keys.  It asks a borgDogeNodeCell to find or
 * create the ledger account bound to the local Borg MUID and caches the
 * returned deposit address/balance for the account panel.
 */

const DOGE_RE = /^\d+(?:\.\d{1,8})?$/;
const DEFAULT_REFRESH_MS = 30000;
const DEFAULT_RETRY_DELAYS_MS = [5000, 15000, 30000, 60000];

function normalizeDogeAmount(value) {
  if (value === null || value === undefined || value === '') return '0.00000000';
  let str;
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || value < 0) return null;
    str = value.toFixed(8);
  }
  else {
    str = String(value).trim();
  }
  if (!DOGE_RE.test(str)) return null;
  let [whole, fraction = ''] = str.split('.');
  whole = whole.replace(/^0+(?=\d)/, '');
  return (whole || '0') + '.' + (fraction + '00000000').slice(0, 8);
}

function addDogeStrings(a, b) {
  const pa = a.split('.');
  const pb = b.split('.');
  const scale = 100000000n;
  const units = BigInt(pa[0] || '0') * scale + BigInt((pa[1] || '').padEnd(8, '0')) +
                BigInt(pb[0] || '0') * scale + BigInt((pb[1] || '').padEnd(8, '0'));
  return unitsToDoge(units);
}

function unitsToDoge(units) {
  const padded = units.toString().padStart(9, '0');
  return padded.slice(0, -8) + '.' + padded.slice(-8);
}

class BorgHUIDogeAPI {
  constructor(net, options = {}) {
    this.net = net;
    this.refreshMs = options.refreshMs === undefined ? DEFAULT_REFRESH_MS : options.refreshMs;
    this.retryDelays = options.retryDelays || DEFAULT_RETRY_DELAYS_MS;
    this.requestTimeoutMs = options.requestTimeoutMs === undefined ? 8000 : options.requestTimeoutMs;
    this._state = this._emptyState(null, 'idle');
    this._muid = null;
    this._preferredNodeIp = null;
    this._refreshTimer = null;
    this._retryTimer = null;
    this._retryIndex = 0;
    this._stopped = true;
    this._inFlight = null;
    this._generation = 0;
  }

  _emptyState(muid, status) {
    return {
      status,
      borgMUID: muid || null,
      dogeNID: null,
      dogeAddress: null,
      nodeIp: null,
      balance: '0.00000000',
      available: '0.00000000',
      reserved: '0.00000000',
      updatedAt: 0,
      error: null
    };
  }

  getSummary() {
    return { ...this._state };
  }

  // Used by GJEX when it needs the current spendable DOGE balance.  Reuses an
  // in-flight request or a very recent snapshot, otherwise refreshes the DOGE
  // ledger account before returning the cached summary.
  async getFreshSummary(maxAgeMs = 1500) {
    if (this._stopped) return this.getSummary();
    if (this._inFlight && this._inFlight.generation === this._generation) {
      try { await this._inFlight.promise; } catch (_) {}
      return this.getSummary();
    }
    const age = Date.now() - (this._state.updatedAt || 0);
    if (this._state.status === 'ready' && age >= 0 && age < maxAgeMs) {
      return this.getSummary();
    }
    const generation = this._generation;
    this._clearTimers();
    if (this._state.dogeAddress) await this._runRefresh(generation);
    else await this._runBootstrap(generation);
    return this.getSummary();
  }

  _clearTimers() {
    if (this._refreshTimer) {
      clearTimeout(this._refreshTimer);
      this._refreshTimer = null;
    }
    if (this._retryTimer) {
      clearTimeout(this._retryTimer);
      this._retryTimer = null;
    }
  }

  stop() {
    this._stopped = true;
    this._clearTimers();
  }

  start(muid) {
    this._clearTimers();
    this._generation++;
    this._stopped = false;
    this._muid = muid || null;
    this._preferredNodeIp = null;
    this._retryIndex = 0;
    this._state = this._emptyState(this._muid, 'loading');
    this._state.updatedAt = Date.now();
    this._emitUpdate();
    return this._runBootstrap(this._generation);
  }

  async refreshNow() {
    if (this._stopped) return false;
    this._clearTimers();
    return this._state.dogeAddress
      ? await this._runRefresh(this._generation)
      : await this._runBootstrap(this._generation);
  }

  _emitUpdate() {
    try {
      if (this.net && typeof this.net.pushEvent === 'function') {
        this.net.pushEvent('borg-event', {
          req: 'dogeAccountUpdate',
          doge: this.getSummary()
        });
      }
    }
    catch (err) {
      console.error('BorgHUIDogeAPI._emitUpdate():: ', err.message || err);
    }
  }

  _applyAccount(json, host) {
    const account = json && json.account && typeof json.account === 'object' ? json.account : {};
    const dogeAddress = json.dogeAddress || account.dogeAddress || json.newDogeAddress;
    const dogeNID = json.dogeNID || json.dogeMUID || account.dogeNID;
    if (!dogeAddress || !dogeNID) throw new Error('DOGE node returned an incomplete account');

    const available = normalizeDogeAmount(
      json.available !== undefined ? json.available : account.available
    );
    const reserved = normalizeDogeAmount(
      json.reserved !== undefined ? json.reserved : account.reserved
    );
    if (available === null || reserved === null) throw new Error('DOGE node returned an invalid balance');
    let balance = normalizeDogeAmount(
      json.balance !== undefined ? json.balance : account.balance
    );
    if (balance === null) balance = addDogeStrings(available, reserved);

    this._state = {
      status: 'ready',
      borgMUID: account.borgMUID || this._state.borgMUID || this._muid,
      dogeNID,
      dogeAddress,
      nodeIp: account.nodeIp || json.dogeIP || host || this._state.nodeIp || null,
      balance,
      available,
      reserved,
      updatedAt: Date.now(),
      error: null
    };
  }

  async _requestWithFailover(req) {
    const PTree = this.net && this.net.PTree;
    if (!PTree || typeof PTree.dogeRequest !== 'function' || typeof PTree.dogeNodes !== 'function') {
      return { ok: false, error: 'DOGE node API is not available' };
    }

    const allNodes = PTree.dogeNodes() || [];
    const ordered = [];
    const add = (node) => {
      if (!node || typeof node.ip !== 'string') return;
      const port = Number(node.port) || 11404;
      if (!ordered.some((n) => n.ip === node.ip && n.port === port)) {
        ordered.push({ ip: node.ip, port });
      }
    };
    if (this._preferredNodeIp) add(allNodes.find((n) => n.ip === this._preferredNodeIp));
    if (this._state.nodeIp) add(allNodes.find((n) => n.ip === this._state.nodeIp));
    allNodes.forEach(add);

    if (!ordered.length) return { ok: false, error: 'No borgDogeNodeCell nodes are registered' };

    let lastError = 'DOGE node unavailable';
    for (const node of ordered) {
      let reply;
      try {
        reply = await PTree.dogeRequest(node.ip, node.port, req, this.requestTimeoutMs);
      }
      catch (err) {
        lastError = err.message || String(err);
        continue;
      }
      if (reply && reply.error === false && Number(reply.status) === 200 &&
          reply.json && reply.json.result === true) {
        this._preferredNodeIp = node.ip;
        return { ok: true, json: reply.json, host: node.ip };
      }
      lastError = (reply && reply.json && reply.json.error) ||
                  (reply && reply.error) ||
                  (reply && reply.status ? `HTTP ${reply.status}` : 'DOGE node unavailable');
    }
    return { ok: false, error: String(lastError) };
  }

  _markOffline(error) {
    this._state = {
      ...this._state,
      status: 'offline',
      error: String(error || 'DOGE node unavailable'),
      updatedAt: Date.now()
    };
    this._emitUpdate();
    this._scheduleRetry();
  }

  async _runBootstrap(generation = this._generation) {
    if (this._stopped || generation !== this._generation) return false;
    if (this._inFlight && this._inFlight.generation === generation) {
      return await this._inFlight.promise;
    }
    const promise = (async () => {
      let res;
      try { res = await this._requestWithFailover('getNewDogeAddress'); }
      catch (err) { res = { ok: false, error: err.message || String(err) }; }
      if (this._stopped || generation !== this._generation) return false;
      if (res.ok) {
        try {
          this._applyAccount(res.json, res.host);
        }
        catch (err) {
          this._markOffline(err.message);
          return false;
        }
        this._retryIndex = 0;
        this._emitUpdate();
        this._scheduleRefresh();
        return true;
      }
      this._markOffline(res.error);
      return false;
    })();
    this._inFlight = { generation, promise };
    try { return await promise; }
    finally {
      if (this._inFlight && this._inFlight.promise === promise) this._inFlight = null;
    }
  }

  async _runRefresh(generation = this._generation) {
    if (this._stopped || generation !== this._generation) return false;
    if (!this._state.dogeAddress) return await this._runBootstrap(generation);
    if (this._inFlight && this._inFlight.generation === generation) {
      return await this._inFlight.promise;
    }
    const promise = (async () => {
      let res;
      try { res = await this._requestWithFailover('getDogeAccount'); }
      catch (err) { res = { ok: false, error: err.message || String(err) }; }
      if (this._stopped || generation !== this._generation) return false;
      if (res.ok) {
        try {
          this._applyAccount(res.json, res.host);
        }
        catch (err) {
          this._markOffline(err.message);
          return false;
        }
        this._retryIndex = 0;
        this._emitUpdate();
        this._scheduleRefresh();
        return true;
      }
      this._markOffline(res.error);
      return false;
    })();
    this._inFlight = { generation, promise };
    try { return await promise; }
    finally {
      if (this._inFlight && this._inFlight.promise === promise) this._inFlight = null;
    }
  }

  _scheduleRefresh() {
    if (this._stopped) return;
    if (this._refreshTimer) clearTimeout(this._refreshTimer);
    this._refreshTimer = setTimeout(() => {
      this._refreshTimer = null;
      if (!this._stopped) {
        this._runRefresh(this._generation).catch((err) => console.error('BorgHUIDogeAPI refresh:: ', err.message || err));
      }
    }, this.refreshMs);
    if (this._refreshTimer.unref) this._refreshTimer.unref();
  }

  _scheduleRetry() {
    if (this._stopped) return;
    if (this._retryTimer) clearTimeout(this._retryTimer);
    const delays = this.retryDelays && this.retryDelays.length ? this.retryDelays : DEFAULT_RETRY_DELAYS_MS;
    const delay = delays[Math.min(this._retryIndex, delays.length - 1)];
    this._retryIndex++;
    this._retryTimer = setTimeout(() => {
      this._retryTimer = null;
      if (this._stopped) return;
      const generation = this._generation;
      const retry = this._state && this._state.dogeAddress
        ? this._runRefresh(generation) : this._runBootstrap(generation);
      retry.catch((err) => console.error('BorgHUIDogeAPI retry:: ', err.message || err));
    }, delay);
    if (this._retryTimer.unref) this._retryTimer.unref();
  }
}

module.exports = {
  BorgHUIDogeAPI,
  normalizeDogeAmount,
  addDogeStrings
};
