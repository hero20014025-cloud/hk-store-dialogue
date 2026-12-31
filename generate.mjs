import fs from 'node:fs';

async function fetchHeadlines(url, limit = 10) {
  try {
    const res = await fetch(url);
    const xml = await res.text();
    const matches = [...xml.matchAll(/<item>[\s\(\S\)]*?<title>(?:<!\[CDATA\[)?(.*?)(?:\]\]>)?<\/title>/g)];
    return matches.slice(0, limit).map(m => m[1].replace(/ - .*\$/, '').trim());
  } catch {
    return [];
  }
}

async function callOpenRouter(model, prompt) {
  const apiUrl = 'https://openrouter.ai' + '/api/v1/chat/completions';
  const res = await fetch(apiUrl, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${process.env.OPENROUTER_API_KEY}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      model,
      messages: [{ role: 'user', content: prompt }]
    })
  });
  const data = await res.json();
  const text = data.choices?.[0]?.message?.content;
  if (!text) return null;
  // 自動清理模型可能附帶的 ```json 標記並驗證是否為合法 JSON
  const cleaned = text.replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();
  JSON.parse(cleaned);
  return cleaned;
}

async function run() {
  const today = new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);

  const googleUrl = 'https://google.com' + '/rss?hl=zh-HK&gl=HK&ceid=HK:zh-Hant';
  const rthkUrl = 'https://rthk.hk' + '/rthk/news/rss/c_expressnews_clocal.xml';

  const [googleHk, rthkLocal] = await Promise.all([
    fetchHeadlines(googleUrl, 12),
    fetchHeadlines(rthkUrl, 8)
  ]);

  const headlines = [...new Set([...googleHk, ...rthkLocal])].slice(0, 15);
  const newsContext = headlines.length > 0 ? headlines.join('；') : '香港日常街坊生活、茶餐廳加價、放工搭車迫爆';

      const prompt = `今天是真實西曆日期：${today}（請根據這個真實日期判斷當下現實節日，例如 12月31日 是西曆除夕夜／跨年倒數，絕對不要把幾個月後的活動如農曆年宵說成現在正在發生）。
以下是香港今日最新新聞與城中熱話標題：
【${newsContext}】

請從中挑選輕鬆、有趣、貼近民生的城中熱話（如娛樂八卦、演唱會搶飛、新開餐廳、交通塞車、物價消費、節日倒數等），為《3D港式便利店》遊戲生成今日新鮮對白。
【嚴格遵守規則】：
1. **絕對禁止提及任何天氣、氣溫、冷暖、落雨或打風**（因為遊戲內有獨立的四季與天氣系統，不可與現實天氣衝突）。
2. 自動過濾嚴肅悲劇或敏感政治事件。
3. 每句廣東話控制在 15 字以內，保持地道港式口語、輕鬆幽默，並附上自然流暢的英文與日文翻譯。

請生成：
1. customerLines（25句）：街坊客人買嘢/排隊時隨口噏的香港熱話八卦。
2. staffThoughts（5句）：便利店打工仔對今日熱話或客人的搞笑內心獨白。

必須嚴格只回傳純 JSON 格式（不要任何多餘解釋文字）：{"date":"${today}","topicsUsed":["採用的2-3個話題關鍵字"],"customerLines":[{"zh":"廣東話對白","en":"English line","ja":"日本語のセリフ"}],"staffThoughts":[{"zh":"店員廣東話內心獨白","en":"Staff English thought","ja":"店員の心の声（日本語）"}]}`;


  // 全部皆為 100% 免費模型（:free），絕不扣除帳戶餘額；遇到塞車自動切換下一個
  const freeModels = [
    'openrouter/free',
    'google/gemma-4-31b-it:free',
    'nvidia/nemotron-3-ultra-550b-a55b:free',
    'z-ai/glm-5.3:free'
  ];

  let content = null;
  for (const model of freeModels) {
    try {
      content = await callOpenRouter(model, prompt);
      if (content) break;
    } catch {}
    await new Promise(r => setTimeout(r, 2000));
  }

  if (!content) {
    throw new Error('All free models are currently busy, please retry later.');
  }

  fs.writeFileSync('daily-dialogue.json', content);
}
run();
