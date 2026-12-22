import { Module } from '@nestjs/common';
import { PeerReviewController } from './peer-review.controller';

@Module({
  controllers: [PeerReviewController],
})
export class PeerReviewModule {}
