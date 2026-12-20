import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { ScholarConnection, ConnectionStatus } from './entities/scholar-connection.entity';
import { ScholarFollow } from './entities/scholar-follow.entity';
import { User } from '../users/entities/user.entity';

@Injectable()
export class ConnectionsService {
  constructor(
    @InjectRepository(ScholarConnection)
    private readonly connRepo: Repository<ScholarConnection>,
    @InjectRepository(ScholarFollow)
    private readonly followRepo: Repository<ScholarFollow>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @Optional() private readonly dataSource?: DataSource,
  ) {}

  /**
   * Dispatch a 2-way academic connection request with contextual rationale
   */
  async requestConnection(
    requesterId: string,
    addresseeId: string,
    academicContext?: string,
  ) {
    if (requesterId === addresseeId) {
      throw new BadRequestException('Scholars cannot connect with themselves.');
    }

    const addressee = await this.userRepo.findOne({ where: { id: addresseeId } });
    if (!addressee) {
      throw new NotFoundException('Addressee scholar profile not found.');
    }

    const executeRequest = async (cRepo: Repository<ScholarConnection>) => {
      const existing = await cRepo.findOne({
        where: [
          { requesterId, addresseeId },
          { requesterId: addresseeId, addresseeId: requesterId },
        ],
      });

      if (existing) {
        if (existing.status === ConnectionStatus.ACCEPTED) {
          throw new ConflictException('Already connected with this scholar.');
        }
        if (existing.status === ConnectionStatus.PENDING) {
          throw new ConflictException('A connection request is already pending.');
        }
        existing.requesterId = requesterId;
        existing.addresseeId = addresseeId;
        existing.status = ConnectionStatus.PENDING;
        existing.academicContext = academicContext || 'Shared scientific domain and potential collaboration';
        const reactivated = await cRepo.save(existing);
        return {
          success: true,
          message: 'Connection request dispatched successfully.',
          data: reactivated,
        };
      }

      const connection = cRepo.create({
        requesterId,
        addresseeId,
        status: ConnectionStatus.PENDING,
        academicContext: academicContext || 'Shared scientific domain and potential collaboration',
      });

      try {
        const saved = await cRepo.save(connection);
        return {
          success: true,
          message: 'Connection request dispatched successfully.',
          data: saved,
        };
      } catch (err: any) {
        if (err?.code === '23505') {
          throw new ConflictException('A connection request already exists between these scholars.');
        }
        throw err;
      }
    };

    if (this.dataSource && typeof this.dataSource.transaction === 'function') {
      const pairKey = [requesterId, addresseeId].sort().join(':');
      return this.dataSource.transaction(async (manager) => {
        if (typeof manager.query === 'function') {
          await manager.query('SELECT pg_advisory_xact_lock(hashtext($1))', [pairKey]);
        }
        return executeRequest(manager.getRepository(ScholarConnection));
      });
    }

    return executeRequest(this.connRepo);
  }

  /**
   * Accept or decline a connection request
   */
  async respondToConnection(connectionId: string, userId: string, accept: boolean) {
    const connection = await this.connRepo.findOne({
      where: { id: connectionId, addresseeId: userId },
      relations: { requester: true },
    });

    if (!connection) {
      throw new NotFoundException('Connection request not found or unauthorized.');
    }

    if (connection.status !== ConnectionStatus.PENDING) {
      throw new BadRequestException(
        `Connection request is already ${connection.status.toLowerCase()} and cannot be modified.`,
      );
    }

    connection.status = accept ? ConnectionStatus.ACCEPTED : ConnectionStatus.DECLINED;
    await this.connRepo.save(connection);

    return {
      success: true,
      status: connection.status,
      message: accept
        ? `You are now mutually connected with ${connection.requester.fullName}.`
        : 'Connection request declined.',
    };
  }

  /**
   * Get all active or pending connections for a scholar
   */
  async getConnections(userId: string, status?: string) {
    const qb = this.connRepo
      .createQueryBuilder('c')
      .leftJoinAndSelect('c.requester', 'requester')
      .leftJoinAndSelect('c.addressee', 'addressee')
      .where('(c.requesterId = :userId OR c.addresseeId = :userId)', { userId });

    if (status) {
      qb.andWhere('c.status = :status', { status });
    }

    const connections = await qb.getMany();

    const formatted = connections.map((c) => {
      const other = c.requesterId === userId ? c.addressee : c.requester;
      return {
        id: c.id,
        status: c.status,
        academicContext: c.academicContext,
        createdAt: c.createdAt,
        scholar: {
          id: other?.id,
          name: other?.fullName,
          role: other?.role,
          institution: other?.institution,
        },
      };
    });

    return {
      success: true,
      count: formatted.length,
      data: formatted,
    };
  }

  /**
   * Toggle 1-way follow on a researcher's public academic output
   */
  async toggleFollow(followerId: string, followingId: string) {
    if (followerId === followingId) {
      throw new BadRequestException('Scholars cannot follow themselves.');
    }

    const targetExists = await this.userRepo.findOne({ where: { id: followingId } });
    if (!targetExists) {
      throw new NotFoundException('Target scholar profile not found.');
    }

    const existing = await this.followRepo.findOne({
      where: { followerId, followingId },
    });

    if (existing) {
      await this.followRepo.remove(existing);
      return { success: true, following: false, message: 'Unfollowed scholar.' };
    }

    const follow = this.followRepo.create({ followerId, followingId });
    try {
      await this.followRepo.save(follow);
    } catch (err: any) {
      if (err?.code !== '23505') throw err;
    }

    return { success: true, following: true, message: 'Following scholar feed.' };
  }

  /**
   * Retrieve aggregate network stats (connections count, followers, following)
   */
  async getNetworkOverview(userId: string) {
    const acceptedCount = await this.connRepo.count({
      where: [
        { requesterId: userId, status: ConnectionStatus.ACCEPTED },
        { addresseeId: userId, status: ConnectionStatus.ACCEPTED },
      ],
    });

    const pendingCount = await this.connRepo.count({
      where: { addresseeId: userId, status: ConnectionStatus.PENDING },
    });

    const followersCount = await this.followRepo.count({
      where: { followingId: userId },
    });

    const followingCount = await this.followRepo.count({
      where: { followerId: userId },
    });

    return {
      success: true,
      metrics: {
        connections: acceptedCount,
        pendingRequests: pendingCount,
        followers: followersCount,
        following: followingCount,
      },
    };
  }

  /**
   * Remove an existing connection or cancel a pending request
   */
  async removeConnection(connectionId: string, userId: string) {
    const connection = await this.connRepo.findOne({
      where: [
        { id: connectionId, requesterId: userId },
        { id: connectionId, addresseeId: userId },
      ],
    });

    if (!connection) {
      throw new NotFoundException('Connection record not found or unauthorized.');
    }

    await this.connRepo.remove(connection);

    return {
      success: true,
      message: 'Connection removed successfully.',
      connectionId,
    };
  }
}
