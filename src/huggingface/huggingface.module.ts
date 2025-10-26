import { Module } from '@nestjs/common';
import { HuggingfaceService } from './huggingface.service';
import { ConfigModule } from '@nestjs/config';

@Module({
  imports: [ConfigModule], // Import ConfigModule to access env variables
  providers: [HuggingfaceService],
  exports: [HuggingfaceService],
})
export class HuggingfaceModule {}
