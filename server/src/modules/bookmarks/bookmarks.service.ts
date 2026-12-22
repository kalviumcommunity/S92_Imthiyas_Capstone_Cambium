import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Bookmark } from './entities/bookmark.entity';
import { SavedSearch } from './entities/saved-search.entity';
import { CreateBookmarkDto, CreateSavedSearchDto } from './dto/bookmark.dto';

@Injectable()
export class BookmarksService {
  constructor(
    @InjectRepository(Bookmark)
    private readonly bookmarkRepo: Repository<Bookmark>,
    @Optional()
    @InjectRepository(SavedSearch)
    private readonly savedSearchRepo?: Repository<SavedSearch>,
  ) {}

  /**
   * Find all bookmarks with relational eager loading.
   */
  async findAll() {
    const bookmarks = await this.bookmarkRepo.find({
      relations: { user: true, opportunity: { tags: true } },
      order: { createdAt: 'DESC' },
    });

    return {
      success: true,
      count: bookmarks.length,
      data: bookmarks,
    };
  }

  /**
   * Find bookmarks for a specific user with relational loading.
   */
  async findByUserId(userId: string) {
    const bookmarks = await this.bookmarkRepo.find({
      where: { userId },
      relations: { opportunity: { tags: true } },
      order: { createdAt: 'DESC' },
    });

    return {
      success: true,
      count: bookmarks.length,
      data: bookmarks,
    };
  }

  /**
   * Creates a bookmark, relying on the database unique constraint to prevent duplicates.
   */
  async create(dto: CreateBookmarkDto) {
    let existing: Bookmark | null = null;
    try {
      existing = await this.bookmarkRepo.findOne({
        where: { userId: dto.user, opportunityId: dto.opportunity },
      });
    } catch (err: any) {
      if (err?.code === '22P02') {
        throw new BadRequestException('Invalid opportunity ID format; expected UUID');
      }
      throw err;
    }

    if (existing) {
      throw new BadRequestException('Opportunity already bookmarked by this user');
    }

    const bookmark = this.bookmarkRepo.create({
      userId: dto.user,
      opportunityId: dto.opportunity,
    });

    try {
      const saved = await this.bookmarkRepo.save(bookmark);
      return {
        success: true,
        message: 'Opportunity bookmarked successfully',
        data: saved,
      };
    } catch (err: any) {
      if (err?.code === '23505') {
        throw new BadRequestException('Opportunity already bookmarked by this user');
      }
      if (err?.code === '22P02' || err?.code === '23503') {
        throw new BadRequestException('Referenced opportunity does not exist or has an invalid ID');
      }
      throw err;
    }
  }

  /**
   * Deletes a caller-owned bookmark. Foreign keys handle referential integrity automatically.
   */
  async remove(id: string, requesterId?: string) {
    const bookmark = await this.bookmarkRepo.findOne({ where: { id } });

    if (!bookmark) {
      throw new NotFoundException('Bookmark not found');
    }

    if (requesterId && bookmark.userId !== requesterId) {
      throw new ForbiddenException('You do not have permission to delete another user bookmark');
    }

    await this.bookmarkRepo.remove(bookmark);

    return {
      success: true,
      message: 'Bookmark removed successfully',
      data: {},
    };
  }

  /**
   * Deletes a bookmark identified by userId and opportunityId
   */
  async removeByOpportunity(userId: string, opportunityId: string) {
    const bookmark = await this.bookmarkRepo.findOne({
      where: { userId, opportunityId },
    });

    if (!bookmark) {
      throw new NotFoundException('Bookmark not found for this user and opportunity');
    }

    await this.bookmarkRepo.remove(bookmark);

    return {
      success: true,
      message: 'Bookmark removed successfully',
      data: { userId, opportunityId },
    };
  }

  async listSavedSearches(userId: string) {
    if (!this.savedSearchRepo) {
      return { success: true, count: 0, data: [] };
    }
    const items = await this.savedSearchRepo.find({
      where: { userId },
      order: { createdAt: 'DESC' },
      take: 50,
    });
    return { success: true, count: items.length, data: items };
  }

  async createSavedSearch(userId: string, dto: CreateSavedSearchDto) {
    if (!this.savedSearchRepo) {
      throw new BadRequestException('Saved search storage is unavailable');
    }
    const entity = this.savedSearchRepo.create({
      userId,
      name: dto.name.trim(),
      query: dto.query.trim(),
      filters: dto.filters || {},
      alertFrequency: dto.alertFrequency || 'NONE',
    });
    const saved = await this.savedSearchRepo.save(entity);
    return { success: true, data: saved };
  }

  async removeSavedSearch(id: string, userId: string) {
    if (!this.savedSearchRepo) {
      throw new NotFoundException('Saved search not found');
    }
    const existing = await this.savedSearchRepo.findOne({ where: { id } });
    if (!existing) {
      throw new NotFoundException('Saved search not found');
    }
    if (existing.userId !== userId) {
      throw new ForbiddenException('Cannot delete another scholar saved search');
    }
    await this.savedSearchRepo.remove(existing);
    return { success: true, id };
  }
}
