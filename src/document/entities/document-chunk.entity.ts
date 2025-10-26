import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  Index,
} from 'typeorm';

@Entity('document_chunks')
export class DocumentChunk {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 255 })
  @Index()
  documentId: string;

  @Column({ type: 'varchar', length: 500 })
  documentName: string;

  @Column({ type: 'text' })
  content: string;

  @Column({ type: 'int' })
  chunkIndex: number;

  @Column({ type: 'json' })
  embedding: number[];

  @Column({ type: 'int' })
  embeddingDimension: number;

  @CreateDateColumn()
  createdAt: Date;

  @Column({ type: 'int', default: 0 })
  tokenCount: number;
}
