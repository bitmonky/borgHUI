'use strict';

const crypto = require('crypto');

/*
 * Server-side GJEX adapter.
 *
 * The browser speaks the existing gjexQryBook/gjexPlaceBuy/gjexQryBalances
 * actions.  This class validates those requests, injects the local wallet
 * identity and translates them to the btraderOrganCell receptor API.
 */

const SCALE = 1000000000n;
const DECIMAL_RE = /^\d+(?:\.\d{1,9})?$/;
const PAIR_RE = /^[A-Za-z0-9._-]{1,45}$/;
const DEFAULT_BASE = 'SHELLS';
const DEFAULT_QUOTE = 'DOGE';

function parseUnits(value, label = 'value') {
  let str;
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || value < 0) throw new Error(`${label} must be a non-negative number`);
    str = value.toFixed(9);
  }
  else {
    str = value === null || value === undefined ? '' : String(value).trim();
  }
  if (!DECIMAL_RE.test(str)) {
    throw new Error(`${label} must be a non-negative number with up to 9 decimal places`);
  }
  let [whole, fraction = ''] = str.split('.');
  whole = whole.replace(/^0+(?=\d)/, '');
  if (whole.length > 20) throw new Error(`${label} is too large`);
  return BigInt(whole) * SCALE + BigInt((fraction + '000000000').slice(0, 9));
}

function unitsToString(units) {
  if (typeof units !== 'bigint') units = parseUnits(units);
  const negative = units < 0n;
  const abs = negative ? -units : units;
  const padded = abs.toString().padStart(10, '0');
  const whole = padded.slice(0, -9);
  const fraction = padded.slice(-9);
  return `${negative ? '-' : ''}${whole}.${fraction}`;
}

function mulUnits(a, b) {
  const product = a * b;
  const quotient = product / SCALE;
  const remainder = product % SCALE;
  return remainder * 2n >= SCALE ? quotient + 1n : quotient;
}

function divUnits(a, b) {
  if (b === 0n) throw new Error('Division by zero');
  return (a * SCALE) / b;
}

function positiveUnits(value, label) {
  const units = parseUnits(value, label);
  if (units <= 0n) throw new Error(`${label} must be greater than zero`);
  return units;
}

function calculateStats(trades = [], now = Date.now()) {
  const chronological = [...trades].reverse();
  const parse = (value) => {
    try { return parseUnits(value); } catch { return 0n; }
  };
  const fmtVol = (rows, quote) => {
    let units = 0n;
    for (const row of rows) {
      const amount = parse(row.amount);
      units += quote ? mulUnits(amount, parse(row.price)) : amount;
    }
    return unitsToString(units);
  };
  const pct = (from, to) => {
    if (from <= 0n || to <= 0n) return '0%';
    const change = (Number(to - from) / Number(from)) * 100;
    return (change > 0 ? '+' : '') + change.toFixed(2) + '%';
  };
  const dayAgo = now - 24 * 60 * 60 * 1000;
  const monthAgo = now - 30 * 24 * 60 * 60 * 1000;
  const in24 = chronological.filter(t => t.ts && Number(t.ts) >= dayAgo);
  const in30 = chronological.filter(t => t.ts && Number(t.ts) >= monthAgo);
  const last = chronological.length ? parse(chronological[chronological.length - 1].price) : 0n;
  return {
    change24: pct(in24.length ? parse(in24[0].price) : 0n, last),
    change30: pct(in30.length ? parse(in30[0].price) : 0n, last),
    vol24Base: fmtVol(in24, false),
    vol24Quote: fmtVol(in24, true),
    vol30Base: fmtVol(in30, false),
    vol30Quote: fmtVol(in30, true)
  };
}

class BorgHUIGjexAPI {
  constructor(net) {
    this.net = net;
  }

  _send(res, payload) {
    if (res && !res.writableEnded) res.end(JSON.stringify(payload));
  }

  _fail(res, action, error) {
    this._send(res, { action, result: false, error });
  }

  _pair(parms = {}) {
    const base = parms.base === undefined || parms.base === null || parms.base === ''
      ? DEFAULT_BASE : String(parms.base).trim();
    const quote = parms.quote === undefined || parms.quote === null || parms.quote === ''
      ? DEFAULT_QUOTE : String(parms.quote).trim();
    if (!PAIR_RE.test(base)) throw new Error('Invalid base token');
    if (!PAIR_RE.test(quote)) throw new Error('Invalid quote currency');
    return { base, quote };
  }

  async _shellBalance() {
    try {
      const result = await this.net.PTree.peerPaysGetMyBalance(this.net.wallet.ownMUID);
      // Match the peerPays contract used by the BorgIOS cells: only trust a
      // clean transport response whose userBalance query succeeded. Any
      // error/timeout/negative result fails closed to zero.
      if (!result || result.error !== false || Number(result.status) !== 200 ||
          !result.json || result.json.result !== true) {
        return '0.000000000';
      }
      const balance = result.json.balance;
      const value = balance && typeof balance === 'object' ? balance.balance : balance;
      if (value === undefined || value === null) return '0.000000000';
      return unitsToString(parseUnits(value, 'SHELLS balance'));
    }
    catch (err) {
      console.error('BorgHUIGjexAPI._shellBalance():: ', err.message || err);
      return '0.000000000';
    }
  }

  async _dogeSummary() {
    const api = this.net && this.net.DogeAPI;
    if (!api) {
      return { status: 'unavailable', available: '0.00000000', balance: '0.00000000', dogeAddress: null, updatedAt: 0 };
    }
    try {
      if (typeof api.getFreshSummary === 'function') return await api.getFreshSummary();
      if (typeof api.getSummary === 'function') return api.getSummary();
    }
    catch (err) {
      console.error('BorgHUIGjexAPI._dogeSummary():: ', err.message || err);
    }
    return { status: 'offline', available: '0.00000000', balance: '0.00000000', dogeAddress: null, updatedAt: 0 };
  }

  async getBalances(base = DEFAULT_BASE, quote = DEFAULT_QUOTE) {
    const baseCode = String(base).toUpperCase();
    const quoteCode = String(quote).toUpperCase();
    let cachedShell = null;
    const shell = async () => {
      if (cachedShell === null) cachedShell = await this._shellBalance();
      return cachedShell;
    };

    const usesDoge = baseCode === 'DOGE' || quoteCode === 'DOGE';
    const doge = usesDoge ? await this._dogeSummary() : null;
    let dogeSpendable = '0.000000000';
    if (doge) {
      try {
        const dogeSource = doge.available !== undefined && doge.available !== null
          ? doge.available : (doge.balance || '0');
        dogeSpendable = unitsToString(parseUnits(dogeSource, 'DOGE balance'));
      }
      catch (err) {
        console.error('BorgHUIGjexAPI.getBalances(DOGE):: ', err.message || err);
      }
    }

    const resolve = async (code) => {
      if (code === 'SHELLS') return await shell();
      if (code === 'DOGE') return dogeSpendable;
      return '0.000000000';
    };
    const [baseBalance, quoteBalance] = await Promise.all([resolve(baseCode), resolve(quoteCode)]);
    return {
      baseBalance : baseBalance,
      quoteBalance: quoteBalance,
      dogeStatus  : doge ? (doge.status || 'unknown') : 'not_used',
      dogeAddress : doge ? (doge.dogeAddress || null) : null
    };
  }

  _cellResult(reply) {
    if (!reply || reply.error === true || reply.status !== 200 || !reply.json) {
      const detail = reply && (reply.error || reply.raw);
      throw new Error(typeof detail === 'string' && detail ? detail : 'BTrader cell did not respond');
    }
    if (reply.json.ok !== true) {
      throw new Error(reply.json.error || 'BTrader request failed');
    }
    return reply.json;
  }

  async _call(method, ...args) {
    if (!this.net.PTree || typeof this.net.PTree[method] !== 'function') {
      throw new Error(`PTree.${method} is not available`);
    }
    return this._cellResult(await this.net.PTree[method](...args));
  }

  async handleRequest(j, res) {
    const action = j && j.req;
    const p = (j && j.parms) || {};
    try {
      const { base, quote } = this._pair(p);
      const ownMUID = this.net.wallet.ownMUID;

      switch (action) {
        case 'gjexQryBook': {
          const [r, tradeResult] = await Promise.all([
            this._call('btraderQryOrders', base, quote),
            this._call('btraderQryTrades', base, quote, 200)
          ]);
          const stats = calculateStats(tradeResult.trades || []);
          return this._send(res, {
            action,
            result    : true,
            buys      : (r.buyOrders || []).map(o => ({ price: o.price, amt: o.remaining })),
            sells     : (r.sellOrders || []).map(o => ({ price: o.price, amt: o.remaining })),
            lastPrice : r.lastPrice || '0.000000000',
            buyDepth  : r.buyDepth || '0.000000000',
            ...stats
          });
        }

        case 'gjexQryTrades': {
          const max = Math.max(1, Math.min(200, Number(p.max) || 50));
          const r = await this._call('btraderQryTrades', base, quote, max);
          return this._send(res, {
            action,
            result: true,
            trades: (r.trades || []).map(t => ({
              id    : t.id,
              type  : 'Fill',
              price : t.price,
              amt   : t.amount,
              total : t.total,
              ts    : t.ts
            }))
          });
        }

        case 'gjexQryMyOrders': {
          const r = await this._call('btraderQryMyOrders', base, quote, ownMUID);
          const map = (orders) => (orders || []).map(o => ({
            id    : o.id,
            price : o.price,
            amt   : o.remaining,
            filled: o.filled
          }));
          return this._send(res, {
            action,
            result: true,
            buys  : map(r.buyOrders),
            sells : map(r.sellOrders)
          });
        }

        case 'gjexQryBalances': {
          const balances = await this.getBalances(base, quote);
          return this._send(res, {
            action,
            result: true,
            baseBalance : balances.baseBalance,
            quoteBalance: balances.quoteBalance,
            dogeStatus  : balances.dogeStatus,
            dogeAddress : balances.dogeAddress
          });
        }

        case 'gjexEscrowInfo': {
          const info = await this._call('btraderEscrowInfo', { base, quote });
          return this._send(res, {
            action,
            result: true,
            address: info.address,
            custodians: info.custodians,
            token: info.token
          });
        }

        case 'gjexPlaceBuy': {
          const priceUnits = positiveUnits(p.maxPrice, 'maxPrice');
          let baseUnits;
          if (p.baseQty !== undefined) {
            baseUnits = positiveUnits(p.baseQty, 'baseQty');
          }
          else if (p.quoteAmt !== undefined) {
            // Backwards compatibility with the first GJEX UI version.
            baseUnits = divUnits(positiveUnits(p.quoteAmt, 'quoteAmt'), priceUnits);
          }
          else {
            throw new Error('baseQty is required');
          }
          if (baseUnits <= 0n) throw new Error('baseQty is too small for this price');

          const totalUnits = mulUnits(priceUnits, baseUnits);
          const balances = await this.getBalances(base, quote);
          if (String(quote).toUpperCase() === 'DOGE' && balances.dogeStatus !== 'ready') {
            return this._fail(res, action, 'DOGE balance is unavailable for trading (DOGE node offline)');
          }
          if (totalUnits > parseUnits(balances.quoteBalance, 'quote balance')) {
            return this._fail(res, action, `Not enough ${quote} to cover this buy order`);
          }

          const r = await this._call('btraderPlaceBuy', {
            userId   : ownMUID,
            token    : base,
            currency : quote,
            maxPrice : unitsToString(priceUnits),
            baseQty  : unitsToString(baseUnits)
          });
          return this._send(res, { action, result: true, orderId: r.orderId });
        }

        case 'gjexPlaceSell': {
          const priceUnits = positiveUnits(p.minPrice, 'minPrice');
          const baseUnits = positiveUnits(p.baseQty, 'baseQty');
          const balances = await this.getBalances(base, quote);
          if (String(base).toUpperCase() === 'DOGE' && balances.dogeStatus !== 'ready') {
            return this._fail(res, action, 'DOGE balance is unavailable for trading (DOGE node offline)');
          }
          if (baseUnits > parseUnits(balances.baseBalance, 'base balance')) {
            return this._fail(res, action, `Not enough ${base} to cover this sell order`);
          }

          // The seller's SHELLS are held by the BTrader escrow wallet.  The
          // user's local HUI wallet signs the deposit payment; BTrader
          // verifies it, relays it to peerPays, and only then lists the sell.
          const escrow = await this._call('btraderEscrowInfo', { base, quote });
          if (!escrow.address) throw new Error('BTrader escrow deposit address is not available');
          const unixTime = Date.now();
          const payment = {
            pacID: 1,
            to: escrow.address,
            from: ownMUID,
            amount: unitsToString(baseUnits),
            unixTime: unixTime,
            date: new Date(unixTime).toISOString().replace('T', ' ').replace('Z', '')
          };
          const paymentText = JSON.stringify(payment);
          const deposit = {
            from: ownMUID,
            payment: payment,
            auth: {
              tx: crypto.createHash('sha256').update(paymentText).digest('hex'),
              signature: this.net.wallet.signToken(paymentText),
              pubKey: this.net.wallet.publicKey
            },
            status: 0,
            nCopies: 3
          };

          const r = await this._call('btraderPlaceSell', {
            userId   : ownMUID,
            token    : base,
            currency : quote,
            minPrice : unitsToString(priceUnits),
            baseQty  : unitsToString(baseUnits),
            deposit  : deposit
          });
          return this._send(res, { action, result: true, orderId: r.orderId });
        }

        case 'gjexCancelOrder': {
          const orderId = typeof p.orderId === 'string' ? p.orderId.trim() : '';
          if (!orderId) throw new Error('orderId is required');
          const data = { userId: ownMUID, orderId, token: base, currency: quote };
          if (p.side === 'buy' || p.side === 'sell') data.side = p.side;
          const r = await this._call('btraderCancelOrder', data);
          return this._send(res, {
            action,
            result : true,
            orderId: r.orderId || orderId,
            side   : r.side
          });
        }

        default:
          return this._fail(res, action, `Unknown GJEX request: ${action}`);
      }
    }
    catch (err) {
      console.error('BorgHUIGjexAPI.handleRequest():: ',j, err.stack || err.message || err);
      return this._fail(res, action, err.message || 'GJEX request failed');
    }
  }
}

module.exports = {
  BorgHUIGjexAPI,
  parseUnits,
  unitsToString,
  mulUnits,
  divUnits,
  calculateStats
};
