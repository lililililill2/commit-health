'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useCallback, useMemo, useRef, useState, useSyncExternalStore } from 'react';

import { useTodayActivity } from '@/entities/activity';
import { useAppDevice, useTodayAppMetrics } from '@/entities/app-device';
import { useTodayCaffeine } from '@/entities/caffeine';
import { useTodayMealProgress } from '@/entities/meal';
import type { Profile } from '@/entities/profile';
import { roomDesignOf } from '@/entities/room-design';
import { useTodaySleep } from '@/entities/sleep';
import { MeditationOverlay, useMeditation } from '@/features/record-activity';
import {
  LOCK_RULE,
  RetrospectiveDialogue,
  useRetrospectiveStatus,
} from '@/features/room-retrospective';
import {
  hasSeenTutorial,
  markTutorialSeen,
  ROTATE_GOAL,
  saveTutorialStep,
  savedTutorialStep,
  TutorialDialogue,
  tutorialSteps,
} from '@/features/room-tutorial';
import {
  ROOM_ITEMS,
  RoomViewer,
  preloadDesign,
  type RoomItemKey,
  type RoomItemStatus,
  type RoomShowcase,
  type ViewShift,
} from '@/features/room-viewer';
import {
  BagPanel,
  CoinChip,
  GiftInbox,
  ShopPanel,
  useShopSelection,
  useWallet,
} from '@/features/shop';

import { QuietHint } from './quiet-hint';
import { RecordPanel } from './record-panel';

const MENU = [
  { href: '/records', label: '마이페이지', icon: '/room/menu-user.svg' },
  { href: '/friends', label: '친구', icon: '/room/menu-friends.svg' },
  { href: '/settings', label: '설정', icon: '/room/menu-cog.svg' },
];

const chipClass = 'bg-white shadow-[0_8px_12px_rgb(31_51_71/0.1)]';
const today = new Intl.DateTimeFormat('ko-KR', {
  timeZone: 'Asia/Seoul',
  month: 'long',
  day: 'numeric',
  weekday: 'long',
});

const status = (loaded: boolean, done: boolean): RoomItemStatus =>
  loaded ? (done ? 'done' : 'todo') : 'unknown';

const noSubscribe = () => () => undefined;

/** Order the character looks for a missing record to point at. */
const POINT_ORDER: RoomItemKey[] = [
  'caffeine',
  'meal',
  'sleep',
  'condition',
  'stretch',
  'meditate',
];

/** While the shop is open objects are not pressed, and every part of the room stays clear. */
const BROWSING: RoomShowcase = { clear: ['character', 'furniture', 'walls'], closeUp: false };
/** Centres the room in what the shop leaves free: above it on phones, left of it otherwise. */
const BESIDE_SHOP: ViewShift = (width, height) =>
  width < 640 ? [0, height * 0.28] : [(Math.min(520, width - 48) + 24) / 2, 0];

/** Lifts the room above the open bag. */
const ABOVE_BAG: ViewShift = () => [0, 120];

/** Each control floats up, blurs and fades when the screen goes quiet, and drifts back after. */
const DRIFT =
  'transition-[opacity,translate,filter] duration-[1100ms] ease-[cubic-bezier(0.33,1,0.68,1)] in-data-[quiet]:-translate-y-8 in-data-[quiet]:opacity-0 in-data-[quiet]:blur-[6px] motion-reduce:transition-none';
const drift = (order: number) => ({ transitionDelay: `${order * 110}ms` });

/** Main screen: the 3D room with today's progress and the text menu beside it. */
export function RoomStage({ userId, profile }: { userId: string; profile: Profile }) {
  const [panel, setPanel] = useState<{ key: RoomItemKey; closing: boolean } | null>(null);
  const closePanel = useCallback(
    () => setPanel((current) => current && { ...current, closing: true }),
    [],
  );
  const panelRef = useRef<HTMLElement>(null);
  const [shop, setShop] = useState<{ closing: boolean } | null>(null);
  const closeShop = useCallback(() => setShop((current) => current && { closing: true }), []);
  const shopping = useShopSelection();
  const { clear: clearPick } = shopping;
  const removeShop = useCallback(() => {
    setShop(null);
    clearPick();
  }, [clearPick]);
  const [bag, setBag] = useState<{ closing: boolean } | null>(null);
  const closeBag = useCallback(() => setBag((current) => current && { closing: true }), []);
  const removeBag = useCallback(() => setBag(null), []);
  const packing = bag !== null && !bag.closing;
  // While the shop is open the room moves aside and becomes its preview.
  const browsing = shop !== null && !shop.closing;
  const wallet = useWallet();
  // What the room wears, with the item being tried on over it while the shop is open.
  const tryOn = browsing ? shopping.item?.id : undefined;
  const wornKey = [...(wallet.data?.equipped ?? []), ...(tryOn ? [tryOn] : [])].join(',');
  const design = useMemo(() => roomDesignOf(wornKey.split(',')), [wornKey]);
  // The camera's focus timeline also slides the panel, so both move as one.
  const slidePanel = useCallback((amount: number) => {
    const element = panelRef.current;
    if (element) element.style.transform = `translateX(calc((100% + 2rem) * ${1 - amount}))`;
    if (amount <= 0) setPanel((current) => (current?.closing ? null : current));
  }, []);
  const openRecord = panel && !panel.closing ? panel.key : null;
  // Started from the cushion's panel; the panel closes and the character meditates in the room.
  const meditation = useMeditation();
  const meditating = meditation.state.phase !== 'idle';
  const sitting = meditation.state.phase === 'starting' || meditation.state.phase === 'active';
  // First visit: the user's character explains the room. Stored per browser, so the
  // server never sees it; `?tutorial` shows it again (handy for demos).
  const seen = useSyncExternalStore(
    noSubscribe,
    () =>
      hasSeenTutorial(window.localStorage, userId) &&
      !new URLSearchParams(window.location.search).has('tutorial'),
    () => true,
  );
  // Leaving for another page mid-tutorial resumes at the same line on return.
  const savedStep = useSyncExternalStore(
    noSubscribe,
    () => savedTutorialStep(window.localStorage, userId),
    () => 0,
  );
  const [movedStep, setMovedStep] = useState<number | null>(null);
  const [tutorialDone, setTutorialDone] = useState(false);
  const turned = useRef(0);
  const tutorialActive = !seen && !tutorialDone;
  const finishTutorial = useCallback(() => {
    markTutorialSeen(window.localStorage, userId);
    setTutorialDone(true);
  }, [userId]);
  // Pressing the character looks back over past records. Once today's look back was heard to the
  // end (the server's coin for it), its name tag turns into a check that drops away for the day.
  const [talking, setTalking] = useState(false);
  const [checking, setChecking] = useState(false);
  const hideCheck = useCallback(() => setChecking(false), []);
  // Locked (grey, "opens tomorrow") until some period has enough records, as on the first day.
  const retroStatus = useRetrospectiveStatus(userId);
  const retroOpen = retroStatus.data?.periods.some((item) => item.open);
  const closeTalk = useCallback(() => setTalking(false), []);
  const sleep = useTodaySleep(userId);
  const caffeine = useTodayCaffeine(userId);
  const meals = useTodayMealProgress(userId);
  const activity = useTodayActivity(userId);
  const device = useAppDevice(userId);
  const steps = useTodayAppMetrics(userId, Boolean(device.data));

  const statuses: Partial<Record<RoomItemKey, RoomItemStatus>> = {
    sleep: status(Boolean(sleep.data), Boolean(sleep.data?.record)),
    caffeine: status(
      Boolean(caffeine.data),
      Boolean(caffeine.data?.records.length || caffeine.data?.caffeineFree),
    ),
    meal: status(Boolean(meals.data), Boolean(meals.data?.mainMeals)),
    meditate: status(Boolean(activity.data), Boolean(activity.data?.meditation.count)),
    stretch: status(Boolean(activity.data), Boolean(activity.data?.stretching.count)),
    condition: status(Boolean(activity.data), Boolean(activity.data?.condition)),
    // Steps come from the phone; without a linked phone the shoes invite the user to connect one.
    steps: device.data === null ? 'todo' : status(Boolean(steps.data), steps.data?.steps != null),
  };
  const doneToday = (
    ['sleep', 'caffeine', 'meal', 'meditate', 'stretch', 'condition'] as const
  ).filter((key) => statuses[key] === 'done').length;

  const pointAt = POINT_ORDER.find((key) => statuses[key] === 'todo') ?? null;
  const lines = tutorialSteps({
    target: profile.goals.dailyRecordTarget,
    firstTodo: pointAt && { key: pointAt, ...ROOM_ITEMS[pointAt] },
  });
  const tutorialStep = Math.min(movedStep ?? savedStep, lines.length - 1);
  const step = tutorialActive ? lines[tutorialStep] : undefined;
  const canTalk = !tutorialActive && !panel && !shop && !bag && !meditating;
  // Locked until some period has enough records: hovering explains why, pressing does nothing.
  const retroLocked = Boolean(retroStatus.data) && !retroOpen;
  // Every control gone, only the room; a press (not a drag) brings them back.
  const [quiet, setQuiet] = useState(false);
  const quietButton = useRef<HTMLButtonElement>(null);
  const pressedAt = useRef({ x: 0, y: 0 });
  const leaveQuiet = useCallback(() => {
    setQuiet(false);
    // Once the controls can be focused again.
    requestAnimationFrame(() => quietButton.current?.focus({ preventScroll: true }));
  }, []);
  const openShop = () => {
    setTalking(false);
    setBag(null);
    setShop({ closing: false });
  };
  const startTalk = () => {
    if (!canTalk || retroLocked) return;
    setTalking(true);
    // Only the look back that earns today's check shows it, not later ones.
    setChecking(wallet.data?.today.retrospective === false);
  };
  const nextStep = () => {
    turned.current = 0;
    if (tutorialStep + 1 >= lines.length) return finishTutorial();
    saveTutorialStep(window.localStorage, userId, tutorialStep + 1);
    setMovedStep(tutorialStep + 1);
  };

  return (
    <main
      data-quiet={quiet || undefined}
      aria-labelledby="room-heading"
      className="relative h-dvh overflow-hidden bg-[radial-gradient(ellipse_720px_450px_at_50%_48%,rgb(255_255_255/0.55),transparent),linear-gradient(180deg,#f8fbfa,#dcebee)] text-[#1f2d3a]"
    >
      <h1 id="room-heading" className="sr-only">
        {profile.nickname}님의 방
      </h1>
      <div
        className="absolute inset-0"
        onPointerDown={(event) => {
          pressedAt.current = { x: event.clientX, y: event.clientY };
        }}
        onClick={(event) => {
          const { x, y } = pressedAt.current;
          if (quiet && Math.hypot(event.clientX - x, event.clientY - y) < 6) leaveQuiet();
        }}
      >
        <RoomViewer
          focused={meditating ? 'meditate' : (openRecord ?? step?.focus ?? null)}
          sitting={sitting}
          onFocusAmount={slidePanel}
          statuses={statuses}
          avatar={profile.avatar}
          showcase={browsing || packing || quiet ? BROWSING : null}
          design={design}
          viewShift={browsing ? BESIDE_SHOP : packing ? ABOVE_BAG : null}
          onCharacterSelect={startTalk}
          characterTag={
            canTalk && !talking && wallet.data && retroStatus.data
              ? wallet.data.today.retrospective
                ? checking
                  ? { title: '회고', done: true }
                  : null
                : retroLocked
                  ? { title: '회고 · 잠김', done: false, locked: true }
                  : { title: '회고', done: false }
              : null
          }
          onCharacterTagGone={hideCheck}
          characterHint={
            retroLocked
              ? {
                  title: '회고가 아직 잠겨 있어요',
                  text: retroStatus.data?.firstDay
                    ? `${LOCK_RULE} 오늘 기록을 남기면 내일 열려요.`
                    : `${LOCK_RULE} 어제 기록이 없어서, 오늘 기록하면 내일 열려요.`,
                }
              : { title: '기록 돌아보기', text: '눌러서 지난 기록 이야기 듣기' }
          }
          onRotate={(radians) => {
            // A real drag, not a click: the room has to turn a fair way before moving on.
            if (step?.waitFor !== 'rotate') return;
            turned.current += radians;
            if (turned.current >= ROTATE_GOAL) nextStep();
          }}
          onSelect={(key) => {
            if (meditating) return;
            setTalking(false);
            // Until the character asks for it, objects stay shut: opening one while the camera
            // is held on another object would leave the panel unable to close.
            if (step && step.waitFor !== 'select') return;
            // Pressing an object is the last lesson; the send-off waits until the panel closes.
            if (step?.waitFor === 'select') nextStep();
            setPanel({ key, closing: false });
          }}
        />
      </div>

      <div
        inert={quiet}
        className="pointer-events-none absolute top-5 left-5 flex flex-col items-start gap-4 sm:top-7 sm:left-8 sm:gap-5"
      >
        <div className={`flex items-center gap-3 ${DRIFT}`}>
          <Link
            href="/records"
            className={`${chipClass} pointer-events-auto flex items-center gap-3 rounded-full py-2.5 pr-4.5 pl-2.5 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#397ea9]`}
          >
            <span aria-hidden="true" className="size-11 rounded-full bg-[#d4e8ed]" />
            <span className="text-[15px] font-bold">{profile.nickname}</span>
            <span className="flex gap-1 border-l border-[#e3ebed] pl-3 text-[13px]">
              <span className="text-[#55656f]">오늘</span>
              <span className="font-bold text-[#1f2e3b]">
                {doneToday} / {profile.goals.dailyRecordTarget}
              </span>
            </span>
          </Link>
          <CoinChip className="pointer-events-auto" />
        </div>
        <nav aria-label="메뉴" className="pointer-events-auto">
          <ul className="flex flex-col items-start gap-1.5">
            {MENU.map((item, index) => (
              <li key={item.href} className={DRIFT} style={drift(index + 1)}>
                <Link
                  href={item.href}
                  className="flex items-center gap-2.5 rounded-[14px] bg-white/90 py-2.5 pr-4.5 pl-3 text-[15px] font-medium text-[#1f2e3b] shadow-[0_4px_12px_rgb(31_51_71/0.06)] transition-colors hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#397ea9]"
                >
                  <Image src={item.icon} alt="" width={18} height={18} />
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>

      <div
        hidden={panel !== null || shop !== null || meditating}
        inert={quiet}
        style={drift(1)}
        className={`pointer-events-none absolute top-5 right-5 flex flex-col-reverse items-center gap-2 sm:top-8 sm:right-8 sm:flex-row ${DRIFT}`}
      >
        <p className={`${chipClass} hidden rounded-full px-4.5 py-3 text-sm font-medium sm:block`}>
          {today.format(new Date())}
        </p>
        <button
          ref={quietButton}
          type="button"
          hidden={step !== undefined}
          aria-label="화면만 감상하기"
          title="화면만 감상하기"
          onClick={() => {
            setTalking(false);
            closeBag();
            setQuiet(true);
          }}
          className={`${chipClass} pointer-events-auto grid size-11 cursor-pointer place-items-center rounded-full text-[#1f2e3b] transition-colors hover:bg-[#f4f8f9] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#397ea9]`}
        >
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M10.6 6.1A9.6 9.6 0 0 1 12 6c5 0 8.3 4 9.5 6a16 16 0 0 1-2.7 3.3M6.6 7.4A15.6 15.6 0 0 0 2.5 12c1.2 2 4.5 6 9.5 6a9 9 0 0 0 4.5-1.2M9.9 9.9a3 3 0 0 0 4.2 4.2M4 4l16 16" />
          </svg>
        </button>
        <button
          type="button"
          aria-label="상점 열기"
          aria-haspopup="dialog"
          onClick={openShop}
          className={`${chipClass} pointer-events-auto grid size-11 cursor-pointer place-items-center rounded-full text-[#1f2e3b] transition-colors hover:bg-[#f4f8f9] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#397ea9]`}
        >
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M3 4h2.2l2.1 10.2a1.5 1.5 0 0 0 1.5 1.2h8.4a1.5 1.5 0 0 0 1.5-1.1L20.5 8H6.1" />
            <circle cx="9.5" cy="19.5" r="1.3" />
            <circle cx="17" cy="19.5" r="1.3" />
          </svg>
        </button>
      </div>
      <div
        hidden={panel !== null || shop !== null || meditating}
        inert={quiet}
        style={drift(2)}
        className={`absolute top-32 right-5 sm:top-24 sm:right-8 ${DRIFT}`}
      >
        <GiftInbox />
      </div>
      <button
        type="button"
        hidden={!canTalk || talking}
        inert={quiet}
        aria-haspopup="dialog"
        onClick={() => setBag({ closing: false })}
        style={drift(2)}
        className={`absolute inset-x-0 bottom-8 mx-auto flex w-fit cursor-pointer items-center gap-2.5 rounded-full py-3 pr-5.5 pl-4.5 text-[15px] font-bold text-[#1f2e3b] hover:bg-[#f4f8f9] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#397ea9] ${chipClass} ${DRIFT}`}
      >
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M9 6V5a3 3 0 0 1 6 0v1M5 20V11a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v9a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1ZM8.5 21v-5a1 1 0 0 1 1-1h5a1 1 0 0 1 1 1v5M9.5 10.5h5" />
        </svg>
        배낭
      </button>
      {bag && (
        <BagPanel
          closing={bag.closing}
          onClose={closeBag}
          onClosed={removeBag}
          onPeek={preloadDesign}
          onShop={openShop}
        />
      )}
      {shop && (
        <ShopPanel
          selection={shopping}
          closing={shop.closing}
          onClose={closeShop}
          onClosed={removeShop}
          onPeek={preloadDesign}
        />
      )}
      {step && !panel && !shop && !meditating && (
        <TutorialDialogue
          name={profile.nickname}
          avatar={profile.avatar}
          step={step}
          index={tutorialStep}
          total={lines.length}
          onNext={nextStep}
          onSkip={finishTutorial}
        />
      )}
      {talking && canTalk && (
        <RetrospectiveDialogue
          userId={userId}
          name={profile.nickname}
          avatar={profile.avatar}
          onClose={closeTalk}
        />
      )}
      {panel && (
        <RecordPanel
          recordKey={panel.key}
          userId={userId}
          profile={profile}
          closing={panel.closing}
          panelRef={panelRef}
          onClose={closePanel}
          meditation={meditation}
          onStartMeditation={() => setPanel(null)}
        />
      )}
      {quiet && <QuietHint onLeave={leaveQuiet} />}
      <MeditationOverlay meditation={meditation} />
    </main>
  );
}
