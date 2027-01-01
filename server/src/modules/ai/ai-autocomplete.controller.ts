import {
  Controller,
  Post,
  Body,
  HttpCode,
  HttpStatus,
  UsePipes,
  UseGuards,
  ValidationPipe,
  Optional,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBody, ApiBearerAuth } from '@nestjs/swagger';
import { LlmAutocompleteService, AutocompleteResult } from './llm-autocomplete.service';
import { AutocompleteDto } from './dto/autocomplete.dto';
import { JwtAuthGuard, AuthenticatedUser } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { NetworkRateLimiterGuard } from '../network/network-rate-limiter.guard';
import { PrivacyService } from '../privacy/privacy.service';

@ApiTags('AI Intelligence & Autocomplete')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, NetworkRateLimiterGuard)
@Controller('api/v1/ai')
export class AiAutocompleteController {
  constructor(
    private readonly autocompleteService: LlmAutocompleteService,
    @Optional() private readonly privacyService?: PrivacyService,
  ) {}

  @Post('autocomplete')
  @HttpCode(HttpStatus.OK)
  @UsePipes(new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true }))
  @ApiOperation({
    summary: 'Generate real-time LLM/AI-assisted autocompletions for scholarly search and proposal drafting',
    description:
      'Dispatches prompt to Google Gemini 1.5 Flash (or deterministic scholarly fallback) to provide inline ghost-text and alternative suggestion rankings.',
  })
  @ApiBody({ type: AutocompleteDto })
  @ApiResponse({
    status: 200,
    description: 'Successful autocomplete generation with latency metrics and provider provenance.',
    schema: {
      type: 'object',
      properties: {
        prefix: { type: 'string', example: 'quantum error' },
        completion: {
          type: 'string',
          example: ' correction in fault-tolerant surface codes',
        },
        suggestions: {
          type: 'array',
          items: { type: 'string' },
          example: [
            'quantum error correction in fault-tolerant surface codes',
            'quantum supremacy benchmarks on superconducting NISQ processors',
          ],
        },
        source: { type: 'string', example: 'gemini-1.5-flash' },
        latencyMs: { type: 'number', example: 42 },
        model: { type: 'string', example: 'gemini-1.5-flash' },
      },
    },
  })
  async getAutocomplete(
    @Body() dto: AutocompleteDto,
    @CurrentUser() caller?: AuthenticatedUser,
  ): Promise<AutocompleteResult> {
    const allowExternalAi =
      this.privacyService && caller?.id
        ? await this.privacyService.hasAiProcessingConsent(caller.id)
        : false;
    return this.autocompleteService.autocomplete(dto, {
      allowExternalAi,
      actorId: caller?.id,
    });
  }
}
