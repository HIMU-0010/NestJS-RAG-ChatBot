import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
} from 'typeorm';

@Entity('qa_history')
export class QaHistory {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'text' })
  question: string;

  @Column({ type: 'text' })
  answer: string;

  @Column({ type: 'text', nullable: true })
  context: string;

  @Column({ type: 'json', nullable: true })
  retrievedChunks: Array<{
    chunkId: string;
    content: string;
    similarity: number;
    documentName: string;
  }>;

  @Column({ type: 'varchar', length: 255, nullable: true })
  documentId: string;

  @Column({ type: 'int', default: 0 })
  responseTimeMs: number;

  @CreateDateColumn()
  createdAt: Date;
}
