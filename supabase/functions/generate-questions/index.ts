// Supabase Edge Function: generate-questions
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  try {
    const authHeader = req.headers.get('Authorization');
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_ANON_KEY') ?? '',
      { global: { headers: { Authorization: authHeader ?? '' } } }
    );
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401, headers: corsHeaders });

    const { category, count = 5, difficulty = 'medium', style = 'creative' } = await req.json();
    const geminiKey = Deno.env.get('GEMINI_API_KEY');
    if (!geminiKey) return new Response(JSON.stringify({ error: 'GEMINI_API_KEY missing' }), { status: 500, headers: corsHeaders });

    const prompt = `Generate ${count} open-ended party trivia prompts for category "${category}", difficulty "${difficulty}", style "${style}". Prompts must have many possible answers ranging from obvious to obscure (e.g. "Name a ..."). Return JSON array: [{ "prompt": string, "hint": string, "tags": string[], "sample_common_answers": string[], "sample_rare_answers": string[] }]`;

    const aiRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${geminiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: 'application/json' },
        }),
      }
    );
    const json = await aiRes.json();
    const parsed = JSON.parse(json?.candidates?.[0]?.content?.parts?.[0]?.text ?? '[]');
    return new Response(JSON.stringify({ questions: parsed }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: String(err) }), { status: 500, headers: corsHeaders });
  }
});
