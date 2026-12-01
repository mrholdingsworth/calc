/* Regression checks — the logic v2 added.
   -------------------------------------------------------------------------------------------
   compare.js proves v2 still does what v1.3 did. This proves v2 still does what v2 decided: AUM at
   the stop, the one sizing rule, lot rounding, split stops, gear edits, group mode, the short
   block, the schema migrations. Every expected figure below was worked out by hand, and the case
   says how, so a failure points at a number you can dispute rather than a hash.

   RUN IT. The preview pane serves local files from a data: URL and cannot fetch, so compile a probe
   copy with this file inside it (the probe name is gitignored):

       py -I -c "
       import io
       h=io.open('_dev/v2-checks.js',encoding='utf-8').read()
       s=io.open('index.html',encoding='utf-8').read(); i=s.rindex('</'+'script>')
       io.open('_dev/_probe_checks.html','w',encoding='utf-8',newline='\n').write(s[:i]+h+s[i:])
       "

   Open the probe in the pane and call runChecks(). It returns {passed, failed:[...]}; an empty
   failed list is the pass. Delete the probe afterwards. The tag is split in two because this
   comment ends up inside the page's script, where a whole closing tag would end it -- see
   compare.js. (It was written '<\/script>', which Python reads literally and never finds.)
   From Git Bash, never pass an argument that starts with // -- MSYS rewrites it to /.

   It cannot damage a book. save() is replaced for the duration, confirm() answers yes, and the
   real root is put back in a finally. On the live page that still matters: never trust a harness
   that writes.

   Before trusting a clean run after changing this file, make it fail once on purpose -- e.g.
   patch riskAtStop to add a cent -- and see the AUM and heat cases go red. A check that cannot
   fail is not evidence of anything. */
(function(){

const D = 864e5;
let passed = 0, failed = [];
const same = (a, b) => (typeof b === "number" && typeof a === "number")
  ? Math.abs(a - b) < 1e-6 : JSON.stringify(a) === JSON.stringify(b);
function check(name, actual, expected){
  if(same(actual, expected)) passed++;
  else failed.push(name + ": got " + JSON.stringify(actual) + ", want " + JSON.stringify(expected));
}

let seq = 0;
const T0 = () => Date.now() - 20*D;
const ev = (type, o, day) => Object.assign({type, ts: T0() + (day||0)*D + (seq++)}, o);
const trade = o => Object.assign({
  id: "k" + (seq++), ticker:"T", side:1, concept:"", tier:1, mult:0.5, rUnit:1000, aumAtOpen:100000,
  status:"open", last:50, plan:{}, checks:[], compounded:0, createdAt:T0(), lastMarkTs:Date.now()
}, o);
// One account, "Trading", $100,000, 1% R, defaults otherwise.
function book(trades, settings){
  root = newRoot();
  Object.assign(root.portfolios.Trading.settings, settings || {});
  root.portfolios.Trading.trades = trades || [];
  root.fcTier = 1;
  normalize();
  return root.portfolios.Trading;
}
// A group "G" of [name, book at cost, trades, account settings] members.
function group(members, groupSettings){
  root = newRoot(); root.portfolios = {}; root.order = [];
  members.forEach(([n, aum, trades, s])=>{
    root.portfolios[n] = defaults();
    root.portfolios[n].settings.aum = aum;
    Object.assign(root.portfolios[n].settings, s || {});
    root.portfolios[n].trades = trades || [];
    root.order.push(n);
  });
  const g = groupDefaults();
  g.members = members.map(m=>m[0]);
  Object.assign(g.settings, groupSettings || {});
  root.groups = {G:g}; root.order.push("G"); root.active = "G"; root.focus = null; root.fcTier = 1;
  normalize();
}
const setNT = (tk, P, S, q) => { $("nt_tk").value = tk; $("nt_entry").value = P; $("nt_stop").value = S; $("nt_qty").value = q==null ? "" : q; };
const clearFields = () => ["fc_price","fc_stop","nt_tk","nt_entry","nt_stop","nt_qty","nt_aptr"].forEach(id=>{ if($(id)) $(id).value = ""; });

const CASES = {

  /* AUM = book at cost less what every stop gives back. */
  aum(){
    const one = (side, events) => { book([trade({side, events})]); return aumOf("Trading"); };
    // 1000 sh at 50, stop 46: 100,000 - 1000 x 4
    check("aum long stop below", one(1, [ev("entry",{qty:1000, price:50, stop:46})]), 96000);
    // stop 52 locks 2 a share: 100,000 + 2,000
    check("aum long stop above", one(1, [ev("entry",{qty:1000, price:50, stop:52})]), 102000);
    // short 100 at 30, stop 33: 100,000 - 100 x 3
    check("aum short", one(-1, [ev("entry",{qty:100, price:30, stop:33})]), 99700);
    // 60 of 100 stopped at 48 (risk 120), 40 unstopped at a $0 stop (risk 2,000)
    check("aum part stopped", one(1, [ev("entry",{qty:100, price:50, stop:48}), ev("stop",{stops:[{qty:60, price:48}], price:50})]), 97880);
    // 500 unstopped at 50: the whole 25,000
    check("aum naked long", one(1, [ev("entry",{qty:500, price:50, stop:null})]), 75000);
    check("rUnit is 1% of aum", rUnitOf("Trading"), 750);
    // An unstopped short adds nothing -- there is no number -- and is counted as unprotected.
    check("aum naked short", one(-1, [ev("entry",{qty:100, price:30, stop:null})]), 100000);
    check("unprotected short", unprotected(["Trading"]), {long:0, short:100});
  },

  /* Split stops: risk per rung, uncovered long shares at $0. */
  stops(){
    const t = trade({events:[ev("entry",{qty:100, price:50, stop:48}), ev("stop",{stops:[{qty:60, price:48},{qty:40, price:46}], price:50})]});
    book([t]); let d = derive(t);
    check("split risk 60x2 + 40x4", riskAtStop(t, d), 280);
    check("split covers all", coverage(d), {covered:100, under:0, over:0});
    const u = trade({events:[ev("entry",{qty:100, price:50, stop:48}), ev("stop",{stops:[{qty:60, price:48}], price:50})]});
    book([u]); d = derive(u);
    check("part risk 60x2 + 40x50", riskAtStop(u, d), 2120);
    check("part coverage", coverage(d).under, 40);
  },

  /* tierSize: the largest count under each limit, or one step over inside fuzziness (10%). */
  sizing(){
    book();
    const q = (P, S, mult) => tierSize("Trading", P, P - S, mult).q;
    check("3.73 exact -> 4 (536 <= 550)",   q(1000, 866, 0.5), 4);
    check("10.2 exact -> 11 (539 <= 550)",  q(100, 50.98, 0.5), 11);
    check("3.4 exact -> 3 (4 = 588 > 550)", q(1000, 852.94, 0.5), 3);
    check("300.5 exact -> 301, never 330",  q(100, 98.336, 0.5), 301);
    book([], {maxAllocOn:true, maxAlloc:25});
    // risk wants 1,000; 25% of 100,000 at $50 is 500
    const z = tierSize("Trading", 50, 1, 1);
    check("max allocation caps", [z.q, z.walls], [500, ["max allocation"]]);
    book();
    // 0.01 stop wants 50,000 shares; a cash account's 100,000 buys 2,000 at $50
    const b = tierSize("Trading", 50, 50 - 49.99, 0.5);
    check("buying power caps", [b.q, b.walls], [2000, ["buying power"]]);
  },

  /* Lot rounding: the step becomes a lot. */
  lots(){
    book([], {lotOn:true, lotRound:100});
    const z = (P, S) => tierSize("Trading", P, P - S, 0.5);
    check("250 -> 200 (300 is 20% over)", z(50, 48).q, 200);
    check("295 -> 300 (508.5 <= 550)",    z(50, 48.305).q, 300);
    check("60 -> 0, said",                [z(50, 41.67).q, z(50, 41.67).walls], [0, ["lot size"]]);
    book([], {lotOn:false, lotRound:100});
    check("off -> 250", z(50, 48).q, 250);
    check("default lot is 1, off", [defaults().settings.lotOn, defaults().settings.lotRound], [false, 1]);
  },

  /* Send carries the selected tier's count, and New Trade sizes like the range. */
  handoff(){
    book(); render();
    // Each send empties Fast calc (on by default), so each is typed afresh.
    [[0,"500"],[1,"250"],[2,"125"]].forEach(([i, want])=>{
      $("fc_price").value = "50"; $("fc_stop").value = "48";
      root.fcTier = i; renderFastCalc(); fcToNewTrade();
      check("send tier " + TIERS[i], $("nt_qty").value, want);
    });
    book(); root.tab = "new"; render();
    setNT("X", "1000", "866", "");
    check("blank shares = range cell (4)", newTradeCal(), 4);
    // Fast calc goes back to A after a trade opens.
    root.fcTier = 2; setNT("X", "50", "48", "10"); openTrade();
    check("tier back to A after open", root.fcTier, 1);
  },

  /* The gear: dates are validated, status follows the shares. */
  gear(){
    const t = trade({compounded:500, events:[ev("entry",{qty:200, price:50, stop:48}, 0), ev("trim",{qty:100, price:55}, 5)]});
    book([t]); render();
    editEvent(t.id, 1); $("m_date").value = ""; submitModal();
    check("blank date refused", $("m_err").textContent, "Enter a valid date.");
    closeModal();
    editEvent(t.id, 1); $("m_date").value = dateVal(T0() - 5*D); submitModal();
    check("date before entry refused", $("m_err").textContent, "Nothing can be dated before the entry.");
    closeModal();
    check("realised untouched", derive(t).realized, 500);

    // Deleting a trim from a closed trade leaves shares, so it reopens.
    const c = trade({status:"closed", closedAt:T0()+9*D, last:60,
      events:[ev("entry",{qty:200, price:50, stop:48}, 0), ev("trim",{qty:100, price:55}, 5), ev("close",{qty:100, price:60}, 9)]});
    c.compounded = derive(c).realized;
    book([c]); render();
    deleteEvent(c.id, 1); closeModal();
    check("closed trade holding shares reopens", [c.status, derive(c).Q], ["open", 100]);

    // Editing a trim up to the whole position closes an open trade.
    const o = trade({events:[ev("entry",{qty:200, price:50, stop:48}, 0), ev("trim",{qty:100, price:55}, 5)]});
    book([o]); render();
    editEvent(o.id, 1); $("m_q").value = "200"; submitModal(); closeModal();
    check("trim to zero closes", o.status, "closed");
  },

  /* Gear on a closed trade: legacy setup refiled, locked-at-open fields corrected. */
  closedGear(){
    const c = trade({status:"closed", closedAt:T0()+3*D, last:48, concept:"mean reversion", legacySetup:true,
      events:[ev("entry",{qty:500, price:50, stop:48}, 0), ev("close",{qty:500, price:48}, 3)]});
    c.compounded = derive(c).realized;
    book([c]); root.defs.setups = ["Breakout"]; root.tab = "tally"; render();
    toggleLog(c.id);
    check("gear shown when expanded", $("cg_" + c.id).style.display, "");
    gearUI(c.id); submitModal();
    check("unrelated save keeps legacy", [c.concept, !!c.legacySetup], ["mean reversion", true]);
    gearUI(c.id); $("g_setup").value = "Breakout"; $("g_r0").value = "900"; submitModal();
    check("refiled and 1R corrected", [c.concept, !!c.legacySetup, c.rUnit], ["Breakout", false, 900]);
    closeModal();
  },

  /* Groups open what the calculator quoted, and warn per account. */
  groups(){
    group([["Trading", 100000], ["Small", 37100]], {maxAllocOn:true, maxAlloc:10});
    root.tab = "new"; render();
    // Trading: risk 250, cap 10,000/50 = 200. Small: risk 93, cap 3,710/50 = 74.2 -> 75 (3,750 <= 4,081).
    $("fc_price").value = "50"; $("fc_stop").value = "48"; renderFastCalc();
    check("fast calc group A", $("fc_ans").querySelector('.fccell[data-tier="1"] .n').textContent, "275");
    check("shares box disabled", $("nt_qty").disabled, true);
    setNT("GRP", "50", "48", ""); openGroupTrade();
    check("group opens the quote", ["Trading","Small"].map(a=>root.portfolios[a].trades[0].events[0].qty), [200, 75]);

    // One 0.5R idea in four accounts is 0.5R of heat; one -1R idea is not a -4R streak.
    const leg = (gid, o) => trade(Object.assign({gid}, o));
    group(["A","B","C","D"].map(n=>[n, 100000, [
      leg("go", {events:[ev("entry",{qty:250, price:50, stop:48})]}),
      leg("gx", {status:"closed", closedAt:T0()+2*D, last:48, compounded:-1000,
        events:[ev("entry",{qty:500, price:50, stop:48}, 0), ev("close",{qty:500, price:48}, 2)]})
    ]]));
    root.tab = "portfolio"; render();
    check("group heat per account", $("bookBar").querySelector(".metric .v").textContent, "0.50R");
    check("no cold streak from one idea", /closed trades/.test($("bookBanners").textContent), false);
  },

  /* Group split stops: a percentage of each leg, remainder to the last rung. */
  groupStops(){
    check("50/50 of 500", legStops(500, [{pct:50, price:49},{pct:50, price:47}]).map(s=>s.qty), [250, 250]);
    check("33/33/34 of 101", legStops(101, [{pct:33, price:49},{pct:33, price:48},{pct:34, price:47}]).map(s=>s.qty), [33, 33, 35]);
    check("single blank = whole position", legStops(80, [{pct:null, price:49}]), [{qty:null, price:49}]);
  },

  /* Nothing stops a trade opening (2026-11-04): no checklist, no unstopped-short block, and with
     typed shares not even a stop. Without a stop the trade is a long, flagged as unprotected. */
  nothingBlocks(){
    const s = trade({side:-1, last:30, events:[ev("entry",{qty:100, price:30, stop:null})]});
    const pf = book([s]); root.tab = "new"; render();
    check("short-guard setting gone", [!!$("s_shortGuard"), "shortGuard" in pf.settings], [false, false]);
    setNT("NEW", "50", "48", "10"); openTrade();
    check("opens beside an unstopped short", pf.trades.length, 2);
    setNT("NOSTOP", "20", "", "15"); openTrade();
    const t = pf.trades[0];
    check("opens with no stop when shares are typed", [t.ticker, t.side, t.events[0].qty, t.events[0].stop], ["NOSTOP", 1, 15, null]);
    setNT("NOTHING", "20", "", ""); openTrade();
    check("no stop and no shares: nothing to size, says so", [pf.trades.length, $("nt_err").textContent], [3, "Enter a price and a stop, or a price and shares."]);
    root.portfolios.Trading.settings.shortGuard = "block"; normalize();
    check("old setting dropped on load", "shortGuard" in root.portfolios.Trading.settings, false);
    clearFields();
  },

  /* Dividends: per share on the shares held going into the ex-date. Cash, AUM and the trade's R. */
  dividends(){
    const t = trade({events:[ev("entry",{qty:100, price:50, stop:48}, 0)]});
    const pf = book([t]);
    const cash0 = appCash("Trading"), aum0 = aumOf("Trading");
    const day = d => dayOf(T0() + d*D);
    t.events.push({type:"div", ps:0.5, ts:day(3)});
    check("100 sh x $0.50 = $50 realised", derive(t).realized, 50);
    check("cash and AUM up by it", [appCash("Trading") - cash0, aumOf("Trading") - aum0], [50, 50]);
    check("in the trade's R", stats(t).rm, 50/t.rUnit);
    t.events.push(ev("trim",{qty:50, price:50}, 5), {type:"div", ps:0.5, ts:day(8)});
    check("after a trim, half the shares: +$25", derive(t).realized, 75);
    t.events.push(ev("trim",{qty:10, price:50}, 10), {type:"div", ps:1, ts:day(10)});
    t.events.sort((a,b)=> a.type==="entry" ? -1 : b.type==="entry" ? 1 : a.ts-b.ts);
    check("sold on the ex-date still collects: 50 sh", derive(t).realized, 125);
    check("each dividend's own amount", t.events.map((e,i)=>e.type==="div" ? divAmount(t, i) : null).filter(x=>x!=null), [50, 25, 50]);
    const sh = trade({side:-1, events:[ev("entry",{qty:10, price:30, stop:32}, 0)]});
    sh.events.push({type:"div", ps:1, ts:day(2)});
    check("a short pays it", derive(sh).realized, -10);

    const c = trade({status:"closed", closedAt:T0()+6*D, events:[ev("entry",{qty:100, price:20, stop:19}, 0), ev("close",{qty:100, price:20}, 6)]});
    book([c]);
    check("ex-date on the entry day: refused", divCheck(c, 1, day(0)+5, null), "The ex-date has to be after the day the trade opened.");
    check("after the close: nothing held", divCheck(c, 1, day(7), null), "No shares were held going into that date.");
    check("in the future: refused", divCheck(c, 1, Date.now()+3*D, null), "An ex-date can't be in the future.");
    check("no amount: refused", divCheck(c, NaN, day(3), null), "Enter the dividend per share.");
    gearUI(c.id); closeModal();
    divUI(c.id);
    $("m_date").value = dateVal(day(3)); $("m_ps").value = "0.24"; $("modalBody").oninput();
    check("the dialog says what it pays", $("m_note").textContent, "100 shares held · received $24.00");
    submitModal(); closeModal();
    const dv = c.events.find(e=>e.type==="div");
    check("added at the start of its day, trade still closed", [dv && dv.ps, dv && dv.ts, c.status, c.events[c.events.length-1].type], [0.24, day(3), "closed", "close"]);
    check("closed trade's R includes it", derive(c).realized, 24);
    divUI(c.id); $("m_date").value = dateVal(day(3)); $("m_ps").value = "1"; submitModal();
    check("one dividend per date", [$("m_err").textContent, c.events.filter(e=>e.type==="div").length], ["There is already a dividend on that date.", 1]);
    closeModal();
    root.tab = "tally"; render(); toggleLog(c.id);
    check("Closed Trades log shows it", $("log_"+c.id).textContent.indexOf("$0.24 a share · $24.00") >= 0, true);
    root.tab = "audit"; render();
    check("ledger amount", [...document.querySelectorAll("#ledger tr")].some(r=>/div/.test(r.textContent) && /\$24\.00/.test(r.textContent)), true);
    check("break-even, not average, once paid", /break-even/.test(avgOrBe(c, derive(c))), true);

    // A broker file's dividend is the one already on the trade.
    const csv = "Execution Time,Type,Description,Misc Fees,Commissions & Fees,Amount,Balance\n" +
      new Date(day(5)+12*36e5).toISOString()+",DOI,Qualified Dividend - X 24.0 US$,0,0,24,1000\n";
    const items = csvCompare(parseBrokerCsv(csv), "Trading");
    check("file dividend matches the trade's", items.filter(it=>it.note==="Dividend").map(it=>it.kind), ["cashSame"]);

    const bad = JSON.parse(JSON.stringify(root));
    bad.portfolios.Trading.trades[0].events.push({type:"div", ps:"abc", ts:day(4)});
    root = bad; normalize();
    check("a dividend with no amount is dropped on load", [root.portfolios.Trading.trades[0].events.filter(e=>e.type==="div").length, Number.isFinite(bookOf("Trading"))], [1, true]);
  },

  /* The calendar: realised P/L by day in dollars and percent, one journal for every account, and the
     dates of a closed trade opening it on their day. */
  calendar(){
    const c = trade({ticker:"CAL", status:"closed", closedAt:T0()+3*D, events:[ev("entry",{qty:100, price:50, stop:48}, 1), ev("close",{qty:100, price:55}, 3)]});
    const o = trade({ticker:"OPN", events:[ev("entry",{qty:10, price:20, stop:19}, 3)]});
    book([c, o]);
    const k1 = dateVal(c.events[0].ts), k3 = dateVal(c.closedAt);
    const days = calDays(["Trading"]);
    check("closed P/L by day, with the morning's book", [days[k3].pl, days[k3].open, calPct(days[k3])], [500, 100000, 0.5]);
    check("trades of the day", calTrades(k3).map(x=>x.t.ticker+" "+x.what).sort(), ["CAL closed", "OPN opened"]);

    check("the clock opens it", [$("clock").tagName, $("clock").getAttribute("aria-label")], ["BUTTON", "Open the calendar"]);
    $("clock").click();
    check("a dialog with no cancel", [$("modal").style.display, !![...$("modalBody").querySelectorAll("button")].find(b=>b.textContent==="Cancel")], ["flex", false]);
    closeModal();
    openCalendar(c.closedAt);
    const n = new Date(new Date(c.closedAt).getFullYear(), new Date(c.closedAt).getMonth()+1, 0).getDate();
    check("a cell per day", document.querySelectorAll("#calBox button.calcell").length, n);
    const cell = () => document.querySelector('#calBox [data-k="'+k3+'"]');
    check("the day picked", cell().getAttribute("aria-pressed"), "true");
    check("its P/L in dollars and percent", [cell().querySelector(".cv").textContent, cell().querySelector(".cp").textContent], ["$500.00", "+0.50%"]);
    $("cal_note").value = "Sold into the gap <b>x</b>"; calType(); calKeep();
    check("note kept", root.journal[k3], "Sold into the gap <b>x</b>");
    calPick(k1);
    check("another day, its own note box", $("cal_note").value, "");
    check("the noted day says so", /has a note/.test(cell().getAttribute("aria-label")), true);
    calPick(k3);
    check("read it back", $("cal_note").value, "Sold into the gap <b>x</b>");
    const mo = new Date(c.closedAt).getMonth();
    calMove(1); calMove(-1);
    check("months move and come back", [calView.m, document.querySelectorAll("#calBox button.calcell").length], [mo, n]);
    $("cal_note").value = "   "; calType(); calKeep();
    check("an emptied note is removed", k3 in root.journal, false);
    check("arrows named", [...$("calBox").querySelectorAll("button")].filter(b=>!/[A-Za-z0-9]/.test(b.textContent) && !b.getAttribute("aria-label")).length, 0);
    closeModal();

    root.journal[k3] = "Sold into the gap <img src=x>";
    root.tab = "tally"; render(); toggleLog(c.id);
    const links = [...document.querySelectorAll("#closedTbl button.linkbtn")].filter(b=>b.closest("tr").id !== "log_"+c.id);
    check("Opened and Closed open the calendar", links.length >= 2, true);
    links[1].click();
    check("on the close day", calView.k, k3);
    closeModal();
    const jl = $("log_"+c.id).innerHTML;
    check("the trade's days carry their notes, escaped", [jl.indexOf("Sold into the gap &lt;img") >= 0, /<img/.test(jl)], [true, false]);

    const bad = JSON.parse(JSON.stringify(root));
    bad.journal = {"2026-01-02":"ok", "nope":"x", "2026-01-03":{evil:1}, "2026-01-04":"  "};
    root = bad; normalize();
    check("only dated text notes load", root.journal, {"2026-01-02":"ok"});
  },

  /* The coaching export: a span of closed trades, worked out, under its instructions. */
  coach(){
    const L = (d, r, o) => trade(Object.assign({status:"closed", closedAt:T0()+d*D, events:[
      ev("entry",{qty:100, price:50, stop:49}, d), ev("close",{qty:100, price:50 + r*10}, d)]}, o||{}));
    const a = L(2, -1, {ticker:"AAA", concept:"Breakout", notes:"line one\nline two", lossTag:"noise"});
    const b = L(3, 0, {ticker:"BBB", concept:"Breakout"});
    const c2 = L(5, 2, {ticker:"CCC", concept:"Pullback", plan:{cutIf:"loses VWAP", waitIf:"", exit:""}});
    const old = L(-30, 1, {ticker:"OLD"});
    book([a, b, c2, old]);
    root.journal[dateVal(b.closedAt)] = "Chased the open";
    root.journal[dateVal(T0()+4*D)] = "No trades, choppy";
    const r = coachText("Trading", dayOf(T0()), dayOf(T0()+10*D));
    const tx = r.text;
    check("only the span", [r.n, /OLD/.test(tx)], [3, false]);
    check("instructions first, with the follow-up ask", [tx.indexOf("You are my trading coach")===0, /What did the stock do afterward/.test(tx)], [true, true]);
    check("summary figures", [/closed trades 3/.test(tx), /wins 1 \| losses 1 \| scratches 1/.test(tx), /total \+1\.00R \(\$1000\.00\)/.test(tx)], [true, true, true]);
    check("by setup", /by setup: Breakout n2 win 0\.0% tot -1\.00R exp -0\.50R; Pullback n1 win 100\.0% tot \+2\.00R/.test(tx), true);
    check("same-day round trips", /same-day round trips 3/.test(tx), true);
    check("the trade after a loss", /trade after a loss: n1 win 0\.0% tot 0\.00R/.test(tx), true);
    check("loss tag by name", /loss tags: Stopped by noise 1 \| untagged losses 0/.test(tx), true);
    check("a trade line", /#1 AAA L \| Breakout \| A \| \S+ > \S+ 1d \| -1\.00R int -10\.00R \| pos -20\.0% \| in 50 out 40 stop0 49 \| E100@50 s49; C100@40/.test(tx), true);
    check("notes on one line", /  notes: line one line two/.test(tx), true);
    check("plan and journal beside the trade", [/  plan: cut if loses VWAP/.test(tx), /  journal \S+: Chased the open/.test(tx)], [true, true]);
    check("other journal days", /== OTHER JOURNAL DAYS ==\n\S+: No trades, choppy/.test(tx), true);
    check("about the size of", tx.length < 4000, true);

    root.tab = "data"; render();
    $("co_from").value = dateVal(T0()+5*D); $("co_to").value = dateVal(T0()+2*D); buildCoach();
    check("dates the wrong way round", $("co_msg").textContent, "From is after To.");
    $("co_from").value = dateVal(T0()); $("co_to").value = dateVal(T0()+10*D); buildCoach();
    check("built into the box", [/^3 trades · about \d+ tokens$/.test($("co_msg").textContent), $("co_out").value===tx], [true, true]);
    group([["A1", 100000, [L(2, 1, {ticker:"G1"})]], ["B1", 50000, [L(2, 1, {ticker:"G2"})]]]); root.tab = "data"; render();
    check("group: one account at a time", [[...$("co_acct").options].map(o=>o.value), coachAcct()], [["A1","B1"], "A1"]);
    setCoachAcct("B1");
    check("the picked one", /G2/.test(coachText(coachAcct(), dayOf(T0()), dayOf(T0()+10*D)).text), true);
    $("co_out").value = ""; $("co_from").value = ""; $("co_to").value = "";
  },

  /* Manual marks: one price per symbol, every account holding it. */
  marks(){
    group([["A", 100000, [trade({ticker:"AAA", events:[ev("entry",{qty:10, price:50, stop:48})]})]],
           ["B", 100000, [trade({ticker:"AAA", events:[ev("entry",{qty:20, price:50, stop:48})]}),
                          trade({ticker:"BBB", last:10, events:[ev("entry",{qty:5, price:10, stop:9})]})]]]);
    root.finnhub = ""; render();
    updateMarks();
    check("symbols alphabetised", [...$("modalBody").querySelectorAll("tr b")].map(b=>b.textContent), ["AAA","BBB"]);
    $("mk_0").value = "55"; submitModal();
    check("AAA marked in both accounts", ["A","B"].map(a=>root.portfolios[a].trades[0].last), [55, 55]);
    check("BBB left as it was", root.portfolios.B.trades[1].last, 10);
  },

  /* Schema 1 -> 4 on a v1 book that never compounded and typed its setups freehand. */
  migration(){
    const closedT = trade({id:"m1", status:"closed", closedAt:T0()+3*D, concept:"mean reversion", adr:6, adrAtOpen:6, compounded:0,
      events:[ev("entry",{qty:100, price:50, stop:48}, 0), ev("close",{qty:100, price:60}, 3)]});
    const openT = trade({id:"m2", concept:"Breakout", compounded:0,
      events:[ev("entry",{qty:100, price:50, stop:48}, 0), ev("trim",{qty:50, price:55}, 2)]});
    delete closedT.aptr; delete openT.aptr;
    root = { v:1, active:"Main", order:["Main"], groups:{}, portfolios:{ Main:{ cashFlows:[],
      settings:{aum:100000, rPct:1, tiers:[1,0.5,0.25], compound:false, marginX:1, heatCap:5, coldR:3, setups:["Breakout"]},
      trades:[closedT, openT] } } };
    normalize();
    const pf = root.portfolios.Main;
    check("schema 4", root.v, 4);
    check("ADR carried to APTR", [closedT.aptr, closedT.aptrAtOpen, "adr" in closedT], [6, 6, false]);
    check("setups merged to one list", root.defs.setups, ["Breakout"]);
    check("freehand setup is Legacy", [!!closedT.legacySetup, !!openT.legacySetup], [true, false]);
    // Compounding was off: the backlog is marked banked, so nothing lands in equity at once.
    check("no backlog dumped", [closedT.compounded, openT.compounded, bookOf("Main")], [1000, 250, 100000]);
    // The stored total became a starting figure worked back from it: 100,000 less 1,250 realised.
    check("initial capital worked back", [pf.settings.initialCapital, pf.settings.initialEstimated, "aum" in pf.settings], [98750, true, false]);
    openT.events.push(ev("trim", {qty:25, price:56}, 4));
    syncCompound(openT, "Main");
    check("next trim folds in only itself (25 x 6)", bookOf("Main"), 100150);
  },

  /* New Trade warns when typed shares leave the tier's fuzziness or the allocation limits. */
  ntWarnings(){
    book([], {maxAllocOn:true, maxAlloc:25, minAllocOn:true, minAlloc:2});
    root.tab = "new"; render();
    const warn = q => { setNT("X", "50", "48", q); newTradeCal(); return $("nt_warn").innerText; };
    // Tier A budget $500 at $2 a share: 250 shares is exactly 0.50R and 12.5% allocation.
    check("in range, no warning", warn("250"), "");
    check("400 sh = 0.80R", warn("400"), "Risk 0.80R against the 0.5R tier, outside 10%");
    check("600 sh = 1.20R and 30%", warn("600").split("\n"), ["Risk 1.20R against the 0.5R tier, outside 10%", "Allocation 30.0% over the 25% max"]);
    check("10 sh = 0.02R and 0.5%", warn("10").split("\n"), ["Risk 0.02R against the 0.5R tier, outside 10%", "Allocation 0.5% under the 2% min"]);   // 10 x $50 = $500 of $100,000
    check("270 sh = 0.54R, inside 10%", warn("270"), "");
  },

  /* Plan fields and notes from New Trade land on the trade. */
  ntPlanNotes(){
    const pf = book(); root.tab = "new"; render();
    setNT("PLN", "50", "48", "10");
    $("nt_cut").value = "loses 20d"; $("nt_wait").value = "holds 50d"; $("nt_exit").value = "trail 10d"; $("nt_notes").value = "earnings Thu";
    openTrade();
    const t = pf.trades[0];
    check("plan written", t.plan, {cutIf:"loses 20d", waitIf:"holds 50d", exit:"trail 10d"});
    check("notes written", t.notes, "earnings Thu");
    check("form cleared", [$("nt_cut").value, $("nt_notes").value], ["", ""]);
  },

  /* Built-in loss tags: on by use, locked into the list, wired to their tiles. */
  builtinTags(){
    book();
    check("fresh book: violation on, noise off", root.defs.builtins, {noise:false, violation:true});
    check("offered tags", lossTags().map(o=>o.v), ["violation"]);
    // A book that already used the noise tag on a trade gets it switched on.
    const c = trade({status:"closed", closedAt:T0()+2*D, last:48, lossTag:"noise",
      events:[ev("entry",{qty:100, price:50, stop:48}, 0), ev("close",{qty:100, price:48}, 2)]});
    root = { v:4, active:"Main", order:["Main"], groups:{}, defs:{lossTags:[{v:"violation", t:"Rule Violation"}, {v:"late", t:"Late entry"}]},
             portfolios:{ Main:{ cashFlows:[], settings:defaults().settings, trades:[c] } } };
    normalize();
    check("noise on because used", root.defs.builtins.noise, true);
    // v1's third tag, in use but never stored, comes back as an ordinary tag rather than retired.
    const inv = trade({status:"closed", closedAt:T0()+2*D, last:48, lossTag:"invalidation",
      events:[ev("entry",{qty:100, price:50, stop:48}, 0), ev("close",{qty:100, price:48}, 2)]});
    root = { v:1, active:"Main", order:["Main"], groups:{}, portfolios:{ Main:{ cashFlows:[], settings:defaults().settings, trades:[inv] } } };
    normalize();
    check("Thesis broken restored", lossTags().map(o=>o.t), ["Rule violation", "Thesis broken"]);
    root = { v:4, active:"Main", order:["Main"], groups:{}, defs:{lossTags:[{v:"violation", t:"Rule Violation"}, {v:"late", t:"Late entry"}]},
             portfolios:{ Main:{ cashFlows:[], settings:defaults().settings, trades:[c] } } };
    normalize();
    check("built-in absorbed from the user list", root.defs.lossTags.map(o=>o.v), ["late"]);
    check("offered: built-ins then user's", lossTags().map(o=>o.v), ["noise","violation","late"]);
    // A typed tag that slugs to a built-in key gets its own key instead.
    root.tab = "settings"; render();
    $("s_lossTags").value = "Late entry\nNoise"; $("s_lossTags").dispatchEvent(new Event("change"));
    check("typed Noise kept separate", root.defs.lossTags.map(o=>o.v), ["late","noise-own"]);
    // The tiles live on Statistics only now, which needs two trades to draw; read the tile row direct.
    const tiles = () => { const d = document.createElement("div");
      d.innerHTML = statsHtml(bookStats(state.trades.filter(t=>t.status==="closed")));
      return [...d.querySelectorAll(".metric .k")].map(k=>k.textContent); };
    check("both tiles shown", ["Noise stopouts","Rule violations"].every(k=>tiles().indexOf(k)>=0), true);
    root.defs.builtins.noise = false;
    check("noise tile hidden when off", tiles().indexOf("Noise stopouts")>=0, false);
  },

  /* Binary colour, gray inside the scratch band (-0.05R to +0.10R by default). */
  colours(){
    book();
    check("scratch is gray", [clsR(0.05), clsR(-0.04), clsR(0.10)], ["flat","flat","flat"]);
    check("outside is green or red", [clsR(0.5), clsR(-0.5), clsR(0.11)], ["pos","neg","pos"]);
    root.ui.colourGrade = false;
    check("colour off is plain", clsR(0.5), "");
    root.ui.colourGrade = true;
  },

  /* Average until the position has been added to or trimmed, break-even after. */
  avgVsBe(){
    const t = trade({events:[ev("entry",{qty:10, price:10, stop:9})]});
    book([t]);
    let d = derive(t);
    check("untouched says average", avgOrBe(t, d), "average <b>$10.00</b>");
    check("buy 10 at $20 previews break-even $15", /break-even <b>\$15\.00<\/b>/.test(addNote(t, d, 20, 10, "Trading")), true);
    t.events.push(ev("trim", {qty:5, price:12}, 1)); d = derive(t);
    // 5 left at avg 10 with $10 banked: break-even 10 - 10/5 = 8
    check("trimmed says break-even", avgOrBe(t, d), "break-even <b>$8.00</b>");
  },

  /* Labels in the dense places carry their explainer as a mouseover. */
  tips(){
    const t = trade({events:[ev("entry",{qty:100, price:50, stop:48})]});
    book([t]); root.tab = "portfolio"; render();
    const th = [...document.querySelectorAll("#openTrades th")].find(x=>x.textContent==="Cash at risk");
    check("column header has its explainer", !!(th && th.title && th.classList.contains("tipped")), true);
  },

  /* "Stops loaded" pads a position's Stop button with blank rows, and nothing else. */
  stopsLoaded(){
    const t = trade({events:[ev("entry",{qty:100, price:50, stop:48})]});
    book([t]); render();
    check("default is 1", root.ui.stopCount, 1);
    root.ui.stopCount = 3;
    stopUI(t.id);
    const rows = readStopRows();
    check("3 rows, current stop first", rows, [{q:"", p:"48"}, {q:"", p:""}, {q:"", p:""}]);
    submitModal();
    check("blank rows dropped on save", derive(t).stops, [{qty:null, price:48}]);
    // The group Stop button ignores it.
    group([["A", 100000, [trade({gid:"gs", events:[ev("entry",{qty:100, price:50, stop:null})]})]]]);
    root.ui.stopCount = 3;
    gStopUI("gs");
    check("group stop ignores it", readStopRows().length, 1);
    closeModal();
  },

  /* Buying power: cash accounts at cost, margin accounts at the mark. */
  buyingPowerBasis(){
    const t = trade({last:60, events:[ev("entry",{qty:100, price:50, stop:48})]});
    const pf = book([t]);
    check("cash account uses cost (100 x 50)", bpUsed("Trading"), 5000);
    pf.settings.marginOn = true; pf.settings.marginX = 2;
    check("margin account uses the mark (100 x 60)", bpUsed("Trading"), 6000);
  },

  /* The book is initial capital plus every record; adjustments match the broker. */
  initialCapital(){
    const c = trade({status:"closed", closedAt:T0()+3*D, last:65, events:[ev("entry",{qty:100, price:50, stop:48}, 0), ev("close",{qty:100, price:65}, 3)]});
    const o = trade({last:22, events:[ev("entry",{qty:200, price:20, stop:19}, 4)]});
    const pf = book([c, o], {initialCapital:94734.56});
    pf.cashFlows.push({type:"deposit", amount:5000, ts:T0(), aumAfter:0});
    // 94,734.56 + 5,000 deposited + 1,500 realised
    check("book from records", bookOf("Trading"), 101234.56);
    // cash = book less the 200 x 20 the open position cost
    check("app cash", appCash("Trading"), 97234.56);
    root.tab = "portfolio"; render();
    openCash("Trading", "adjust"); $("adjBroker").value = "97234.59"; submitModal();
    check("broker cash 0.03 higher adjusts by +0.03", [pf.cashFlows[1].type, pf.cashFlows[1].amount, bookOf("Trading")], ["adjust", 0.03, 101234.59]);
    undoCash("Trading", 1);
    check("adjustment removable", bookOf("Trading"), 101234.56);
  },

  /* Estimated tax: FIFO lots, holding period, shorts, wash sales, netting, the disclaimer. */
  tax(){
    const d = s => new Date(s+"T12:00:00").getTime();
    const E = (type, qty, price, s) => ({type, qty, price, stop: type==="entry" ? price*0.9 : undefined, ts:d(s)});
    const T = (ticker, side, events, status) => trade({ticker, side, status:status||"closed", events, last:events[events.length-1].price, closedAt:events[events.length-1].ts});
    const year = () => taxReport(2026).Trading;
    const pf = book([
      T("AAA", 1, [E("entry",100,50,"2026-03-01"), E("close",100,60,"2026-05-01")]),      // ST +1,000
      T("BBB", 1, [E("entry",100,20,"2025-01-10"), E("close",100,30,"2026-03-01")])       // LT +1,000
    ], {taxOn:true});
    check("ST 1,000 at 22% + LT 1,000 at 15%", [year().st, year().lt, year().tax], [1000, 1000, 370]);
    pf.trades.push(T("CCC", 1, [E("entry",100,50,"2026-06-01"), E("close",100,40,"2026-06-10")]));   // -1,000
    check("a loss nets against short-term", [year().st, year().tax], [0, 150]);
    pf.trades.push(T("CCC", 1, [E("entry",100,42,"2026-06-20")], "open"));
    check("bought back in 10 days: loss disallowed", [year().st, year().washed], [1000, 1000]);
    pf.trades[3].events.push(E("close",100,45,"2026-07-01")); pf.trades[3].status = "closed";
    // replacement gains 300 on price, less the 1,000 carried into its basis: -700
    check("replacement sold: the loss returns", [year().st, Math.round(year().tax*100)/100], [300, 216]);
    book([T("BBB", 1, [E("entry",100,20,"2025-01-10"), E("close",100,30,"2026-03-01")]),
          T("CCC", 1, [E("entry",100,50,"2026-06-01"), E("close",100,40,"2026-06-10")])], {taxOn:true});
    check("short-term loss nets against long-term gain", year().tax, 0);
    book([T("SSS", -1, [E("entry",100,50,"2025-01-01"), E("close",100,40,"2026-02-01")]),
          T("FFF", 1, [E("entry",100,10,"2026-01-05"), E("add",100,20,"2026-02-05"), E("trim",100,25,"2026-03-05")], "open")]);
    // the short is short-term after 13 months; the trim sells the $10 lot first: 1,000 + 1,500
    check("shorts short-term, trims FIFO", [year().st, year().lt], [2500, 0]);

    // The disclaimer: Cancel leaves it off; Accept records when; later accounts skip it; a typed flag fails.
    book(); root.portfolios.Two = defaults(); root.order.push("Two"); normalize(); root.tab = "settings"; render();
    const tick = () => { $("s_taxOn").checked = true; $("s_taxOn").dispatchEvent(new Event("change")); };
    tick(); closeModal(); render();
    check("cancel leaves it off", [!!root.portfolios.Trading.settings.taxOn, !!root.taxAck], [false, false]);
    tick(); submitModal();
    check("accept switches it on and records when", [taxOn("Trading"), !!(root.taxAck && root.taxAck.at && root.taxAck.k)], [true, true]);
    switchTab("Two"); root.tab = "settings"; render(); tick();
    check("next account needs no second accept", [taxOn("Two"), $("modal").style.display === "flex"], [true, false]);
    root.taxAck = {at:"2026-01-01", k:"true"};
    check("a hand-typed acceptance is refused", taxAccepted(), false);
  },

  /* Every show/hide item matches something on its panel, hides when off and shows when on. A
     tag mistyped in a renderer, or a registry entry nothing carries, fails here by name. */
  panels(){
    const t = o => trade(Object.assign({concept:"x", plan:{cutIf:"c"}, notes:"n", aptr:5, checks:[true,true,true,true]}, o));
    const pf = book([
      t({events:[ev("entry",{qty:100, price:50, stop:48}, 15)]}),
      t({status:"closed", closedAt:T0()+18*D, last:48, lossTag:"noise", events:[ev("entry",{qty:100, price:50, stop:48}, 15), ev("close",{qty:100, price:48}, 18)]}),
      t({status:"closed", closedAt:T0()+19*D, last:55, events:[ev("entry",{qty:100, price:50, stop:48}, 16), ev("close",{qty:100, price:55}, 19)]})
    ], {taxOn:true});
    root.defs.builtins.noise = true;
    const at = new Date().toISOString(); root.taxAck = {at, k:ackCode(at)};
    rowOpen[pf.trades[0].id] = true;
    const tab = k => /^p[rds]-/.test(k) ? "portfolio" : k.startsWith("ct-") ? "tally" : /^s[tc]-/.test(k) ? "charts" : k.startsWith("nt-") ? "new" : "portfolio";
    const live = item => [...document.querySelectorAll(item[2] || ".v-"+item[0])].filter(e=>e.closest(".tabpane.on, #topbar"));
    const paint = k => { root.tab = tab(k); render(); if(k.startsWith("fc-")){ $("fc_price").value = "50"; $("fc_stop").value = "48"; renderFastCalc(); } };
    SHOWABLE.flatMap(([,items])=>items).forEach(item=>{
      const k = item[0];
      // An opt-in part shows when shown; any other when not hidden.
      root.ui.hidden = {}; root.ui.shown = SHOW_OPTIN.has(k) ? {[k]:true} : {}; paint(k);
      const on = live(item);
      check("show "+k+": matches and visible", on.length>0 && on.some(e=>getComputedStyle(e).display!=="none"), true);
      if(SHOW_OPTIN.has(k)) root.ui.shown = {}; else root.ui.hidden[k] = true;
      paint(k);
      check("show "+k+": hidden when off", live(item).every(e=>getComputedStyle(e).display==="none"), true);
    });
    root.ui.hidden = {}; root.ui.shown = {};
    rowOpen = {};
  },

  /* Closed Trades: newest close first, a read-only log, delete only in the gear, dates and fills,
     the review fixed at 30 days, one period over both tabs, and group R never summed. */
  closedPass(){
    const mk = (tk, o, c, extra) => trade(Object.assign({ticker:tk, status:"closed", closedAt:T0()+c*D, last:55,
      events:[ev("entry",{qty:100, price:50, stop:48}, o), ev("close",{qty:100, price:55}, c)]}, extra||{}));
    const tks = () => [...$("closedTbl").rows].filter(r=>r.querySelector("td.tickcell"))
      .map(r=>r.querySelector("td.tickcell").textContent.replace(/[^A-Z]/g,""));
    // AAA ran longest: opened first, closed last. In opened order it sat at the bottom.
    const A = mk("AAA", 0, 10), B = mk("BBB", 2, 4), C = mk("CCC", 5, 6);
    book([C, B, A]); root.tab = "tally"; render();
    check("newest close first", tks(), ["AAA","CCC","BBB"]);
    check("no tile row on Closed Trades", $("stats"), null);
    check("no delete on the row", $("closedTbl").querySelector("button.danger"), null);
    toggleLog(A.id);
    check("log is read-only", !!$("log_"+A.id).querySelector("input, [onclick*='EventDate']"), false);
    gearUI(A.id);
    const del = [...$("modalBody").querySelectorAll("button.danger")].find(b=>b.textContent==="Delete trade");
    check("delete is in the gear", !!del, true);
    if(del) del.click();
    check("deleted, gear closed", [state.trades.some(t=>t.id===A.id), $("modal").style.display], [false, "none"]);

    // 100 @ 50 and 100 @ 52 in: avg entry 51. 100 @ 55 and 100 @ 57 out: avg exit 56.
    const F = trade({ticker:"FFF", status:"closed", closedAt:T0()+9*D, last:57,
      events:[ev("entry",{qty:100, price:50, stop:48}, 1), ev("add",{qty:100, price:52}, 2),
              ev("trim",{qty:100, price:55}, 5), ev("close",{qty:100, price:57}, 9)]});
    book([F]); root.tab = "tally"; render();
    const cell = k => $("closedTbl").querySelector("td.v-ct-"+k).textContent;
    check("opened, closed, days", [cell("opened"), cell("closed"), cell("days")], [shortDate(T0()+D), shortDate(T0()+9*D), "8"]);
    check("avg entry, avg exit", [cell("entry"), cell("exit")], [fmtP(51), fmtP(56)]);
    // Re-dating the close from the gear has to move the trade's close date with it.
    editEvent(F.id, F.events.length-1); $("m_date").value = dateVal(T0()+12*D); submitModal(); closeModal();
    check("close date follows the re-dated close", dayOf(F.closedAt), dayOf(T0()+12*D));
    // Never a negative duration: the gear is the one place a date changes, and it refuses an entry
    // dated after the close and a close (or any later transaction) dated before the entry.
    const before = F.events.map(e=>e.ts), refused = (i, day) => {
      editEvent(F.id, i); $("m_date").value = dateVal(T0()+day*D); submitModal();
      const err = $("m_err").textContent; closeModal(); return !!err;
    };
    check("entry after the close refused", refused(0, 13), true);
    check("close before the entry refused", refused(F.events.length-1, 0), true);
    check("trim before the entry refused", refused(2, 0), true);
    check("refusals change nothing", [F.events.map(e=>e.ts), dayOf(F.closedAt)], [before, dayOf(T0()+12*D)]);
    check("opened on or before closed", stats(F).openTs <= stats(F).endTs, true);

    // A fixed one-month post-mortem. The old setting is dropped on load and changes nothing.
    const n = new Date(), ago = k => new Date(n.getFullYear(), n.getMonth(), n.getDate()-k, 12).getTime();
    book([]); root.defs.reviewDays = 5; normalize();
    check("review setting gone", root.defs.reviewDays === undefined, true);
    check("due at 30 days, not 29", [reviewDue(mk("R", 0, 0, {closedAt:ago(29)})), reviewDue(mk("R", 0, 0, {closedAt:ago(30)}))], [false, true]);

    // 90 days is today and the 89 before it. YTD starts on 1 January.
    book([mk("OLD",0,0,{closedAt:ago(95)}), mk("NEW",0,0,{closedAt:ago(5)}), mk("EDG",0,0,{closedAt:ago(89)}),
          mk("LYR",0,0,{closedAt:new Date(n.getFullYear()-1, 11, 31, 12).getTime()})]);
    root.tab = "tally";
    const per = p => { root.ui.period = p; render(); return tks().sort(); };
    check("all", per("all"), ["EDG","LYR","NEW","OLD"]);
    check("last 90 days", per("90d"), ["EDG","NEW"]);
    check("Statistics cut the same", chartTrades().map(t=>t.ticker).sort(), ["EDG","NEW"]);
    check("YTD drops last year", per("ytd").indexOf("LYR"), -1);
    check("one picker on each tab", document.querySelectorAll(".periodPick select").length, 2);
    root.ui.period = "all";

    // Two accounts, each lose exactly 1R of their own: $1,000 of 1,000 and $500 of 500. Summed it
    // would read -2R, which is no account's result.
    const leg = rU => trade({gid:"g1", ticker:"GRP", status:"closed", closedAt:T0()+3*D, rUnit:rU, last:48,
      events:[ev("entry",{qty:rU/2, price:50, stop:48}, 0), ev("close",{qty:rU/2, price:48}, 3)]});
    group([["A1", 100000, [leg(1000)]], ["B1", 50000, [leg(500)]]]);
    root.tab = "tally"; render();
    const sm = $("closedSummary").textContent;
    check("group header: each account's R, not the sum", [sm.split(fmtR(-1)).length-1, sm.indexOf(fmtR(-2))>=0], [2, false]);
    check("no delete on the group line", $("closedTbl").rows[1].querySelector("button.danger"), null);
    check("whole-trade delete inside the expansion", !!$("log_g1").querySelector("button.danger"), true);
  },

  /* Statistics: the equity curve is the book, legacy setups split by name, the stale parts gone. */
  statsPass(){
    // $100,000 initial, $5,000 deposited on day 3, a close for +$700 (100 x 7) and a trim on a
    // still-open trade for +$200 (50 x 4): the book is $105,900.
    const c = trade({status:"closed", closedAt:T0()+6*D, last:57, concept:"Breakout", legacySetup:true, checks:[true,true,true,true],
      events:[ev("entry",{qty:100, price:50, stop:48}, 4), ev("close",{qty:100, price:57}, 6)]});
    const o = trade({events:[ev("entry",{qty:100, price:50, stop:48}, 1), ev("trim",{qty:50, price:54}, 8)]});
    const pf = book([c, o], {initialCapital:100000});
    pf.cashFlows = [{type:"deposit", amount:5000, ts:T0()+3*D}];
    const BC = bookCurve("Trading", null);
    check("book is 105,900", bookOf("Trading"), 105900);
    check("curve opens on initial capital", BC.eq[0].y, 100000);
    check("curve ends on the book", BC.eq[BC.eq.length-1].y, bookOf("Trading"));
    // From day 5 on: the deposit folds into the opening figure, both realisations fall inside.
    const BP = bookCurve("Trading", T0()+5*D);
    check("period opens on the book at its start", BP.base, 105000);
    check("P/L % over the period", BP.pct[BP.pct.length-1].y, 900/105000*100);

    const c2 = trade({status:"closed", closedAt:T0()+7*D, last:47, concept:"Pullback", legacySetup:true, checks:[true,true,true,true],
      events:[ev("entry",{qty:100, price:50, stop:48}, 5), ev("close",{qty:100, price:47}, 7)]});
    const c3 = trade({status:"closed", closedAt:T0()+8*D, last:52, concept:"Breakout",
      events:[ev("entry",{qty:100, price:50, stop:48}, 6), ev("close",{qty:100, price:52}, 8)]});
    book([c, c2, c3]); root.defs.setups = ["Breakout"]; root.tab = "charts"; render();
    const keys = [...$("conceptTbl").rows].slice(1).map(r=>r.cells[0].textContent.replace(/\s*small n$/,""));
    check("legacy split by original name", keys.sort(), ["Breakout","Legacy: Breakout","Legacy: Pullback"]);
    check("no Planned at entry tile", $("stats2").textContent.indexOf("Planned at entry"), -1);
    check("duplicate P/L charts gone", [$("plTrades"), $("plTime")], [null, null]);
  },

  /* Unrealized gains are opt-in; the noise check is gone; anything outside fuzziness is amber. */
  unrealNoiseFuzz(){
    // 100 @ 50, marked at 53: $300 open.
    const t = trade({aptr:3, last:53, events:[ev("entry",{qty:100, price:50, stop:48})]});
    book([t]); root.tab = "portfolio"; render();
    const tile = () => [...document.querySelectorAll("#pane-portfolio .metric")].find(m=>m.querySelector(".k").textContent==="Unrealized gains");
    check("unrealized off by default", [root.ui.unrealOn, !!tile()], [false, false]);
    root.tab = "settings"; render();
    $("s_unrealOn").checked = true; $("s_unrealOn").dispatchEvent(new Event("change"));
    root.tab = "portfolio"; render();
    check("switched on in Settings", [root.ui.unrealOn, tile() && tile().querySelector(".v").textContent], [true, fmt$(300)]);

    check("noise check gone", [$("s_noiseOn"), $("s_aptrFloor"), typeof aptrAudit], [null, null, "undefined"]);
    root.defs.aptrFloor = 1.5; root.portfolios.Trading.settings.noiseOn = true; normalize();
    check("its settings dropped on load", [root.defs.aptrFloor === undefined, root.portfolios.Trading.settings.noiseOn === undefined], [true, true]);
    rowOpen[t.id] = true; render();
    check("daily vol states the movement only", document.querySelector(".v-pd-vol .v").textContent, "3%");
    rowOpen = {};

    // Tier A is $500 at $2 a share: 250 shares is on budget, 300 is 0.60R, 20% over.
    book([], {minAllocOn:true, minAlloc:2}); root.tab = "new"; render();
    const nt = q => { setNT("X", "50", "48", q); newTradeCal(); };
    const riskTile = () => [...$("nt_calsub").querySelectorAll(".metric")].find(m=>m.querySelector(".k").textContent==="Risk taken").querySelector(".v");
    const isAmber = el => /--amber/.test(el.getAttribute("style")||"");
    nt("250");
    check("on budget: not amber", [isAmber(riskTile()), isAmber($("nt_calans").querySelector("b"))], [false, false]);
    nt("300");
    check("outside fuzziness: amber", [isAmber(riskTile()), isAmber($("nt_calans").querySelector("b")), $("nt_warn").getAttribute("style").indexOf("--amber")>=0], [true, true, true]);
    // 10 x $50 is 0.5% of $100,000, under the 2% minimum.
    nt("10");
    const cost = [...$("nt_calsub").querySelectorAll(".metric")].find(m=>m.querySelector(".k").textContent==="Cost").querySelector(".v");
    check("under the minimum: cost amber", isAmber(cost), true);

    // Fast calc: B is 125 shares, $6,250, 6.25% -- under a 7% minimum by more than fuzziness.
    book([], {minAllocOn:true, minAlloc:7}); root.tab = "new"; render();
    $("fc_price").value = "50"; $("fc_stop").value = "48"; renderFastCalc();
    const cellB = $("fc_ans").querySelector('.fccell[data-tier="2"] .n');
    check("under-min size amber", [cellB.textContent, /--amber/.test(cellB.getAttribute("style"))], ["125", true]);
    clearFields();

    // A group member under its minimum is named, in amber.
    group([["Trading", 100000], ["Small", 37100]], {minAllocOn:true, minAlloc:40});
    root.tab = "new"; render();
    setNT("GRP", "50", "48", ""); renderGroupNewTrade();
    const line = [...$("nt_vol").querySelectorAll("span")].find(sp=>sp.textContent.startsWith("Under the minimum allocation"));
    check("group under-min line", !!line && /--amber/.test(line.getAttribute("style")) && line.textContent.indexOf("Trading")>=0, true);
    clearFields();
  },

  /* A book from anywhere else can't run code, a bad file can't replace the book, two tabs can't
     overwrite each other, the key stays out of backups, and typed text survives a redraw. */
  safety(){
    const lose = (o) => trade(Object.assign({status:"closed", closedAt:T0()+2*D, last:48,
      events:[ev("entry",{qty:100, price:50, stop:48}, 0), ev("close",{qty:100, price:48}, 2)]}, o||{}));
    // Loss tags are text, never markup.
    const L = lose();
    book([L]); root.defs.lossTags = [{v:'x"><b>', t:"<b>bold</b>"}]; root.tab = "tally"; render();
    const opt = [...$("closedTbl").querySelectorAll("select option")].find(o=>o.textContent.indexOf("bold")>=0);
    check("loss tag shown as text", [opt && opt.textContent, $("closedTbl").querySelectorAll("select b").length], ["<b>bold</b>", 0]);

    // IDs that could close a handler's quote are replaced; a group's legs keep one shared gid.
    const a = lose({id:"a');x('", gid:"g'1"}), b = lose({id:"9", gid:"g'1"});
    group([["A1", 100000, [a]], ["B1", 100000, [b]]]);
    check("unsafe ids replaced", [SAFE_ID.test(a.id), b.id, SAFE_ID.test(a.gid), a.gid===b.gid], [true, "9", true, true]);

    // A file that fails half way leaves the book exactly as it was, unsaved.
    const keepT = lose({ticker:"KEEP"});
    book([keepT]); root.finnhub = "KEY";
    let saves = 0; const realSave = save; save = () => { saves++; return true; };
    // A book that cannot be drawn: the first render after it goes in throws.
    $("io").value = JSON.stringify({active:"A", portfolios:{A:{settings:{}, trades:[]}}});
    const realRender = render; let once = true;
    render = () => { if(once){ once = false; throw new Error("cannot draw"); } return realRender(); };
    try{ applyImport(); } finally { render = realRender; }
    check("failed import changes nothing", [state.trades.map(t=>t.ticker), saves, /nothing was imported/.test($("io_err").textContent)], [["KEEP"], 0, true]);
    // A good file goes in, and a backup without the key keeps this browser's key.
    $("io").value = JSON.stringify({active:"B", finnhub:"", portfolios:{B:{settings:defaults().settings, trades:[], cashFlows:[]}}});
    applyImport();
    save = realSave;
    check("good import, key kept", [root.active, root.finnhub], ["B", "KEY"]);
    check("backups leave the key out", JSON.parse(bookJson()).finnhub, "");

    // A save in another tab replaces this tab's copy; this tab stays where it was looking.
    book([keepT]); root.tab = "charts";
    const other = JSON.parse(JSON.stringify(root)); other.tab = "portfolio";
    other.portfolios.Trading.trades.push(lose({ticker:"OTHER"}));
    window.dispatchEvent(new StorageEvent("storage", {key:KEY, newValue:JSON.stringify(other)}));
    check("other tab's save loaded", [state.trades.map(t=>t.ticker).sort(), root.tab], [["KEEP","OTHER"], "charts"]);

    // A number too large for a double is Infinity to parseFloat, and Infinity passed every "> 0"
    // test. Number fields blank it themselves; the text money fields did not.
    const o = trade({events:[ev("entry",{qty:100, price:50, stop:48})]});
    book([o]); root.tab = "settings"; render();
    $("aum").value = "9".repeat(400); $("aum").dispatchEvent(new Event("change"));
    check("infinite initial capital refused", root.portfolios.Trading.settings.initialCapital, 100000);

    // Notes and the review save when the box is left.
    const N = lose();
    book([N]); root.tab = "tally"; render(); toggleLog(N.id);
    $("note_"+N.id).value = "typed"; $("note_"+N.id).dispatchEvent(new Event("change"));
    $("rev_"+N.id).value = "a month on"; $("rev_"+N.id).dispatchEvent(new Event("change"));
    check("notes and review kept on leaving the box", [N.notes, N.review30], ["typed", "a month on"]);

    // The ledger is every transaction: trades and cash, the cash adjustment tagged.
    const pf = book([o]);
    pf.cashFlows = [{type:"deposit", amount:5000, ts:T0()+D}, {type:"adjust", amount:-0.37, note:"broker", ts:T0()+2*D}];
    root.tab = "audit"; render();
    const cells = [...$("ledger").querySelectorAll("tr")].map(r=>r.textContent);
    check("ledger has cash", [cells.some(c=>/deposit/.test(c)), cells.some(c=>/adjustment/.test(c) && /Adj\./.test(c)), $("auditSummary").textContent],
      [true, true, "3 transactions · 1 adjusted"]);

    // A background tab spends no API calls.
    let polled = 0; const realRefresh = refreshMarks; refreshMarks = () => { polled++; };
    // Polling also waits out a focused field, so focus goes somewhere that is not one.
    const parked = document.createElement("button"); document.body.appendChild(parked); parked.focus();
    root.finnhub = "KEY"; Object.defineProperty(document, "hidden", {value:true, configurable:true});
    pollMarks();
    // Visible, said outright: the preview pane itself may be in the background while this runs.
    Object.defineProperty(document, "hidden", {value:false, configurable:true});
    pollMarks();
    delete document.hidden;
    refreshMarks = realRefresh; root.finnhub = ""; parked.remove();
    check("no polling while hidden", polled, 1);

    // builtinTags loads a v1 book that restores Thesis broken; that must not reach the defaults.
    check("defaults never edited by a load", [DEFS_DEFAULT.lossTags.length, DEFS_DEFAULT.setups.length], [0, 0]);
    book([]);
    check("a new book starts with no tags of its own", root.defs.lossTags, []);

    const csp = document.querySelector('meta[http-equiv="Content-Security-Policy"]');
    check("policy: Finnhub only", !!csp && /connect-src https:\/\/finnhub\.io;/.test(csp.content) && /default-src 'none'/.test(csp.content), true);
  },

  /* Screen readers: names on every control, state on every toggle, dialogs that behave. */
  a11y(){
    const c = trade({status:"closed", closedAt:T0()+2*D, last:48, events:[ev("entry",{qty:100, price:50, stop:48}, 0), ev("close",{qty:100, price:48}, 2)]});
    const o = trade({events:[ev("entry",{qty:100, price:50, stop:48})]});
    book([c, o, trade({status:"closed", closedAt:T0()+4*D, last:55, events:[ev("entry",{qty:100, price:50, stop:48}, 3), ev("close",{qty:100, price:55}, 4)]})]);
    const vis = el => !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length);
    const named = el => !!(el.getAttribute("aria-label") || (el.id && document.querySelector('label[for="'+el.id+'"]')) || el.closest("label"));
    for(const tb of ["portfolio","new","tally","charts","audit","settings","data"]){
      root.tab = tb; render();
      if(tb==="tally") toggleLog(c.id);
      if(tb==="portfolio"){ rowOpen[o.id] = true; render(); }
      if(tb==="new"){ setNT("X", "50", "48", ""); newTradeCal(); }
      const bare = [...document.querySelectorAll("button")].filter(vis).filter(b=>!/[A-Za-z0-9]/.test(b.textContent) && !b.getAttribute("aria-label"));
      const unnamed = [...document.querySelectorAll("input,select,textarea")].filter(vis).filter(e=>!named(e)).map(e=>e.id||e.tagName);
      check(tb+": symbol buttons named", bare.length, 0);
      check(tb+": every field named", unnamed, []);
    }
    rowOpen = {};
    root.tab = "tally"; render();
    const cur = document.querySelector('#sectabs button[aria-current="page"]');
    check("open tab marked, count spoken", cur && cur.getAttribute("aria-label"), "Closed Trades, 2 closed");
    toggleLog(c.id);
    check("expand state", $("tgl_"+c.id).getAttribute("aria-expanded"), "true");

    root.tab = "settings"; render();
    const fz = $("s_fuzz"), tipEl = fz.getAttribute("aria-describedby") && $(fz.getAttribute("aria-describedby"));
    check("explainer is the field's description", [!!tipEl && /suggested size/.test(tipEl.textContent),
      document.querySelector('label[for="s_fuzz"] .info').getAttribute("aria-hidden")], [true, "true"]);

    root.tab = "portfolio"; render();
    const gearBtn = [...document.querySelectorAll("#pane-portfolio button")].find(b=>b.getAttribute("aria-label")==="History and corrections");
    gearBtn.focus(); gearBtn.click();
    check("dialog announced", document.querySelector(".modalcard").getAttribute("role"), "dialog");
    closeModal();
    check("focus back on the gear", document.activeElement === gearBtn, true);

    root.tab = "charts"; render();
    check("charts are labelled pictures", [$("eqCurve").getAttribute("role"), /^Equity curve, from /.test($("eqCurve").getAttribute("aria-label"))], ["img", true]);

    // The group's per-account table: every Take box and Fill named, and gone once an account is in view.
    group([["A1", 100000], ["B1", 50000]]); root.tab = "new"; render();
    setNT("G", "50", "48", ""); newTradeCal();
    check("group fields named", [...$("nt_ladder").querySelectorAll("input")].filter(e=>!named(e)).length, 0);
    root.active = "A1"; render(); newTradeCal();
    check("group table cleared in an account", $("nt_ladder").innerHTML, "");
    clearFields();
  },

  /* Dividends in the estimated tax: a long's is qualified (long-term rate) only when the company
     says so and the shares were held more than 60 of the 121 days around the ex-date, lot by lot;
     otherwise ordinary (short-term rate). A short's comes off its short-term gain. */
  taxDividends(){
    const d = s => new Date(s+"T12:00:00").getTime();
    const E = (type, qty, price, s) => ({type, qty, price, stop: type==="entry" ? price*0.9 : undefined, ts:d(s)});
    const V = (ps, s, nq) => Object.assign({type:"div", ps, ts:dayOf(d(s))}, nq ? {nq:true} : {});
    const T = (ticker, side, events) => trade({ticker, side, status:"closed", events, last:10, closedAt:events[events.length-1].ts});
    const ts = [
      // Jan 3 to the window's end, May 1: 119 days. Qualified, 100 x $1.
      T("QQQ", 1, [E("entry",100,50,"2026-01-02"), V(1,"2026-03-02"), E("close",100,50,"2026-06-01")]),
      // Apr 2 to Apr 20: 19 days. Ordinary, 100 x $0.50.
      T("OOO", 1, [E("entry",100,20,"2026-04-01"), V(0.5,"2026-04-10"), E("close",100,20,"2026-04-20")]),
      // Held long enough, but the company's dividend is not qualified: ordinary, 10 x $2.
      T("REIT", 1, [E("entry",10,30,"2026-01-02"), V(2,"2026-03-02",true), E("close",10,30,"2026-06-01")]),
      // A short pays 50 x $1.
      T("SSS", -1, [E("entry",50,40,"2026-05-01"), V(1,"2026-05-05"), E("close",50,40,"2026-05-10")]),
      // One lot, two sales: 40 sold Mar 10 (Feb 2 - Mar 10, 37 days, ordinary), 60 sold May 1 (89, qualified).
      T("PPP", 1, [E("entry",100,10,"2026-02-01"), V(1,"2026-03-02"), E("trim",40,10,"2026-03-10"), E("close",60,10,"2026-05-01")]),
      // Another year.
      T("OLD", 1, [E("entry",10,10,"2025-01-02"), V(5,"2025-06-02"), E("close",10,10,"2025-12-01")])
    ];
    const pf = book(ts, {taxOn:true});
    const at = new Date().toISOString(); root.taxAck = {at, k:ackCode(at)};
    let r = taxReport(2026).Trading;
    check("qualified 100 + 60, ordinary 50 + 20 + 40", [r.divQ, r.divO], [160, 110]);
    check("a short's dividend comes off ST", [r.st, r.lt], [-50, 0]);
    check("not netted against the ST loss: 160 at 15% + 110 at 22%", r.tax, 160*0.15 + 110*0.22);
    check("the year's own only (held all through its window: qualified)", [taxReport(2025).Trading.divQ, taxReport(2025).Trading.divO], [50, 0]);
    pf.cashFlows.push({type:"adjust", amount:5, note:"Dividend", ts:d("2026-07-01")});
    check("a broker-file dividend with no shares behind it: ordinary", taxReport(2026).Trading.divO, 115);
    root.tab = "portfolio"; render();
    check("on the tile", /Div \$275\.00/.test($("bookBar").textContent), true);

    // The line: Jul 2 - Aug 30 is 60 days, not more than 60, so ordinary; one more day qualifies.
    check("days held: not the day bought, the day sold", divDaysHeld(d("2026-07-01"), d("2026-08-30"), d("2026-05-11"), d("2026-09-08")), 60);
    book([T("B60", 1, [E("entry",10,10,"2026-07-01"), V(1,"2026-07-10"), E("close",10,10,"2026-08-30")]),
          T("B61", 1, [E("entry",10,10,"2026-07-01"), V(1,"2026-07-10"), E("close",10,10,"2026-08-31")])], {taxOn:true});
    root.taxAck = {at, k:ackCode(at)};
    check("60 days ordinary, 61 qualified", [taxReport(2026).Trading.divO, taxReport(2026).Trading.divQ], [10, 10]);

    // An open lot counts to today: bought 100 days ago, qualified already; bought 30 days ago, not yet.
    const now = Date.now(), long = trade({ticker:"LNG", events:[ev("entry",{qty:10, price:10, stop:9}, -80)]});
    long.events.push({type:"div", ps:1, ts:dayOf(now - 50*D)});
    const young = trade({ticker:"YNG", events:[ev("entry",{qty:10, price:10, stop:9}, -10)]});
    young.events.push({type:"div", ps:1, ts:dayOf(now - 20*D)});
    book([long], {taxOn:true}); root.taxAck = {at, k:ackCode(at)};
    check("open, held 100 days: qualified", taxReport(new Date(now - 50*D).getFullYear()).Trading.divQ, 10);
    book([young], {taxOn:true}); root.taxAck = {at, k:ackCode(at)};
    check("open, held 30 days: ordinary for now", taxReport(new Date(now - 20*D).getFullYear()).Trading.divO, 10);

    // The dialog's box: unticked stores non-qualified; the gear's edit can tick it back.
    const u = trade({ticker:"UI", events:[ev("entry",{qty:10, price:10, stop:9}, 0)]});
    book([u]);
    divUI(u.id);
    check("qualified by default", $("m_qual").checked, true);
    $("m_date").value = dateVal(T0() + 5*D); $("m_ps").value = "1"; $("m_qual").checked = false; submitModal(); closeModal();
    const i = u.events.findIndex(e=>e.type==="div");
    check("unticked: non-qualified", [u.events[i].nq, /non-qualified/.test(EVENT_DESC(u.events[i]))], [true, true]);
    editEvent(u.id, i);
    check("edit shows it", $("m_qual").checked, false);
    $("m_qual").checked = true; submitModal(); closeModal();
    check("ticked back", "nq" in u.events[i], false);
  },

  /* The broker file (thinkorswim Transaction History). A made-up file covering every kind of row:
     a price fix, a date fix, split fills under a cent, an order the app lacks on an open trade
     (an add and a trim), one with no trade, one the file lacks, a day with two round trips logged
     as one, a short, an option, a transfer each way, a dividend, an unknown row type. */
  csvAudit(){
    const day = (d, m) => new Date(dayOf(T0() + d*D) + 12*36e5 + (m||0)*6e4).toISOString();
    const row = (d, m, type, desc, amt, bal, misc, comm) => [day(d, m), type, desc, misc||0, comm||0, amt||0, bal==null ? 0 : bal].join(",");
    const text = "﻿Execution Time,Type,Description,Misc Fees,Commissions & Fees,Amount,Balance\n" + [
      row(0, -600, "BAL", "Cash balance at the start of business day", 0, 900),
      row(1, 0, "TRD", "BOT +10 AAA @10.00", -100, 800),
      row(0, 30, "CRC", '"Tfr SOME BANK, A NAME 100.0 US$"', 100, 999),        // listed late, stamped early
      row(1, 5, "TRD", "BOT +5 BBB @20", -100, 700),
      row(2, 0, "TRD", "SOLD -10 AAA @11.25", 112.5, 812.5, -0.01),
      row(2, 10, "TRD", "BOT +3 CCC @7.835", -23.5, 790),
      row(2, 11, "TRD", "BOT +5 CCC @7.835", -39.18, 750),                       // a minute later: one order
      row(3, 0, "TRD", "SOLD -10 DDD @50", 500, 1250),
      row(3, 5, "TRD", "SOLD -5 BBB @21", 105, 1355),
      row(4, 0, "TRD", "BOT +0.5 EEE @.82", -0.41, 1354),
      row(5, 0, "TRD", "BOT +2 CCC @8", -16, 1338),
      row(6, 0, "TRD", "SOLD -4 CCC @9", 36, 1374),
      row(6, 30, "TRD", "BOT +10 GGG @16.02", -160.2, 1214),
      row(6, 30, "TRD", "SOLD -10 GGG @16.015", 160.15, 1374),
      row(6, 31, "TRD", "BOT +10 GGG @16.035", -160.35, 1214),
      row(6, 300, "TRD", "SOLD -10 GGG @16.05", 160.5, 1374),
      row(7, 0, "TRD", "SOLD -1 XYZ 100 (Weeklys) 16 OCT 26 12 PUT @.42 CBOE", 42, 1415, -0.01, -0.65),
      row(8, 0, "CRC", "Tfr out", -50, 1365),
      row(8, 5, "DOI", "Qualified Dividend - SOMECO 0.39 US$", 0.39, 1365.39),
      row(7, 30, "TRD", "BOT +10 HHH @5", -50, 1365),                            // a round trip the app lacks
      row(8, 30, "TRD", "SOLD -10 HHH @6", 60, 1425),
      row(8, 40, "TRD", "SOLD -5 III @20", 100, 1525),                           // opens with a sell
      row(7, 50, "TRD", "BOT +5 JJJ @10", -50, 1475),
      row(8, 50, "TRD", "SOLD -8 JJJ @11", 88, 1563),                            // past zero
      row(8, 9, "JRN", "Something new", 0, 1365.39),
      row(9, -600, "BAL", "Cash balance at the start of business day", 0, 1234.5)
    ].join("\r\n") + "\r\n";

    check("quoted comma and quote", csvSplit('a,"b, c","x""y"\n'), [["a","b, c",'x"y']]);
    let threw = null;
    try{ parseBrokerCsv("Date,What\n1,2"); }catch(e){ threw = e.message; }
    check("not an export: refused", threw, "Not a thinkorswim transaction export.");

    const f = parseBrokerCsv(text);
    const cc = f.orders.find(o=>o.tk==="CCC");
    check("split fills are one order", [f.fills, f.orders.length, cc.qty, cc.fills, cc.price], [19, 18, 8, 2, 7.835]);
    check("fraction, no leading zero", (o=>[o.qty, o.price, o.dir])(f.orders.find(o=>o.tk==="EEE")), [0.5, 0.82, 1]);
    check("option counted, not read", [f.optRows, f.optCash, f.orders.some(o=>o.tk==="XYZ")], [1, 41.34, false]);
    check("stock fees", f.fees, -0.01);
    check("cash rows", f.cash.map(c=>[c.type, c.amount, c.note]),
      [["deposit",100,"Broker transfer"],["withdraw",50,"Broker transfer"],["adjust",0.39,"Dividend"]]);
    check("unknown row listed", f.unread.map(u=>u.type), ["JRN"]);
    check("final balance is the last row's", f.final, 1234.5);

    const trades = [
      trade({ticker:"AAA", status:"closed", closedAt:T0()+2*D, events:[ev("entry",{qty:10, price:10, stop:9}, 1), ev("close",{qty:10, price:11}, 2)]}),
      trade({ticker:"BBB", status:"closed", closedAt:T0()+4*D, events:[ev("entry",{qty:5, price:20, stop:19}, 1), ev("close",{qty:5, price:21}, 4)]}),
      trade({ticker:"CCC", events:[ev("entry",{qty:8, price:7.83, stop:7}, 2)]}),
      trade({ticker:"DDD", side:-1, events:[ev("entry",{qty:10, price:50, stop:52}, 3)]}),
      trade({ticker:"FFF", events:[ev("entry",{qty:2, price:30, stop:28}, 5)]}),
      trade({ticker:"GGG", status:"closed", closedAt:T0()+6*D, events:[ev("entry",{qty:10, price:16.04, stop:15}, 6), ev("close",{qty:10, price:16.05}, 6)]})
    ];
    book(trades);
    csvOn = {};
    const snap = JSON.stringify(root);
    const items = csvCompare(f, "Trading");
    const kinds = tk => items.filter(it=>it.tk===tk).map(it=>it.kind + (it.as ? ":" + it.as : "") + (csvIsOn(it) ? "*" : ""));
    check("price fix, ticked", kinds("AAA"), ["same", "fix*"]);
    check("a different day is a fix", [kinds("BBB"), items.find(it=>it.tk==="BBB" && it.kind==="fix").date], [["same","fix*"], true]);
    check("under a cent unticked; add and trim on the open trade", kinds("CCC"), ["sub", "add:add*", "add:trim*"]);
    check("a short's entry is a sell", kinds("DDD"), ["same"]);
    check("no trade at all: offered as a new one, ticked", kinds("EEE"), ["newtrade*"]);
    check("a round trip is one closed trade", [kinds("HHH"), (it=>[it.orders.map(x=>x.as), it.held])(items.find(it=>it.tk==="HHH"))], [["newtrade*"], [["entry","close"], 0]]);
    check("opening with a sell: offered unticked", [kinds("III"), items.find(it=>it.tk==="III").side], [["newtrade"], -1]);
    check("past zero stays flagged, the buy is offered", kinds("JJJ"), ["new", "newtrade*"]);
    check("not in the file: flagged only", kinds("FFF"), ["app"]);
    check("two round trips logged as one: no fixes", [kinds("GGG"), csvTickable(items.find(it=>it.tk==="GGG"))], [["clash"], false]);
    check("cash offered: transfers and dividend ticked, fees and options not",
      items.filter(it=>it.kind==="cash").map(it=>it.key.split("|")[0] + (it.note==="Dividend" ? "D" : "") + (csvIsOn(it) ? "*" : "")),
      ["f*", "f*", "fD*", "fees", "opt"]);
    csvProjected(f, "Trading");
    check("reading and projecting change nothing", JSON.stringify(root), snap);
    check("nothing applied without approval", [csvApply(f, "Trading", ()=>false), JSON.stringify(root)], [0, snap]);

    csvOn = {rem:true};
    const n = csvApply(f, "Trading", csvIsOn);
    check("approved rows applied", n, 11);
    const hhh = root.portfolios.Trading.trades.find(t=>t.ticker==="HHH");
    check("imported: closed, no stop, tier A, from the file", [hhh.status, hhh.events[0].stop, hhh.tier, hhh.src, hhh.events.every(e=>e.adj && e.src==="file"), derive(hhh).realized],
      ["closed", null, 1, "file", true, 10]);
    check("imported open trade", (t=>[t.status, derive(t).Q, t.last])(root.portfolios.Trading.trades.find(t=>t.ticker==="JJJ")), ["open", 5, 10]);
    check("the unticked short is not imported", root.portfolios.Trading.trades.some(t=>t.ticker==="III"), false);
    const aaa = trades[0].events[1];
    check("fix keeps what it was", [aaa.price, aaa.adj, aaa.src, aaa.was.price], [11.25, true, "file", 11]);
    check("date moved to the broker's", trades[1].events[1].ts, Date.parse(day(3, 5)));
    check("added in order, position right", [trades[2].events.map(e=>e.type), derive(trades[2]).Q], [["entry","add","trim"], 6]);
    check("cash now the broker's", appCash("Trading"), 1234.5);
    const again = csvCompare(f, "Trading");
    check("read again: nothing left to apply but what was declined",
      again.filter(it=>csvTickable(it)).map(it=>it.kind+":"+(it.note||it.tk)).sort(),
      ["cash:Broker fees", "cash:Option cash", "newtrade:III", "sub:CCC"]);
    check("ledger tags the cash adjustment", cashFlows("Trading").filter(x=>x.type==="adjust").map(x=>x.note), ["Dividend", "Match broker balance"]);

    // On screen: boxes named, Apply counts only ticked rows, and is off with none.
    book(JSON.parse(snap).portfolios.Trading.trades);
    csvLoad(text, "t.csv");
    root.tab = "audit"; render();
    const boxes = [...document.querySelectorAll("#csvOut input[data-k]")];
    const applyBtn = () => [...document.querySelectorAll("#csvOut button")].find(b=>/^Apply/.test(b.textContent));
    check("a box for every offer, each named", [boxes.length, boxes.filter(b=>!b.getAttribute("aria-label")).length], [15, 0]);
    check("apply counts ticked", applyBtn().textContent, "Apply 10");
    [...document.querySelectorAll("#csvOut input[data-k]:checked")].forEach(b=>csvTick(Object.assign(b, {checked:false})));
    check("apply off with nothing ticked", [applyBtn().textContent, applyBtn().disabled], ["Apply 0", true]);
    // The tag is split: whole, it would end the page script this file is compiled into.
    csvLoad(text.replace("Something new", "<scr"+"ipt>x</scr"+"ipt>").replace("+0.5 EEE", "+0.5 <i>z</i>"), "t.csv"); render();
    const html = $("csvOut").innerHTML;
    check("file text escaped", [html.indexOf("&lt;script&gt;") >= 0, html.indexOf("&lt;I&gt;Z") >= 0, /<i>z/i.test(html)], [true, true, false]);
    group([["A1", 100000], ["B1", 50000]]); root.tab = "audit"; render();
    check("group: pick the account", [...$("csvAcct").options].map(o=>o.value), ["A1", "B1"]);
    csvClear();
  },

  /* A hostile book: markup in every field that should be a number, in an event's type and in a
     timestamp. Nothing it carries may run, on render or on a click, and the numbers come out as
     numbers. Found in the pre-launch review (2026-11-04). */
  hostileNumbers(){
    window.__h = 0;
    const evil = n => '<img src=x onerror="window.__h+='+n+'">';
    const c = trade({ticker:"HOS", status:"closed", closedAt:T0()+3*D, events:[ev("entry",{qty:100, price:50, stop:48}, 0), ev("close",{qty:100, price:55}, 3)]});
    const o = trade({ticker:"OPN", events:[ev("entry",{qty:10, price:20, stop:19}, 1)]});
    book([c, o]);
    const bad = JSON.parse(JSON.stringify(root)), pf = bad.portfolios.Trading;
    pf.settings.tiers = [evil(1), "0.5", 0.25];
    pf.settings.rPct = evil(1); pf.settings.maxAlloc = evil(1); pf.settings.heatCap = evil(1); pf.settings.fuzz = "abc";
    pf.settings.maxAllocOn = "yes";
    const hc = pf.trades.find(t=>t.ticker==="HOS");
    hc.events.splice(1, 0, {type:"budget", mult:evil(1), ts:hc.events[0].ts+1});
    hc.events.push({type:evil(1), ts:hc.events[1].ts+2});
    hc.events.push({type:"stop", stop:evil(1), stops:[{qty:evil(1), price:"49"}, "junk"], ts:hc.events[0].ts+3});
    const tsT = JSON.parse(JSON.stringify(hc)); tsT.id = "tsx"; tsT.ticker = "TSX";
    tsT.events[0].ts = String(tsT.events[0].ts) + ');window.__h+=1;//';
    pf.trades.push(tsT);
    hc.closedAt = '1);window.__h+=1;//';
    hc.side = evil(1); hc.tier = evil(1); hc.rUnit = "1000"; hc.last = evil(1);
    pf.trades.push({id:"emptyx", ticker:"EMP", events:[]});
    pf.cashFlows = [{type:"deposit", amount:evil(1), ts:Date.now()}, {type:evil(1), amount:5, ts:Date.now()},
                    {type:"deposit", amount:"250", ts:String(T0()), note:"ok"}];
    bad.defs.scratchHi = evil(1);
    bad.ui.hidden = {"x}body{display:none": true, "pr-last": true}; bad.ui.period = evil(1); bad.fcTier = evil(1);
    root = bad; normalize();
    const p2 = root.portfolios.Trading, t2 = p2.trades.find(t=>t.ticker==="HOS");
    check("settings numbers are numbers, defaults where not", [p2.settings.tiers, p2.settings.rPct, p2.settings.maxAlloc, p2.settings.fuzz, p2.settings.maxAllocOn],
      [[1, 0.5, 0.25], 1, 25, 10, true]);
    check("unknown event type dropped, the rest numbers", [t2.events.map(e=>e.type), t2.events.find(e=>e.type==="budget").mult, t2.side, t2.tier, t2.rUnit],
      [["entry","budget","close","stop"], null, 1, 1, 1000]);
    check("a timestamp that is not a number drops its event, and a trade with no entry goes", p2.trades.some(t=>t.ticker==="TSX"), false);
    check("stop list cleaned", t2.events.find(e=>e.type==="stop").stops, [{qty:null, price:49}]);
    check("a trade with no events dropped", p2.trades.some(t=>t.ticker==="EMP"), false);
    check("cash: bad amounts and kinds dropped", p2.cashFlows.map(f=>[f.type, f.amount, typeof f.ts]), [["deposit", 250, "number"]]);
    check("defs, page settings", [root.defs.scratchHi, Object.keys(root.ui.hidden), root.ui.period, root.fcTier], [0.10, ["pr-last"], "all", 1]);
    // An image's onerror fires after the page is drawn, so what is checked is whether markup got in
    // at all, straight after each draw; a click handler runs at once, so the counter covers those.
    const imgs = () => document.querySelectorAll("img").length;
    let leaked = 0;
    for(const tb of ["portfolio","new","tally","charts","audit","settings","data"]){
      root.tab = tb; render(); leaked += imgs();
      if(tb==="new"){ setNT("X", "50", "48", ""); newTradeCal(); leaked += imgs(); }
      if(tb==="tally"){ toggleLog(t2.id); leaked += imgs();
        [...document.querySelectorAll("#closedTbl button.linkbtn")].forEach(b=>{ b.click(); closeModal(); }); }
    }
    gearUI(t2.id); leaked += imgs(); closeModal();
    check("no markup got onto the page, no handler ran", [leaked, window.__h], [0, 0]);
    clearFields();
  },

  /* The read-me: opens by itself once, then from Settings; says to set Settings up first. */
  readme(){
    book(); closeModal();
    check("a fresh book has not seen it", !!root.ui.readmeSeen, false);
    maybeReadme();
    check("opens on first visit", [$("modal").style.display, /Before you enter anything, set up Settings/.test($("modalBody").textContent)], ["flex", true]);
    check("no cancel, one button", [...$("modalBody").querySelectorAll("button")].map(b=>b.textContent), ["Got it"]);
    check("covers every tab", ["Portfolio","New Trade","Closed Trades","Statistics","Audit","Data","Settings","Calendar","Fast calc"]
      .filter(k=>$("modalBody").textContent.indexOf(k) < 0), []);
    closeModal();
    check("seen, even closed without the button", root.ui.readmeSeen, true);
    maybeReadme();
    check("not again", $("modal").style.display, "none");
    root.tab = "settings"; render();
    const btn = [...document.querySelectorAll("#pane-settings button")].find(b=>b.textContent==="Read me");
    btn.click();
    check("from Settings any time", $("modal").style.display, "flex");
    closeModal();
  },

  /* The ledger: its own card, collapsible and remembered, filtered by date, ticker, event, account
     and Adj. for a manual audit. */
  ledgerFilters(){
    const a = trade({ticker:"AAA", status:"closed", closedAt:T0()+3*D, events:[ev("entry",{qty:10, price:50, stop:48}, 1), ev("close",{qty:10, price:55}, 3)]});
    const b = trade({ticker:"BBB", events:[ev("entry",{qty:5, price:20, stop:19}, 2), ev("trim",{qty:2, price:22, adj:true, was:{type:"trim", qty:2, price:21}}, 4)]});
    const pf = book([a, b]);
    pf.cashFlows.push({type:"deposit", amount:500, ts:T0()+1*D, note:""}, {type:"adjust", amount:-0.03, ts:T0()+5*D, note:"fees"});
    root.tab = "audit"; ledgerClear(); render();
    const n = () => document.querySelectorAll("#ledger tr").length - 1;
    const sum = () => $("auditSummary").textContent;
    check("everything, newest first", [n(), sum()], [6, "6 transactions · 2 adjusted"]);
    check("its own card, apart from the broker file", [$("ledgerBox").closest(".card") !== $("csvOut").closest(".card"), $("ledgerBox").tagName], [true, "DETAILS"]);
    $("lg_tk").value = "aa"; renderLedger();
    check("ticker, any case", [n(), sum()], [2, "2 of 6 transactions"]);
    $("lg_tk").value = "cash"; renderLedger();
    check("cash by its own name", n(), 2);
    ledgerClear(); $("lg_ev").value = "trim"; renderLedger();
    check("one kind of event", [n(), /BBB/.test($("ledger").textContent)], [1, true]);
    $("lg_ev").value = "cash"; renderLedger();
    check("all cash", n(), 2);
    $("lg_ev").value = "c:deposit"; renderLedger();
    check("deposits only", n(), 1);
    ledgerClear(); $("lg_from").value = dateVal(T0()+2*D); $("lg_to").value = dateVal(T0()+3*D); renderLedger();
    check("a stretch of dates, both ends counted", n(), 2);
    ledgerClear(); $("lg_adj").checked = true; renderLedger();
    check("adjusted only: the edited trim and the cash adjustment", [n(), sum()], [2, "2 of 6 transactions · 2 adjusted"]);
    $("lg_tk").value = "ZZZ"; renderLedger();
    check("nothing matches", $("ledger").textContent, "Nothing matches.");
    ledgerClear();
    check("clear brings it all back", n(), 6);
    $("ledgerBox").open = false; ledgerToggle($("ledgerBox"));
    check("collapsed is remembered", root.ui.ledgerOpen, false);
    render();
    check("and stays collapsed through a render", $("ledgerBox").open, false);
    $("ledgerBox").open = true; ledgerToggle($("ledgerBox"));
    group([["A1", 100000, [trade({ticker:"G1", events:[ev("entry",{qty:1, price:10, stop:9}, 1)]})]],
           ["B1", 100000, [trade({ticker:"G2", events:[ev("entry",{qty:1, price:10, stop:9}, 1)]})]]]);
    root.tab = "audit"; render();
    check("a group can pick an account", [...$("lg_acct").options].map(o=>o.value), ["", "A1", "B1"]);
    $("lg_acct").value = "B1"; renderLedger();
    check("and the pick holds through a redraw", [$("lg_acct").value, n(), /G2/.test($("ledger").textContent)], ["B1", 1, true]);
    ledgerClear();
  },

  /* AUM and 1R in dollars show whether or not anything is open. */
  aumAndR(){
    const tile = k => { const el = document.querySelector("#bookBar .v-ps-"+k); return el ? [el.querySelector(".v").textContent, el.querySelector(".r").textContent] : null; };
    book([], {initialCapital:50000, rPct:1});
    root.tab = "portfolio"; render();
    check("nothing open: AUM", tile("aum"), ["$50,000.00", "all cash, nothing open"]);
    check("nothing open: 1R in dollars", tile("r"), ["$500.00", "1% of AUM"]);
    book([trade({events:[ev("entry",{qty:100, price:50, stop:48})]})], {initialCapital:50000, rPct:1});
    root.tab = "portfolio"; render();
    // AUM at the stop: 50,000 less the 200 the stop gives back. 1R is 1% of it.
    check("open: AUM at the stops", tile("aum"), ["$49,800.00", "cash plus positions at their stops"]);
    check("open: 1R beside it", tile("r"), ["$498.00", "1% of AUM"]);
    group([["A1", 100000], ["B1", 50000]]); root.tab = "portfolio"; render();
    check("group: the range, per account", tile("r"), ["$500.00–$1,000.00", "1% of each account’s AUM"]);
    check("group: AUM says how many", tile("aum")[1], "all cash, nothing open · 2 accounts");
  },

  /* After Send, Fast calc empties (keeping the tier); after opening, the Portfolio is shown. Both
     settings, both on by default. */
  afterActions(){
    book(); root.tab = "portfolio"; render();
    check("both on by default", [ui().fcClear, ui().toPortfolio, $("s_fcClear").checked, $("s_toPortfolio").checked], [true, true, true, true]);
    $("fc_price").value = "50"; $("fc_stop").value = "48"; root.fcTier = 2; renderFastCalc();
    fcToNewTrade();
    check("Send fills New Trade and empties Fast calc", [$("nt_entry").value, $("nt_stop").value, $("fc_price").value, $("fc_stop").value, root.tab],
      ["50", "48", "", "", "new"]);
    check("the tier picked is kept for the trade", root.fcTier, 2);
    $("nt_tk").value = "AFT"; openTrade();
    check("opens at that tier, then the Portfolio", [state.trades[0].ticker, state.trades[0].tier, root.tab], ["AFT", 2, "portfolio"]);
    root.tab = "new"; render(); setNT("", "20", "19", "5"); openTrade();
    check("a trade that did not open stays on New Trade", root.tab, "new");

    root.ui.fcClear = false; root.ui.toPortfolio = false;
    $("fc_price").value = "30"; $("fc_stop").value = "29"; renderFastCalc(); fcToNewTrade();
    check("off: Fast calc keeps its numbers", [$("fc_price").value, $("fc_stop").value], ["30", "29"]);
    $("nt_tk").value = "STAY"; openTrade();
    check("off: stays on New Trade", [state.trades[0].ticker, root.tab], ["STAY", "new"]);
    clearFc();

    group([["A1", 100000], ["B1", 50000]]); root.tab = "new"; render();
    setNT("GRP", "50", "48", ""); openGroupTrade();
    check("a group's open goes to the Portfolio too", root.tab, "portfolio");
    clearFields();
  },

  /* Closed Trades' filters: close dates, ticker, setup, result, side, tier, loss tag, account, due. */
  closedFilters(){
    const C = (tk, o, openDay, closeDay, exit) => trade(Object.assign({ticker:tk, status:"closed", closedAt:T0()+closeDay*D,
      events:[ev("entry",{qty:100, price:50, stop:(o.side||1)>0 ? 49 : 51}, openDay), ev("close",{qty:100, price:exit}, closeDay)]}, o));
    const a = C("AAA", {tier:0, concept:"Breakout", lossTag:"violation"}, -16, -15, 40);   // -1R, closed 35 days ago: review due
    const b = C("BBB", {side:-1, tier:2, concept:"Pullback"}, 2, 3, 40);                     // short, +1R
    const c = C("CCC", {tier:1, concept:"Breakout"}, 4, 5, 50);                              // scratch
    const d = C("DDD", {tier:1, concept:""}, 6, 7, 45);                                      // -0.5R, untagged
    book([a, b, c, d]); closedClear(); root.tab = "tally"; render();
    const shown = () => [...document.querySelectorAll("#closedTbl td.tickcell")].map(td=>td.textContent.replace(/[^A-Z]/g,"").slice(0,3)).sort();
    const sum = () => $("closedSummary").textContent;
    const set = (id, v) => { $(id).value = v; renderClosed(); };
    check("all four", [shown(), /^4 trades · -0\.50R/.test(sum())], [["AAA","BBB","CCC","DDD"], true]);
    set("ct_tk", "bb");
    check("ticker", [shown(), /^1 of 4 trades · \+1\.00R/.test(sum())], [["BBB"], true]);
    closedClear(); set("ct_setup", "Breakout");
    check("setup", shown(), ["AAA","CCC"]);
    check("setups offered from the book", [...$("ct_setup").options].map(o=>o.value), ["", "(none)", "Breakout", "Pullback"]);
    render();
    check("a pick survives a redraw", [$("ct_setup").value, shown()], ["Breakout", ["AAA","CCC"]]);
    closedClear(); set("ct_res", "win");  check("wins", shown(), ["BBB"]);
    set("ct_res", "loss");                check("losses", shown(), ["AAA","DDD"]);
    set("ct_res", "scratch");             check("scratches", shown(), ["CCC"]);
    closedClear(); set("ct_side", "short"); check("side", shown(), ["BBB"]);
    closedClear(); set("ct_tier", "0");     check("tier A+", shown(), ["AAA"]);
    closedClear(); set("ct_tag", "__none"); check("untagged losses", shown(), ["DDD"]);
    set("ct_tag", "violation");             check("one tag", shown(), ["AAA"]);
    closedClear(); $("ct_due").checked = true; renderClosed();
    check("reviews due", shown(), ["AAA"]);
    closedClear(); $("ct_from").value = dateVal(T0()+5*D); $("ct_to").value = dateVal(T0()+5*D); renderClosed();
    check("close dates, both ends counted", shown(), ["CCC"]);
    closedClear(); set("ct_tk", "ZZZ");
    check("nothing matches", $("closedTbl").textContent, "Nothing matches.");
    closedClear();
    check("clear brings them back", shown().length, 4);

    group([["A1", 100000, [C("G1", {}, 1, 2, 55)]], ["B1", 100000, [C("G2", {}, 1, 2, 45)]]]);
    root.tab = "tally"; render();
    check("group: pick an account", [...$("ct_acct").options].map(o=>o.value), ["", "A1", "B1"]);
    set("ct_acct", "B1");
    check("group: its trades only", [shown(), /^1 of 2 group trades/.test(sum())], [["G"], true]);
    closedClear();
  },

  /* Exports carry settings unless the switch is off; a file without them keeps this book's settings. */
  exportSettings(){
    const t = trade({ticker:"EXP", events:[ev("entry",{qty:10, price:50, stop:48})]});
    const pf = book([t], {initialCapital:20000, rPct:0.5});
    root.defs.setups = ["Mine"]; root.journal["2026-01-02"] = "a note";
    check("on by default", [ui().exportSettings, (root.tab = "settings", render(), $("s_exportSettings").checked)], [true, true]);
    let x = JSON.parse(bookJson());
    check("on: settings travel with the book", [x.portfolios.Trading.settings.rPct, x.defs.setups, !!x.ui, !!x.settingsLeftOut], [0.5, ["Mine"], true, false]);
    root.ui.exportSettings = false;
    x = JSON.parse(bookJson());
    check("off: data only, with starting capital", [Object.keys(x.portfolios.Trading.settings).sort(), x.portfolios.Trading.settings.initialCapital,
      "defs" in x, "ui" in x, x.settingsLeftOut, x.portfolios.Trading.trades[0].ticker, x.journal["2026-01-02"], x.finnhub],
      [["initialCapital"], 20000, false, false, true, "EXP", "a note", ""]);
    rescueBook();
    const rescued = JSON.parse($("io").value);
    check("the rescue copy is always whole", [rescued.portfolios.Trading.settings.rPct, "defs" in rescued], [0.5, true]);
    $("io").value = ""; $("io_err").textContent = "";

    // Into another book with its own settings: the trades come in, the settings here stay.
    const file = JSON.stringify(x);
    const other = trade({ticker:"OLD", events:[ev("entry",{qty:1, price:5, stop:4})]});
    book([other], {initialCapital:1000, rPct:2, heatCap:7});
    root.defs.setups = ["Theirs"]; root.ui.hideValues = true;
    $("io").value = file; applyImport();
    const p2 = root.portfolios.Trading;
    check("imported data, kept settings", [p2.trades.map(t=>t.ticker), p2.settings.rPct, p2.settings.heatCap, p2.settings.initialCapital,
      root.defs.setups, root.ui.hideValues, root.journal["2026-01-02"], "settingsLeftOut" in root],
      [["EXP"], 2, 7, 20000, ["Theirs"], true, "a note", false]);
    root.ui.hideValues = false;
    // An account new to this browser starts from the defaults, with the file's capital.
    const g = JSON.parse(file); g.portfolios.Fresh = JSON.parse(JSON.stringify(g.portfolios.Trading)); g.order.push("Fresh");
    $("io").value = JSON.stringify(g); applyImport();
    check("a new account takes the defaults", [root.portfolios.Fresh.settings.rPct, root.portfolios.Fresh.settings.initialCapital], [defaults().settings.rPct, 20000]);
  },

  /* Released as 2.0: no development markers. */
  released(){
    check("no dev markers", [document.title, !!document.querySelector(".devbadge"), /version\s*\|\s*2\.0\s*$/.test(document.body.innerText.split("\n").filter(l=>/version/.test(l)).pop() || "")],
      ["RCalculator", false, true]);
    // What a shared link's preview shows.
    const meta = n => (document.querySelector('meta[name="'+n+'"],meta[property="'+n+'"]') || {}).content || "";
    check("no dev wording in link previews", [/dev/i.test(meta("description")), /dev/i.test(meta("og:description")), meta("og:title")], [false, false, "RCalculator"]);
  },

  /* The review page: empty, never saves, loads a book on request, ignores other tabs. */
  reviewMode(){
    const realSave = save;                      // the harness stubs save; review mode is about the real one
    const t = trade({ticker:"REV", events:[ev("entry",{qty:10, price:50, stop:48})]});
    book([t]);
    const file = JSON.stringify(root);
    // A stand-in for this browser's storage, holding a book and counting writes, so "starts empty"
    // and "never writes" are about review mode and not about a harness page that has no storage.
    const d0 = Object.getOwnPropertyDescriptor(window, "localStorage");
    let writes = 0;
    Object.defineProperty(window, "localStorage", {configurable:true, writable:true,
      value:{getItem:()=>file.replace(/"REV"/g, '"V1X"'), setItem(){ writes++; }, removeItem(){ writes++; }}});
    REVIEW = true;
    try{
      save = window.__realSave || realSave;
      load();
      check("starts empty, whatever this browser holds", [Object.values(root.portfolios).reduce((n,p)=>n+p.trades.length, 0), Object.keys(root.portfolios)], [0, ["Trading"]]);
      check("never writes", [save(), writes], [true, 0]);
      renderSaveAlert();
      check("says so", /Review copy: nothing here is saved/.test($("saveAlert").textContent), true);
      reviewPrompt();
      check("asks for a book", [$("modalTitle").textContent, !!$("rv_file"), !!$("rv_text")], ["Load a book to review", true, true]);
      check("bad text refused", reviewLoad("not a book"), "That isn't an export from this app.");
      check("empty refused", reviewLoad("  "), "Choose a file or paste a book.");
      closeModal();
      check("loaded", [reviewLoad(file), root.portfolios.Trading.trades.map(x=>x.ticker), root.tab], [null, ["REV"], "portfolio"]);
      const other = JSON.parse(file); other.portfolios.Trading.trades = [];
      window.dispatchEvent(new StorageEvent("storage", {key:KEY, newValue:JSON.stringify(other)}));
      check("another tab's save is ignored", root.portfolios.Trading.trades.length, 1);
      reimportV1();
      check("no re-import from this browser", root.portfolios.Trading.trades.map(x=>x.ticker), ["REV"]);
      check("still nothing written", writes, 0);
    } finally {
      REVIEW = false; save = realSave;
      if(d0) Object.defineProperty(window, "localStorage", d0); else delete window.localStorage;
      renderSaveAlert();
    }
  },

  /* Statistics: only shown panels are worked out, R per trade beside P/L, new panels off until
     switched on, a value under the pointer, and every panel expands. Twelve trades, by hand:
     R      1  2 -.5 -1 -1  0  .5 1.5  1 -.5 .05 -1      (scratch band -0.05 to +0.10)
     kind   w  w  l   l  l  s  w   w   w  l   s   l
     days   1  1  1   3  4 10 25   1   2  7   1  30 */
  statsPanels(){
    const RS = [1, 2, -0.5, -1, -1, 0, 0.5, 1.5, 1, -0.5, 0.05, -1], HOLD = [0, 0, 1, 3, 4, 10, 25, 0, 2, 7, 1, 30];
    // Closing in this order (Statistics reads trades by close), each held its own length.
    const trades = RS.map((r, i)=>{ const c = -60 + i*3, o = c - HOLD[i];
      return trade({ticker:"T"+String.fromCharCode(65+i), status:"closed", closedAt:T0()+c*D,
        events:[ev("entry",{qty:100, price:50, stop:49}, o), ev("close",{qty:100, price:50 + r*10}, c)]}); });
    book(trades); root.ui.hidden = {}; root.ui.shown = {};
    root.tab = "charts"; render();
    check("R per trade is on by default; the new panels are not", [isShown("sc-rbars"), ["sc-month","sc-weekday","sc-hold","sc-streak","sc-roll","sc-scatter"].some(isShown)], [true, false]);
    const bars = [...$("rBars").querySelectorAll("rect[data-pv]")];
    check("a bar per trade, valued in R", [bars.length, bars[0].getAttribute("data-pv")], [12, "TA · "+shortDate(trades[0].closedAt)+": +1.00R"]);
    check("off means not worked out", ["rollChart","scatterChart","monthTbl","dowTbl","holdTbl","streakTbl"].map(id=>$(id).innerHTML), ["","","","","",""]);
    check("and not on screen", getComputedStyle($("rollChart").closest(".spanel")).display, "none");

    // Switched on from Settings, as a person would.
    root.tab = "settings"; render();
    ["sc-month","sc-weekday","sc-hold","sc-streak","sc-roll","sc-scatter"].forEach(k=>{
      const box = $("showList").querySelector('input[data-show="'+k+'"]');
      box.checked = true; box.dispatchEvent(new Event("change", {bubbles:true}));
    });
    check("kept as switched on", Object.keys(root.ui.shown).sort(), ["sc-hold","sc-month","sc-roll","sc-scatter","sc-streak","sc-weekday"]);
    root.tab = "charts"; render();
    const roll = [...$("rollChart").querySelectorAll(".pt")].map(g=>g.getAttribute("data-pv"));
    check("rolling ten: +0.30, +0.21, -0.10 a trade", [roll.length, /last 10 \+0\.30R a trade$/.test(roll[0]), /last 10 -0\.10R a trade$/.test(roll[2])], [3, true, true]);
    root.defs.rollN = 5; render();
    check("the rolling window is a setting", [$("rollChart").querySelectorAll(".pt").length, $("rollN").textContent, !!$("s_rollN")], [8, "5", true]);
    root.defs.rollN = 10; render();
    check("a dot per trade against days held", [$("scatterChart").querySelectorAll(".pt").length, /: 30d, -1\.00R$/.test($("scatterChart").querySelectorAll(".pt")[11].getAttribute("data-pv"))], [12, true]);
    const rows = id => [...$(id).querySelectorAll("tr")].slice(1).map(r=>[...r.cells].map(c=>c.textContent.replace(/small n/,"").trim()));
    check("streaks", rows("streakTbl"), [
      ["Longest winning run","3","—","+3.00R","—"], ["Longest losing run","3","—","-2.50R","—"], ["Current run: losses","1","—","-1.00R","—"],
      ["After a win","5","60%","+3.50R","+0.70R"], ["After a loss","4","0%","-1.95R","-0.49R"], ["After a scratch","2","50%","-0.50R","-0.25R"]]);
    check("by days held, shortest first", rows("holdTbl").map(r=>[r[0], r[1]]), [["1 day","5"],["2–5 days","3"],["6–20 days","2"],["21+ days","2"]]);
    check("by weekday: every trade, Monday first", [rows("dowTbl").reduce((n,r)=>n+(+r[1]), 0),
      rows("dowTbl").map(r=>["Mon","Tue","Wed","Thu","Fri","Sat","Sun"].indexOf(r[0])).every((v,i,a)=>!i || v>a[i-1])], [12, true]);
    check("by month: every trade, with P/L", [rows("monthTbl").reduce((n,r)=>n+(+r[1]), 0), /P\/L/.test($("monthTbl").rows[0].textContent)], [12, true]);

    // Switched off, a default panel is emptied and its tiles skipped.
    root.ui.hidden = {"sc-hist":true, "st-closed":true, "st-win":true, "st-total":true, "st-exp":true, "st-avg":true, "st-disc":true,
                      "st-tags":true, "st-noise":true, "st-viol":true, "st-days":true, "st-rpd":true, "st-dd":true, "st-ls":true};
    render();
    check("hidden: not worked out", [$("histChart").innerHTML, $("stats2").innerHTML, $("deepStats").innerHTML], ["", "", ""]);
    root.ui.hidden = {}; render();

    // The value under the pointer.
    const bar = $("rBars").querySelector("rect[data-pv]");
    bar.dispatchEvent(new MouseEvent("mouseover", {bubbles:true, clientX:100, clientY:200}));
    check("pointing at a bar shows its value and marks it", [$("chartTip").style.display, $("chartTip").textContent, bar.classList.contains("on")],
      ["block", bar.getAttribute("data-pv"), true]);
    bar.dispatchEvent(new MouseEvent("mouseout", {bubbles:true}));
    check("and leaving hides it", [$("chartTip").style.display, bar.classList.contains("on")], ["none", false]);
    const pt = $("curveChart").querySelector(".pt .hit");
    pt.dispatchEvent(new MouseEvent("click", {bubbles:true, clientX:50, clientY:50}));
    check("a tap on a point does the same", [$("chartTip").style.display, /^#1 TA/.test($("chartTip").textContent)], ["block", true]);
    document.body.dispatchEvent(new MouseEvent("click", {bubbles:true}));
    check("a tap elsewhere hides it", $("chartTip").style.display, "none");

    // A click anywhere on a panel opens it larger; on a mark it shows the value instead.
    check("every panel's title is its button, for the keyboard", [...document.querySelectorAll("#pane-charts .spanel")].every(p=>p.querySelector(".k > button.ptitle")), true);
    closeModal();
    $("rBars").querySelector("rect[data-pv]").dispatchEvent(new MouseEvent("click", {bubbles:true, clientX:10, clientY:10}));
    check("a click on a mark does not open it", $("modal").style.display !== "flex", true);
    document.body.dispatchEvent(new MouseEvent("click", {bubbles:true}));
    $("rBars").closest(".spanel").dispatchEvent(new MouseEvent("click", {bubbles:true}));
    check("expanded: titled, the whole chart, no duplicate ids", [$("modalTitle").textContent, $("modalBody").querySelectorAll("rect[data-pv]").length,
      document.querySelectorAll("#rBars").length], ["R per trade, in order closed", 12, 1]);
    closeModal();
    $("streakTbl").closest(".spanel").querySelector(".ptitle").click();
    check("tables expand too", $("modalBody").querySelectorAll("tr").length, 7);
    closeModal();
    root.ui.shown = {};
  },

  /* The period: presets to today (a week starts Monday), and Custom with both ends, inclusive. */
  periods(){
    const n = new Date(), noon = (y, m, d) => new Date(y, m, d, 12).getTime();
    const mon = n.getDate() - (n.getDay()+6)%7;
    const mk = (tk, at) => trade({ticker:tk, status:"closed", closedAt:at,
      events:[ev("entry",{qty:10, price:50, stop:48, ts:at-36e5}), ev("close",{qty:10, price:51, ts:at})]});
    const A = mk("MON", noon(n.getFullYear(), n.getMonth(), mon)), B = mk("SUN", noon(n.getFullYear(), n.getMonth(), mon-1));
    const C = mk("FST", noon(n.getFullYear(), n.getMonth(), 1)), Dd = mk("PRV", noon(n.getFullYear(), n.getMonth(), 0));
    [A, B, C, Dd].forEach(t=>{ t.events[0].ts = t.closedAt - 36e5; t.events[1].ts = t.closedAt; });
    book([A, B, C, Dd]); root.tab = "tally";
    const per = p => { setPeriod(p); return state.trades.filter(t=>t.status==="closed" && inPeriod(t)).map(t=>t.ticker); };
    const wtd = per("wtd"), mtd = per("mtd");
    check("week to date: from Monday", [wtd.includes("MON"), wtd.includes("SUN")], [true, false]);
    check("month to date: from the 1st", [mtd.includes("FST"), mtd.includes("PRV")], [true, false]);
    check("Custom opens on what was showing, to today", [per("custom").length >= 1, ui().periodFrom, ui().periodTo],
      [true, dateVal(new Date(n.getFullYear(), n.getMonth(), 1).getTime()), dateVal(Date.now())]);
    check("Custom shows its two dates on both tabs", document.querySelectorAll(".periodPick input.pdate").length, 4);
    setPeriodDate("from", dateVal(B.closedAt)); setPeriodDate("to", dateVal(B.closedAt));
    check("a one-day range, both ends counted", per("custom"), ["SUN"]);
    check("Statistics cut the same", chartTrades().map(t=>t.ticker), ["SUN"]);
    const BC = bookCurve("Trading", periodStart(), periodEnd());
    check("the equity curve stops at the end", BC.eq[BC.eq.length-1].x <= periodEnd(), true);
    setPeriodDate("to", "");
    check("a blank end is open", per("custom").includes("MON"), true);
    setPeriod("all");
    check("presets show no dates", document.querySelectorAll(".periodPick input.pdate").length, 0);
    const bad = JSON.parse(JSON.stringify(root)); bad.ui.period = "mtd"; bad.ui.periodFrom = "nope"; bad.ui.periodTo = "2026-01-02";
    root = bad; normalize();
    check("kept and cleaned on load", [root.ui.period, "periodFrom" in root.ui, root.ui.periodTo], ["mtd", false, "2026-01-02"]);
    root.ui.period = "all"; delete root.ui.periodFrom; delete root.ui.periodTo;
  },

  /* Allocation on the collapsed row: value at the mark over the account's AUM, amber past max plus
     fuzziness. AUM 100,000 less the 200 the stop gives back = 99,800; 100 x 55 = 5,500 = 5.51%. */
  rowAllocation(){
    const t = trade({last:55, events:[ev("entry",{qty:100, price:50, stop:48})]});
    book([t], {initialCapital:100000});
    root.tab = "portfolio"; render();
    const cell = () => document.querySelector("#pane-portfolio .prow .v-pr-alloc span");
    check("a Portfolio rows column, shown by default", [isShown("pr-alloc"), !!document.querySelector("#pane-portfolio th.v-pr-alloc")], [true, true]);
    root.tab = "settings"; render();
    check("switchable in Show on screen", !!$("showList").querySelector('input[data-show="pr-alloc"]'), true);
    root.tab = "portfolio"; render();
    check("value at the mark over AUM", cell().textContent, "5.5%");
    Object.assign(root.portfolios.Trading.settings, {maxAllocOn:true, maxAlloc:5, fuzz:10}); render();
    check("amber past a 5% max plus 10% fuzziness (5.5%)", cell().style.color, "var(--amber)");
    root.portfolios.Trading.settings.maxAlloc = 5.2; render();
    check("over the max but inside the fuzziness (5.72%), plain", cell().style.color, "");
    root.portfolios.Trading.settings.maxAlloc = 6; render();
    check("inside it, plain", cell().style.color, "");
  },

  /* Small things that each broke once. */
  misc(){
    book();
    root.ui.hideValues = true;
    check("hidden money is plain characters", fmt$(5), "···");
    root.ui.hideValues = false;
    const t = trade({events:[ev("entry",{qty:100, price:50, stop:48})]});
    book([t]); render();
    buyUI(t.id); closeModal();
    check("no stale input handler", $("modalBody").oninput, null);
  }
};

window.runChecks = () => {
  passed = 0; failed = [];
  const keep = root, realSave = save, realConfirm = window.confirm, realAlert = window.alert;
  window.__realSave = realSave;
  save = () => true;
  window.confirm = () => true; window.alert = () => {};
  closeModal();                      // the read-me opens by itself on a fresh page
  try{
    for(const [name, fn] of Object.entries(CASES)){
      try{ fn(); }catch(e){ failed.push(name + " threw: " + e.message); }
    }
  } finally {
    closeModal(); clearFields();
    csvData = null; csvOn = {}; coachPick = null; calView = null;
    if(window.ledgerClear) ["lg_from","lg_to","lg_tk","lg_ev"].forEach(id=>{ if($(id)) $(id).value = ""; });
    ["ct_from","ct_to","ct_tk","ct_setup","ct_res","ct_side","ct_tier","ct_tag","ct_acct"].forEach(id=>{ if($(id)) $(id).value = ""; });
    if($("ct_due")) $("ct_due").checked = false;
    root = keep; normalize();
    save = realSave; window.confirm = realConfirm; window.alert = realAlert;
    render();
  }
  return {passed, failed};
};

})();
