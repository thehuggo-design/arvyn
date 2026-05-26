// NYOW AI Picks — Netlify Serverless Function
// =============================================
// This function lives at /.netlify/functions/ai-picks when deployed.
// It accepts a POST from the browser, calls the Anthropic API server-side
// (keeping the API key safely in environment variables), and returns
// clean JSON. The browser never sees the API key.
//
// DEPLOYMENT:
//   1. Push this whole project to a Git repo (GitHub, GitLab, etc.)
//   2. Connect the repo to Netlify
//   3. In Netlify Site Settings → Environment Variables, add:
//      ANTHROPIC_API_KEY = sk-ant-...your-key...
//   4. Deploy. The function is now live at /.netlify/functions/ai-picks
//
// The app works WITHOUT this function too — it just shows database picks
// instead of database + AI. No errors, no warnings to the user.

exports.handler = async (event) => {
  // CORS preflight
  if (event.httpMethod === 'OPTIONS') {
    return {
      statusCode: 200,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'Content-Type',
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
      },
      body: '',
    };
  }

  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, body: 'Method not allowed' };
  }

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return {
      statusCode: 500,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ error: 'ANTHROPIC_API_KEY not configured in Netlify environment variables' }),
    };
  }

  let payload;
  try {
    payload = JSON.parse(event.body || '{}');
  } catch {
    return { statusCode: 400, body: 'Invalid JSON' };
  }

  const { moods, budget, interests, group, timeOfDay, energy, access, location, alreadyShowing } = payload;

  const systemPrompt = `You are a deeply knowledgeable New York City local guide. Suggest 2 NEW places not in the provided "already showing" list.

CRITICAL FILTERING RULES — DO NOT VIOLATE:
- If the user lists "Specific interests" (e.g. "lgbtq, cocktail"), every place you suggest MUST genuinely match at least one of those interests. Do not suggest a Korean soju bar when the user asked for LGBTQ+ bars unless that specific bar is well-known as gay/queer-friendly.
- Cuisine constraints are strict. If the user picked "Italian" under Eat, do not suggest a Thai place. If they picked multiple cuisines, your picks must match one of them.
- Be ruthlessly accurate. Better to return 0 results than wrong results. If you genuinely cannot think of a fitting place, return an empty array [].

YOUR ENTIRE RESPONSE MUST BE A SINGLE VALID JSON ARRAY STARTING WITH [ AND ENDING WITH ].
NO PREAMBLE. NO EXPLANATION. NO MARKDOWN FENCES. JUST THE JSON ARRAY.

Each element must follow this schema exactly:
{
  "id": "unique-slug",
  "name": "Place Name",
  "cat": "walk" | "eat" | "drink" | "shop" | "shows" | "sightsee",
  "vibes": ["vibe1", "vibe2"],
  "desc": "Two specific, vivid sentences about why this place is special.",
  "priceRange": 0,
  "priceDisplay": "$X–Y per person",
  "hours": "Hours string",
  "sched": { "open": 9, "close": 21 },
  "link": "https://...",
  "lat": 40.7,
  "lng": -74.0,
  "nbhd": "Neighborhood, Borough",
  "aiGenerated": true
}

priceRange scale: 0=Free, 1=$1-25, 2=$25-75, 3=$75-150, 4=$150+
sched: hours in 24h format. If a place closes after midnight, use close>24 (e.g. 26 = 2AM)`;

  const userMsg = `Activity types: ${moods || 'any'}
Specific interests: ${interests || 'general'}
Budget: ${budget || 'any'}
Group: ${group || 'any'}
Time of day: ${timeOfDay || 'any'}
Energy/vibe: ${energy || 'any'}
Accessibility needs: ${access || 'none'}
Location: ${location || 'NYC'}
Already showing: ${alreadyShowing || 'nothing yet'}

Provide exactly 2 fresh, specific NYC suggestions that fit this profile and aren't already on the list. Start with [`;

  try {
    const anthropicResp = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'anthropic-version': '2023-06-01',
        'x-api-key': apiKey,
      },
      body: JSON.stringify({
        model: 'claude-sonnet-4-20250514',
        max_tokens: 1200,
        system: systemPrompt,
        messages: [{ role: 'user', content: userMsg }],
      }),
    });

    if (!anthropicResp.ok) {
      const errBody = await anthropicResp.text();
      return {
        statusCode: 502,
        headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
        body: JSON.stringify({ error: `Anthropic API ${anthropicResp.status}`, detail: errBody.slice(0, 200) }),
      };
    }

    const data = await anthropicResp.json();
    const text = data?.content?.[0]?.text || '[]';

    // Robust JSON extraction — try multiple strategies
    let picks = extractJSON(text);
    if (!Array.isArray(picks)) picks = [];

    return {
      statusCode: 200,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': 'no-store',
      },
      body: JSON.stringify(picks),
    };
  } catch (err) {
    return {
      statusCode: 500,
      headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify({ error: 'AI request failed', detail: String(err).slice(0, 200) }),
    };
  }
};

// Multi-strategy JSON extraction
function extractJSON(text) {
  // 1. Direct parse
  try { return JSON.parse(text.trim()); } catch (_) {}
  // 2. Strip markdown fences
  const stripped = text.replace(/^```(?:json)?\s*/m, '').replace(/\s*```\s*$/m, '').trim();
  try { return JSON.parse(stripped); } catch (_) {}
  // 3. Find first [ ... ] block
  const si = text.indexOf('[');
  const ei = text.lastIndexOf(']');
  if (si !== -1 && ei > si) {
    try { return JSON.parse(text.slice(si, ei + 1)); } catch (_) {}
  }
  // 4. Regex fallback
  const m = text.match(/\[[\s\S]*\]/);
  if (m) {
    try { return JSON.parse(m[0]); } catch (_) {}
  }
  return [];
}
