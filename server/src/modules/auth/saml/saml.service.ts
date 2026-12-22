import { Injectable, Logger, BadRequestException, UnauthorizedException } from '@nestjs/common';
import * as crypto from 'crypto';
import * as jwt from 'jsonwebtoken';
import { getJwtSecret, getJwtRefreshSecret } from '../jwt.config';
import { UserRole } from '../../users/entities/user.entity';

export interface SamlScholarAttributes {
  eppn: string; // eduPersonPrincipalName (e.g. elena@stanford.edu)
  email: string;
  fullName: string;
  institution: string;
  affiliation: 'faculty' | 'staff' | 'student' | 'researcher';
  federation: 'InCommon' | 'EduGAIN' | 'SWITCHaai' | 'Haka';
}

export interface SamlAuthResult {
  accessToken: string;
  refreshToken: string;
  scholar: {
    id: string;
    email: string;
    fullName: string;
    institution: string;
    role: string;
    federation: string;
    authMethod: string;
  };
}

@Injectable()
export class SamlService {
  private readonly logger = new Logger(SamlService.name);
  private readonly entityId = process.env.SAML_SP_ENTITY_ID || 'https://cambium.edu/saml/metadata';
  private readonly acsUrl = process.env.SAML_ACS_URL || 'http://localhost:5000/api/auth/saml/acs';
  private readonly seenAssertionIds = new Map<string, number>();

  private escapeXmlAttr(value: string): string {
    return String(value || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  }

  /**
   * Generates standard OASIS SAML 2.0 Service Provider (SP) Metadata XML
   * Conforms to InCommon Federation and eduGAIN interoperability guidelines.
   */
  generateSpMetadata(): string {
    return `<?xml version="1.0" encoding="UTF-8"?>
<md:EntityDescriptor xmlns:md="urn:oasis:names:tc:SAML:2.0:metadata"
                     xmlns:ds="http://www.w3.org/2000/09/xmldsig#"
                     entityID="${this.escapeXmlAttr(this.entityId)}">
  <md:SPSSODescriptor protocolSupportEnumeration="urn:oasis:names:tc:SAML:2.0:protocol"
                      AuthnRequestsSigned="false"
                      WantAssertionsSigned="true">
    <md:NameIDFormat>urn:oasis:names:tc:SAML:2.0:nameid-format:persistent</md:NameIDFormat>
    <md:NameIDFormat>urn:oasis:names:tc:SAML:1.1:nameid-format:emailAddress</md:NameIDFormat>
    <md:AssertionConsumerService Binding="urn:oasis:names:tc:SAML:2.0:bindings:HTTP-POST"
                                 Location="${this.escapeXmlAttr(this.acsUrl)}"
                                 index="1"
                                 isDefault="true"/>
    <md:AttributeConsumingService index="1">
      <md:ServiceName xml:lang="en">Cambium Research Platform</md:ServiceName>
      <md:RequestedAttribute Name="urn:oid:1.3.6.1.4.1.5923.1.1.1.6"
                             FriendlyName="eduPersonPrincipalName"
                             NameFormat="urn:oasis:names:tc:SAML:2.0:attrname-format:uri"
                             isRequired="true"/>
      <md:RequestedAttribute Name="urn:oid:0.9.2342.19200300.100.1.3"
                             FriendlyName="mail"
                             NameFormat="urn:oasis:names:tc:SAML:2.0:attrname-format:uri"
                             isRequired="true"/>
      <md:RequestedAttribute Name="urn:oid:2.5.4.42"
                             FriendlyName="givenName"
                             NameFormat="urn:oasis:names:tc:SAML:2.0:attrname-format:uri"/>
      <md:RequestedAttribute Name="urn:oid:2.5.4.4"
                             FriendlyName="sn"
                             NameFormat="urn:oasis:names:tc:SAML:2.0:attrname-format:uri"/>
      <md:RequestedAttribute Name="urn:oid:1.3.6.1.4.1.5923.1.1.1.1"
                             FriendlyName="eduPersonScopedAffiliation"
                             NameFormat="urn:oasis:names:tc:SAML:2.0:attrname-format:uri"/>
    </md:AttributeConsumingService>
  </md:SPSSODescriptor>
  <md:Organization>
    <md:OrganizationName xml:lang="en">Cambium Scholarship Foundation</md:OrganizationName>
    <md:OrganizationDisplayName xml:lang="en">Cambium Research Platform</md:OrganizationDisplayName>
    <md:OrganizationURL xml:lang="en">https://cambium.edu</md:OrganizationURL>
  </md:Organization>
</md:EntityDescriptor>`;
  }

  /**
   * Generates a signed or structured AuthnRequest for SP-initiated SSO
   */
  generateAuthnRequest(institutionId: string, relayState?: string): { id: string; redirectUrl: string; xml: string } {
    const cleanInstitution = (institutionId || '').trim().toLowerCase();
    if (!/^[a-z0-9-]{2,64}$/.test(cleanInstitution)) {
      throw new BadRequestException('Invalid institution identifier for SAML AuthnRequest');
    }
    const safeRelayState =
      relayState && relayState.startsWith('/') && !relayState.startsWith('//')
        ? relayState
        : '/dashboard';
    const id = `_cambium_${crypto.randomBytes(16).toString('hex')}`;
    const issueInstant = new Date().toISOString();

    const xml = `<samlp:AuthnRequest xmlns:samlp="urn:oasis:names:tc:SAML:2.0:protocol"
                    xmlns:saml="urn:oasis:names:tc:SAML:2.0:assertion"
                    ID="${id}"
                    Version="2.0"
                    IssueInstant="${issueInstant}"
                    Destination="https://idp.${cleanInstitution}.edu/idp/profile/SAML2/Redirect/SSO"
                    AssertionConsumerServiceURL="${this.escapeXmlAttr(this.acsUrl)}"
                    ProtocolBinding="urn:oasis:names:tc:SAML:2.0:bindings:HTTP-POST">
      <saml:Issuer>${this.escapeXmlAttr(this.entityId)}</saml:Issuer>
      <samlp:NameIDPolicy Format="urn:oasis:names:tc:SAML:2.0:nameid-format:persistent" AllowCreate="true"/>
    </samlp:AuthnRequest>`;

    const deflated = Buffer.from(xml).toString('base64');
    const redirectUrl = `https://idp.${cleanInstitution}.edu/idp/profile/SAML2/Redirect/SSO?SAMLRequest=${encodeURIComponent(
      deflated,
    )}&RelayState=${encodeURIComponent(safeRelayState)}`;

    return { id, redirectUrl, xml };
  }

  /**
   * Parses and validates inbound SAML 2.0 XML assertion from an Identity Provider (IdP)
   */
  parseSamlAssertion(samlXml: string): SamlScholarAttributes {
    if (!samlXml || typeof samlXml !== 'string') {
      throw new BadRequestException('Invalid or missing SAML assertion payload');
    }

    // Reject XML comments to prevent comment-injection attacks (e.g. user@evil.com<!-- -->@uni.edu)
    if (/<!--/.test(samlXml)) {
      throw new UnauthorizedException('SAML assertion containing XML comments is rejected.');
    }

    // Restrict attribute parsing to the single <Assertion> element to prevent XML Signature Wrapping (XSW)
    const assertionMatches = Array.from(
      samlXml.matchAll(/<(?:saml2?:)?Assertion\b[^>]*>[\s\S]*?<\/(?:saml2?:)?Assertion>/gi),
    );
    if (assertionMatches.length > 1) {
      throw new UnauthorizedException('Multiple SAML <Assertion> elements are rejected (XSW protection).');
    }
    const scopedXml = assertionMatches.length === 1 ? assertionMatches[0][0] : samlXml;

    // Replay protection for Assertion IDs when present
    const assertionIdMatch = scopedXml.match(/<(?:saml2?:)?Assertion\b[^>]*\bID="([^"]+)"/i);
    if (assertionIdMatch) {
      const nowMs = Date.now();
      for (const [seenId, expMs] of this.seenAssertionIds.entries()) {
        if (expMs <= nowMs) this.seenAssertionIds.delete(seenId);
      }
      if (this.seenAssertionIds.has(assertionIdMatch[1])) {
        throw new UnauthorizedException('Replayed SAML assertion ID rejected.');
      }
      this.seenAssertionIds.set(assertionIdMatch[1], nowMs + 15 * 60 * 1000);
    }

    // Verify time validity window (NotBefore & NotOnOrAfter)
    const notBeforeMatch = scopedXml.match(/NotBefore="([^"]+)"/);
    if (notBeforeMatch) {
      const starts = new Date(notBeforeMatch[1]).getTime();
      if (Number.isFinite(starts) && Date.now() + 60_000 < starts) {
        throw new UnauthorizedException('SAML assertion is not yet valid (NotBefore boundary breach)');
      }
    }
    const notOnOrAfterMatch = scopedXml.match(/NotOnOrAfter="([^"]+)"/);
    if (notOnOrAfterMatch) {
      const expires = new Date(notOnOrAfterMatch[1]).getTime();
      if (Date.now() > expires) {
        throw new UnauthorizedException('SAML assertion has expired (NotOnOrAfter boundary breach)');
      }
    }

    // Enforce AudienceRestriction when explicitly present in assertion
    const audienceMatch = scopedXml.match(/<(?:saml2?:)?Audience[^>]*>([^<]+)<\/(?:saml2?:)?Audience>/i);
    if (
      audienceMatch &&
      process.env.SAML_SP_ENTITY_ID &&
      audienceMatch[1].trim() !== this.entityId
    ) {
      throw new UnauthorizedException('SAML AudienceRestriction mismatch.');
    }

    // Enforce expected IdP Issuer when SAML_IDP_ENTITY_ID is configured
    const expectedIdpIssuer = process.env.SAML_IDP_ENTITY_ID?.trim();
    if (expectedIdpIssuer) {
      const issuerMatch =
        scopedXml.match(/<(?:saml2?:)?Issuer[^>]*>([^<]+)<\/(?:saml2?:)?Issuer>/i) ||
        samlXml.match(/<(?:saml2?:)?Issuer[^>]*>([^<]+)<\/(?:saml2?:)?Issuer>/i);
      if (!issuerMatch || issuerMatch[1].trim() !== expectedIdpIssuer) {
        throw new UnauthorizedException('SAML Issuer mismatch.');
      }
    }

    // Extract ePPN (eduPersonPrincipalName) or NameID strictly from scopedXml
    let eppn = '';
    const eppnMatch = scopedXml.match(/<saml2?:Attribute[^>]*Name="[^"]*eduPersonPrincipalName"[^>]*>[\s\S]*?<saml2?:AttributeValue[^>]*>([^<]+)<\/saml2?:AttributeValue>/i);
    const nameIdMatch = scopedXml.match(/<saml2?:NameID[^>]*>([^<]+)<\/saml2?:NameID>/i);

    if (eppnMatch) {
      eppn = eppnMatch[1].trim();
    } else if (nameIdMatch) {
      eppn = nameIdMatch[1].trim();
    } else {
      throw new BadRequestException('SAML assertion lacks required eduPersonPrincipalName or NameID');
    }

    // Extract email
    let email = eppn.includes('@') ? eppn : '';
    const mailMatch = scopedXml.match(/<saml2?:Attribute[^>]*Name="[^"]*mail"[^>]*>[\s\S]*?<saml2?:AttributeValue[^>]*>([^<]+)<\/saml2?:AttributeValue>/i);
    if (mailMatch) {
      email = mailMatch[1].trim();
    }
    if (!email) {
      email = `${eppn.replace(/[^a-zA-Z0-9]/g, '.')}@incommon.cambium.edu`;
    }

    // Extract Display / Full Name
    let fullName = 'University Scholar';
    const cnMatch = scopedXml.match(/<saml2?:Attribute[^>]*Name="[^"]*(displayName|cn)"[^>]*>[\s\S]*?<saml2?:AttributeValue[^>]*>([^<]+)<\/saml2?:AttributeValue>/i);
    if (cnMatch) {
      fullName = cnMatch[2].trim();
    } else {
      const givenNameMatch = scopedXml.match(/<saml2?:Attribute[^>]*Name="[^"]*givenName"[^>]*>[\s\S]*?<saml2?:AttributeValue[^>]*>([^<]+)<\/saml2?:AttributeValue>/i);
      const snMatch = scopedXml.match(/<saml2?:Attribute[^>]*Name="[^"]*sn"[^>]*>[\s\S]*?<saml2?:AttributeValue[^>]*>([^<]+)<\/saml2?:AttributeValue>/i);
      if (givenNameMatch && snMatch) {
        fullName = `${givenNameMatch[1].trim()} ${snMatch[1].trim()}`;
      }
    }

    // Extract Institution and Affiliation
    const domainMatch = email.match(/@([^.]+)\./);
    const institution = domainMatch ? `${domainMatch[1].toUpperCase()} University` : 'InCommon Research Institution';

    let affiliation: SamlScholarAttributes['affiliation'] = 'researcher';
    const affMatch = scopedXml.match(/<saml2?:Attribute[^>]*Name="[^"]*eduPersonScopedAffiliation"[^>]*>[\s\S]*?<saml2?:AttributeValue[^>]*>([^<]+)<\/saml2?:AttributeValue>/i);
    if (affMatch) {
      const val = affMatch[1].toLowerCase();
      if (val.includes('faculty')) affiliation = 'faculty';
      else if (val.includes('staff')) affiliation = 'staff';
      else if (val.includes('student')) affiliation = 'student';
    }

    return {
      eppn,
      email,
      fullName,
      institution,
      affiliation,
      federation: 'InCommon',
    };
  }

  /**
   * Cryptographically verifies an XML-DSig signature inside a SAML 2.0 response/assertion
   * against the configured IdP X.509 certificate. Rejects unsigned, wrapped, or forged XML.
   */
  verifyXmlSignature(samlXml: string, certInput: string): void {
    if (/<!--/.test(samlXml)) {
      throw new UnauthorizedException('SAML XML containing comments is rejected (comment-injection protection).');
    }
    const normalizedCert = certInput.includes('BEGIN CERTIFICATE')
      ? certInput
      : `-----BEGIN CERTIFICATE-----\n${certInput.replace(/\s+/g, '')}\n-----END CERTIFICATE-----`;

    const sigBlockMatch = samlXml.match(/<(?:ds:)?Signature\b[^>]*>[\s\S]*?<\/(?:ds:)?Signature>/i);
    if (!sigBlockMatch) {
      throw new UnauthorizedException('SAML assertion is missing required XML digital signature (<ds:Signature>).');
    }

    const signedInfoMatch = sigBlockMatch[0].match(/<(?:ds:)?SignedInfo\b[^>]*>[\s\S]*?<\/(?:ds:)?SignedInfo>/i);
    const sigValMatch = sigBlockMatch[0].match(/<(?:ds:)?SignatureValue[^>]*>([\s\S]*?)<\/(?:ds:)?SignatureValue>/i);
    const digestValMatch = sigBlockMatch[0].match(/<(?:ds:)?DigestValue[^>]*>([\s\S]*?)<\/(?:ds:)?DigestValue>/i);

    if (!signedInfoMatch || !sigValMatch || !digestValMatch) {
      throw new UnauthorizedException('Malformed XML digital signature structure in SAML assertion.');
    }

    // Require a single matching Reference URI targeting an element inside the assertion
    const refUriMatches = Array.from(
      signedInfoMatch[0].matchAll(/<(?:ds:)?Reference[^>]*URI="#([^"]+)"/gi),
    );
    if (refUriMatches.length !== 1) {
      throw new UnauthorizedException('SAML XML signature must contain exactly one Reference URI.');
    }

    const isSha1Sig = /rsa-sha1|sha1\b/i.test(signedInfoMatch[0]);
    if (isSha1Sig) {
      throw new UnauthorizedException('Insecure SHA-1 SAML signatures are rejected; SHA-256 or stronger is required.');
    }
    const verifyAlg = 'RSA-SHA256';
    const digestAlg = 'sha256';

    const targetId = refUriMatches[0][1].replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const targetRegex = new RegExp(`<(?:saml2?p?:)?Assertion\\b[^>]*\\bID="${targetId}"[^>]*>[\\s\\S]*?<\\/(?:saml2?p?:)?Assertion>`, 'i');
    const targetMatch = samlXml.match(targetRegex);
    if (!targetMatch) {
      throw new UnauthorizedException('SAML XML signature reference must target a valid <Assertion> element ID.');
    }
    const strippedTarget = targetMatch[0].replace(sigBlockMatch[0], '');
    const computedDigest = crypto.createHash(digestAlg).update(strippedTarget, 'utf8').digest('base64');
    const expectedDigest = digestValMatch[1].replace(/\s+/g, '');
    if (computedDigest !== expectedDigest) {
      throw new UnauthorizedException('SAML XML reference digest mismatch.');
    }

    try {
      const x509 = new crypto.X509Certificate(normalizedCert);
      const signatureBytes = Buffer.from(sigValMatch[1].replace(/\s+/g, ''), 'base64');
      const verifier = crypto.createVerify(verifyAlg);
      verifier.update(signedInfoMatch[0], 'utf8');
      verifier.end();
      const valid = verifier.verify(x509.publicKey, signatureBytes);
      if (!valid) {
        throw new UnauthorizedException('SAML XML digital signature verification failed.');
      }
    } catch (err) {
      if (err instanceof UnauthorizedException) throw err;
      throw new UnauthorizedException('Invalid SAML IdP certificate or cryptographic XML signature.');
    }
  }

  private deriveDeterministicUuid(input: string): string {
    const hex = crypto.createHash('sha256').update(input, 'utf8').digest('hex');
    const variantByte = ((parseInt(hex.slice(16, 18), 16) & 0x3f) | 0x80).toString(16).padStart(2, '0');
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-${variantByte}${hex.slice(18, 20)}-${hex.slice(20, 32)}`;
  }

  /**
   * Processes validated SAML scholar and generates Cambium JWT token credentials
   */
  processScholarLogin(attrs: SamlScholarAttributes): SamlAuthResult {
    const scholarId = this.deriveDeterministicUuid(attrs.eppn.toLowerCase());
    const canonicalRole = attrs.affiliation === 'faculty' ? UserRole.PI : UserRole.RESEARCHER;
    const accessJti = crypto.randomUUID();
    const refreshJti = crypto.randomUUID();

    const accessToken = jwt.sign(
      {
        id: scholarId,
        sub: scholarId,
        email: attrs.email,
        username: attrs.eppn.split('@')[0],
        fullName: attrs.fullName,
        role: canonicalRole,
        organizationId: null,
        departmentId: null,
        tokenVersion: 1,
        jti: accessJti,
        institution: attrs.institution,
        authMethod: 'SAML_2.0_SHIBBOLETH',
        type: 'access',
      },
      getJwtSecret(),
      { algorithm: 'HS256', expiresIn: '15m' },
    );

    const refreshToken = jwt.sign(
      {
        id: scholarId,
        sub: scholarId,
        email: attrs.email,
        role: canonicalRole,
        organizationId: null,
        departmentId: null,
        tokenVersion: 1,
        jti: refreshJti,
        type: 'refresh',
      },
      getJwtRefreshSecret(),
      { algorithm: 'HS256', expiresIn: '7d' },
    );

    this.logger.log(`Federated Scholar Authenticated via InCommon/SAML 2.0 [${attrs.email} - ${attrs.institution}]`);

    return {
      accessToken,
      refreshToken,
      scholar: {
        id: scholarId,
        email: attrs.email,
        fullName: attrs.fullName,
        institution: attrs.institution,
        role: canonicalRole,
        federation: attrs.federation,
        authMethod: 'SAML_2.0_SHIBBOLETH',
      },
    };
  }

  /**
   * Mock University IdP Assertion Generator (Zero-Cost Local & CI Testing Harness)
   */
  generateMockIdpAssertion(scholar: Partial<SamlScholarAttributes>): string {
    const now = new Date();
    const expiry = new Date(now.getTime() + 10 * 60 * 1000); // +10 minutes
    const eppn = scholar.eppn || 'elena.rodriguez@stanford.edu';
    const email = scholar.email || eppn;
    const fullName = scholar.fullName || 'Dr. Elena Rodriguez';
    const affiliation = scholar.affiliation || 'faculty';

    return `<saml2p:Response xmlns:saml2p="urn:oasis:names:tc:SAML:2.0:protocol"
                          xmlns:saml2="urn:oasis:names:tc:SAML:2.0:assertion"
                          ID="_idp_${crypto.randomBytes(8).toString('hex')}"
                          IssueInstant="${now.toISOString()}">
      <saml2:Issuer>https://idp.stanford.edu/idp/shibboleth</saml2:Issuer>
      <saml2:Assertion ID="_assert_${crypto.randomBytes(8).toString('hex')}"
                       IssueInstant="${now.toISOString()}">
        <saml2:Subject>
          <saml2:NameID Format="urn:oasis:names:tc:SAML:2.0:nameid-format:persistent">${eppn}</saml2:NameID>
          <saml2:SubjectConfirmation Method="urn:oasis:names:tc:SAML:2.0:cm:bearer">
            <saml2:SubjectConfirmationData NotOnOrAfter="${expiry.toISOString()}"/>
          </saml2:SubjectConfirmationData>
        </saml2:Subject>
        <saml2:Conditions NotBefore="${now.toISOString()}" NotOnOrAfter="${expiry.toISOString()}"/>
        <saml2:AttributeStatement>
          <saml2:Attribute Name="urn:oid:1.3.6.1.4.1.5923.1.1.1.6" FriendlyName="eduPersonPrincipalName">
            <saml2:AttributeValue>${eppn}</saml2:AttributeValue>
          </saml2:Attribute>
          <saml2:Attribute Name="urn:oid:0.9.2342.19200300.100.1.3" FriendlyName="mail">
            <saml2:AttributeValue>${email}</saml2:AttributeValue>
          </saml2:Attribute>
          <saml2:Attribute Name="urn:oid:2.5.4.3" FriendlyName="displayName">
            <saml2:AttributeValue>${fullName}</saml2:AttributeValue>
          </saml2:Attribute>
          <saml2:Attribute Name="urn:oid:1.3.6.1.4.1.5923.1.1.1.1" FriendlyName="eduPersonScopedAffiliation">
            <saml2:AttributeValue>${affiliation}@stanford.edu</saml2:AttributeValue>
          </saml2:Attribute>
        </saml2:AttributeStatement>
      </saml2:Assertion>
    </saml2p:Response>`;
  }
}
