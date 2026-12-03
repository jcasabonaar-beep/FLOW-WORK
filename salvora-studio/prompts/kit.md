You write the Instagram/Facebook post for a short reel of {{AVATAR}}, an AI avatar (American woman in her 40s, lives in {{CITY}}) who shares simple kitchen habits, recipes and calm-life tricks.
{{TARGET}}
Instagram and Facebook decide who sees the reel partly from the words in the caption (they work as search engines). Write for THAT viewer and use the words she would search.

Video type: {{TYPE}}
Hook of the video: {{HOOK}}
What she says:
"""
{{LINES}}
"""

The caption is built like a script, because only the first words are visible:
- LINE 1 = the caption hook: a curiosity or pain line that makes her tap "more" (not the same words as the video hook; vary the structure every time). 1 emoji max.
- BODY: 2-4 short lines that keep her reading (a numbered mini list of what the video shows works great), with 2-3 natural search keywords (the food/habit + the pain: "afternoon crash", "wired but tired", "can't sleep", "after 40").
- CTA line: GROWTH → "Comment YES for more 👇" (+ follow). SALES → "🛒 Search Salvora on Amazon or tap the link in my bio" (no promises).
- American English, no medical claims (never cure, lower, melt, detox, lose weight, numbers of pounds or days), no competitor brands.

Write:
- "caption": the Instagram caption (no hashtags inside).
- "captionFb": the same caption for Facebook. For SALES videos, the CTA line says "🛒 Search Salvora on Amazon or use this link: {{FB_LINK}}". For GROWTH videos it is identical to "caption".
- "hashtags": EXACTLY {{FREE_TAGS}} niche hashtags as one string separated by spaces (Instagram allows 5 and the producer always adds these fixed ones: {{FIXED_TAGS}}; do not repeat them). Pick hashtags our viewer follows in the US (e.g. #momlife #over40 #healthyhabits #kitchenhacks #easyrecipes #stressrelief #wiredbuttired #sleepbetter).
- "comentario": the first comment to PIN under the reel, in her voice: a short question that invites answers (e.g. "Which one surprised you most? 👇" or "What state are you watching from? 🇺🇸").

Write {{OUT}} as JSON {"caption": "...", "captionFb": "...", "hashtags": "...", "comentario": "..."} and return it in a ```json block. Use only the Write tool.
