import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  OneToMany,
  ManyToMany,
  JoinTable,
  Index,
} from 'typeorm';
import { ResearchInterest } from './research-interest.entity';
import { ResearchOpportunity } from '../../opportunities/entities/research-opportunity.entity';
import { Bookmark } from '../../bookmarks/entities/bookmark.entity';
import { Notification } from '../../notifications/entities/notification.entity';

export enum UserRole {
  SUPER_ADMIN = 'SuperAdmin',
  UNIVERSITY_LEADERSHIP = 'UniversityLeadership',
  RD_DIRECTOR = 'R&DDirector',
  FINANCE_OFFICER = 'FinanceOfficer',
  DEPARTMENT_HEAD = 'DepartmentHead',
  PI = 'PI',
  RESEARCHER = 'Researcher',
  FELLOW = 'Fellow',
  COMPLIANCE_OFFICER = 'ComplianceOfficer',
  EXTERNAL_REVIEWER = 'ExternalReviewer',
}

export enum UserAccountStatus {
  ACTIVE = 'ACTIVE',
  SUSPENDED = 'SUSPENDED',
  DEACTIVATED = 'DEACTIVATED',
}

@Entity('users')
export class User {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index({ unique: true })
  @Column({ type: 'varchar', length: 50, unique: true })
  username: string;

  @Index({ unique: true })
  @Column({ type: 'varchar', length: 255, unique: true })
  email: string;

  @Column({ name: 'password_hash', type: 'varchar', length: 255, select: false })
  passwordHash: string;

  @Column({ name: 'full_name', type: 'varchar', length: 100 })
  fullName: string;

  @Column({
    type: 'varchar',
    length: 50,
    default: UserRole.RESEARCHER,
  })
  role: UserRole;

  @Column({
    type: 'varchar',
    length: 32,
    default: UserAccountStatus.ACTIVE,
  })
  status: UserAccountStatus;

  @Column({ name: 'token_version', type: 'integer', default: 1 })
  tokenVersion: number;

  @Column({ type: 'varchar', length: 255, nullable: true })
  institution?: string;

  @Column({ name: 'avatar_url', type: 'text', nullable: true })
  avatarUrl?: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  headline?: string | null;

  @Column({ type: 'text', nullable: true })
  bio?: string | null;

  @Column({ type: 'varchar', length: 120, nullable: true })
  city?: string | null;

  @Column({ type: 'varchar', length: 120, nullable: true })
  country?: string | null;

  @Column({ type: 'varchar', length: 120, nullable: true })
  position?: string | null;

  @Column({ name: 'academic_level', type: 'varchar', length: 120, nullable: true })
  academicLevel?: string | null;

  @Column({ name: 'research_lab', type: 'varchar', length: 255, nullable: true })
  researchLab?: string | null;

  @Column({ name: 'start_year', type: 'varchar', length: 16, nullable: true })
  startYear?: string | null;

  @Column({ type: 'varchar', length: 32, nullable: true })
  graduation?: string | null;

  @Column({ name: 'research_description', type: 'text', nullable: true })
  researchDescription?: string | null;

  @Column({ name: 'research_goals', type: 'jsonb', default: () => "'[]'::jsonb" })
  researchGoals?: string[];

  @Column({ type: 'jsonb', default: () => "'[]'::jsonb" })
  skills?: string[];

  @Column({ type: 'jsonb', default: () => "'{}'::jsonb" })
  links?: Record<string, string>;

  @Index({ unique: true, where: '"orcid_id" IS NOT NULL' })
  @Column({ name: 'orcid_id', type: 'varchar', length: 32, nullable: true })
  orcidId?: string | null;

  @Index()
  @Column({ name: 'organization_id', type: 'uuid', nullable: true })
  organizationId?: string | null;

  @Index()
  @Column({ name: 'department_id', type: 'uuid', nullable: true })
  departmentId?: string | null;

  @ManyToMany(() => ResearchInterest, (interest) => interest.users, {
    cascade: ['insert', 'update'],
  })
  @JoinTable({
    name: 'user_interests',
    joinColumn: { name: 'user_id', referencedColumnName: 'id' },
    inverseJoinColumn: { name: 'interest_id', referencedColumnName: 'id' },
  })
  researchInterests: ResearchInterest[];

  @OneToMany(() => ResearchOpportunity, (opportunity) => opportunity.createdBy)
  createdOpportunities: ResearchOpportunity[];

  @OneToMany(() => Bookmark, (bookmark) => bookmark.user)
  bookmarks: Bookmark[];

  @OneToMany(() => Notification, (notification) => notification.user)
  notifications: Notification[];

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
