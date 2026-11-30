# Prestazioni misurate

Scritto da `scripts/benchmark.sh` a partire dai risultati di Macrobenchmark: nessun numero è inserito a mano.

- **Dispositivo:** sdk_gphone16k_x86_64 (Android API 37), 4 core — **emulatore**
- **Build:** `mockPreview` (R8, non debuggable), processo nuovo a ogni ripetizione (cinque per l'avvio, tre per il resto)
- **Senza profilo:** nessun codice compilato in anticipo. **Con il profilo:** Baseline Profile installato

> Su un emulatore i valori assoluti non dicono quanto è veloce un telefono: valgono solo i confronti tra colonne.
> Con poche ripetizioni anche quelli oscillano: dove il segno cambia da una riga all’altra è rumore.

## Avvio a freddo

| Misura | Libri | Senza profilo | Con il profilo | Differenza |
| --- | ---: | ---: | ---: | ---: |
| Primo fotogramma (mediana) | 10.000 | 758,2 ms | 667,2 ms | -12% |
| Primo fotogramma (mediana) | 100.000 | 772,4 ms | 698,5 ms | -10% |
| Libri sullo schermo (mediana) | 10.000 | 1194,1 ms | 1157,3 ms | -3% |
| Libri sullo schermo (mediana) | 100.000 | 7323,0 ms | 7384,5 ms | +1% |
| Memoria anonima, massimo | 10.000 | 213 MB | 203 MB | -5% |
| Memoria anonima, massimo | 100.000 | 361 MB | 363 MB | +1% |

Le animazioni sono spente, perché l'app trattiene di proposito la schermata iniziale per un secondo mentre il marchio si
disegna. Il tempo comprende la creazione dei libri finti, che l'app vera non fa.

## Fluidità

A 120 Hz un fotogramma deve stare in 8,3 ms, a 60 Hz in 16,7 ms. Un ritardo negativo vuol dire finito in anticipo.

| Misura | Libri | Senza profilo | Con il profilo | Differenza |
| --- | ---: | ---: | ---: | ---: |
| Scorrere la lista: fotogramma P50 | 10.000 | 23,6 ms | 18,0 ms | -24% |
| Scorrere la lista: fotogramma P50 | 100.000 | 26,9 ms | 29,4 ms | +9% |
| Scorrere la lista: fotogramma P95 | 10.000 | 39,7 ms | 30,6 ms | -23% |
| Scorrere la lista: fotogramma P95 | 100.000 | 43,0 ms | 50,8 ms | +18% |
| Scorrere la lista: fotogramma P99 | 10.000 | 47,2 ms | 43,0 ms | -9% |
| Scorrere la lista: fotogramma P99 | 100.000 | 48,9 ms | 68,0 ms | +39% |
| Scorrere la lista: ritardo P99 sulla scadenza | 10.000 | 48,6 ms | 39,2 ms | -19% |
| Scorrere la lista: ritardo P99 sulla scadenza | 100.000 | 51,0 ms | 73,6 ms | +44% |
| Cercare: fotogramma P50 | 10.000 | 23,7 ms | 26,7 ms | +13% |
| Cercare: fotogramma P50 | 100.000 | 28,1 ms | 29,8 ms | +6% |
| Cercare: fotogramma P95 | 10.000 | 45,0 ms | 39,6 ms | -12% |
| Cercare: fotogramma P95 | 100.000 | 46,8 ms | 52,5 ms | +12% |
| Cercare: fotogramma P99 | 10.000 | 62,0 ms | 64,6 ms | +4% |
| Cercare: fotogramma P99 | 100.000 | 88,6 ms | 69,1 ms | -22% |
| Cercare: ritardo P99 sulla scadenza | 10.000 | 72,2 ms | 70,8 ms | -2% |
| Cercare: ritardo P99 sulla scadenza | 100.000 | 93,1 ms | 72,9 ms | -22% |

## Ricerca nel catalogo

| Misura | Libri | Senza profilo | Con il profilo | Differenza |
| --- | ---: | ---: | ---: | ---: |
| Filtrare tutti i libri, caso peggiore (mediana) | 10.000 | 4,6 ms | 3,4 ms | -25% |
| Filtrare tutti i libri, caso peggiore (mediana) | 100.000 | 34,3 ms | 27,3 ms | -20% |
