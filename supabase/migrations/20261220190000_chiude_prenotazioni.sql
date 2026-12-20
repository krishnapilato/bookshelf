-- Le prenotazioni non ci sono più nel sito: dall'esterno non si devono poter creare, leggere o annullare.
-- Non cancella niente. Per riaprirle: grant execute on function … to anon.
revoke execute on function public.reserve_book(bigint, text, text) from public, anon, authenticated;
revoke execute on function public.reservation_status(text) from public, anon, authenticated;
revoke execute on function public.cancel_reservation(text) from public, anon, authenticated;
