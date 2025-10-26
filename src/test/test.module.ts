import { Module } from '@nestjs/common';
import { TestController } from './test.controller';
import { HuggingfaceModule } from '../huggingface/huggingface.module';

@Module({
  imports: [HuggingfaceModule], // Import to use HuggingfaceService
  controllers: [TestController],
})
export class TestModule {}
