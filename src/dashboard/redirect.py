"""
src/dashboard/redirect.py
~~~~~~~~~~~~~~~~~~~~~~~~~
Handles seamless redirection from the legacy Streamlit deployment
(https://vulninvestigator.streamlit.app) to the official GitHub Pages
production application (https://daipayanghosal.github.io/VulnInvestigator/).
"""

from __future__ import annotations

import streamlit as st
import streamlit.components.v1 as components

TARGET_URL = "https://daipayanghosal.github.io/VulnInvestigator/"


def execute_redirect(subpath: str = "") -> None:
    """Render client-side auto-redirect to the GitHub Pages production deployment."""
    full_target = f"{TARGET_URL.rstrip('/')}/{subpath.lstrip('/')}" if subpath else TARGET_URL

    try:
        st.set_page_config(
            page_title="VulnInvestigator — Moving to New Platform",
            page_icon="https://daipayanghosal.github.io/VulnInvestigator/favicon.svg",
            layout="centered",
        )
    except Exception:
        pass

    # 1. Immediate JavaScript redirect breaking out of Streamlit iframe
    components.html(
        f"""
        <!DOCTYPE html>
        <html>
        <head>
          <meta http-equiv="refresh" content="0; url={full_target}">
          <script>
            (function() {{
              try {{
                if (window.top && window.top !== window) {{
                  window.top.location.href = "{full_target}";
                }} else {{
                  window.location.href = "{full_target}";
                }}
              }} catch (e) {{
                window.location.href = "{full_target}";
              }}
            }})();
          </script>
        </head>
        <body></body>
        </html>
        """,
        height=0,
        width=0,
    )

    # 2. Fallback card styled with DAIPAYAN v1.0 tokens
    st.markdown(
        f"""
        <style>
          #MainMenu, header, footer {{ visibility: hidden; }}
          .block-container {{ padding-top: 3rem; }}
          .dpy-redirect-card {{
            font-family: "IBM Plex Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
            text-align: center;
            padding: 40px 28px;
            max-width: 520px;
            margin: 0 auto;
            background: #123522;
            color: #F2F0E6;
            border-radius: 10px;
            border: 1px solid #355442;
            box-shadow: 0 12px 32px rgba(0, 0, 0, 0.28);
          }}
          .dpy-redirect-card h2 {{
            font-family: "Manrope", "IBM Plex Sans", sans-serif;
            color: #F2F0E6;
            font-weight: 700;
            font-size: 22px;
            margin: 0 0 10px 0;
            letter-spacing: -0.025em;
          }}
          .dpy-redirect-card p {{
            color: #B7C4B9;
            font-size: 14px;
            margin: 0 0 24px 0;
            line-height: 1.55;
          }}
          .dpy-redirect-btn {{
            display: inline-block;
            background-color: #00A83B;
            color: #04170B !important;
            padding: 11px 26px;
            border-radius: 6px;
            text-decoration: none;
            font-weight: 600;
            font-size: 14px;
          }}
          .dpy-redirect-link {{
            color: #75E69A !important;
            text-decoration: underline;
          }}
          @media (prefers-color-scheme: light) {{
            .dpy-redirect-card {{
              background: #FFFFFF;
              color: #17221A;
              border-color: #C6D0C5;
              box-shadow: 0 8px 24px rgba(23, 34, 26, 0.08);
            }}
            .dpy-redirect-card h2 {{ color: #17221A; }}
            .dpy-redirect-card p {{ color: #536257; }}
            .dpy-redirect-btn {{
              background-color: #087C32;
              color: #FFFFFF !important;
            }}
            .dpy-redirect-link {{ color: #075E29 !important; }}
          }}
        </style>
        <div class="dpy-redirect-card">
          <div style="width: 52px; height: 52px; border-radius: 6px; background: #071B10; border: 1px solid #355442; margin: 0 auto 20px auto; display: flex; align-items: center; justify-content: center;">
            <svg width="28" height="28" viewBox="0 0 32 32" fill="none" aria-hidden="true">
              <circle cx="16" cy="16" r="7.5" stroke="#00A83B" stroke-width="2"/>
              <path d="M16 5V10.5M16 21.5V27M5 16H10.5M21.5 16H27" stroke="#00A83B" stroke-width="2" stroke-linecap="square"/>
              <rect x="14.25" y="14.25" width="3.5" height="3.5" fill="#F2F0E6"/>
            </svg>
          </div>
          <h2>VulnInvestigator Has Moved</h2>
          <p>
            VulnInvestigator now runs as a static React application on GitHub Pages with interactive CRITIC scoring, attack-path mapping, and client-side Gemini investigation reports.
          </p>
          <a href="{full_target}" target="_top" class="dpy-redirect-btn">
            Open Application &rarr;
          </a>
          <p style="font-size: 12px; margin-top: 20px; margin-bottom: 0; font-family: 'IBM Plex Mono', monospace;">
            Redirecting to <a href="{full_target}" target="_top" class="dpy-redirect-link">daipayanghosal.github.io/VulnInvestigator</a>
          </p>
        </div>
        """,
        unsafe_allow_html=True,
    )
