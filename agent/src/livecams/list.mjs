// @ts-check
// Live cameras Jarvis knows: each was played in the app's own web engine and seen to be live on 29 December 2026.
// Only cameras their owners put on YouTube for everyone, and let other apps show. Never add one that isn't meant to be
// public, such as a private camera somebody left open.
// They go off and get new addresses. Nothing breaks then: the window skips a dead one, `channel` lets find.mjs look up its
// new address, and a search finds others. To check them all again: node agent/bench/livecams.mjs

/** @typedef {'city' | 'beach' | 'nature' | 'animals' | 'space'} Kind
 *  @typedef {{ id: string, name: string, place: string, country: string, kind: Kind | '', tz?: string, channel?: string, night?: boolean, found?: boolean }} Cam
 *  id: its video on YouTube. place, country: in English, '' when it has none. tz: for the time there. channel: whose it is, when their feed
 *  lists their streams. night: best in the dark. found: from a search, so the name is only what its owner wrote. */
export const KINDS = /** @type {const} */ (['city', 'beach', 'nature', 'animals', 'space']);

/** @type {Cam[]} */
export const CAMS = [
  { id: 'dfVK7ld38Ys', name: 'Shibuya Crossing', place: 'Tokyo', country: 'Japan', kind: 'city', tz: 'Asia/Tokyo' },
  { id: '6OgYfTMOmhY', name: 'Dotonbori', place: 'Osaka', country: 'Japan', kind: 'city', tz: 'Asia/Tokyo' },
  { id: '1cnReFAU04k', name: 'Mount Fuji from Lake Kawaguchi', place: 'Fujikawaguchiko', country: 'Japan', kind: 'nature', tz: 'Asia/Tokyo' },
  { id: 'tDw-LV_EKJM', name: 'Mount Fuji', place: 'Fujinomiya', country: 'Japan', kind: 'nature', tz: 'Asia/Tokyo' },
  { id: '_6nLps25Kws', name: 'Mount Fuji from Fujiyama Tower', place: 'Fujiyoshida', country: 'Japan', kind: 'nature', tz: 'Asia/Tokyo' },
  { id: '5gVrWGRZo9s', name: 'Han River', place: 'Seoul', country: 'South Korea', kind: 'city', tz: 'Asia/Seoul' },
  { id: 'z_fY1pj1VBw', name: 'Skyline from Elephant Mountain', place: 'Taipei', country: 'Taiwan', kind: 'city', tz: 'Asia/Taipei', channel: 'UCJLjpq7pTJRbP3vtx0LxB9Q' },
  { id: 'Ndo_8RuefH4', name: 'Dadaocheng Wharf', place: 'Taipei', country: 'Taiwan', kind: 'city', tz: 'Asia/Taipei', channel: 'UCJLjpq7pTJRbP3vtx0LxB9Q' },
  { id: '3N3ZwIB_X4Y', name: 'Crystal Bay, Lamai', place: 'Koh Samui', country: 'Thailand', kind: 'beach', tz: 'Asia/Bangkok' },
  { id: 'foCW5DciEEA', name: 'Beach club on Lamai Beach', place: 'Koh Samui', country: 'Thailand', kind: 'beach', tz: 'Asia/Bangkok', channel: 'UC_cmEauzsnJ4trDXLiIug1Q' },
  { id: 'VoKDW0yS8WY', name: 'Sydney Harbour', place: 'Sydney', country: 'Australia', kind: 'city', tz: 'Australia/Sydney' },
  { id: 'IsJTAdC3-Jw', name: 'The Kaaba', place: 'Mecca', country: 'Saudi Arabia', kind: 'city', tz: 'Asia/Riyadh' },
  { id: 'nviU2HYj-Jc', name: 'Rialto Bridge', place: 'Venice', country: 'Italy', kind: 'city', tz: 'Europe/Rome', channel: 'UCMpn1qLudF-zb4M4bqxLIbw' },
  { id: 'a1mcaV3Sf9U', name: 'Venice, camera after camera', place: 'Venice', country: 'Italy', kind: 'city', tz: 'Europe/Rome', channel: 'UCMpn1qLudF-zb4M4bqxLIbw' },
  { id: 'P-NlDyi02LM', name: 'London Bridge and the Thames', place: 'London', country: 'United Kingdom', kind: 'city', tz: 'Europe/London' },
  { id: 'yrx0fvj-4QI', name: 'Tenerife airport', place: 'Tenerife', country: 'Spain', kind: 'city', tz: 'Atlantic/Canary' },
  { id: 'CjG8iZY4JK4', name: 'Ski slopes of Saalbach', place: 'Saalbach-Hinterglemm', country: 'Austria', kind: 'nature', tz: 'Europe/Vienna' },
  { id: 'jnOzc1or-oE', name: 'Northern lights sky', place: 'Tromsø', country: 'Norway', kind: 'nature', tz: 'Europe/Oslo', night: true },
  { id: '7DCu5ijvHSE', name: 'Volcano land of Reykjanes', place: 'Grindavík', country: 'Iceland', kind: 'nature', tz: 'Atlantic/Reykjavik' },
  { id: 'fGpm4FL61NQ', name: 'Ski slopes of Poland', place: '', country: 'Poland', kind: 'nature', tz: 'Europe/Warsaw', channel: 'UCh2MI-QmqjA40IYO4oCXdUw' },
  { id: 'ZxCeWQ3Lcig', name: 'Times Square', place: 'New York', country: 'United States', kind: 'city', tz: 'America/New_York' },
  { id: '0IgjqQzibqE', name: 'Venice Beach', place: 'Los Angeles', country: 'United States', kind: 'beach', tz: 'America/Los_Angeles' },
  { id: 'YN_hKunSIg0', name: 'Waikiki Beach', place: 'Honolulu, Hawaii', country: 'United States', kind: 'beach', tz: 'Pacific/Honolulu' },
  { id: 'emSeOA__n6E', name: 'Resort by the harbor', place: 'Key West, Florida', country: 'United States', kind: 'beach', tz: 'America/New_York', channel: 'UC6RbL0ZAyA_rc__Acbqh2mw' },
  { id: 'aq8s2lIbpCQ', name: 'Vancouver Harbour', place: 'Vancouver', country: 'Canada', kind: 'city', tz: 'America/Vancouver' },
  { id: '2IQmpCXbOmM', name: 'Planes over Maho Beach', place: 'Maho', country: 'Sint Maarten', kind: 'beach', tz: 'America/Lower_Princes' },
  { id: 'iSeH45R-8R0', name: 'Maho Beach', place: 'Maho', country: 'Sint Maarten', kind: 'beach', tz: 'America/Lower_Princes' },
  { id: '6nBg1oTuixA', name: 'Skyline and the bay', place: 'Balneário Camboriú', country: 'Brazil', kind: 'beach', tz: 'America/Sao_Paulo', channel: 'UC37R9R29MAwvrOBafYoBtow' },
  { id: 'WkM6SODIRx4', name: 'Embrulho Beach', place: 'Bombinhas', country: 'Brazil', kind: 'beach', tz: 'America/Sao_Paulo' },
  { id: 'ydYDqZQpim8', name: 'Waterhole in the Namib Desert', place: 'Namib Desert', country: 'Namibia', kind: 'animals', tz: 'Africa/Windhoek' },
  { id: 'yuIm1V7Ne7I', name: 'Onguma waterhole', place: 'Etosha', country: 'Namibia', kind: 'animals', tz: 'Africa/Windhoek' },
  { id: '0P_LBKqVbfs', name: 'Tembe Elephant Park', place: 'Tembe', country: 'South Africa', kind: 'animals', tz: 'Africa/Johannesburg' },
  { id: 'qpukdDslCjk', name: 'African wildlife, camera after camera', place: 'Africa', country: '', kind: 'animals' },
  { id: 'mrJ4JF2MovU', name: 'Magellanic penguins', place: 'Chubut, Patagonia', country: 'Argentina', kind: 'animals', tz: 'America/Argentina/Buenos_Aires', channel: 'UCQpqwndsfuLig9BRo88AD_g' },
  { id: 'aT1adgYSfbc', name: 'Bald eagle nest', place: 'Catalina Island, California', country: 'United States', kind: 'animals', tz: 'America/Los_Angeles', channel: 'UC8NnosPOvXnm0O1u5YnLQiw' },
  { id: 'eQ_foBERmzA', name: 'Jellyfish, Monterey Bay Aquarium', place: 'Monterey, California', country: 'United States', kind: 'animals', tz: 'America/Los_Angeles' },
  { id: 'VTD5o_9OyaM', name: 'Singapore Midtown', place: 'Singapore', country: 'Singapore', kind: 'city', tz: 'Asia/Singapore', channel: 'UCRoe77UVQ9FHHCS9IlX2WxQ' },
  { id: 'rQ3VvxadJeo', name: 'Downtown Singapore', place: 'Singapore', country: 'Singapore', kind: 'city', tz: 'Asia/Singapore' },
  { id: 'wVtzYZkjQS8', name: 'Viaduct Harbour', place: 'Auckland', country: 'New Zealand', kind: 'city', tz: 'Pacific/Auckland', channel: 'UCfNoVlW5-BHsoCKTGs_F0WQ' },
  { id: 'LAo1ww3zkkQ', name: 'Western Wall', place: 'Jerusalem', country: 'Israel', kind: 'city', tz: 'Asia/Jerusalem' },
  { id: 'fKgK_p9ruYM', name: 'Istanbul Airport', place: 'Istanbul', country: 'Turkey', kind: 'city', tz: 'Europe/Istanbul' },
  { id: 'jH43yXDmclA', name: 'Hvar harbour', place: 'Hvar', country: 'Croatia', kind: 'beach', tz: 'Europe/Zagreb', channel: 'UCQmlVF-VRx75AflM-9gJytg' },
  { id: 'QIt1FaDMnQc', name: 'Lucerne and the lake', place: 'Lucerne', country: 'Switzerland', kind: 'city', tz: 'Europe/Zurich' },
  { id: 'Z_KLxo6M3uE', name: 'Frankfurter Tor', place: 'Berlin', country: 'Germany', kind: 'city', tz: 'Europe/Berlin' },
  { id: 'OmyDLXvaus4', name: 'The harbour from the Michel church', place: 'Hamburg', country: 'Germany', kind: 'city', tz: 'Europe/Berlin' },
  { id: '6hPWq2IG08M', name: 'West Harbour', place: 'Helsinki', country: 'Finland', kind: 'city', tz: 'Europe/Helsinki' },
  { id: '3nyPER2kzqk', name: 'Temple Bar', place: 'Dublin', country: 'Ireland', kind: 'city', tz: 'Europe/Dublin' },
  { id: 'mNiI7CbnxyQ', name: 'Poole Quay', place: 'Poole', country: 'United Kingdom', kind: 'city', tz: 'Europe/London' },
  { id: 'Exr02XiFh7c', name: 'Levante Beach and the skyline', place: 'Benidorm', country: 'Spain', kind: 'beach', tz: 'Europe/Madrid', channel: 'UCNj9RYj1GJLP9WvtEiYHHEw' },
  { id: 'IEq-ybYkNnA', name: 'Punta Cancún', place: 'Cancún', country: 'Mexico', kind: 'beach', tz: 'America/Cancun' },
  { id: 'vOLCjL4kv-w', name: 'Table Mountain and Bloubergstrand', place: 'Cape Town', country: 'South Africa', kind: 'beach', tz: 'Africa/Johannesburg' },
  { id: 'ItdXaWUVF48', name: "Rosie's Pan waterhole", place: 'Greater Kruger', country: 'South Africa', kind: 'animals', tz: 'Africa/Johannesburg' },
  { id: 'EbdnE0I_Aoo', name: 'Nimali Tarangire waterhole', place: 'Tarangire', country: 'Tanzania', kind: 'animals', tz: 'Africa/Dar_es_Salaam' },
  { id: 'fO9e9jnhYK8', name: 'Earth from the Space Station', place: 'Space', country: '', kind: 'space' },
];
