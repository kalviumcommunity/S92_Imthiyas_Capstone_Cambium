import {
  Controller,
  Get,
  Post,
  Param,
  Body,
  Query,
  Res,
  Header,
  HttpStatus,
  HttpCode,
  BadRequestException,
  ForbiddenException,
  PayloadTooLargeException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiParam, ApiBody } from '@nestjs/swagger';
import type { Response } from 'express';
import { SamlService } from './saml.service';
import { MockSamlIdpDto } from './dto/saml.dto';

const REFRESH_COOKIE_NAME = 'cambium_refresh_token';
const ACCESS_COOKIE_NAME = 'cambium_access_token';
const REFRESH_COOKIE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const ACCESS_COOKIE_MAX_AGE_MS = 15 * 60 * 1000;
const MAX_SAML_ASSERTION_BYTES = 256 * 1024;

@ApiTags('Institutional SAML 2.0 SSO')
@Controller(['api/auth/saml', 'api/v1/auth/saml'])
export class SamlController {
  constructor(private readonly samlService: SamlService) {}

  @Get('metadata')
  @Header('Content-Type', 'application/xml; charset=utf-8')
  @ApiOperation({ summary: 'Export OASIS SAML 2.0 Service Provider (SP) Metadata XML' })
  @ApiResponse({ status: 200, description: 'SAML 2.0 XML metadata descriptor' })
  getSpMetadata(@Res() res: Response) {
    const xml = this.samlService.generateSpMetadata();
    return res.status(HttpStatus.OK).send(xml);
  }

  @Get('login/:institutionId')
  @ApiOperation({ summary: 'Initiate SP-Initiated SAML 2.0 AuthnRequest redirect for institution' })
  @ApiParam({ name: 'institutionId', description: 'Institution identifier (e.g. stanford, mit, oxford, harvard)' })
  initiateLogin(
    @Param('institutionId') institutionId: string,
    @Query('relayState') relayState?: string,
  ) {
    return this.samlService.generateAuthnRequest(institutionId, relayState);
  }

  @Post('acs')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Assertion Consumer Service (ACS) endpoint processing SAMLResponse XML' })
  @ApiBody({ schema: { properties: { SAMLResponse: { type: 'string' } } } })
  @ApiResponse({ status: 200, description: 'Scholar authenticated with JWT token pair' })
  async consumeAssertion(
    @Body('SAMLResponse') samlResponse: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    if (process.env.NODE_ENV === 'production' && !process.env.SAML_IDP_CERT) {
      throw new UnauthorizedException(
        'SAML 2.0 Assertion Consumer Service requires configured IdP certificate signature verification in production.',
      );
    }
    if (process.env.NODE_ENV === 'production' && process.env.SAML_VERIFIED_XML_CRYPTO !== 'true') {
      throw new ServiceUnavailableException(
        'SAML 2.0 ACS is disabled in production until xml-crypto C14N verification, shared replay storage, and DB user provisioning are configured.',
      );
    }

    if (typeof samlResponse !== 'string' || !samlResponse.trim()) {
      throw new BadRequestException('SAMLResponse payload must be a non-empty string.');
    }

    if (Buffer.byteLength(samlResponse, 'utf8') > MAX_SAML_ASSERTION_BYTES) {
      throw new PayloadTooLargeException('SAMLResponse exceeds maximum allowed assertion payload size.');
    }

    let rawXml = samlResponse;
    // Check if response is base64 encoded
    if (!samlResponse.trim().startsWith('<')) {
      try {
        rawXml = Buffer.from(samlResponse, 'base64').toString('utf-8');
      } catch {
        rawXml = samlResponse;
      }
    }

    if (/<!(?:DOCTYPE|ENTITY)\b/i.test(rawXml)) {
      throw new BadRequestException('XML DOCTYPE and ENTITY declarations are prohibited in SAML assertions.');
    }

    const allowUnsignedDev =
      process.env.NODE_ENV !== 'production' && process.env.ALLOW_UNSIGNED_SAML_DEV === 'true';
    if (process.env.SAML_IDP_CERT) {
      this.samlService.verifyXmlSignature(rawXml, process.env.SAML_IDP_CERT);
    } else if (!allowUnsignedDev) {
      throw new UnauthorizedException(
        'SAML 2.0 Assertion Consumer Service requires configured IdP certificate signature verification.',
      );
    }

    const attrs = this.samlService.parseSamlAssertion(rawXml);
    const result = this.samlService.processScholarLogin(attrs);

    const isProdCookie = process.env.NODE_ENV === 'production' || process.env.COOKIE_SAME_SITE === 'none';
    const sameSite = (process.env.COOKIE_SAME_SITE as any) || (process.env.NODE_ENV === 'production' ? 'none' : 'lax');

    // Set HttpOnly refresh and access cookies
    res.cookie(REFRESH_COOKIE_NAME, result.refreshToken, {
      httpOnly: true,
      secure: isProdCookie,
      sameSite,
      path: '/',
      maxAge: REFRESH_COOKIE_MAX_AGE_MS,
    });
    res.cookie(ACCESS_COOKIE_NAME, result.accessToken, {
      httpOnly: true,
      secure: isProdCookie,
      sameSite,
      path: '/',
      maxAge: ACCESS_COOKIE_MAX_AGE_MS,
    });

    const { refreshToken: _omitted, ...safeResult } = result;
    return {
      ...safeResult,
      success: true,
      token: result.accessToken,
      user: result.scholar,
    };
  }

  @Post('mock-idp')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Simulate University IdP authentication for offline and CI verification' })
  @ApiBody({
    schema: {
      properties: {
        eppn: { type: 'string', example: 'elena.rodriguez@stanford.edu' },
        fullName: { type: 'string', example: 'Dr. Elena Rodriguez' },
        affiliation: { type: 'string', example: 'faculty' },
      },
    },
  })
  async simulateUniversityLogin(
    @Body() body: MockSamlIdpDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    if (process.env.NODE_ENV === 'production') {
      throw new ForbiddenException('Mock SAML IdP endpoint is disabled in production.');
    }

    const mockXml = this.samlService.generateMockIdpAssertion({
      eppn: body.eppn || 'elena.rodriguez@stanford.edu',
      fullName: body.fullName || 'Dr. Elena Rodriguez',
      affiliation: (body.affiliation as any) || 'faculty',
      email: body.eppn || 'elena.rodriguez@stanford.edu',
    });

    const mockAttrs = this.samlService.parseSamlAssertion(mockXml);
    const mockResult = this.samlService.processScholarLogin(mockAttrs);

    const isProdCookie = process.env.NODE_ENV === 'production' || process.env.COOKIE_SAME_SITE === 'none';
    const sameSite = (process.env.COOKIE_SAME_SITE as any) || (process.env.NODE_ENV === 'production' ? 'none' : 'lax');

    res.cookie(REFRESH_COOKIE_NAME, mockResult.refreshToken, {
      httpOnly: true,
      secure: isProdCookie,
      sameSite,
      path: '/',
      maxAge: REFRESH_COOKIE_MAX_AGE_MS,
    });
    res.cookie(ACCESS_COOKIE_NAME, mockResult.accessToken, {
      httpOnly: true,
      secure: isProdCookie,
      sameSite,
      path: '/',
      maxAge: ACCESS_COOKIE_MAX_AGE_MS,
    });

    const { refreshToken: _omitted, ...safeResult } = mockResult;
    return {
      ...safeResult,
      success: true,
      token: mockResult.accessToken,
      user: mockResult.scholar,
    };
  }
}
