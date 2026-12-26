if (process.env.VERCEL_ENV === 'preview' && process.env.VERCEL_GIT_COMMIT_REF === 'feature/ai-prompt-studio') {
  const token = process.env.VERCEL_OIDC_TOKEN;
  const tags = ['payment method','free tier','payment_method','payment required','billing','credit','free_tier','balance','payment','OIDC','verify','verification','allowed','policy','disabled','denied','restricted','team','model','authentication','unauthorized','api key','subscription','invalid','provider','token','user','expired','terms','access','quota','blocked','card','account','abuse','enabled','forbidden','insufficient','purchased','limit','suspended','region','valid','purchase','identity','activate'];
  if (!token) console.log('Studio check: no OIDC at build');
  else try {
    const response = await fetch('https://ai-gateway.vercel.sh/v1/chat/completions',{
      method:'POST', signal: AbortSignal.timeout(12000),
      headers:{ Authorization:'Bearer '+token,'Content-Type':'application/json' },
      body:JSON.stringify({model:'openai/gpt-4.1-mini',messages:[{role:'user',content:'Reply OK.'}],max_tokens:1})
    });
    const body = response.ok ? '' : (await response.text()).toLowerCase();
    console.log('Studio check:', response.status, tags.filter(k=>body.includes(k.toLowerCase())).join(','));
  } catch { console.log('Studio check: network error'); }
}
