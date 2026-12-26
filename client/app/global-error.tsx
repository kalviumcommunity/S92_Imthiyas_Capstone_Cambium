"use client";

import React, { useEffect } from "react";
import Link from "next/link";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[Cambium GlobalError]", {
      name: error?.name || "Error",
      digest: error?.digest,
    });
  }, [error]);

  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>System Interruption // Cambium Research Operating System</title>
        <style dangerouslySetInnerHTML={{ __html: `
          * { box-sizing: border-box; margin: 0; padding: 0; }
          body {
            background-color: #FAF7F0;
            color: #202920;
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
            min-height: 100vh;
            display: flex;
            align-items: center;
            justify-content: center;
            padding: 24px;
            -webkit-font-smoothing: antialiased;
          }
          .container {
            max-width: 580px;
            width: 100%;
            background: #FFFFFF;
            border: 1px solid #E4DCCB;
            border-radius: 24px;
            padding: 40px;
            text-align: center;
            box-shadow: 0 10px 40px -10px rgba(32, 41, 32, 0.08);
          }
          .badge {
            display: inline-flex;
            align-items: center;
            gap: 8px;
            padding: 6px 14px;
            background: #DCE6D7;
            border: 1px solid rgba(62, 98, 72, 0.25);
            border-radius: 9999px;
            font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
            font-size: 11px;
            font-weight: 600;
            letter-spacing: 0.08em;
            text-transform: uppercase;
            color: #3E6248;
            margin-bottom: 20px;
          }
          .badge-dot {
            width: 8px;
            height: 8px;
            border-radius: 50%;
            background: #3E6248;
          }
          h1 {
            font-size: 26px;
            font-weight: 600;
            letter-spacing: -0.02em;
            color: #202920;
            margin-bottom: 12px;
            line-height: 1.25;
          }
          p {
            font-size: 14px;
            color: #62685E;
            line-height: 1.6;
            margin-bottom: 28px;
          }
          .btn-group {
            display: flex;
            flex-direction: row;
            gap: 12px;
            justify-content: center;
            flex-wrap: wrap;
          }
          .btn-primary {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            background: #3E6248;
            color: #FAF7F0;
            font-size: 12px;
            font-weight: 600;
            text-transform: uppercase;
            letter-spacing: 0.06em;
            padding: 12px 24px;
            border-radius: 9999px;
            border: none;
            cursor: pointer;
            text-decoration: none;
            transition: background 150ms ease;
          }
          .btn-primary:hover {
            background: #293E30;
          }
          .btn-secondary {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            background: #FAF7F0;
            color: #202920;
            font-size: 12px;
            font-weight: 600;
            text-transform: uppercase;
            letter-spacing: 0.06em;
            padding: 12px 24px;
            border-radius: 9999px;
            border: 1px solid #E4DCCB;
            cursor: pointer;
            text-decoration: none;
            transition: all 150ms ease;
          }
          .btn-secondary:hover {
            background: #F2EBDD;
          }
          .footer-note {
            margin-top: 28px;
            font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
            font-size: 10px;
            color: #62685E;
            border-top: 1px solid #E4DCCB;
            padding-top: 16px;
          }
          @media (prefers-color-scheme: dark) {
            body { background-color: #0E140F; color: #EDEAE2; }
            .container { background: #131C15; border-color: #233327; }
            .badge { background: #18231B; border-color: rgba(74, 222, 128, 0.3); color: #4ADE80; }
            .badge-dot { background: #4ADE80; }
            h1 { color: #EDEAE2; }
            p { color: #A3B899; }
            .btn-primary { background: #4ADE80; color: #0E140F; }
            .btn-primary:hover { background: #22C55E; }
            .btn-secondary { background: #18231B; color: #EDEAE2; border-color: #233327; }
            .btn-secondary:hover { background: #1F2E23; }
            .footer-note { border-top-color: #233327; color: #7E8B7B; }
          }
        `}} />
      </head>
      <body>
        <main id="main-content" tabIndex={-1} className="container">
          <div className="badge">
            <span className="badge-dot" />
            <span>Root Exception Guard Active</span>
          </div>
          <h1>System Interruption Recovered</h1>
          <p>
            Cambium caught an unexpected runtime fault during page orchestration.
            Your academic notes, active citations, and session ledger remain safe.
            {error?.digest ? ` Reference Digest: ${error.digest}` : ""}
          </p>
          <div className="btn-group">
            <button className="btn-primary" onClick={() => reset()}>
              Reload System Node
            </button>
            <Link className="btn-secondary" href="/dashboard">
              Return to Dashboard
            </Link>
            <Link className="btn-secondary" href="/">
              Landing Page
            </Link>
          </div>
          <div className="footer-note">
            CAMBIUM RESEARCH // ZERO-DATA-LOSS TELEMETRY // FAULT: RECOVERED
          </div>
        </main>
      </body>
    </html>
  );
}
