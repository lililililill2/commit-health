import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { Prisma, type UserProfile } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { AVATAR_OPTIONS, type Avatar, type AvatarPart } from './avatar-options.js';
import { GOAL_STEPS, type SaveProfileDto } from './profile.dto.js';

const PARTS = Object.keys(AVATAR_OPTIONS) as AvatarPart[];

const isDuplicate = (error: unknown) =>
  error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';

function serialize(profile: UserProfile) {
  return {
    nickname: profile.nickname,
    ageGroup: profile.ageGroup,
    goals: {
      dailyRecordTarget: profile.dailyRecordTarget,
      sleepGoalMinutes: profile.sleepGoalMinutes,
      caffeineLimitMg: profile.caffeineLimitMg,
      stretchingPerWeek: profile.stretchingPerWeek,
      meditationPerWeek: profile.meditationPerWeek,
      stepsGoal: profile.stepsGoal,
    },
    avatar: profile.avatar as Avatar,
    showInVillage: profile.showInVillage,
    createdAt: profile.createdAt.toISOString(),
  };
}

@Injectable()
export class ProfileService {
  constructor(private readonly prisma: PrismaService) {}

  async get(userId: string) {
    const profile = await this.prisma.client.userProfile.findUnique({ where: { userId } });
    return { profile: profile && serialize(profile) };
  }

  /** Shows or hides the user's house to people who are not friends yet. */
  async setVillageVisibility(userId: string, showInVillage: boolean) {
    const { count } = await this.prisma.client.userProfile.updateMany({
      where: { userId },
      data: { showInVillage },
    });
    if (!count) throw new NotFoundException('프로필이 아직 없어요.');
    return { showInVillage };
  }

  /** Creates the profile on onboarding completion and replaces it on later edits. */
  async save(userId: string, input: SaveProfileDto) {
    for (const [field, valid] of Object.entries(GOAL_STEPS))
      if (!valid(input[field as keyof typeof GOAL_STEPS]))
        throw new BadRequestException('목표 값을 확인해 주세요.');
    // Store only known parts in a fixed order; the DTO already rejected unknown values.
    const avatar = Object.fromEntries(PARTS.map((part) => [part, input.avatar[part]]));
    const data = {
      nickname: input.nickname,
      ageGroup: input.ageGroup,
      dailyRecordTarget: input.dailyRecordTarget,
      sleepGoalMinutes: input.sleepGoalMinutes,
      caffeineLimitMg: input.caffeineLimitMg,
      stretchingPerWeek: input.stretchingPerWeek,
      meditationPerWeek: input.meditationPerWeek,
      stepsGoal: input.stepsGoal,
      avatar,
    };
    const write = () =>
      this.prisma.client.userProfile.upsert({
        where: { userId },
        create: { userId, ...data },
        update: data,
      });
    try {
      // A first save sent twice can collide with itself; by the second try the profile exists,
      // so only a nickname someone else has fails again.
      const profile = await write().catch((error: unknown) => {
        if (isDuplicate(error)) return write();
        throw error;
      });
      return { profile: serialize(profile) };
    } catch (error) {
      if (isDuplicate(error)) throw new ConflictException('이미 사용 중인 닉네임이에요.');
      throw error;
    }
  }
}
