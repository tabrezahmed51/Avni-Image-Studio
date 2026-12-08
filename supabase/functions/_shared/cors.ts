const ALLOWED_ORIGINS = [
  'https://nxtgenopsind.site',
  'https://www.nxtgenopsind.site',
  'https://avni-image-studio.vercel.app',
  'https://avni-image-studio-git-main-nextgenopsinds-projects.vercel.app',
  'http://localhost:5173',
  'http://localhost:3000',
  'http://localhost:4173',
];

export function getCorsHeaders(origin: string | null) {
  const allowed = origin && ALLOWED_ORIGINS.includes(origin);
  return {
    'Access-Control-Allow-Origin': allowed ? origin : ALLOWED_ORIGINS[0],
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Vary': 'Origin',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Max-Age': '86400',
  };
}

// Legacy export for backward compatibility
export const corsHeaders = getCorsHeaders(null);
