# Portfolio architecture and editorial rules

The website is a static GitHub Pages tree. There is no application backend. The COREVERSE homepages have an optional local build that prerenders committed HTML and interactive assets; publishing still serves ready files from Git. English routes are rooted at `/`; Russian equivalents use `/ru/`. Each of the three cases has its own directory and `index.html`. Case-page CSS remains in `assets/site.css`; COREVERSE uses a separate hashed stylesheet. No JavaScript is required for reading content, opening project links or language switching. JavaScript powers filtering, mobile menu and optional device motion.

The `/demos/vedomost/` link is served by a separate Cloudflare Worker route. It has no static app copy in this repository. Its deployment and runtime are owned by [the Vedomost source repository](https://github.com/kevinscott66/vedomost/blob/main/docs/cloud-deployment.md). The offline link checker lists this exact externally hosted path; other internal paths still require a local file.

## Commit attribution

Use `kevinscott66 <156429557+kevinscott66@users.noreply.github.com>` as the author for new commits. The owner also uses the profile display name Alexander Pavlovich. Merge pull requests with rebase to retain the original author; GitHub squash may replace it with the display name. Keep the existing branch protection and attribution checks.

## Publishing

`main` is served through the existing custom domain. Run `python3 tools/check_site.py`, check both languages at desktop/mobile widths, verify the PDFs visually and confirm media playback before publishing. Check GitHub Actions and the public HTTPS response after deployment. Stylesheet URLs include `?v=` followed by the first 12 characters of the CSS SHA-256; run `python3 tools/sync_assets.py` to update the six case-page references when CSS changes. The static checker enforces this to avoid new HTML using cached, incompatible image styles.

## Maintenance tools

`tools/site_common.py` defines the supported languages, cases, routes and stylesheet hash. Case HTML remains hand-editable. Homepages are generated from `frontend/`; all pages are deployable as-is. Checks validate the committed result, including the COREVERSE asset manifest. `sync_assets.py` validates all references before writing and is idempotent. `check_site.py` checks exact sitemap/canonical routes, reciprocal language links, language-specific metadata, per-video caption tracks, intrinsic image dimensions and full-frame portrait classes. `test_site.py` exercises common publication failures in temporary copies. Both check commands run in CI.

CSS uses readable blocks and explicit `portrait` image classes. Shared full-frame rules override landscape previews for phone screenshots, including in case studies and product cards. Original media and bilingual copy are preserved.

## Content ownership

Project repositories own implementation facts. Portfolio case studies summarize them and link to reviewed source revisions. Biography and personal responsibility come from the owner, not commit volume. Public snapshot dates must not be presented as the beginning of all development. Keep outcome claims distinct from planned improvements and unmeasured business metrics.

The owner defines requirements, chooses interfaces, decomposes tasks and checks scenarios with AI. Codex/Claude Code perform substantial implementation. The homepage must describe a beginner seeking paid junior tasks with review; project stacks are not claims of independent professional proficiency or commercial experience. KOM17 is the owner's own product, first built as a monolith and later modularized. Do not describe it as an inherited system. Omit unfinished transport features from promotional copy until implementation is verified.

## Media provenance

Captured 24 September 2026:

- AirChat: public web onboarding in a clean browser; no account, messages or seed phrase.
- DeLabs: public project catalog and activity guides; no account.
- VahtaHoz: clean public entry screen; no operational records.
- Agent: actual owner-source Preact dashboard. The dated November 10 video and interactive `/demos/agent/` use a local Worker calculation, in-memory tasks and approvals, and labelled demonstration role rows. Remote providers and production actions are disconnected. Counts are local session state, not production metrics.
- KOM17: authored diagram of the documented post-cutover request path, not a UI screenshot.

Videos are silent MP4 with English/Russian WebVTT explanation tracks and transcript-like descriptions beside the controls. Posters and `preload="none"` avoid fetching video on initial load. Browser captures use WebP; owner screenshots retain original JPEG; Open Graph uses 1200×630 PNG. PDF profiles have selectable text and clickable product links.

## Limits

Working accounts, production logs and private operational details stay out of the public tree. No analytics or contact form is added; contact links use Telegram/email. Keep services' own release and availability requirements distinct from the portfolio release.

### Owner-provided mobile screenshots (24 September 2026)

The home project cards and three cases use original JPEG screenshots supplied by the owner: AirChat profile, KOM17 daily bonus, Agent Telegram dashboard and native iPhone menu. Images are copied without alteration; CSS preserves the full frame. Dashboard counts are capture-time interface values, not independently measured impact. Previous isolated Agent fixtures remain only as the explicitly labelled video/poster. Other original public captures remain available. The owner explicitly approved publication of all nine supplied screenshots. Seven visually clear screens were selected: the four above, AirChat contact card, VahtaHoz inventory and settings. Screens 4 and 6 were omitted because Telegram overlays obscure the presentation and their conversations require extra context. Operational values are screenshot contents, not portfolio impact metrics.

## Commit attribution

The author remains `kevinscott66` with the exact owner noreply address. GitHub rebase may set the committer display name to `Alexander Pavlovich`; this is accepted only with that same owner address. GitHub platform commits remain allowed. Additional author trailers are rejected. This does not authorize another account.

## Audience-first presentation (25 September 2026)

The home prioritizes client problems and concrete capabilities: Agent, VahtaHoz, KOM17, then AirChat and DeLabs. Collaboration explicitly seeks a developer partner, as confirmed by the owner. The four-step client process sets expectations without invented price or delivery promises. Engineering evidence remains in case studies. See [audience-check.md](audience-check.md) for human research questions and outstanding demo evidence.

`delabs-walkthrough.mp4` is a 23.52-second read-only recording from the public activity table to a guide and its steps, captured25 September2026. Original recording trimmed to remove initial loading; no product UI or result synthesized. Matching bilingual captions and a real screenshot poster are provided. No wallet connected or activity performed. Previous demo assets retained for existing links.

## Viora demo captures (13 October 2026)

Viora home/player PNGs render the actual public Flutter UI through a disposable local harness. Three track titles/artists are fictional, the covers are original generated demo art, and a non-executing audio adapter simulates playing at 60/180 seconds. No audio was played or published. The owner explicitly requested this staged state. No personal library, lyrics, artwork or device data was used. The screenshot caption and alt text disclose the synthetic data. The home frame is retained at its intrinsic 390/844 ratio.

## Profile presentation (13 October 2026)

The Russian homepage PDF links serve the 11-slide Gamma presentation “Александр Павлович — проекты и сотрудничество”, authored in first person with real project screenshots and credited Unsplash photographs. Viora uses fictional demo records. The existing Russian PDF route is retained; the English route serves the corresponding English presentation. Native Gamma version: https://gamma.app/docs/es55d4hmer0z7jf. PDF is static.

Both language presentations use the Viora home screenshot (390×844) instead of the full player. The English deck retains the six-project structure and the credited decorative photos.

Project slides link to the five public repositories and, where available, the VahtaHoz app, AirChat web app, KOM17 Telegram bot and DeLabs website. No repository URL is invented for DeLabs; Agent and Viora have no public application endpoint in the presentation. Links are exported as PDF annotations.

## Isolated SVG test demo (26 October 2026)

`/demos/svg-studio/` is an isolated, noindex browser application for the Snapbuild selection task. Portfolio pages, navigation and shared stylesheet are unchanged. Unlike the content pages, this route uses local runtime JavaScript for the SVG editor; it introduces no build system, package dependency, backend, analytics or third-party API.

The demo uses 40 supplied vector files: ten objects, S/L, main/background. The source artwork is employer-provided test material and excluded from the portfolio MIT licence (`ASSET-NOTICE.md`). Preview overlays identify the demo and watermark it; editable SVG export remains clean. Assets necessarily download to the browser and are not protected against copying. Input files stay client-side. A CSP restricts resources to the same origin and disables object embedding; the importer removes active/external SVG content and limits input size. This is not a publicly supported upload service.

Meaning matching is deterministic via the documented tag dictionary, with editable layouts and three source palettes. No LLM key or generation endpoint is used. `README.md` in the route documents assumptions, limitations, local start, examples and checks. The route is intentionally omitted from sitemap and homepage navigation; noindex is an indexing preference, not access control.

The SVG demo was subsequently refactored with independent editor, matching, logic and security reviews. SVG attribute validation now lives in `svg-safety.js`, loaded before the editor. Only supported attributes, safe colors and local fragment references survive import; root namespace and duplicate IDs are checked. The standalone-export external-resource bypass found in static review was addressed at this shared boundary and exercised through actual browser import/duplicate/export. Project imports validate supported dimension pairs and foreground/background separation before state changes.

The final visual reference is Higgsfield's creative workspace: dark surfaces, floating graphite panels, lime action accent, a central composition and a description dock beneath it. UI UX Pro Max guidance was used for readable hierarchy, focus/contrast and responsive interaction. No Higgsfield branding, media, remote fonts or generation services are embedded. The UI starts with a real bundled example and uses simple Russian action labels; technical import controls are under Additional options. Preview watermark is the plain dobropalm name; it is not output protection. The source-provided illustration licence remains separate.

Предрелизная приёмка SVG Studio: `demos/svg-studio/QA.md`. Файловые чтения используют токены актуальности; интерфейс и формат проекта имеют общие лимиты.

Подбор SVG Studio разделён в `planComposition`: явные имена без дополнительных объектов, затем локальные смысловые правила для ограниченных тем. `compositionPositions` размещает длинные списки сеткой. Универсальная языковая модель не используется.

Адаптивный редактор SVG Studio: breakpoint-поведение и проверка перечислены в demos/svg-studio/RESPONSIVE.md. Перемещение привязано к pointerId, клавиатурное перемещение ограничено фокусом холста; экспорт удаляет служебные атрибуты доступности.

Четыре SVG монеты содержат дополнительную векторную подложку по существующему замкнутому контуру боковой грани, устраняющую отсутствующую исходную заливку боковой грани. Происхождение и регрессии: demos/svg-studio/README.md и QA.md; остальные36assetвариантов не менялись.

Название редактора — «Слойра». В шапке собственный SVG-логотип с геометрическим начертанием и лаймовым знаком над «й»; основной системный шрифт интерфейса сохранён. Сторонние шрифты не загружаются. Логотип декоративный для screenreader, ссылка имеет явное имя.

SVG Studio версионирует CSS/JS по хешу содержимого через demos/svg-studio/tools/sync_static_versions.py; тест контролирует ссылки в HTML. Каталог/SVG запрашиваются с cache:no-cache для условной перепроверки. Это устраняет смешение новой разметки и старого кэша после релиза.

Редактор SVG поддерживает жест из двух touch Pointer Events: карта двух pointerId, исходная пара/поза объекта и накопленный угол, нормализация угла, ограниченный scale и координаты. При отпускании пальца состояние переносится в одиночный drag; системная отмена освобождает весь жест. Multi-touch тестируется через настоящие обработчики в NodeVM, аппаратная проверка отдельно.

Падающая тень монеты вынесена в единую SVG-группу opacity0.24 позади корпуса; подложка покрывает только боковую грань, чтобы не создавать белый слой под полупрозрачной тенью. Генератор в tools/repair_coin_opacity.py сохраняет набор атрибутов исходных путей, меняя только группировку/порядок тени.

Imported SVG-editor JSON is projected onto the supported schema after validation: object fields and seven palette keys only. Unknown extension metadata is discarded so a valid compact input cannot inflate beyond the project-size limit when saved with indentation. Layer selection updates selection visuals without rebuilding list buttons, preserving keyboard focus.

SVG Studio footer shows the confirmed administrator name, public email and links to privacy.html and its artwork-rights section in a separate tab to preserve the open composition. The script-free notice describes browser-local file handling, GitHub Pages IP logging, administrator contact and the separate rights in supplied artwork. It adds no tracking, consent storage or remote processing. Its shared stylesheet is covered by content-hash version checks.

SVG editor selection now uses a topmost, export-stripped overlay with corner resize and rotation handles. Shared pointer ownership includes an exclusive single-pointer handle mode; proportional resize anchors the opposite corner, rotation accumulates wrapped angle deltas. Screen-sized hit targets update after transform and ResizeObserver notifications. Existing two-touch transforms remain independent.

Transform overlay construction, handle gesture initialization and handle geometry updates are separate functions. Handle dimensions and corner signs share constants; wrapped angular accumulation is reused by rotation handles and two-touch gestures.

Layer-list reorder uses a separate exclusive captured pointer, a movement threshold and a before-object insertion target in displayed top-first order. Only owner pointerup commits the reordered objects array; cancellation and list rebuild release capture and animation. Drop markers do not rebuild the list. A requestAnimationFrame loop scrolls the panel or viewport near its edge; keyboard grips reuse moveLayer.

Sloyra is listed on both portfolio home pages with an actual editor screenshot, live demo and standalone source at https://github.com/kevinscott66/sloyra. The standalone repository is a curated clean-history copy of the demo runtime, assets, tests, examples and tools, with a dedicated README, MIT code license and separate supplied-artwork notice. Editor HTML metadata and first-party runtime source headers identify the author. No credentials or private task state are included.

Sloyra user-facing UI and repository documentation are Russian. The English portfolio uses the Sloyra spelling and states the editor language. Startup failures show a Russian recovery instruction rather than raw browser diagnostics. Standard MIT license and internal identifiers remain in English.

Touch picking in Sloyra gives the selected object ownership of new touches inside its rotated/scaled selection frame, including transparent areas. Outside that frame direct hit-testing remains available; layers can explicitly select overlapping objects. Mouse picking remains unchanged. Regression tests cover overlap and transformed frame boundaries.

Sloyra local intent parser expands explicit digit/simple Russian numeral counts with a pre-expansion 100-object limit, recognises flower aliases and local exclusions, and attaches noun-following absolute placement directives. Layout reserves explicit anchors before assigning remaining grid slots. Table context uses the existing background as a surface with aligned non-rotated objects, without synthesising artwork. Complex relative relations remain unsupported.

The prompt compose flow now delegates to composition-agent.js, loaded after engine.js. A local deterministic planner interprets constraints and returns a ready plan or a human clarification question before any canvas mutation. Relation support: left/right of, above/below, between two objects; vague counts/depth and conflicting placement ask for clarification. A curated JSON corpus contains 30 executable examples. No LLM, telemetry, prompt persistence or automatic learning.

Agent coverage now includes 2610 generated combinations and 37 curated examples. Clause boundaries keep prefix/suffix placement and quantities scoped to the correct noun; polite standalone prefixes are ignored without suppressing unknown object names. Negative/fractional counts ask for clarification; 11–20 numeral words resolve. Same-zone duplicates retain a more readable scale.

Source-backed layout examples: examples/web-inspired-cases.json records 26 original adapted prompts and provenance URLs (IBM Design Language, Canva, Cambridge in Colour). Agent supports global row/column/grid/symmetric/thirds modes and reservation of a half-canvas for text. Explicit positional/global conflicts clarify before mutation; thirds mode limited to4 objects. Runtime remains fully local.

Additional agent constraints: two identical flanking items with an optional distinct central item; implicit plural flanks resolve to two, explicit incompatible count clarifies. Above/below/beside synonyms produce pairwise constraints. Circle and diagonal global layouts preserve upright artwork. Combination coverage totals3300generated cases,47manualexamples,26source-backedexamples.

Prompt typo preprocessing is bounded to one edit over a local dictionary of active assets/forms and common commands/counts. Exact imported phrases, short words, numbers and explicit protected real words are not rewritten. Distinct candidate families clarify; corrections are surfaced via textContent. Numeric prefixes such as2телефона split only for known assets. This is limited typo tolerance, not general spell checking.

Generated agent coverage is now5000cases:3300prior plus1700distinct new prompts (1000imported-name,250polite-command,300text-space,150theme/exclusion). The new batch checks uniqueness and exact counts. Exact valid imperative commands are protected from typo rewrites (поставь must not become оставь).

Release refactor separates typo correction, arrangement extraction, scene exclusion and spatial relation phases into explicit helpers. Missing relationship anchors now clarify instead of silently ignoring the instruction; relation words inside exact imported names remain literal. 190 Node tests cover the 5000-combination set plus regressions.

## Vedomost portfolio entry

EN/RU home pages list Vedomost as an AI-assisted test project, linking to https://github.com/kevinscott66/vedomost. The screenshot contains fictional students and payments. No backend is deployed in the static portfolio; the source README provides local setup. The ledger is evaluation-only source-available code, not covered by the portfolio repository's MIT license. The screenshot is used with the owner's permission.

## Historical Vedomost preview (1 November 2026)

The November1 refresh used assets/media/vedomost-current.jpg, a full-page capture of the public fictional-data demo in Russian light theme, including the operation log. That image matched the light-theme capture in the Vedomost README. It is retained as a historical asset; the current homepage capture is described below.


## Current project previews — 9 November 2026

The EN/RU project cards use fresh browser captures, not reconstructed interfaces:
- `assets/media/vedomost-current-20261109.jpg`: full public `/demos/vedomost/` page, Russian light theme,1440×1075. The demo explicitly labels its fictional student records; no student or payment was added/edited. Only the display theme was switched for the capture. This replaces the previous November1 preview in the cards; the historical screenshot/README is retained.
- `assets/media/delabs-current-20261109.jpg`: current `https://delabs.space/` masthead and complete lead section,1280×915. Captured from the public page with its original content and theme, without changing data. The old `delabs.webp` catalog capture is retained for historical references.

The project images use the scoped `project-ui-preview` CSS class with intrinsic aspect ratio and `object-fit: contain`; fixed-ratio cropping still applies to unrelated cards.

The DeLabs walkthrough remains a recording of the preceding interface. Both languages label it as an archive; its original poster is retained so the poster accurately represents the video. Fresh card images have distinct filenames to avoid serving an older cached image under the same URL.


## COREVERSE release — 2026-11-10

The owner explicitly authorized refactoring the selected React/Three COREVERSE prototype and publishing it. This replaces the earlier no-build constraint for this feature; production remains static and needs no Node runtime. Source/build instructions and demo provenance live in [frontend/README.md](../frontend/README.md). Vite's hashed entry/CSS and lazy scene output live under `assets/coreverse/`; `tools/site_common.py` resolves the homepage stylesheet through the build manifest, while the six case pages keep the legacy CSS hash rule.

All eight project anchors, three bilingual case routes, demos, PDFs, canonical/hreflang metadata and CNAME are preserved. Real KOM17 Mini App screenshots use fictional demo data; no private project source is bundled. Scene progress follows actual section geometry and is reversible; reduced motion, Skip experience, keyboard navigation, normal document scrolling and fallback retain readable HTML. Browser checks cover widths320–1440 and portrait/landscape tablet layouts. Physical folding/hinge behavior and device FPS remain untested.

The new Agent film is `assets/media/agent-demo-20261110.mp4`, a430×932 browser capture with its own dated poster/captions. Lower navigation is five equal columns across the usable screen, including safe-area bottom padding. The adapter returns local demo admin permission, removing the irrelevant read-only warning without changing real authorization. Demo execution and owner approval are tested with a real Worker calculation. Real remote model processes are not implied. The DeLabs film remains explicitly archived and uses its matching poster.

Cloudflare rewrites the public email link through its address-obfuscation feature. The homepage contact address is an explicit native HTML island (`ContactAddress.jsx`) so React does not reconcile provider-mutated children during hydration; obfuscation remains enabled. Public HTML may therefore differ byte-for-byte from Git only at that address and the injected decoder, while hashed application/media assets must match exactly.

## Responsive portfolio images — 2026-11-10

Display captures and the archived DeLabs video poster use committed WebP derivatives in `assets/media/optimized/`. Their shared source/variant manifest is `frontend/src/optimized-images.json`; regeneration is documented in `frontend/README.md`. The original12capture files remain unchanged and available as full-image links. Quality86 derivatives at original resolution total588884bytes against1841653originalbytes (68.0% fewer bytes); this is an image payload comparison, not a measured page-load-time improvement. Phones may select smaller variants through `srcset`/`sizes`. All dimensions preserve original framing. Six case pages share the same derivatives; validation checks every srcset URL. The owner explicitly requested retaining the old Agent project screenshot while featuring the new demo/video.

## COREVERSE case pages — 2026-11-10

All six EN/RU case pages now share the home visual identity: self-hosted Manrope, graphite surfaces, white display type and project accents (Agent cyan, AirChat violet, KOM17 lime). `assets/site.css` owns the lightweight reading-page layout; the unused legacy landing-page CSS and remote Google Fonts request were removed. No additional WebGL, frameworks or runtime JavaScript are required by the cases.

Headers and language links follow COREVERSE; mobile navigation and the collapsible contents index use native HTML details. Each case has a return-to-chapter link and a next-case link. Homepage case CTAs use relative URLs in the same browser tab, preserving normal back navigation. The article text, source citations, metadata, screenshot originals, responsive WebP variants and public routes remain intact. External product interfaces retain their own actual UI.

Browser verification covers all six cases at320/390/834/1440pixels, mobile menu and contents anchors, home→case→next case→language→home navigation. Existing static publication checks validate the six refreshed CSS hashes and all linked routes/media.

## Honest career copy (13 November 2026)

Home project text remains owned by `frontend/src/projects.js`; About and collaboration copy stay in their components. Descriptions distinguish product behaviour, the owner's requirements/interface/scenario work, substantial AI implementation, and material demo limitations. Project stacks are not presented as independent professional skills. Case contribution blocks follow the same rule; architectural diagrams and technical source evidence describe the project, not personal proficiency. No commercial employment, customer outcomes or measured impact are inferred from personal projects or fictional captures.

Bilingual one-page resumes are `assets/resume-alexander-pavlovich-ru.pdf` and `assets/resume-alexander-pavlovich-en.pdf`, linked from About. Prior presentation PDF URLs are retained as historical assets for existing links. Resume authoring sources and personal career facts stay in private Career storage outside this public repository; no private profile is committed. Publication status belongs to CURRENT_STATE, not this editorial policy.

## Immediate device experience — 2 December 2026

The home scene uses a prerendered MacBook Pro 16-inch (2021) photo and a CSS 3D iPhone model. The desktop and chapter phones share the model, with the original screen captures arranged in flat WebP display assets. The display, bezel and side rails rotate together, and chapter navigation sits inside the bottom safe area. Each chapter preview links to the original capture. The MacBook display is a browser capture of the upstream Agent Mini App at 398f84371fb867a878f9e6c1999aebe09c1caf29. A local fixture supplies the connection, agent and Mac states. The only visual source change in that capture is a desktop flex rule making the nine original tabs equal-width. Production services are independent of these captures.

The Three.js scene, environment generation and bloom passes are removed from delivery and the dependency tree. The first-view img elements are in the initial HTML and load eagerly, with high priority on the laptop capture. Reading and images do not wait for hydration. Font faces use `font-display: swap`. The existing site layout, copy, links, screenshots, PDFs and demos are preserved.

CSS owns low-amplitude floating motion; one scheduled animation frame batches geometry reads on scroll/resize and updates reversible transforms. IntersectionObserver and page visibility pause ambient motion offscreen/in hidden tabs. There is no continuous JavaScript render loop. Reduced-motion CSS applies before hydration, and a visible skip control and footer pause/resume control keep motion optional. Geometry updates use section positions, with no synthetic scroll interception.

Payload and browser measurements are task-specific evidence, not live audience metrics. Publication still requires owner go on the reviewed commit under the shared access rules.

## Домашнее мороженое

The project card opens `/demos/icecream/` with the same single arrow as other cards. The demo footer links to the standalone [ice cream storefront source](https://github.com/kevinscott66/icecream-storefront-demo). The deployed snapshot at `/demos/icecream/` mirrors that repository's `site/` plus its font license notices. Refresh those files as a unit from a reviewed public revision. The portfolio screenshot comes from the same demo.

The demo keeps the storefront carousel, product cards, cart and checkout. Its catalog and prices are examples. Cart state lives in memory and the receipt is rendered locally. The HTML policy blocks external requests and form submissions. The production backend, seller tooling, contacts and project history are outside this demo.

## VahtaHoz and KOM17 previews

Both homepages link to /demos/vahtahoz/. The Russian demo adapts the MIT-licensed VahtaHoz v261 UI and local logic from kevinscott66/bazahoz at 761cd1e31c1653e9c654d7548504101607c769c4. workspace.html runs inside a sandbox with scripts and downloads only. memory.js uses a Map in the opaque frame. Switching bases transfers the snapshot to the parent in memory. Reset and reload restore the fictional shift in seed.js. The catalogue shares new names at zero quantity. Stock and journal balances belong to each base. Tasks are shared.

Keep production configuration, authentication, team administration, service workers, system notifications and network access out of this build. The child CSP blocks connections and inline script handlers. Buttons use a static action table. HTML sinks pass through DOMPurify 3.5.1. SheetJS 0.20.3 runs locally on demand. Only use fictional files for import. Recheck both the wrapper and workspace on desktop and mobile after upstream changes.

After changing demo assets run `python3 tools/version_vahtahoz.py` before testing. Content hashes propagate through the local script and frame dependencies to the entry page. The parent offers a retry after 15 seconds without a render acknowledgement.

The KOM17 home capture uses the Mini App at b00f21f6 with a local Telegram stub and fictional data. Keep the device WebP, full PNG, optimized variants, case pages and versioned links in sync when replacing it.
