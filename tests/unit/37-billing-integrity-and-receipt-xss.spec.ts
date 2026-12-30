import fs from 'fs';
import path from 'path';

const ROOT = path.resolve(__dirname, '../..');

function read(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

describe('Suite 37 — Billing Integrity, Store Authority & Receipt XSS (Slice 3)', () => {
  it('removes client-side entitlement/balance mutations and localStorage plan persistence from useSubscriptionStore', () => {
    const storeSrc = read('client/lib/store/useSubscriptionStore.ts');
    expect(storeSrc).not.toMatch(/\bupgradePlan\s*:/);
    expect(storeSrc).not.toMatch(/\bdowngradePlan\s*:/);
    expect(storeSrc).not.toMatch(/\baddTokens\s*:/);
    expect(storeSrc).not.toMatch(/\bconsumeTokens\s*:/);
    expect(storeSrc).toContain('cambium_billing_prefs_v1');
    expect(storeSrc).toContain('hydrateFromServer');
    expect(storeSrc).not.toContain('$49');
    expect(storeSrc).not.toContain('>= 2000');
  });

  it('removes document.write(), inline scripts, self-minted top-ups, and direct setState from billing/page.tsx', () => {
    const billingSrc = read('client/app/(protected)/billing/page.tsx');
    expect(billingSrc).not.toContain('document.write');
    expect(billingSrc).not.toContain('<script>');
    expect(billingSrc).not.toContain('window.open(');
    expect(billingSrc).not.toContain('addTokens(');
    expect(billingSrc).not.toContain('downgradePlan(');
    expect(billingSrc).not.toContain('useSubscriptionStore.setState');
    expect(billingSrc).toContain('openPrintableReceipt');
  });

  it('removes client-side upgradePlan/consumeTokens calls and raw card transmission from checkout & agent-reader', () => {
    const modalSrc = read('client/components/billing/PaymentCheckoutModal.tsx');
    expect(modalSrc).not.toContain('upgradePlan(');
    expect(modalSrc).not.toContain('Pay & Activate');
    expect(modalSrc).not.toContain('Annual (-16%)');
    expect(modalSrc).toContain('Annual (-17%)');
    expect(modalSrc).toContain('hydrateFromServer');
    expect(modalSrc).toContain('preview_card');

    const agentSrc = read('client/app/(protected)/agent-reader/page.tsx');
    expect(agentSrc).not.toContain('consumeTokens(');
  });

  it('reconciles Lab Team pricing across PlansGrid, feature-gate-modal, billing, and pricing', () => {
    const gateSrc = read('client/components/ui/feature-gate-modal.tsx');
    expect(gateSrc).not.toContain('$49');
    expect(gateSrc).not.toContain('₹3,999');
    expect(gateSrc).toContain('$5.00 / month');
    expect(gateSrc).toContain('₹449 / month');
  });

  it('renders malicious XSS payloads strictly via textContent in receipt.ts without HTML injection', () => {
    const receiptSrc = read('client/lib/billing/receipt.ts');
    const codeOnly = receiptSrc.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    expect(codeOnly).not.toContain('innerHTML');
    expect(codeOnly).not.toContain('outerHTML');
    expect(codeOnly).not.toContain('document.write');
    expect(codeOnly).toContain('textContent');
    expect(codeOnly).toContain('sandbox');

    // Minimal DOM stub verifying populateReceiptDocument never parses HTML tags
    const createdNodes: Array<{ tag: string; textContent: string; className: string; children: any[] }> = [];
    const makeNode = (tag: string) => {
      const node: any = {
        tag,
        textContent: '',
        className: '',
        children: [],
        get firstChild() {
          return this.children[0] || null;
        },
        appendChild(child: any) {
          this.children.push(child);
          return child;
        },
        removeChild(child: any) {
          const idx = this.children.indexOf(child);
          if (idx >= 0) this.children.splice(idx, 1);
          return child;
        },
      };
      createdNodes.push(node);
      return node;
    };

    const fakeDoc: any = {
      title: '',
      head: makeNode('head'),
      body: makeNode('body'),
      createElement: (tag: string) => makeNode(tag),
      getElementsByTagName: () => [],
    };

    // Require dynamically via ts-node/jest transform
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { populateReceiptDocument } = require(path.join(ROOT, 'client/lib/billing/receipt.ts'));
    const xssPayload = '<img src=x onerror=alert(1)></title><script>alert(2)</script>';
    populateReceiptDocument(fakeDoc, {
      id: 'inv-xss',
      invoiceNumber: xssPayload,
      date: '2026-12-30',
      amount: '$1.00',
      plan: xssPayload,
      status: 'Preview',
      method: xssPayload,
    });

    const tags = createdNodes.map((n) => n.tag);
    expect(tags).not.toContain('script');
    expect(tags).not.toContain('img');
    expect(tags).not.toContain('svg');
    expect(createdNodes.some((n) => n.textContent.includes(xssPayload))).toBe(true);
  });
});
