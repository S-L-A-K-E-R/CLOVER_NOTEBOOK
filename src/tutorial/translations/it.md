# Primi passi con i notebook

Un notebook di Clover è un programma C diviso in piccoli pezzi, chiamati **celle**. Le esegui una alla volta e vedi ogni risultato subito sotto il suo codice. Tra una e l’altra possono esserci note come questa.

Fai clic sulla cella qui sotto e premi **Ctrl+Invio**, oppure il suo pulsante ▶. La prima esecuzione scarica il compilatore, quindi richiede un po’ più di tempo.

@

## 1. Una cella è l’interno di main

Quella cella equivale esattamente a questo programma completo:

@

Clover scrive `main` e include `stdio.h` per te. Tutto ciò che puoi scrivere dentro `main` funziona in una cella, come variabili, condizioni e cicli:

@

Cambia il `7` ed esegui di nuovo la cella. Il suo risultato viene sostituito.

## 2. Le celle condividono le variabili

Esegui queste due celle in ordine. La seconda usa la variabile della prima.

@

@

Insieme equivalgono a scrivere l’una dopo l’altra in `main`:

@

Ora esegui di nuovo solo la seconda cella. Ottieni 7 mele, perché un notebook ricorda le variabili tra un’esecuzione e l’altra. Il numero tra parentesi quadre accanto a una cella indica quando è stata eseguita: `[4]` è stata la quarta.

**Riavvia la sessione**, in alto, dimentica tutte le variabili, così puoi ricominciare.

## 3. Le funzioni vanno in una cella Dichiarazioni

In C una funzione non può essere scritta dentro `main`, quindi non può stare nemmeno in una cella normale. Metti funzioni, tipi e macro in una cella **Dichiarazioni**. È la parte del file sopra `main`.

@

Eseguila una volta. Non stampa nulla, ma ora le celle successive possono usare `Book` e `pages_left`:

@

Come unico programma:

@

Per aggiungere una cella tua, usa **Codice**, **Markdown** e **Dichiarazioni** in alto, oppure passa il puntatore tra due celle.

## 4. Includi ciò che ti serve

Scrivi un `#include` nella cella che ne ha bisogno. Clover lo sposta all’inizio del programma. La libreria standard è pronta all’uso, come tutto ciò che trovi nel pannello **Librerie**.

@

## 5. Chiedi un input

`scanf` funziona come in qualsiasi programma C. Esegui la cella, scrivi la risposta nel terminale e premi **Invio**.

@

## 6. Sbagliare non fa danni

Togli un punto e virgola in una delle celle qui sopra ed eseguila. Clover mostra l’errore sulla sua riga e le variabili mantengono i loro valori. Correggi la riga ed esegui di nuovo la cella.

## 7. Un notebook completo

Ecco come si combina tutto: un piccolo rapporto su una settimana di temperature. Prima le funzioni:

@

Poi i dati, in una cella a parte così è facile cambiarli:

@

Ora ogni domanda ha la sua cella:

@

@

Un risultato non deve essere per forza testo. Con `plot.h` di Clover gli stessi numeri diventano un grafico:

@

Cambia una temperatura, esegui di nuovo la cella dei dati e poi le celle sotto.

## Come proseguire

- **F8** esegue tutto il notebook dall’inizio. Fallo prima di condividerlo, per verificare che funzioni partendo da zero.
- Questo notebook è in modalità **Libera**: esegui qualsiasi cella, in qualsiasi ordine. In modalità **Dall’alto in basso** ogni esecuzione riparte dalla prima cella. Scegli la modalità in alto a destra.
- Quando il codice cresce e occupa più file, usa normali file `.c` e `.h`. Un notebook può includere anche i tuoi header.

Questo notebook è tuo, quindi cambia quello che vuoi. Per avere una copia nuova, eliminalo e riapri il tutorial da **Per iniziare** nella pagina iniziale.
