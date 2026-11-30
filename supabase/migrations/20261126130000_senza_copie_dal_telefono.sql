-- Sul telefono lo swipe "Aggiungi una copia" è diventato "Elimina": il proxy non aggiunge più copie a parte.
-- Una copia in più resta possibile scansionando di nuovo il libro (proxy_register).
drop function public.proxy_add_copy(bigint);
