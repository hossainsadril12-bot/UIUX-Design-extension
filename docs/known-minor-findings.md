# Known minor findings

Minor review findings that were triaged as "can wait". This is a copy of the git-ignored `.spine/minor-findings.md`, made on 2026-12-13 so it travels with the repo. The T-numbers refer to the task numbers of each phase plan in `docs/spine/plans/`. Some early entries may already be fixed; check the code before acting on one.

## Phase 1
- T1: manual Chrome smoke test (Step 12) not run; cover in Task 14 manual checklist.
- T1: content/index.tsx — rejection from createShadowRootUi / ui.mount not handled.
- T1: background/content onMessage listeners do not check sender.id.
- T1: rem->px regex in postcss.config.cjs loose (harmless with Tailwind output).
- T2: color tests miss hue units, oklab(), toHsl non-primary hues, srgbChannelToLinear.
- T2: rounding: toHex alpha vs alphaPart (0.999 prints / 1); hue near 360 prints 360.
- T2: lenient parsing (parseFloat trailing junk; legacy comma form accepts slash alpha).
- T2: extractColorTokens matches 5/7-digit hex; misses nested var()/calc() colors.
- T3: compositeOver drops bottom when combined alpha 0 (callers use opaque white); contrastRatio assumes opaque inputs, undocumented.
- T3: contrast tests lack AAA-pass and exact-threshold cases.
- T4: readRootFontSize untested; formatNumber/formatPx print NaN for non-finite input; getBoxRects clamp untested.
- T5: no test that a padded/backgrounded wrapper stops a move; getChildTarget may pick display:none child; getBreadcrumb(documentElement) untested; elementLabel unbounded length (UI should truncate).
- T6: css walker: disabled sheets/@import/nested grouping untested; matchMedia unguarded; CSS nesting not walked; specificity ignored (hover rules can win); inherit/currentcolor stop ancestor walk; var-name regex misses escaped names.
- T7: only first src url checked for http(s); Google link uses replace(/ /g,'+') not encoding; font-dom edge cases (unloaded faces = unavailable, backslash in canvas font string, no canvas ctx) and self-hosted Google copy labelled Google -> Task 14 manual list; collectFontInputs rescans rules per call; test gaps (legacy | Google format, @import, Adobe href host test).
- T8: inspect tests thin (outline, shadow/gradient, SVG, variables, normal->null, approximate, translucent layering, createInspectDeps untested); multi-color shadow/gradient tokens all get first var name; background shorthand missing from candidates; approximate over-flagged; unparsable text color -> black.
- T9: Esc maps to exit even when not inspecting (caller decides); isEditableTarget sees retargeted shadow host, should use composedPath()[0]; role=textbox not detected; copyText fallback steals focus, doc.body null throws; clipboard tests leak navigator.clipboard / execCommand stubs.
- T10: manual Chrome check (drag, theme persistence, 62.5% root font-size) not run -> Task 14 checklist.
- T10: theme load race (toggle before getValue overwritten), light-user dark flash, no .catch, no watch; useDraggable lacks pointercancel/lostpointercapture; no re-clamp on panel height change; a11y labels missing.
- T11: manual checks deferred to Task 14: rings/label, click blocked+locks, arrows, I toggle, Esc/Esc, typing i in page input, scroll tracking, panel buttons while inspecting. No automated tests for App key handling / hover rAF / scroll tick.
- T11: block handlers for *down/*up not mutation-tested; overlay stale on element resize without scroll; arrow selection does not scrollIntoView; contextmenu/touch not blocked; Task 14 must check typing in a real shadow-DOM input.
- T12: letter-spacing px only (no rem); Breadcrumb lastStep=0 can swallow first wheel (use -Infinity), wheel handler passive (page may scroll) -> check T14; wheel test lacks direction/arg asserts; details memo keyed on selected only; manual checks deferred (sections render, copy pastes right value, crumb click, crumb wheel).
- T13: manual checks deferred: Chrome EyeDropper; Firefox screenshot fallback incl hiDPI and UI hidden in capture; real captureVisibleTab under activeTab; Esc during awaiting-click.
- T13: background.ts wiring (ownId=browser.runtime.id) untested; Esc during capturing closes inspect/panel; strict page CSP img-src may block data: decode (silent); picker object new each render re-registers keydown; capture failure gives no user feedback.
- T14: QA page lacks shadow-root input, 62.5% root page, self-hosted Google font fixtures; checklist misses font-dom unloaded face / backslash family; item 27 lacks arrows; README lacks dev-mode folder note; section names reference internal docs; no per-browser pass/fail columns.

## Phase 2
- T1 [LOGIC] measureBetween/nonZero uses length > 0; sub-pixel float noise could draw phantom "0" redlines (consider epsilon, e.g. in Redlines).
- T1 [LOGIC] single-axis separation with no overlap on the other axis places segment at A's center; untested.
- T1 [STYLE] hSeg/vSeg/overlapMid exported beyond the brief's seam (used by Task 2).
- T1 [STYLE] mirrored branches (B above A, B up-left of A, partial overlap with equal edge) untested.
- T2 [LOGIC] touching siblings give gap 0 with zero-length segment (Redlines filters length>0; card would show 0px — acceptable?).
- T2 [LOGIC] display:none skip in siblingGaps untested.
- T2 [STYLE] defaultGetStyle duplicated in measure.ts and element-tree.ts.
- T2 [STYLE] tie on equal gap: first in DOM order wins, untested.
- T3 [LOGIC] parseLength returns NaN/Infinity if rootFontSize is NaN/0 or rem huge; clampSpacing/nudge don't guard non-finite (only-<number>px rule relies on caller).
- T3 [LOGIC] parseLength('-0') returns -0 (harmless).
- T3 [STYLE] tests miss -1rem, +5 rejection, margin rounding.
- T4 [LOGIC] apply() records + emits even if browser rejects the value (store says edited, DOM unchanged).
- T4 [LOGIC] store holds strong refs to detached elements; editedCount counts them until reset.
- T4 [LOGIC] emit has no try/catch per listener.
- T4 [STYLE] tests miss re-apply after reset, stable version() between reads, non-styled element.
- T5 [STYLE] collapseSides tuple type needs `as` cast at call site.
- T5 [LOGIC] buildCss emits malformed shorthand if current() returns '' for an unchanged side.
- T6 [STYLE] nested ternaries in getLayoutInfo; kind lacks explicit LayoutKind annotation.
- T6 [LOGIC] tests miss flex w/o flex-direction, inline-flex gaps, grid px gaps.
- T7 [LOGIC] no composed test of isEditableTarget(keyTarget(...)) + mapKey on a panel input (Task 11 App test partly covers).
- T7 [STYLE] `as unknown as DocumentOrShadowRoot` cast; type guard cleaner.
- T7 [STYLE] CRLF->LF noise on keyboard.test.ts; check .gitattributes.
- T8 [LOGIC] siblingGaps runs on every scroll/resize tick (perf with many siblings).
- T8 [LOGIC] tests miss measureTo outline, disconnected fallback, measureTo===selected.
- T8 [STYLE] redundant null checks in segments condition; rectOf duplicates place.
- T9 [STYLE] liveDraft ref duplicates draft state; add a one-line why comment.
- T9 [LOGIC] tests miss typed negative on padding, arrow with pending draft, Enter unchanged.
- T10 [LOGIC] each-side toggle looks stuck (aria-pressed=true, click no-op) when sides unequal.
- T10 [LOGIC] LayoutSection not keyed by element: eachSide state / field drafts may carry across selection changes.
- T10 [STYLE] header uses -mt-7 to sit in Section title row (fragile).
- T10 [STYLE] tests miss Reset all click, blue edited style, border row, four-field commit, gap commit, other sibling sides.
- T11 [LOGIC] untrusted Alt keyup guard untested (only keydown).
- T11 [LOGIC] pre-existing Phase 1 shadow-input App test likely vacuous: happy-dom doesn't bubble out of shadow roots, so it may never reach the window handler.
- T11 [STYLE] Details.tsx module-level mutable id counter; eslint-disable comment; flushRaf naming; vi.restoreAllMocks scoped to one describe.
- FINAL [LOGIC] Overlay sibling-gap memo: redlines linger after selected element is removed from page until next scroll/resize/edit/selection (check isConnected outside memo).
- FINAL [STYLE] README known-limit line "(the page redlines stay live)" slightly inaccurate after memo.
- FINAL [STYLE] no test that hover-only change skips siblingGaps; clampSpacing(NaN) -> 0 untested.
- Deferred from final review: Minor 4 (page rewrites style attr → Reset restores stale snapshot), Minor 5 (visibility:collapse/opacity:0 siblings), Minor 6 (panel handlers w/o isTrusted; closed root protects).

## Phase 4a
- T1 [LOGIC] FAMILY_NAME is ASCII-only, so non-Latin local font names are rejected (within spec).
- T2 [STYLE] style-edit.test duplicates make() helper in two describes; test depends on happy-dom color serialisation (#ff0000).
- T2 [LOGIC] no test for applyTo with mixed edited/unedited targets; list()/changes() skip empty groups (unreachable).
- T3 [STYLE] no test for NON_TEXT filter or box-mode limit; cryptic NON_TEXT comment; stray path header comments.
- T3 [LOGIC] textStyleKey uses raw computed font-family list (by design).
- T4 [LOGIC] syncFontLinks removes both copies if two links share one family attr (font then unlinked); never checks existing href.
- T4 [STYLE] happy-dom logs CSS-loading-disabled errors to stderr; prefix-order search test is conditional (weak).
- T5 [LOGIC] pageFontWeights drops keyword weight "normal" (should be 400); fonts.load string breaks on a family with a quote (caught -> blocked).
- T6 [LOGIC] App peek test: blur half vacuous (no assert true before blur); no untrusted-keyup test; no mutation proof for editable-target guard on B; color assertion happy-dom specific.
- T7 [STYLE] slider thumbs: webkit 14px vs moz 10px, no box-sizing; thumb vertical centring in Chrome unverified (check in browser QA).
- T7 [LOGIC] untrusted pointerMove and eyedropper click guards untested; no isTrusted mutation run; arrow keys have no Shift step.
- T8 [LOGIC] ValueField scrub commits on every move even if value unchanged; label wrapping input may focus input after scrub; no test that disabled blocks scrub.
- T8 [STYLE] scrub rounding duplicates private round() in edit-values.ts.
- T9 [LOGIC] FontPicker close() does not call onPreview(null): hover preview may linger on pick/toggle/Enter unless parent clears; query does not collapse inner spaces.
- T9 [STYLE] listbox holds buttons not role=option; no outside-click close or arrow nav; "hides the local button" test asserts nothing; no cap/case test.
- T10 [LOGIC] drawer reused across element change: pending color flush and in-flight font status can hit new element (key drawer on element in Task 12); match set frozen at open, not recomputed on scope change; border sides from primary element only.
- T10 [STYLE] refs assigned during render; ColorPicker test mock calls component as function; weight select writes validated e.target.value; useScopeTargets eager.
- T11 [LOGIC] no test for locked EditsList reset buttons; Copy CSS enabled while locked (may copy CSS while Before shown); EditsList popover has no Escape/outside close, no role.
- T11 [STYLE] footerButton duplicated in LayoutSection and PanelFooter; pencils lack title tooltip.
- T12 [STYLE] Panel.tsx reformatted with double quotes (repo uses single quotes), inflates diff; Details.test long single-line renders.
- T12 [LOGIC] "closes the drawer when the selection changes" never asserts the drawer was open first; no App-level test of Before-mode drawer lock.
- T13 [STYLE] README: give full Esc order; say Copy CSS copies the selected element changes. npm audit not run (needs network; owner runs it).

## Phase 4a (final review 2 verification, 2026-12-12)
- Nit usePixelPicker.ts:61: drawer unmount during an in-flight screenshot capture (2 frames after click) makes UI visible before capture; sampled colour goes to Pick a pixel via setPicked. No known user path. Fix: cancelPickColor sets idle only when mode === awaiting-click.
- Minor App.tsx:178 (2b52f13): with a drawer open, M / Alt measuring updates state but nothing draws (overlay hidden). Follow-up option: show only the dashed hover outline.
- Minor App.test.tsx:499-509: no test that a drawer for a no-longer-selected element keeps the overlay visible.

## Panel boxes (2026-12-12)
- Minor M8: TypographyDrawer autoFocus branches for size/weight/line/letter are dead (drawer opens only with font-family focus). Narrow DrawerTarget.focus in a follow-up.
- Nit App.test.tsx ~552: test title "(M6)" covers review M2; trailing expect(el).toBeTruthy() is meaningless (afterEach clears the added <p>).

## Panel boxes follow-ups (review 215d615..85b9545, 2026-12-13)
- M4: % or elliptical radius turns circular px on first nudge (box-model reads first value only).
- M5: W/H typed value may not render exactly (content-box clamp at 0, transforms, flex/min/max, display:contents).
- M6: fieldFocused may stick if a focused field becomes disabled (recovers on next page mousemove).
- M9: elementCss skips display:block regardless of element type.
- M10: demo page loads Google Fonts from the network.
- Older copy buttons (CopyValue, PanelFooter Copy CSS, sibling-gap buttons) do not check isTrusted.
- (review 85b9545..fdbd359) After Before is turned off, a field that kept DOM focus while disabled leaves fieldFocused false, so the overlay can show while typing. Fix: on re-enable, set fieldFocused from the shadow root activeElement.
- (review 55f98b5) radiusShorthand splits on whitespace, so a computed calc() corner would break; browsers rarely return calc for computed radii.

## Phase 5 minors (for final review triage)
- T1: default-styles.ts styleFor appends one probe element per tag to the frame body (bounded by cache; invalid tag would throw).
- T1: kept-styles.ts pruneUndrawn keeps text-decoration-color etc. when the line equals default but colour differs (output noise).
- T1: default-styles.ts finish() references timer/onLoad declared later (fragile order).
- T2: declared-size ignores cascade order (later width:auto still counts as declared; inherit/initial count). O(elements x sized rules).
- T2: states STATE_RE strips state names inside attribute strings; :not(:hover) rules dropped; later-wins ignores specificity/!important.
- T2: test gaps: blocked @import/disabled sheets, !important/empty values, nested var() fallback and depth cap.
- T3: data: URLs kept in href/src (text only; Task 8 output must keep markup as text). walk.ts visit/renderedChildNodes recursive (deep trees). isSkipped reads computed style twice per element.
- T4: assets.ts:235 href check is case-sensitive (HREF / XLink:Href set by script skip the URL filter) - cheap fix: compare lower-case name.
- T4: assets.ts:245 animate/set attributeName=href with javascript: values copied; data: URLs allowed (text-only output).
- T4: on*/script guards only covered by one combined fixture.
- T5: tokens isZero misses 0%/0rem/4-value 0px radius; extractColorTokens runs on all values (font-family strings with hex-like text could count).
- T6: split sections drop loose text and the split root's own styles; sectionName may use hidden/pinned/panel headings; slice(0,40) can cut a surrogate pair; recursive split and edge cases untested.
- T7: openCaptureSession leaks the frame if setup after it throws (wrap in try/catch -> dispose). capturePage silently drops a section if walk disagrees with fitSections.
- T7 (product risk): a strict CSP (frame-src/child-src) can block the srcdoc default-style frame -> capture fails after 2 s on such sites. Consider a fallback for defaults. Check in browser QA.
- T8: element/SVG tag names interpolated without a name filter (localName-sourced; low risk). pageBackground interpolated in CSS inside the guarded style block.
- T9: tabindex with whitespace stays a string (tsc fail); convoluted regex in "never writes style or class" test; jsx.ts relies on assets.ts for SVG style/class strip; CSS module output never validated; JSX collapses internal newlines in text; other rare lower-case SVG attrs could fail tsc.
- T10: colour variable name, spacing, radii, shadow values sit in single-backtick spans without inline(); a backtick could end the span early (no structure break). pageBackground (computed colour) and origin raw; low risk. Controller checked: pageBackground comes from getComputedStyle; variable name from CSSOM rules.
- T11: unmount tests cannot fail under React 18+ (drop or comment); live check and key layer only cover each other in close/clear tests; elementProps built at describe time in useCapture.test.ts; missing blank lines before new describe/tests; element scope auto-captures on reopen (accepted).
- T12: text()-throws branch of run untested; sanitized name may start with "."/".."; no direct fetch/XHR spy for "no network"; tabs lack arrow keys / roving tabIndex; filename field unused on copy actions. Check anchor download inside closed shadow root in Firefox QA.
- T13: README lost blank line before "## Known limits"; App test does not assert editVersion wiring (an edit should trigger a re-capture).
- Final: assets.ts URL_ATTRIBUTES misses ping and srcset (no script; tracking only). Browser QA: hover-out transition >300 ms, Firefox, strict CSP.

## Phase 3 Page scan (final review, 2026-12-19)

- Tests: no test for the CIEDE2000 chroma-zero branch. collect tests lack outline, text-shadow and inline-grid cases. Hidden propagation from a shadow root to its host is untested. Merge edge cases are untested. No tests for unmount during a scan, an invalid stored value, or createScanDeps. Trust-guard tests are thin. The header Inspect button leaving the Page tab is untested. No \r or \f tests for commentSafe, and custom-property name collisions after tag sanitising are untested.
- Scan: SVG shapes with the default black fill add a black colour to the palette (this follows the spec, but it is noise on icon-heavy pages). listTargets is recursive, so an extremely deep DOM could overflow; the scan then shows the error state. setTimeout(0) between chunks is throttled in background tabs. The saved Merge DeltaE read at mount can overwrite an early user change. Rescan is ignored after Cancel until the current chunk ends.
- Palette: PaletteRow.elements is in variant order, not document order, despite its comment. Accent variant element lists are not deduplicated. variant.deltaE is set inside a find predicate. PALETTE_GROUPS is exported but buildPalette hard-codes the group names. Merge recomputes Lab values on every comparison (O(N^2) on pages with many unique colours) and runs on every Merge DeltaE keystroke.
- Export: cssFamily returns the raw input for generic-looking names (it can only invalidate one declaration). NaN could print as NaNpx.
- UI: HighlightOverlay may check layout for every element of a large, mostly hidden list on each scroll frame, and "+N more" uses the raw list length. The Merge DeltaE box snaps back on invalid input and rebuilds the palette on every valid keystroke. Hover outlines are mouse-only (keyboard focus outlines nothing). Some sky colours lack dark: variants. "Copied" replaces the whole row text. The tab branch is duplicated in App. PanelTabs has no arrow-key focus.
