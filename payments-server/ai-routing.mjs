// Automatic routing defaults to text unless the user explicitly requests artwork.
export function aiRoute(mode,prompt){
 if(mode==='text'||mode==='image')return mode;
 const s=String(prompt||'').trim().toLowerCase();
 if(/^(?:please\s+)?(?:how\b|why\b|what\b|can you explain\b|explain\b|tell me\b|write\b|summari[sz]e\b|describe\b|translate\b|analy[sz]e\b|review\b|give me (?:a |an )?(?:prompt|description|summary|instructions|code)\b)/.test(s))return 'text';
 if(/\b(?:prompt|code|instructions|steps|tutorial|summary|description)\s+(?:for|to|about|on)\s+(?:creating|generating|drawing|create|generate|draw)\b/.test(s))return 'text';
 if(/\b(?:do not|don't|never|without)\s+(?:create|generate|draw|make)\b/.test(s))return 'text';
 if(/^(?:please\s+)?(?:image|picture|illustration|artwork|photo)\s+of\b/.test(s))return 'image';
 if(/^(?:(?:please|now|then)\s+)*(?:(?:can|could|would|will) you\s+)?(?:please\s+)?(?:draw|illustrate|paint|render|sketch)\b/.test(s)&&!/^.*\b(?:conclusion|attention|comparison|diagram in (?:code|text)|a blank|from memory)\b/.test(s))return 'image';
 if(/\b(?:create|generate|make|produce|design|show|give)\s+(?:me\s+|us\s+)?(?:a\s+|an\s+|the\s+|another\s+|some\s+|new\s+)?(?:[\w-]+\s+){0,3}(?:image|picture|illustration|artwork|photograph|photo|poster|wallpaper|logo)\b/.test(s)&&!(/\b(?:summary|report|essay|story|list|prompt|code|instructions|description|analysis)\b/.test(s.split(/\b(?:image|picture|illustration|artwork|photograph|photo|poster|wallpaper|logo)\b/)[0])))return 'image';
 return 'text';
}
