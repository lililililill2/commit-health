'use client';

import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { useQueryClient } from '@tanstack/react-query';

import { activityQueryKey } from '@/entities/activity';
import { useSession } from '@/entities/session';
import { activityError, activityTimerApi } from './activity-api';
import {
  MEDITATION_MINIMUM_SECONDS,
  MEDITATION_THEMES,
  lineIndexAt,
  scheduleScript,
  type VoiceLine,
} from './meditation-content';
import { createMeditationPlayer } from './meditation-player';
import { createAmbient } from './ambient';
import { createSpeaker } from './speech';
import manifest from './meditation-voice.json';

interface VoiceOption {
  id: string;
  label: string;
  lines: VoiceLine[];
}

/** Recorded voices (scripts/generate-meditation-voice.mjs); empty means the browser reads. */
export const MEDITATION_VOICES = (manifest as { voices: VoiceOption[] }).voices;
const VOICE_KEY = 'commit-health:meditation-voice';
const AMBIENT_KEY = 'commit-health:meditation-ambient';
const THEME_KEY = 'commit-health:meditation-theme';
/** Timed scripts for every theme, read by the given voice's recordings (or estimated). */
const scheduleThemes = (voice: readonly VoiceLine[] = []) =>
  new Map(MEDITATION_THEMES.map((theme) => [theme.id, scheduleScript(theme.script, voice)]));
const scripts = new Map(MEDITATION_VOICES.map((voice) => [voice.id, scheduleThemes(voice.lines)]));
const browserScripts = scheduleThemes();
const longest = Math.max(...[...browserScripts.values()].map((script) => script.totalSeconds));
const recorded = MEDITATION_VOICES.length > 0;
const noVoice = () => false;
const noSubscribe = () => () => undefined;

/**
 * A guided meditation that outlives the record panel: the room owns it, the panel starts it,
 * and the room shows its subtitles while the character sits on the cushion.
 */
export function useMeditation() {
  const userId = useSession().data?.user.id;
  const queryClient = useQueryClient();
  const [voiceId, setVoiceId] = useState(() => {
    const saved = typeof window === 'undefined' ? null : window.localStorage.getItem(VOICE_KEY);
    return MEDITATION_VOICES.find((voice) => voice.id === saved)?.id ?? MEDITATION_VOICES[0]?.id;
  });
  const [themeId, setThemeId] = useState(() => {
    const saved = typeof window === 'undefined' ? null : window.localStorage.getItem(THEME_KEY);
    return MEDITATION_THEMES.find((theme) => theme.id === saved)?.id ?? MEDITATION_THEMES[0].id;
  });
  const themeScripts = (voiceId && scripts.get(voiceId)) || browserScripts;
  const script = themeScripts.get(themeId)!;
  const player = useMemo(
    () =>
      createMeditationPlayer({
        minimumSeconds: MEDITATION_MINIMUM_SECONDS,
        totalSeconds: longest,
        api: activityTimerApi(userId, 'meditation'),
        onResult: () => {
          void queryClient.invalidateQueries({ queryKey: activityQueryKey(userId) });
        },
        describeError: activityError,
      }),
    [queryClient, userId],
  );
  const state = useSyncExternalStore(player.subscribe, player.getSnapshot, player.getSnapshot);
  // Created once in the browser; the server render has no speech engine.
  const [speaker] = useState(() =>
    typeof window === 'undefined' ? undefined : createSpeaker({ recorded }),
  );
  const hasVoice = useSyncExternalStore(
    speaker?.subscribe ?? noSubscribe,
    speaker?.hasVoice ?? noVoice,
    noVoice,
  );
  const [muted, setMuted] = useState(false);
  const [ambient] = useState(() => (typeof window === 'undefined' ? undefined : createAmbient()));
  const [ambientOn, setAmbientOn] = useState(
    () => typeof window === 'undefined' || window.localStorage.getItem(AMBIENT_KEY) !== 'off',
  );

  useEffect(() => {
    window.addEventListener('pagehide', player.leave);
    return () => {
      window.removeEventListener('pagehide', player.leave);
      player.leave();
    };
  }, [player]);

  const running = state.phase === 'starting' || state.phase === 'active';
  const index = running ? lineIndexAt(script.lines, state.seconds) : -1;
  const speaking = running && !state.paused && !muted;
  // Each new line is read once as it appears; pausing or muting cuts the voice off.
  useEffect(() => {
    if (!speaker) return;
    if (speaking && index >= 0) speaker.say(script.lines[index].text, script.lines[index].file);
    else speaker.stop();
  }, [speaker, speaking, index, script]);
  useEffect(() => () => speaker?.stop(), [speaker]);
  // The background sound runs under the voice while the meditation runs and fades on pause.
  const ambientPlaying = running && !state.paused && ambientOn;
  useEffect(() => {
    if (ambientPlaying) ambient?.play();
    else ambient?.stop();
  }, [ambient, ambientPlaying]);
  useEffect(() => () => ambient?.stop(), [ambient]);

  return {
    state,
    line: index >= 0 ? script.lines[index].text : '',
    totalSeconds: script.totalSeconds,
    minimumSeconds: MEDITATION_MINIMUM_SECONDS,
    hasVoice,
    voices: MEDITATION_VOICES,
    themes: MEDITATION_THEMES.map((theme) => ({
      ...theme,
      minutes: Math.round(themeScripts.get(theme.id)!.totalSeconds / 60),
    })),
    themeId,
    /** Only between meditations. */
    chooseTheme(id: string) {
      if (state.phase !== 'idle') return;
      setThemeId(id);
      window.localStorage.setItem(THEME_KEY, id);
    },
    voiceId,
    /** Only between meditations; the guide's timing depends on the voice. */
    chooseVoice(id: string) {
      if (state.phase !== 'idle') return;
      setVoiceId(id);
      window.localStorage.setItem(VOICE_KEY, id);
    },
    muted,
    toggleMute: () => setMuted((value) => !value),
    ambientOn,
    toggleAmbient() {
      window.localStorage.setItem(AMBIENT_KEY, ambientOn ? 'off' : 'on');
      setAmbientOn(!ambientOn);
    },
    start() {
      speaker?.prime();
      ambient?.prime();
      void player.start(script.totalSeconds);
    },
    togglePause: player.togglePause,
    finish: () => player.finish(),
    retrySave: player.retrySave,
    close: player.leave,
  };
}

export type Meditation = ReturnType<typeof useMeditation>;
