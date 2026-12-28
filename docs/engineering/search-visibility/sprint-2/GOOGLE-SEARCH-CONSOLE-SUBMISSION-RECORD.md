# Google Search Console Submission Record

- **Status**: **Pending deploy + operator action** (changes are local and not yet deployed).
- **Post-Deploy Operator Steps**:
  1. Confirm `https://cambium-research.vercel.app/` property is active in GSC.
  2. Resubmit `https://cambium-research.vercel.app/sitemap.xml` (expect `2` discovered URLs: `/` and `/about`).
  3. Run **URL Inspection → Test Live URL** on `/` and `/about`; confirm *URL is available to Google*, rendering succeeds with zero blocked `/_next/` resources, and canonical matches user-declared canonical.
  4. Click **Request Indexing** once for `/` and once for `/about`.
  5. Record actual GSC statuses and dates here after Google recrawls.
