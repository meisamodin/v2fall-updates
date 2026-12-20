// The hosting providers' IPv4 ranges for the datacenter radar (lib/dclist.js): the app matches its server's address
// against them on the phone and sends only the provider's number. Changes rarely: cached for a day.
import DCL, { DC_AT } from '../../lib/dclist.js';
export function onRequestGet() {
  return new Response(JSON.stringify({ at: DC_AT, ...DCL }), { headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=86400', 'Access-Control-Allow-Origin': '*' } });
}
