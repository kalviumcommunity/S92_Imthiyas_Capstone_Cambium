import { Controller, Get, Header, Query, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { TelemetryService } from './telemetry.service';
import { JwtAuthGuard } from '../../modules/auth/guards/jwt-auth.guard';
import { RolesGuard } from '../../modules/auth/guards/roles.guard';
import { Roles } from '../../modules/auth/decorators/roles.decorator';
import { UserRole } from '../../modules/users/entities/user.entity';

@ApiTags('Telemetry & Observability')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(
  UserRole.SUPER_ADMIN,
  UserRole.RD_DIRECTOR,
  UserRole.UNIVERSITY_LEADERSHIP,
  UserRole.COMPLIANCE_OFFICER,
)
@Controller(['api/telemetry', 'api/v1/telemetry'])
export class TelemetryController {
  constructor(private readonly telemetryService: TelemetryService) {}

  @Get('metrics')
  @ApiOperation({ summary: 'Retrieve high-level latency percentiles (p50, p90, p95, p99) and request metrics' })
  @ApiResponse({ status: 200, description: 'Calculated distributed telemetry metrics' })
  getMetrics() {
    return this.telemetryService.getMetrics();
  }

  @Get('prometheus')
  @Header('Content-Type', 'text/plain; version=0.0.4; charset=utf-8')
  @ApiOperation({ summary: 'RBAC-gated Prometheus exposition format telemetry scrape endpoint' })
  @ApiResponse({ status: 200, description: 'Prometheus text metrics exposition payload' })
  getPrometheusMetrics(): string {
    const m = this.telemetryService.getMetrics();
    return [
      '# HELP cambium_http_requests_total Total recorded request spans.',
      '# TYPE cambium_http_requests_total counter',
      `cambium_http_requests_total ${m.totalRequests}`,
      '# HELP cambium_http_errors_total Total recorded error spans.',
      '# TYPE cambium_http_errors_total counter',
      `cambium_http_errors_total ${m.totalErrors}`,
      '# HELP cambium_http_error_rate_percent Current request error rate percentage.',
      '# TYPE cambium_http_error_rate_percent gauge',
      `cambium_http_error_rate_percent ${m.errorRatePercent}`,
      '# HELP cambium_http_latency_ms HTTP latency percentile gauges in milliseconds.',
      '# TYPE cambium_http_latency_ms gauge',
      `cambium_http_latency_ms{quantile="0.5"} ${m.p50LatencyMs}`,
      `cambium_http_latency_ms{quantile="0.9"} ${m.p90LatencyMs}`,
      `cambium_http_latency_ms{quantile="0.95"} ${m.p95LatencyMs}`,
      `cambium_http_latency_ms{quantile="0.99"} ${m.p99LatencyMs}`,
      '# HELP cambium_active_spans Current active tracing spans.',
      '# TYPE cambium_active_spans gauge',
      `cambium_active_spans ${m.activeSpansCount}`,
      '# HELP cambium_uptime_seconds Process uptime in seconds.',
      '# TYPE cambium_uptime_seconds gauge',
      `cambium_uptime_seconds ${m.uptimeSeconds}`,
      '',
    ].join('\n');
  }

  @Get('traces')
  @ApiOperation({ summary: 'Retrieve recent distributed tracing spans and hierarchy' })
  @ApiResponse({ status: 200, description: 'Recent in-memory trace spans' })
  getTraces(@Query('limit') limit?: string) {
    const rawLimit = limit ? parseInt(limit, 10) : 50;
    const parsedLimit = Number.isFinite(rawLimit) ? Math.min(Math.max(rawLimit, 1), 200) : 50;
    return this.telemetryService.getRecentSpans(parsedLimit);
  }

  @Get('otlp/v1/traces')
  @ApiOperation({ summary: 'Export traces in OpenTelemetry OTLP JSON format (Jaeger / Tempo / Grafana)' })
  @ApiResponse({ status: 200, description: 'OTLP JSON trace payload' })
  getOtlpTraces() {
    return this.telemetryService.getOtlpPayload();
  }
}
