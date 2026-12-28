# Remaining SEO Issues & Roadmap

1. **Deploy & Live Verification**: Pending user approval to commit/push these local changes, then re-probe live Vercel headers/XML/JSON-LD and execute the GSC operator procedure.
2. **Homepage Payload (`542 KB` HTML)**: Gradually move static editorial sections of `HomePageClient.tsx` into Server Components to trim initial HTML/JS.
3. **Custom Domain Migration (Optional)**: When a custom domain is purchased, update `NEXT_PUBLIC_SITE_URL`, configure permanent 308 redirect from `cambium-research.vercel.app`, and add/verify the new GSC property.
4. **P2 Expansion (Conditional)**: Consider indexing `/contact`, `/privacy`, `/terms`, `/disclaimer` only after legal counsel review completes.
5. **Investigate `/robots.txt` Latency**: Watch Vercel edge logs and GSC crawl stats after first live probe timeout (`20s`).
