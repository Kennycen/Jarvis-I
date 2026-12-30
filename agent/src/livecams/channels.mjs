// @ts-check
// Who runs live cameras on YouTube. Their streams get new addresses all the time, so desk.mjs asks what each has live now
// (youtube.mjs) when a place isn't in the list. Only people who run the cameras themselves, no channels that copy others.

/** @typedef {{ channel: string, name: string, country?: string, place?: string }} Operator  country, place: where all of its cameras are */

/** @type {Operator[]} */
export const OPERATORS = [
  { channel: 'UC6qrG3W8SMK0jior2olka3g', name: 'EarthCam' },
  { channel: 'UC2WMV4vCYurHdHPd9pCqYSg', name: 'SkylineWebcams' },
  { channel: 'UCG8-xn6zUbEqmqlnsvrD33Q', name: 'PTZtv', country: 'United States' },
  { channel: 'UC6RbL0ZAyA_rc__Acbqh2mw', name: 'BLC Streams', country: 'United States' },
  { channel: 'UCOIkT9bq-1N2BvrsBjhNlag', name: 'Virtual Railfan', country: 'United States' },
  { channel: 'UCVPMAdvP_2BvrBr3JnB1gPw', name: 'Brooklyn Waterfront Cams', country: 'United States', place: 'Brooklyn, New York' },
  { channel: 'UColBcWm6ybTbQnNuQS8JaKg', name: 'Webcams de México', country: 'Mexico' },
  { channel: 'UC37R9R29MAwvrOBafYoBtow', name: 'ConexãoDCTV', country: 'Brazil' },
  { channel: 'UC39iVqUHfqp2_TS_NTnruag', name: 'Webcam Italia', country: 'Italy' },
  { channel: 'UCMpn1qLudF-zb4M4bqxLIbw', name: 'I Love You Venice', country: 'Italy', place: 'Venice' },
  { channel: 'UCH6yrzWLfdQUyA5wwYSVjHA', name: 'Mallorca Webcam', country: 'Spain', place: 'Mallorca' },
  { channel: 'UCNj9RYj1GJLP9WvtEiYHHEw', name: 'Benidorm Skyline', country: 'Spain', place: 'Benidorm' },
  { channel: 'UCjgiKi29C--6aW3pgn0l5JA', name: 'Paris TV', country: 'France', place: 'Paris' },
  { channel: 'UCfkbmwi67lrETUqnOmf-Hqw', name: 'Vision-Environnement', country: 'France' },
  { channel: 'UCN3Qc70Zz7DADShUTPD6xiw', name: 'Trinum', country: 'France' },
  { channel: 'UChI_8BTUHgCBT4nI0Yqo6fA', name: 'Rotterdam Make It Happen', country: 'Netherlands', place: 'Rotterdam' },
  { channel: 'UCzLB2h38nyHSIaALzwtPvfg', name: 'livespotting', country: 'Germany' },
  { channel: 'UCh2MI-QmqjA40IYO4oCXdUw', name: 'WebCamera.pl', country: 'Poland' },
  { channel: 'UC_cmEauzsnJ4trDXLiIug1Q', name: 'Streets of Thailand', country: 'Thailand' },
  { channel: 'UCJLjpq7pTJRbP3vtx0LxB9Q', name: 'Taipei Travel', country: 'Taiwan', place: 'Taipei' },
  { channel: 'UCjc3XanPPTV1Ar1ec6ElXTg', name: 'Bali Weather', country: 'Indonesia', place: 'Bali' },
];
