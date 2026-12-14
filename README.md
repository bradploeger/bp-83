# BP-83

A graphing calculator app for phones. It is Plotline Grapher from Brad's Toolbox (equations, mod-p curves,
sliders, roots and intersections) rebuilt around the TI-83's keys, menus and features.
One TypeScript codebase runs as an Android app, an iOS app (via Capacitor), a Windows desktop app (via Electron)
and a web page.

## What's in v0.1

**Kept from Plotline Grapher**
- Functions of X, implicit equations in X and Y (e.g. elliptic curves `Y^2 = X^3 + AX + B`), and congruences
  `… (mod p)` drawn as whole-number solution points with a solution count (and curve points with ∞)
- Any letter other than X and Y becomes a slider, with play/animate
- Root and intersection markers, tap-to-read values, pan, pinch-zoom, engineering-paper grid, light/dark theme
- Table of values that also lists every Y of an equation or congruence
- The same example entries (tap them in Y=)

**TI-83 functionality**
- Home screen: history, `Ans`, ENTRY recall, `STO→` to A–Z/θ, lists, matrices and window variables, `:` to chain,
  implicit multiplication, open parentheses close themselves, TI error names (ERR:SYNTAX, ERR:DOMAIN…) with an explanation
- Keypad with 2nd, ALPHA and A-LOCK, laid out like the TI-83 (TI-83 placement of MATRX and FINANCE). ALPHA letters differ in one way:
  D is on VARS and the later letters each sit one key earlier than on a TI-83, which frees ALPHA (−) for `=`
  (handy for equations in Y=). `=` is also in TEST (2nd MATH)
- MODE: Normal/Sci/Eng, Float/0–9, Radian/Degree, Func/Par/Pol/Seq, Connected/Dot, Real/a+bi/re^θi
- Graphing: Y= (Y1–Y0, X1T/Y1T…, r1–r6, u/v/w with u(nMin)), WINDOW, FORMAT, ZOOM (ZBox, Zoom In/Out, ZDecimal,
  ZSquare, ZStandard, ZTrig, ZInteger, ZoomStat, ZoomFit, ZPrevious), TRACE (arrows, type a value to jump, ENTER recenters)
- CALC: value, zero, minimum, maximum, intersect, dy/dx, ∫f(x)dx (shaded)
- TABLE and TBLSET
- MATH (►Frac, ►Dec, ³, ³√, ˣ√, fMin, fMax, nDeriv, fnInt, Solver, solve), NUM, CPX, PRB; TEST and LOGIC; ANGLE
- Lists L1–L6: STAT EDIT spreadsheet, LIST OPS and LIST MATH
- STAT CALC: 1-Var and 2-Var Stats, Med-Med, LinReg(ax+b), QuadReg, CubicReg, QuartReg, LinReg(a+bx), LnReg, ExpReg,
  PwrReg, Logistic, SinReg; storing RegEQ to a Y= function; regression and statistics variables in VARS
- STAT TESTS: all 16 TI-83 tests and intervals (Z/T tests and intervals, 2-sample versions, proportion tests and
  intervals, χ²-Test, 2-SampFTest, LinRegTTest, ANOVA) with Data/Stats input
- STAT PLOT: scatter, xyLine, histogram, modified box plot, box plot, normal probability plot
- DISTR: normal, t (incl. invT), χ², F, binomial, Poisson, geometric pdf/cdf
- MATRX [A]–[J]: editor, det, transpose, inverse (`^-1`), identity, randM, augment, rref/ref, row operations, cumSum
- FINANCE: TVM Solver (N, I%, PV, PMT, FV, P/Y, C/Y, END/BEGIN), tvm_ functions, npv, irr, bal, ΣPrn, ΣInt, ►Nom, ►Eff, dbd
- DRAW: ClrDraw, Line(, Horizontal, Vertical, Tangent(, DrawF, Shade(, DrawInv, Circle(, Text(, Pen; Pt-On/Off/Change,
  Pxl-On/Off/Change, pxl-Test(; StorePic/RecallPic and StoreGDB/RecallGDB (0–9); ShadeNorm(, Shade_t(, Shadeχ²(, ShadeF(.
  From the home screen they work as commands (chain them with `:`). From the graph screen, Line, Horizontal, Vertical,
  Circle, Text, Pen and the point/pixel items become touch tools with Undo. Drawings in graph coordinates move with
  pan and zoom; pixel items and Text( use the TI-83's 95×63 pixel screen, scaled to the phone, and stay put.
  Drawings stay until ClrDraw (the TI-83 also erases them when the graph changes)
- PRGM: TI-BASIC programs. EXEC, EDIT and NEW menus; a program editor driven by the keypad (ENTER splits a line,
  DEL at the start joins it to the line above); CTL and I/O menus inside the editor.
  - Control: If, Then, Else, For(, While, Repeat, End, Lbl, Goto, IS>(, DS<(, Menu(, prgm (subprograms), Return, Stop, DelVar
  - I/O: Disp, Output(, Input, Prompt, Pause, getKey (TI-83 key codes), ClrHome, DispGraph, DispTable, ClrTable
  - Strings Str1–Str0 with `+`, `=`, sub(, length(, inString(, expr(, Equ►String(, String►Equ(
  - Mode and format settings (Radian, Degree, Fix, Func, Param, AxesOff…), DRAW and STAT commands, element stores like `5→L1(3)`
  - Programs show on a 16×8 text screen like the TI-83's. ON (or Break) stops a program; an error offers Quit or Goto,
    which opens the editor at that line
  - Import .8xp/.83p files (PRGM ▸ NEW); TI-84-only commands come in as `?` to edit. Sample programs are in PRGM ▸ NEW
  - Built in: **UNITS**, a unit converter for 12 types (volume, length, weight & mass, temperature, energy, area,
    velocity & speed, time, power, data, pressure, angle) and 102 units. It's a normal TI-BASIC program generated from
    the table in `src/prgm/units.ts`; it's installed once, and Add sample programs brings it back if it was deleted
- CATALOG of every function and command
- About screen (2nd ON): version, build and platform, credits and links, disclaimers and open-source notices.
  The version comes from `package.json` and the build ID from the git commit, filled in when the app is built
- A Bluetooth or desktop keyboard works too (type `sin(` and it becomes the SIN token)

**Not yet**
- RCL, LINK, exporting .8xp files, TI-84-only commands, Ask mode in TBLSET, Xres, landscape layout

## Privacy

Everything is stored in the app's local storage on the device. The app makes no network requests, has no accounts
or analytics, and the Android build declares no INTERNET permission. Fonts are bundled.

## Build

Needs **Node 24+** (the Capacitor 9 CLI requires it), Android Studio for Android, and Xcode on a Mac for iOS.

```sh
npm install
npm test            # engine and TI-BASIC interpreter tests

npm run dev         # run in a browser at http://localhost:5173
npm run android     # build the web code, copy it into android/, open Android Studio
npm run ios         # same for iOS (on a Mac)
```

In Android Studio, Run ▶ installs it on a phone or emulator; Build ▸ Generate Signed App Bundle makes the `.aab`
for Google Play. After any change to `src/`, run `npm run cap:sync` (or `npm run android`) again.

The app ID is `com.arkturis.bp83` (in `capacitor.config.ts`). Change it before the first store upload if you want
another one; it can't be changed afterwards. Icons and splash screens are generated from `assets/` with
`npx @capacitor/assets generate`.

The web build (`npm run build` → `dist/`) uses relative paths, so it can also be dropped into the toolbox site,
for example as `tools/bp83/`.

## Windows (Microsoft Store)

The Windows app is the same web build inside Electron (`electron/main.cjs`). It runs fully offline: the app is
served from inside the package on a private `app://` address, every network request is blocked, and it can't
navigate away. Wide windows show the screen beside the keypad; ⌨ collapses the keypad to its top row.

- Try it on any computer: `npm run desktop`
- Build on Windows: set the three `MS_…` variables below, then `npm run win` → `release/` holds the `.appx`
  (for the Store) and a `.zip` (unzip and run `BP-83.exe` to test; Windows may warn because it isn't signed)
- Or let GitHub build it: push this project to a GitHub repo and run **Actions ▸ Windows build**
  (`.github/workflows/windows.yml`). The `.appx` and `.zip` appear as a downloadable artifact.

To sell it in the Microsoft Store:
1. Create a developer account at storedeveloper.microsoft.com (free for individuals and companies).
2. In Partner Center, create a new app and reserve the name **BP-83**.
3. Open **Product management ▸ Product identity** and copy *Package/Identity/Name*, *Package/Identity/Publisher*
   and *Package/Properties/PublisherDisplayName* into the repo variables `MS_IDENTITY_NAME`, `MS_PUBLISHER` and
   `MS_PUBLISHER_DISPLAY_NAME` (or environment variables, for a local build). Then build the `.appx`.
4. Start a submission: set the price (and an optional free trial) under **Pricing and availability**, answer the
   age-rating questions, upload the `.appx` under **Packages**, and write the Store listing with screenshots.
   Partner Center will ask why the app needs `runFullTrust`: it's how Electron desktop apps run.
5. Submit. Certification usually takes a few days; Microsoft signs the package, so no certificate is needed.

Each new upload needs a higher version: change `version` in `package.json` (0.1.0 becomes 0.1.0.0 in the package).

## Layout

```
src/engine/   tokens.ts (TI tokens ↔ math.js), calc.ts (state, evaluation, formatting, numerics),
              stats.ts, finance.ts, matrix.ts
src/graph/    graph.ts (Plotline renderer + TRACE, CALC, ZOOM, stat plots, sliders, DRAW touch tools),
              draw.ts (DRAW steps, commands and their rendering)
src/ui/       app.ts (keypad, 2nd/ALPHA, menus), home.ts, yeq.ts, table.ts, grid.ts (list and matrix editors),
              forms.ts + screens.ts (MODE, WINDOW, TVM, Solver, tests, CATALOG), menus.ts, commands.ts, persist.ts
src/prgm/     interp.ts (TI-BASIC), screens.ts (program I/O, editor, name prompt), menus.ts, ti8xp.ts (.8xp import), samples.ts
test/         engine.test.ts, prgm.test.ts
android/ ios/ native projects generated by Capacitor
electron/     the Windows desktop app; electron-builder.yml packages it, build/ holds its icons and Store tiles
.github/      workflows/windows.yml builds the Windows packages on GitHub
```

## Notes for publishing

"TI-83" is a Texas Instruments trademark. Calling the app BP-83 and describing it as having "TI-83 style" keys
is the usual way such apps are listed, but avoid TI logos or implying it's a TI product. Phones aren't allowed in
exams that require a TI-83, so store text shouldn't suggest it's exam-approved.

## Manifesto

I build every project by the principles in my personal manifesto on privacy, freedom, transparency and authenticity. BP-83 keeps everything you enter on your device and sends nothing anywhere, and the app shows the full manifesto from its About screen (2nd, ON). Read the full text in [MANIFESTO.md](MANIFESTO.md) or at [bradploeger.com/manifesto](https://bradploeger.com/manifesto/).
