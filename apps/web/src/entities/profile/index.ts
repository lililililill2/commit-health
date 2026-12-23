export {
  AVATAR_OPTIONS,
  BOTTOM_PALETTE,
  DEFAULT_AVATAR,
  HAIR_PALETTE,
  SKIN_PALETTE,
  TOP_PALETTE,
  randomAvatar,
  withBody,
} from './model/avatar-options';
export type { Avatar, AvatarPart, PaletteCell } from './model/avatar-options';
export { CHARACTER_ITEMS, characterItem } from './model/character-items';
export type { CharacterItem } from './model/character-items';
export { createAvatar, loadAvatarAssets } from './model/avatar-builder';
export type { AvatarAssets, AvatarInstance } from './model/avatar-builder';
export { avatarFace } from './model/avatar-face';
export { renderAvatarThumbnails } from './model/avatar-thumbnails';
export type { AvatarThumbnails } from './model/avatar-thumbnails';
export {
  AGE_GROUP_LABEL,
  DAILY_TARGETS,
  DEFAULT_CAFFEINE_LIMIT,
  NICKNAME_PATTERN,
  formatSleepGoal,
  profileKey,
  useProfile,
} from './model/profile';
export type { AgeGroup, Profile, ProfileGoals, ProfileInput } from './model/profile';
export {
  CAFFEINE_BASIS,
  GOAL_LIMITS,
  SLEEP_RECOMMENDATION,
  daysTogether,
  stepGoal,
} from './model/profile-goals';
export type { GoalField } from './model/profile-goals';
export { AvatarFace } from './ui/avatar-face';
export { AvatarPortrait } from './ui/avatar-portrait';
export { AvatarPreview } from './ui/avatar-preview';
export { CharacterEditor } from './ui/character-editor';
