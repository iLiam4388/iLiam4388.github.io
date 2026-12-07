// Auto mode routes explicit visual requests and short follow-ups, not questions about images.
export function aiRoute(mode,prompt,previousKind='text'){
 if(mode==='text'||mode==='image')return mode;
 const s=String(prompt||'').trim().toLowerCase();
 const lead=s.replace(/^(?:(?:please|now|then|actually|no)[,\s]+)*/,'');
 // Explicit text instructions override prior image output.
 if(/^(?:(?:can|could|would|will) you\s+)?(?:please\s+)?(?:write|explain|describe|summari[sz]e|translate|analy[sz]e|review|answer|tell me|help me|give me (?:the |a )?(?:text|code|prompt|instructions|steps|caption|meaning))\b/.test(lead))return 'text';
 if(/\b(?:instead|only|just)\s+(?:use |give me |write )?(?:text|words|code|a description)\b|\b(?:no|without)\s+(?:an?\s+)?(?:image|picture|photo)\b|\b(?:make|change)\s+(?:it|that|this)\s+(?:into|to)\s+(?:text|code|a story|a description)\b/.test(s))return 'text';
 if(/^(?:can|could|would|will) you\s+(?:please\s+)?(?:create|generate|draw|make)\s+(?:me\s+)?(?:an?\s+)?(?:image|picture|photo|illustration|logo|poster)\b/.test(lead))return 'image';
 if(/^(?:how\b|why\b|what\b|can you explain\b|explain\b|tell me\b|write\b|summari[sz]e\b|describe\b|translate\b|analy[sz]e\b|review\b|give me (?:a |an )?(?:prompt|description|summary|instructions|code)\b)/.test(lead))return 'text';
 if(/\b(?:prompt|code|instructions|steps|tutorial|summary|description)\s+(?:for|to|about|on)\s+(?:creating|generating|drawing|create|generate|draw)\b/.test(s))return 'text';
 if(/\b(?:do not|don't|never|without)\s+(?:create|generate|draw|make)\b/.test(s))return 'text';
 if(/^(?:(?:a|an|the|another|one more)\s+)?(?:image|picture|illustration|artwork|photo|photograph|drawing|portrait|wallpaper)\b(?:\s+of\b|\s+please\b|\s*[.!?]*$)/.test(lead))return 'image';
 if(/^(?:i (?:want|need|would like|meant)|let's (?:make|create))\s+(?:a|an|the|another)\s+(?:image|picture|illustration|photo|portrait|drawing|wallpaper)\b/.test(lead))return 'image';
 if(/^(?:(?:can|could|would|will) you\s+)?(?:please\s+)?(?:draw|illustrate|paint|render|sketch)\b/.test(lead)&&!/\b(?:conclusion|attention|comparison|diagram in (?:code|text)|a blank|from memory)\b/.test(s))return 'image';
 if(/\b(?:create|generate|make|produce|design|show|give)\s+(?:me\s+|us\s+)?(?:a\s+|an\s+|the\s+|another\s+|some\s+|new\s+)?(?:[\w-]+\s+){0,3}(?:image|picture|illustration|artwork|photograph|photo|poster|wallpaper|logo|portrait|drawing)\b/.test(s)&&!(/\b(?:summary|report|essay|story|list|prompt|code|instructions|description|analysis)\b/.test(s.split(/\b(?:image|picture|illustration|artwork|photograph|photo|poster|wallpaper|logo|portrait|drawing)\b/)[0])))return 'image';
 if(previousKind==='image'&&/^(?:another(?: one| version)?|one more|try again|regenerate(?: it)?|(?:make|change) (?:it|her|him|them|that)\s+(?:more |less )?(?:realistic|cartoonish|colorful|brighter|darker|bigger|smaller|red|blue|green|in the style of|wearing|look like)\b.*|change the (?:background|color|lighting|pose|style)\b.*|same (?:thing|image|picture)\b.*)[.!?]*$/.test(lead))return 'image';
 return 'text';
}
export function needsImageContext(prompt,previousKind,hasHistory){
 if(!hasHistory)return false;
 const s=String(prompt||'').trim().toLowerCase();
 return /\b(?:of|with|show|draw|depict|paint|render|make|picture|image|portrait|illustrate)\s+(?:the same (?:one|thing|character)|her|him|them|it|that|this|those|these)\b/.test(s)
 || /\b(?:same (?:character|subject|image|picture)|previous (?:image|character|subject)|that (?:character|person|subject)|as before)\b/.test(s)
 || (previousKind==='image'&&/^(?:(?:please|now|then|actually|no)[,\s]+)*(?:another(?: one| version)?|one more|try again|regenerate|make (?:it|her|him|them|that)\b|change\b)/.test(s));
}
