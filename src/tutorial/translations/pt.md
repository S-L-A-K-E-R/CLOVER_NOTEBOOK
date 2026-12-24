# Primeiros passos com notebooks

Um notebook do Clover é um programa em C cortado em pequenas partes, chamadas **células**. Você as executa uma por vez e vê cada resultado logo abaixo do código. Notas como esta podem ficar entre elas.

Clique na célula abaixo e pressione **Ctrl+Enter**, ou o botão ▶ dela. A primeira execução baixa o compilador, então demora um pouco mais.

@

## 1. Uma célula é o interior de main

Essa célula é exatamente igual a este programa completo:

@

O Clover escreve `main` e inclui `stdio.h` para você. Tudo o que você pode escrever dentro de `main` funciona em uma célula, como variáveis, condições e laços:

@

Mude o `7` e execute a célula de novo. O resultado dela é substituído.

## 2. As células compartilham suas variáveis

Execute estas duas células em ordem. A segunda usa a variável da primeira.

@

@

Juntas, elas são o mesmo que escrever uma depois da outra em `main`:

@

Agora execute de novo só a segunda célula. Você obtém 7 maçãs, porque um notebook lembra as variáveis entre as execuções. O número entre colchetes ao lado de uma célula mostra quando ela foi executada: `[4]` foi a quarta.

**Reiniciar a sessão**, no alto, esquece todas as variáveis para você poder começar de novo.

## 3. Funções ficam em uma célula de Declarações

Em C, uma função não pode ser escrita dentro de `main`, então também não pode ficar em uma célula normal. Coloque funções, tipos e macros em uma célula de **Declarações**. Ela é a parte do arquivo acima de `main`.

@

Execute-a uma vez. Ela não mostra nada, mas agora as células seguintes podem usar `Book` e `pages_left`:

@

Como um único programa:

@

Para adicionar uma célula sua, use **Código**, **Markdown** e **Declarações** no alto, ou aponte entre duas células.

## 4. Inclua o que precisar

Escreva um `#include` na célula que precisa dele. O Clover o move para o início do programa. A biblioteca padrão está pronta para uso, assim como tudo no painel **Bibliotecas**.

@

## 5. Peça uma entrada

`scanf` funciona como em qualquer programa em C. Execute a célula, digite sua resposta no terminal e pressione **Enter**.

@

## 6. Errar não tem perigo

Remova um ponto e vírgula de qualquer célula acima e execute-a. O Clover mostra o erro na linha, e suas variáveis mantêm os valores. Corrija a linha e execute a célula de novo.

## 7. Um notebook completo

Veja como tudo se encaixa: um pequeno relatório sobre uma semana de temperaturas. Primeiro as funções:

@

Depois os dados, em uma célula própria para que seja fácil alterá-los:

@

Agora cada pergunta tem sua própria célula:

@

@

Um resultado não precisa ser texto. Com o `plot.h` do Clover, os mesmos números viram um gráfico:

@

Mude uma temperatura, execute de novo a célula dos dados e depois as células abaixo dela.

## Para continuar

- **F8** executa o notebook inteiro desde o início. Faça isso antes de compartilhá-lo, para verificar que ele funciona começando do zero.
- Este notebook está no modo **Livre**: execute qualquer célula, em qualquer ordem. No modo **De cima para baixo**, cada execução recomeça da primeira célula. Escolha o modo no canto superior direito.
- Quando seu código crescer e ocupar vários arquivos, use arquivos `.c` e `.h` normais. Um notebook também pode incluir seus cabeçalhos.

Este notebook é seu, então mude o que quiser. Para ter uma cópia nova, exclua-o e abra o tutorial de novo em **Primeiros passos** na página inicial.
