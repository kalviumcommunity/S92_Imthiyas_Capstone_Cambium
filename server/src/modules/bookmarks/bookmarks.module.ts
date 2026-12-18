import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Bookmark } from './entities/bookmark.entity';
import { SavedSearch } from './entities/saved-search.entity';
import { BookmarksService } from './bookmarks.service';
import { BookmarksController } from './bookmarks.controller';

@Module({
  imports: [TypeOrmModule.forFeature([Bookmark, SavedSearch])],
  controllers: [BookmarksController],
  providers: [BookmarksService],
  exports: [BookmarksService, TypeOrmModule],
})
export class BookmarksModule {}
