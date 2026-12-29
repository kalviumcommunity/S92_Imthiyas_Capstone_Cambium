import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import * as bcrypt from 'bcryptjs';
import { randomBytes } from 'crypto';
import { User } from './entities/user.entity';
import { ResearchInterest } from './entities/research-interest.entity';
import { CreateUserDto, UpdateUserDto, AddInterestsDto } from './dto/user.dto';

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(ResearchInterest)
    private readonly interestRepo: Repository<ResearchInterest>,
  ) {}

  private sanitizeUser(user: User) {
    const { passwordHash: _ph, ...safe } = user;
    void _ph;
    return {
      ...safe,
      photo: safe.avatarUrl || undefined,
      orcid: safe.orcidId || undefined,
      researchGoals: Array.isArray(safe.researchGoals) ? safe.researchGoals : [],
      skills: Array.isArray(safe.skills) ? safe.skills : [],
      links: safe.links && typeof safe.links === 'object' ? safe.links : {},
    };
  }

  async findAll() {
    const users = await this.userRepo.find({
      relations: {
        researchInterests: true,
        bookmarks: { opportunity: true },
      },
    });

    return {
      success: true,
      count: users.length,
      data: users.map((u) => this.sanitizeUser(u)),
    };
  }

  async findOne(id: string) {
    const user = await this.userRepo.findOne({
      where: { id },
      relations: {
        researchInterests: true,
        bookmarks: { opportunity: { tags: true } },
        createdOpportunities: true,
      },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    return {
      success: true,
      data: this.sanitizeUser(user),
    };
  }

  async create(dto: CreateUserDto) {
    const existing = await this.userRepo.findOne({ where: { email: dto.email } });
    if (existing) {
      throw new BadRequestException('User with this email already exists');
    }

    const interests = await this.resolveInterests(dto.researchInterests);

    const generatedUsername =
      dto.email.split('@')[0].replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 32) +
      randomBytes(3).toString('hex');
    const passwordHash = await bcrypt.hash(randomBytes(32).toString('hex'), 12);

    const user = this.userRepo.create({
      username: generatedUsername,
      email: dto.email,
      fullName: dto.fullName,
      passwordHash,
      institution: dto.institution,
      researchInterests: interests,
    });

    const saved = await this.userRepo.save(user);
    return {
      success: true,
      message: 'User created successfully',
      data: this.sanitizeUser(saved),
    };
  }

  async addInterests(userId: string, dto: AddInterestsDto) {
    const user = await this.userRepo.findOne({
      where: { id: userId },
      relations: { researchInterests: true },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    const newInterests = await this.resolveInterests(dto.interests);
    const existingSlugs = new Set(user.researchInterests.map((i) => i.slug));

    for (const interest of newInterests) {
      if (!existingSlugs.has(interest.slug)) {
        user.researchInterests.push(interest);
      }
    }

    const saved = await this.userRepo.save(user);
    return {
      success: true,
      message: 'Research interests updated successfully',
      data: this.sanitizeUser(saved),
    };
  }

  async update(id: string, dto: UpdateUserDto) {
    const user = await this.userRepo.findOne({
      where: { id },
      relations: { researchInterests: true },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    if (dto.fullName !== undefined) user.fullName = dto.fullName;
    if (dto.email !== undefined) user.email = dto.email;
    if (dto.institution !== undefined) user.institution = dto.institution;

    const incomingAvatar = dto.avatarUrl !== undefined ? dto.avatarUrl : dto.photo;
    if (incomingAvatar !== undefined) {
      const cleaned = incomingAvatar ? incomingAvatar.trim() : null;
      if (cleaned && !/^https?:\/\//i.test(cleaned)) {
        throw new BadRequestException('Avatar URL must start with http:// or https://');
      }
      user.avatarUrl = cleaned || null;
    }

    if (dto.headline !== undefined) user.headline = dto.headline?.trim() || null;
    if (dto.bio !== undefined) user.bio = dto.bio?.trim() || null;
    if (dto.city !== undefined) user.city = dto.city?.trim() || null;
    if (dto.country !== undefined) user.country = dto.country?.trim() || null;
    if (dto.position !== undefined) user.position = dto.position?.trim() || null;
    if (dto.academicLevel !== undefined) user.academicLevel = dto.academicLevel?.trim() || null;
    if (dto.researchLab !== undefined) user.researchLab = dto.researchLab?.trim() || null;
    if (dto.startYear !== undefined) user.startYear = dto.startYear?.trim() || null;
    if (dto.graduation !== undefined) user.graduation = dto.graduation?.trim() || null;
    if (dto.researchDescription !== undefined) {
      user.researchDescription = dto.researchDescription?.trim() || null;
    }
    if (dto.researchGoals !== undefined) {
      user.researchGoals = dto.researchGoals.map((g) => g.trim()).filter(Boolean).slice(0, 30);
    }
    if (dto.skills !== undefined) {
      user.skills = dto.skills.map((s) => s.trim()).filter(Boolean).slice(0, 50);
    }
    if (dto.links !== undefined) {
      const safeLinks: Record<string, string> = {};
      for (const [key, val] of Object.entries(dto.links)) {
        if (typeof key !== 'string' || typeof val !== 'string') continue;
        const cleanKey = key.trim().slice(0, 40);
        const cleanVal = val.trim().slice(0, 500);
        if (!cleanKey || !cleanVal) continue;
        if (/^(javascript|data|vbscript):/i.test(cleanVal)) continue;
        safeLinks[cleanKey] = cleanVal;
      }
      user.links = safeLinks;
    }
    if (dto.orcidId !== undefined) {
      const cleanedOrcid = dto.orcidId ? dto.orcidId.trim().toUpperCase() : null;
      if (cleanedOrcid && !/^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$/.test(cleanedOrcid)) {
        throw new BadRequestException('ORCID iD must match XXXX-XXXX-XXXX-XXXX');
      }
      user.orcidId = cleanedOrcid || null;
    }

    if (dto.researchInterests !== undefined) {
      user.researchInterests = await this.resolveInterests(dto.researchInterests);
    }

    const saved = await this.userRepo.save(user);
    return {
      success: true,
      message: 'User profile updated successfully',
      data: this.sanitizeUser(saved),
    };
  }

  /**
   * Delete user profile (GDPR Right to Erasure / Admin Deletion)
   */
  async delete(id: string) {
    const user = await this.userRepo.findOne({ where: { id } });
    if (!user) {
      throw new NotFoundException('User not found');
    }

    await this.userRepo.remove(user);
    return {
      success: true,
      message: 'User profile and associated account deleted successfully',
      id,
    };
  }

  private async resolveInterests(rawList?: string[]): Promise<ResearchInterest[]> {
    if (!rawList || !Array.isArray(rawList) || rawList.length === 0) {
      return [];
    }

    const normalized = new Map<string, string>();
    for (const item of rawList) {
      const trimmed = item.trim();
      if (!trimmed) continue;
      const slug = trimmed.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      if (!normalized.has(slug)) normalized.set(slug, trimmed);
    }
    if (normalized.size === 0) return [];

    const slugs = Array.from(normalized.keys());
    const existing = await this.interestRepo.find({ where: { slug: In(slugs) } });
    const bySlug = new Map(existing.map((i) => [i.slug, i]));

    const missing = slugs
      .filter((s) => !bySlug.has(s))
      .map((s) => this.interestRepo.create({ name: normalized.get(s)!, slug: s }));
    if (missing.length > 0) {
      const saved = await this.interestRepo.save(missing);
      for (const item of saved) {
        bySlug.set(item.slug, item);
      }
    }

    return slugs.map((s) => bySlug.get(s)!).filter(Boolean);
  }
}
