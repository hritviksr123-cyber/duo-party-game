// Supabase Edge Function: evaluate-round
// Deploy with: supabase functions deploy evaluate-round
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  try {
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    );
    const { questionPrompt, category, answers } = await req.json();
    if (!questionPrompt || !Array.isArray(answers)) {
      return new Response(JSON.stringify({ error: 'Invalid payload' }), { status: 400, headers: corsHeaders });
    }

    const { data: scoring } = await supabase.from('scoring_settings').select('*').eq('id', 'default').single();
    const geminiKey = Deno.env.get('GEMINI_API_KEY');
    if (!geminiKey) {
      return new Response(JSON.stringify({ error: 'GEMINI_API_KEY not configured on Edge Function' }), { status: 500, headers: corsHeaders });
    }

    const systemPrompt = `You evaluate trivia answers for rarity (0-100, where 0 is most obvious/common and 100 is ultra-niche/obscure but valid). Question: "${questionPrompt}" (Category: ${category || 'General'}). Return strict JSON array matching each input: [{ "raw": string, "valid": boolean, "normalized_answer": string, "equivalence_group": string, "rarity_score": number, "explanation": string }]`;

    const aiRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${geminiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: `${systemPrompt}\n\nAnswers:\n${JSON.stringify(answers)}` }] }],
          generationConfig: { responseMimeType: 'application/json' },
        }),
      }
    );

    const json = await aiRes.json();
    const text = json?.candidates?.[0]?.content?.parts?.[0]?.text ?? '[]';
    const parsed = JSON.parse(text);

    return new Response(JSON.stringify({ evaluations: parsed, scoring }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: String(err) }), { status: 500, headers: corsHeaders });
  }
});
