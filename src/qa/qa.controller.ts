import {
  Controller,
  Post,
  Get,
  Delete,
  Body,
  Param,
  Query,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { QaService } from './qa.service';
import { AskQuestionDto } from './dto/ask-question.dto';

@Controller('qa')
export class QaController {
  constructor(private readonly qaService: QaService) {}

  @Post('ask')
  @HttpCode(HttpStatus.OK)
  async askQuestion(@Body() askDto: AskQuestionDto) {
    return this.qaService.askQuestion(
      askDto.question,
      askDto.documentId,
      askDto.topK,
    );
  }

  @Get('history')
  async getHistory(
    @Query('limit') limit?: number,
    @Query('documentId') documentId?: string,
  ) {
    return this.qaService.getHistory(limit, documentId);
  }

  @Get('history/:id')
  async getHistoryById(@Param('id') id: string) {
    return this.qaService.getById(id);
  }

  @Delete('history/:id')
  @HttpCode(HttpStatus.OK)
  async deleteHistory(@Param('id') id: string) {
    return this.qaService.deleteHistory(id);
  }

  @Get('statistics')
  async getStatistics() {
    return this.qaService.getStatistics();
  }
}
