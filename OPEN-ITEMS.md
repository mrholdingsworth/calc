# Open items

Running list. Newest at the top of each section.

## To do

- **Top themes — a scanning notebook.** What you spot while scanning: a narrative or group that is
  moving, written down fast and kept in front of you when you size. Manually entered and tracked;
  nothing derived from the trade history.

  - **A theme is not a concept.** The existing `concept` field is structure — "mean reversion,
    multiday mover". A theme is narrative — "uranium", "datacentre power". They are orthogonal, and
    one trade can carry both. Do not fold either into the other.
  - **Entry has to be fast**, because scanning is fast. Name, and optionally a line of note and a few
    tickers. Anything that takes a form is a thing you will stop doing by Thursday.
  - **Tracked means a lifecycle.** A theme is noticed, runs, and fades. Carry the date it was added
    and let it be retired without being deleted, so "what was I watching in March" still answers.
  - **Placement**: the Desk, above or beside Fast calc — it is pre-trade context, and it should be
    visible without expanding anything. Collapsible once the list gets long.
  - **Open, deliberately not decided**: whether trades gain a `theme` field. It would let you ask
    which narratives actually paid, which is valuable — but it is a schema change and a second
    taxonomy to maintain at entry, and the notebook is worth having on its own first.

*From the pre-1.0 review, 2026-09-01. Everything else on that list was fixed; these were deferred
deliberately.*

- **Recomputation cost.** `derive()` replays the full event log and is called from ~26 sites;
  `bpFree → bpUsed → derive` runs for every open trade, per member, on every keystroke in New Trade.
  A memo keyed on `t.events.length` plus the last event's timestamp would kill most of it.

- **`render()` rebuilds everything on every action** — all open cards, the whole closed table with
  its textareas, all nine SVG charts. Fine at a few dozen trades; the fix when it matters is to
  split render into per-section renderers and call only what changed.

- **Rules panel — rebuild around your own system.** The paraphrased seven-part "bible" was pulled
  out of the page. The original markup is parked in `_parked/bible.html` so nothing is lost.
  Re-add later, rewritten to your own rules rather than the memoir's. Left open by Steve
  (2026-11-04). It stands alone now: there is no checklist for it to fold into.

## Ruled out

- **Pre-trade checklists of any kind — not wanted (2026-11-04).** Nothing stops a trade opening:
  not Russo's four checks, not a list of Steve's own, not the unstopped-short block (removed with
  its setting). The app is now primarily a portfolio tracker; Steve sizes elsewhere and keeps the
  calculator for the times it helps. Old trades keep `t.checks`; nothing reads it.
- **Noise and extension checks — not wanted (2026-10-29, 2026-11-04).** The noise check (v1's ADR
  audit) judged a stop against APTR at the memoir's levels; the extension check ("am I chasing?")
  would have measured distance travelled in APTR. Both are Russo leftovers. Do not re-propose.
- **Max stop width — not wanted (2026-10-26).** Min allocation, a percentage of equity, covers it: a
  stop wide enough to matter at a fixed R makes the position too small, and that is what gets
  flagged. Do not re-propose without a case min allocation misses.
- **Adding to positions — removed entirely in 1.2.** Did not suit how Steve trades. `maxAdd`,
  `freshSize`, `budget()`, `modeLabel`, the 1R/BE `sizeMode` toggle, `liveAdd`/`doAdd`/`gAdd`, both
  Add action panels, the Max add box and the "if X happens → add" plan hinge are all gone. ~7.3KB.
  **Historical adds still replay**: `derive()`, `stats()` deployed capital, and both event-log
  renderers still understand `type:"add"`, and a trade's recorded `plan.addIf` still displays. The
  rule was remove what *creates* an add, keep what *reads* one. Do not re-add without saying why.
- **A third add mode (lock in profit)** — moot: there is no add to size.

- **Rolling 25 trades per concept** — not wanted. Do not re-propose.
- **Market open / closed indicator** — not wanted. Too many variables change year to year (holiday
  calendar, half-days, DST) to keep it honest. Do not re-propose.
- **Wash-sale basis maths** — not wanted. The entry-time flag that exists is the whole of it; the
  accounting stays with the broker's 1099-B.

## Decided / done

### 2026-11-30 — 2.0, Allocation on the collapsed position row (V2-PLAN 54)

- **Allocation column** after Last: the position's value at the mark over its own account's AUM, the
  same definition the Allocation tile sums. Amber past the max allocation by more than the
  fuzziness. A switch in Show on screen › Portfolio rows, on by default. A group trade's header row
  shows a dash (its accounts' AUMs differ); each account's row has its own.
- On the real book: 6.6%, matching the tile with one position open.
- `v2-checks.js`: `rowAllocation`, including the band between max and max plus fuzziness. 554/554,
  twice in one page; three deliberate breaks, each caught.

### 2026-11-17 — 2.0, rolling window setting, click-to-open panels, period presets and custom range (V2-PLAN 53)

- **Rolling window** is a statistics definition (Settings › Statistics definitions, default 10,
  whole trades, at least 2); the chart's title follows it.
- **The whole panel opens it larger**, replacing the expand button. A click on a bar or dot shows
  its value instead. The panel is not marked as a button (that would hide its table from a screen
  reader); its title is a plain-looking button, the keyboard's way in.
- **Period** (Closed Trades and Statistics): All, YTD, Month to date, Week to date (from Monday),
  Last 90 days, and Custom with From and To dates, both days included and a blank end open. Custom
  starts from whatever period was showing, to today. The equity curve stops at a custom end.
- `v2-checks.js`: `periods`; `statsPanels` covers the window and clicks. 546/546, twice in one page;
  seven deliberate breaks, each caught.

### 2026-11-17 — 2.0, Statistics: hover, expand, choose panels, R per trade, new panels (V2-PLAN 52)

- **Hover:** every bar and point carries its value (ticker, close date, value; the histogram its
  bucket and count). Pointing at it rings or outlines the mark and shows the value in one shared
  tip; a tap does the same on a phone, a tap elsewhere clears it. Points have a wide invisible target.
- **Choose panels, and only shown ones are worked out:** each chart and table is in Settings › Show
  on screen › Statistics charts. A hidden panel is emptied, not drawn and hidden; the tile rows are
  skipped when all their tiles are hidden. Show-on-screen entries can now be off by default (a
  fourth element `true`, kept in `ui.shown` rather than `ui.hidden`).
- **Expand:** a button on every chart and table opens a copy at full width (ids stripped, the
  hover tip still works on it).
- **R per trade, in order closed**, beside P/L per trade (on). P/L % now sits beside the equity curve.
- **New panels, off by default:** by month (with P/L), by weekday opened, by days held, streaks and
  what follows (longest winning and losing runs, the current run, and the next trade after a win,
  a loss or a scratch -- wins and losses outside the scratch band), rolling expectancy over the
  last 10 trades, and R against days held (dots nudged apart where days coincide).
- On the real book: after a win the next trade averages +0.61R (57% wins); after a loss -0.09R
  (22%); after a scratch -0.21R. Longest losing run 6 (-2.15R).
- `v2-checks.js`: `statsPanels` (a 12-trade fixture worked by hand); the Show-on-screen sweep
  switches opt-in parts on to test them. 534/534, twice in one page; eight deliberate breaks, each
  caught.

### 2026-11-04 — 2.0 released: cutover, and the review page (V2-PLAN 51)

- **Cutover.** v1.3 is parked at `_parked/v1.3.html` (it still reads `rcalc.v1`, so it is also the
  rollback); v2 is `index.html` at `/calc/`; `v2.html` forwards bookmarks to `/calc/`, keeping
  `?review` and the hash. The title, the masthead pill and the version line no longer say dev: 2.0.
  Re-import from v1's wording no longer calls the book a development copy. README rewritten for
  2.0; `_dev` tools repointed at `index.html` and `_parked/v1.3.html`.
- **What each browser needs once:** where `rcalc.v2` is empty the app reads the v1 book by itself
  (with the "moved" banner); where v2 was used for testing, Data › Re-import from v1 replaces the
  test book with the live one.
- **Review page** `/calc/review/` (forwards to `/calc/?review`): starts empty whatever the browser
  holds, never reads or writes storage (save is a no-op, Clear all data cannot touch it, another
  tab's save is ignored, Re-import from v1 is hidden), shows "Review copy: nothing here is saved",
  and opens a Load-a-book prompt (file or paste) instead of the read-me. One app file serves both.
- `v2-checks.js`: `released`, `reviewMode` -- the review case plants a stand-in storage holding a
  different book and counting writes, so "starts empty", "never writes" and "no re-import" can each
  fail. 500/500, twice in one page; eight deliberate breaks, each caught.
- Not done: republishing the old v1.3 artifact on claude.ai. Not asked for; the app runs on Pages.
- **Missed at cutover, fixed the same day:** the page's description tag still said "Development build
  of version 2", and a shared link's preview showed it. Now "A trade journal and portfolio tracker
  denominated in R, with a position-size calculator. Your book stays in your browser.", with Open
  Graph title and description to match; the review page has its own. The `released` check reads
  them (501/501). Chat apps cache previews, so an old one can linger for a while.

### 2026-11-04 — v2.0-dev, exports with or without settings (V2-PLAN 50)

- **"Include settings in exports"** (Display, on by default). Exports already carried every setting
  -- the whole book less the Finnhub key -- so on changes nothing. Off, Export, Copy and Download
  carry the data alone: trades, cash, the journal, and initial capital (the book is worked out from
  it, so it travels as data); the file is marked `settingsLeftOut`. Importing such a file keeps this
  browser's account and group rules, setups, tags, definitions and page preferences; an account new
  to this browser starts from the defaults with the file's capital. The rescue copy (storage
  failing) and the copy made before Clear all data always hold everything.
- `v2-checks.js`: `exportSettings`. 489/489, twice in one page; five deliberate breaks, each caught.
  Clear all data is deliberately not exercised: it would erase the stored book wherever the
  checks run.

### 2026-11-04 — v2.0-dev, Closed Trades filters (V2-PLAN 49)

- **Closed Trades filters like the ledger's**, inside the period picker: close dates (both ends
  counted), ticker, setup (offered from the book, Legacy included), result (win, loss, scratch by
  the scratch band), side, tier, loss tag or "Untagged loss", account in a group view, and Review
  due. Picks survive a redraw; the header says "n of m"; Clear resets them. Both the account and the
  group renderers filter.
- On the real book: 5 untagged losses (-3.24R), 24 losses, 31 reviews due.
- `v2-checks.js`: `closedFilters`. 483/483, twice in one page; six deliberate breaks, each caught.

### 2026-11-04 — v2.0-dev, after Send and after opening (V2-PLAN 48)

- **Two settings in Display, both on by default:** Fast calc empties its price and stop after Send
  (the tier picked stays, since New Trade opens at it and opening resets it), and opening a trade --
  one account or a group -- switches to the Portfolio. A trade that does not open stays on New
  Trade. `root.ui.fcClear`, `root.ui.toPortfolio`.
- `v2-checks.js`: `afterActions`; `handoff` now types the prices before each send. 465/465, twice
  in one page; five deliberate breaks, each caught.

### 2026-11-04 — v2.0-dev, AUM and 1R always on the Portfolio (V2-PLAN 47)

- **With nothing open the Portfolio showed no figures at all** (only the tax tile, if on). AUM and
  a new **1R** tile now show either way: AUM reads "all cash, nothing open" or "cash plus positions
  at their stops"; 1R is the dollar value of one R with its rate. A group shows the range of its
  accounts' 1R. 1R was only a sub-line of AUM before, and only with a trade open. It can be hidden in
  Show on screen like the other summary figures.
- On the real book: one trade open, AUM $1,030.79 and 1R $5.15; closed out, $1,035.05 and $5.18.
- `v2-checks.js`: `aumAndR`. 457/457, twice in one page; three deliberate breaks, each caught.

### 2026-11-04 — v2.0-dev, the broker file adds missing trades (V2-PLAN 45)

- **Orders the app has no trade for at all are offered as new trades**, by Steve -- the reason for
  only flagging them (no stop, no tier) went when nothing blocked a trade opening. Per ticker, in
  time order: the first order opens a trade, same-side orders add, the other side trims then closes,
  and an order after a close opens the next. One row and one box per trade. It comes in with no stop,
  tier A, no setup, every transaction tagged "Added from the broker file"; tier, setup and stop are
  finished in the gear. A trade the file opens with a sell is offered unticked (a short, or a
  position bought before the file starts); an order that would take a position past zero stays
  flagged.
- **On the real export against the 10-22 book:** the 13 flagged orders became 7 trades -- SSPC, two
  SQQQ round trips and GTLB closed; KSS, CLF and S open. With them and the ticked fixes applied, app
  cash is $480.17 against the broker's $480.56; the 39 cents left are the unticked sub-cent prices
  and SNXX, which the balance row covers.
- **The ledger is its own card**, below the broker file, and folds away (remembered, `root.ui.ledgerOpen`).
  For a manual audit it filters by dates (both ends counted), ticker (any case; "cash" for cash
  movements), event (each trade event type, all cash, or deposits, withdrawals or cash adjustments),
  account in a group view, and Adj. only; the header says "n of m". The broker file's own rows are
  not filtered: a hidden row that is ticked would still apply.
- `v2-checks.js`: the broker-file case gains a round trip, a sell-first trade and a past-zero sale;
  `ledgerFilters` is new. 449/449, twice in one page; twelve deliberate breaks, each caught.

### 2026-11-04 — v2.0-dev, pre-launch review: number fields, the read-me, open heat (V2-PLAN 42–44)

- **Security, found in the pre-launch review:** text had always been escaped on its way to the
  page, but number fields were written raw. A book from elsewhere could put markup in an event's
  type, a budget multiple or a settings number (tiers, R %, max allocation) and have it run on
  render, or in a timestamp and have it run when a Closed Trades date was clicked (that one came in
  with the calendar). `typeClean()` now runs on every load: number fields become finite numbers or
  their default, events and cash movements of unknown kinds or with no usable date are dropped, a
  trade with no entry is dropped, and display-preference keys are restricted. The real book loads
  through it unchanged (49 trades, 214 events, $1,028.09).
- **Open heat keeps counting unstopped shares at full cost** (Steve: the user should be concerned
  about unstopped shares). A stopless position on a small book reads as many R and puts up the red
  banner until a stop is set; that is intended.
- **Read me:** opens by itself the first time a book is seen on a browser, and from a button in
  Settings after that. One to four sentences per tool -- every tab, the gear, marks, cash, the
  calendar, Fast calc, every Settings group, Data and the coaching export -- under an amber box
  saying to fit Settings to the account before entering anything.
- `v2-checks.js`: `hostileNumbers`, `readme`; the failed-import check now forces a render failure
  rather than relying on a malformed trade (which is now cleaned instead of crashing). 428/428,
  twice in one page; nine more deliberate breaks, each caught.

### 2026-11-04 — v2.0-dev, a tracker first: nothing blocks, dividends, calendar, coaching export (V2-PLAN 38–41)

- **Nothing stops a trade opening.** The unstopped-short block and its setting are gone (warnings
  stay); with shares typed, a trade opens without a stop, as a long flagged unprotected. A group
  still needs a stop, since it sizes each member from it.
- **Dividends**, from the gear: an amount per share on an ex-date. It pays per share × the shares
  held going into that day, so a trim before it pays less and one after changes nothing; a short
  pays it. Realised, so it is in cash, AUM, the trade's P/L and R, the ledger, the equity curve and
  break-even. A broker file's dividend already entered on its trade counts as matched.
- **Dividends in the estimated tax**, by ex-date year. A long's is qualified (long-term rate) when
  the company designates it (a box on the dividend, ticked by default) and the shares were held
  more than 60 of the 121 days around the ex-date, followed lot by lot through later sales; an open
  lot counts to today. Otherwise ordinary (short-term rate). A short's comes off its short-term
  gain. Dividends are not netted against capital losses. A broker-file dividend kept as a cash
  adjustment counts as ordinary. The tile adds "Div", with the split in its tooltip.
- **Calendar**, from the clock: each day's realised P/L in dollars and as a percentage of the book
  that morning, a journal note per day (one journal for every account, `root.journal`), and the
  trades opened and closed that day. A closed trade's Opened and Closed dates open it on that day,
  dotted when a note exists, and its expanded row shows both days' notes. On the real book the days
  sum to the realised total exactly ($31.56).
- **Coaching export** (Data): a date span of one account's closed trades as text, under a "you are
  my trading coach" brief that asks for patterns both ways and follow-up questions about specific
  trades. Summary first (win rate, expectancy, profit factor, by setup / tier / side / days held /
  weekday, the trade after a loss, loss tags, plans and reviews written), then one line per trade
  with its events, and its plan, notes, loss tag, review and the journal for its days. The real
  book's 48 trades come to about 3,700 tokens.
- `v2-checks.js`: `nothingBlocks` (replacing `shortBlock`), `dividends`, `taxDividends`,
  `calendar`, `coach` — 413/413, twice in one page. Thirty-three deliberate breaks, each caught.

### 2026-10-29 — v2.0-dev, Audit: the broker file (V2-PLAN 34–37)

Built from two real thinkorswim Transaction History exports, after Steve settled the questions they
raised. Upload on the Audit tab; the file is read in the browser and goes nowhere.

- **Nothing changes until approved.** Every difference is a row; only ticked rows apply, after a
  confirm, each tagged Adj. with what it was. The file is evidence of fills, not of intent, which is
  why an order that would open a trade is flagged rather than created.
- **Read against the 10-22 book:** 50 orders from 55 fills; in the overlap, 22 identical, 2 real
  price fixes (GRAL close $138.29 → $138.65, ASST close $28.20 → $28.21), 8 under a cent offered
  unticked, SNXX 10/07 held back (two broker round trips, one app trade); after 10/22, the DOCS
  close is offered on its open trade and 13 orders that would start trades are flagged. With every
  order logged, the balance line brings app cash to the broker's $480.56 exactly.
- **Options file:** 17 option rows counted, not read (net −$49.88 offered as one unticked
  adjustment); the $100 transfer offered as a deposit without copying its bank-and-name text; the
  $0.39 dividend as a cash adjustment.
- `v2-checks.js`: `csvAudit`, 342/342, passing twice in one page. Eighteen deliberate breaks
  (quoting, fill merging, the last balance, options, the conflict rule, sub-cent ticks, trim vs
  close, already-recorded cash, a short's direction, applying without approval, a projection that
  wrote to the book, the "was" record, the Apply count, unnamed boxes, the group picker, and
  unescaped file text), each caught.

### 2026-10-29 — v2.0-dev, review against the outline: safety and screen readers

Found by a review against the outline, an injection test with a hostile book, and a screen-reader
audit, each confirmed on a probe before fixing.

- **Outline gap closed:** the Audit ledger now lists deposits, withdrawals and cash adjustments
  (tagged Adj.), not only trade transactions (II.B.3, "all transactions").
- **Injection:** loss-tag names were written into the page unescaped (ran on render); trade and
  group IDs from an imported book could break out of inline handlers (ran on click). Tags are
  escaped; IDs that are not plain letters, digits, `-` or `_` are replaced on load, one new gid per
  group. A Content-Security-Policy now allows connections to Finnhub only, so even an injection
  that ran could send nothing anywhere.
- **Data loss:** a failed import said "nothing was imported" with the broken book already in
  memory, and the next click saved it -- import is now tried on the side and only then swapped in.
  Two open tabs overwrote each other -- a save in one now reloads the other. Notes and the review
  save when the box is left, so a mark refresh cannot drop typed text.
- **Also:** the Finnhub key is left out of every backup (an import without one keeps this
  browser's); polling stops while the tab is hidden; numbers from fields must be finite (only
  reachable through a 400-digit entry in a text money field -- number fields already refuse it);
  the group New Trade table no longer lingers after switching to an account; missing defaults were
  filled with the shared default list itself, so restoring Thesis broken on one book edited the
  default for every book after it -- now a copy.
- **Screen readers:** sections say which is open (`aria-current`) and speak their count; dialogs
  are announced, keep Tab inside and return focus to what opened them; symbol buttons are named
  from their title; expand buttons say open or closed; every field has a name (13 in Settings,
  the group Take and Fill boxes, the loss picker, notes, review, JSON box); the (i) explainers and
  hover tips are each field's or header's description, and the bubble's letter is no longer read
  as part of the label; warnings and errors are announced; charts are labelled pictures with where
  they end; the masthead is the page heading.
- `v2-checks.js`: `safety` and `a11y`, 311/311, and passing twice in one page (the default-list
  leak was found that way). Fourteen deliberate breaks, each caught.

### 2026-10-29 — v2.0-dev, unrealised gains, the noise check, fuzziness (V2-PLAN 31-33)

- **Unrealized gains:** a switch in Settings › General and display, off by default; on, the
  Portfolio summary shows open P/L at the last mark ($6.96 on the 2026-10-22 export). It replaces
  Book P/L (mark).
- **Noise check removed** with its three settings, which are dropped on load. Daily vol now states
  the movement only. **Loss review unchanged and checked:** all 26 losses in the export carry the
  picker, no winner does, and a tag reaches Tagged losses (5 of the 26 are still untagged).
- **Amber on everything fuzziness flags**, figure and line alike, single account and group.
- `v2-checks.js`: `unrealNoiseFuzz`, 276/276; four deliberate breaks each caught.

### 2026-10-29 — backlog entries v2 closed

Moved out of To do; the full reasoning for each is in git history and where noted.

- **Size off protected equity** — done as the v2 sizing basis: AUM = cash + stop × shares
  (V2-PLAN 1–2). Unstopped long shares count at a $0 stop rather than barring the basis; an
  unstopped short blocks or warns (V2-PLAN 8). The principle it produced, *equity responds to
  decisions, never to the tape*, is an invariant in SESSION-HANDOFF.md. Its `bpUsed` follow-up is
  V2-PLAN 22: cost for a cash account, the mark for margin.
- **`deleteTrade` deleted from `state`** — fixed in v2: it filters the trade's own account
  (`acctOf`), and now runs from the gear.
- **Shares (override) ignored in group mode** — the field is disabled in a group and reads
  "per account"; each account is sized separately.
- **Section collapse stored per account** — moot: sections became tabs, and page preferences live
  on `root.ui`.
- **Name the thing** — RCalculator (V2-PLAN 23). The repo and URL stay `calc`.

### 2026-10-28 — v2.0-dev, Closed Trades / Statistics / 30-day review pass (V2-PLAN 25-30)

- **Fixed:** a group's Closed Trades header and Group totals tile summed R across accounts; the
  equity curve started from the first trade's AUM at open and ignored cash in and out (it ended at
  $1,028.31 on the 2026-10-22 export against a book of $1,028.09 -- it now ends on the book);
  Closed Trades was in opened order, not close order.
- **Closed Trades:** Opened, Closed, Days, Avg entry and Avg exit columns (hideable); no tile row;
  read-only event log; delete moved into the gear (single trades) or the expansion (whole group).
  Re-dating the close in the gear now moves the trade's close date with it.
- **Statistics:** Legacy setups split by original name (the export shows 12, typos such as
  "Brealout" included, refile from the gear); cumulative P/L over trades and over time removed as
  duplicates of the equity curve; Planned at entry removed.
- **Period filter** All / YTD / Last 90 days over both tabs. **30-day review fixed at 30 days**,
  setting removed; history keeps its flags.
- `v2-checks.js`: `closedPass` and `statsPass` added, 268/268; six deliberate breaks each caught.
  The gear refuses an entry dated after the close and anything dated before the entry, so a
  trade can never run backwards; shown to fail with that guard removed.

### 2026-10-27 — v2.0-dev, what each panel shows (V2-PLAN 24)

- **Settings › Show on screen:** a checkbox per part, panel by panel, 66 in all. Each part is
  tagged `v-<key>` where it is rendered (or named by a selector in `SHOWABLE`), and `applyShow()`
  writes one style rule per hidden key -- no renderer branches on it, so a panel and its setting
  cannot drift. Only hidden keys are stored, so a part added later shows by default.
- **Regression:** the `panels` case sweeps every `SHOWABLE` entry on live fixture data -- matches
  something, visible when on, hidden when off. A dropped tag fails by name. 234/234.

### 2026-10-27 — v2.0-dev, initial capital, estimated tax, buying power, the name

- **The book is worked out from records** (V2-PLAN 20): initial capital plus every movement plus
  everything realised. The Adjust dialog matches the broker's cash for the micro-cent drift. On the
  2026-10-22 export the book is unchanged at $1,028.09, with initial capital worked back to $996.53.
- **Estimated tax** (V2-PLAN 21), checked by hand: ST $1,000 at 22% + LT $1,000 at 15% = $370; a
  $1,000 loss bought back in 10 days is disallowed and returns when the replacement is sold (ST
  $300, tax $216). Found while checking: a replacement already sold before the loss was absorbing
  it, so the loss vanished — fixed, a replacement must be bought after the sale or still held.
- **Buying power used** at cost for cash accounts, at the mark for margin. Closes register #2.
- **RCalculator** on the masthead, title and backup filename.
- `v2-checks.js` at 102 cases, the new ones shown to fail.

### 2026-10-27 — v2.0-dev, Settings laid out as a list

- **Why it looked scattered, measured:** every section reused v1.3's nine-column Desk grid, so a
  setting's width depended on its position rather than its content — Max allocation got 74px and a
  three-line label, lot size a four-line one — and switches landed in different columns, sometimes
  different rows, from the values they govern. Sizing and risk held 17 unrelated controls.
- **Now:** one setting per row, name left and control right, switch on the same row as its value
  (greyed while off), units in a fixed column so every input in a box ends on one line. Grouped as
  Accounts (this account's own: book at cost, margin, lot rounding), Sizing, Risk warnings
  (heat, cold streak, noise check and its two APTR levels), Positions, Statistics definitions,
  Display, then Setups and loss tags. Two columns at desktop width, one on a phone, where a row too
  wide for its name drops its controls underneath. A scope line says whether the settings are one
  account's or a whole group's. On/off are checkboxes. Every control id is unchanged.

### 2026-10-27 — v2.0-dev, review against the brief (V2-PLAN decisions 13–18)

- **New Trade warns on typed shares** outside the tier's fuzziness (either way) or the allocation
  limits (I.B.2). Missed by the predecessor and by the takeover review alike.
- **Plan fields and an optional Notes field on New Trade.** Notes is the one `t.notes` field from
  entry through the position to the closed trade, where its box is now labelled Notes.
- **Built-in loss tags, toggled:** Stopped by noise and Rule violation, each with its statistic
  tile. On, the tag is always offered and locked; off, tag and tile go. Decided once per book —
  on for any built-in already in use. v1's "Thesis broken", on 17 of Steve's trades, comes back as
  an ordinary tag rather than reading as retired.
- **Loss discipline colour removed**, by Steve: no percentage is known to be acceptable.
- **Binary gain/loss colour, gray inside the scratch band**, on every figure of one trade's result.
- **Popups say average until the position has been added to or trimmed, then break-even.**
- **Hover explainers everywhere:** (i) bubbles in Settings and New Trade; a mouseover on the label
  itself, from one `TIPS` table, in the position list, closed trades, statistics, audit and dialogs.
- **"Stops loaded"** (default 1) now does something: an open position's Stop button opens with its
  stops plus blank rows up to the setting. Before, it only applied to a position with no stop,
  which New Trade cannot create.
- **Open, by Steve's choice:** unrealised gains in the Portfolio summary. **Kept for now:** 10%
  fuzziness default, open heat in R.
- `v2-checks.js` grows to 85 cases; the new ones shown to fail on a deliberately broken copy.

### 2026-10-27 — v2 regression checks

- **`_dev/v2-checks.js`**: 57 hand-computed cases over everything v2 added — AUM at the stop, split
  stops, the sizing rule, lot rounding, the Send hand-off, gear date and status rules, the closed-
  trade gear, group sizing and per-account warnings, group split stops, the short block, manual
  marks, and the schema 1→4 migration. Replaces save() and confirm() while it runs and restores the
  real book after, so it cannot write. 57/57 on 901dad1.
- **Shown to fail:** one cent added to `riskAtStop` fails all nine AUM and stop cases; a no-op
  `syncStatus` fails both status cases; the old nearest-share rule fails the two cases where it
  differs from rounding up within fuzziness.

### 2026-10-26 — v2.0-dev, group popups and cleanup

- **Group Buy, Sell and Stop match the single dialogs.** Percent of each leg, with a live preview per
  account (shares after, break-even, the same warnings), and split stops as a percentage of each
  leg — rungs summing to 100% hand the rounding remainder to the last rung so no share is left
  uncovered by flooring.
- **Buy/Sell warnings kept** (buying power, uncovered shares), by Steve's decision, though the
  outline said none.
- **Fast calc starts on tier A** on load, after any trade opens, and on clear.
- **Max stop width ruled out** — min allocation covers it (see Ruled out).
- **Cleanup:** hover bubbles on the six settings that had none; v1.3 card handlers and CSS with no
  callers removed; `deleteTrade` deletes from the trade's own account (register #7); stale
  "phase 4" comments corrected; SESSION-HANDOFF.md rewritten for v2.
- **Checked against the 2026-10-22 export:** schema 1 → 4, 48 closed trades all Legacy across 12
  setup texts, none left holding shares, `compounded` equal to realised on every one, AUM $1,030.79
  against $1,028.09 at cost (DOCS's stop locks $2.70), every tab renders with no errors.

### 2026-10-26 — v2.0-dev, shorts, lots, marks, setups, closed-trade gear (V2-PLAN decisions 8–12)

- **Unstopped short setting**, Block by default, Warn as the alternative.
- **Lot rounding works**: On/Off and "to the nearest multiple of:", per account, default 1,
  consumed by `tierSize` with the fuzziness rule. Closes register #37.
- **Manual marks popup** when no key is set, Wheeler-style, all accounts. v2 had no way to mark a
  position by hand at all before this.
- **Setups are one list**, SCHEMA 4. Free-text history shows as Legacy until refiled; the gear
  takes a list rather than free text, which closes register #42's two-vocabularies problem.
- **Gear on closed trades**, including the fields that lock at open (ticker, AUM and 1R at open),
  because a fat-fingered value in v1 had no correction path.

### 2026-10-26 — v2.0-dev, takeover fixes (decisions in V2-PLAN.md, "Settled 2026-10-26")

- **Sizing is off AUM = cash + stop × shares** (`aumOf`). Unstopped long shares count at a $0
  stop and are flagged; unstopped shorts flagged as unbounded. Closes the protected-equity To do
  item above. The `_dev/compare.js` harness now differs from v1.3 on `rUnit` wherever positions
  are open — by design, not a regression.
- **One sizer.** `tierSize` takes the largest count under the risk budget and max allocation, or
  the share just over when inside fuzziness. New Trade's blank-shares fallback and group New Trade
  used their own floor-only sizers that ignored fuzziness and max allocation; both now call it.
  Group mode disables the Shares box rather than silently ignoring it (register #5, which was live).
- **Fixed:** Send → New Trade carried the wrong tier's size whenever A+ or B was selected (B sent
  A+'s count, 4× the risk). Clearing a date in the gear moved the event before the entry and erased
  its realised P/L. Deleting or editing an earlier event could leave a "closed" trade holding
  shares, hidden from Portfolio — status now follows the shares (`syncStatus`). Gear dates refuse
  the future and anything before the entry. An unstopped position counted as house money in the
  book bar. Group heat and cold streak summed R across legs. Modal input listeners piled up and
  threw after close. Hide values printed `&middot;` literally in inputs.
- **Coaching text removed** throughout, Closed Trades and Statistics included. The two loss-tag
  tiles keyed on hard-coded tag names became one tile counting whatever tags exist.

### 2026-10-21 — v1.3, internal R and account R

- **Targets are internal to the trade.** `ladder()` now prices `entry + k × riskPerShare`, so a $10
  entry stopped at $9.75 targets $10.25 and $10.50 at any size — and they do not move when the
  position is trimmed or the stop raised. This supersedes v1.2.4 entirely: that fix made the ladder
  whole-sequence, which was right against the old definition but the definition itself was the
  problem. Share count, tier and realised profit have all dropped out of the formula.
- **Closed trades carry both multiples.** `stats()` returns `rmInt` (realised ÷ what the position
  was built to lose) alongside `rm`. Verified on the stated case: $10 → $11 at half size is 4.00R
  internal, 2.00R account; at full size 4.00/4.00, at quarter 4.00/1.00.
- **Statistics and charts are unchanged — account R throughout.** That is deliberate: the account
  multiple is the one that compounds.
- **The breach pill moved to internal R**, threshold −1.25 rather than −1.50. On the account
  multiple a half-size stop-out reads −0.5R and a quarter-size one −0.25R, so the old test almost
  never fired on small tiers no matter how far past the stop the fill landed. Whether the stop held
  is an internal-R question by nature.

**Follow-on worth deciding:** `bookStats` "loss discipline" still counts losses at or under 1.2
*account* R. That has the same flaw the breach pill just had — a half-size trade that blew through
its stop by 2× shows −1.0R account and passes. It is a question about stops, so it probably wants
`rmInt`. Not changed, because it moves a published statistic.

### 2026-10-21 — v1.2.4, targets are whole-sequence

- **Reported as a wrong +1R target; the arithmetic was right and the definition was wrong.** Steve
  computed +1R on a 0.5R position as entry + 2× the stop distance ($32.17) and the app showed
  $33.04. Reproduced: the open-card ladder divided by the *current* share count, so a 33% trim
  raised the target. Confirmed by solving for the inputs — every fit implied a trim of 33.3–33.7%.
- **The real fault was that the ladder was the only R figure in the app ignoring realised profit.**
  A closed trade's multiple is `realized/rUnit`; Total (mark) is `(realized+open)/rUnit`. Only the
  ladder quoted "another full R on what is left". `ladder()` now takes `realized` and prices
  `avg + side*(k*rUnit − realized)/Q`.
- **The practical size of it**, on his trade (≈$97k, 285 sh, 96 trimmed at $33.72): the position was
  already at **+1.91R**, and the ladder said 2R was $35.60 — $1.88 away. The true 2R was **$33.95**,
  23 cents away. That is a hold-or-exit decision, not a rounding difference.
- Unchanged where nothing is realised, so an untouched position still quotes $32.17. Group card
  sums realised across legs. Dropped "from avg $X" from the label, which implied an anchor the
  ladder no longer uses.

### 2026-10-21 — v1.2.3, initial risk

- **New tile: Initial risk**, between Stop and If-stopped, so the three stop-related tiles read in
  order — where it sits, what it was built to lose, what it does if it hits. Carries R in the value
  and per-share dollars ⎪ % of price ⎪ % of equity underneath. All four from the entry event, so
  later adds on a legacy trade cannot distort what the position was *opened* risking.
- **% of price is the stop width**, which is the same number the max-stop-width backlog item wants
  to police. If that item is built, read the threshold against this figure rather than recomputing.
- **Keeping one row cost a column**, so Open ⎪ realized gave up its two-column span: the total now
  sits in the value with the split underneath. Seven tiles, one row, 151px each at 1440px.
- Stress-tested at the extremes: a $2.5M account on a $1,750 name (`$1,687,950.00` still one line),
  a sub-penny name at 1.1155/1.1125, and a trade with no stop recorded at entry.

### 2026-10-21 — v1.2.2, the Stop box

- **Jump-to buttons and the ADR setter removed** from the Stop panel on both cards, leaving the
  price field and Move. `stopTo`, `setAdr` and `gSetAdr` went with them, and so did `roundPx`,
  `tickRef` and `decimalsOf` — the tick-inference existed only to round those computed stops, so
  with no computed stop it was dead code.
- **Action row 122px → 81px.** Removing the content was not what did it: Trim holds five controls to
  everyone else's two, wrapped to a second line in a 273px panel, and dragged all four panels to
  that height. `.actions.actrow` proportions the row above 1120px so Trim gets 436px and the rest
  218px. Nothing wraps now.
- **The current stop moved into the Stop panel's title**, which removed the sub-label line.
- **Consequence worth knowing: `t.adr` is now fixed at entry.** The New Trade field sets it and
  nothing can change it afterwards — `doAdjust` covers quantity and average price only. A mistyped
  ADR is permanent on that trade. If that bites, the place for it is the Adjust panel in the event
  log, alongside the other corrections.

### 2026-10-21 — v1.2.1, compaction

- **Risk budget (R) removed** from both cards, with `setBudget`/`budgetTo`/`gSetBudget`/`gBudgetTo`.
  Inert once adds went: its only effect was changing a pill from "0.5R budget" to "1R budget" while
  nothing read the number, so it could contradict what the trade was actually sized at. `derive()`
  and both event logs still replay historical `budget` events.
- **Position card: thirteen metric tiles down to six**, grouped by the question each answers rather
  than one per stored number. Position (with cost), Value (with last and % of equity), Stop (with
  b/e), If stopped (with R and sequence), Open ⎪ realized spanning two columns (with total and R),
  Daily vol (with the ADR at entry). Every figure survives; one row at desktop width instead of two.
- **Actions: six down to four** — Mark, Trim, Stop, Close. One clean row. **Adjust (override) moved
  into the event-log disclosure**, which is where a correction belongs rather than beside the things
  done daily.
- **New Trade sizing answer is four labelled tiles**, not a paragraph: Risk ⎪ share, Cost, BP free,
  Risk taken. The capped case keeps one line of prose, being the only part where the remedy is not
  obvious from the figures. Vol line cut to "0.8 ADRs to stop" plus the 1.5-ADR alternative.
- **Plan fields get three columns** rather than two and an orphan (`.split3`, above 900px).
- Dropped two explanatory lines under Trim on both cards, per the terse-copy preference.

### 2026-09-19 — v1.1.1, three bug fixes

- **Trimming now moves the portfolio value.** Realised P/L only reached equity at the close, so a
  trim banked profit the book could not see. New `syncCompound(t, acct)` folds in the difference
  between a trade's realised total and the part already counted, tracked on `t.compounded`. Wired
  into trim, close, undo, adjust, and both group equivalents, so no path can double count. Backfill:
  closed trades start at their realised total (the old close already added it), open trades at zero,
  so the next realising event catches up any pre-existing trims — that is the correction, not a side
  effect of it. Unrealised P/L still never moves equity; decisions stay cost-based.
- **Buying power after a trim** was a symptom of the above, not a separate fault: `bpUsed` fell
  correctly with the share count, but total buying power is equity × margin, and the equity half was
  frozen. It tracks now.
- **Adds respect buying power.** `maxAdd` had no buying-power term at all — on a fully deployed
  $100,000 cash account, a 10c stop offered 9,000 more shares of a $100 name, about $900,000 of
  stock. It now takes the smaller of risk and cash, reports which is binding, and separates "no room
  on risk" from "no room on cash" since the remedies differ. Group adds pass their own account.

### 2026-09-19 — v1.1

- **Deposit / Withdraw on the Desk.** Manual AUM editing fought the compounding mechanism: a broker
  balance carries unrealised P/L on open positions, so keying it in double-counted that money when
  they closed. Cash movements are deltas now, recorded in `pf.cashFlows` and listed under the Desk
  with the equity each produced. The dialog previews new equity and new 1R, and warns (does not
  block) when a withdrawal leaves less buying power than open positions are standing on. Removing a
  movement reverses the equity and deletes the record rather than offsetting it. Per-account buttons
  in the group equity table. `cashFlows` is additive and backfilled in `normalize()`, so SCHEMA
  stays 1 — bumping it without a migration to point at would be noise.

### 2026-09-01 — layout

- **Labels are bottom-justified.** The auto margin moved from above the input to above the *label*,
  so label and input travel down together. A label that wraps to two lines no longer leaves its
  one-line neighbours floating at the top of a tall cell — every label now sits on the line directly
  above its own box, and the controls still share a baseline.
- **Desk is one row of nine** (`.fields.deskrow`). The tier boxes hold "0.25" and were sized down to
  74px, which is what buys the row. Compound was widened to 132px purely to keep its label on two
  lines like its neighbours: at three it alone set the row height and cost 14px across the panel.
- **New Trade: Tier widened to 168px, Concept gave up the width.** Tier carries
  "A &mdash; 0.5R ($500.00)" and was truncating; Concept is the one field with nothing to lose.

### 2026-09-01 — after the review

- **No Side field on New Trade.** The stop already carries the direction — below the entry is a
  long, above it a short — so `sideFrom()` now serves both Fast calc and New Trade. A direction you
  can set independently of your stop is a direction you can set wrong. The inferred side shows as a
  LONG/SHORT pill on the sizing answer, and matching entry and stop is the one refused case.
- **New Trade fits one row** above 1120px (`.fields.oneline`), falling back to the wrapping grid
  below that. Seven fields, inputs sharing a baseline, no horizontal overflow.
- **Money split into three scales.** `fmtE` whole dollars for equity and buying power, where cents
  are noise and cost a column of width; `fmt$` always exactly cents for risk, cost, value, P/L and R
  in dollars; `fmtP` up to four decimals for anything per share. That last one is not cosmetic — at
  1.1155 against a 1.1125 stop, risk per share is $0.003, and two decimals printed it as $0.00.

### 2026-09-01 — pre-1.0 review pass

- **Marks refresh the whole book.** `refreshMarks`, `pollMarks` and the boot refresh all read
  `state.trades`, which in a group is the *first member only* — every other account kept stale
  prices, falsifying its open P/L, heat, buying power and vol check. Now `allOpenTrades()` across
  every portfolio, deduplicated by ticker: one request per distinct symbol applied to every position
  holding it, so four accounts in one name is one call. `429` now reads "rate limited" rather than
  "failed".
- **Cold-streak brake spans the scope** (`scopeTrades`), not the first member. Still advisory.
- **Wash-sale check spans every account** and names the one the loss was in — the rule follows the
  taxpayer, not the book, and the cross-account case is the one people miss.
- **Apostrophes in account names no longer break their row controls.** New `jsq()` escapes for JS
  *then* for HTML; `esc()` alone produced `&#39;`, which the parser decoded back before JS parsed
  the handler. Fixed at all five remaining sites.
- **Save failures are loud.** `save()` returns a boolean and raises a persistent red banner naming
  the error, with an Export my book button that bypasses storage entirely. Silent failure was the
  worst outcome in the file: correct on screen, gone on reload.
- **Schema version.** `root.v = SCHEMA`, stamped on new books and backfilled in `normalize()`.
- **Storage key renamed** `cal.v1` → `rcalc.v1`, read across once on load with the old entry left
  untouched as a fallback, and an amber confirmation banner so the migration is visible.
- **Import confirms** before replacing a non-empty book, stating what is discarded and what arrives,
  and pointing at Download .json first — the box holds the incoming data, not a copy of yours.
- **Backup nudge**: amber label on the Desk header at `BACKUP_DAYS` (6) since the last real backup.
  Only Download and Copy count; Export to box only puts JSON on screen.
- **Heat cap and cold streak stopped claiming enforcement they never had.** Both say "flagged, not
  blocked", and the heat breach now also lands under the Open trade button, where the decision is.
- **Member opt-outs are loud**: amber count plus the names, and a line saying they persist.
- **Money carries cents, and up to four decimals when the number has them.** One `MONEY` format for
  `fmt$`/`fmtP`. `roundPx` takes the tick from the price typed for that trade, so 110.25 gets cent
  stops and 1.1155 keeps four decimals — a flat 4dp rule produced unplaceable prices like 110.2563.
- Removed the duplicated `live marks` section header and the last `cal-` filename.

### Earlier

- 2026-09-01 — **ADR % at entry** box on each open position. Needed a new stored field: `t.adr` is
  live and editable, so editing it destroyed the figure the stop and size were chosen against.
  Trades now carry `adrAtOpen`, written by both open paths, with the per-share dollar move at the
  entry price and the current ADR in amber when they diverge. Existing trades backfill from `t.adr`
  in `normalize()` — exact where the ADR was never edited. Group cards carry it on the summary line
  rather than per leg, since every leg is opened off one form.

- 2026-09-01 — Fixed **Collapse all / Expand all** in group mode. They date from the first upload
  (891ba27) and had never worked there: the buttons set `t.collapsed` on each trade, while group
  cards read `root.gcollapse[gid]`. Account mode was always fine. `collapseAll` now writes whichever
  flag belongs to the renderer on screen, keying group cards the same way `render()` does so a trade
  opened in one member only (`solo:<id>`) collapses too.

- 2026-09-01 — **Weighted ADR** tile on the Open Positions bar, next to open heat: sum of each
  position's share of equity times its own ADR, plus the dollar equivalent. Absolute value so shorts
  count; across a group it is total ADR dollars over total equity. Positions with no ADR are counted
  and named in amber, since they can only make the figure read low. No colour thresholds on the
  number itself — what counts as too much daily movement is a judgement, not a constant.

- 2026-09-01 — **Clear** button on New Trade, matching the one in Fast calc. Right-hand end of the
  Open trade row, deliberately not beside the button, since it wipes a written-out plan. Both open
  paths reset through the same `clearNewTrade()` so nothing can drift. Caught an existing gap doing
  it: ADR % was in neither reset list, so it survived an open and was recorded onto the next trade.

- 2026-09-01 — Per-account **Fill** column on the group New Trade table, sitting after Equity. Blank
  means the shared entry. It deliberately does **not** resize: size is settled at the shared entry
  (usually via Fast calc), and the fill only sets the price the trade is recorded at, plus the cost
  and allocation that follow from it. The point is accurate tracking, not sizing — every closed-trade
  statistic reads back the entry price. Cent steps on the arrows. A fill past the stop warns in amber
  but still opens. Fixed two latent bugs alongside it: the buying-power tooltip rendered its own
  source text, and an account name containing an apostrophe broke the row handlers (row index now).

- 2026-08-31 — Five date notes under the masthead clock, in gold, keyed MM-DD: New Year, Valentines,
  tax day, 4 July, and 24-26 December sharing the Christmas one. Deliberately impersonal — the repo
  is public, so no names or birthdays.

- 2026-08-31 — Masthead clock, right-justified opposite the wordmark. 24-hour with gold colons and
  tabular figures so the digits do not shuffle as they tick; weekday and date beneath. Updates every
  second and touches only its own element, so it cannot disturb a field being typed into. The market
  open/closed half was ruled out — see above.

- 2026-08-29 — Gold vertical bar replaces the slash wherever two parallel things sit side by side, in
  a label or a value: win rate, avg win/loss, avg days held, winners/losers, long/short, Concept |
  setup, Mark | last price, Trim | take profit. Left alone where the slash is not a separator —
  "R / last 5" is a unit, "P/L" and "R/day" are abbreviations, and the 25%/50% error text is prose.

- 2026-08-29 — Win rate shown three ways, each stricter, all over the same denominator (every closed
  trade): raw (above zero), ex-scratch (above +0.10R) and decisive (at or above +1R). No loss rate,
  no fractions on screen, gold separators. Scratch band -0.05R to +0.10R, wider on the positive side
  so a bad fill on a breakeven stop still reads as a scratch.
- 2026-08-29 — Every closed-trade statistic now also heads the Charts & Statistics panel, above the
  graphs. bookStats() and statsHtml() were extracted so the tally and the panel cannot diverge; in a
  group the panel follows the account picker while the tally keeps showing group totals.

- 2026-08-29 — Fast calc on the Desk: price, stop, tier, shares, and nothing else. Side is inferred
  from which side the stop sits. Works per account and per group, honours buying power identically to
  New Trade, and records nothing. "Send to New Trade" carries price, stop, side and tier across and
  focuses the ticker, so a trade is sized before the order and recorded after it without being typed
  twice.

- 2026-08-29 — Margin and buying power. Per-account setting (Cash / 2x / 4x / 6x) on the Desk, and a
  column in the group members table. Buying power = equity x multiple; open positions consume it at
  their mark. Sizing takes the lesser of the R-derived size and what buying power allows, and states
  the fraction of an R that leaves you taking. Book bar shows buying power used, amber past 80%,
  red at 100%. A ceiling only — no maintenance requirements or per-security haircuts.
  Deviation from the request: one dropdown with "Cash — no margin" as the first option, rather than a
  checkbox plus a level. Same information, and it cannot reach the inconsistent state of margin
  unticked with 4x still selected.

- 2026-08-29 — Targets back, informational only and trimmed to +1R and +2R, in both New Trade and
  Open Positions and in both account and group mode. A target price does not depend on account size
  (shares scale with R, so k·R/shares reduces to k·risk-per-share/mult), so one row serves a whole
  group; the open-position line weights across the legs. Nothing is pre-placed and nothing acts on
  them. A rung goes green once the last mark has passed it.

- 2026-08-28 — Gold divider in the tab strip, separating what you select (accounts, groups) from what
  you do (new account, new group, members, delete).

- 2026-08-28 — Group box is a bordered container with real padding, height-cancelled by a negative
  vertical margin, so the tab row does not grow when a group opens. (An outline was tried first and
  collided with the pill edges — it paints with no padding of its own.) 5px clearance all round,
  zero desk shift.
- 2026-08-28 — Members picker is a dialog with a checkbox per account (showing equity and open count,
  and naming the group when one is already spoken for) plus a group dropdown once more than one
  group exists. Edits are held as a draft across every group, so you can move an account out of one
  and into another and save once; the picker marks which groups have unsaved edits. Cancel discards
  the lot. The comma-separated prompt is gone.
- 2026-08-28 — New Trade puts Shares first and in gold: it is the number you act on.
- 2026-08-28 — Position P/L % added beside % equity in Closed Trades, account and group views alike.
  Realized over capital deployed (every entry and add), against realized over equity at open.

- 2026-08-28 — **Account groups built.** Groups sit in the tab strip with a leading dot and open out
  into a bordered box holding their member accounts; grouped accounts no longer appear as top-level
  tabs. The desk shows the shared ruleset plus a per-account equity table. New Trade lists one row
  per account with a tick box, equity, 1R, risk, shares, cost and allocation, and names any account
  that sizes to zero. Open Positions render one card per group trade with a row per account across
  Stop, Last, Open P/L, Open P/L %, Equity P/L %, Realized, Seq at stop, Total, Cost, Value and
  Allocation, over one set of controls applied to every leg on its own numbers. Closed Trades shows
  the group total on the line and per-account statistics in the expansion. Charts take an account
  picker, since none of those statistics survive pooling across accounts of different size.
  Trims broadcast as a percentage, never a share count. Deleting a group hands each member a copy of
  the ruleset so open trades keep sizing against the numbers they were opened under.
- 2026-08-28 — Targets removed from both panels pending a rework (now on the to-do list).

- 2026-08-28 — Reviews-due badge mirrored onto the Desk header, so the queue is visible from the top
  of the page whatever is collapsed. Both badges render from one function and cannot disagree.

- 2026-08-28 — 30-day review built. Every closed trade has its own field beside the re-trade review;
  the row takes a gold left rail, a gold dot and a faint gold wash once 30 days have passed with it
  empty, and clears the moment anything is written. The count sits in the section header so it is
  still visible with section 04 collapsed. The panel label reads "due now", "done", or "in N days".
- 2026-08-28 — Wash-sale flag on new trade entry: naming a ticker you closed at a loss inside the
  last 30 days shows an amber line under the Open trade button, citing the most recent loss and
  counting any others in the window. Non-blocking, and no basis maths — that stays with the 1099-B.
- 2026-08-28 — MAE/MFE dropped for good: the to-do item, the dead hi/lo tracking, the excursion
  computation and the parked notes are all gone. Recoverable from git history if it ever returns.

- 2026-08-28 — Single gold set to the darker metallic #b08d3f, applied to every gold instance:
  masthead R, prose emphasis, max-add bolds, target rungs, checklist bolds, open heat, and the
  time-series chart stroke and fill. 5.5-6.2:1 on the grounds it sits on.

- 2026-08-28 — All in-app "Cal" references removed: the panel heading is now "Max add", plus the add
  qty placeholder, the live max hint, the zero-max error, the re-trade prompt and the failed-import
  message. Only the README's note about the original cal.xlsx still names it, which is history.

- 2026-08-28 — Annualised return removed: on short holds it produced six-figure percentages wide
  enough to force horizontal scrolling, and the number was never load-bearing.
- 2026-08-28 — R distribution axis carries at most five ticks (worst R, zero, two through the winning
  side, best R) instead of one label per bucket.
- 2026-08-28 — Open positions show position cost, current value and allocation as a percentage of the
  equity the trade was sized against.
- 2026-08-28 — Empty Open Positions message moved inside the collapsible body; it was sitting in the
  header card and stayed visible when the section was shut. Also removed a duplicate of it.

- 2026-08-28 — Collapsed trade row sits at the same height as the expanded one, and is centred in its
  card: the header keeps the card's own padding and loses only the trailing margin it needs when
  metrics follow it. 17px top in both states.

- 2026-08-28 — Finnhub key moved to Data Management with the other non-trade settings. The Refresh
  marks button now sits on the Open Positions header, next to what it updates, and turns amber with a
  count when any position is stale. Staleness centralised on one STALE_HOURS constant.

- 2026-08-28 — Section labels trimmed to the substantive word and set in Title Case, with the index
  matching: Desk, New Trade, Open Positions, Closed Trades, Charts & Statistics, Data Management.
  "Position size" and "Tally" both restated what the calculator is.
- 2026-08-28 — Index rail uses its own shorter labels (Open Trades, Statistics, Data) so it can sit at
  118px; that also let the rail appear from 1120px wide instead of 1180px.

- 2026-08-28 — R distribution buckets now span only the range actually traded, worst loss leftmost and
  best win rightmost, with the top bucket opened out so a trade landing exactly on a boundary gets
  its own column.
- 2026-08-28 — Open trade is gated on all four pre-trade checks, and moved above the plan panel, which
  now opens by default. The button states how many checks remain rather than sitting dead.
- 2026-08-28 — Section 03 header moved inside the book-bar card so every section shares a card edge.
- 2026-08-28 — Controls and buttons share a row height. Ticker and its toggle no longer split across
  lines on narrow screens.
- 2026-08-28 — One gold (#dfbd69) everywhere, prose gold bolded. Open heat is gold at rest and red
  only when the cap is breached.
- 2026-08-28 — Annualised caveat moved off every row onto the column header.
- 2026-08-28 — Clear all data, behind two confirmations, exporting the book to the box before it goes.

- 2026-08-27 — Closed-trade metrics: days held, R per day, % of equity at open, annualised return,
  and MAE/MFE. Annualised figures under a week carry an amber asterisk — extrapolation, not a
  forecast. MAE/MFE is measured in multiples of the per-share risk taken at entry, so it compares
  across trades of different size; note it is a different R basis from the account-level R multiple
  column beside it. Highs and lows are seeded from prices the app has seen and overridable by hand,
  since it cannot know the true intraday range. (MAE/MFE removed again 2026-08-28.)
- 2026-08-27 — Charts & statistics section (05), added to the index: R distribution, cumulative R,
  P/L per trade, cumulative P/L over trades and over time, P/L % over time, equity curve. Plus a
  statistics panel — days held winners vs losers, R per day, max drawdown on the R curve, long/short
  expectancy — and expectancy tables by tier and by concept.
- 2026-08-27 — Every section collapses, on one shared mechanism; the tally's bespoke toggle folded
  into it, migrating the old flag.
- 2026-08-27 — Date fixes: Escape backs out of an edit, saving with nothing changed just closes the
  pickers instead of erroring, future dates are refused, and same-day events are allowed so a day
  trade stops being an ordering error. Edits keep each event's clock time, so intraday order holds.
- 2026-08-27 — Gold deepened to #dfbd69 with #b08d3f for larger type.

- 2026-08-27 — Dates are now edited inline: click any date in a closed trade's event log to swap it
  for a picker, and a Save dates button appears beside the delete control. Per-event rather than a
  pair of summary fields, so each event can be corrected on its own. Rejects an edit that would put
  events out of order, rolling every date back rather than half-applying.
- 2026-08-27 — Navy-and-gold palette: gold on the masthead R and on emphasis through the body
  (#c9a227, 7.5:1 on card ground). The blue accent on buttons, the Cal-says panel and the rail is
  untouched — say the word if that should shift to navy/gold too.
- 2026-08-27 — Sticky section index on the left, wide screens only, with the current section marked.
  Needed trailing scroll room below the last card: without it the final two sections share the
  closing viewport and neither can be isolated or highlighted correctly.
- 2026-08-27 — Live marks re-added: optional Finnhub key, manual refresh, and a one-minute poll that
  holds off while a field is focused. Marks only ever move the last price, never a stop or a size.
- 2026-08-27 — Stop panel rebuilt: labelled "Move stop to" and "Average daily range" rows with the
  current value shown beside each, real placeholders instead of values masquerading as them, and the
  breakeven / 1R-trail shortcuts moved to their own "jump to" row showing the price they apply.
  Those shortcuts now snap to a price you could actually enter as an order, so the button label and
  the level it sets are the same number.
- 2026-08-27 — Dropped the stop field from Adjust (override). Duplicated the Stop panel.
- 2026-08-27 — Loss audit reworked to three causes that call for three different responses:
  *Thesis broken* (nothing to fix), *Stopped by noise* (the stop was too tight), *Rule violation*
  (a word with yourself). Retired "breach": a stop that gaps through shows up as a worse R multiple
  anyway. Added a **Rule violations** stat. A retired tag still on an old trade is kept and labelled.
- 2026-08-27 — Removed the four-button explainer strip at the top: descriptive only, wired to nothing.
- 2026-08-27 — Default portfolios reduced to a single `Trading`.
- 2026-08-27 — Default tier budgets set to A+ 1R / A 0.5R / B 0.25R.
- 2026-08-27 — Removed the per-trade "Custom R" entry field. The three tiers cover it. (The mid-trade
  "Risk budget (R)" control on an open trade card is a different thing and stays.)
- 2026-08-27 — Fixed baseline alignment in the settings grid: controls now sit flush at the bottom of
  each cell, so a two-line label no longer knocks its row out of line.
- 2026-08-27 — Generic placeholders: ticker `xxx`, shares `auto`.
