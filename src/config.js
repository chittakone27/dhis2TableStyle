// config.js
// The DHIS2 instance to read data from, e.g. "https://hfml.health.gov.la/hfml".
const baseUrl = (import.meta.env.VITE_BASE_URL || "").replace(/\/+$/, "");

// Code of a DHIS2 Route on the instance the dashboard is installed on, pointing
// at VITE_BASE_URL's API. When set, production builds call the Route on their
// own instance (same-origin, so no CORS) with the viewer's session, and the
// Route adds the stored credentials server-side.
const route = import.meta.env.VITE_API_ROUTE;
const useRoute = !import.meta.env.DEV && !!route;

// Credentials come from .env (VITE_USERNAME / VITE_PASSWORD). They are left
// out of Route builds; otherwise they are embedded in the built report, so use
// a dedicated read-only account, never a personal one.
const username = useRoute ? undefined : import.meta.env.VITE_USERNAME;
const password = useRoute ? undefined : import.meta.env.VITE_PASSWORD;

export const API_AUTH = username ? { username, password } : undefined;

// In production, find the DHIS2 context path from where the page is served,
// so the same build works wherever DHIS2 hosts it:
//   /hfml/api/apps/<app>/index.html      (installed app / dashboard widget)
//   /hfml/api/reports/<id>/data.html     (standard HTML report)
//   /hfml/dhis-web-reports/...           (Reports app)
// all give "/hfml". Falls back to VITE_BASE_URL if the path is unrecognised.
const detectServerRoot = () => {
  const m = window.location.pathname.match(/^(.*?)\/(?:api|dhis-web-[^/]+)\//);
  return m ? m[1] : baseUrl;
};

// In dev, vite.config.js proxies this path through to VITE_BASE_URL, so the
// relative path keeps requests same-origin and avoids CORS.
const serverRoot = import.meta.env.DEV
  ? new URL(baseUrl).pathname.replace(/\/+$/, "")
  : detectServerRoot();

export const API_URL = useRoute
  ? `${serverRoot}/api/routes/${route}/run`
  : `${serverRoot}/api`;
