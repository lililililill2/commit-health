# Code map

Use this map to navigate the current checkout. The initial analysis used `e78c758`;
confirm current versions and implementation scope with `pnpm agent:context` and the linked source.
Do not treat features on another branch or plans from a conversation as implemented here.

## Workspace and stack

| Location                   | Responsibility and source                                                          |
| -------------------------- | ---------------------------------------------------------------------------------- |
| `apps/web`                 | Next.js App Router, React, TypeScript. [Manifest](../apps/web/package.json)        |
| `apps/server`              | NestJS, Express, ESM/NodeNext. [Manifest](../apps/server/package.json)             |
| `apps/android`             | Kotlin/Compose Health Connect app. [Guide](../apps/android/HEALTH_CONNECT_TEST.md) |
| `apps/desktop-widget`      | Electron Windows condition widget. [Guide](desktop-widget.md)                      |
| `docs`                     | Auth, deployment, and development guidance; the root README stays brief            |
| `.agents/skills`           | Repository-specific workflows                                                      |
| `scripts/agent`            | Context discovery, harness checks, verification without secret files               |
| `.github/workflows/ci.yml` | Quality/build checks and separate PostgreSQL integration tests                     |

[pnpm-workspace.yaml](../pnpm-workspace.yaml) includes the web and server packages; `apps/android` has no `package.json`, so pnpm and Turbo skip it. Build it with its Gradle wrapper in Android Studio. `apps/desktop-widget` is excluded from the workspace and built with npm; see [desktop-widget.md](desktop-widget.md). There is no shared package.
The root [manifest](../package.json) specifies Node 24, pnpm 10, and Turbo 2.
The web uses Next 16/React 19, Tailwind 4, TanStack Query 5, Axios, Three/R3F/Drei.
The server uses Nest 12, Prisma 7 with `@prisma/adapter-pg`, `pg`, and `openid-client`.
Read manifests/lockfile for exact versions instead of maintaining duplicate version lists. Zustand is not installed.

## Web entry points

1. [Root layout](../apps/web/app/layout.tsx) and [AppProviders](../apps/web/src/app/providers/query-provider.tsx): styles and QueryClient lifecycle.
2. `app/**/page.tsx`: routes and metadata composing FSD pages.
3. `src/pages`: screens; `widgets`: dorm/HUD; `features`: auth and 3D interaction;
   `entities/session`: session data; `shared`: Axios and utilities.
4. [ESLint](../apps/web/eslint.config.mjs) restricts upward/same-layer imports and slice deep imports by alias.
   Use `index.ts` public APIs. Keep [pages/README.md](../apps/web/pages/README.md) to prevent router conflicts.

| Route                             | Current behavior                                                                                                                           | Source                                                                         |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------ |
| `/`                               | Session lookup: login, onboarding, or the 3D room with record panel                                                                        | [HomePage](../apps/web/src/pages/home/ui/home-page.tsx)                        |
| `/3d-preview`                     | Public 3D preview                                                                                                                          | [Route](../apps/web/app/3d-preview/page.tsx)                                   |
| `/auth/error`                     | Auth failure guidance                                                                                                                      | [Route](../apps/web/app/auth/error/page.tsx)                                   |
| `/download`                       | Public Android APK download (QR on wide screens) and install steps                                                                         | [AppDownloadPage](../apps/web/src/pages/app-download/ui/app-download-page.tsx) |
| `/app-face`                       | Draws the character's face for the Android app's hidden web view; blank in a browser                                                       | [AppFacePage](../apps/web/src/pages/app-face/ui/app-face-page.tsx)             |
| `/onboarding`                     | Protected replay of the first-login setup, opened from settings                                                                            | [OnboardingPage](../apps/web/src/pages/onboarding/ui/onboarding-page.tsx)      |
| `/settings`                       | Protected settings, phone connection, and logout                                                                                           | [SettingsPage](../apps/web/src/pages/settings/ui/settings-page.tsx)            |
| `/records`                        | Protected my page: profile and goal edits, a year heatmap, record summaries                                                                | [MyPage](../apps/web/src/pages/my-page/ui/my-page.tsx)                         |
| `/friends`                        | Protected friends page: friend cards with today's records, requests panel, picked friend's 12-week grass, add dialog, first-visit tutorial | [FriendsPage](../apps/web/src/pages/friends/ui/friends-page.tsx)               |
| `/friends/[id]`                   | Protected read-only room of an accepted friend: look around, done/not-done per record object                                               | [FriendRoomPage](../apps/web/src/pages/friend-room/ui/friend-room-page.tsx)    |
| `/village`, `/village/[nickname]` | Protected 3D village in the woods: walk to the houses of people who are not friends yet, greet them, ask to be friends, visit their room   | [VillagePage](../apps/web/src/pages/village/ui/village-page.tsx)               |

[DormStage](../apps/web/src/widgets/dorm-stage/ui/dorm-stage.tsx) overlays menus, a clock, and glass header/footer on 3D,
hiding UI during rotation. [DormHud](../apps/web/src/widgets/dorm-stage/ui/dorm-hud.tsx) shows static quests with no completion API.
[DormCanvas](../apps/web/src/features/dorm-viewer/ui/dorm-canvas.tsx) provides client-only Canvas, WebGL error handling,
`useGLTF`, camera limits, and damping. [view-config.ts](../apps/web/src/features/dorm-viewer/model/view-config.ts)
centers and measures `public/models/dorm.glb`, fits the camera, and disables zoom.

## Server, authentication, and transport

[main.ts](../apps/server/src/main.ts), [AppModule](../apps/server/src/app.module.ts), and
[configureApp](../apps/server/src/config/configure-app.ts) configure startup, `/api`, ValidationPipe, and CORS.
Feature modules include `health`, `auth`, `sleep`, `caffeine`, `activity`, `meals`, `mobile-app`, `profile` (`GET`/`PUT /api/profile`, `PUT /api/profile/village` shows or hides the user in others' village), `friends`, and `shop`. [AuthModule](../apps/server/src/modules/auth/auth.module.ts)
registers SessionGuard as `APP_GUARD`, requiring authentication by default.

See [auth.md](auth.md) for the auth contract and cookie policy. Relevant implementation:

- [AuthController](../apps/server/src/modules/auth/auth.controller.ts): Google start/callback, me/logout/activity, failure stages.
- [GoogleOidcService](../apps/server/src/modules/auth/google-oidc.service.ts): Authorization Code, PKCE/state/nonce, ID token validation; only `openid` scope.
- [AuthService](../apps/server/src/modules/auth/auth.service.ts): OAuth attempt storage/consumption, sub-based upsert, session hashes, expiry/renewal.
- [SessionGuard](../apps/server/src/modules/auth/session.guard.ts): session validation and Origin/CSRF for mutations.
- [AppDeviceGuard](../apps/server/src/modules/mobile-app/app-device.guard.ts): bearer-token auth for Android app routes marked `@AppDeviceAuth()`, which SessionGuard skips.
- [DesktopDeviceGuard](../apps/server/src/modules/desktop-app/desktop-device.guard.ts): bearer-token auth for desktop condition widget routes marked `@DesktopAuth()`, which SessionGuard also skips.
- [Session query](../apps/web/src/entities/session/model/session.ts): only 401 maps to anonymous; other failures remain query errors.
- [Axios](../apps/web/src/shared/api/instance.ts): credentials and a 5-second timeout; default localhost:8080/api in development, `/api` in production.
- [Next config](../apps/web/next.config.ts): HTTPS `/api` rewrite when `API_SERVER_ORIGIN` is set; auth no-store/no-referrer headers.

Sessions last 24 hours from the last confirmed real activity; automatic queries do not renew them.
This policy is separate from investigating concurrent login starts or DB latency.
`unexpected_failure` alone cannot establish a cause; hypotheses are not automatic fix targets.

## Database and extension points

[schema.prisma](../apps/server/prisma/schema.prisma) defines `User`, `Session`, `OAuthAttempt`, `AppSignInNonce`, `UserProfile` (onboarding answers, goals, and character parts; a missing row means onboarding is not done), and user-owned sleep, caffeine, caffeine-free day, condition, activity, meal, linked phone (`AppDevice`), daily phone step/distance (`DailyAppMetric`), linked desktop widget (`DesktopDevice`) and its one-time pairing code (`DesktopPairingCode`) records. A condition record may carry a short `note`.
User stores Google sub, an internal ID, and timestamps. Migration files describe the schema changes for each feature.

[ActivityService](../apps/server/src/modules/activity/activity.service.ts) shares `ActivitySession` across meditation and the four guided stretches (shoulder cross-body; upper body: side bends then an overhead stretch; neck tilts; arms reaching forward), which count as one stretching record. Legacy `FOCUS` rows stay in the enum for existing data, but new focus sessions are rejected. Stretching checks both client-reported durations and the session lifetime. [StretchCamera](../apps/web/src/features/record-activity/model/stretch-camera.ts) runs pose analysis in the browser and releases the webcam when the user leaves or completes the exercise.

[Meditation](../apps/web/src/features/record-activity/model/meditation-content.ts) offers four themes we wrote ourselves (body scan, before sleep, focus before study, self-comfort), each read line by line from MP3s pre-generated once with Google Cloud Text-to-Speech in one voice (`pnpm --filter @commit-health/web voice:meditation` with `GOOGLE_TTS_API_KEY`; it rewrites `public/audio/meditation/` and `meditation-voice.json`). A line without a recording, or one that fails to play, falls back to the browser's built-in Korean voice ([speech.ts](../apps/web/src/features/record-activity/model/speech.ts)); with neither, only the subtitles show. A quiet wave-like background sound is generated in the browser with Web Audio ([ambient.ts](../apps/web/src/features/record-activity/model/ambient.ts)), so it needs no audio asset. The room owns the session ([use-meditation.ts](../apps/web/src/features/record-activity/model/use-meditation.ts)): starting it closes the cushion's panel, the character sits on the cushion and subtitles run along the bottom. [The player](../apps/web/src/features/record-activity/model/meditation-player.ts) counts unpaused time and submits the minimum once per session. The server validates ownership, session lifetime and the reported threshold. The reported time comes from the client.

[PrismaService](../apps/server/src/prisma/prisma.service.ts) lazily creates the runtime client using the pooled connection.
[prisma.config.ts](../apps/server/prisma.config.ts) prefers the direct connection for the normal CLI.
[Test configuration](../apps/server/prisma.test.config.ts) uses a separate connection and validates the DB name,
which does not establish host safety or replace target approval.

The my page reads `GET /api/records/overview` from the `records` module: per-day counts of the six hand-entered records (steps excluded) over 53 Monday-first weeks, the streak of days with any record, and 7-day averages. Picking a record card (`/records?view=<record>`) folds the profile and heatmap away and shows that record's graph from `GET /api/records/daily/:kind` (one value per day from the 1st of last month; meals are the day's known calories, snacks included). The [record-graph](../apps/web/src/widgets/record-graph/index.ts) widget compares this month with the same days of last month.

The `friends` module stores one `Friendship` row per pair of users (`pairKey`), PENDING until the receiver accepts. `POST /api/friends/requests` takes an exact nickname and accepts the other user's pending request if there is one; `POST /api/friends/requests/:id/accept` works only for the receiver; `DELETE /api/friends/:id` declines, cancels or unfriends for either party. `GET /api/friends` shows how many of the six daily records each friend saved today against their own goal, by the heatmap's rules, never the values. Each friend and `GET /api/friends/:id/room` carry a done/not-done flag per room object (steps: any phone data today); the room also returns the friend's character and 12 Monday-first weeks of daily record counts from the records overview, without its summaries. the web reuses `RoomViewer` without `onSelect`, so objects cannot be opened.

`GET /api/friends/village?town=0` returns one town of up to six people who are not friends yet, from a random order that stays the same for the user all Korean day (at most five towns a day, without those who turned "내 집 보이기" off in settings), with the same counts the friends list shows; `GET /api/friends/village/:nickname/room` opens the room only of those people (or of one who just became a friend). The web draws them as houses in [features/village-viewer](../apps/web/src/features/village-viewer/model/village-runtime.ts): [village-layout.ts](../apps/web/src/features/village-viewer/model/village-layout.ts) holds the plan and collisions, [village-scene.ts](../apps/web/src/features/village-viewer/model/village-scene.ts) builds it from `public/models/village/town.glb`.

The `shop` module keeps coins as a derived balance: `GET /api/shop/wallet` earns, over the records overview's days, 10 coins per daily record, 5 per goal record more on days that reach the user's own goal, step tiers from the phone's `DailyAppMetric` (3,000 / 6,000 / 10,000 steps: +5 / +10 / +15), opened friend reminders, and 10 coins a Korean day for hearing a full look back (`RetrospectiveReward`), minus the prices stored in `ShopPurchase` rows. Record and step coins of days at least two Korean days old are added into `CoinSettlement` once under the user's shop lock and kept, so backfilled records, a later goal change or the overview's one-year window cannot change them; yesterday and today are worked out live. Friend reminders (`CoinGift`) are free for the sender: `POST /api/shop/gifts` sends an accepted friend one line with 10 system coins, once per friend and three times in all per Korean day; `GET /api/shop/gifts` lists unopened ones and `POST /api/shop/gifts/:id/claim` opens one. The friends list marks friends already sent today's reminder (`giftedToday`). `POST /api/shop/purchases` charges the server's price from [shop-catalog.ts](../apps/server/src/modules/shop/shop-catalog.ts) under a per-user advisory lock and refuses items already owned (sets count their contents), and puts the item on the room. `PUT /api/shop/room` puts an owned design on or takes it off. `RoomDesign` keeps one design per part of the room, the wallet returns them as `equipped`, and a friend's room as `designs`. Purchases of goods no longer in the catalog are not charged, so their coins come back. The web catalog in [entities/room-design](../apps/web/src/entities/room-design/model/catalog.ts) lists the same ids with names, and its test compares the two. Every design is one GLB in `public/models/shop/<id>.glb`, already placed in room coordinates and loaded only when worn or tried on ([room-pieces.ts](../apps/web/src/features/room-viewer/model/room-pieces.ts)). [room-runtime.ts](../apps/web/src/features/room-viewer/model/room-runtime.ts) `dress` hides the room's own meshes of that slot (`extras.slot` in the room GLB), stands the new furniture under its `record_*` object so it can still be pressed, covers each wall and works out the walking grid again. A `world-*` design is a 3D place around the room ([room-world.ts](../apps/web/src/features/room-viewer/model/room-world.ts)): instanced props, ground, haze, flat ground shadows and falling snow or petals, set by the model's `extras`. While the shop is open the camera's view moves aside, so the world fills the screen behind the panel.

The `retrospective` module backs the room character's look back: `GET /api/retrospectives/:period` (`day` or `week`, each ending yesterday in Korea) works out plain facts from the user's own records and goals in [retrospective-facts.ts](../apps/server/src/modules/retrospective/retrospective-facts.ts) (goal and earlier-period comparisons, one next step, and up to 3 links such as sleep or steps or stretching with condition and caffeine with the next night's sleep, found in the week itself and then over the last month, only when the difference is clear, including ones against common sense; caffeine times are not used because they are when the record was saved), puts them in order as a story, then asks Gemini through [gemini.ts](../apps/server/src/common/gemini.ts) to reword it line by line. A reworded line that changes a figure, its unit, the records it is about or the direction of a comparison goes back to the original; AI-worded lines are kept in `Retrospective` per user, period and end date, and without the AI the plain lines are returned. On the web, [room-retrospective](../apps/web/src/features/room-retrospective/) shows it when the room character is pressed: a "회고" name tag above its head like the record objects', turning into a check that falls and fades once that Korean day's look back coin was given (`today.retrospective` in the wallet; no tag for the rest of the day), grey "회고 · 잠김" that cannot be pressed while no period is open yet (hovering says why) (`GET /api/retrospectives` says per period whether it is open: a day needs a record yesterday, a week 4 of its 7 days, matching the server's too-few-records rule, and whether the user joined today), a choice of period with locked periods greyed out with their day count and the half-the-days rule in small print, then the lines in the tutorial's dialogue box. Each answer also carries `chart` (the period's days, goals, usual values and each link's two sides), and a chart panel that slides in from the right follows the line being read: [retro-visual.ts](../apps/web/src/features/room-retrospective/model/retro-visual.ts) picks it from the topic the line names first (sleep, condition, caffeine, steps, stretching and meditation, meals, records, or a discovery's two-sided comparison). Reaching the last line of a full look back calls `POST /api/retrospectives/:period/reward`, which gives 10 coins once per Korean day; a too-short answer that only asks for more records (`complete: false`) earns nothing.

Meal records use the protected `meals` module, `MealRecord`, `UserSchool` and the shared `FoodCalorie` table, and the web `meal` entity and `record-meal` feature. See the [meal record guide](meals.md) for configuration and the AI calorie lookup.
Constrain ownership using server-validated identity. Quest completion, health analysis, and app linking
need contracts before implementation; their absence alone is not a bug or vulnerability.

## Quality and deployment

- [Turbo](../turbo.json): generated-client dependencies, app-specific build outputs/environment, development environment forwarding. Remote cache is disabled.
- [CI](../.github/workflows/ci.yml): PRs, main and develop pushes, and manual runs. On develop pushes it then calls the [AWS deploy workflow](../.github/workflows/deploy.yml). Quality checks cover formatting, lint, types, unit/HTTP tests, Prisma validation, and builds, plus one harness-check step. The DB job applies migrations and tests against disposable PostgreSQL 17.
- Web tests use Node's runner with an explicit file list. Server tests use Jest/ts-jest ESM with separate HTTP/DB configurations.
- [.prettierrc](../.prettierrc) and [.editorconfig](../.editorconfig): single quotes, semicolons, width 100, two-space indentation, LF.
- [Web](../apps/web/vercel.json) and [server](../apps/server/vercel.json) Vercel projects build through Turbo at the workspace root. See [deployment.md](deployment.md) for approval and sequencing. Local configuration cannot confirm dashboard variables, Git integration, or successful deployment.
- [Web](../apps/web/Dockerfile) and [server](../apps/server/Dockerfile) Dockerfiles build images for self-hosted deployment behind a proxy; the web image sets `NEXT_BUILD_OUTPUT=standalone`. [compose.yaml](../compose.yaml) runs them locally; [deploy.yml](../.github/workflows/deploy.yml) pushes them to ECR and refreshes an Auto Scaling group whose instances boot from [user-data.sh](../deploy/aws/user-data.sh). See [container.md](container.md).
