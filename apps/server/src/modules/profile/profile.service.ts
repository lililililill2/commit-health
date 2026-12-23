import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';

import { Prisma, type UserProfile } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { isCharacterItem } from '../shop/shop-catalog.js';
import { AVATAR_OPTIONS, readAvatar, type AvatarPart } from './avatar-options.js';
import { GOAL_STEPS, type SaveProfileDto } from './profile.dto.js';

const PARTS = Object.keys(AVATAR_OPTIONS) as AvatarPart[];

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
    avatar: readAvatar(profile.avatar),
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

  /** Creates the profile on onboarding completion and replaces it on later edits. */
  async save(userId: string, input: SaveProfileDto) {
    for (const [field, valid] of Object.entries(GOAL_STEPS))
      if (!valid(input[field as keyof typeof GOAL_STEPS]))
        throw new BadRequestException('목표 값을 확인해 주세요.');
    const { head } = input.avatar;
    if (isCharacterItem(head)) {
      const bought = await this.prisma.client.shopPurchase.findFirst({
        where: { userId, itemId: head },
        select: { itemId: true },
      });
      if (!bought) throw new ForbiddenException('상점에서 먼저 사야 하는 소품이에요.');
    }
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
    try {
      const profile = await this.prisma.client.userProfile.upsert({
        where: { userId },
        create: { userId, ...data },
        update: data,
      });
      return { profile: serialize(profile) };
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002')
        throw new ConflictException('이미 사용 중인 닉네임이에요.');
      throw error;
    }
  }
}
