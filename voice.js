// Shared voice picking for the HUD and the Settings page.
// Ranks the phone's English voices: Premium/Enhanced British voices sound most like JARVIS.
(() => {
  'use strict';
  const NOVELTY = /albert|bad news|bahh|bells|boing|bubbles|cellos|good news|jester|organ|superstar|trinoids|whisper|wobble|zarvox|eddy|flo|grandma|grandpa|reed|rocko|sandy|shelley|junior|ralph|kathy|fred/i;
  const canSpeak = 'speechSynthesis' in window;
  const quality = (v) => (/premium/i.test(`${v.voiceURI} ${v.name}`) ? 'Premium' : /enhanced/i.test(`${v.voiceURI} ${v.name}`) ? 'Enhanced' : '');
  function score(v) {
    let s = 0;
    if (/en[-_]GB/i.test(v.lang)) s += 30;
    else if (/^en/i.test(v.lang)) s += 10;
    const q = quality(v);
    if (q === 'Premium') s += 50;
    if (q === 'Enhanced') s += 40;
    if (/jamie|daniel|arthur|malcolm|oliver|james/i.test(v.name)) s += 15;
    if (v.localService === false) s -= 5;
    return s;
  }
  const englishVoices = () => (canSpeak ? speechSynthesis.getVoices() : [])
    .filter((v) => /^en/i.test(v.lang) && !NOVELTY.test(v.name))
    .sort((a, b) => score(b) - score(a) || a.name.localeCompare(b.name));
  const pick = (uri) => { const vs = englishVoices(); return (uri && vs.find((v) => v.voiceURI === uri)) || vs[0] || null; };
  const region = (lang) => (/GB/i.test(lang) ? 'British' : /AU/i.test(lang) ? 'Australian' : /IE/i.test(lang) ? 'Irish' : /ZA/i.test(lang) ? 'South African' : /IN/i.test(lang) ? 'Indian' : /US/i.test(lang) ? 'American' : lang);
  if (canSpeak) speechSynthesis.getVoices();
  window.HUDVoice = { canSpeak, quality, englishVoices, pick, region };
})();
