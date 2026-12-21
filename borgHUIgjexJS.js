// -------------------------------------------------------
// BorgIOS GJEX Trade Sys - client side
// Injected by doRenderGjex() in borgHUIconduit.js
// Renders the DOGE/SHELLS (or any base/quote) trading page
// into the #serviceMenu div.
//
// Injected before serving: ownMUID, pairBase, pairQuote,
//   baseBalance, quoteBalance, mockDoge, queryString, fiatPerQuote
// -------------------------------------------------------

// -------------------------------------------------------
// Local state (mirrors the mail module's module-level vars)
// -------------------------------------------------------
var gjexBuys        = [];      // [{price, amt, sum}]
var gjexSells       = [];      // [{price, amt, sum}]
var gjexTrades      = [];      // [{type, price, amt, total, ts}]
var gjexLastPrice   = "0.000000000";
var gjexChange24    = "0%";
var gjexChange30    = "0%";
var gjexVol24Base   = "0";
var gjexVol24Quote  = "0";
var gjexVol30Base   = "0";
var gjexVol30Quote  = "0";
var gjexBuyDepth    = "0";
var gjexMyBuys      = [];      // open orders for me
var gjexMySells     = [];      // open orders for me
var gjexFillsHist   = [];      // recent trades

// -------------------------------------------------------
// Small utilities
// -------------------------------------------------------
function gjexNoEnter() {
  return !(window.event && window.event.keyCode == 13);
}

function gjexEscape(str) {
  if (str === null || str === undefined) return "";
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

var GJEX_SCALE = 1000000000n;
var GJEX_DEC_RE = /^\d+(?:\.\d{1,9})?$/;

// Exact fixed-point input helpers.  Returns null for malformed/negative text.
function gjexUnits(value) {
  var s = String(value === null || value === undefined ? '' : value).trim();
  if (!GJEX_DEC_RE.test(s)) return null;
  var parts = s.split('.');
  var whole = parts[0].replace(/^0+(?=\d)/, '');
  if (whole.length > 20) return null;
  var frac = ((parts[1] || '') + '000000000').slice(0, 9);
  return BigInt(whole || '0') * GJEX_SCALE + BigInt(frac);
}
function gjexUnitsText(units) {
  var padded = units.toString().padStart(10, '0');
  return padded.slice(0, -9) + '.' + padded.slice(-9);
}
function gjexUnitsShort(units) {
  var s = gjexUnitsText(units);
  if (s.indexOf('.') !== -1) s = s.replace(/0+$/, '').replace(/\.$/, '');
  return s || '0';
}
function gjexMulUnits(a, b) {
  var p = a * b;
  var q = p / GJEX_SCALE;
  var r = p % GJEX_SCALE;
  return r * 2n >= GJEX_SCALE ? q + 1n : q;
}
function gjexDivUnits(a, b) {
  if (b === 0n) return 0n;
  return (a * GJEX_SCALE) / b;
}

// Deterministic 9-decimal fixed point, matching the matching engine's
// 1e9 scaling in btraderOrganObj.js. All display strings come out of
// the engine already in this form; format only for cosmetics.
function gjexFmt(n, places) {
  places = (places === undefined) ? 9 : places;
  var v = Number(n);
  if (!isFinite(v)) return "0";
  return v.toFixed(places);
}

// Trim trailing zeros for a cleaner display, but never drop below
// the configured significant digits.
function gjexFmtShort(n, places) {
  places = (places === undefined) ? 9 : places;
  var s = gjexFmt(n, places);
  if (s.indexOf('.') !== -1) {
    s = s.replace(/0+$/, '').replace(/\.$/, '');
  }
  return s === '' ? '0' : s;
}

// Header totals are display-only, so round them to 4 decimals.  Parse and
// round through the exact fixed-point helpers so large volumes keep every
// integer digit.  Unparseable values fall back to their original text.
function gjexFmt4(value) {
  var units = gjexUnits(value);
  if (units === null) return String(value === null || value === undefined ? '' : value);
  var step = 100000n; // 10^(9-4)
  var rounded = ((units + step / 2n) / step) * step;
  return gjexUnitsText(rounded).slice(0, -5);
}

function gjexFmtTime(ts) {
  if (!ts) return '';
  var d = new Date(Number(ts));
  if (isNaN(d.getTime())) return '';
  var mm = d.getMinutes(); if (mm < 10) mm = '0' + mm;
  var hh = d.getHours();   if (hh < 10) hh = '0' + hh;
  var day = d.getDate();
  var mon = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][d.getMonth()];
  return hh + ':' + mm + ' ' + day + ' ' + mon;
}

function gjexFiat(price, qty) {
  if (!fiatPerQuote) return '';
  var v = Number(price) * Number(qty) * Number(fiatPerQuote);
  if (!isFinite(v) || v === 0) return '';
  return "$" + v.toFixed(2);
}

function gjexShow(spotId) {
  var el = document.getElementById(spotId);
  if (el) el.style.display = 'block';
}

function gjexHide(spotId) {
  var el = document.getElementById(spotId);
  if (el) el.style.display = 'none';
}

// -------------------------------------------------------
// Re-render / refresh helpers
// -------------------------------------------------------
function gjexUpdateResByUrl(url, res, callbck) {
  sendRequest({
    req: 'sendBorgGjexSys',
    parms: { mode: MODE, base: pairBase, quote: pairQuote },
    callbck: callbck || null
  });
}

function refreshGjexPage() {
  gjexUpdateResByUrl('/whzon/bitMiner/sendBorgGjex.php', 'serviceMenu');
}

function refreshOrderBook() {
  sendRequest({ req: 'gjexQryBook', parms: { base: pairBase, quote: pairQuote } });
}

function refreshTrades() {
  sendRequest({ req: 'gjexQryTrades', parms: { base: pairBase, quote: pairQuote, max: 50 } });
}

function refreshMyOrders() {
  sendRequest({ req: 'gjexQryMyOrders', parms: { base: pairBase, quote: pairQuote } });
}

function refreshBalances() {
  sendRequest({ req: 'gjexQryBalances', parms: { base: pairBase, quote: pairQuote } });
}

function refreshEverything() {
  refreshOrderBook();
  refreshTrades();
  refreshMyOrders();
  refreshBalances();
}

// -------------------------------------------------------
// Pair header
// -------------------------------------------------------
function renderPairHeader() {
  var spot = document.getElementById('gjexPairHeader');
  if (!spot) return;

  var h = "<div class='gjexPairHeaderRow'>";
  h += "<span class='gjexPairTitle'>" + gjexEscape(pairBase) + " / " + gjexEscape(pairQuote) + "</span>";
  h += "<span class='gjexPairSub'>trading, exchange</span>";
  h += "</div>";

  h += "<div class='gjexPairStats'>";
  h += "<div class='gjexStat'><label>Last Price</label><span>" + gjexEscape(gjexFmt4(gjexLastPrice)) + " " + gjexEscape(pairQuote) + "</span></div>";
  h += "<div class='gjexStat'><label>24h / 30d Change</label><span>" + gjexEscape(gjexChange24) + " / " + gjexEscape(gjexChange30) + "</span></div>";
  h += "<div class='gjexStat'><label>24h Volume</label><span>" + gjexEscape(gjexFmt4(gjexVol24Base)) + " " + gjexEscape(pairBase) + " / " + gjexEscape(gjexFmt4(gjexVol24Quote)) + " " + gjexEscape(pairQuote) + "</span></div>";
  h += "<div class='gjexStat'><label>30d Volume</label><span>" + gjexEscape(gjexFmt4(gjexVol30Base)) + " " + gjexEscape(pairBase) + " / " + gjexEscape(gjexFmt4(gjexVol30Quote)) + " " + gjexEscape(pairQuote) + "</span></div>";
  h += "<div class='gjexStat'><label>Buy Depth</label><span>" + gjexEscape(gjexFmt4(gjexBuyDepth)) + " " + gjexEscape(pairQuote) + "</span></div>";
  h += "</div>";

  spot.innerHTML = h;
}

// -------------------------------------------------------
// Order entry (Buy + Sell)
// -------------------------------------------------------
// -------------------------------------------------------
// Order entry (Buy + Sell) — mirrors the MINTME two-card
// layout: header, "Your" balance line, Price w/ fiat hint,
// Amount, percentage slider, Total Price, submit button.
// -------------------------------------------------------
function renderOrderEntry() {
  var spot = document.getElementById('gjexOrderEntry');
  if (!spot) return;

  // ---- BUY CARD ----
  var h  = "<div class='gjexCard gjexBuyCard'>";
  h +=   "<div class='gjexCardHeader'>Buy <span>Order</span></div>";
  h +=   "<div class='gjexCardBody'>";

  h +=     "<div class='gjexYourLine'>";
  h +=       "Your <span class='gjexCoinTag'>" + gjexEscape(pairQuote) + ":</span>";
  h +=       " <span class='gjexBalanceVal' id='gjexBuyBalance'>" + gjexEscape(quoteBalance) + "</span>";
  if (mockDoge && pairQuote === 'DOGE') h += " <span title='Test balance'> (mock)</span>";
  h +=     "</div>";

  h +=     "<label class='gjexFieldLabel' for='gjexBuyPrice'>Price:</label>";
  h +=     "<div class='gjexInputWrap'>";
  h +=       "<input type='text' id='gjexBuyPrice' autocomplete='off' placeholder='0' oninput='gjexOnBuyInput();'>";
  h +=       "<span class='gjexFiatHint' id='gjexBuyPriceFiat'></span>";
  h +=       "<span class='gjexCoinIcon'>" + gjexEscape(pairQuote) + "</span>";
  h +=     "</div>";

  h +=     "<label class='gjexFieldLabel' for='gjexBuyAmt'>Amount:</label>";
  h +=     "<div class='gjexInputWrap'>";
  h +=       "<input type='text' id='gjexBuyAmt' autocomplete='off' placeholder='0' oninput='gjexOnBuyInput();'>";
  h +=       "<span class='gjexCoinIcon'>" + gjexEscape(pairBase) + "</span>";
  h +=     "</div>";

  h +=     gjexSliderHTML('gjexBuySlider', 'gjexBuyPct');

  h +=     "<label class='gjexFieldLabel' for='gjexBuyTotal'>Total Price:</label>";
  h +=     "<div class='gjexInputWrap'>";
  h +=       "<input type='text' id='gjexBuyTotal' readonly placeholder='0'>";
  h +=       "<span class='gjexFiatHint' id='gjexBuyTotalFiat'></span>";
  h +=       "<span class='gjexCoinIcon'>" + gjexEscape(pairQuote) + "</span>";
  h +=     "</div>";

  h +=     "<input type='button' class='gjexSubmitBut' id='gjexBuyBut' value=' Create Buy Order ' onclick='gjexPlaceBuy();'>";
  h +=   "</div>";
  h += "</div>";

  // ---- SELL CARD ----
  h += "<div class='gjexCard gjexSellCard'>";
  h +=   "<div class='gjexCardHeader'>Sell <span>Order</span></div>";
  h +=   "<div class='gjexCardBody'>";

  h +=     "<div class='gjexYourLine'>";
  h +=       "Your <span class='gjexCoinTag'>" + gjexEscape(pairBase) + ":</span>";
  h +=       " <span class='gjexBalanceVal' id='gjexSellBalance'>" + gjexEscape(baseBalance) + "</span>";
  if (mockDoge && pairBase === 'DOGE') h += " <span title='Test balance'> (mock)</span>";
  h +=     "</div>";

  h +=     "<label class='gjexFieldLabel' for='gjexSellPrice'>Price:</label>";
  h +=     "<div class='gjexInputWrap'>";
  h +=       "<input type='text' id='gjexSellPrice' autocomplete='off' placeholder='0' oninput='gjexOnSellInput();'>";
  h +=       "<span class='gjexFiatHint' id='gjexSellPriceFiat'></span>";
  h +=       "<span class='gjexCoinIcon'>" + gjexEscape(pairQuote) + "</span>";
  h +=     "</div>";

  h +=     "<label class='gjexFieldLabel' for='gjexSellAmt'>Amount:</label>";
  h +=     "<div class='gjexInputWrap'>";
  h +=       "<input type='text' id='gjexSellAmt' autocomplete='off' placeholder='0' oninput='gjexOnSellInput();'>";
  h +=       "<span class='gjexCoinIcon'>" + gjexEscape(pairBase) + "</span>";
  h +=     "</div>";

  h +=     gjexSliderHTML('gjexSellSlider', 'gjexSellPct');

  h +=     "<label class='gjexFieldLabel' for='gjexSellTotal'>Total Price:</label>";
  h +=     "<div class='gjexInputWrap'>";
  h +=       "<input type='text' id='gjexSellTotal' readonly placeholder='0'>";
  h +=       "<span class='gjexFiatHint' id='gjexSellTotalFiat'></span>";
  h +=       "<span class='gjexCoinIcon'>" + gjexEscape(pairQuote) + "</span>";
  h +=     "</div>";

  h +=     "<input type='button' class='gjexSubmitBut' id='gjexSellBut' value=' Create Sell Order ' onclick='gjexPlaceSell();'>";
  h +=   "</div>";
  h += "</div>";

  spot.innerHTML = h;
}

// -------------------------------------------------------
// Percentage slider (0/25/50/75/100). Kept framework-free:
// a range input plus 5 tick labels. Clicking a tick drives
// the range input and re-computes the amount.
// -------------------------------------------------------
function gjexSliderHTML(sliderId, pctId) {
  var h = "<div class='gjexSliderWrap'>";
  h +=   "<input type='range' class='gjexSlider' id='" + sliderId + "'";
  h +=     " min='0' max='100' step='1' value='0'";
  h +=     " oninput='gjexOnSlider(\"" + sliderId + "\",\"" + pctId + "\");'>";
  h +=   "<div class='gjexSliderMarks'>";
  h +=     "<span onclick='gjexSetSlider(\"" + sliderId + "\",0);'>0%</span>";
  h +=     "<span onclick='gjexSetSlider(\"" + sliderId + "\",25);'>25%</span>";
  h +=     "<span onclick='gjexSetSlider(\"" + sliderId + "\",50);'>50%</span>";
  h +=     "<span onclick='gjexSetSlider(\"" + sliderId + "\",75);'>75%</span>";
  h +=     "<span onclick='gjexSetSlider(\"" + sliderId + "\",100);'>100%</span>";
  h +=   "</div>";
  h +=   "<div class='gjexSliderPct' id='" + pctId + "'>0%</div>";
  h += "</div>";
  return h;
}

function gjexSetSlider(sliderId, pct) {
  var s = document.getElementById(sliderId);
  if (!s) return;
  s.value = pct;
  if (sliderId === 'gjexBuySlider') gjexOnSlider(sliderId, 'gjexBuyPct');
  else                              gjexOnSlider(sliderId, 'gjexSellPct');
}

function gjexOnSlider(sliderId, pctId) {
  var s = document.getElementById(sliderId);
  if (!s) return;
  var pct = Number(s.value) || 0;

  var pctSpot = document.getElementById(pctId);
  if (pctSpot) pctSpot.innerHTML = pct + '%';

  if (sliderId === 'gjexBuySlider') {
    // Buy: slider controls how much of the quote balance to spend.
    var balUnits = gjexUnits(quoteBalance) || 0n;
    var priceUnits = gjexUnits(document.getElementById('gjexBuyPrice').value);
    if (priceUnits && priceUnits > 0n) {
      var spend = balUnits * BigInt(pct) / 100n;
      var amt   = gjexDivUnits(spend, priceUnits);
      document.getElementById('gjexBuyAmt').value = gjexUnitsShort(amt);
      gjexOnBuyInput();
    }
  } else {
    // Sell: slider controls how much of the base balance to sell.
    var balB = gjexUnits(baseBalance) || 0n;
    var amtB = balB * BigInt(pct) / 100n;
    document.getElementById('gjexSellAmt').value = gjexUnitsShort(amtB);
    gjexOnSellInput();
  }
}
function gjexOnBuyInput() {
  var pText = document.getElementById('gjexBuyPrice').value;
  var aText = document.getElementById('gjexBuyAmt').value;
  var pUnits = gjexUnits(pText);
  var aUnits = gjexUnits(aText);
  var p = parseFloat(pText) || 0;
  var a = parseFloat(aText) || 0;
  var t = pUnits !== null && aUnits !== null ? gjexMulUnits(pUnits, aUnits) : 0n;

  document.getElementById('gjexBuyTotal').value  = gjexUnitsShort(t);
  document.getElementById('gjexBuyPriceFiat').innerHTML = gjexFiat(p, 1);
  document.getElementById('gjexBuyTotalFiat').innerHTML = gjexFiat(p, a);
}

function gjexOnSellInput() {
  var pText = document.getElementById('gjexSellPrice').value;
  var aText = document.getElementById('gjexSellAmt').value;
  var pUnits = gjexUnits(pText);
  var aUnits = gjexUnits(aText);
  var p = parseFloat(pText) || 0;
  var a = parseFloat(aText) || 0;
  var t = pUnits !== null && aUnits !== null ? gjexMulUnits(pUnits, aUnits) : 0n;

  document.getElementById('gjexSellTotal').value  = gjexUnitsShort(t);
  document.getElementById('gjexSellPriceFiat').innerHTML = gjexFiat(p, 1);
  document.getElementById('gjexSellTotalFiat').innerHTML = gjexFiat(p, a);
}
function gjexPlaceBuy() {
  var price = (document.getElementById('gjexBuyPrice').value || '').trim();
  var amt   = (document.getElementById('gjexBuyAmt').value   || '').trim();
  var priceUnits = gjexUnits(price);
  var amtUnits = gjexUnits(amt);
  if (priceUnits === null || amtUnits === null || priceUnits <= 0n || amtUnits <= 0n) {
    alert('Enter A Positive Price And Amount With Up To 9 Decimal Places');
    return;
  }

  var totalUnits = gjexMulUnits(priceUnits, amtUnits);
  if (totalUnits > (gjexUnits(quoteBalance) || 0n)) {
    alert('Not Enough ' + pairQuote + ' To Cover This Buy Order');
    return;
  }

  var spot = document.getElementById('gjexOrderResult');
  if (spot) spot.innerHTML = "<div class='mkyloader'></div>Placing Buy Order On The PeerTree...";

  sendRequest({
    req: 'gjexPlaceBuy',
    parms: {
      base  : pairBase,
      quote : pairQuote,
      maxPrice : gjexUnitsText(priceUnits),
      baseQty  : gjexUnitsText(amtUnits)
    }
  });
}

function gjexPlaceSell() {
  var price = (document.getElementById('gjexSellPrice').value || '').trim();
  var amt   = (document.getElementById('gjexSellAmt').value   || '').trim();
  var priceUnits = gjexUnits(price);
  var amtUnits = gjexUnits(amt);
  if (priceUnits === null || amtUnits === null || priceUnits <= 0n || amtUnits <= 0n) {
    alert('Enter A Positive Price And Amount With Up To 9 Decimal Places');
    return;
  }

  if (amtUnits > (gjexUnits(baseBalance) || 0n)) {
    alert('Not Enough ' + pairBase + ' To Cover This Sell Order');
    return;
  }

  var spot = document.getElementById('gjexOrderResult');
  if (spot) spot.innerHTML = "<div class='mkyloader'></div>Placing Sell Order On The PeerTree...";

  sendRequest({
    req: 'gjexPlaceSell',
    parms: {
      base     : pairBase,
      quote    : pairQuote,
      minPrice : gjexUnitsText(priceUnits),
      baseQty  : gjexUnitsText(amtUnits)
    }
  });
}

// -------------------------------------------------------
// Order book (buys + sells) with running sums
// -------------------------------------------------------
function gjexBuildSum(rows) {
  var sum = 0n;
  rows.forEach(function(r) {
    sum += gjexMulUnits(gjexUnits(r.price) || 0n, gjexUnits(r.amt) || 0n);
    r.sum = sum;
  });
  return rows;
}

function gjexBookRowHTML(side, r, maxSum) {
  var depthPct = maxSum > 0n ? Math.min(100, Number(r.sum * 10000n / maxSum) / 100) : 0;
  var color    = side === 'buy' ? 'gjexBid' : 'gjexAsk';
  var h = "<div class='gjexBookRow " + color + "'>";
  h += "<div class='gjexDepthBar' style='width:" + depthPct.toFixed(2) + "%;'></div>";
  h += "<span class='gjexColPrice'>" + gjexEscape(r.price) + "</span>";
  h += "<span class='gjexColAmt'>"   + gjexEscape(r.amt)   + "</span>";
  h += "<span class='gjexColSum'>"   + gjexUnitsShort(r.sum) + "</span>";
  h += "</div>";
  return h;
}

function renderOrderBook() {
  var buys  = document.getElementById('gjexBuyBook');
  var sells = document.getElementById('gjexSellBook');
  if (!buys || !sells) return;

  // Sells come in cheapest-first from the matching engine; the display
  // loop below walks them in reverse so the cheapest sits closest to
  // the spread, with bids meeting it from underneath.
  var sRows = gjexBuildSum(gjexSells.slice());
  var bRows = gjexBuildSum(gjexBuys.slice());

  var maxS = sRows.reduce(function(m, r) { return r.sum > m ? r.sum : m; }, 0n);
  var maxB = bRows.reduce(function(m, r) { return r.sum > m ? r.sum : m; }, 0n);

  var sh = "<div class='gjexBookTitle'>Sell Orders</div>";
  sh += "<div class='gjexBookHead'><span>Price</span><span>Amount</span><span>Sum</span></div>";
  if (sRows.length === 0) {
    sh += "<div class='gjexBookEmpty'>No sell orders.</div>";
  } else {
    for (var i = sRows.length - 1; i >= 0; i--) sh += gjexBookRowHTML('sell', sRows[i], maxS);
  }
  sh += "<div class='gjexBookTotal'>Total: " + gjexUnitsShort(maxS) + " " + gjexEscape(pairBase) + "</div>";
  sells.innerHTML = sh;

  var bh = "<div class='gjexBookTitle'>Buy Orders</div>";
  bh += "<div class='gjexBookHead'><span>Price</span><span>Amount</span><span>Sum</span></div>";
  if (bRows.length === 0) {
    bh += "<div class='gjexBookEmpty'>No buy orders.</div>";
  } else {
    for (var j = 0; j < bRows.length; j++) bh += gjexBookRowHTML('buy', bRows[j], maxB);
  }
  bh += "<div class='gjexBookTotal'>Total: " + gjexUnitsShort(maxB) + " " + gjexEscape(pairQuote) + "</div>";
  buys.innerHTML = bh;
}
// -------------------------------------------------------
// Trade history
// -------------------------------------------------------
function renderTrades() {
  var spot = document.getElementById('gjexTrades');
  if (!spot) return;

  var h = "<div class='gjexBookTitle'>Trade History</div>";
  h += "<div class='gjexBookHead'><span>Type</span><span>Price</span><span>Amount</span><span>Total</span><span>Time</span></div>";
  if (!gjexTrades || gjexTrades.length === 0) {
    h += "<div class='gjexBookEmpty'>No trades yet.</div>";
  } else {
    gjexTrades.forEach(function(t) {
      var cls = (t.type === 'Buy') ? 'gjexBid' : ((t.type === 'Sell') ? 'gjexAsk' : 'gjexFill');
      h += "<div class='gjexTradeRow " + cls + "'>";
      h += "<span>" + gjexEscape(t.type) + "</span>";
      h += "<span>" + gjexEscape(t.price) + "</span>";
      h += "<span>" + gjexEscape(t.amt) + "</span>";
      h += "<span>" + gjexEscape(t.total) + "</span>";
      h += "<span>" + gjexFmtTime(t.ts) + "</span>";
      h += "</div>";
    });
  }
  spot.innerHTML = h;
}

// -------------------------------------------------------
// My open orders
// -------------------------------------------------------
function renderMyOrders() {
  var spot = document.getElementById('gjexMyOrders');
  if (!spot) return;

  var h = "<div class='gjexBookTitle'>My Open Orders</div>";

  h += "<div class='gjexBookHead'><span>Side</span><span>Price</span><span>Amount</span><span>Filled</span><span></span></div>";
  if ((!gjexMyBuys || gjexMyBuys.length === 0) && (!gjexMySells || gjexMySells.length === 0)) {
    h += "<div class='gjexBookEmpty'>No open orders.</div>";
  } else {
    (gjexMyBuys || []).forEach(function(o) {
      h += "<div class='gjexTradeRow gjexBid'>";
      h += "<span>Buy</span>";
      h += "<span>" + gjexEscape(o.price) + "</span>";
      h += "<span>" + gjexEscape(o.amt) + "</span>";
      h += "<span>" + gjexEscape(o.filled || '0') + "</span>";
      h += "<span><a href='#' data-gjex-id=\"" + gjexEscape(o.id) + "\" data-gjex-side='buy' onclick='return gjexCancelFromLink(this);'>cancel</a></span>";
      h += "</div>";
    });
    (gjexMySells || []).forEach(function(o) {
      h += "<div class='gjexTradeRow gjexAsk'>";
      h += "<span>Sell</span>";
      h += "<span>" + gjexEscape(o.price) + "</span>";
      h += "<span>" + gjexEscape(o.amt) + "</span>";
      h += "<span>" + gjexEscape(o.filled || '0') + "</span>";
      h += "<span><a href='#' data-gjex-id=\"" + gjexEscape(o.id) + "\" data-gjex-side='sell' onclick='return gjexCancelFromLink(this);'>cancel</a></span>";
      h += "</div>";
    });
  }
  spot.innerHTML = h;
}

function gjexCancelFromLink(el) {
  gjexCancelOrder(el.getAttribute('data-gjex-id'), el.getAttribute('data-gjex-side'));
  return false;
}

function gjexCancelOrder(orderId, side) {
  if (!confirm('Cancel This Order?')) return;
  sendRequest({
    req: 'gjexCancelOrder',
    parms: { orderId: orderId, side: side, base: pairBase, quote: pairQuote }
  });
}

// -------------------------------------------------------
// Result handlers, one per action (called from handleResponse
// in borgHUIboot.js — see wiring notes at the bottom of the file)
// -------------------------------------------------------
function gjexHandlerPlaceBuy(j) {
  var spot = document.getElementById('gjexOrderResult');
  if (!spot) return;
  if (j.result) {
    spot.innerHTML = "<span style='color:#8ec634;'>Buy Order Placed (id " + gjexEscape(j.orderId || '?') + ")</span>";
    refreshEverything();
  } else {
    spot.innerHTML = "<span style='color:#cc6666;'>Buy Failed: " + gjexEscape(j.error || 'unknown') + "</span>";
  }
}

function gjexHandlerPlaceSell(j) {
  var spot = document.getElementById('gjexOrderResult');
  if (!spot) return;
  if (j.result) {
    spot.innerHTML = "<span style='color:#8ec634;'>Sell Order Placed (id " + gjexEscape(j.orderId || '?') + ")</span>";
    refreshEverything();
  } else {
    spot.innerHTML = "<span style='color:#cc6666;'>Sell Failed: " + gjexEscape(j.error || 'unknown') + "</span>";
  }
}

function gjexHandlerCancel(j) {
  if (j.result) {
    refreshEverything();
  } else {
    alert('Cancel Failed: ' + (j.error || 'unknown'));
  }
}

function gjexHandlerBook(j) {
  gjexBuys  = (j.buys  || []).map(function(r) { return { price: r.price, amt: r.amt, sum: 0 }; });
  gjexSells = (j.sells || []).map(function(r) { return { price: r.price, amt: r.amt, sum: 0 }; });
  if (j.lastPrice) gjexLastPrice = j.lastPrice;
  if (j.buyDepth)  gjexBuyDepth  = j.buyDepth;
  if (typeof j.change24 === 'string')    gjexChange24 = j.change24;
  if (typeof j.change30 === 'string')    gjexChange30 = j.change30;
  if (typeof j.vol24Base === 'string')   gjexVol24Base = j.vol24Base;
  if (typeof j.vol24Quote === 'string')  gjexVol24Quote = j.vol24Quote;
  if (typeof j.vol30Base === 'string')   gjexVol30Base = j.vol30Base;
  if (typeof j.vol30Quote === 'string')  gjexVol30Quote = j.vol30Quote;
  renderOrderBook();
  renderPairHeader();
}

function gjexHandlerTrades(j) {
  gjexTrades = j.trades || [];
  renderTrades();
}

function gjexHandlerMyOrders(j) {
  gjexMyBuys  = j.buys  || [];
  gjexMySells = j.sells || [];
  renderMyOrders();
}

function gjexHandlerBalances(j) {
  if (typeof j.baseBalance  !== 'undefined') baseBalance  = j.baseBalance;
  if (typeof j.quoteBalance !== 'undefined') quoteBalance = j.quoteBalance;
  if (typeof j.mockDoge     !== 'undefined') mockDoge     = j.mockDoge;

  var bq = document.getElementById('gjexBuyBalance');
  if (bq) bq.innerHTML = gjexEscape(quoteBalance);
  var sb = document.getElementById('gjexSellBalance');
  if (sb) sb.innerHTML = gjexEscape(baseBalance);

  gjexOnBuyInput();
  gjexOnSellInput();
}

// -------------------------------------------------------
// SSE hook: the conduit pushes 'borg-event' with a req tag.
// borgHUIboot.js already parses those; the trade events
// land here through handleBorgMsg().
// -------------------------------------------------------
function gjexHandleBorgEvent(msg) {
  if (!msg || !msg.req) return;
  if (msg.req === 'gjexTrade')  { refreshTrades(); return; }
  if (msg.req === 'gjexBook')   { refreshOrderBook(); return; }
  if (msg.req === 'gjexFill')   { refreshEverything(); return; }
  if (msg.req === 'gjexOrder')  { refreshMyOrders(); return; }
}

// -------------------------------------------------------
// Boot
// -------------------------------------------------------
function gjexBoot() {
  renderPairHeader();
  renderOrderEntry();
  renderOrderBook();
  renderTrades();
  renderMyOrders();
  refreshEverything();
  // This module is re-injected as a script on every GJEX page load. Keep the
  // timer on window so an earlier interval is cleared before starting a new
  // one, and close over the local handle when stopping on navigation.
  if (window.__gjexPollTimer) clearInterval(window.__gjexPollTimer);
  var pollTimer = setInterval(function() {
    if (!document.getElementById('gjexOrderEntry')) {
      clearInterval(pollTimer);
      if (window.__gjexPollTimer === pollTimer) window.__gjexPollTimer = null;
      return;
    }
    refreshEverything();
  }, 10000);
  window.__gjexPollTimer = pollTimer;
}

window.addEventListener('load', function() {
  setTimeout(gjexBoot, 50);
});

// -------------------------------------------------------
// WIRING NOTES (for borgHUIboot.js handleResponse)
// -------------------------------------------------------
// Add the following cases to handleResponse(j):
//
//   if (j.action === 'gjexPlaceBuy')        gjexHandlerPlaceBuy(j);
//   if (j.action === 'gjexPlaceSell')       gjexHandlerPlaceSell(j);
//   if (j.action === 'gjexCancelOrder')     gjexHandlerCancel(j);
//   if (j.action === 'gjexQryBook')         gjexHandlerBook(j);
//   if (j.action === 'gjexQryTrades')       gjexHandlerTrades(j);
//   if (j.action === 'gjexQryMyOrders')     gjexHandlerMyOrders(j);
//   if (j.action === 'gjexQryBalances')     gjexHandlerBalances(j);
//
// And in handleBorgMsg(msg):
//
//   if (msg.req && msg.req.indexOf('gjex') === 0) {
//     gjexHandleBorgEvent(msg);
//     return;
//   }
//
// The conduit side needs a doRenderGjex(m, res) that emits the
// div skeleton (#gjexPairHeader, #gjexOrderEntry, #gjexBuyBook,
// #gjexSellBook, #gjexTrades, #gjexMyOrders, #gjexOrderResult)
// and injects this file the same way doRenderMailSys does.
